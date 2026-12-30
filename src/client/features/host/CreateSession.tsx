import { useState, type SubmitEvent } from 'react';
import type { NewSession, Session } from '../../../shared/contracts/game.ts';
import { ALL_REALMS, REALMS } from '../../../shared/rules/constants.ts';
import { Button } from '../../components/Button.tsx';
import { Modal } from '../../components/Modal.tsx';
import { api } from '../../lib/api.ts';
import { messageOf } from '../../lib/failure.ts';

const TIME_LIMITS: { label: string; value: NewSession['settings']['timeLimit'] }[] = [
  { label: "Each question's own limit", value: 'question' },
  { label: '15 seconds', value: 15 },
  { label: '30 seconds', value: 30 },
  { label: '45 seconds', value: 45 },
  { label: '60 seconds', value: 60 },
  { label: 'No limit', value: null },
];

type Props = { onCreated: (session: Session) => void; onClose: () => void };

export function CreateSession({ onCreated, onClose }: Props) {
  const [name, setName] = useState('');
  const [realms, setRealms] = useState(ALL_REALMS);
  const [limit, setLimit] = useState(0);
  const [showLeaderboard, setShowLeaderboard] = useState(true);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (realms.length === 0) {
      setError('Choose at least one realm.');
      return;
    }
    setIsBusy(true);
    setError('');
    const body: NewSession = {
      name,
      settings: { enabledRealms: [...realms], timeLimit: TIME_LIMITS[limit].value, showLeaderboard },
    };
    try {
      onCreated(await api<Session>('/api/host/sessions', { method: 'POST', body }));
    } catch (failure) {
      setError(messageOf(failure));
      setIsBusy(false);
    }
  }

  return (
    <Modal title="CREATE SESSION" onClose={onClose}>
      <form className="space-y-4 text-gray-300" onSubmit={(event) => void create(event)}>
        <div>
          <label className="mb-1 block text-sm text-gray-400" htmlFor="session-name">
            Session Name
          </label>
          <input
            id="session-name"
            className="retro-input w-full rounded px-3 py-2 text-lg text-gray-100"
            placeholder="e.g., Web Dev Bootcamp - Week 1"
            required
            maxLength={60}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm text-gray-400">Enabled Realms</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ALL_REALMS.map((id) => (
              <label key={id} className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={realms.includes(id)}
                  onChange={() => setRealms(ALL_REALMS.filter((r) => (r === id) !== realms.includes(r)))}
                />
                <span>{`${id}. ${REALMS[id].name} (${REALMS[id].topic})`}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm text-gray-400" htmlFor="time-limit">
              Question Time Limit
            </label>
            <select
              id="time-limit"
              className="retro-select w-full rounded px-3 py-2 text-gray-100"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
            >
              {TIME_LIMITS.map(({ label }, i) => (
                <option key={label} value={i}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <label className="flex cursor-pointer items-center gap-2 self-end py-2">
            <input
              type="checkbox"
              checked={showLeaderboard}
              onChange={(event) => setShowLeaderboard(event.target.checked)}
            />
            <span>Show Leaderboard</span>
          </label>
        </div>
        {error && (
          <p role="alert" className="text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t border-slate-700 pt-4">
          <Button color="slate" className="px-6 py-2 text-lg" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="px-6 py-2 text-lg" disabled={isBusy}>
            Create Session
          </Button>
        </div>
      </form>
    </Modal>
  );
}
