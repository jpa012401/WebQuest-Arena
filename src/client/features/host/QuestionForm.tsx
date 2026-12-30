import { useState, type ReactNode, type SubmitEvent } from 'react';
import type { SavedQuestion } from '../../../shared/contracts/api.ts';
import { validateQuestion, type Question } from '../../../shared/contracts/question.ts';
import {
  ALL_REALMS,
  DIFFICULTIES,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  REALMS,
  type QuestionType,
} from '../../../shared/rules/constants.ts';
import { Button } from '../../components/Button.tsx';
import { Modal } from '../../components/Modal.tsx';
import { useToast } from '../../components/Toast.tsx';
import { api } from '../../lib/api.ts';
import { messageOf } from '../../lib/failure.ts';

const LABELS: Record<string, string> = {
  realm: 'Realm',
  type: 'Type',
  difficulty: 'Difficulty',
  question: 'Question text',
  options: 'Options',
  correct_answer: 'Correct answer',
  explanation: 'Explanation',
  code_snippet: 'Code snippet',
  xp_value: 'XP',
  time_limit: 'Time limit (seconds)',
  left_items: 'Left items',
  right_items: 'Right items',
  hint: 'Hint',
  hint_penalty: 'Hint penalty (%)',
};

const ANSWER_HELP: Record<QuestionType, string> = {
  mcq: 'Exactly as written in the options',
  truefalse: '',
  code: 'What goes in the blank',
  dragdrop: 'Every option in the right order, with commas between. Leave empty if they are listed in order',
  spoterror: 'The number of the wrong line, counting from 1. Put commas between several lines',
  outputpredict: 'Exactly as written in the options',
  matching: 'The right item for each left item, with commas between. Leave empty if the lines already match',
  multiblanks: 'The answer for each blank in order, with commas between',
  visualmatch: 'Exactly as written in the options',
};

const HAS_OPTIONS: readonly QuestionType[] = ['mcq', 'dragdrop', 'outputpredict', 'visualmatch'];
const HAS_CODE: readonly QuestionType[] = ['code', 'spoterror', 'multiblanks', 'outputpredict', 'visualmatch'];
const HAS_PARTIAL_CREDIT: readonly QuestionType[] = ['code', 'dragdrop', 'matching', 'multiblanks', 'spoterror'];

const INPUT = 'retro-input w-full rounded px-3 py-2 text-lg text-gray-100';
const SELECT = 'retro-select w-full rounded px-3 py-2 text-lg text-gray-100';

/** "correct_answer: is wrong" becomes "Correct answer: is wrong". */
const withLabel = (message: string) => message.replace(/^\w+(?=[:.])/, (field) => LABELS[field] ?? field);

/** The form's values as a question. Fields the form doesn't show keep what `original` has. */
function read(form: HTMLFormElement, type: QuestionType, original: Question | null) {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    // Older browsers give textarea lines back with \r\n.
    return typeof value === 'string' ? value.replace(/\r\n/g, '\n') : '';
  };
  const lines = (name: string) =>
    text(name)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  const inOrder = type === 'dragdrop' ? lines('options') : type === 'matching' ? lines('right_items') : [];
  return {
    ...(original?.type === type ? original : {}),
    type,
    realm: Number(text('realm')),
    difficulty: Number(text('difficulty')),
    question: text('question'),
    correct_answer: text('correct_answer').trim() || inOrder.join(','),
    explanation: text('explanation'),
    xp_value: Number(text('xp_value')),
    time_limit: Number(text('time_limit')),
    hint: text('hint'),
    hint_penalty: Number(text('hint_penalty')),
    ...(data.has('options') && { options: lines('options') }),
    ...(data.has('code_snippet') && { code_snippet: text('code_snippet') }),
    ...(data.has('left_items') && { left_items: lines('left_items'), right_items: lines('right_items') }),
    ...(HAS_PARTIAL_CREDIT.includes(type) && { partial_credit: data.has('partial_credit') }),
    ...(type === 'spoterror' && { multi_select: data.has('multi_select') }),
  };
}

type FieldProps = { name: string; note?: string; help?: string; children: ReactNode };
const Field = ({ name, note, help, children }: FieldProps) => (
  <div>
    <label className="mb-1 block text-sm text-gray-400" htmlFor={`q-${name}`}>
      {LABELS[name]}
      {note && ` (${note})`}
    </label>
    {children}
    {help && (
      <p id={`q-${name}-help`} className="mt-1 text-sm text-gray-400">
        {help}
      </p>
    )}
  </div>
);

type AreaProps = Omit<FieldProps, 'children'> & { value?: string | null; rows?: number; code?: boolean };
const Area = ({ value, rows = 2, code = false, ...field }: AreaProps) => (
  <Field {...field}>
    <textarea
      id={`q-${field.name}`}
      name={field.name}
      rows={rows}
      defaultValue={value ?? ''}
      spellCheck={!code}
      aria-describedby={field.help && `q-${field.name}-help`}
      className={`retro-input w-full rounded px-3 py-2 text-gray-100 ${code ? 'font-mono text-base' : 'text-lg'}`}
    />
  </Field>
);

