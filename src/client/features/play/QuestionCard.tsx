import { useEffect, useRef, useState } from 'react';
import type { OpenQuestion, PlayState } from '../../../shared/contracts/game.ts';
import {
  FIFTY_FIFTY_TYPES,
  POWERUP_COSTS,
  QUESTION_TYPE_LABELS,
  REALMS,
  TIME_FREEZE_MS,
  type PowerupType,
} from '../../../shared/rules/constants.ts';
import { Button } from '../../components/Button.tsx';
import { useToast } from '../../components/Toast.tsx';
import { announce } from '../../lib/announce.ts';
import { QuestionView } from '../questions/QuestionView.tsx';
import { hasAnswer, initialValue } from '../questions/types.ts';
import { useQuestionKeys } from '../questions/useQuestionKeys.ts';
import { Feedback } from './Feedback.tsx';
import { Timer, useTimeLeft } from './Timer.tsx';
import type { Game } from './useGame.ts';

const POWERUPS: { type: PowerupType; label: string; title: string; look: string; cost: string }[] = [
  { type: 'timeFreeze', label: '❄️ FREEZE', title: 'Freeze timer for 10 seconds', look: 'time-freeze', cost: 'text-cyan-200' },
  { type: 'fiftyFifty', label: '½ 50/50', title: 'Remove 2 wrong options', look: 'fifty-fifty', cost: 'text-yellow-200' },
  { type: 'skip', label: '⏭️ SKIP', title: 'Skip this question', look: 'skip-question', cost: 'text-purple-200' },
];

const canUse = (type: PowerupType, q: OpenQuestion) =>
  type === 'timeFreeze' ? q.limitMs !== null : type !== 'fiftyFifty' || FIFTY_FIFTY_TYPES.includes(q.type);

type Props = { state: PlayState; game: Game; clockOffset: number };

/** One question from opening to Next. Give it a `key` of the question's ID. */
export function QuestionCard({ state, game, clockOffset }: Props) {
  const { question, live, busy } = game;
  const { result, progress, player } = state;
  const toast = useToast();
  const [typed, setTyped] = useState(() => (question ? initialValue(question) : ''));
  const [frozenUntil, setFrozenUntil] = useState(0);
  const [shaking, setShaking] = useState(false);

  const answering = live && result === null && question !== null;
  const value = question?.removed_options.includes(typed) ? '' : typed;
  const left = useTimeLeft(question?.deadline ?? null, clockOffset, answering);
  const expired = left === 0;
  // The freeze moves the deadline, so the clock is held back by what is left of the freeze.
  const frozenMs = left === null ? 0 : Math.max(0, frozenUntil - ((question?.deadline ?? 0) - left));

  function submit() {
    if (!question || busy) return;
    if (!expired && !hasAnswer(question, value)) {
      toast('Please select an answer', 'warning');
      setShaking(true);
      return;
    }
    void game.submit(value);
  }

  const sentAtZero = useRef(false);
  useEffect(() => {
    if (!expired || !answering) {
      sentAtZero.current = false;
      return;
    }
    if (busy || sentAtZero.current) return;
    sentAtZero.current = true;
    void game.submit(value);
  }, [expired, answering, busy, game, value]);

  useQuestionKeys({
    enabled: live && game.step === 'feedback',
    answered: result !== null,
    onSubmit: submit,
    onNext: () => void game.next(),
    onHint: () => void game.hint(),
  });

  const place = `Question ${progress.overall + (result ? 0 : 1)} of ${progress.total}`;
  const heading = question && !result ? `${place}. ${question.question}` : null;
  useEffect(() => {
    if (heading) announce(heading);
  }, [heading]);

  const nextButton = useRef<HTMLButtonElement>(null);
  const isAnswered = result !== null;
  useEffect(() => {
    if (isAnswered) nextButton.current?.focus();
  }, [isAnswered]);

  const { color } = REALMS[progress.realm];
  const flash = result?.outcome === 'correct' ? 'correct-flash' : result?.outcome === 'wrong' ? 'wrong-flash' : '';

  return (
    <>
      {question && left !== null && question.limitMs !== null && !result && (
        <Timer leftMs={left - frozenMs} limitMs={question.limitMs} frozen={frozenMs > 0} running={answering} />
      )}
      <section
        id="question"
        tabIndex={-1}
        aria-label="Question"
        className={`retro-card rounded-lg p-4 outline-none sm:p-6 ${shaking ? 'shake' : ''} ${flash}`}
        style={{ borderColor: color, boxShadow: `0 0 30px ${color}4d` }}
        onAnimationEnd={() => setShaking(false)}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {question && (
              <span className="question-type-badge bg-blue-600 text-white">{QUESTION_TYPE_LABELS[question.type]}</span>
            )}
            <span className="text-sm text-gray-400">{place}</span>
          </div>
          {question && <span className="flex-shrink-0 text-sm text-yellow-400">{`+${question.xp_value} XP`}</span>}
        </div>

        {question && (
          <div className="mb-6">
            <QuestionView
              question={question}
              value={result?.given ? result.given : value}
              onChange={setTyped}
              disabled={isAnswered}
              correct={result?.correctAnswer ?? null}
            />
          </div>
        )}

        {question?.hint && (
          <div className="hint-display mb-6 flex items-start gap-3 rounded-lg p-4">
            <span className="text-2xl" aria-hidden="true">
              💡
            </span>
            <div className="min-w-0">
              <p className="mb-1 text-sm font-bold text-purple-400">HINT</p>
              <p className="break-words text-gray-200">{question.hint}</p>
            </div>
          </div>
        )}

        {result && <Feedback result={result} />}

        <div className="flex flex-wrap items-center justify-between gap-4">
          {question && !result && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={`hint-btn retro-btn rounded-lg border-purple-400 px-4 py-2 text-sm text-white ${question.hint ? 'used' : ''}`}
                disabled={question.hint !== null}
                onClick={() => void game.hint()}
              >
                💡 HINT <span className="hint-penalty-warning ml-1">{`(-${question.hint_penalty}% XP)`}</span>
              </button>
              {POWERUPS.filter(({ type }) => canUse(type, question)).map(({ type, label, title, look, cost }) => {
                const used = question.powerups.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    title={title}
                    className={`powerup-btn retro-btn rounded-lg border-2 px-3 py-2 text-xs text-white ${look} ${used ? 'used' : ''}`}
                    disabled={used || player.xp < POWERUP_COSTS[type]}
                    onClick={() =>
                      void game.powerup(type, () => {
                        if (type === 'timeFreeze') setFrozenUntil(Date.now() + clockOffset + TIME_FREEZE_MS);
                      })
                    }
                  >
                    {label} <span className={`powerup-cost ${cost}`}>{`-${POWERUP_COSTS[type]} XP`}</span>
                  </button>
                );
              })}
            </div>
          )}
          {result ? (
            <button
              ref={nextButton}
              type="button"
              className="retro-btn ml-auto rounded-lg border-blue-400 bg-blue-600 px-8 py-3 text-lg text-white hover:bg-blue-500"
              onClick={() => void game.next()}
            >
              NEXT
            </button>
          ) : (
            <Button className="ml-auto px-8 py-3 text-lg" onClick={submit}>
              SUBMIT
            </Button>
          )}
        </div>

        <p className="mt-4 hidden border-t border-slate-600 pt-3 text-center text-xs text-gray-500 sm:block">
          <span className="keyboard-shortcut-hint">⌨️ Keyboard:</span> 1-9 or A-F to select • Enter to submit • Space for
          next • H for hint
        </p>
      </section>
    </>
  );
}
