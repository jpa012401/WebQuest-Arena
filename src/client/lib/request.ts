import { io, type Socket } from 'socket.io-client';
import type {
  ClientEvents,
  Replies,
  Reply,
  RequestName,
  RequestPayload,
  ServerEvents,
} from '../../shared/contracts/events.ts';
import { Failure, offline } from './failure.ts';

export type GameSocket = Socket<ServerEvents, ClientEvents>;

const REPLY_MS = 8000;

/** Not connected yet: add listeners first, then call `connect()`. */
export const openSocket = (auth: { token: string } | { host: true }): GameSocket =>
  io({ auth, autoConnect: false, reconnectionDelayMax: 3000 });

/** Asks the server and waits for its reply. Never queues while offline, so an old tap can't arrive late. */
export function request<E extends RequestName>(
  socket: GameSocket | null,
  event: E,
  payload: RequestPayload<E>,
): Promise<Replies[E]> {
  if (!socket?.connected) return Promise.reject(offline());
  return new Promise((resolve, reject) => {
    // Socket.IO's types can't follow a generic event name.
    const untyped = socket as unknown as Socket;
    untyped.timeout(REPLY_MS).emit(event as string, payload, (lost: Error | null, reply: Reply<Replies[E]>) => {
      if (lost) reject(offline());
      else if (reply.ok) resolve(reply.data);
      else reject(new Failure(reply.error.code, reply.error.message));
    });
  });
}

/** The error code the server gave when it refused the connection, if it did. */
export const refusalCode = (error: Error): string | undefined => (error as { data?: { code?: string } }).data?.code;
