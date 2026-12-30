import { useEffect, useRef } from 'react';
import { letter } from '../../lib/format.ts';
import { Choice, LetterBox, letterKeys } from './Choices.tsx';
import type { QuestionProps } from './types.ts';

/** Draws the question's HTML with one styling, kept apart from the page's own styles. */
function Preview({ html, css, label, large = false }: { html: string; css: string; label?: string; large?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const root = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' });
    // Questions come from the host. Scripts in them are blocked by the server's Content-Security-Policy.
    root.innerHTML = `<style>
      :host { display: block; background: white; color: black; border-radius: 8px; overflow: hidden;
        padding: ${large ? 20 : 12}px; min-height: ${large ? 60 : 40}px; }
      .preview-box { ${css} }
    </style>${html}`;
  }, [html, css, large]);
  return <div ref={host} role="img" aria-label={label ?? 'Preview'} />;
}

export function VisualMatch(props: QuestionProps) {
  const { question } = props;
  const html = question.code_snippet ?? '<div class="preview-box">Sample</div>';
  return (
    <>
      <p className="mb-3 text-sm text-gray-400">Select the CSS code that produces this visual result:</p>
      <div className="mb-6 rounded-lg border-2 border-blue-500 bg-slate-900 p-4">
        <p className="mb-2 text-xs text-blue-400">TARGET RESULT:</p>
        <Preview html={html} css={question.target_css ?? ''} label="Target result" large />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="radiogroup" aria-label="CSS options">
        {(question.options ?? []).map((css, i) => (
          <Choice
            key={css}
            {...props}
            option={css}
            label={`Option ${letter(i)}: ${css}. Press ${letter(i)} or ${i + 1} to select.`}
            keys={letterKeys(i)}
            className="p-4 text-left"
          >
            <span className="mb-3 flex items-center gap-2">
              <LetterBox index={i} />
              <span className="text-xs text-gray-400">Option {letter(i)}</span>
            </span>
            <code className="mb-3 block whitespace-pre-wrap break-words rounded bg-slate-900/50 p-2 text-xs text-cyan-300">
              {css}
            </code>
            <Preview html={html} css={css} />
          </Choice>
        ))}
      </div>
    </>
  );
}
