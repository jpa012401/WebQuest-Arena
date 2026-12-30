import { useRef, type KeyboardEvent } from 'react';
import { sameText, straightQuotes } from '../../../shared/rules/checkAnswer.ts';
import { CODE_INPUT, splitParts, type QuestionProps } from './types.ts';

function Status({ filled, total }: { filled: number; total: number }) {
  if (filled === 0) return <span className="text-gray-500">Fill in all {total} blanks</span>;
  if (filled < total) return <span className="text-yellow-400">{`${filled}/${total} blanks filled`}</span>;
  return <span className="text-green-400">All blanks filled! Click Submit to check your answer.</span>;
}

export function MultiBlanks({ question, value, onChange, disabled, correct }: QuestionProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const total = question.blank_count ?? 0;
  // Not trimmed, so a space can be typed between two words.
  const typed = value.split(',');
  const blanks = Array.from({ length: total }, (_, i) => typed[i] ?? '');
  const answers = correct === null ? null : splitParts(correct, total);
  const pieces = (question.code_snippet ?? '').split(/_{3,}/);

  const change = (index: number, text: string) => {
    // A comma would push the rest of this blank into the next one.
    const clean = straightQuotes(text).replace(/,/g, '');
    onChange(blanks.map((blank, i) => (i === index ? clean : blank)).join(','));
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'Enter' || index === total - 1) return;
    event.preventDefault();
    inputs.current[index + 1]?.focus();
  };

  return (
    <>
      <p className="mb-3 text-sm text-gray-400">Fill in all the blanks (use Tab to move between inputs):</p>
      <pre className="code-editor mb-4 overflow-x-auto whitespace-pre-wrap rounded-lg p-4 text-sm">
        <code>
          {pieces.map((piece, i) => (
            <span key={i}>
              {piece}
              {i < pieces.length - 1 && <span className="code-blank">[Blank {i + 1}]</span>}
            </span>
          ))}
        </code>
      </pre>
      <div className="space-y-3">
        {blanks.map((blank, i) => {
          const isRight = answers && sameText(blank, answers[i]);
          return (
            <div key={i} className="flex flex-wrap items-center gap-3">
              <label htmlFor={`blank-${i}`} className="w-20 text-sm text-gray-400">
                Blank {i + 1}:
              </label>
              <input
                id={`blank-${i}`}
                ref={(element) => {
                  inputs.current[i] = element;
                }}
                type="text"
                className={`code-editor min-w-0 flex-1 rounded-lg p-3 text-lg text-green-400 ${answers ? (isRight ? 'input-correct' : 'input-wrong') : ''}`}
                placeholder={`Enter answer for blank ${i + 1}`}
                value={blank}
                onChange={(event) => change(i, event.target.value)}
                onKeyDown={(event) => onKeyDown(event, i)}
                disabled={disabled}
                autoFocus={i === 0}
                {...CODE_INPUT}
              />
              {answers && !isRight && <span className="text-sm text-green-400">{`→ ${answers[i]}`}</span>}
            </div>
          );
        })}
      </div>
      {!answers && (
        <p className="mt-4 text-sm">
          <Status filled={blanks.filter((b) => b.trim()).length} total={total} />
        </p>
      )}
    </>
  );
}
