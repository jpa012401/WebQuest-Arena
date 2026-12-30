// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Question } from '../../../shared/contracts/question.ts';
import { toPublicQuestion } from '../../../shared/rules/publicQuestion.ts';
import { QuestionView } from './QuestionView.tsx';
import { hasAnswer, initialValue } from './types.ts';
import { useQuestionKeys } from './useQuestionKeys.ts';

afterEach(cleanup);

const base: Question = {
  id: 1, realm: 1, type: 'mcq', difficulty: 1, question: 'Which one?', options: ['red', 'green', 'blue', 'pink'],
  correct_answer: 'green', explanation: null, code_snippet: null, xp_value: 10, time_limit: 30, left_items: null,
  right_items: null, partial_credit: false, hint: null, hint_penalty: 25, multi_select: false,
};
const code = 'line one\nline two\nline three';
const Q = {
  mcq: base,
  outputpredict: { ...base, type: 'outputpredict', code_snippet: 'console.log(1)' },
  truefalse: { ...base, type: 'truefalse', options: ['True', 'False'], correct_answer: 'False' },
  code: { ...base, type: 'code', options: null, code_snippet: 'a ______ b', correct_answer: '===' },
  spoterror: { ...base, type: 'spoterror', options: null, code_snippet: code, correct_answer: '2' },
  spoterrors: { ...base, type: 'spoterror', options: null, code_snippet: code, correct_answer: '1,3', multi_select: true },
  dragdrop: { ...base, type: 'dragdrop', options: ['one', 'two', 'three'], correct_answer: 'three,two,one' },
  matching: { ...base, type: 'matching', options: null, left_items: ['p', 'a'], right_items: ['link', 'paragraph'], correct_answer: 'paragraph,link' },
  multiblanks: { ...base, type: 'multiblanks', options: null, code_snippet: '<______>\n</______>', correct_answer: 'p,b' },
  visualmatch: { ...base, type: 'visualmatch', options: ['color: red;', 'color: blue;'], correct_answer: 'color: red;', code_snippet: '<div class="preview-box">Hi</div>' },
} satisfies Record<string, Question>;

type Options = { removed?: string[]; disabled?: boolean; correct?: string | null; start?: string; enabled?: boolean };

function show(question: Question, { removed = [], disabled = false, correct = null, start, enabled = true }: Options = {}) {
  const publicQuestion = toPublicQuestion(question, { options: null, right_items: null }, removed);
  const calls = { submit: vi.fn(), next: vi.fn(), hint: vi.fn() };
  let latest = start ?? initialValue(publicQuestion);
  function Page() {
    const [value, setValue] = useState(latest);
    latest = value;
    useQuestionKeys({ enabled, answered: disabled, onSubmit: calls.submit, onNext: calls.next, onHint: calls.hint });
    return (
      <>
        <QuestionView question={publicQuestion} value={value} onChange={setValue} disabled={disabled} correct={correct} />
        <button>Other</button>
      </>
    );
  }
  render(<Page />);
  return { ...calls, value: () => latest, user: userEvent.setup() };
}

const option = (name: RegExp | string, role = 'radio') => screen.getByRole(role, { name });

test.each([['mcq'], ['outputpredict']] as const)('%s: choose by click, letter, number or focus', async (type) => {
  const { value, user } = show(Q[type]);
  await user.click(option(/green/));
  expect(value()).toBe('green');
  expect(option(/green/).getAttribute('aria-checked')).toBe('true');
  await user.keyboard('c');
  expect(value()).toBe('blue');
  await user.keyboard('1');
  expect(value()).toBe('red');
  option(/pink/).focus();
  await user.keyboard(' ');
  expect(value()).toBe('pink');
});

test('removed options cannot be chosen, and the other letters stay put', async () => {
  const { value, user } = show(Q.mcq, { removed: ['red', 'blue'] });
  await user.keyboard('a3');
  await user.click(option(/red/));
  expect(value()).toBe('');
  await user.keyboard('d');
  expect(value()).toBe('pink');
});

test('true or false: click, T, F and numbers', async () => {
  const { value, user } = show(Q.truefalse);
  await user.click(option(/True/));
  expect(value()).toBe('True');
  await user.keyboard('f');
  expect(value()).toBe('False');
  await user.keyboard('t');
  expect(value()).toBe('True');
  await user.keyboard('2');
  expect(value()).toBe('False');
});

