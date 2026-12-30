import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { announce } from '../../lib/announce.ts';
import { sound } from '../../lib/sound.ts';
import type { Popup } from './useGame.ts';

const GOLD = ['#facc15', '#fbbf24', '#f59e0b', '#fef3c7'];
const PURPLE = ['#8b5cf6', '#a78bfa', '#c4b5fd', '#facc15', '#fbbf24'];

/** A burst of dots from the middle of its parent. */
function Particles({ colors, count, spread }: { colors: string[]; count: number; spread: number }) {
  const [dots] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      color: colors[i % colors.length],
      x: (Math.random() - 0.5) * spread,
      delay: Math.random() * 0.3,
    })),
  );
  return (
    <span aria-hidden="true">
      {dots.map(({ color, x, delay }, i) => {
        const style = { left: '50%', top: '50%', background: color, animationDelay: `${delay}s`, '--particle-x': `${x}px` };
        return <span key={i} className="xp-particle" style={style as CSSProperties} />;
      })}
    </span>
  );
}

function XpEarned({ baseXp, result }: Extract<Popup, { kind: 'xp' }>) {
  const { xpEarned, speedBonus, multiplier, hintPenaltyPct, outcome, correctCount, totalCount } = result;
  return (
    <div className="pointer-events-none fixed left-1/2 top-1/3 z-[45] -translate-x-1/2">
      <div className="xp-gained-notification pop-in min-w-[200px] rounded-lg p-4 text-center">
        <Particles colors={GOLD} count={8} spread={160} />
        <p className="pixel-text mb-1 text-xs text-yellow-900">XP EARNED</p>
        <p className="pixel-title text-2xl text-yellow-900">{`+${xpEarned}`}</p>
        <div className="mt-2 space-y-1 text-sm text-yellow-800">
          <p>{`Base: +${baseXp}`}</p>
          {speedBonus > 0 && <p className="text-green-800">{`⚡ Speed: +${speedBonus}`}</p>}
          {multiplier > 1 && <p className="text-orange-800">{`🔥 Streak: x${multiplier}`}</p>}
          {hintPenaltyPct > 0 && <p className="text-purple-800">{`💡 Hint: -${hintPenaltyPct}%`}</p>}
          {outcome === 'partial' && <p>{`◐ Partial: ${Math.round((100 * correctCount) / totalCount)}%`}</p>}
        </div>
      </div>
      <p className="xp-float pixel-title absolute inset-x-0 -top-10 text-center text-3xl text-yellow-400" aria-hidden="true">
        {`+${xpEarned} XP`}
      </p>
    </div>
  );
}

function LevelUp({ level }: Extract<Popup, { kind: 'level' }>) {
  const article = /^[AEIOU]/.test(level.title) ? 'an' : 'a';
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/80 text-center">
      <div className="level-burst absolute h-32 w-32 rounded-full bg-purple-500/30" />
      <Particles colors={PURPLE} count={20} spread={200} />
      <div className="level-up-animate relative">
        <div className="mb-4 text-6xl" aria-hidden="true">
          ⬆️
        </div>
        <p className="pixel-title mb-2 text-2xl text-purple-400">LEVEL UP!</p>
        <p className="level-badge pixel-title mb-4 inline-block rounded-lg px-6 py-3 text-3xl text-white">
          {`Level ${level.level}`}
        </p>
        <p className="text-lg text-gray-400">{`You are now ${article} ${level.title}!`}</p>
      </div>
    </div>
  );
}

/** At the top, where it doesn't cover the next question. */
const BadgesEarned = ({ badges }: Extract<Popup, { kind: 'badges' }>) => (
  <div className="pointer-events-none fixed inset-x-0 top-3 z-[105] flex justify-center px-4">
    <div className="retro-card-yellow badge-earned rounded-lg p-2 text-center sm:p-4">
      <p className="pixel-text mb-2 text-xs text-yellow-400">{badges.length > 1 ? 'BADGES EARNED!' : 'BADGE EARNED!'}</p>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {badges.map((badge) => (
          <li key={badge.id} className="max-w-[10rem]">
            <span className="block text-2xl sm:text-4xl" aria-hidden="true">
              {badge.icon}
            </span>
            <span className="block font-bold text-white sm:text-lg">{badge.name}</span>
            <span className="hidden text-sm text-gray-400 sm:block">{badge.description}</span>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

const SHOWN_MS = { xp: 1500, level: 2500, badges: 3000 };

/** Shows one popup for a while, then asks for the next. */
export function PopupView({ popup, onDone }: { popup: Popup; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (popup.kind === 'level') {
      sound.levelUp();
      announce(`Level up! Level ${popup.level.level}, ${popup.level.title}.`);
    }
    if (popup.kind === 'badges') {
      sound.badge();
      announce(`Badges earned: ${popup.badges.map((b) => b.name).join(', ')}.`);
    }
    const timer = setTimeout(() => done.current(), SHOWN_MS[popup.kind]);
    return () => clearTimeout(timer);
  }, [popup]);

  switch (popup.kind) {
    case 'xp':
      return <XpEarned {...popup} />;
    case 'level':
      return <LevelUp {...popup} />;
    case 'badges':
      return <BadgesEarned {...popup} />;
  }
}
