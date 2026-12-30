import { useState } from 'react';
import type { PlayState } from '../../../shared/contracts/game.ts';
import { REALMS } from '../../../shared/rules/constants.ts';
import { levelFor } from '../../../shared/rules/levels.ts';
import { comboMultiplier } from '../../../shared/rules/scoring.ts';
import { sound } from '../../lib/sound.ts';

function SoundToggle() {
  const [on, setOn] = useState(sound.isEnabled);
  const label = on ? 'Sound On (Click to mute)' : 'Sound Off (Click to unmute)';
  return (
    <button
      type="button"
      className={`sound-toggle flex h-10 w-10 items-center justify-center rounded-full ${on ? '' : 'muted'}`}
      title={label}
      aria-label={label}
      onClick={() => {
        setOn(sound.toggle());
        sound.click();
      }}
    >
      <span className="sound-icon text-xl">{on ? '🔊' : '🔇'}</span>
    </button>
  );
}

const STREAK_LABELS = ['', '', 'STREAK ⚡', 'COMBO ✨', 'HOT! 🔥', 'BLAZING! 🔥🔥', 'ON FIRE! 🔥🔥🔥'];

function Streak({ streak }: { streak: number }) {
  if (streak < 2) return null;
  return (
    <div
      className={`streak-combo rounded-full px-3 py-1.5 text-center ${streak >= 4 ? 'streak-fire' : ''} ${streak >= 6 ? 'high-streak' : ''}`}
    >
      <span className="pixel-text block text-xs text-white">{`x${comboMultiplier(streak)}`}</span>
      <span className="whitespace-nowrap text-[10px] text-orange-200">
        {STREAK_LABELS[Math.min(streak, STREAK_LABELS.length - 1)]}
      </span>
    </div>
  );
}

function RealmMap({ state }: { state: PlayState }) {
  const { realms } = state.session;
  const at = realms.indexOf(state.progress.realm);
  return (
    <ol className="hidden items-center gap-1 rounded-full bg-slate-800/50 px-4 py-2 sm:flex" aria-label="Quest map">
      {realms.map((id, i) => {
        const done = i < at || state.phase === 'finished';
        const { name, color } = REALMS[id];
        return (
          <li key={id} className="flex items-center gap-1" aria-current={i === at ? 'step' : undefined}>
            {i > 0 && <span className="h-0.5 w-4 bg-slate-600" />}
            <span
              className={`realm-dot ${done ? 'completed' : i === at ? 'active' : ''}`}
              style={{ color, borderColor: color }}
              title={name}
            />
            <span className="sr-only">{`${name}${done ? ', done' : ''}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function GameHeader({ state }: { state: PlayState }) {
  const { name, icon, topic } = REALMS[state.progress.realm];
  const { xp, streak } = state.player;
  const { level, xpIntoLevel, xpForLevel, xpToNext } = levelFor(xp);
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="text-3xl" aria-hidden="true">
          {icon}
        </span>
        <div>
          <h1 className="pixel-text text-sm text-green-400">{name}</h1>
          <p className="text-xs text-gray-400">{topic}</p>
        </div>
      </div>
      <RealmMap state={state} />
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <SoundToggle />
        <Streak streak={streak} />
        <div className="level-badge flex items-center gap-2 rounded-lg px-3 py-1.5">
          <span className="text-lg" aria-hidden="true">
            ⭐
          </span>
          <span className="pixel-text text-sm text-white">{`Lv.${level}`}</span>
        </div>
        <div className="min-w-[80px] text-right">
          <p className="pixel-title text-xl text-yellow-400">
            <span aria-hidden="true">💎</span> <span key={xp} className="xp-counter-animate inline-block">{xp}</span>
            <span className="sr-only"> XP</span>
          </p>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
            <div
              className="level-progress-bar h-full rounded-full"
              style={{ width: `${xpForLevel > 0 ? Math.min(100, (100 * xpIntoLevel) / xpForLevel) : 100}%` }}
            />
          </div>
          <p className="mt-0.5 text-[10px] text-gray-500">{`${xpToNext} to next`}</p>
        </div>
      </div>
    </header>
  );
}