test('code: types straight quotes and leaves the text alone', async () => {
  const { value, user, submit } = show(Q.code);
  const input = screen.getByRole<HTMLInputElement>('textbox');
  fireEvent.change(input, { target: { value: '“a” ‘b’' } });
  expect(value()).toBe(`"a" 'b'`);
  await user.type(input, ' h1');
  expect(value()).toBe(`"a" 'b' h1`);
  await user.keyboard('{Enter}');
  expect(submit).toHaveBeenCalledTimes(1);
});

test.each([['code'], ['multiblanks']] as const)('%s: phone keyboards may not correct the code', (type) => {
  show(Q[type]);
  for (const input of screen.getAllByRole('textbox')) {
    expect(input.getAttribute('autocapitalize')).toBe('off');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
  }
});

test('spot the error: one line', async () => {
  const { value, user } = show(Q.spoterror);
  await user.click(option(/line one/));
  await user.keyboard('2');
  expect(value()).toBe('2');
});

test('spot the error: several lines, in order, and lines can be unselected', async () => {
  const { value, user } = show(Q.spoterrors);
  expect(screen.getByText(/2 errors to find/)).toBeTruthy();
  await user.keyboard('3');
  await user.click(option(/line one/, 'checkbox'));
  expect(value()).toBe('1,3');
  expect(screen.getByText(/2\/2 lines selected/)).toBeTruthy();
  await user.keyboard('3');
  expect(value()).toBe('1');
  await user.keyboard('1');
  expect(value()).toBe('');
});

test('ordering: starts with the shown order, then moves by button and by keyboard', async () => {
  const { value, user } = show(Q.dragdrop);
  expect(value()).toBe('one,two,three');
  await user.click(screen.getByRole('button', { name: 'Move one down' }));
  expect(value()).toBe('two,one,three');
  screen.getByRole('button', { name: /Item 3: three/ }).focus();
  await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
  expect(value()).toBe('two,three,one');
  expect(document.activeElement?.getAttribute('aria-label')).toContain('Item 2: three');
  await user.keyboard(' {ArrowUp} ');
  expect(value()).toBe('three,two,one');
  await user.keyboard('{ArrowDown}');
  expect(value()).toBe('three,two,one');
  expect(document.activeElement?.getAttribute('aria-label')).toContain('Item 2: two');
});

test('ordering: drags with a pointer', () => {
  const { value } = show(Q.dragdrop);
  const rows = screen.getAllByRole('listitem');
  rows.forEach((row, i) => {
    row.getBoundingClientRect = () => ({ top: i * 50, bottom: i * 50 + 50 }) as DOMRect;
  });
  const handle = within(rows[0]).getByRole('button', { name: /Item 1/ });
  fireEvent.pointerDown(handle, { pointerId: 1, clientY: 10, button: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, clientY: 120 });
  expect(value()).toBe('one,two,three');
  fireEvent.pointerUp(handle, { pointerId: 1, clientY: 120 });
  expect(value()).toBe('two,three,one');
});

test('matching: click or number then letter, in left order, and each right item is used once', async () => {
  const { value, user } = show(Q.matching);
  await user.click(screen.getByRole('button', { name: /^2: a/ }));
  await user.click(screen.getByRole('button', { name: /^A: link/ }));
  expect(value()).toBe(',link');
  await user.keyboard('1b');
  expect(value()).toBe('paragraph,link');
  await user.keyboard('1a');
  expect(value()).toBe('link,');
  expect(screen.getByText('1/2 pairs matched')).toBeTruthy();
});

test('several blanks: Enter moves on, and submits from the last one', async () => {
  const { value, user, submit } = show(Q.multiblanks);
  const [first, second] = screen.getAllByRole('textbox');
  await user.type(first, 'p{Enter}');
  expect(submit).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(second);
  await user.type(second, 'x,y');
  expect(value()).toBe('p,xy');
  await user.keyboard('{Enter}');
  expect(submit).toHaveBeenCalledTimes(1);
});

