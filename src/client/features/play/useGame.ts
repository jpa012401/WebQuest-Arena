import { useEffect, useRef, useState } from 'react';
import type { AnswerResult, OpenQuestion, PlayState } from '../../../shared/contracts/game.ts';
import type { Badge } from '../../../shared/rules/badges.ts';
import type { PowerupType } from '../../../shared/rules/constants.ts';
import { levelFor, type Level } from '../../../shared/rules/levels.ts';
import { useToast } from '../../components/Toast.tsx';
import { announce } from '../../lib/announce.ts';
import { messageOf } from '../../lib/failure.ts';
import { sound } from '../../lib/sound.ts';
import type { PlayerConnection } from '../../lib/usePlayerSocket.ts';
import { describeResult } from './Feedback.tsx';

export type Popup =
  | { kind: 'xp'; baseXp: number; result: AnswerResult }
  | { kind: 'level'; level: Level }
  | { kind: 'badges'; badges: Badge[] };

/** What the student looks at after an answer. */
type Step = 'feedback' | 'realm' | 'quest';

const toBadgePopup = (badges: Badge[]): Popup[] => (badges.length > 0 ? [{ kind: 'badges', badges }] : []);

/**
 * The page follows `state`. Popups and sounds come only from the reply to something the student just did,
 * so a refresh never repeats them.
 */
export function useGame(state: PlayState, player: PlayerConnection) {
  const { ask, refresh, status } = player;
  const toast = useToast();
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [step, setStep] = useState<{ questionId: number | undefined; step: Step }>(() => ({
    questionId: state.result?.questionId,
    step: state.phase === 'finished' ? 'quest' : 'feedback',
  }));

  // The server sends no question during a pause or after the answer, but it stays on screen.
  const [shown, setShown] = useState<OpenQuestion | null>(state.question);
  if (state.question && state.question !== shown) setShown(state.question);
  const { result } = state;
  const question = result && shown?.id !== result.questionId ? null : shown;
  const live = status === 'online' && !state.paused;

  /** One request at a time. A refusal is shown, and the page catches up with the server. */
  async function run(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      await work();
    } catch (failure) {
      toast(messageOf(failure), 'error');
      await refresh();
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function openNext() {
    await ask('play:next', {});
    // Badges stay, because they show only once.
    setPopups((queue) => queue.filter((p) => p.kind === 'badges'));
  }

  function celebrate(answer: AnswerResult, baseXp: number) {
    const before = levelFor(state.player.xp).level;
    const level = levelFor(answer.totalXp);
    setPopups((queue) => [
      ...queue,
      ...(answer.xpEarned > 0 ? [{ kind: 'xp', baseXp, result: answer } as const] : []),
      ...(level.level > before ? [{ kind: 'level', level } as const] : []),
      ...toBadgePopup(answer.newBadges),
    ]);
  }

  const next = () =>
    run(async () => {
      if (!result || state.phase === 'ready') return openNext();
      const now = step.questionId === result.questionId ? step.step : 'feedback';
      const show = (to: Step) => setStep({ questionId: result.questionId, step: to });
      if (now === 'feedback' && result.realmComplete) show('realm');
      else if (state.phase === 'finished') show('quest');
      else await openNext();
    });

  const submit = (answer: string) =>
    run(async () => {
      if (!question) return;
      const reply = await ask('play:answer', { questionId: question.id, answer });
      await refresh();
      if (reply.outcome === 'correct' || reply.outcome === 'partial') sound.correct();
      else sound.wrong();
      if (reply.multiplier > 1) setTimeout(() => sound.streak(reply.multiplier), 200);
      announce(describeResult(reply));
      celebrate(reply, question.xp_value);
    });

  const hint = () =>
    run(async () => {
      if (!question || question.hint !== null) return;
      const reply = await ask('play:hint', { questionId: question.id });
      await refresh();
      toast(`Hint used! XP reduced by ${reply.penaltyPct}%`);
      announce(`Hint: ${reply.text}`);
      setPopups((queue) => [...queue, ...toBadgePopup(reply.newBadges)]);
    });

  /** `onUsed` runs once the server has agreed. */
  const powerup = (type: PowerupType, onUsed?: () => void) =>
    run(async () => {
      if (!question) return;
      const reply = await ask('play:powerup', { questionId: question.id, type });
      onUsed?.();
      sound.click();
      await refresh();
      if (type === 'timeFreeze') toast('⏸️ Timer frozen for 10 seconds!');
      if (type === 'fiftyFifty') {
        const { length } = reply.removedOptions;
        toast(length === 1 ? '½ One wrong option eliminated!' : '½ Two wrong options eliminated!');
      }
      if (!reply.result) {
        setPopups((queue) => [...queue, ...toBadgePopup(reply.newBadges)]);
        return;
      }
      toast('⏭️ Question skipped!');
      celebrate(reply.result, 0);
      if (reply.result.realmComplete) setStep({ questionId: question.id, step: 'realm' });
      else await openNext();
    });

  const starting = state.phase === 'ready' && live;
  const start = useRef(next);
  useEffect(() => {
    start.current = next;
  });
  useEffect(() => {
    if (starting) void start.current();
  }, [starting]);

  return {
    question,
    step: result && step.questionId === result.questionId ? step.step : 'feedback',
    live,
    busy,
    popup: popups.length > 0 ? popups[0] : null,
    closePopup: () => setPopups((queue) => queue.slice(1)),
    next,
    submit,
    hint,
    powerup,
  };
}

export type Game = ReturnType<typeof useGame>;
