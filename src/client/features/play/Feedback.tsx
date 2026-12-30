import type { AnswerResult } from '../../../shared/contracts/game.ts';

const TIMES_UP = "Time's up";
const outOfTime = (r: AnswerResult) => r.outcome === 'timeout' || (r.outcome === 'wrong' && r.given === '');

/** The result in words, for screen readers. */
export function describeResult(r: AnswerResult): string {
  const next = 'Press Enter or Space for next question.';
  const answer = `The correct answer was ${r.correctAnswer}.`;
  if (r.outcome === 'correct') return `Correct! You earned ${r.xpEarned} XP. ${next}`;
  if (r.outcome === 'partial') {
    return `Partially correct. ${r.correctCount} of ${r.totalCount} correct. You earned ${r.xpEarned} XP. ${answer} ${next}`;
  }
  return `${outOfTime(r) ? TIMES_UP : 'Incorrect'}. ${answer} ${next}`;
}

const GREEN = { box: 'border-green-500 bg-green-900/30', text: 'text-green-400', icon: '✓' };
const YELLOW = { box: 'border-yellow-500 bg-yellow-900/30', text: 'text-yellow-400', icon: '◐' };
const RED = { box: 'border-red-500 bg-red-900/30', text: 'text-red-400', icon: '✗' };

function look(r: AnswerResult) {
  if (r.outcome === 'correct') return { ...GREEN, title: `Correct! +${r.xpEarned} XP` };
  if (r.outcome === 'partial') {
    const percent = Math.round((100 * r.correctCount) / r.totalCount);
    return { ...YELLOW, title: `Partially Correct! ${r.correctCount}/${r.totalCount} (${percent}%) +${r.xpEarned} XP` };
  }
  if (r.outcome === 'skipped') return { ...YELLOW, icon: '⏭️', title: 'Question skipped' };
  return { ...RED, title: outOfTime(r) ? `${TIMES_UP}!` : 'Wrong!' };
}

export function Feedback({ result }: { result: AnswerResult }) {
  const { box, text, icon, title } = look(result);
  return (
    <div className={`mb-6 flex items-start gap-3 rounded-lg border-2 p-4 ${box}`}>
      <span className="text-3xl" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <p className={`text-lg font-bold ${text}`}>{title}</p>
        {result.explanation && <p className="whitespace-pre-wrap break-words text-sm text-gray-300">{result.explanation}</p>}
        {result.outcome !== 'correct' && (
          <p className="mt-2 text-sm">
            <span className="text-gray-400">Correct answer:</span>{' '}
            <span className="whitespace-pre-wrap break-words text-green-400">{result.correctAnswer}</span>
          </p>
        )}
      </div>
    </div>
  );
}
