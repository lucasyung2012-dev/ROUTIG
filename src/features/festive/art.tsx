import type { Festive } from '@/domain/festive';

const BULBS = ['#FFC24B', '#EE4B7A', '#2DD4BF', '#FF7A45'];
const GOLD = ['#FFD98A', '#FFFFFF', '#F2B84B'];
const PARTY = ['#FFC24B', '#EE4B7A', '#2DD4BF', '#7A5CF5'];
const EGGS = ['#F7B7CF', '#A9DDF3', '#FFE08A', '#BFE6A8'];

/** O varal no alto do Hoje: luzes no Natal, bandeirinhas claras no Ano-novo. */
export function Garland({ kind }: { kind: Festive }) {
  return (
    <svg className="pointer-events-none absolute inset-x-0 top-0 h-7 w-full" aria-hidden>
      <defs>
        <pattern id={`garland-${kind}`} width="96" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 2Q48 20 96 2" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" fill="none" />
          {[12, 36, 60, 84].map((x, i) => {
            const u = x / 96;
            const y = 2 + 36 * u * (1 - u);
            return kind === 'xmas' ? (
              <g key={x} transform={`translate(${x} ${y})`}>
                <path d="M-2-1h4v4h-4z" fill="#17151D" fillOpacity=".7" />
                <path d="M0 3c4 0 5 4 3 7l-3 4-3-4c-2-3-1-7 3-7z" fill={BULBS[i]} />
                <circle cx="-1" cy="6.500" r="1.100" fill="#fff" opacity=".75" />
              </g>
            ) : kind === 'easter' ? (
              <g key={x} transform={`translate(${x} ${y})`}>
                <path d="M0 1c5 0 7 7 7 10a7 7 0 0 1-14 0c0-3 2-10 7-10z" fill={EGGS[i]} />
                <path d="M-6 9l3-2 3 2 3-2 3 2" fill="none" stroke="#fff" strokeWidth="1.600" />
              </g>
            ) : (
              <path key={x} d={`M${x - 7} ${y}h14l-7 13z`} fill={kind === 'newYear' ? GOLD[i % 3] : PARTY[i]} />
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="28" fill={`url(#garland-${kind})`} />
    </svg>
  );
}

const BALLS = [[-5, -39], [6, -31], [-9, -23], [2, -20], [11, -12], [-13, -9], [-2, -9]] as const;
/** A árvore de Natal, com a base em (0,0) e uns 60 de altura. */
export function XmasTree({ gifts = false }: { gifts?: boolean }) {
  return (
    <g>
      <path d="M-3 0v-7h6v7z" fill="#7A4B2A" />
      <path d="M0-52l11 17H6l9 14H9l11 16h-40l11-16h-6l9-14h-5z" fill="#1F8A5B" />
      <path d="M0-52l11 17H6l9 14H9l11 16H0z" fill="#15694A" />
      <path d="M-7-33q8 5 14-2M-11-19q12 7 21-3M-15-7q16 5 30-3" stroke="#FFE3A3" strokeWidth="1.300" fill="none" strokeLinecap="round" />
      {BALLS.map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r="2.300" fill={BULBS[i % 4]} className="animate-twinkle" style={{ animationDelay: `${(i % 4) * 520}ms` }} />
      ))}
      <path d="M0-61l2.600 5.600 6 .7-4.500 4.100 1.200 6L0-47.600l-5.300 3 1.200-6-4.500-4.100 6-.7z" fill="#FFD15C" />
      {gifts && (
        <g>
          <path d="M8 1v-9h11v9z" fill="#EE4B7A" />
          <path d="M12.500 1v-9h2v9z" fill="#FFE3A3" />
          <path d="M-20 1v-7h9v7z" fill="#6542E0" />
          <path d="M-16.500 1v-7h2v7z" fill="#FFE3A3" />
        </g>
      )}
    </g>
  );
}

/** Um fogo de artifício aberto no céu. */
export function Burst({ x, y, r, color, delay }: { x: number; y: number; r: number; color: string; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="animate-twinkle" style={{ animationDelay: `${delay}ms`, animationDuration: '2.2s' }}>
        {Array.from({ length: 12 }, (_, k) => (
          <g key={k} transform={`rotate(${k * 30})`}>
            <path d={`M0 ${-r * 0.35}V${-r * (k % 2 ? 0.75 : 0.95)}`} stroke={color} strokeWidth="2" strokeLinecap="round" />
            <circle cy={-r * (k % 2 ? 0.95 : 1.15)} r="1.500" fill={k % 2 ? '#fff' : color} />
          </g>
        ))}
      </g>
    </g>
  );
}
/** Carnaval e aniversário: confete caindo longe do texto. */
export const Confetti = () => (
  <g>
    {Array.from({ length: 26 }, (_, i) => (
      <rect key={i} x={170 + ((i * 53) % 224)} y={36 + ((i * 31) % 108)} width={i % 3 ? 5 : 3} height={i % 3 ? 3 : 7} rx="1" fill={PARTY[i % 4]} transform={`rotate(${(i * 47) % 180} ${170 + ((i * 53) % 224)} ${36 + ((i * 31) % 108)})`} className="animate-twinkle" style={{ animationDelay: `${(i % 6) * 300}ms` }} />
    ))}
  </g>
);
/** O bolo do aniversário, com a base em (0,0). */
export const Cake = () => (
  <g>
    <path d="M-20 0v-16a5 5 0 0 1 5-5h30a5 5 0 0 1 5 5V0z" fill="#F7B7CF" />
    <path d="M-20-12q5 7 10 0t10 0 10 0 10 0v-4a5 5 0 0 0-5-5h-30a5 5 0 0 0-5 5z" fill="#fff" />
    <path d="M-10-21v-10M0-21v-12M10-21v-10" stroke="#7A5CF5" strokeWidth="3" />
    {[[-10, -34], [0, -36], [10, -34]].map(([x, y]) => (
      <path key={x} d={`M${x} ${y! - 5}q5 5 0 8q-5-3 0-8z`} fill="#FFC24B" className="animate-twinkle" />
    ))}
  </g>
);
/** Ovos no morro, na semana da Páscoa. */
export const HillEggs = () => (
  <g>
    {[[262, 206, 0], [280, 210, 1], [330, 204, 2], [214, 214, 3]].map(([x, y, i]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M0-16c6 0 9 8 9 12a9 9 0 0 1-18 0c0-4 3-12 9-12z" fill={EGGS[i!]} />
        <path d="M-8-5l4-3 4 3 4-3 4 3" fill="none" stroke="#fff" strokeWidth="2" />
      </g>
    ))}
  </g>
);
/** Longe do texto: entre a data e a sequência, e por cima dos morros. */
export const SkyParty = () => (
  <g>
    <Burst x={236} y={62} r={24} color="#FFD15C" delay={0} />
    <Burst x={386} y={96} r={13} color="#EE4B7A" delay={700} />
    <Burst x={258} y={118} r={15} color="#2DD4BF" delay={1300} />
  </g>
);

/** No caderno, desenhado à caneta embaixo do nome do dia. */
export function PenGarland({ kind }: { kind: Festive }) {
  return (
    <svg viewBox="0 0 320 34" className="mx-auto -mb-1 block h-9 w-full max-w-md px-3" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 5Q54 24 106 7T213 7T318 5" stroke="var(--jsoft)" strokeWidth="1.500" />
      {[22, 52, 82, 128, 160, 192, 236, 266, 296].map((x, i) => {
        const y = 5 + [7, 10, 7, -1, -2, -1, 7, 9, 6][i]!;
        const c = kind === 'xmas' ? ['#E0A21B', '#E0476F', '#1FA58F'][i % 3]! : kind === 'newYear' ? ['#E0A21B', 'var(--jpen)'][i % 2]! : ['#E0476F', '#1FA58F', '#E0A21B'][i % 3]!;
        return kind === 'xmas' ? (
          <path key={x} d={`M${x} ${y}v3m0 0c5 0 6 5 4 8l-4 5-4-5c-2-3-1-8 4-8z`} stroke={c} fill={c} fillOpacity=".3" strokeWidth="1.700" />
        ) : kind === 'easter' ? (
          <path key={x} d={`M${x} ${y}v2m0 0c4 0 6 6 6 9a6 6 0 0 1-12 0c0-3 2-9 6-9zm-5 8l2.500-2 2.500 2 2.500-2 2.500 2`} stroke={c} strokeWidth="1.700" />
        ) : kind !== 'newYear' ? (
          <path key={x} d={`M${x - 7} ${y}h14l-7 14z`} stroke={c} fill={c} fillOpacity=".3" strokeWidth="1.700" />
        ) : (
          <path key={x} d={`M${x} ${y}v14M${x - 6} ${y + 3.5}l12 7M${x + 6} ${y + 3.5}l-12 7`} stroke={c} strokeWidth="1.800" />
        );
      })}
    </svg>
  );
}
