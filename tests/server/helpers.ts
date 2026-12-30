import { expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../../src/server/db/open.ts';
import { questionsRepo } from '../../src/server/db/questionsRepo.ts';
import { createGameService } from '../../src/server/game/GameService.ts';
import type { ErrorCode, SessionSettings } from '../../src/shared/contracts/game.ts';
import type { NewQuestion } from '../../src/shared/contracts/question.ts';

export const settings = (over: Partial<SessionSettings> = {}): SessionSettings => ({
  enabledRealms: [1, 2],
  timeLimit: 'question',
  showLeaderboard: true,
  ...over,
});

export const question = (over: Partial<NewQuestion> = {}): NewQuestion => ({
  realm: 1,
  type: 'mcq',
  difficulty: 1,
  question: 'Which one is right?',
  options: ['right', 'wrong1', 'wrong2', 'wrong3'],
  correct_answer: 'right',
  explanation: 'SECRET-EXPLANATION',
  code_snippet: null,
  xp_value: 10,
  time_limit: 30,
  left_items: null,
  right_items: null,
  partial_credit: false,
  hint: null,
  hint_penalty: 25,
  multi_select: false,
  ...over,
});

/** The same numbers on every run. */
function repeatableRandom() {
  let seed = 1;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** `questions` replaces the question bank. */
export function makeGame(opts: { questions?: NewQuestion[]; path?: string; now?: number } = {}) {
  const path = opts.path ?? join(mkdtempSync(join(tmpdir(), 'webquest-')), 'test.db');
  const db = openDb(path);
  if (opts.questions) {
    db.exec('DELETE FROM questions');
    questionsRepo(db).importMany(opts.questions);
  }
  let time = opts.now ?? 1_800_000_000_000;
  const game = createGameService(db, { now: () => time, random: repeatableRandom() });
  return {
    db,
    game,
    path,
    clock: {
      now: () => time,
      advance: (ms: number) => {
        time += ms;
      },
    },
  };
}

export const withCode = (code: ErrorCode): Error => expect.objectContaining({ code });
