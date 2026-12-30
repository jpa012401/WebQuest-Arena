import '../lib/zodWithoutEval.ts'; // Must come before anything that builds a schema.
import { useState } from 'react';
import type { Question } from '../../shared/contracts/question.ts';
import {
  ALL_REALMS,
  DIFFICULTIES,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  REALMS,
} from '../../shared/rules/constants.ts';
import { Button } from '../components/Button.tsx';
import { Confirm } from '../components/Confirm.tsx';
import { useToast } from '../components/Toast.tsx';
import { ExportLinks } from '../features/host/ExportLinks.tsx';
import { ImportQuestions } from '../features/host/ImportQuestions.tsx';
import { QuestionForm } from '../features/host/QuestionForm.tsx';
import { api } from '../lib/api.ts';
import { messageOf } from '../lib/failure.ts';
import { useLoad } from '../lib/useLoad.ts';

const PER_PAGE = 20;

type Open = { kind: 'form'; question: Question | null } | { kind: 'import' } | { kind: 'delete'; id: number };

export function QuestionsPage() {
  const { data, error, reload } = useLoad<Question[]>('/api/questions');
  const [filter, setFilter] = useState({ realm: '', type: '', search: '' });
  const [wantedPage, setPage] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);
  const toast = useToast();

  const search = filter.search.trim().toLowerCase();
  const found = (data ?? []).filter(
    (q) =>
      (!filter.realm || q.realm === Number(filter.realm)) &&
      (!filter.type || q.type === filter.type) &&
      q.question.toLowerCase().includes(search),
  );
  const lastPage = Math.max(0, Math.ceil(found.length / PER_PAGE) - 1);
  const page = Math.min(wantedPage, lastPage);
  const start = page * PER_PAGE;
  const shown = found.slice(start, start + PER_PAGE);

  const change = (part: Partial<typeof filter>) => {
    setFilter({ ...filter, ...part });
    setPage(0);
  };
  const close = () => setOpen(null);
  const closeAndReload = () => {
    close();
    void reload();
  };
  const exportUrl = (format: string) =>
    `/api/questions/export?format=${format}${filter.realm && `&realm=${filter.realm}`}`;

  async function remove(id: number) {
    close();
    try {
      await api(`/api/questions/${id}`, { method: 'DELETE' });
      toast('Question deleted', 'success');
    } catch (failure) {
      toast(messageOf(failure), 'error');
    }
    await reload();
  }

  return (
    <main className="mx-auto max-w-7xl p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="pixel-text text-lg text-green-400">QUESTIONS</h1>
        <div className="flex flex-wrap gap-3">
          <Button className="px-4 py-2 text-lg" onClick={() => setOpen({ kind: 'form', question: null })}>
            + Add Question
          </Button>
          <Button color="purple" className="px-4 py-2 text-lg" onClick={() => setOpen({ kind: 'import' })}>
            Import JSON
          </Button>
          <ExportLinks href={exportUrl} />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <select
          aria-label="Realm filter"
          className="retro-select rounded px-3 py-2 text-lg text-gray-100"
          value={filter.realm}
          onChange={(event) => change({ realm: event.target.value })}
        >
          <option value="">All Realms</option>
          {ALL_REALMS.map((id) => (
            <option key={id} value={id}>
              {`${id}. ${REALMS[id].name}`}
            </option>
          ))}
        </select>
        <select
          aria-label="Type filter"
          className="retro-select rounded px-3 py-2 text-lg text-gray-100"
          value={filter.type}
          onChange={(event) => change({ type: event.target.value })}
        >
          <option value="">All Types</option>
          {QUESTION_TYPES.map((type) => (
            <option key={type} value={type}>
              {QUESTION_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search questions"
          placeholder="Search questions..."
          className="retro-input rounded px-3 py-2 text-lg text-gray-100"
          value={filter.search}
          onChange={(event) => change({ search: event.target.value })}
        />
      </div>

      {error && (
        <p className="text-red-400" role="alert">
          {error}{' '}
          <button type="button" className="underline" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      )}
      {!data && !error && <p className="text-gray-400">Loading...</p>}
      {data && (
        <>
          <div className="retro-card overflow-x-auto rounded-lg">
            <table className="w-full text-left">
              <thead className="border-b-2 border-slate-600 text-gray-400">
                <tr>
                  {['ID', 'Realm', 'Type', 'Question', 'Difficulty', 'XP', 'Actions'].map((name) => (
                    <th key={name} scope="col" className="px-3 py-3 font-normal">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((q) => {
                  const { label, color } = DIFFICULTIES[q.difficulty - 1];
                  return (
                    <tr key={q.id} className="question-row border-b border-slate-700">
                      <td className="px-3 py-2 text-gray-400">#{q.id}</td>
                      <td className="px-3 py-2" style={{ color: REALMS[q.realm].color }} title={REALMS[q.realm].name}>
                        R{q.realm}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-gray-300">{QUESTION_TYPE_LABELS[q.type]}</td>
                      <td className="w-full min-w-[16rem] max-w-0 truncate px-3 py-2" title={q.question}>
                        {q.question}
                      </td>
                      <td className="px-3 py-2" style={{ color }}>
                        {label}
                      </td>
                      <td className="px-3 py-2 text-yellow-400">{q.xp_value}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <button
                          type="button"
                          aria-label={`Edit question ${q.id}`}
                          className="mr-4 text-blue-400 hover:underline"
                          onClick={() => setOpen({ kind: 'form', question: q })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete question ${q.id}`}
                          className="text-red-400 hover:underline"
                          onClick={() => setOpen({ kind: 'delete', id: q.id })}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {found.length === 0 && (
              <p className="p-8 text-center text-gray-400">
                No questions found. Try adjusting your filters or add a new question.
              </p>
            )}
          </div>
          {found.length > 0 && (
            <div className="mt-4 flex items-center justify-between gap-3 text-gray-400">
              <p role="status">{`Showing ${start + 1}-${start + shown.length} of ${found.length}`}</p>
              <div className="flex gap-3">
                <Button color="slate" className="px-4 py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Prev
                </Button>
                <Button color="slate" className="px-4 py-1" disabled={page === lastPage} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {open?.kind === 'form' && <QuestionForm question={open.question} onSaved={closeAndReload} onClose={close} />}
      {open?.kind === 'import' && <ImportQuestions onImported={closeAndReload} onClose={close} />}
      {open?.kind === 'delete' && (
        <Confirm
          title="DELETE QUESTION"
          message="Are you sure you want to delete this question? This action cannot be undone."
          action="Delete"
          onConfirm={() => void remove(open.id)}
          onClose={close}
        />
      )}
    </main>
  );
}
