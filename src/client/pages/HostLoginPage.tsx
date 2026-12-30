import { useState, type SubmitEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '../components/Button.tsx';
import { api } from '../lib/api.ts';
import { messageOf } from '../lib/failure.ts';

export function HostLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  async function logIn(event: SubmitEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError('');
    try {
      await api('/api/host/login', { method: 'POST', body: { pin } });
      const from = (location.state as { from?: string } | null)?.from;
      await navigate(from ?? '/host', { replace: true });
    } catch (failure) {
      setError(messageOf(failure));
      setIsBusy(false);
    }
  }

  return (
    <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
      <title>Host Login - WebQuest Arena</title>
      <form className="retro-card w-full max-w-md rounded-lg p-8" onSubmit={(event) => void logIn(event)}>
        <h1 className="pixel-title mb-6 text-center text-xl text-green-400">HOST LOGIN</h1>
        <label className="mb-1 block text-lg text-gray-300" htmlFor="pin">
          Host PIN
        </label>
        <input
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          autoFocus
          required
          className="retro-input mb-2 w-full rounded px-4 py-3 text-2xl text-white"
          value={pin}
          onChange={(event) => setPin(event.target.value)}
        />
        <p className="mb-4 text-sm text-gray-400">The PIN is shown in the window where the server was started.</p>
        {error && (
          <p role="alert" className="mb-4 text-lg text-red-400">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full px-6 py-3 text-xl" disabled={isBusy}>
          Log in
        </Button>
      </form>
    </main>
  );
}
