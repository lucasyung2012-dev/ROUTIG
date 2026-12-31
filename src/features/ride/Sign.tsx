import { useEffect, useRef, useState } from 'react';
import '@fontsource/pixelify-sans/latin-600.css';

/** O letreiro do ônibus. De vez em quando ele comemora em inglês, como na série. */
export function BusSign({ title, sub, cheer }: { title: string; sub: string; cheer: { n: number; text: string } | null }) {
  const [now, setNow] = useState('');
  const seen = useRef(cheer?.n);
  useEffect(() => {
    if (!cheer || cheer.n === seen.current) return;
    seen.current = cheer.n;
    setNow(cheer.text);
    const id = setTimeout(() => setNow(''), 3600);
    return () => clearTimeout(id);
  }, [cheer]);
  return (
    <div className="relative min-w-0 overflow-hidden rounded-xl border-2 border-[#e0ac48] bg-[#120c26] px-3.5 pb-1.5 pt-1 text-[#ffb52e] shadow-[inset_0_0_18px_#000]" style={{ fontFamily: "'Pixelify Sans', monospace" }}>
      <h1 className={now ? 'sr-only' : 'text-[1.9rem] font-semibold leading-none'}>{title}</h1>
      <p className={now ? 'sr-only' : 'mt-0.5 text-lg leading-tight text-[#ffd98a] [font-family:Inter_Variable,Inter,sans-serif]'}>{sub}</p>
      {now && (
        <p key={cheer?.n} lang="en" aria-hidden className="flex min-h-[3.2rem] animate-pop items-center text-[1.35rem] font-semibold leading-none">
          {now}
        </p>
      )}
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(#0000_50%,#0002_50%)] bg-[length:100%_3px]" />
    </div>
  );
}
