import { cn } from '@/ui/cn';

/** Desenhos à caneta do caderno: rabisco do quadradinho, carinha, marca-texto e o círculo em volta. */
export const MOOD_COLORS = ['#8fa3bf', '#7cc4ff', '#c9b6ff', '#ffd24a', '#5fdc97'] as const;

export function Scribble({ color, seed }: { color: string; seed: number }) {
  let d = '';
  for (let i = 0; i <= 5; i++) {
    const q = (((seed * 7 + i * 31) % 5) - 2) * 0.5;
    d += `${i ? 'L' : 'M'}${3 + i * 2.8 + q} ${i % 2 ? 3.4 - q * 0.5 : 16.6 + q * 0.5}`;
  }
  return (
    <svg viewBox="0 0 20 20" preserveAspectRatio="none" aria-hidden>
      <path className="jn-ink" d={d} stroke={color} strokeWidth="4" />
    </svg>
  );
}

export function Face({ mood, className }: { mood: number; className?: string }) {
  const c = [-3, -1.6, 0, 2, 3.6][mood] ?? 0;
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <rect x="1.5" y="1.5" width="17" height="17" rx="4" fill={MOOD_COLORS[mood]} />
      <path className="jn-ink" stroke="#23233a" strokeWidth="1.4" d={`M7 7.6v.6M13 7.6v.6M6.4 ${12.8 - c * 0.35}Q10 ${12.8 + c} 13.6 ${12.8 - c * 0.35}`} />
    </svg>
  );
}

export const Ring = ({ fresh }: { fresh: boolean }) => (
  <svg viewBox="0 0 60 60" className={cn('absolute inset-0 h-full w-full overflow-visible', fresh && 'jn-new')} aria-hidden>
    <path className="jn-ink" d="M40 7C18 1 4 16 6 33c2 17 20 24 35 18 14-6 18-24 8-36C43 7 32 5 24 8" stroke="#e0355f" strokeWidth="2.6" />
  </svg>
);

export const Marker = ({ color, fresh }: { color: string; fresh: boolean }) => (
  <svg viewBox="0 0 100 24" preserveAspectRatio="none" className={cn('absolute -left-1.5 top-[8%] h-[90%] w-[calc(100%+14px)] overflow-visible opacity-60', fresh && 'jn-new')} aria-hidden>
    <path className="jn-ink" d="M3 13C30 9 65 15 97 11" stroke={color} strokeWidth="16" />
  </svg>
);

export const Tick = ({ fresh }: { fresh: boolean }) => (
  <svg viewBox="0 0 24 24" className={cn('absolute -right-1.5 -top-1.5 h-[135%] w-[135%] overflow-visible', fresh && 'jn-new')} aria-hidden>
    <path className="jn-ink" d="M5 13l5 6L21 3" stroke="var(--jpen)" strokeWidth="3" />
  </svg>
);
