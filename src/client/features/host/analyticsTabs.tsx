import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { CommonError, PlayerStats, QuestionStats, SessionOverview } from '../../../shared/contracts/api.ts';
import { QUESTION_TYPE_LABELS, REALMS, type RealmId } from '../../../shared/rules/constants.ts';
import { formatSeconds } from '../../lib/format.ts';
import { useLoad } from '../../lib/useLoad.ts';
import { Leaderboard } from '../play/Leaderboard.tsx';

const accuracyColor = (pct: number) => (pct >= 70 ? 'text-green-400' : pct >= 50 ? 'text-yellow-400' : 'text-red-400');

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-lg text-gray-400">{children}</p>
);

export const LoadError = ({ error, retry }: { error: string; retry: () => Promise<void> }) => (
  <p className="py-4 text-red-400" role="alert">
    {error}{' '}
    <button type="button" className="underline" onClick={() => void retry()}>
      Try again
    </button>
  </p>
);

type ListProps<T> = { path: string; empty: string; children: (rows: T[]) => ReactNode };

function LoadedList<T>({ path, empty, children }: ListProps<T>) {
  const { data, error, reload } = useLoad<T[]>(path);
  if (error) return <LoadError error={error} retry={reload} />;
  if (!data) return <Empty>Loading...</Empty>;
  return data.length ? children(data) : <Empty>{empty}</Empty>;
}

const Table = ({ headings, children }: { headings: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left">
      <thead className="border-b border-slate-600 text-gray-400">
        <tr>
          {headings.map((heading) => (
            <th key={heading} scope="col" className="whitespace-nowrap px-3 py-3 font-normal">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

const RealmTag = ({ realm }: { realm: RealmId }) => (
  <span style={{ color: REALMS[realm].color }} title={REALMS[realm].name}>{`R${realm}`}</span>
);

export const OverviewTab = ({ overview: { realms, topPlayers } }: { overview: SessionOverview }) => (
  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
    <section className="retro-card-blue rounded-lg p-6">
      <h2 className="pixel-text mb-4 text-sm text-blue-400">REALM PERFORMANCE</h2>
      {realms.length === 0 && <Empty>No answers yet</Empty>}
      <ul className="space-y-4">
        {realms.map(({ realm, accuracyPct, correctAnswers, totalAnswers, avgTimeMs }) => (
          <li key={realm}>
            <p className="flex justify-between gap-3">
              <span>{`${REALMS[realm].icon} ${REALMS[realm].name}`}</span>
              <span className={accuracyColor(accuracyPct)}>{`${accuracyPct}%`}</span>
            </p>
            <div className="my-1 h-3 overflow-hidden rounded bg-slate-700" aria-hidden="true">
              <div className="h-full" style={{ width: `${accuracyPct}%`, backgroundColor: REALMS[realm].color }} />
            </div>
            <p className="text-sm text-gray-400">
              {`${correctAnswers} of ${totalAnswers} correct · ${formatSeconds(avgTimeMs)} on average`}
            </p>
          </li>
        ))}
      </ul>
    </section>
    <Leaderboard entries={topPlayers} title="TOP PERFORMERS" className="retro-card-purple self-start p-6" />
  </div>
);

type TabProps = { path: string };

export const PlayersTab = ({ path, playerLink }: TabProps & { playerLink: (id: string) => string }) => (
  <section className="retro-card rounded-lg p-6">
    <h2 className="pixel-text mb-4 text-sm text-green-400">PLAYER RESULTS</h2>
    <LoadedList<PlayerStats> path={`${path}/players`} empty="No players yet">
      {(players) => (
        <Table headings={['Rank', 'Player', 'Status', 'XP', 'Accuracy', 'Questions', 'Avg Time', 'Badges']}>
          {players.map((p) => (
            <tr key={p.id} className="question-row border-b border-slate-700">
              <td className="px-3 py-2">{p.rank}</td>
              <td className="whitespace-nowrap px-3 py-2">
                <span aria-hidden="true">{p.avatar} </span>
                <Link to={playerLink(p.id)} className="text-blue-400 underline">
                  {p.nickname}
                </Link>
              </td>
              <td className="px-3 py-2 capitalize">{p.status}</td>
              <td className="px-3 py-2 text-yellow-400">{p.xp}</td>
              <td className={`px-3 py-2 ${p.answered ? accuracyColor(p.accuracyPct) : 'text-gray-400'}`}>
                {p.answered ? `${p.accuracyPct}%` : '-'}
              </td>
              <td className="whitespace-nowrap px-3 py-2">{`${p.overall} / ${p.total}`}</td>
              <td className="px-3 py-2">{p.answered ? formatSeconds(p.avgTimeMs) : '-'}</td>
              <td className="px-3 py-2">
                {p.badges.map((badge) => (
                  <span key={badge.id} role="img" aria-label={badge.name} title={badge.name}>
                    {badge.icon}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </LoadedList>
  </section>
);

export const QuestionsTab = ({ path }: TabProps) => (
  <section className="retro-card rounded-lg p-6">
    <h2 className="pixel-text mb-4 text-sm text-green-400">QUESTION STATISTICS</h2>
    <p className="mb-4 text-gray-400">The questions students found hardest come first.</p>
    <LoadedList<QuestionStats> path={`${path}/questions`} empty="No answers yet">
      {(questions) => (
        <Table headings={['Realm', 'Question', 'Type', 'Attempts', 'Correct', 'Avg Time']}>
          {questions.map((q) => (
            <tr key={q.questionId} className="question-row border-b border-slate-700">
              <td className="px-3 py-2">
                <RealmTag realm={q.realm} />
              </td>
              <td className="min-w-[16rem] px-3 py-2">{q.question}</td>
              <td className="whitespace-nowrap px-3 py-2 text-gray-300">{QUESTION_TYPE_LABELS[q.type]}</td>
              <td className="px-3 py-2">{q.attempts}</td>
              <td className={`px-3 py-2 ${accuracyColor(q.accuracyPct)}`}>{`${q.accuracyPct}%`}</td>
              <td className="px-3 py-2">{formatSeconds(q.avgTimeMs)}</td>
            </tr>
          ))}
        </Table>
      )}
    </LoadedList>
  </section>
);

export const ErrorsTab = ({ path }: TabProps) => (
  <section className="retro-card-red rounded-lg p-6">
    <h2 className="pixel-text mb-4 text-sm text-red-400">MOST COMMON MISTAKES</h2>
    <LoadedList<CommonError> path={`${path}/common-errors`} empty="No mistakes to show yet">
      {(errors) => (
        <ol className="space-y-4">
          {errors.map((e) => (
            <li key={`${e.questionId} ${e.given}`} className="rounded border-2 border-slate-600 bg-slate-800/80 p-4">
              <p className="mb-2 flex justify-between gap-4 text-lg">
                <span className="min-w-0 break-words">
                  <RealmTag realm={e.realm} /> {e.question}
                </span>
                <span className="whitespace-nowrap text-red-400">{e.count === 1 ? 'once' : `${e.count} times`}</span>
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 break-words">
                <dt className="text-gray-400">Given:</dt>
                <dd className="min-w-0 text-red-300">{e.given}</dd>
                <dt className="text-gray-400">Correct:</dt>
                <dd className="min-w-0 text-green-300">{e.correctAnswer}</dd>
              </dl>
            </li>
          ))}
        </ol>
      )}
    </LoadedList>
  </section>
);
