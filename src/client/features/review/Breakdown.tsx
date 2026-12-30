import { DIFFICULTIES, QUESTION_TYPE_LABELS, REALMS, type QuestionType } from '../../../shared/rules/constants.ts';
import { formatSeconds } from '../../lib/format.ts';
import { STUDY_TIPS } from './learning.ts';
import { STRONG_PCT, type RealmStats, type ReviewStats } from './reviewStats.ts';

const TYPE_LOOK: Record<QuestionType, { icon: string; color: string }> = {
  mcq: { icon: '📝', color: '#3b82f6' },
  truefalse: { icon: '✓✗', color: '#22c55e' },
  code: { icon: '💻', color: '#f59e0b' },
  dragdrop: { icon: '🔀', color: '#a855f7' },
  spoterror: { icon: '🔍', color: '#ef4444' },
  outputpredict: { icon: '🖥️', color: '#06b6d4' },
  matching: { icon: '🔗', color: '#ec4899' },
  multiblanks: { icon: '🧩', color: '#eab308' },
  visualmatch: { icon: '🎨', color: '#8b5cf6' },
};

const Bar = ({ percent, color }: { percent: number; color: string }) => (
  <div className="type-bar flex-1">
    <div className="type-bar-fill" style={{ width: `${percent}%`, background: color }} />
  </div>
);

export const RealmCards = ({ stats }: { stats: ReviewStats }) => (
  <ul className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
    {stats.byRealm.map(({ realm, accuracy, correct, total }) => {
      const { icon, name, color } = REALMS[realm];
      const card = accuracy >= 80 ? 'retro-card' : accuracy >= 50 ? 'retro-card-yellow' : 'retro-card-red';
      return (
        <li key={realm} className={`${card} rounded-lg p-4 text-center`}>
          <div className="mb-2 text-3xl" aria-hidden="true">
            {icon}
          </div>
          <div className="mb-1 text-sm text-gray-400">{name}</div>
          <div className="text-2xl font-bold" style={{ color }}>{`${accuracy}%`}</div>
          <div className="text-xs text-gray-400">{`${correct}/${total}`}</div>
        </li>
      );
    })}
  </ul>
);

const RING = 2 * Math.PI * 36;

