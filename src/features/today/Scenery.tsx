import type { Park } from '@/domain/history';
import type { Period } from '@/features/home/HomePlaza';
import { ParkScene } from './Park';

const SKY: Record<Period, [string, string, string]> = {
  morning: ['#4A56D8', '#8E6BF2', '#FFB59A'],
  afternoon: ['#5340D6', '#9450EC', '#F57FA6'],
  night: ['#0B1030', '#2C2175', '#7A45C4'],
};
const STARS = [[186, 18], [222, 40], [254, 14], [204, 74], [246, 92], [8, 12], [176, 112], [282, 128], [386, 112], [12, 132], [96, 134], [366, 138]] as const;

/** A paisagem do dia: céu da hora, sol ou lua, nuvens passando e a rota subindo o morro. */
export function Scenery({ period, className, park }: { period: Period; className?: string; park?: Park }) {
  const [a, b, c] = SKY[period];
  const night = period === 'night';
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="td-sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={a} />
          <stop offset="0.6" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
        <linearGradient id="td-road" x1="0" y1="1" x2="0" y2="0">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFD98A" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#td-sky)" />
      {night && STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1.2 : 2} fill="#fff" className="animate-twinkle" style={{ animationDelay: `${i * 210}ms` }} />)}
      <g className="animate-float" style={{ transformBox: 'fill-box' }}>
        <circle cx="336" cy={period === 'morning' ? 134 : 116} r="46" fill={night ? '#C9C2FF' : '#FFE3A3'} opacity="0.18" />
        <circle cx="336" cy={period === 'morning' ? 134 : 116} r="27" fill={night ? '#EDEAFF' : '#FFDD8F'} />
        {night && <circle cx="326" cy="109" r="23" fill={b} />}
      </g>
      {!night && (
        <g fill="#fff" opacity="0.28">
          <g className="animate-drift">
            <path d="M20 74h62a13 13 0 0 0 0-26 20 20 0 0 0-37-7 17 17 0 0 0-25 33z" />
          </g>
          <g className="animate-drift" style={{ animationDuration: '70s', animationDelay: '-34s' }}>
            <path d="M10 112h44a9 9 0 0 0 0-18 14 14 0 0 0-26-5 12 12 0 0 0-18 23z" />
          </g>
        </g>
      )}
      <path d="M0 196 Q70 142 150 178 T300 160 T400 178V260H0z" fill={night ? '#3B2A8C' : '#7A4BE6'} opacity="0.75" />
      {park && <ParkScene park={park} night={night} />}
      <path d="M0 220 Q90 178 190 210 T400 200V260H0z" fill={night ? '#241B63' : '#5B34C9'} />
      <path d="M60 262C110 238 214 246 236 226S196 204 224 190 284 178 288 165" fill="none" stroke="url(#td-road)" strokeWidth="7" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="animate-draw-route" opacity="0.9" />
      <path d="M288 165v-24l15 6-15 7" fill="#EE4B7A" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M0 246 Q120 218 240 244 T400 236V260H0z" fill={night ? '#151146' : '#4526A6'} />
      {[[24, 240], [44, 246], [352, 240], [374, 236], [336, 246]].map(([x, y]) => (
        <path key={x} d={`M${x} ${y! - 26}l10 22h-20z`} fill={night ? '#0F0D36' : '#361C8A'} />
      ))}
    </svg>
  );
}
