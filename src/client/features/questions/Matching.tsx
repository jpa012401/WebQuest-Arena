import { useState } from 'react';
import { sameText } from '../../../shared/rules/checkAnswer.ts';
import { useToast } from '../../components/Toast.tsx';
import { letter } from '../../lib/format.ts';
import { splitParts, type QuestionProps } from './types.ts';

function Status({ matched, total }: { matched: number; total: number }) {
  if (matched === 0) {
    return <span className="text-gray-500">Select an item on the left, then click its match on the right</span>;
  }
  if (matched < total) return <span className="text-yellow-400">{`${matched}/${total} pairs matched`}</span>;
  return <span className="text-green-400">{`All ${total} pairs matched! Click Submit to check your answer.`}</span>;
}

const ROW = 'answer-option flex w-full items-center gap-2 rounded-lg p-2 text-left sm:gap-3 sm:p-3';
const BOX = 'flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-xs';

export function Matching({ question, value, onChange, disabled, correct }: QuestionProps) {
  const toast = useToast();
  const [active, setActive] = useState<number | null>(null);
  const left = question.left_items ?? [];
  const right = question.right_items ?? [];
  const matches = splitParts(value, left.length);
  const answers = correct === null ? null : splitParts(correct, left.length);
  const isRight = (i: number) => answers !== null && matches[i] !== '' && sameText(matches[i], answers[i]);

  function match(item: string) {
    if (active === null) {
      toast('Select an item on the left first');
      return;
    }
    const next = matches.map((m, i) => (i === active ? item : m === item ? '' : m));
    setActive(null);
    onChange(next.some(Boolean) ? next.join(',') : '');
  }

  return (
    <>
      <p className="mb-3 text-sm text-gray-400">Click items on the right to match with items on the left:</p>
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        <div className="space-y-2">
          {left.map((item, i) => {
            const at = right.indexOf(matches[i]);
            const box = answers ? (isRight(i) ? 'bg-green-600' : 'bg-red-600') : at >= 0 ? 'bg-yellow-600' : 'bg-slate-700';
            const spoken = at >= 0 ? `matched with ${matches[i]}` : 'not matched';
            return (
              <button
                key={i}
                type="button"
                data-option
                data-key={i + 1}
                aria-pressed={active === i}
                aria-label={`${i + 1}: ${item}, ${spoken}${answers ? (isRight(i) ? ', right' : `, wrong, should be ${answers[i]}`) : ''}`}
                disabled={disabled}
                onClick={() => setActive(active === i ? null : i)}
                className={`${ROW} ${active === i ? 'selected' : ''} ${answers ? (isRight(i) ? 'correct' : 'wrong') : ''} ${disabled ? 'disabled' : ''}`}
              >
                <span className={`${BOX} bg-slate-600 font-bold`}>{i + 1}</span>
                <span className="min-w-0 flex-1 break-words text-sm">{item}</span>
                <span className={`${BOX} ${box}`}>{at >= 0 ? letter(at) : '?'}</span>
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          {right.map((item, i) => {
            const usedBy = matches.indexOf(item);
            const mark = answers && usedBy >= 0 ? (isRight(usedBy) ? 'correct' : 'wrong') : '';
            return (
              <button
                key={i}
                type="button"
                data-option
                data-key={i < 6 ? letter(i).toLowerCase() : undefined}
                aria-label={`${letter(i)}: ${item}`}
                disabled={disabled}
                onClick={() => match(item)}
                className={`${ROW} ${usedBy >= 0 && !answers ? 'selected' : ''} ${mark} ${disabled ? 'disabled' : ''}`}
              >
                <span className={`${BOX} bg-slate-600 font-bold`}>{letter(i)}</span>
                <span className="min-w-0 flex-1 break-words text-sm">{item}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!answers && (
        <p className="mt-4 text-sm">
          <Status matched={matches.filter(Boolean).length} total={left.length} />
        </p>
      )}
    </>
  );
}
