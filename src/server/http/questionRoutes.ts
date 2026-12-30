import { Router, json } from 'express';
import { z } from 'zod';
import {
  importSchema,
  type ImportRefused,
  type ImportResult,
  type InvalidQuestion,
  type SavedQuestion,
} from '../../shared/contracts/api.ts';
import { validateQuestion, type NewQuestion, type Question } from '../../shared/contracts/question.ts';
import { ALL_REALMS } from '../../shared/rules/constants.ts';
import type { AppDeps } from '../app.ts';
import { questionsRepo } from '../db/questionsRepo.ts';
import { GameError } from '../game/errors.ts';
import { toCsv } from './csv.ts';

const idSchema = z.coerce.number('That question number is not valid.').int();
const exportSchema = z.object({
  format: z.enum(['json', 'csv']).default('json'),
  realm: z.coerce.number().pipe(z.literal(ALL_REALMS)).optional(),
});

const CSV_COLUMNS = [
  'id',
  'realm',
  'type',
  'difficulty',
  'question',
  'options',
  'correct_answer',
  'explanation',
  'code_snippet',
  'xp_value',
  'time_limit',
  'left_items',
  'right_items',
  'partial_credit',
  'hint',
  'hint_penalty',
  'multi_select',
] as const satisfies (keyof Question)[];

const missing = () => new GameError('NOT_FOUND', 'That question no longer exists.');

function checked(body: unknown): { question: NewQuestion; warnings: string[] } {
  const result = validateQuestion(body);
  if (!result.ok) throw new GameError('INVALID_INPUT', result.errors.join('\n'));
  return result;
}

export function questionRoutes({ db, hostAuth }: Pick<AppDeps, 'db' | 'hostAuth'>): Router {
  const bank = questionsRepo(db);
  const router = Router();
  router.use(hostAuth.requireHost);
  // Room for a full import: 500 long questions.
  router.use(json({ limit: '10mb' }));

  router.get('/', (_req, res) => {
    res.json(bank.list());
  });

  router.post('/', (req, res) => {
    const { question, warnings } = checked(req.body);
    res.status(201).json({ question: bank.create(question), warnings } satisfies SavedQuestion);
  });

  router.post('/import', (req, res) => {
    const { questions, skipInvalid } = importSchema.parse(req.body);
    const valid: NewQuestion[] = [];
    const invalid: InvalidQuestion[] = [];
    questions.forEach((raw, index) => {
      const result = validateQuestion(raw);
      if (result.ok) valid.push(result.question);
      else invalid.push({ index, errors: result.errors });
    });
    if (invalid.length > 0 && !skipInvalid) {
      const message = `${invalid.length} of ${questions.length} questions have mistakes, so nothing was imported.`;
      res.status(400).json({ error: { code: 'INVALID_INPUT', message }, invalid } satisfies ImportRefused);
      return;
    }
    res.json({ imported: bank.importMany(valid), skipped: invalid.length, invalid } satisfies ImportResult);
  });

  router.get('/export', (req, res) => {
    const { format, realm } = exportSchema.parse(req.query);
    const questions = realm ? bank.forRealms([realm]) : bank.list();
    res.attachment(`questions${realm ? `-realm${realm}` : ''}.${format}`);
    if (format === 'json') res.json(questions);
    else res.type('text/csv').send(toCsv([...CSV_COLUMNS], questions.map((q) => CSV_COLUMNS.map((c) => q[c]))));
  });

  router.get('/:id', (req, res) => {
    const question = bank.get(idSchema.parse(req.params.id));
    if (!question) throw missing();
    res.json(question);
  });

  router.put('/:id', (req, res) => {
    const id = idSchema.parse(req.params.id);
    const { question, warnings } = checked(req.body);
    const saved = bank.update(id, question);
    if (!saved) throw missing();
    res.json({ question: saved, warnings } satisfies SavedQuestion);
  });

  router.delete('/:id', (req, res) => {
    if (!bank.remove(idSchema.parse(req.params.id))) throw missing();
    res.status(204).end();
  });

  return router;
}
