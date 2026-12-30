import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

type Props = { title: string; onClose: () => void; children: ReactNode; className?: string };

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Holds the keyboard focus until it closes. */
export function Modal({ title, onClose, children, className = 'max-w-lg' }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  // A focused button that becomes disabled drops the focus to the page, where Escape would do nothing.
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus();
  });

  function onKeyDown(event: KeyboardEvent) {
    // The page's own shortcuts stay off while this is open.
    event.stopPropagation();
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === box.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onKeyDown={onKeyDown}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`retro-card max-h-full w-full overflow-y-auto rounded-lg p-6 text-left outline-none ${className}`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="pixel-text text-lg text-green-400">
            {title}
          </h2>
          <button type="button" aria-label="Close" className="text-2xl text-gray-400 hover:text-white" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
