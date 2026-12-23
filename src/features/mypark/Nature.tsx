import { xy } from './spots';

/** O que nasce sozinho: moita, pedras, cogumelos, capim alto e tronco. */
const draw = (kind: number, night: boolean) => {
  const [leaf, light] = night ? ['#1D6A57', '#2A8069'] : ['#2F9A68', '#58C48C'];
  const stone = night ? ['#6A7391', '#8790AD'] : ['#B9BECF', '#D9DCE6'];
  if (kind === 0)
    return (
      <>
        <path d="M-30 0a13 13 0 0 1 6-22 16 16 0 0 1 28-6 14 14 0 0 1 24 12 9 9 0 0 1 2 16z" fill={leaf} />
        <path d="M-18-14a10 10 0 0 1 16-8M6-18a9 9 0 0 1 13 4" stroke={light} strokeWidth="4" strokeLinecap="round" fill="none" />
        <g fill="#EE4B7A">
          <circle cx="-14" cy="-7" r="3" />
          <circle cx="3" cy="-13" r="3" />
          <circle cx="17" cy="-6" r="3" />
        </g>
      </>
    );
  if (kind === 1)
    return (
      <>
        <path d="M-26 0l4-14 12-7 12 5 5 16z" fill={stone[0]} />
        <path d="M-20-12l10-6 9 4-8 3z" fill={stone[1]} />
        <path d="M6 0l3-9 9-3 8 5 2 7z" fill={stone[0]} />
      </>
    );
  if (kind === 2)
    return (
      <>
        <path d="M-10 0v-12M10 0v-8" stroke="#F6E3BE" strokeWidth="7" strokeLinecap="round" />
        <path d="M-25-12a15 14 0 0 1 30 0z" fill="#D8433F" />
        <path d="M0-7a10 9 0 0 1 20 0z" fill="#D8433F" />
        <g fill="#fff">
          <circle cx="-15" cy="-17" r="2.6" />
          <circle cx="-6" cy="-20" r="2.2" />
          <circle cx="10" cy="-11" r="1.800" />
        </g>
      </>
    );
  if (kind === 3)
    return (
      <>
        <path d="M-16 0q-2-16-9-22M-10 0q0-20-3-31M-3 0q2-18 9-26M4 0q3-13 13-17" stroke={leaf} strokeWidth="4" strokeLinecap="round" fill="none" />
        <g fill="#FFC24B">
          <ellipse cx="-13" cy="-33" rx="3" ry="6" />
          <ellipse cx="7" cy="-28" rx="3" ry="6" />
        </g>
      </>
    );
  return (
    <>
      <rect x="-26" y="-14" width="46" height="14" rx="6" fill={night ? '#5F4532' : '#9A6B43'} />
      <ellipse cx="20" cy="-7" rx="6" ry="7" fill="#E9C99A" />
      <ellipse cx="20" cy="-7" rx="2.600" ry="3" fill="none" stroke="#9A6B43" strokeWidth="1.500" />
      <path d="M-14-14q-2-8-8-9M-12-14q3-7 8-7" stroke={leaf} strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  );
};

/** Preenche os lugares vazios com mato vivo. Sai da frente quando algo é plantado ali. */
export function Nature({ cells, night }: { cells: readonly number[]; night: boolean }) {
  return (
    <g aria-hidden className="pointer-events-none">
      {cells.map((c) => {
        const [x, y] = xy(c);
        const dx = ((c * 37) % 41) - 20;
        return (
          <g key={c} transform={`translate(${x + dx} ${y - ((c * 13) % 9)}) scale(${(c % 2 ? -1 : 1) * (1 + ((c * 7) % 4) * 0.1)} ${1 + ((c * 7) % 4) * 0.1})`}>
            <ellipse rx="28" ry="5" cy="1" fill="#0B1030" opacity=".14" />
            {draw((c * 3 + Math.floor(c / 10)) % 5, night)}
          </g>
        );
      })}
    </g>
  );
}
