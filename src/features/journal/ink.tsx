import { useId } from 'react';
import { MOOD, upOf, type MoodId } from '@/domain/moods';
import { cn } from '@/ui/cn';

/** Olhos e boca de cada humor. */
const EYES: Partial<Record<MoodId, string>> = {
  angry: 'M5.8 6.2l2.4 1.200M14.2 6.2l-2.400 1.200M7 8.400v.5M13 8.400v.5',
  anxious: 'M7 6.600v1.600M13 6.600v1.600M5.900 4.900l2-.7M14.100 4.900l-2-.7',
  tired: 'M5.900 8h2.300M11.800 8h2.300',
  calm: 'M5.900 7.700q1.150 1.200 2.300 0M11.800 7.700q1.150 1.200 2.300 0',
  happy: 'M5.900 8.200q1.150-1.500 2.300 0M11.800 8.200q1.150-1.500 2.300 0',
  great: 'M5.900 8.200q1.150-1.900 2.300 0M11.800 8.200q1.150-1.900 2.300 0',
};
const mouth = (up: number) => {
  const c = [-3, -1.8, 0, 2, 3.6][Math.round(up)]!;
  return `M6.4 ${12.8 - c * 0.35}Q10 ${12.8 + c} 13.6 ${12.8 - c * 0.35}`;
};

/** A carinha: com dois sentimentos, metade de cada cor; com mais, uma faixa para cada um. */
export function Face({ moods, className }: { moods: readonly MoodId[]; className?: string }) {
  const [a, b] = moods;
  const clip = useId();
  if (!a) return null;
  const lips = a === 'anxious' && !b ? 'M6.2 13.200l1.300-1.100 1.300 1.100 1.300-1.100 1.300 1.100 1.300-1.100 1.100 1' : a === 'tired' && !b ? 'M8 13.300q2-1.300 4 0' : mouth(upOf(moods));
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <rect x="1.5" y="1.5" width="17" height="17" rx="4.500" fill={MOOD[a].color} />
      {moods.length > 2 && (
        <>
          <clipPath id={clip}>
            <rect x="1.5" y="1.5" width="17" height="17" rx="4.500" />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            {moods.map((m, i) => (
              <rect key={m} x={1.5 + (17 / moods.length) * i} y="1.5" width={17 / moods.length + 0.2} height="17" fill={MOOD[m].color} />
            ))}
          </g>
        </>
      )}
      {b && moods.length === 2 && <path d="M18.5 3v11a4.500 4.500 0 0 1-4.500 4.500H3z" fill={MOOD[b].color} />}
      <path className="jn-ink" stroke="#23233a" strokeWidth="1.4" d={`${EYES[a] ?? 'M7 7.6v.6M13 7.6v.6'}${lips}`} />
    </svg>
  );
}

export const Ring = ({ fresh }: { fresh: boolean }) => (
  <svg viewBox="0 0 60 60" className={cn('absolute inset-0 h-full w-full overflow-visible', fresh && 'jn-new')} aria-hidden>
    <path className="jn-ink" d="M40 7C18 1 4 16 6 33c2 17 20 24 35 18 14-6 18-24 8-36C43 7 32 5 24 8" stroke="#e0355f" strokeWidth="2.6" />
  </svg>
);

export const Tick = ({ fresh }: { fresh: boolean }) => (
  <svg viewBox="0 0 24 24" className={cn('absolute -right-1.5 -top-1.5 h-[135%] w-[135%] overflow-visible', fresh && 'jn-new')} aria-hidden>
    <path className="jn-ink" d="M5 13l5 6L21 3" stroke="var(--jpen)" strokeWidth="3" />
  </svg>
);