test('visual match: shows the target apart from the page, and chooses by click or letter', async () => {
  const { value, user } = show(Q.visualmatch);
  const target = screen.getByLabelText('Target result');
  expect(target.shadowRoot?.innerHTML).toContain('color: red;');
  await user.click(option(/Option B/));
  expect(value()).toBe('color: blue;');
  await user.keyboard('a');
  expect(value()).toBe('color: red;');
});

test.each(Object.entries(Q))('%s: nothing changes once answered', async (_name, question) => {
  const { value, user } = show(question, { disabled: true, correct: question.correct_answer });
  const before = value();
  for (const role of ['radio', 'checkbox', 'button', 'textbox']) {
    for (const element of screen.queryAllByRole(role)) await user.click(element);
  }
  await user.keyboard('1a2btf');
  expect(value()).toBe(before);
});

test('marks right and wrong parts once answered', () => {
  const marked = (kind: string) => [...document.querySelectorAll(`.${kind}`)].map((e) => e.textContent);
  show(Q.mcq, { disabled: true, start: 'red', correct: 'green' });
  expect(marked('correct').join()).toContain('green');
  expect(marked('wrong').join()).toContain('red');
  cleanup();
  show(Q.spoterrors, { disabled: true, start: '1,2', correct: '1,3' });
  expect(marked('correct').join()).toContain('line one');
  expect(marked('wrong').join()).toContain('line two');
  expect(marked('missed-error').join()).toContain('line three');
  cleanup();
  show(Q.dragdrop, { disabled: true, correct: 'three,two,one' });
  expect(marked('correct').join()).toContain('two');
  expect(marked('wrong').join()).toContain('(should be #3)');
  cleanup();
  show(Q.matching, { disabled: true, start: 'paragraph,', correct: 'paragraph,link' });
  expect(marked('correct')).toHaveLength(2);
  expect(marked('wrong')).toHaveLength(1);
  cleanup();
  show(Q.multiblanks, { disabled: true, start: 'P,x', correct: 'p,b' });
  expect(screen.getByText('→ b')).toBeTruthy();
  expect(screen.queryByText('→ p')).toBeNull();
});

test('H asks for a hint, Enter submits, then Enter or Space moves on', async () => {
  const open = show(Q.mcq);
  await open.user.keyboard('h');
  expect(open.hint).toHaveBeenCalledTimes(1);
  await open.user.click(option(/green/));
  await open.user.keyboard('{Enter}');
  expect(open.submit).toHaveBeenCalledTimes(1);
  expect(open.next).not.toHaveBeenCalled();
  cleanup();
  const done = show(Q.mcq, { disabled: true });
  await done.user.keyboard('{Enter} h');
  expect(done.next).toHaveBeenCalledTimes(2);
  expect(done.submit).not.toHaveBeenCalled();
  expect(done.hint).not.toHaveBeenCalled();
});

test('Enter on a focused option chooses it first, and other buttons keep their own Enter', async () => {
  const { user, value, submit } = show(Q.mcq);
  option(/blue/).focus();
  await user.keyboard('{Enter}');
  expect(value()).toBe('blue');
  expect(submit).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(submit).toHaveBeenCalledTimes(1);
  screen.getByRole('button', { name: 'Other' }).focus();
  await user.keyboard('{Enter}');
  expect(submit).toHaveBeenCalledTimes(1);
});

test('keys do nothing under an overlay, with a modifier, or while held down', async () => {
  const covered = show(Q.mcq, { enabled: false });
  await covered.user.keyboard('ah{Enter}');
  expect(covered.value()).toBe('');
  expect(covered.submit).not.toHaveBeenCalled();
  cleanup();
  const { user, value, submit } = show(Q.mcq);
  await user.keyboard('{Control>}a{/Control}');
  expect(value()).toBe('');
  fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
  expect(submit).not.toHaveBeenCalled();
});

test('knows when nothing has been entered', () => {
  const empty = (question: Question, value: string) => hasAnswer(toPublicQuestion(question, { options: null, right_items: null }, []), value);
  expect(empty(Q.matching, ',')).toBe(false);
  expect(empty(Q.matching, 'x,')).toBe(true);
  expect(empty(Q.multiblanks, ' , ')).toBe(false);
  expect(empty(Q.code, ' ')).toBe(false);
  expect(empty(Q.code, ',')).toBe(true);
});
