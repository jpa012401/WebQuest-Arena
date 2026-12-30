import type { ComponentType } from 'react';
import type { QuestionType } from '../../../shared/rules/constants.ts';
import { Choices } from './Choices.tsx';
import { CodeAnswer } from './CodeAnswer.tsx';
import { Matching } from './Matching.tsx';
import { MultiBlanks } from './MultiBlanks.tsx';
import { Ordering } from './Ordering.tsx';
import { SpotError } from './SpotError.tsx';
import { TrueFalse } from './TrueFalse.tsx';
import type { QuestionProps } from './types.ts';
import { VisualMatch } from './VisualMatch.tsx';

const VIEWS: Record<QuestionType, ComponentType<QuestionProps>> = {
  mcq: Choices,
  truefalse: TrueFalse,
  code: CodeAnswer,
  dragdrop: Ordering,
  spoterror: SpotError,
  outputpredict: Choices,
  matching: Matching,
  multiblanks: MultiBlanks,
  visualmatch: VisualMatch,
};

/** These draw their code themselves. */
const OWN_CODE: QuestionType[] = ['spoterror', 'multiblanks', 'visualmatch'];

/** A question with its answer area. Give it a `key` of the question's ID, so nothing carries over. */
export function QuestionView(props: QuestionProps) {
  const { type, question, code_snippet } = props.question;
  const Answer = VIEWS[type];
  return (
    <>
      <h2 className="mb-6 whitespace-pre-wrap break-words text-xl leading-relaxed text-white">{question}</h2>
      {code_snippet && !OWN_CODE.includes(type) && (
        <pre className="code-editor mb-6 overflow-x-auto rounded-lg p-4 text-sm">
          <code>{code_snippet}</code>
        </pre>
      )}
      <Answer {...props} />
    </>
  );
}
