import { sameText, straightQuotes } from '../../../shared/rules/checkAnswer.ts';
import { CODE_INPUT, type QuestionProps } from './types.ts';

export function CodeAnswer({ value, onChange, disabled, correct }: QuestionProps) {
  const mark = correct === null ? '' : sameText(value, correct) ? 'input-correct' : 'input-wrong';
  return (
    <label>
      <span className="mb-2 block text-sm text-gray-400">Fill in the blanks (comma-separated if multiple):</span>
      <input
        type="text"
        className={`code-editor w-full rounded-lg p-4 text-lg text-green-400 ${mark}`}
        placeholder="Enter your answer..."
        value={value}
        onChange={(event) => onChange(straightQuotes(event.target.value))}
        disabled={disabled}
        autoFocus
        {...CODE_INPUT}
      />
    </label>
  );
}
