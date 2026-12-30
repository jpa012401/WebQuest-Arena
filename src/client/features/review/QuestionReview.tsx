import { useState, type ReactNode } from 'react';
import { DIFFICULTIES } from '../../../shared/rules/constants.ts';
import { checkAnswer } from '../../../shared/rules/checkAnswer.ts';
import { makeOrder, toPublicQuestion, type OptionOrder } from '../../../shared/rules/publicQuestion.ts';
import { Button } from '../../components/Button.tsx';
import { useToast } from '../../components/Toast.tsx';
import { announce } from '../../lib/announce.ts';
import { sound } from '../../lib/sound.ts';
import { QuestionView } from '../questions/QuestionView.tsx';
import { hasAnswer, initialValue } from '../questions/types.ts';
import { useQuestionKeys } from '../questions/useQuestionKeys.ts';
import { commonMistake, filledCode, learningLinks, proTip, topicTags, type ReviewAnswer } from './learning.ts';

const IN_ORDER: OptionOrder = { options: null, right_items: null };

/** How the question ended, in words and colour. */
export function ending({ outcome, given, correctCount, totalCount }: ReviewAnswer) {
  switch (outcome) {
    case 'correct':
      return { text: '✓ Correct', color: 'bg-green-600' };
    case 'partial':
      return { text: `◐ Partially correct (${correctCount}/${totalCount})`, color: 'bg-yellow-700' };
    case 'skipped':
      return { text: '⏭️ Skipped', color: 'bg-slate-600' };
    case 'timeout':
      return { text: '⏰ No answer', color: 'bg-red-600' };
    case 'wrong':
      return { text: given ? '✗ Incorrect' : '⏰ No answer', color: 'bg-red-600' };
  }
}

const Part = ({ icon, title, className = '', children }: { icon: string; title: string; className?: string; children: ReactNode }) => (
  <div className={className}>
    <h5 className="explanation-section-title">
      <span aria-hidden="true">{icon}</span> {title}
    </h5>
    {children}
  </div>
);

function Explanation({ answer }: { answer: ReviewAnswer }) {
  const { question: q } = answer;
  const { label, color } = DIFFICULTIES[q.difficulty - 1];
  const code = filledCode(q);
  const mistake = commonMistake(answer);
  return (
    <details className="explanation-container" open>
      <summary className="explanation-header cursor-pointer p-4">
        <h4 className="inline text-lg font-bold text-blue-400">💡 Detailed Explanation</h4>
        <span className="difficulty-badge ml-3 border" style={{ color, borderColor: color }}>
          {`${'⭐'.repeat(q.difficulty)} ${label}`}
        </span>
      </summary>
      <div className="space-y-4 p-4">
        <ul className="flex flex-wrap gap-1">
          {topicTags(q).map((tag) => (
            <li key={tag} className="topic-tag">
              {tag}
            </li>
          ))}
        </ul>
        <Part icon="📚" title="Key Concept" className="key-concept">
          <p className="whitespace-pre-wrap break-words text-lg leading-relaxed text-gray-200">
            {q.explanation ?? 'No explanation available for this question.'}
          </p>
        </Part>
        {code && (
          <Part icon="💻" title="Correct Code Example">
            <pre className="explanation-code whitespace-pre-wrap break-words">{code}</pre>
          </Part>
        )}
        {mistake && (
          <Part icon="⚠️" title="Common Mistake" className="common-mistake">
            <p className="break-words text-gray-200">{mistake}</p>
          </Part>
        )}
        <Part icon="💎" title="Pro Tip" className="pro-tip">
          <p className="text-gray-200">{proTip(q)}</p>
        </Part>
        <Part icon="🔗" title="Learn More (needs internet)" className="border-t border-slate-700 pt-4">
          <div className="flex flex-wrap gap-2">
            {learningLinks(q).map(({ title, url, icon }) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="learn-more-link">
                <span aria-hidden="true">{icon}</span> {title} <span aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        </Part>
      </div>
    </details>
  );
}

/** What the student answered, the right answer, and why. */
export function AnswerReview({ answer }: { answer: ReviewAnswer }) {
  const { question: q, given, outcome } = answer;
  // An ordering question always shows some order, so without an answer it shows the right one.
  const value = q.type === 'dragdrop' && !given ? q.correct_answer : given;
  return (
    <>
      <div className="mb-6">
        <QuestionView
          question={toPublicQuestion(q, IN_ORDER, [])}
          value={value}
          onChange={() => {}}
          disabled
          correct={q.correct_answer}
        />
        {outcome !== 'correct' && (
          <p className="mt-4 rounded-lg border-2 border-green-500 bg-green-900/20 p-4">
            <span className="mb-1 block text-sm text-gray-400">Correct Answer:</span>
            <span className="whitespace-pre-wrap break-words font-mono text-lg">{q.correct_answer}</span>
          </p>
        )}
      </div>
      <Explanation answer={answer} />
    </>
  );
}

type RetryProps = {
  answer: ReviewAnswer;
  attempts: number;
  isFixed: boolean;
  onAttempt: (isCorrect: boolean) => void;
  onNext: () => void;
};

/** Another try at one question. It is checked here and never reaches the server. */
export function Retry({ answer, attempts, isFixed, onAttempt, onNext }: RetryProps) {
  const { question: q } = answer;
  const toast = useToast();
  const [shown] = useState(() => toPublicQuestion(q, makeOrder(q, Math.random), []));
  const [value, setValue] = useState(() => (isFixed ? q.correct_answer : initialValue(shown)));
  const [missed, setMissed] = useState(false);
  const isDone = isFixed || missed;

  function submit() {
    if (!hasAnswer(shown, value)) {
      toast('Please select or enter an answer', 'warning');
      return;
    }
    const { isCorrect } = checkAnswer(q, value);
    if (isCorrect) sound.correct();
    else sound.wrong();
    announce(isCorrect ? 'Correct! Great job!' : `Not quite. The correct answer is: ${q.correct_answer}`);
    setMissed(!isCorrect);
    onAttempt(isCorrect);
  }

  function tryAgain() {
    setMissed(false);
    setValue(initialValue(shown));
  }

  useQuestionKeys({ enabled: true, answered: isDone, onSubmit: submit, onNext, onHint: () => {} });

  return (
    <>
      <QuestionView
        question={shown}
        value={value}
        onChange={setValue}
        disabled={isDone}
        correct={isDone ? q.correct_answer : null}
      />
      {isFixed && (
        <p className="mt-4 rounded-lg border-2 border-green-500 bg-green-900/50 p-3 text-green-300">
          {`Correct! Great job! (${attempts === 1 ? 'first try' : `${attempts} attempts`})`}
        </p>
      )}
      {missed && !isFixed && (
        <p className="mt-4 whitespace-pre-wrap break-words rounded-lg border-2 border-red-500 bg-red-900/50 p-3 text-red-300">
          Not quite. The correct answer is: <strong>{q.correct_answer}</strong>
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        {!isDone && (
          <Button color="yellow" className="px-6 py-2 text-lg" onClick={submit}>
            Submit Answer
          </Button>
        )}
        {missed && !isFixed && (
          <Button color="yellow" className="px-6 py-2 text-lg" onClick={tryAgain}>
            Try Again
          </Button>
        )}
        <Button color="slate" className="px-6 py-2 text-lg" onClick={onNext}>
          {isDone ? 'Next Question' : 'Skip'}
        </Button>
      </div>
    </>
  );
}
