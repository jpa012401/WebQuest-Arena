import type { ReactNode } from 'react';
import { sameText } from '../../../shared/rules/checkAnswer.ts';
import { letter } from '../../lib/format.ts';
import type { QuestionProps } from './types.ts';

type ChoiceProps = QuestionProps & {
  option: string;
  label: string;
  /** Shortcut keys, separated by spaces. */
  keys: string;
  className: string;
  children: ReactNode;
};

/** One answer of a pick-one question. */
export function Choice({ question, value, onChange, disabled, correct, option, label, keys, className, children }: ChoiceProps) {
  const selected = value === option;
  const removed = question.removed_options.includes(option);
  const isRight = correct !== null && sameText(option, correct);
  const mark = isRight ? 'correct' : correct !== null && selected ? 'wrong' : '';
  const spoken = isRight ? ' Correct answer.' : mark === 'wrong' ? ' Your answer, wrong.' : '';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label + spoken}
      data-option
      data-key={keys}
      disabled={disabled || removed}
      onClick={() => onChange(option)}
      className={`answer-option rounded-lg ${selected ? 'selected' : ''} ${mark} ${disabled ? 'disabled' : ''} ${removed ? 'option-eliminated' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

export const letterKeys = (i: number) => `${letter(i).toLowerCase()} ${i + 1}`;

export const LetterBox = ({ index }: { index: number }) => (
  <span
    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded bg-slate-600 text-sm font-bold"
    aria-hidden="true"
  >
    {letter(index)}
  </span>
);

/** Multiple choice, and output prediction with its options shown as code. */
export function Choices(props: QuestionProps) {
  const isOutput = props.question.type === 'outputpredict';
  return (
    <>
      {isOutput && <p className="mb-2 text-sm text-gray-400">What will this code output to the console?</p>}
      <div className="space-y-3" role="radiogroup" aria-label={isOutput ? 'Console output options' : 'Answer options'}>
        {(props.question.options ?? []).map((option, i) => (
          <Choice
            key={option}
            {...props}
            option={option}
            label={`Option ${letter(i)}: ${option}. Press ${letter(i)} or ${i + 1} to select.`}
            keys={letterKeys(i)}
            className="flex w-full items-center gap-4 p-4 text-left"
          >
            <LetterBox index={i} />
            {isOutput ? (
              <code className="min-w-0 flex-1 whitespace-pre-wrap break-words rounded bg-slate-900/50 px-3 py-1 font-mono text-lg text-cyan-300">
                {option}
              </code>
            ) : (
              <span className="min-w-0 flex-1 break-words text-lg">{option}</span>
            )}
          </Choice>
        ))}
      </div>
    </>
  );
}
