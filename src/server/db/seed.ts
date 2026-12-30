import type { Database } from 'better-sqlite3';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateQuestion } from '../../shared/contracts/question.ts';
import { config } from '../config.ts';
import { openDb } from './open.ts';
import { questionsRepo } from './questionsRepo.ts';

/** Replaces the preset questions. Custom questions, sessions and results are left alone. */
export function seedQuestions(db: Database): number {
  const bank = JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8')) as unknown[];
  const questions = bank.map((raw, i) => {
    const r = validateQuestion(raw);
    if (!r.ok) throw new Error(`questions.json, question ${i + 1}: ${r.errors.join('; ')}`);
    return r.question;
  });
  const { create } = questionsRepo(db);
  db.transaction(() => {
    db.exec('DELETE FROM questions WHERE is_preset = 1');
    for (const q of questions) create(q, true);
  })();
  return questions.length;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDb(config.dbPath);
  console.log(`Loaded ${seedQuestions(db)} preset questions into ${config.dbPath}`);
  db.close();
}
