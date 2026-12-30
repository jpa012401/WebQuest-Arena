// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { Question } from '../../shared/contracts/question.ts';
import { fakeApi, renderAt } from '../testing.tsx';
import { QuestionsPage } from './QuestionsPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const question = (id: number, over: Partial<Question> = {}): Question => ({
  id, realm: 1, type: 'mcq', difficulty: 1, question: `Which tag is number ${id}?`, options: ['p', 'b'], correct_answer: 'p',
  explanation: null, code_snippet: null, xp_value: 10, time_limit: 30, left_items: null, right_items: null,
  partial_credit: false, hint: null, hint_penalty: 25, multi_select: false, ...over,
});

type Routes = Parameters<typeof fakeApi>[0];
async function show(questions: Question[], routes: Routes = {}) {
  const calls = fakeApi({ 'GET /api/questions': () => ({ body: questions }), ...routes });
  renderAt('/host/questions', <QuestionsPage />);
  await screen.findByRole('table');
  return { calls, user: userEvent.setup() };
}
const rows = () => screen.getAllByRole('row').slice(1);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const field = (label: string | RegExp) => screen.queryByLabelText<HTMLInputElement>(label);

test('filters and search work together, 20 per page', async () => {
  const many = Array.from({ length: 45 }, (_, i) =>
    question(i + 1, { realm: i < 25 ? 1 : 2, type: i % 2 ? 'code' : 'mcq', code_snippet: '______' }),
  );
  const { user } = await show(many);
  expect(rows()).toHaveLength(20);
  expect(screen.getByText('Showing 1-20 of 45')).toBeTruthy();
  click('Next');
  click('Next');
  expect(rows()).toHaveLength(5);
  await user.selectOptions(screen.getByLabelText('Realm filter'), '1');
  expect(screen.getByText('Showing 1-20 of 25')).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Type filter'), 'code');
  expect(rows()).toHaveLength(12);
  await user.type(screen.getByLabelText('Search questions'), 'NUMBER 1');
  expect(rows().map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['#10', '#12', '#14', '#16', '#18']);
  await user.type(screen.getByLabelText('Search questions'), 'zzz');
  expect(screen.getByText(/No questions found/)).toBeTruthy();
});

test('the form shows the fields each type needs', async () => {
  const { user } = await show([]);
  click('+ Add Question');
  const type = screen.getByLabelText('Type');
  const shown = () => ({
    options: !!field(/^Options/), left: !!field(/^Left items/), partial: !!field(/partial credit/i), multi: !!field(/several lines/i),
  });
  const none = { options: false, left: false, partial: false, multi: false };
  expect(shown()).toEqual({ ...none, options: true });
  for (const [name, expected] of [
    ['truefalse', none],
    ['code', { ...none, partial: true }],
    ['dragdrop', { ...none, options: true, partial: true }],
    ['matching', { ...none, left: true, partial: true }],
    ['multiblanks', { ...none, partial: true }],
    ['spoterror', { ...none, partial: true, multi: true }],
    ['outputpredict', { ...none, options: true }],
    ['visualmatch', { ...none, options: true }],
  ] as const) {
    await user.selectOptions(type, name);
    expect(shown(), name).toEqual(expected);
    expect(field('Hint')).toBeTruthy();
    expect(field('Hint penalty (%)')).toBeTruthy();
  }
});

test('mistakes appear beside the form before anything is sent', async () => {
  const { calls, user } = await show([]);
  click('+ Add Question');
  await user.type(screen.getByLabelText('Question text'), 'Which tag makes a paragraph?');
  await user.type(screen.getByLabelText(/^Options/), 'p{Enter}b');
  await user.type(screen.getByLabelText(/^Correct answer/), 'x');
  click('Save Question');
  expect(screen.getByRole('alert').textContent).toContain('Correct answer: must be one of the options');
  expect(calls).toHaveLength(1);
});

test('adds a question and shows it', async () => {
  const saved: Question[] = [];
  const { calls, user } = await show(saved, {
    'POST /api/questions': (body) => {
      saved.push({ ...(body as Question), id: 1 });
      return { status: 201, body: { question: saved[0], warnings: ['question: is very short'] } };
    },
  });
  click('+ Add Question');
  await user.selectOptions(screen.getByLabelText('Type'), 'truefalse');
  await user.type(screen.getByLabelText('Question text'), 'p is.');
  await user.selectOptions(screen.getByLabelText(/^Correct answer/), 'False');
  click('Save Question');
  await screen.findByText('p is.');
  expect(calls[1].body).toMatchObject({ type: 'truefalse', correct_answer: 'False', hint_penalty: 25 });
  expect(screen.getByText(/is very short/)).toBeTruthy();
});

