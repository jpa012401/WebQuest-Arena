import { useEffect, useRef, type ReactNode } from 'react';

type Props = { label: string; children: ReactNode };

/** Covers the page and takes the focus, so keys don't reach what is behind it. */
export function Overlay({ label, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className="overlay p-4 outline-none">
      <div className="text-center">{children}</div>
    </div>
  );
}

const DOTS = { yellow: 'bg-yellow-400', red: 'bg-red-400' };

export const Dots = ({ color }: { color: keyof typeof DOTS }) => (
  <div className="mt-6 flex justify-center gap-2" aria-hidden="true">
    {[0, 0.1, 0.2].map((delay) => (
      <span
        key={delay}
        className={`h-3 w-3 animate-bounce rounded-full ${DOTS[color]}`}
        style={{ animationDelay: `${delay}s` }}
      />
    ))}
  </div>
);
