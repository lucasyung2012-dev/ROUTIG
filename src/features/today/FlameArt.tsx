import { cn } from '@/ui/cn';

/** Cores por tamanho da sequência: a chama muda aos 7, 30 e 100 dias. */
const TIERS = [
  [100, '#FFF1B8', '#FFC24B', '#D98A00'],
  [30, '#9BE8FF', '#4D8DFF', '#6A35E8'],
  [7, '#FFE07A', '#FF6B8B', '#C32BC9'],
  [0, '#FFE07A', '#FF9A3D', '#EE4B3D'],
] as const;

/** A chama da sequência, com cara: acordada quando o dia já conta, cochilando quando ainda falta. */
export function FlameArt({ days, awake, className }: { days: number; awake: boolean; className?: string }) {
  const [tier, core, mid, edge] = TIERS.find(([n]) => days >= n)!;
  const id = `flame-${tier}`;
  return (
    <svg viewBox="0 0 100 116" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop stopColor={mid} />
          <stop offset="1" stopColor={edge} />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="110" rx="28" ry="5" fill="#0B1030" opacity=".3" />
      <g className={cn(awake && 'animate-flame')} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }} opacity={days || awake ? 1 : 0.65}>
        <path d="M52 4c4 18 34 30 34 62 0 24-16 42-36 42S14 90 14 68c0-15 8-24 13-33 3 7 6 10 10 12C36 30 42 14 52 4z" fill={`url(#${id})`} />
        <path d="M51 46c2 11 18 17 18 35 0 14-8 23-19 23s-19-8-19-21c0-9 5-14 8-19 2 4 4 5 6 6-1-9 2-17 6-24z" fill={core} />
        {awake ? (
          <>
            <circle cx="42" cy="80" r="3.6" fill="#3B1530" />
            <circle cx="58" cy="80" r="3.6" fill="#3B1530" />
            <circle cx="43.2" cy="78.8" r="1.1" fill="#fff" />
            <circle cx="59.2" cy="78.8" r="1.1" fill="#fff" />
            <path d="M43 88q7 8 14 0z" fill="#3B1530" />
          </>
        ) : (
          <g stroke="#3B1530" strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d="M38 81q4 3.5 8 0M54 81q4 3.5 8 0M47 91h6" />
          </g>
        )}
      </g>
      {!awake && (
        <g fill="#fff" fontWeight="800" className="animate-float">
          <text x="78" y="34" fontSize="17">
            z
          </text>
          <text x="88" y="19" fontSize="12">
            z
          </text>
        </g>
      )}
    </svg>
  );
}
