import { announce } from '../../lib/announce.ts';
import { splitParts, type QuestionProps } from './types.ts';

function Status({ selected, total }: { selected: number; total: number }) {
  if (selected === 0) return <span className="text-gray-400">{`Select ${total} line${total > 1 ? 's' : ''} with errors`}</span>;
  if (selected < total) {
    return <span className="text-yellow-400">{`${selected}/${total} lines selected - select ${total - selected} more`}</span>;
  }
  if (selected === total) return <span className="text-green-400">{`${selected}/${total} lines selected ✓`}</span>;
  return <span className="text-orange-400">{`${selected}/${total} lines selected (${selected - total} extra)`}</span>;
}

export function SpotError({ question, value, onChange, disabled, correct }: QuestionProps) {
  const several = question.multi_select;
  const total = question.error_count ?? 1;
  const lines = (question.code_snippet ?? '').split('\n');
  const chosen = value ? value.split(',').map(Number) : [];
  const answers = correct === null ? null : splitParts(correct, total).map(Number);

  function choose(line: number) {
    if (!several) {
      onChange(String(line));
      return;
    }
    const isOn = chosen.includes(line);
    const next = isOn ? chosen.filter((n) => n !== line) : [...chosen, line].sort((a, b) => a - b);
    announce(`Line ${line} ${isOn ? 'deselected' : 'selected'}`);
    onChange(next.join(','));
  }

  return (
    <>
      <p className="mb-2 text-sm text-gray-400">
        {several ? `Click on the lines with errors (${total} errors to find):` : 'Click on the line with the error:'}
      </p>
      <div
        className="space-y-1"
        role={several ? 'group' : 'radiogroup'}
        aria-label={several ? 'Code lines with errors to select' : 'Code lines - select the error line'}
      >
        {lines.map((text, i) => {
          const line = i + 1;
          const isOn = chosen.includes(line);
          const isError = answers?.includes(line) ?? false;
          const mark = !answers ? '' : isError ? (isOn ? 'correct' : 'missed-error') : isOn ? 'wrong' : '';
          const sign = !answers ? (isOn ? '✓' : '') : isError ? (isOn ? '✓' : '!') : isOn ? '✗' : '';
          const spoken = { correct: ' Found.', 'missed-error': ' Missed error.', wrong: ' No error here.', '': '' }[mark];
          return (
            <button
              key={line}
              type="button"
              role={several ? 'checkbox' : 'radio'}
              aria-checked={isOn}
              aria-label={`Line ${line}: ${text.trim() || 'empty line'}.${line <= 9 ? ` Press ${line} to ${several ? 'toggle' : 'select'}.` : ''}${spoken}`}
              data-option
              data-key={line <= 9 ? line : undefined}
              disabled={disabled}
              onClick={() => choose(line)}
              className={`answer-option flex w-full items-center gap-2 rounded p-2 text-left font-mono text-sm ${isOn && !answers ? 'selected' : ''} ${mark} ${disabled ? 'disabled' : ''}`}
            >
              <span className="w-6 flex-shrink-0 text-gray-500">{line}</span>
              {several && (
                <span className="multi-select-indicator mr-1 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border border-gray-500 text-xs">
                  {sign}
                </span>
              )}
              <code className="min-w-0 flex-1 whitespace-pre-wrap break-words">{text || ' '}</code>
              {mark === 'missed-error' && <span className="ml-2 text-xs text-yellow-400">← error line</span>}
            </button>
          );
        })}
      </div>
      {several && !answers && (
        <p className="mt-2 text-sm">
          <Status selected={chosen.length} total={total} />
        </p>
      )}
    </>
  );
}
