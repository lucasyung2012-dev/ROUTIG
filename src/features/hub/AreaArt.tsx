import type { ReactNode } from 'react';
import type { NavModuleId } from '@/app/modules';

/* Um desenho próprio para cada área: blocos, campo, planeta, braço do violão. Branco por cima da cor do módulo. */
const W = '#fff';
const GOLD = '#FFD45C';
const line = { fill: 'none', stroke: W, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Um bloco em perspectiva: o topo claro e os dois lados. */
const Cube = ({ x, y, on }: { x: number; y: number; on?: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 9 18 0l18 9-18 9z" fill={on ? GOLD : W} fillOpacity={on ? 1 : 0.95} />
    <path d="M0 9v19l18 9V18z" fill={on ? '#D99A1E' : W} fillOpacity={on ? 1 : 0.5} />
    <path d="M36 9v19l-18 9V18z" fill={on ? '#B57A0C' : W} fillOpacity={on ? 1 : 0.28} />
  </g>
);
const Ring = ({ x, y, r, part, color = W }: { x: number; y: number; r: number; part: number; color?: string }) => {
  const c = 2 * Math.PI * r;
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="none" stroke={W} strokeOpacity="0.25" strokeWidth="7" />
      <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * part} ${c}`} transform={`rotate(-90 ${x} ${y})`} />
    </>
  );
};

const ART: Record<NavModuleId, ReactNode> = {
  dashboard: (
    <>
      <rect x="14" y="14" width="44" height="40" rx="8" fill={W} fillOpacity="0.9" />
      <rect x="64" y="14" width="42" height="18" rx="6" fill={GOLD} />
      <rect x="64" y="38" width="42" height="42" rx="8" fill={W} fillOpacity="0.45" />
      <rect x="14" y="60" width="44" height="20" rx="6" fill={W} fillOpacity="0.3" />
    </>
  ),
  calendar: (
    <>
      <rect x="20" y="16" width="84" height="74" rx="12" fill={W} fillOpacity="0.92" />
      <path d="M20 34h84v-6a12 12 0 0 0-12-12H32a12 12 0 0 0-12 12z" fill="#EE4B7A" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
        <rect key={i} x={30 + (i % 4) * 17} y={43 + Math.floor(i / 4) * 15} width="11" height="9" rx="2.5" fill={i === 6 ? '#2A5FC0' : '#2A5FC0'} fillOpacity={i === 6 ? 1 : 0.22} />
      ))}
    </>
  ),
  academy: (
    <>
      <g transform="rotate(8 62 52)">
        <rect x="30" y="10" width="62" height="80" rx="6" fill={W} fillOpacity="0.95" />
        {[34, 46, 58, 70].map((y) => (
          <path key={y} d={`M40 ${y}h${y === 70 ? 22 : 42}`} stroke="#6A35D4" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
        ))}
        <circle cx="78" cy="72" r="15" fill={GOLD} />
        <path d="m71 72 5 5 9-10" fill="none" stroke="#4B2199" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  ),
  languages: (
    <>
      <path d="M12 20a10 10 0 0 1 10-10h34a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H34L22 65V54a10 10 0 0 1-10-10z" fill={W} fillOpacity="0.95" />
      <text x="39" y="43" textAnchor="middle" fontSize="28" fontWeight="800" fill="#0B7168">Ä</text>
      <path d="M58 44a10 10 0 0 1 10-10h32a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10v12L88 78H68a10 10 0 0 1-10-10z" fill={GOLD} />
      <path d="M84 41v4M72 48h24M78 48c1 9 8 15 17 19M90 48c-1 9-9 16-18 19" fill="none" stroke="#5E3B00" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  tasks: (
    <>
      <Cube x={24} y={48} />
      <Cube x={62} y={48} />
      <Cube x={43} y={20} on />
    </>
  ),
  projects: (
    <>
      {[[18, 60], [48, 40], [78, 72]].map(([x, h], i) => (
        <g key={x}>
          <rect x={x} y="14" width="24" height={h} rx="5" fill={W} fillOpacity={i === 1 ? 0.95 : 0.5} />
          <rect x={x! + 5} y="21" width="14" height="6" rx="2" fill={i === 1 ? GOLD : W} />
        </g>
      ))}
    </>
  ),
  music: (
    <g transform="rotate(-28 66 50)">
      <rect x="6" y="30" width="130" height="38" rx="4" fill="#5A1534" />
      {[30, 56, 80, 102].map((x) => (
        <path key={x} d={`M${x} 30v38`} stroke={W} strokeOpacity="0.55" strokeWidth="3" />
      ))}
      {[36, 43, 50, 57, 63].map((y, i) => (
        <path key={y} d={`M6 ${y}h130`} stroke={W} strokeWidth={2.4 - i * 0.3} />
      ))}
      <circle cx="43" cy="43" r="7" fill={GOLD} />
      <circle cx="68" cy="57" r="7" fill={GOLD} />
      <circle cx="68" cy="36" r="7" fill={GOLD} />
    </g>
  ),
  sports: (
    <>
      <g transform="rotate(10 62 52)">
        <rect x="16" y="14" width="96" height="70" rx="6" fill="#168A5E" stroke={W} strokeWidth="4" />
        <path d="M64 14v70M16 32h14v34H16M112 32H98v34h14" fill="none" stroke={W} strokeWidth="3.5" />
        <circle cx="64" cy="49" r="13" fill="none" stroke={W} strokeWidth="3.5" />
      </g>
      <circle cx="42" cy="66" r="11" fill={W} />
      <path d="m42 60 5.5 4-2 6.5h-7l-2-6.5z" fill="#0D6B4B" />
    </>
  ),
  focus: (
    <>
      {[[20, 22], [104, 18], [96, 84], [30, 78], [58, 12], [112, 54]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.8 : 2.8} fill={W} />
      ))}
      <circle cx="66" cy="50" r="23" fill={GOLD} />
      <path d="M47 41c10 4 26 4 37-3M44 54c12 5 32 5 44 0" stroke="#D99A1E" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="66" cy="50" rx="42" ry="11" fill="none" stroke={W} strokeWidth="4" transform="rotate(-18 66 50)" strokeDasharray="88 44 60 0" />
    </>
  ),
  habits: (
    <>
      <Ring x={64} y={50} r={37} part={0.78} />
      <Ring x={64} y={50} r={25} part={0.55} color={GOLD} />
      <Ring x={64} y={50} r={13} part={1} />
    </>
  ),
  goals: (
    <>
      <path d="M4 92 46 34l18 24 14-16 40 50z" fill={W} fillOpacity="0.35" />
      <path d="M36 92 78 30l42 62z" fill={W} fillOpacity="0.9" />
      <path d="M78 30V8" stroke={W} strokeWidth="4" strokeLinecap="round" />
      <path d="M80 9h24l-7 7 7 7H80z" fill={GOLD} />
      <path d="M58 92c6-10 18-12 16-22-1-6 6-8 5-14" fill="none" stroke="#943F0C" strokeWidth="4" strokeDasharray="5 7" strokeLinecap="round" />
    </>
  ),
  finance: (
    <>
      {[[30, 74], [30, 64], [62, 74], [62, 64], [62, 54], [62, 44], [94, 74], [94, 64], [94, 54]].map(([x, y], i) => (
        <g key={i}>
          <path d={`M${x! - 14} ${y}v7c0 4 6 7 14 7s14-3 14-7v-7`} fill="#D99A1E" />
          <ellipse cx={x} cy={y} rx="14" ry="6" fill={GOLD} />
        </g>
      ))}
      <path d="M16 46 44 24l16 6 36-22" {...line} />
    </>
  ),
  notes: (
    <g transform="rotate(7 64 52)">
      <rect x="30" y="12" width="68" height="78" rx="6" fill={W} fillOpacity="0.96" />
      <path d="M44 24h46M44 36h46M44 48h46M44 60h46M44 72h46M56 16v70M70 16v70M84 16v70" stroke="#85540A" strokeOpacity="0.16" strokeWidth="2" />
      {[22, 36, 50, 64, 78].map((y) => (
        <path key={y} d={`M24 ${y}h12`} stroke="#3E2700" strokeWidth="4" strokeLinecap="round" />
      ))}
      <path d="M50 38c8-9 11 8 19-1s9 6 17-1M50 56c8-7 11 6 19-1" fill="none" stroke="#5B34C9" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  library: (
    <>
      <rect x="22" y="22" width="16" height="66" rx="3" fill={W} fillOpacity="0.95" />
      <rect x="41" y="12" width="20" height="76" rx="3" fill={GOLD} />
      <rect x="64" y="28" width="14" height="60" rx="3" fill={W} fillOpacity="0.55" />
      <rect x="84" y="20" width="18" height="70" rx="3" fill="#EE4B7A" transform="rotate(12 93 55)" />
      <path d="M22 36h16M41 28h20M41 72h20" stroke="#2C439F" strokeWidth="3.5" />
      <path d="M12 92h104" {...line} />
    </>
  ),
  insights: (
    <>
      {[34, 52, 28, 66, 46].map((h, i) => (
        <rect key={i} x={16 + i * 20} y={90 - h} width="13" height={h} rx="4" fill={i === 3 ? GOLD : W} fillOpacity={i === 3 ? 1 : 0.75} />
      ))}
    </>
  ),
  inbox: (
    <>
      <path d="M64 6v32M50 26l14 14 14-14" {...line} stroke={GOLD} />
      <path d="M18 52h26c2 11 10 16 20 16s18-5 20-16h26v26a12 12 0 0 1-12 12H30a12 12 0 0 1-12-12z" fill={W} fillOpacity="0.9" />
    </>
  ),
};

export const AreaArt = ({ id, className }: { id: NavModuleId; className?: string }) => (
  <svg viewBox="0 0 124 100" className={className} aria-hidden>
    {ART[id]}
  </svg>
);
