import type { ReactNode } from 'react';
import type { Decor } from '@/domain/myPark';

/** O que dá para plantar, desenhado com a base em (0, 0), na mesma escala dos lugares. */
export const DECOR_DRAW: Record<Decor, ReactNode> = {
  tree: (
    <>
      <path d="M-2 0v-12h4V0z" fill="#6B4430" />
      <circle cy="-20" r="12" fill="#34B98F" />
      <circle cx="-7" cy="-14" r="7" fill="#2A9C7A" />
      <circle cx="-3" cy="-24" r="4" fill="#fff" opacity=".2" />
    </>
  ),
  pine: (
    <>
      <path d="M-2 0v-7h4v7z" fill="#6B4430" />
      <path d="M-12-6 0-24 12-6z" fill="#1F8A72" />
      <path d="M-9-16 0-31l9 15z" fill="#2BA586" />
    </>
  ),
  flowers: (
    <>
      <ellipse rx="15" ry="4.5" cy="-1" fill="#2A9C7A" />
      {([[-9, -6, '#EE4B7A'], [-3, -10, '#FFC24B'], [3, -6, '#fff'], [9, -9, '#B79BFF']] as const).map(([x, y, c]) => (
        <g key={x}>
          <path d={`M${x} -1V${y}`} stroke="#1F8A72" strokeWidth="1.4" />
          <circle cx={x} cy={y} r="3.6" fill={c} />
          <circle cx={x} cy={y} r="1.3" fill="#7A3E12" />
        </g>
      ))}
    </>
  ),
  bench: (
    <>
      <path d="M-12-14h24v3.4h-24zM-12-9.4h24V-6h-24z" fill="#C97B3D" />
      <path d="M-13-6h26v3h-26z" fill="#E0954F" />
      <path d="M-10-3v3M10-3v3" stroke="#4B3A6B" strokeWidth="2.4" />
    </>
  ),
  lamp: (
    <>
      <circle cy="-31" r="13" fill="#FFE29A" opacity=".22" className="animate-twinkle" />
      <path d="M-1.3 0v-26h2.6V0zM-4 0h8v-2h-8z" fill="#3C3170" />
      <circle cy="-30" r="5" fill="#FFE29A" />
    </>
  ),
  pond: (
    <>
      <ellipse rx="21" ry="8" cy="-4" fill="#CFE9D8" />
      <ellipse rx="18" ry="6.2" cy="-4" fill="#4DB8F0" />
      <ellipse rx="7" ry="2" cx="-5" cy="-5.6" fill="#fff" opacity=".45" />
      <ellipse rx="3.6" ry="1.4" cx="8" cy="-2.6" fill="#34B98F" />
    </>
  ),
  fountain: (
    <>
      <ellipse rx="17" ry="6" cy="-4" fill="#D9D3F5" />
      <ellipse rx="13.5" ry="4" cy="-5.4" fill="#4DB8F0" />
      <path d="M-1.8-5v-13h3.6v13z" fill="#D9D3F5" />
      <path d="M0-18q-9-9-10 10M0-18q9-9 10 10M0-18v-7" stroke="#A9E0FF" strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  picnic: (
    <>
      <path d="M-16 0-9-9H16L9 0z" fill="#EE4B7A" />
      <path d="M-12.5-4.5h25M-4 0l7-9" stroke="#fff" strokeWidth="1.6" opacity=".8" />
      <path d="M-3-5q0-5 5-5t5 5z" fill="#C97B3D" />
      <circle cx="-6" cy="-6" r="2.2" fill="#FFC24B" />
    </>
  ),
};

export function DecorArt({ kind }: { kind: Decor }) {
  return (
    <svg viewBox="-24 -40 48 44" className="h-12 w-12" aria-hidden>
      {DECOR_DRAW[kind]}
    </svg>
  );
}
