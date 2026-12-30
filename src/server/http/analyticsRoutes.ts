import { Router } from 'express';
import { z } from 'zod';
import type { SessionOverview } from '../../shared/contracts/api.ts';
import type { AppDeps } from '../app.ts';
import { analyticsRepo } from '../db/analyticsRepo.ts';
import { toCsv } from './csv.ts';

const limitSchema = z.coerce.number().int().min(1).max(100).default(10);
const formatSchema = z.enum(['json', 'csv']).default('json');

const CSV_HEADERS = ['Rank', 'Nickname', 'Status', 'Total XP', 'Correct Answers', 'Total Answers', 'Accuracy %', 'Current Realm'];

export function analyticsRoutes({ db, game, hostAuth }: AppDeps): Router {
  const repo = analyticsRepo(db);
  const router = Router();
  router.use(hostAuth.requireHost);

  const overview = (given: string): SessionOverview => {
    const { session, leaderboard } = game.hostView(given);
    const { code } = session;
    return { session, stats: repo.stats(code), realms: repo.realms(code), topPlayers: leaderboard.slice(0, 5) };
  };
  const playersOf = (given: string) => {
    const { session, players } = game.hostView(given);
    return repo.players(session.code, players);
  };

  router.get('/sessions/:code', (req, res) => {
    res.json(overview(req.params.code));
  });

  router.get('/sessions/:code/questions', (req, res) => {
    res.json(repo.questions(game.publicRoom(req.params.code).code));
  });

  router.get('/sessions/:code/players', (req, res) => {
    res.json(playersOf(req.params.code));
  });

  router.get('/sessions/:code/common-errors', (req, res) => {
    res.json(repo.commonErrors(game.publicRoom(req.params.code).code, limitSchema.parse(req.query.limit)));
  });

  router.get('/sessions/:code/export', (req, res) => {
    const format = formatSchema.parse(req.query.format);
    const { code } = game.publicRoom(req.params.code);
    const players = playersOf(code);
    res.attachment(`session-${code}-results.${format}`);
    if (format === 'csv') {
      const rows = players.map((p) => [p.rank, p.nickname, p.status, p.xp, p.correct, p.answered, p.accuracyPct, p.realm]);
      res.type('text/csv').send(toCsv(CSV_HEADERS, rows));
      return;
    }
    res.json({
      ...overview(code),
      players,
      questions: repo.questions(code),
      commonErrors: repo.commonErrors(code, 100),
      answers: repo.answers(code),
      exportedAt: new Date().toISOString(),
    });
  });

  router.get('/players/:id', (req, res) => {
    res.json(game.review(req.params.id));
  });

  return router;
}
