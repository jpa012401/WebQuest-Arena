import type { KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { SessionOverview } from '../../shared/contracts/api.ts';
import type { Review, SessionSummary } from '../../shared/contracts/game.ts';
import { ErrorsTab, LoadError, OverviewTab, PlayersTab, QuestionsTab } from '../features/host/analyticsTabs.tsx';
import { ExportLinks } from '../features/host/ExportLinks.tsx';
import { StatusBadge } from '../features/host/StatusBadge.tsx';
import { ReviewContent } from '../features/review/ReviewContent.tsx';
import { formatSeconds } from '../lib/format.ts';
import { useLoad } from '../lib/useLoad.ts';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'players', label: 'Players' },
  { id: 'questions', label: 'Questions' },
  { id: 'errors', label: 'Common Errors' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const Loading = () => <p className="py-16 text-center text-xl text-gray-400">Loading...</p>;

function Picker() {
  const { data, error, reload } = useLoad<SessionSummary[]>('/api/host/sessions');
  return (
    <section className="retro-card mx-auto max-w-3xl rounded-lg p-6">
      <h1 className="pixel-text mb-4 text-lg text-yellow-400">SELECT A SESSION</h1>
      {error && <LoadError error={error} retry={reload} />}
      {!data && !error && <Loading />}
      {data?.length === 0 && (
        <p className="text-lg text-gray-400">
          No sessions yet.{' '}
          <Link to="/host" className="text-green-400 underline">
            Create one on the dashboard
          </Link>
        </p>
      )}
      <ul className="space-y-3">
        {data?.map((session) => (
          <li key={session.code}>
            <Link
              to={`?session=${session.code}`}
              className="flex items-center gap-3 rounded-lg border-2 border-slate-600 bg-slate-800/80 p-4 hover:border-green-500"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-bold">{session.name}</span>
                <span className="text-sm text-gray-400">
                  {`${session.code} · ${session.playerCount} players · ${new Date(session.createdAt).toLocaleString()}`}
                </span>
              </span>
              <StatusBadge status={session.status} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlayerReview({ id, back }: { id: string; back: string }) {
  const { data, error, reload } = useLoad<Review>(`/api/analytics/players/${id}`);
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 break-words text-2xl">
          {data && `${data.player.avatar} ${data.player.nickname} · ${data.player.totalXp} XP`}
        </h1>
        <Link to={back} className="text-lg text-green-400 underline">
          ◀ Back to players
        </Link>
      </div>
      {error && <LoadError error={error} retry={reload} />}
      {data ? <ReviewContent review={data} allowRetry={false} /> : !error && <Loading />}
    </>
  );
}

function Stats({ stats }: { stats: SessionOverview['stats'] }) {
  const hasAnswers = stats.totalAnswers > 0;
  const cards = [
    { label: 'Total Players', value: stats.totalPlayers, color: 'text-green-400' },
    { label: 'Finished', value: stats.finishedPlayers, color: 'text-blue-400' },
    { label: 'Accuracy', value: hasAnswers ? `${stats.accuracyPct}%` : '-', color: 'text-yellow-400' },
    { label: 'Avg XP', value: stats.avgXp, color: 'text-purple-400' },
    { label: 'Total Answers', value: stats.totalAnswers, color: 'text-cyan-400' },
    { label: 'Avg Time', value: hasAnswers ? formatSeconds(stats.avgTimeMs) : '-', color: 'text-orange-400' },
  ];
  return (
    <dl className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
      {cards.map(({ label, value, color }) => (
        <div key={label} className="retro-card flex flex-col-reverse rounded-lg p-4 text-center">
          <dt className="text-sm text-gray-400">{label}</dt>
          <dd className={`text-3xl font-bold ${color}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SessionAnalytics({ code, tab }: { code: string; tab: TabId }) {
  const path = `/api/analytics/sessions/${code}`;
  const { data, error, reload } = useLoad<SessionOverview>(path);
  const [, setSearch] = useSearchParams();

  if (error) {
    return (
      <>
        <LoadError error={error} retry={reload} />
        <Link to="/host/analytics" className="text-green-400 underline">
          All sessions
        </Link>
      </>
    );
  }
  if (!data) return <Loading />;

  const choose = (id: TabId) => setSearch({ session: code, tab: id }, { replace: true });

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex(({ id }) => id === tab);
    const targets: Partial<Record<string, number>> = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index + TABS.length - 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const to = targets[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(TABS[to].id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to].focus();
  }

  const { session, stats } = data;
  return (
    <>
      <div className="retro-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg p-6">
        <div className="min-w-0">
          <h1 className="mb-2 break-words text-2xl text-green-400">{session.name}</h1>
          <p className="flex items-center gap-4 text-gray-400">
            <span>
              Room: <span className="text-yellow-400">{session.code}</span>
            </span>
            <StatusBadge status={session.status} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/host/analytics" className="text-lg text-green-400 underline">
            All sessions
          </Link>
          <ExportLinks href={(format) => `${path}/export?format=${format}`} />
        </div>
      </div>
      <Stats stats={stats} />
      <div
        role="tablist"
        aria-label="Session analytics"
        className="mb-6 flex flex-wrap border-b border-slate-700"
        onKeyDown={onKeyDown}
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={id === tab}
            aria-controls="tab-panel"
            tabIndex={id === tab ? 0 : -1}
            className={`px-4 py-3 text-lg sm:px-6 ${id === tab ? 'tab-active' : 'text-gray-400 hover:text-white'}`}
            onClick={() => choose(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {tab === 'overview' && <OverviewTab overview={data} />}
        {tab === 'players' && (
          <PlayersTab path={path} playerLink={(id) => `?session=${code}&tab=players&player=${id}`} />
        )}
        {tab === 'questions' && <QuestionsTab path={path} />}
        {tab === 'errors' && <ErrorsTab path={path} />}
      </div>
    </>
  );
}

/** The address holds the session, tab and player, so refresh and Back keep the place. */
export function AnalyticsPage() {
  const [search] = useSearchParams();
  const session = search.get('session');
  const player = search.get('player');
  const code = session && encodeURIComponent(session);
  const tab = TABS.find(({ id }) => id === search.get('tab'))?.id ?? 'overview';
  return (
    <main className="mx-auto max-w-7xl p-6">
      {!code && <Picker />}
      {code && !player && <SessionAnalytics code={code} tab={tab} />}
      {code && player && (
        <PlayerReview id={encodeURIComponent(player)} back={`?session=${code}&tab=players`} />
      )}
    </main>
  );
}
