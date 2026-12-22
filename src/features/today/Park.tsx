import type { ReactNode } from 'react';
import type { Park, Place } from '@/domain/history';

/* O parque: a ideia do Campus em desenho, sem 3D. Cada assunto ergue um lugar na paisagem do Hoje. */

const WIN = '#FFE29A';
/** Cada lugar desenhado com a base em (0, 0). Os detalhes chegam com o nível. */
export const DRAW: Record<Place, (l: number) => ReactNode> = {
  library: (l) => (
    <>
      <path d="M-15 0v-18h30V0z" fill="#F0A04B" />
      <path d="M-18-18 0-29l18 11z" fill="#B4520F" />
      <path d="M-11 0v-14M-4 0v-14M4 0v-14M11 0v-14" stroke="#fff" strokeOpacity=".75" strokeWidth="2.6" />
      {l > 2 && <circle cy="-22" r="2.6" fill={WIN} />}
    </>
  ),
  school: (l) => (
    <>
      <path d="M-17 0v-16h34V0z" fill="#B79BFF" />
      <path d="M-6 0v-28H6V0z" fill="#8E67F2" />
      <path d="M-8-28 0-37l8 9z" fill="#4E2BB8" />
      <circle cy="-22" r="3" fill="#fff" />
      <path d="M-13-10h4v5h-4zM9-10h4v5H9zM-2-7h4v7h-4z" fill={WIN} />
      {l > 2 && <path d="M0-37v-9l7 2.5L0-41" fill="#EE4B7A" stroke="#fff" strokeWidth=".8" />}
    </>
  ),
  court: (l) => (
    <>
      <path d="M-19 0q0-13 19-13T19 0z" fill="#34D399" />
      <path d="M-14 0q0-8 14-8t14 8z" fill="#0D8C7F" />
      <path d="M0-8v8M-8-1.5q8-4 16 0" stroke="#fff" strokeWidth="1.2" fill="none" />
      {l > 1 && <path d="M-18-4v-18M18-4v-18" stroke="#E9E5FF" strokeWidth="1.6" />}
      {l > 1 && <path d="M-22-25h8v4h-8zM14-25h8v4h-8z" fill={WIN} />}
    </>
  ),
  stage: (l) => (
    <>
      <path d="M-16 0v-3h32v3z" fill="#7B2A6E" />
      <path d="M-15-3q0-22 15-22T15-3z" fill="#F0609E" />
      <path d="M-10-3q0-15 10-15T10-3z" fill="#5A1A57" />
      <path d="M-2-6v-7l6-1.5v7" fill="none" stroke="#fff" strokeWidth="1.5" />
      <circle cx="-3.4" cy="-5.6" r="1.8" fill="#fff" />
      <circle cx="2.6" cy="-7" r="1.8" fill="#fff" />
      {l > 2 && <path d="M-10-20-18-34M10-20 18-34" stroke={WIN} strokeWidth="2" strokeOpacity=".7" />}
    </>
  ),
  flags: (l) => (
    <>
      <path d="M-13 0v-13h26V0z" fill="#38BDF8" />
      <path d="M-10-13v-14M0-13v-18M10-13v-14" stroke="#fff" strokeWidth="1.4" />
      <path d="M-10-27h7v5h-7z" fill="#FFC24B" />
      <path d="M0-31h8v5.5H0z" fill="#EE4B7A" />
      <path d="M10-27h7v5h-7z" fill="#2DD4BF" />
      <path d="M-9-9h4v5h-4zM-2-9h4v5h-4zM5-9h4v5H5z" fill={l > 1 ? WIN : '#1C5E9E'} />
    </>
  ),
  lab: (l) => (
    <>
      <path d="M-10 0v-32h20V0z" fill="#6C7CFF" />
      <path d="M-10 0v-32h5V0z" fill="#8FA0FF" />
      <path d="M-3-27h4v4h-4zM4-27h4v4H4zM-3-19h4v4h-4zM4-19h4v4H4zM-3-11h4v4h-4zM4-11h4v4H4z" fill={WIN} />
      {l > 1 && <path d="M0-32v-9" stroke="#fff" strokeWidth="1.4" />}
      {l > 1 && <circle cy="-42" r="2.2" fill="#EE4B7A" className="animate-twinkle" />}
    </>
  ),
  cafe: (l) => (
    <>
      <path d="M-13 0v-13h26V0z" fill="#FFF1E2" />
      <path d="M-16-13q0-7 4-7h24q4 0 4 7z" fill="#E5484D" />
      <path d="M-8-13q0-7 2-7h4v7zM4-13v-7h4q2 0 2 7z" fill="#fff" />
      <path d="M-9-9h7v5h-7zM3-9h5v9H3z" fill={l > 1 ? WIN : '#D9B48F'} />
    </>
  ),
};
/** Onde cada um fica no morro: longe do texto e do caminho. */
const SPOT: Record<Place, [number, number]> = { school: [146, 181], library: [186, 190], stage: [106, 171], lab: [224, 188], court: [66, 170], flags: [372, 176], cafe: [262, 178] };
const TREES = [[124, 175], [84, 169], [205, 191], [166, 187], [45, 173], [243, 184], [390, 178], [26, 180], [310, 163], [352, 171], [276, 172], [12, 187]] as const;
const SCALE = [0, 0.72, 0.9, 1.05, 1.22];

export function PlaceArt({ id, level }: { id: Place; level: number }) {
  return (
    <svg viewBox="-24 -46 48 48" className="h-12 w-12" aria-hidden>
      <g opacity={level ? 1 : 0.3}>{DRAW[id](Math.max(1, level))}</g>
    </svg>
  );
}

export function ParkScene({ park, night }: { park: Park; night: boolean }) {
  return (
    <g>
      {TREES.slice(0, park.trees).map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${0.75 + (i % 3) * 0.14})`}>
          <path d="M-1.2 0v-7h2.4v7z" fill="#5A3A2A" />
          <circle cy="-12" r="7" fill={night ? '#1F7A73' : '#34B98F'} />
          <circle cx="-2" cy="-14" r="3" fill="#fff" opacity=".18" />
        </g>
      ))}
      {park.places.map((p) =>
        p.level ? (
          <g key={p.id} transform={`translate(${SPOT[p.id][0]} ${SPOT[p.id][1] + 4}) scale(${SCALE[p.level]})`}>
            {DRAW[p.id](p.level)}
          </g>
        ) : null,
      )}
    </g>
  );
}
