import type { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../shared/contracts/events.ts';
import type { HostView } from '../../shared/contracts/game.ts';
import type { SessionStatus } from '../../shared/rules/session.ts';
import type { GameService } from '../game/GameService.ts';

/** Shortest time between two standings updates in one room. */
const STANDINGS_MS = 500;

export type SocketData = { player: { id: string; code: string } | null };
export type GameServer = Server<ClientEvents, ServerEvents, Record<string, never>, SocketData>;

export const playersRoom = (code: string) => `players:${code}`;
export const hostRoom = (code: string) => `host:${code}`;

export function createBroadcast(io: GameServer, game: GameService, isConnected: (playerId: string) => boolean) {
  const waiting = new Map<string, { timer: NodeJS.Timeout; again: boolean }>();

  const hostView = (code: string): HostView => {
    const view = game.hostView(code);
    return { ...view, players: view.players.map((p) => ({ ...p, connected: isConnected(p.id) })) };
  };

  const showsLeaderboard = (code: string) => game.session(code).settings.showLeaderboard;

  function sendStandings(code: string) {
    if (showsLeaderboard(code)) {
      io.to(playersRoom(code)).emit('leaderboard', { entries: game.leaderboard(code) });
      io.to(playersRoom(code)).emit('race', { entries: game.race(code) });
    }
    if (io.of('/').adapter.rooms.has(hostRoom(code))) io.to(hostRoom(code)).emit('host:view', hostView(code));
  }

  function wait(code: string) {
    const timer = setTimeout(() => {
      const { again } = waiting.get(code) ?? { again: false };
      waiting.delete(code);
      if (again) standings(code);
    }, STANDINGS_MS);
    waiting.set(code, { timer, again: false });
  }

  /** Sends the standings now, or once shortly if they were just sent. */
  function standings(code: string) {
    const pending = waiting.get(code);
    if (pending) {
      pending.again = true;
      return;
    }
    sendStandings(code);
    wait(code);
  }

  const forget = (code: string) => {
    clearTimeout(waiting.get(code)?.timer);
    waiting.delete(code);
  };

  return {
    hostView,
    standings,
    forget,

    players: (code: string): void => {
      io.to(playersRoom(code)).emit('room:players', { players: game.lobbyPlayers(code) });
      standings(code);
    },

    status(code: string, status: SessionStatus) {
      io.to(playersRoom(code)).emit('session:status', { status });
      forget(code);
      standings(code);
    },

    /** What a student who has just connected missed. */
    catchUp(socketId: string, code: string) {
      const to = io.to(socketId);
      to.emit('room:players', { players: game.lobbyPlayers(code) });
      if (!showsLeaderboard(code)) return;
      to.emit('leaderboard', { entries: game.leaderboard(code) });
      to.emit('race', { entries: game.race(code) });
    },

    stop() {
      for (const code of [...waiting.keys()]) forget(code);
    },
  };
}
