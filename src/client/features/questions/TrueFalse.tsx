import { Choice } from './Choices.tsx';
import type { QuestionProps } from './types.ts';

const OPTIONS = [
  { option: 'True', sign: '✓', key: 'T' },
  { option: 'False', sign: '✗', key: 'F' },
];

export const TrueFalse = (props: QuestionProps) => (
  <div className="grid grid-cols-2 gap-4" role="radiogroup" aria-label="True or False">
    {OPTIONS.map(({ option, sign, key }, i) => (
      <Choice
        key={option}
        {...props}
        option={option}
        label={`${option}. Press ${key} to select.`}
        keys={`${key.toLowerCase()} ${i + 1}`}
        className="p-6 text-center text-xl"
      >
        <span className="mb-2 block text-4xl" aria-hidden="true">
          {sign}
        </span>
        {option.toUpperCase()} <span className="keyboard-shortcut-hint ml-1 text-xs text-gray-500">({key})</span>
      </Choice>
    ))}
  </div>
);
