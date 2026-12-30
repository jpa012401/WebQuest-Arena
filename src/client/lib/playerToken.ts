export type SavedPlayer = { token: string; nickname: string; code: string };

const KEY = 'webquest_player';
/** Used when the browser blocks storage, such as in some private windows. */
let memory: SavedPlayer | null = null;

function parse(text: string | null): SavedPlayer | null {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<SavedPlayer> | null;
    if (typeof value?.token !== 'string' || typeof value.nickname !== 'string' || typeof value.code !== 'string') {
      return null;
    }
    return { token: value.token, nickname: value.nickname, code: value.code };
  } catch {
    return null;
  }
}

export const playerToken = {
  get: (): SavedPlayer | null => {
    try {
      return parse(localStorage.getItem(KEY));
    } catch {
      return memory;
    }
  },
  set: (player: SavedPlayer): void => {
    memory = player;
    try {
      localStorage.setItem(KEY, JSON.stringify(player));
    } catch {
      // Kept in memory above.
    }
  },
  clear: (): void => {
    memory = null;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was stored.
    }
  },
};
