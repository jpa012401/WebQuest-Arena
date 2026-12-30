/** 75,000 ms is "1:15". */
export function formatTime(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const formatSeconds = (ms: number): string => `${Math.round(ms / 1000)}s`;

/** 0 is A. */
export const letter = (index: number): string => String.fromCharCode(65 + index);
