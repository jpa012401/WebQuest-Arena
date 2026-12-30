import { useEffect, useMemo, useState } from 'react';
import type { Review } from '../../../shared/contracts/game.ts';
import { REALMS, type RealmId } from '../../../shared/rules/constants.ts';
import { Button } from '../../components/Button.tsx';
import { Overlay } from '../../components/Overlay.tsx';
import { RealmCards, TopicBreakdown, WeakAreas } from './Breakdown.tsx';
import type { ReviewAnswer } from './learning.ts';
import { AnswerReview, ending, Retry } from './QuestionReview.tsx';
import { reviewStats } from './reviewStats.ts';

/** Attempts at one question in retry mode. */
type Tries = { attempts: number; isFixed: boolean };

function useArrowKeys(go: (step: -1 | 1) => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });
}

function dotLook(answer: ReviewAnswer, isFixed: boolean) {
  if (answer.outcome === 'correct') return { look: 'correct', spoken: 'correct' };
  if (isFixed) return { look: 'retried', spoken: 'corrected in retry' };
  if (answer.outcome === 'partial') return { look: 'border-yellow-500 bg-yellow-600', spoken: 'partially correct' };
  return { look: 'incorrect', spoken: 'wrong' };
}

/** One student's finished questions, one at a time. */
export function ReviewContent({ review, allowRetry }: { review: Review; allowRetry: boolean }) {
  const { answers } = review;
  const stats = useMemo(() => reviewStats(review), [review]);
  const [realm, setRealm] = useState<RealmId | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [tries, setTries] = useState<Record<number, Tries | undefined>>({});
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [currentId, setCurrentId] = useState<number | null>(null);

  const toFix = answers.filter((a) => a.outcome !== 'correct');
  const isFixed = (a: ReviewAnswer) => tries[a.questionId]?.isFixed ?? false;
  const fixedCount = toFix.filter(isFixed).length;
  const list = isRetrying ? toFix : answers.filter((a) => realm === null || a.question.realm === realm);
  const index = Math.max(0, list.findIndex((a) => a.questionId === currentId));

  const go = (to: number) => {
    if (to >= 0 && to < list.length) setCurrentId(list[to].questionId);
  };
  useArrowKeys((step) => go(index + step));

  if (answers.length === 0) return <p className="py-16 text-center text-xl text-gray-400">No questions answered yet.</p>;

  const answer = list[index];
  const { icon, name } = REALMS[answer.question.realm];
  const { text, color } = ending(answer);

  function toggleRetry() {
    setCurrentId(isRetrying ? null : (toFix.find((a) => !isFixed(a))?.questionId ?? null));
    setIsRetrying(!isRetrying);
    setRealm(null);
  }

  function recordTry(isCorrect: boolean) {
    const { questionId } = answer;
    setTries((all) => ({ ...all, [questionId]: { attempts: (all[questionId]?.attempts ?? 0) + 1, isFixed: isCorrect } }));
  }

  function nextToFix() {
    const next = [...list.slice(index + 1), ...list.slice(0, index)].find((a) => !isFixed(a));
    if (next) setCurrentId(next.questionId);
    else if (isFixed(answer)) setIsCelebrating(true);
  }

  const tabs = [
    { id: null, label: 'All', count: answers.length },
    ...stats.byRealm.map((r) => ({ id: r.realm, label: REALMS[r.realm].name, count: r.total })),
  ];

  return (
    <>
      <section className="retro-card mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg p-6">
        <dl className="flex flex-wrap items-center gap-8 text-center">
          <div className="flex flex-col-reverse">
            <dt className="text-gray-400">Accuracy</dt>
            <dd
              className={`text-5xl font-bold ${stats.accuracy >= 70 ? 'text-green-400' : stats.accuracy >= 50 ? 'text-yellow-400' : 'text-red-400'}`}
            >{`${stats.accuracy}%`}</dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="text-sm text-gray-400">Correct</dt>
            <dd className="text-3xl font-bold text-green-400">{stats.correct}</dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="text-sm text-gray-400">Incorrect</dt>
            <dd className="text-3xl font-bold text-red-400">{stats.incorrect}</dd>
          </div>
        </dl>
        {allowRetry && toFix.length > 0 && (
          <div className="flex flex-col items-end gap-2">
            <Button color={isRetrying ? 'red' : 'yellow'} className="px-6 py-3 text-lg" onClick={toggleRetry}>
              {isRetrying ? 'Exit Retry Mode' : `🔄 Retry Wrong Answers (${toFix.length - fixedCount})`}
            </Button>
            {isRetrying && <p className="text-sm text-gray-300">{`Corrected: ${fixedCount} / ${toFix.length}`}</p>}
          </div>
        )}
      </section>

      <RealmCards stats={stats} />
      <TopicBreakdown stats={stats} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <nav className="retro-card-blue self-start rounded-lg p-4 lg:sticky lg:top-4" aria-label="Question list">
          <h3 className="pixel-text mb-4 text-sm text-blue-400">{isRetrying ? 'TO CORRECT' : 'QUESTIONS'}</h3>
          {!isRetrying && (
            <div className="mb-4 flex flex-wrap gap-1">
              {tabs.map(({ id, label, count }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={realm === id}
                  aria-label={`${label}, ${count} questions`}
                  title={label}
                  className={`realm-tab rounded px-3 py-2 text-sm ${realm === id ? 'active' : ''}`}
                  onClick={() => {
                    setRealm(id);
                    setCurrentId(null);
                  }}
                >
                  {id === null ? 'All' : REALMS[id].icon}
                </button>
              ))}
            </div>
          )}
          <ol className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5" aria-label="Questions">
            {list.map((a, i) => {
              const number = answers.indexOf(a) + 1;
              const { look, spoken } = dotLook(a, isFixed(a));
              return (
                <li key={a.questionId}>
                  <button
                    type="button"
                    aria-label={`Question ${number}, ${spoken}`}
                    aria-current={i === index ? 'true' : undefined}
                    className={`question-dot h-9 w-9 rounded-full border-2 text-sm font-bold text-white ${look} ${i === index ? 'active' : ''}`}
                    onClick={() => go(i)}
                  >
                    {number}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="min-w-0 lg:col-span-3">
          <section
            className={`retro-card rounded-lg p-4 sm:p-6 ${isRetrying ? 'border-amber-500' : ''}`}
            aria-label="Question review"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl" aria-hidden="true">
                  {icon}
                </span>
                <div>
                  <p className="pixel-text text-sm text-gray-400">{name}</p>
                  <p className="text-lg text-gray-300">{`Question ${index + 1} of ${list.length}`}</p>
                </div>
              </div>
              <p role="status" className="flex items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-white ${color}`}>{text}</span>
                {answer.xpEarned > 0 && <span className="text-green-400">{`+${answer.xpEarned} XP`}</span>}
              </p>
            </div>
            {isRetrying ? (
              <Retry
                key={answer.questionId}
                answer={answer}
                attempts={tries[answer.questionId]?.attempts ?? 0}
                isFixed={isFixed(answer)}
                onAttempt={recordTry}
                onNext={nextToFix}
              />
            ) : (
              <AnswerReview key={answer.questionId} answer={answer} />
            )}
            <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-700 pt-4">
              <Button color="slate" className="px-4 py-3 text-lg sm:px-6" disabled={index === 0} onClick={() => go(index - 1)}>
                ◀ Previous
              </Button>
              <p className="hidden text-gray-400 sm:block">Use arrow keys to navigate</p>
              <Button
                color="slate"
                className="px-4 py-3 text-lg sm:px-6"
                disabled={index === list.length - 1}
                onClick={() => go(index + 1)}
              >
                Next ▶
              </Button>
            </div>
          </section>
          <WeakAreas areas={stats.weakAreas} />
        </div>
      </div>

      {isCelebrating && (
        <Overlay label="ALL CORRECTED!">
          <div className="retro-card pop-in max-w-md rounded-lg p-8">
            <div className="mb-4 text-6xl" aria-hidden="true">
              🎉
            </div>
            <h2 className="pixel-title mb-4 text-2xl text-green-400">ALL CORRECTED!</h2>
            <p className="mb-6 text-xl text-gray-300">
              {`You've corrected every wrong answer! Total attempts: ${toFix.reduce((sum, a) => sum + (tries[a.questionId]?.attempts ?? 0), 0)}`}
            </p>
            <Button
              onClick={() => {
                setIsCelebrating(false);
                toggleRetry();
              }}
            >
              Continue Reviewing
            </Button>
          </div>
        </Overlay>
      )}
    </>
  );
}
