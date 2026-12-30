import type { Database } from 'better-sqlite3';
import type { Clock } from '../../shared/rules/timing.ts';

export type Deps = { now: () => number; random: () => number };

type ClockRow = Clock & { id: number };

export function createPlay(db: Database) {
  const openClocks = db.prepare<[string], ClockRow>(`
    SELECT a.id, opened_at AS openedAt, paused_ms AS pausedMs, paused_at AS pausedAt, limit_ms AS limitMs, freeze_ms AS freezeMs
    FROM attempts a JOIN players p ON p.id = a.player_id
    WHERE p.session_id = ? AND a.closed_at IS NULL`);
  const saveClock = db.prepare<[ClockRow]>(`
    UPDATE attempts SET opened_at = :openedAt, paused_ms = :pausedMs, paused_at = :pausedAt, freeze_ms = :freezeMs
    WHERE id = :id`);

  return {
    /** Applies one clock change to every open question of a session. */
    changeClocks: (code: string, change: (clock: Clock) => Clock): void => {
      for (const row of openClocks.all(code)) saveClock.run({ ...row, ...change(row) });
    },
  };
}