type NumberProps = { name: string; value: number; min: number; max: number };
const NumberField = ({ name, value, min, max }: NumberProps) => (
  <Field name={name}>
    <input id={`q-${name}`} name={name} type="number" min={min} max={max} defaultValue={value} className={INPUT} />
  </Field>
);

type CheckProps = { name: string; text: string; checked?: boolean };
const Check = ({ name, text, checked = false }: CheckProps) => (
  <label className="flex cursor-pointer items-center gap-2">
    <input type="checkbox" name={name} defaultChecked={checked} />
    <span>{text}</span>
  </label>
);

type Props = { question: Question | null; onSaved: () => void; onClose: () => void };

/** Adds a question, or edits the one given. */
export function QuestionForm({ question, onSaved, onClose }: Props) {
  const [type, setType] = useState<QuestionType>(question?.type ?? 'mcq');
  const [errors, setErrors] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const toast = useToast();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = validateQuestion(read(event.currentTarget, type, question));
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setIsBusy(true);
    setErrors([]);
    try {
      const { warnings } = await api<SavedQuestion>(question ? `/api/questions/${question.id}` : '/api/questions', {
        method: question ? 'PUT' : 'POST',
        body: checked.question,
      });
      const done = question ? 'Question updated!' : 'Question created!';
      toast([done, ...warnings.map(withLabel)].join(' '), warnings.length ? 'warning' : 'success');
      onSaved();
    } catch (failure) {
      setErrors(messageOf(failure).split('\n'));
      setIsBusy(false);
    }
  }

  return (
    <Modal title={question ? 'EDIT QUESTION' : 'ADD QUESTION'} onClose={onClose} className="max-w-3xl">
      <form noValidate className="space-y-4 text-gray-300" onSubmit={(event) => void save(event)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="realm">
            <select id="q-realm" name="realm" className={SELECT} defaultValue={question?.realm ?? 1}>
              {ALL_REALMS.map((id) => (
                <option key={id} value={id}>
                  {`${id}. ${REALMS[id].name}`}
                </option>
              ))}
            </select>
          </Field>
          <Field name="type">
            <select
              id="q-type"
              className={SELECT}
              value={type}
              onChange={(event) => setType(event.target.value as QuestionType)}
            >
              {QUESTION_TYPES.map((name) => (
                <option key={name} value={name}>
                  {QUESTION_TYPE_LABELS[name]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field name="difficulty">
            <select id="q-difficulty" name="difficulty" className={SELECT} defaultValue={question?.difficulty ?? 1}>
              {DIFFICULTIES.map(({ level, label }) => (
                <option key={level} value={level}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <NumberField name="xp_value" value={question?.xp_value ?? 10} min={1} max={100} />
          <NumberField name="time_limit" value={question?.time_limit ?? 30} min={5} max={300} />
        </div>
        <Area name="question" value={question?.question} />
        {(HAS_CODE.includes(type) || question?.code_snippet) && (
          <Area
            name="code_snippet"
            value={question?.code_snippet}
            rows={5}
            code
            help={['code', 'multiblanks'].includes(type) ? 'Write each blank as ______' : undefined}
          />
        )}
        {HAS_OPTIONS.includes(type) && (
          <Area name="options" note="one per line" value={question?.options?.join('\n')} rows={4} />
        )}
        {type === 'matching' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Area name="left_items" note="one per line" value={question?.left_items?.join('\n')} rows={4} />
            <Area name="right_items" note="one per line" value={question?.right_items?.join('\n')} rows={4} />
          </div>
        )}
        {type === 'truefalse' ? (
          <Field name="correct_answer">
            <select
              id="q-correct_answer"
              name="correct_answer"
              className={SELECT}
              defaultValue={question?.correct_answer.toLowerCase() === 'false' ? 'False' : 'True'}
            >
              <option>True</option>
              <option>False</option>
            </select>
          </Field>
        ) : (
          <Area name="correct_answer" value={question?.correct_answer} help={ANSWER_HELP[type]} code />
        )}
        {HAS_PARTIAL_CREDIT.includes(type) && (
          <Check name="partial_credit" text="Give partial credit" checked={question?.partial_credit} />
        )}
        {type === 'spoterror' && (
          <Check name="multi_select" text="Students can choose several lines" checked={question?.multi_select} />
        )}
        <Area name="explanation" value={question?.explanation} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <Area name="hint" value={question?.hint} />
          <NumberField name="hint_penalty" value={question?.hint_penalty ?? 25} min={0} max={100} />
        </div>
        {errors.length > 0 && (
          <ul role="alert" className="text-red-400">
            {errors.map((error) => (
              <li key={error}>{withLabel(error)}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-3 border-t border-slate-700 pt-4">
          <Button color="slate" className="px-6 py-2 text-lg" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="px-6 py-2 text-lg" disabled={isBusy}>
            Save Question
          </Button>
        </div>
      </form>
    </Modal>
  );
}
