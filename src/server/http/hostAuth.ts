import type { Database } from 'better-sqlite3';
import type { RequestHandler } from 'express';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { GameError } from '../game/errors.ts';

const COOKIE = 'webquest_host';
const MAX_TRIES = 5;
const LOCK_MS = 60_000;

const sameText = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createHostAuth(db: Database, opts: { pin?: string; now: () => number }) {
  const read = db.prepare<[string], string>('SELECT value FROM settings WHERE key = ?').pluck();
  const write = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  const saved = (key: string, create: () => string) => {
    const existing = read.get(key);
    if (existing !== undefined) return existing;
    const value = create();
    write.run(key, value);
    return value;
  };

  const pin = opts.pin || saved('host_pin', () => String(randomInt(1_000_000)).padStart(6, '0'));
  // Depends on the PIN, so changing the PIN logs every host out.
  const secret = saved('host_secret', () => randomBytes(32).toString('hex'));
  const cookieValue = `${COOKIE}=${createHmac('sha256', secret).update(pin).digest('hex')}`;
  const tries = new Map<string, { wrong: number; lockedUntil: number }>();

  const isHost = (cookieHeader: string | undefined): boolean =>
    (cookieHeader ?? '').split(';').some((part) => sameText(part.trim(), cookieValue));

  const requireHost: RequestHandler = (req, _res, next) => {
    if (!isHost(req.headers.cookie)) throw new GameError('HOST_ONLY', 'Enter the host PIN first.');
    next();
  };

  return {
    pin,
    cookieName: COOKIE,
    /** `name=value`, as the browser sends it back. */
    cookieValue,
    isHost,
    requireHost,
    login(ip: string, given: string): 'ok' | 'wrong' | 'locked' {
      const t = tries.get(ip) ?? { wrong: 0, lockedUntil: 0 };
      if (opts.now() < t.lockedUntil) return 'locked';
      if (sameText(given, pin)) {
        tries.delete(ip);
        return 'ok';
      }
      const wrong = t.wrong + 1;
      tries.set(ip, wrong >= MAX_TRIES ? { wrong: 0, lockedUntil: opts.now() + LOCK_MS } : { wrong, lockedUntil: 0 });
      return 'wrong';
    },
  };
}

export type HostAuth = ReturnType<typeof createHostAuth>;
