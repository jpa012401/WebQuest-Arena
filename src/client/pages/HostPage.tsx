import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../components/Button.tsx';
import { CreateSession } from '../features/host/CreateSession.tsx';
import { SessionList } from '../features/host/SessionList.tsx';
import { SessionView } from '../features/host/SessionView.tsx';
import { useHostSocket } from '../lib/useHostSocket.ts';
import { useAddresses } from './RequireHost.tsx';

function LiveSession({ code }: { code: string }) {
  const { view, online, error, act, kick } = useHostSocket(code);
  const addresses = useAddresses();
  if (view) return <SessionView view={view} online={online} addresses={addresses} act={act} kick={kick} />;
  return (
    <div className="py-16 text-center text-xl text-gray-400">
      <p role={error ? 'alert' : 'status'}>{error ?? 'Loading session...'}</p>
      <Link to="/host" className="text-lg text-blue-400 underline">
        All sessions
      </Link>
    </div>
  );
}

function Home() {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);
  return (
    <div className="py-8 text-center">
      <section className="retro-card mx-auto max-w-3xl rounded-lg p-8">
        <h1 className="pixel-title mb-6 text-2xl text-green-400">WEBQUEST ARENA</h1>
        <p className="mb-8 text-xl text-gray-300">Create a new game session to start assessing your students!</p>
        <Button className="px-8 py-4 text-xl" onClick={() => setIsCreating(true)}>
          + Create New Session
        </Button>
      </section>
      <SessionList />
      {isCreating && (
        <CreateSession
          onCreated={(session) => void navigate(`/host?code=${session.code}`)}
          onClose={() => setIsCreating(false)}
        />
      )}
    </div>
  );
}

export function HostPage() {
  const [params] = useSearchParams();
  const code = params.get('code');
  return (
    <main className="mx-auto max-w-7xl p-6">
      <title>Host Dashboard - WebQuest Arena</title>
      {code ? <LiveSession key={code} code={code} /> : <Home />}
    </main>
  );
}
