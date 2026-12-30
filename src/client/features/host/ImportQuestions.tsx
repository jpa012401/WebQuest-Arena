import { useState } from 'react';
import type { ImportRefused, ImportResult, InvalidQuestion } from '../../../shared/contracts/api.ts';
import { Button } from '../../components/Button.tsx';
import { Modal } from '../../components/Modal.tsx';
import { useToast } from '../../components/Toast.tsx';
import { api } from '../../lib/api.ts';
import { Failure, messageOf } from '../../lib/failure.ts';

const EXAMPLE = `[
  {
    "realm": 1,
    "type": "mcq",
    "question": "Which tag makes a paragraph?",
    "options": ["<p>", "<b>"],
    "correct_answer": "<p>"
  }
]`;

/** A plain list, as the export writes it, or `{ "questions": [...] }`. */
function parse(text: string): unknown[] | string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return 'This is not valid JSON.';
  }
  const list = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  return Array.isArray(list) ? list : 'The JSON must be a list of questions.';
}

const rowsOf = (failure: unknown): InvalidQuestion[] =>
  failure instanceof Failure ? ((failure.body as Partial<ImportRefused> | undefined)?.invalid ?? []) : [];

type Props = { onImported: () => void; onClose: () => void };

export function ImportQuestions({ onImported, onClose }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<InvalidQuestion[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const toast = useToast();

  function change(next: string) {
    setText(next);
    setError('');
    setInvalid([]);
  }

  async function send(skipInvalid: boolean) {
    const questions = parse(text);
    if (typeof questions === 'string') {
      setError(questions);
      return;
    }
    setIsBusy(true);
    try {
      const body = { questions, skipInvalid };
      const { imported, skipped } = await api<ImportResult>('/api/questions/import', { method: 'POST', body });
      const count = `Imported ${imported} question${imported === 1 ? '' : 's'}`;
      toast(skipped ? `${count}, skipped ${skipped}.` : `${count}.`, 'success');
      onImported();
    } catch (failure) {
      setError(messageOf(failure));
      setInvalid(rowsOf(failure));
      setIsBusy(false);
    }
  }

  return (
    <Modal title="IMPORT QUESTIONS" onClose={onClose} className="max-w-2xl">
      <div className="space-y-4 text-gray-300">
        <div>
          <label className="mb-1 block text-sm text-gray-400" htmlFor="import-file">
            JSON file
          </label>
          <input
            id="import-file"
            type="file"
            accept=".json,application/json"
            className="retro-input w-full rounded px-3 py-2"
            onChange={(event) => void event.target.files?.[0]?.text().then(change)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-400" htmlFor="import-text">
            Or paste JSON
          </label>
          <textarea
            id="import-text"
            rows={8}
            spellCheck={false}
            className="retro-input w-full rounded px-3 py-2 font-mono text-gray-100"
            placeholder={EXAMPLE}
            value={text}
            onChange={(event) => change(event.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-red-400">
            {error}
          </p>
        )}
        {invalid.length > 0 && (
          <ul className="max-h-48 overflow-y-auto break-words rounded border border-red-400 p-3" tabIndex={0} aria-label="Mistakes">
            {invalid.map(({ index, errors }) => (
              <li key={index}>{`Question ${index + 1}: ${errors.join('; ')}`}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-700 pt-4">
          <Button color="slate" className="px-6 py-2 text-lg" onClick={onClose}>
            Cancel
          </Button>
          {invalid.length > 0 && (
            <Button color="yellow" className="px-6 py-2 text-lg" disabled={isBusy} onClick={() => void send(true)}>
              Skip invalid and import the rest
            </Button>
          )}
          <Button className="px-6 py-2 text-lg" disabled={isBusy} onClick={() => void send(false)}>
            Import Questions
          </Button>
        </div>
      </div>
    </Modal>
  );
}
