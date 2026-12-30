const REGION = 'sr-announcer';
export const announcerProps = { id: REGION, 'aria-live': 'polite', 'aria-atomic': true, className: 'sr-only' } as const;

/** Tells screen readers something that sighted students can see. */
export function announce(message: string) {
  const region = document.getElementById(REGION);
  if (!region) return;
  region.textContent = '';
  // Screen readers skip a message that is set in the same moment as it is cleared.
  setTimeout(() => (region.textContent = message), 100);
}
