import type { ReactNode } from 'react';

const COLORS = { red: 'text-red-400', yellow: 'text-yellow-400', green: 'text-green-400' };

/** A whole page that says one thing. */
export const Message = ({ title, color = 'yellow', children }: { title: string; color?: keyof typeof COLORS; children?: ReactNode }) => (
  <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
    <div className="retro-card w-full max-w-lg rounded-lg p-8 text-center">
      <h1 className={`pixel-title mb-4 text-xl ${COLORS[color]}`}>{title}</h1>
      <div className="space-y-4 text-lg text-gray-400">{children}</div>
    </div>
  </main>
);
