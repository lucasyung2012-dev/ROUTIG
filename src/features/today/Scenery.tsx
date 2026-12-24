import type { Period } from '@/features/home/HomePlaza';
import type { Festive } from '@/domain/festive';
import { Cake, Confetti, HillEggs, SkyParty, XmasTree } from '@/features/festive/art';
import { ParkScene, type Skyline } from './Park';

const SKY: Record<Period, [string, string, string]> = {
  morning: ['#2C5C9E', '#5F8FC4', '#F3C48B'],
  afternoon: ['#1F63AE', '#4A92D2', '#BFE0EC'],
  night: ['#10162C', '#1E2A4D', '#3A4C78'],
};
const STARS = [[186, 18], [222, 40], [254, 14], [204, 74], [246, 92], [8, 12], [176, 112], [282, 128], [386, 112], [12, 132], [96, 134], [366, 138]] as const;

/** A paisagem do dia: céu da hora, sol ou lua, nuvens passando e a rota subindo o morro. */
export function Scenery({ period, className, park, festive }: { period: Period; className?: string; park?: Skyline; festive?: Festive | null }) {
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
        <circle cx="336" cy={period === 'morning' ? 134 : 116} r="46" fill={night ? '#D8DDEA' : '#FFE3A3'} opacity="0.18" />
        <circle cx="336" cy={period === 'morning' ? 134 : 116} r="27" fill={night ? '#F1EFE6' : '#FFD15C'} />
        {night && <circle cx="326" cy="109" r="23" fill={b} />}
      </g>
      {!night && (
        <g fill="#fff" opacity="0.45" transform="translate(0 88)">
          <g className="animate-drift">
            <path d="M20 74h62a13 13 0 0 0 0-26 20 20 0 0 0-37-7 17 17 0 0 0-25 33z" />
          </g>
          <g className="animate-drift" style={{ animationDuration: '70s', animationDelay: '-34s' }}>
            <path d="M10 62h44a9 9 0 0 0 0-18 14 14 0 0 0-26-5 12 12 0 0 0-18 23z" />
          </g>
        </g>
      )}
      {festive === 'newYear' && <SkyParty />}
      {(festive === 'carnival' || festive === 'birthday') && <Confetti />}
      <path d="M0 196 Q70 142 150 178 T300 160 T400 178V260H0z" fill={night ? '#25445A' : '#6FAE6A'} opacity="0.75" />
      {park && <ParkScene park={park} night={night} />}
      <path d="M0 220 Q90 178 190 210 T400 200V260H0z" fill={night ? '#1B3440' : '#3F8455'} />
      <path d="M60 262C110 238 214 246 236 226S196 204 224 190 284 178 288 165" fill="none" stroke="url(#td-road)" strokeWidth="7" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="animate-draw-route" opacity="0.9" />
      {festive === 'xmas' ? (
        <g transform="translate(303 172) scale(.74)">
          <XmasTree />
        </g>
      ) : festive === 'birthday' ? (
        <g transform="translate(303 172)">
          <Cake />
        </g>
      ) : (
        <path d="M288 165v-24l15 6-15 7" fill="#EE4B7A" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      )}
      {festive === 'easter' && <HillEggs />}
      <path d="M0 246 Q120 218 240 244 T400 236V260H0z" fill={night ? '#12252E' : '#2B6343'} />
      {[[24, 240], [44, 246], [352, 240], [374, 236], [336, 246]].map(([x, y]) => (
        <path key={x} d={`M${x} ${y! - 26}l10 22h-20z`} fill={night ? '#0C1A21' : '#1D4A31'} />
      ))}
    </svg>
  );
}
