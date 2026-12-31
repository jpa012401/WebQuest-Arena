import type { Database } from 'better-sqlite3';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ApiError } from '../shared/contracts/api.ts';
import type { ErrorCode } from '../shared/contracts/game.ts';
import { GameError } from './game/errors.ts';
import type { GameService } from './game/GameService.ts';
import type { HostAuth } from './http/hostAuth.ts';
import { analyticsRoutes } from './http/analyticsRoutes.ts';
import { hostRoutes } from './http/hostRoutes.ts';
import { playerRoutes } from './http/playerRoutes.ts';
import { questionRoutes } from './http/questionRoutes.ts';

/** Tells connected browsers about a change that arrived over HTTP. Called after it is saved. */
export type Notifier = {
  playerJoined: (code: string) => void;
  playerReplaced: (playerId: string) => void;
  sessionDeleted: (code: string, playerIds: string[]) => void;
};

export type AppDeps = {
  db: Database;
  game: GameService;
  hostAuth: HostAuth;
  /** The built client. */
  clientDir: string;
  /** Full addresses students can type. */
  addresses: string[];
  /** The https address when the server sits behind a Cloudflare Tunnel. Not set on a classroom laptop. */
  publicUrl?: string;
  notify: Notifier;
};

// Loads nothing from outside, and runs no script that is inside a question. Safari 15 needs ws: and wss: spelled out.
const POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const STATUS: Partial<Record<ErrorCode, number>> = {
  INVALID_INPUT: 400,
  INVALID_TOKEN: 401,
  HOST_ONLY: 401,
  WRONG_PIN: 401,
  NOT_FOUND: 404,
  LOCKED: 429,
};

const handleError: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const send = (status: number, code: ErrorCode, message: string) => {
    res.status(status).json({ error: { code, message } } satisfies ApiError);
  };
  if (error instanceof GameError) send(STATUS[error.code] ?? 409, error.code, error.message);
  else if (error instanceof ZodError) send(400, 'INVALID_INPUT', error.issues[0].message);
  // Express marks its own errors, such as broken JSON or a body that is too large, with a 4xx status.
  else if (error instanceof Error && 'status' in error && Number(error.status) < 500) {
    send(Number(error.status), 'INVALID_INPUT', "That request can't be read.");
  } else {
    console.error(error);
    send(500, 'INTERNAL', 'Something went wrong on the server.');
  }
};

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', POLICY);
    next();
  });
  app.use('/api/questions', questionRoutes(deps));
  app.use('/api', express.json());
  app.use('/api/host', hostRoutes(deps));
  app.use('/api/analytics', analyticsRoutes(deps));
  app.use('/api', playerRoutes(deps));
  app.use('/api', () => {
    throw new GameError('NOT_FOUND', 'There is nothing at this address.');
  });
  app.use(express.static(deps.clientDir));
  app.get('/{*path}', (_req, res) => {
    res.sendFile('index.html', { root: deps.clientDir });
  });
  app.use(handleError);
  return app;
}
