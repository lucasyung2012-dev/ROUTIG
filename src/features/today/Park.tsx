import type { Built } from '@/domain/town';
import { drawBuilding, Gold } from '@/features/mypark/Buildings';

/** O parque na paisagem do Hoje: as construções mais adiantadas, longe do texto e do caminho. */
const SPOT = [[208, 193], [160, 187], [262, 184], [373, 179]] as const;
const TREES = [[124, 175], [84, 169], [205, 191], [166, 187], [45, 173], [243, 184], [390, 178], [26, 180], [310, 163], [352, 171], [276, 172], [12, 187]] as const;
export interface Skyline {
  town: Built[];
  days: number;
}

export function ParkScene({ park, night }: { park: Skyline; night: boolean }) {
  const shown = [...park.town].filter((b) => b.parts).sort((a, b) => b.parts / b.full - a.parts / a.full).slice(0, SPOT.length);
  return (
    <g>
      <defs>
        <Gold />
      </defs>
      {TREES.slice(0, Math.ceil(park.days / 2)).map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${0.75 + (i % 3) * 0.14})`}>
          <path d="M-1.2 0v-7h2.4v7z" fill="#5A3A2A" />
          <circle cy="-12" r="7" fill={night ? '#1F7A73' : '#34B98F'} />
          <circle cx="-2" cy="-14" r="3" fill="#fff" opacity=".18" />
        </g>
      ))}
      {shown.map((b, i) => (
        <g key={b.id} transform={`translate(${SPOT[i]![0]} ${SPOT[i]![1] + 3}) scale(.58)`}>
          {drawBuilding(b)}
        </g>
      ))}
    </g>
  );
}
