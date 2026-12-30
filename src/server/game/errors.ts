import type { ErrorCode } from '../../shared/contracts/game.ts';

/** An expected refusal. The message is shown to students and hosts as it is. */
export class GameError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
