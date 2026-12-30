import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import type { HostMe } from '../../shared/contracts/api.ts';
import { Button } from '../components/Button.tsx';
import { Message } from '../components/Message.tsx';
import { useToast } from '../components/Toast.tsx';
import { api } from '../lib/api.ts';
import { HOST_SIGNED_OUT, messageOf } from '../lib/failure.ts';
import { useLoad } from '../lib/useLoad.ts';

const AddressContext = createContext<string[]>([]);
/** The addresses students can type to reach this computer. */
export const useAddresses = () => useContext(AddressContext);

const LINKS = [
  { to: '/host', text: 'Dashboard' },
  { to: '/host/analytics', text: 'Analytics' },
  { to: '/host/questions', text: 'Questions' },
];

function HostHeader() {
  const navigate = useNavigate();
  const toast = useToast();
  async function logOut() {
    try {
      await api('/api/host/logout', { method: 'POST' });
      await navigate('/host/login');
    } catch (failure) {
      toast(messageOf(failure), 'error');
    }
  }
  return (
    <header className="border-b-4 border-green-500 bg-slate-900/80 px-6 py-4">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <p className="pixel-title text-xl text-green-400">WEBQUEST HOST</p>
        <nav className="flex flex-wrap items-center gap-4 text-lg" aria-label="Host pages">
          {LINKS.map(({ to, text }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) => (isActive ? 'text-green-400' : 'text-gray-400 hover:text-green-400')}
            >
              {text}
            </NavLink>
          ))}
          <button type="button" className="text-gray-400 hover:text-red-400" onClick={() => void logOut()}>
            Log out
          </button>
        </nav>
      </div>
    </header>
  );
}

/** Shows the host pages, or sends this browser to the login and back. */
export function RequireHost() {
  const location = useLocation();
  const { data, error, reload } = useLoad<HostMe>('/api/host/me');
  const [isSignedOut, setIsSignedOut] = useState(false);

  useEffect(() => {
    const onSignedOut = () => setIsSignedOut(true);
    window.addEventListener(HOST_SIGNED_OUT, onSignedOut);
    return () => window.removeEventListener(HOST_SIGNED_OUT, onSignedOut);
  }, []);

  if (isSignedOut || data?.isHost === false) {
    return <Navigate to="/host/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (error) {
    return (
      <Message title="NOT CONNECTED" color="red">
        <p>{error}</p>
        <Button onClick={() => void reload()}>Try again</Button>
      </Message>
    );
  }
  if (!data?.isHost) return <Message title="LOADING..." />;
  return (
    <AddressContext value={data.addresses}>
      <div className="relative z-10 min-h-screen">
        <HostHeader />
        <Outlet />
      </div>
    </AddressContext>
  );
}
