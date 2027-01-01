import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { openDb } from '../../src/server/db/open.ts';
import { questionsRepo } from '../../src/server/db/questionsRepo.ts';
import { seedQuestions } from '../../src/server/db/seed.ts';
import type { NewQuestion } from '../../src/shared/contracts/question.ts';

let path: string;
beforeEach(() => {
  path = join(mkdtempSync(join(tmpdir(), 'webquest-')), 'nested', 'test.db');
});

const custom: NewQuestion = {
  realm: 3,
  type: 'multiblanks',
  difficulty: 4,
  question: 'My own question here',
  options: null,
  correct_answer: 'a,b',
  explanation: 'Because.',
  code_snippet: '______ ______',
  xp_value: 42,
  time_limit: 77,
  left_items: null,
  right_items: null,
  partial_credit: true,
  hint: 'A hint',
  hint_penalty: 10,
  multi_select: true,
};

test('a new database has the question bank, and opening it again adds nothing', () => {
  const db = openDb(path);
  expect(questionsRepo(db).list()).toHaveLength(108);
  db.close();
  expect(questionsRepo(openDb(path)).list()).toHaveLength(108);
});

test('an emptied question bank stays empty', () => {
  const db = openDb(path);
  db.exec('DELETE FROM questions');
  db.close();
  expect(questionsRepo(openDb(path)).list()).toHaveLength(0);
});

test('seeding again keeps custom questions', () => {
  const db = openDb(path);
  const repo = questionsRepo(db);
  const { id } = repo.create(custom);
  seedQuestions(db);
  expect(repo.list()).toHaveLength(109);
  expect(repo.get(id)).toEqual({ ...custom, id });
});

test('every field survives a round trip, an update and a delete', () => {
  const repo = questionsRepo(openDb(path));
  const { id } = repo.create(custom);
  expect(repo.get(id)).toEqual({ ...custom, id });
  const changed = { ...custom, hint: null, partial_credit: false, options: ['x', 'y'] };
  expect(repo.update(id, changed)).toEqual({ ...changed, id });
  expect(repo.remove(id)).toBe(true);
  expect(repo.get(id)).toBeNull();
  expect(repo.update(id, custom)).toBeNull();
  expect(repo.remove(id)).toBe(false);
});

test('questions for a session come in realm, difficulty and id order', () => {
  const list = questionsRepo(openDb(path)).forRealms([6, 1]);
  expect(new Set(list.map((q) => q.realm))).toEqual(new Set([1, 6]));
  const keys = list.map((q) => q.realm * 1e6 + q.difficulty * 1e5 + q.id);
  expect(keys).toEqual([...keys].sort((a, b) => a - b));
});

test('a player has one attempt per question', () => {
  const db = openDb(path);
  db.exec(`
    INSERT INTO sessions (id, name, status, settings, created_at) VALUES ('ABC', 'n', 'active', '{}', 0);
    INSERT INTO session_questions (id, session_id, position, realm, data) VALUES (1, 'ABC', 0, 1, '{}');
    INSERT INTO players (id, session_id, nickname, avatar, token, status, joined_at) VALUES ('p', 'ABC', 'Ann', 'x', 't', 'playing', 0);
  `);
  const add = () =>
    db.exec(`INSERT INTO attempts (player_id, session_question_id, position, opened_at, option_order) VALUES ('p', 1, 0, 0, '{}')`);
  add();
  expect(add).toThrow(/UNIQUE/);
  db.exec(`DELETE FROM sessions`);
  expect(db.prepare('SELECT count(*) AS n FROM attempts').get()).toEqual({ n: 0 });
});
