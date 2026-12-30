import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  REQUESTS,
  type ClientEvents,
  type Replies,
  type Reply,
  type RequestName,
  type RequestPayload,
  type ServerEvents,
} from '../../shared/contracts/events.ts';
import type { ErrorCode } from '../../shared/contracts/game.ts';
import type { Notifier } from '../app.ts';
import { GameError } from '../game/errors.ts';
import type { GameService } from '../game/GameService.ts';
import type { HostAuth } from '../http/hostAuth.ts';
import { createBroadcast, hostRoom, playersRoom, type GameServer, type SocketData } from './broadcast.ts';

type GameSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, SocketData>;
type LastMessage = 'player:removed' | 'player:replaced' | 'tab:superseded';

function refusal(code: ErrorCode, message: string) {
  return Object.assign(new Error(message), { data: { code, message } });
}

export function createSockets({ game, hostAuth }: { game: GameService; hostAuth: HostAuth }) {
  const io: GameServer = new Server({
    serveClient: false,
    maxHttpBufferSize: 100_000,
    // A phone that drops off the Wi-Fi shows as disconnected within 20 seconds.
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });
  /** The one live tab of each player. */
  const tabs = new Map<string, GameSocket>();
  const broadcast = createBroadcast(io, game, (playerId) => tabs.has(playerId));

  io.use((socket, next) => {
    const { host, token } = socket.handshake.auth as { host?: unknown; token?: unknown };
    if (host === true) {
      socket.data.player = null;
      next(hostAuth.isHost(socket.handshake.headers.cookie) ? undefined : refusal('HOST_ONLY', 'Enter the host PIN first.'));
      return;
    }
    const player = typeof token === 'string' ? game.playerByToken(token) : null;
    if (!player) {
      next(refusal('INVALID_TOKEN', 'Join a room first.'));
      return;
    }
    socket.data.player = { id: player.id, code: player.code };
    next();
  });

  /** Says why, then closes. The map entry goes first, so this doesn't count as the student dropping out. */
  function closeTab(playerId: string, why: LastMessage) {
    const socket = tabs.get(playerId);
    if (!socket) return;
    tabs.delete(playerId);
    socket.emit(why);
    socket.disconnect(true);
  }

  function answer<E extends RequestName>(socket: GameSocket, event: E, handler: (payload: RequestPayload<E>) => Replies[E]) {
    // Typed loosely because a browser can send anything.
    const untyped = socket as unknown as Socket;
    untyped.on(event as string, (...args: unknown[]) => {
      const last = args[args.length - 1];
      if (typeof last !== 'function') return;
      const send = last as (message: Reply<Replies[E]>) => void;
      const payload = REQUESTS[event].safeParse(args[0]);
      if (!payload.success) {
        send({ ok: false, error: { code: 'INVALID_INPUT', message: "That message can't be read." } });
        return;
      }
      try {
        send({ ok: true, data: handler(payload.data as RequestPayload<E>) });
      } catch (error) {
        if (error instanceof GameError) {
          send({ ok: false, error: { code: error.code, message: error.message } });
          return;
        }
        console.error(error);
        send({ ok: false, error: { code: 'INTERNAL', message: 'Something went wrong on the server.' } });
      }
    });
  }

  function refuse(socket: GameSocket, events: RequestName[]) {
    for (const event of events) {
      answer(socket, event, () => {
        throw new GameError('NOT_ALLOWED', "You can't do that.");
      });
    }
  }

  function connectPlayer(socket: GameSocket, { id, code }: NonNullable<SocketData['player']>) {
    closeTab(id, 'tab:superseded');
    tabs.set(id, socket);
    void socket.join(playersRoom(code));
    broadcast.catchUp(socket.id, code);
    broadcast.standings(code);
    socket.on('disconnect', () => {
      if (tabs.get(id) !== socket) return;
      tabs.delete(id);
      broadcast.standings(code);
    });

    /** Runs a game action, then shows everyone what it changed. */
    const played = <T>(action: () => T): T => {
      const result = action();
      broadcast.standings(code);
      return result;
    };
    answer(socket, 'play:state', () => played(() => game.playState(id)));
    answer(socket, 'play:next', () => played(() => game.openNext(id)));
    answer(socket, 'play:answer', (p) => played(() => game.submit(id, p.questionId, p.answer)));
    answer(socket, 'play:hint', (p) => played(() => game.useHint(id, p.questionId)));
    answer(socket, 'play:powerup', (p) => played(() => game.usePowerup(id, p.questionId, p.type)));
    answer(socket, 'player:leave', () => {
      game.leave(id);
      tabs.delete(id);
      void socket.leave(playersRoom(code));
      broadcast.players(code);
      return null;
    });
    refuse(socket, ['host:watch', 'host:action', 'host:kick']);
  }

  function connectHost(socket: GameSocket) {
    answer(socket, 'host:watch', (p) => {
      const view = broadcast.hostView(p.code);
      for (const room of socket.rooms) if (room !== socket.id) void socket.leave(room);
      void socket.join(hostRoom(view.session.code));
      return view;
    });
    answer(socket, 'host:action', (p) => {
      const session = game.changeStatus(p.code, p.action);
      broadcast.status(session.code, session.status);
      return session;
    });
    answer(socket, 'host:kick', (p) => {
      const { code } = game.session(p.code);
      game.kick(code, p.playerId);
      closeTab(p.playerId, 'player:removed');
      broadcast.players(code);
      return null;
    });
    refuse(socket, ['play:state', 'play:next', 'play:answer', 'play:hint', 'play:powerup', 'player:leave']);
  }

  io.on('connection', (socket) => {
    if (socket.data.player) connectPlayer(socket, socket.data.player);
    else connectHost(socket);
  });

  const notify: Notifier = {
    playerJoined: broadcast.players,
    playerReplaced(playerId) {
      const code = tabs.get(playerId)?.data.player?.code;
      closeTab(playerId, 'player:replaced');
      if (code) broadcast.players(code);
    },
    sessionDeleted(code, playerIds) {
      broadcast.forget(code);
      for (const id of playerIds) closeTab(id, 'player:removed');
    },
  };

  return {
    notify,
    /** Call after Express is set up, or both answer the same requests. */
    attach(server: HttpServer) {
      io.attach(server);
    },
    async close() {
      await io.close();
      broadcast.stop();
    },
  };
}
