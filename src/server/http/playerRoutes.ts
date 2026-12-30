import { Router } from 'express';
import { joinSchema } from '../../shared/contracts/api.ts';
import type { AppDeps } from '../app.ts';
import { GameError } from '../game/errors.ts';

export function playerRoutes({ game, notify }: AppDeps): Router {
  const router = Router();

  router.get('/rooms/:code', (req, res) => {
    res.json(game.publicRoom(req.params.code));
  });

  router.post('/join', (req, res) => {
    const joined = game.join(joinSchema.parse(req.body));
    if (joined.replacedPlayerId) notify.playerReplaced(joined.replacedPlayerId);
    notify.playerJoined(joined.code);
    res.status(201).json(joined);
  });

  router.get('/player/review', (req, res) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    const player = game.playerByToken(token);
    if (!player) throw new GameError('INVALID_TOKEN', 'Join a room first.');
    res.json(game.review(player.id));
  });

  return router;
}
