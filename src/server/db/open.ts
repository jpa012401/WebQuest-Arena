import Database from 'better-sqlite3';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { seedQuestions } from './seed.ts';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

/** Opens the database, and creates and fills it the first time. */
export function openDb(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'questions'").get();
  db.exec(schema);
  if (isNew) seedQuestions(db);
  return db;
}