test.each([
  question(9, { hint: 'It is short', explanation: 'Because.', code_snippet: '  <p>\n</p>', difficulty: 4, xp_value: 35, time_limit: 45, hint_penalty: 40 }),
  question(9, { type: 'spoterror', options: null, code_snippet: 'a\nb\nc', correct_answer: '1,3', multi_select: true, partial_credit: true }),
  question(9, { type: 'matching', options: null, left_items: ['x', 'y'], right_items: ['1', '2'], correct_answer: '2,1', partial_credit: true }),
])('saving $type unchanged sends every field back', async (original) => {
  const { calls } = await show([original], { 'PUT /api/questions/9': (body) => ({ body: { question: body, warnings: [] } }) });
  click('Edit question 9');
  click('Save Question');
  await waitFor(() => expect(calls.length).toBeGreaterThan(1));
  expect({ ...(calls[1].body as object), id: original.id }).toEqual(original);
});

test('an empty answer for ordering or matching means "as listed"', async () => {
  const { calls, user } = await show([], { 'POST /api/questions': (body) => ({ status: 201, body: { question: body, warnings: [] } }) });
  click('+ Add Question');
  await user.selectOptions(screen.getByLabelText('Type'), 'dragdrop');
  await user.type(screen.getByLabelText('Question text'), 'Put these in order');
  await user.type(screen.getByLabelText(/^Options/), 'one{Enter}two');
  click('Save Question');
  await waitFor(() => expect(calls.length).toBeGreaterThan(1));
  expect(calls[1].body).toMatchObject({ options: ['one', 'two'], correct_answer: 'one,two' });
});

test('deleting asks first', async () => {
  const saved = [question(1), question(2)];
  const { calls } = await show(saved, {
    'DELETE /api/questions/1': () => {
      saved.shift();
      return { status: 204, body: null };
    },
  });
  click('Delete question 1');
  expect(calls).toHaveLength(1);
  click('Delete');
  await waitFor(() => expect(rows()).toHaveLength(1));
});

test('import shows the bad rows, then can skip them', async () => {
  const invalid = [{ index: 1, errors: ['realm: must be a number from 1 to 8'] }];
  const { calls } = await show([], {
    'POST /api/questions/import': (body) =>
      (body as { skipInvalid: boolean }).skipInvalid
        ? { body: { imported: 1, skipped: 1, invalid } }
        : { status: 400, body: { error: { code: 'INVALID_INPUT', message: '1 of 2 questions have mistakes, so nothing was imported.' }, invalid } },
  });
  click('Import JSON');
  const text = screen.getByLabelText('Or paste JSON');
  fireEvent.change(text, { target: { value: '{oops' } });
  click('Import Questions');
  expect(screen.getByRole('alert').textContent).toContain('not valid JSON');
  fireEvent.change(text, { target: { value: '{"questions":[{"a":1},{"b":2}]}' } });
  click('Import Questions');
  expect(await screen.findByText('Question 2: realm: must be a number from 1 to 8')).toBeTruthy();
  click('Skip invalid and import the rest');
  expect(await screen.findByText('Imported 1 question, skipped 1.')).toBeTruthy();
  expect(calls.at(-2)?.body).toEqual({ questions: [{ a: 1 }, { b: 2 }], skipInvalid: true });
});

test('imports a file that is a plain list, as the export writes it', async () => {
  const { calls, user } = await show([], { 'POST /api/questions/import': () => ({ body: { imported: 1, skipped: 0, invalid: [] } }) });
  click('Import JSON');
  await user.upload(screen.getByLabelText('JSON file'), new File(['[{"a":1}]'], 'q.json', { type: 'application/json' }));
  await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>('Or paste JSON').value).toBe('[{"a":1}]'));
  click('Import Questions');
  await screen.findByText('Imported 1 question.');
  expect(calls[1].body).toEqual({ questions: [{ a: 1 }], skipInvalid: false });
});

test('exports as JSON or CSV, for the chosen realm', async () => {
  const { user } = await show([question(1)]);
  const link = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
  expect(link('Export JSON')).toBe('/api/questions/export?format=json');
  await user.selectOptions(screen.getByLabelText('Realm filter'), '3');
  expect(link('Export CSV')).toBe('/api/questions/export?format=csv&realm=3');
});
