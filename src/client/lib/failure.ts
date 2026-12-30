import type { ErrorCode } from '../../shared/contracts/game.ts';

/** A refused or failed request. The message can be shown as it is. */
export class Failure extends Error {
  readonly code: ErrorCode | 'OFFLINE';
  /** The whole reply, for the few that carry more than a message. */
  readonly body: unknown;

  constructor(code: ErrorCode | 'OFFLINE', message: string, body?: unknown) {
    super(message);
    this.code = code;
    this.body = body;
  }
}

/** Fires on `window` when the server no longer accepts this browser as the host. */
export const HOST_SIGNED_OUT = 'host-signed-out';

export const offline = () => new Failure('OFFLINE', 'Connection error. Please try again.');

export const messageOf = (error: unknown): string =>
  error instanceof Failure ? error.message : 'Something went wrong. Please try again.';
