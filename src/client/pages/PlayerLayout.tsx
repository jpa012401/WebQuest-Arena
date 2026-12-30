import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Outlet } from 'react-router';
import { Button } from '../components/Button.tsx';
import { Message } from '../components/Message.tsx';
import { useToast } from '../components/Toast.tsx';
import { playerToken } from '../lib/playerToken.ts';
import { usePlayerSocket, type PlayerConnection } from '../lib/usePlayerSocket.ts';

export const PlayerContext = createContext<PlayerConnection | null>(null);

/** The student's live connection, shared by the lobby and the game. */
export function usePlayer(): PlayerConnection {
  const player = useContext(PlayerContext);
  if (!player) throw new Error('usePlayer needs a PlayerContext above it');
  return player;
}

const joinLink = (text: string) => (
  <Link to="/" className="inline-block rounded border-2 border-green-400 bg-green-600 px-6 py-2 text-white hover:bg-green-500">
    {text}
  </Link>
);

/** Shows the page, unless this tab can't play any more. */
export function PlayerScreen({ player, children }: { player: PlayerConnection; children: ReactNode }) {
  switch (player.status) {
    case 'removed':
      return (
        <Message title="REMOVED FROM GAME" color="red">
          <p>You have been removed from this session</p>
          {joinLink('Join Another Quest')}
        </Message>
      );
    case 'replaced':
      return (
        <Message title="This player was replaced">
          <p>A new player was started in this browser.</p>
          {joinLink('Go to the join page')}
        </Message>
      );
    case 'superseded':
      return (
        <Message title="Open in another tab">
          <p>Your quest is running in a newer tab.</p>
          <Button onClick={player.useThisTab}>Use this tab</Button>
        </Message>
      );
    case 'connecting':
    case 'online':
    case 'offline':
      if (player.state) return children;
      return (
        <Message title={player.status === 'offline' ? 'CONNECTION LOST' : 'CONNECTING...'}>
          <p>{player.status === 'offline' ? 'Attempting to reconnect...' : 'Entering the arena...'}</p>
        </Message>
      );
  }
}

function Connected({ token }: { token: string }) {
  const player = usePlayerSocket(token);
  return (
    <PlayerContext value={player}>
      <PlayerScreen player={player}>
        <Outlet />
      </PlayerScreen>
    </PlayerContext>
  );
}

export function PlayerLayout() {
  // Read once: if another tab starts a new player, this tab must not turn into them.
  const [saved] = useState(playerToken.get);
  const toast = useToast();
  useEffect(() => {
    if (!saved) toast('Please join a room first.', 'error');
  }, [saved, toast]);
  return saved ? <Connected token={saved.token} /> : <Navigate to="/" replace />;
}
