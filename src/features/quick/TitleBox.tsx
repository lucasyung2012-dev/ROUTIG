import { useLayoutEffect, useRef } from 'react';

const fit = (el: HTMLTextAreaElement) => {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
};
/** O nome, para mudar ali mesmo. Nome comprido desce para a segunda linha em vez de sumir. */
export function TitleBox({ title, label, onDone }: { title: string; label: string; onDone: (v: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (box.current) fit(box.current);
  }, [title]);
  return (
    <textarea
      ref={box}
      rows={1}
      aria-label={label}
      defaultValue={title}
      maxLength={160}
      enterKeyHint="done"
      onInput={(e) => fit(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const v = e.target.value.replace(/\s+/g, ' ');
        if (v !== title) onDone(v);
      }}
      className="block w-full resize-none overflow-hidden rounded-lg bg-transparent py-0.5 font-semibold leading-snug text-fg outline-none focus:bg-surface focus:px-2"
    />
  );
}
