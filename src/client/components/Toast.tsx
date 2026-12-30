import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type Kind = 'success' | 'error' | 'info' | 'warning';
type Message = { id: number; text: string; kind: Kind };

const COLORS: Record<Kind, string> = {
  success: 'bg-green-600 border-green-400',
  error: 'bg-red-600 border-red-400',
  info: 'bg-blue-600 border-blue-400',
  warning: 'bg-yellow-600 border-yellow-400',
};
const SHOWN_MS = 4000;

const ToastContext = createContext<(text: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(ToastContext);

/** Shows one short message at a time. A new one replaces the last. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  const show = useCallback((text: string, kind: Kind = 'info') => {
    setMessage((last) => ({ id: (last?.id ?? 0) + 1, text, kind }));
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <ToastContext value={show}>
      {children}
      {message && (
        <div
          key={message.id}
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`slide-in fixed bottom-6 right-6 z-[110] max-w-[calc(100vw-3rem)] rounded-lg border-2 px-6 py-3 text-lg shadow-lg ${COLORS[message.kind]}`}
        >
          {message.text}
        </div>
      )}
    </ToastContext>
  );
}
