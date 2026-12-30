import type { Database } from 'better-sqlite3';
import type { NewQuestion, Question } from '../../shared/contracts/question.ts';
import type { RealmId } from '../../shared/rules/constants.ts';

type Row = { id: number; data: string };

const toQuestion = (row: Row): Question => ({ ...(JSON.parse(row.data) as NewQuestion), id: row.id });

export function questionsRepo(db: Database) {
  const insert = db.prepare('INSERT INTO questions (realm, difficulty, is_preset, data) VALUES (?, ?, ?, ?)');
  const change = db.prepare('UPDATE questions SET realm = ?, difficulty = ?, data = ? WHERE id = ?');
  const all = db.prepare<[], Row>('SELECT id, data FROM questions ORDER BY realm, difficulty, id');
  const one = db.prepare<[number], Row>('SELECT id, data FROM questions WHERE id = ?');
  const del = db.prepare('DELETE FROM questions WHERE id = ?');

  const get = (id: number): Question | null => {
    const row = one.get(id);
    return row ? toQuestion(row) : null;
  };

  const create = (q: NewQuestion, preset = false): Question => {
    const { lastInsertRowid } = insert.run(q.realm, q.difficulty, preset ? 1 : 0, JSON.stringify(q));
    return { ...q, id: Number(lastInsertRowid) };
  };

  return {
    list: () => all.all().map(toQuestion),
    get,
    create,
    update(id: number, q: NewQuestion): Question | null {
      return change.run(q.realm, q.difficulty, JSON.stringify(q), id).changes ? { ...q, id } : null;
    },
    remove: (id: number) => del.run(id).changes > 0,
    importMany: db.transaction((questions: NewQuestion[]) => {
      for (const q of questions) create(q);
      return questions.length;
    }),
    forRealms: (realms: RealmId[]) =>
      all
        .all()
        .map(toQuestion)
        .filter((q) => realms.includes(q.realm)),
  };
}

export type QuestionsRepo = ReturnType<typeof questionsRepo>;
