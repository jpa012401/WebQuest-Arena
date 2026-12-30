import { useEffect, useRef } from 'react';

type Keys = {
  /** False while an overlay covers the question. */
  enabled: boolean;
  answered: boolean;
  onSubmit: () => void;
  onNext: () => void;
  onHint: () => void;
};

/**
 * Page-wide shortcuts. An answer option names its own keys in `data-key`, and a shortcut clicks it,
 * so keyboard and mouse share one path.
 */
export function useQuestionKeys(keys: Keys) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const { enabled, answered, onSubmit, onNext, onHint } = latest.current;
      if (!enabled || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : document.body;
      const typing = target.matches('input, textarea, select');
      const isOption = target.matches('[data-option]');
      const otherControl = !isOption && target.matches('button, a');

      if (event.key === 'Enter') {
        // A held key would submit and then skip straight past the result.
        if (event.repeat) event.preventDefault();
        else if (!otherControl && target.getAttribute('aria-checked') !== 'false') {
          event.preventDefault();
          if (answered) onNext();
          else onSubmit();
        }
        return;
      }
      if (event.repeat || typing) return;
      if (event.key === ' ') {
        if (!answered || otherControl) return;
        event.preventDefault();
        onNext();
        return;
      }
      if (answered || !/^[a-z0-9]$/i.test(event.key)) return;
      const key = event.key.toLowerCase();
      const option = document.querySelector<HTMLElement>(`[data-key~="${key}"]:not(:disabled)`);
      if (option) {
        option.click();
        option.focus();
      } else if (key === 'h') onHint();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
