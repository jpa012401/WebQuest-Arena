import { useEffect, useState } from 'react';
import { announce } from '../../lib/announce.ts';
import { sound } from '../../lib/sound.ts';

const WARN_AT = 10;

/** Milliseconds left, or null without a time limit. Stands still while not `running`. */
export function useTimeLeft(deadline: number | null, clockOffset: number, running: boolean): number | null {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [running]);
  return deadline === null ? null : Math.max(0, deadline - (now + clockOffset));
}

type Props = { leftMs: number; limitMs: number; frozen: boolean; running: boolean };

export function Timer({ leftMs, limitMs, frozen, running }: Props) {
  const seconds = Math.ceil(leftMs / 1000);
  const warning = running && !frozen && seconds <= WARN_AT && seconds > 0;
  useEffect(() => {
    if (warning) sound.timerWarning();
  }, [warning, seconds]);
  useEffect(() => {
    if (warning) announce(`${WARN_AT} seconds or less remaining`);
  }, [warning]);

  return (
    <div className={`mb-4 rounded ${frozen ? 'timer-frozen' : ''}`}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm text-gray-400">Time Remaining</span>
        <span role="timer" className={`pixel-text text-sm ${warning ? 'timer-warning' : ''}`}>
          {frozen && '❄️ '}
          {seconds}s
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-700">
        <div
          className="timer-bar h-full rounded-full bg-gradient-to-r from-green-500 to-blue-500"
          style={{ width: `${Math.min(100, (100 * leftMs) / limitMs)}%` }}
        />
      </div>
    </div>
  );
}