function TopicCard({ stats }: { stats: RealmStats }) {
  const { icon, name, topic, color } = REALMS[stats.realm];
  const isStrong = stats.accuracy >= STRONG_PCT;
  return (
    <li className={`topic-card p-4 ${isStrong ? 'strength' : 'weakness'}`}>
      <div className="flex items-start gap-4">
        <div className="relative flex-shrink-0" aria-hidden="true">
          <svg className="progress-ring h-20 w-20" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(100, 116, 139, 0.3)" strokeWidth="6" />
            <circle
              className="progress-ring-circle"
              cx="40"
              cy="40"
              r="36"
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeLinecap={stats.accuracy > 0 ? 'round' : 'butt'}
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - stats.accuracy / 100)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-2xl">{icon}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-white">{name}</h4>
            <span
              className={`rounded px-2 py-1 text-xs ${isStrong ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}
            >
              {isStrong ? '💪 Strong' : '⚠️ Needs Work'}
            </span>
          </div>
          <p className="mb-2 text-sm text-gray-400">{topic}</p>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="stat-pill">{`${stats.accuracy}% accuracy`}</span>
            <span className="stat-pill">{`${formatSeconds(stats.avgTimeMs)} avg time`}</span>
            <span className="stat-pill">{`${stats.xpEarned} XP`}</span>
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-700/50 pt-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs text-gray-400">By Question Type</p>
          <ul className="space-y-1">
            {stats.byType.map(({ type, accuracy }) => (
              <li key={type} className="flex items-center gap-2 text-xs">
                <span className="w-24 text-gray-400">{QUESTION_TYPE_LABELS[type]}</span>
                <Bar percent={accuracy} color={TYPE_LOOK[type].color} />
                <span className="w-9 text-right text-gray-300">{`${accuracy}%`}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 text-xs text-gray-400">By Difficulty</p>
          <ul className="flex justify-around">
            {stats.byDifficulty.map(({ difficulty, accuracy, correct, total }) => (
              <li key={difficulty} className="text-center">
                <div className="text-lg font-bold" style={{ color: DIFFICULTIES[difficulty - 1].color }}>{`${accuracy}%`}</div>
                <div className="text-xs text-gray-400">{`${DIFFICULTIES[difficulty - 1].label} (${correct}/${total})`}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 flex justify-between border-t border-slate-700/50 pt-3 text-xs text-gray-400">
        <span>{`Questions: ${stats.correct}/${stats.total} correct`}</span>
        <span>{`Time range: ${formatSeconds(stats.fastestMs)} - ${formatSeconds(stats.slowestMs)}`}</span>
      </p>
    </li>
  );
}

export function TopicBreakdown({ stats }: { stats: ReviewStats }) {
  const weak = stats.weakAreas.length;
  const best = Math.max(0, ...stats.byRealm.map((r) => r.accuracy));
  const totals = [
    ['Topics Covered', stats.byRealm.length, 'text-purple-400'],
    ['Avg Time/Question', formatSeconds(stats.avgTimeMs), 'text-cyan-400'],
    ['Answer XP Earned', stats.xpEarned, 'text-yellow-400'],
    ['Best Topic Accuracy', `${best}%`, 'text-green-400'],
  ];
  return (
    <details className="topic-breakdown-container mb-6 rounded-lg p-6" open>
      <summary className="breakdown-toggle -m-3 cursor-pointer rounded-lg p-3">
        <h3 className="pixel-text inline text-sm text-purple-400">📊 DETAILED TOPIC BREAKDOWN</h3>
        <span className="ml-3 inline-flex flex-wrap gap-2 align-middle">
          <span className="stat-pill text-green-400">{`💪 ${stats.byRealm.length - weak} Strengths`}</span>
          <span className="stat-pill text-red-400">{`⚠️ ${weak} Weak Areas`}</span>
        </span>
      </summary>
      <dl className="mb-6 mt-6 grid grid-cols-2 gap-4 border-t border-slate-700 pt-4 md:grid-cols-4">
        {totals.map(([label, value, color]) => (
          <div key={label} className="flex flex-col-reverse text-center">
            <dt className="text-xs text-gray-400">{label}</dt>
            <dd className={`text-3xl font-bold ${color}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <h4 className="mb-3 text-sm text-gray-400">🎯 Performance by Question Type</h4>
      <ul className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.byType.map(({ type, accuracy, correct, total, avgTimeMs }) => {
          const { icon, color } = TYPE_LOOK[type];
          return (
            <li key={type} className="rounded-lg bg-slate-800/50 p-3 text-center">
              <div className="mb-1 text-xl" aria-hidden="true">
                {icon}
              </div>
              <div className="mb-2 text-xs text-gray-400">{QUESTION_TYPE_LABELS[type]}</div>
              <div className="mb-1 text-2xl font-bold" style={{ color }}>{`${accuracy}%`}</div>
              <Bar percent={accuracy} color={color} />
              <div className="mt-2 text-xs text-gray-400">{`${correct}/${total} • ${formatSeconds(avgTimeMs)} avg`}</div>
            </li>
          );
        })}
      </ul>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[...stats.byRealm]
          .sort((a, b) => a.accuracy - b.accuracy)
          .map((realm) => (
            <TopicCard key={realm.realm} stats={realm} />
          ))}
      </ul>
    </details>
  );
}

export const WeakAreas = ({ areas }: { areas: RealmStats[] }) => (
  <section className="retro-card-purple mt-6 rounded-lg p-6">
    <h3 className="pixel-text mb-4 text-sm text-purple-400">AREAS FOR IMPROVEMENT</h3>
    {areas.length === 0 && (
      <div className="py-4 text-center">
        <div className="mb-2 text-4xl" aria-hidden="true">
          🎉
        </div>
        <p className="text-lg text-green-400">Excellent work! You&apos;ve mastered all topics!</p>
        <p className="mt-2 text-sm text-gray-400">Keep practicing to maintain your skills.</p>
      </div>
    )}
    <ul className="space-y-3">
      {areas.map(({ realm, accuracy, correct, total }) => {
        const { icon, name, topic, color } = REALMS[realm];
        return (
          <li key={realm} className="rounded-lg border-l-4 bg-slate-800/50 p-4" style={{ borderColor: color }}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl" aria-hidden="true">
                  {icon}
                </span>
                <div>
                  <div className="font-bold text-white">{name}</div>
                  <div className="text-sm text-gray-400">{topic}</div>
                </div>
              </div>
              <div className="text-right">
                <div className={`text-xl font-bold ${accuracy < 50 ? 'text-red-400' : 'text-yellow-400'}`}>{`${accuracy}%`}</div>
                <div className="text-xs text-gray-400">{`${correct}/${total} correct`}</div>
              </div>
            </div>
            <p className="text-sm text-gray-300">
              <strong>Tip:</strong> {STUDY_TIPS[realm]}
            </p>
          </li>
        );
      })}
    </ul>
  </section>
);
