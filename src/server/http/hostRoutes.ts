import { Router } from 'express';
import { loginSchema, type HostMe } from '../../shared/contracts/api.ts';
import { newSessionSchema } from '../../shared/contracts/game.ts';
import type { AppDeps } from '../app.ts';
import { GameError } from '../game/errors.ts';

export function hostRoutes({ game, hostAuth, addresses: lan, publicUrl, notify }: AppDeps): Router {
  const router = Router();
  const addresses = publicUrl ? [publicUrl] : lan;
  const cookieRules = `HttpOnly; SameSite=Strict; Path=/${publicUrl ? '; Secure' : ''}`;

  router.post('/login', (req, res) => {
    const { pin } = loginSchema.parse(req.body);
    // Behind the tunnel every visitor has the tunnel's IP. Anywhere else, a visitor could make this header up.
    const visitor = publicUrl ? req.get('cf-connecting-ip') : undefined;
    const outcome = hostAuth.login(visitor ?? req.ip ?? '', pin);
    if (outcome === 'locked') throw new GameError('LOCKED', 'Too many wrong tries. Wait a minute, then try again.');
    if (outcome === 'wrong') throw new GameError('WRONG_PIN', "That PIN isn't right.");
    res.setHeader('Set-Cookie', `${hostAuth.cookieValue}; ${cookieRules}; Max-Age=31536000`);
    res.json({ isHost: true, addresses } satisfies HostMe);
  });

  router.post('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', `${hostAuth.cookieName}=; ${cookieRules}; Max-Age=0`);
    res.json({ isHost: false } satisfies HostMe);
  });

  router.get('/me', (req, res) => {
    const me: HostMe = hostAuth.isHost(req.headers.cookie) ? { isHost: true, addresses } : { isHost: false };
    res.json(me);
  });

  router.use(hostAuth.requireHost);

  router.get('/sessions', (_req, res) => {
    res.json(game.listSessions());
  });

  router.post('/sessions', (req, res) => {
    res.status(201).json(game.createSession(newSessionSchema.parse(req.body)));
  });

  router.delete('/sessions', (_req, res) => {
    for (const { code, playerIds } of game.deleteAllSessions()) notify.sessionDeleted(code, playerIds);
    res.status(204).end();
  });

  router.get('/sessions/:code', (req, res) => {
    res.json(game.hostView(req.params.code));
  });

  router.delete('/sessions/:code', (req, res) => {
    const { code } = game.publicRoom(req.params.code);
    notify.sessionDeleted(code, game.deleteSession(code).playerIds);
    res.status(204).end();
  });

  return router;
}
