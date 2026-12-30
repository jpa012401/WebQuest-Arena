import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { sameText } from '../../../shared/rules/checkAnswer.ts';
import { announce } from '../../lib/announce.ts';
import { splitParts, type QuestionProps } from './types.ts';

export function Ordering({ value, onChange, disabled, correct }: QuestionProps) {
  const items = value.split(',');
  const list = useRef<HTMLOListElement>(null);
  const [held, setHeld] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const keepFocus = useRef<string | null>(null);
  const answers = correct === null ? null : splitParts(correct, items.length);

  const handles = () => [...(list.current?.querySelectorAll<HTMLElement>('[data-option]') ?? [])];

  // Moving a row in the page drops the focus, so it is put back.
  useLayoutEffect(() => {
    if (keepFocus.current === null) return;
    handles()[value.split(',').indexOf(keepFocus.current)]?.focus();
    keepFocus.current = null;
  }, [value]);

  function move(from: number, to: number) {
    if (disabled || to < 0 || to >= items.length || from === to) return;
    const next = items.filter((_, i) => i !== from);
    next.splice(to, 0, items[from]);
    announce(`${items[from]} moved to position ${to + 1}`);
    onChange(next.join(','));
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (disabled) return;
    if (event.key === ' ') {
      event.preventDefault();
      setHeld(held === null ? items[index] : null);
      return;
    }
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    if (event.shiftKey || held !== null) {
      keepFocus.current = items[index];
      move(index, index + step);
    } else handles()[index + step]?.focus();
  }

  function onPointerDown(event: PointerEvent<HTMLLIElement>, index: number) {
    const target = event.target as HTMLElement;
    if (disabled || event.button !== 0 || target.closest('[data-move]')) return;
    // On a touch screen only the handle drags, so the rest of the row can still scroll the page.
    if (event.pointerType === 'touch' && !target.closest('[data-option]')) return;
    // jsdom has no pointer capture.
    if ('setPointerCapture' in event.currentTarget) event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ from: index, over: index });
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag) return;
    const over = [...(list.current?.children ?? [])].findIndex((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return event.clientY >= top && event.clientY <= bottom;
    });
    if (over !== -1 && over !== drag.over) setDrag({ ...drag, over });
  }

  function onPointerUp() {
    if (drag) move(drag.from, drag.over);
    setDrag(null);
  }

  return (
    <>
      <p className="mb-2 text-sm text-gray-400" id="ordering-help">
        Drag items to reorder, use the ↑↓ buttons, or press Space to pick an item up and ↑↓ to move it:
      </p>
      <ol ref={list} className="space-y-2">
        {items.map((item, i) => {
          const isRight = answers && sameText(item, answers[i]);
          const place = answers ? answers.findIndex((a) => sameText(a, item)) + 1 : 0;
          return (
            <li
              key={item}
              onPointerDown={(event) => onPointerDown(event, i)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              className={`answer-option flex select-none items-center gap-3 rounded p-3 ${drag?.from === i ? 'dragging' : ''} ${drag && drag.over === i && drag.from !== i ? 'drag-over' : ''} ${held === item ? 'selected' : ''} ${answers ? (isRight ? 'correct' : 'wrong') : ''} ${disabled ? 'disabled' : ''}`}
            >
              <button
                type="button"
                data-option
                className="drag-handle flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-slate-600 text-sm"
                aria-label={`Item ${i + 1}: ${item}`}
                aria-describedby="ordering-help"
                aria-pressed={held === item}
                disabled={disabled}
                onKeyDown={(event) => onKeyDown(event, i)}
                onBlur={() => {
                  if (keepFocus.current === null) setHeld(null);
                }}
              >
                ☰
              </button>
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-slate-600 text-xs" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 break-words">{item}</span>
              {answers && !isRight && <span className="ml-2 text-xs text-yellow-400">{`(should be #${place})`}</span>}
              <div className="flex gap-1">
                {[
                  { step: -1, sign: '↑', name: 'up' },
                  { step: 1, sign: '↓', name: 'down' },
                ].map(({ step, sign, name }) => (
                  <button
                    key={name}
                    type="button"
                    data-move
                    className="h-10 w-10 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-40"
                    aria-label={`Move ${item} ${name}`}
                    disabled={disabled || i + step < 0 || i + step >= items.length}
                    onClick={() => move(i, i + step)}
                  >
                    {sign}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
