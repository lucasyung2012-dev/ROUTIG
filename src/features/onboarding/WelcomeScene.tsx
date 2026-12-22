import { useSettings } from '@/app/SettingsProvider';
import { RoutigMark } from '@/brand/Logo';
import type { Period } from '@/features/home/HomePlaza';

const SKY: Record<Period, [string, string, string]> = {
  morning: ['#4A56D8', '#8E6BF2', '#FFB59A'],
  afternoon: ['#5340D6', '#9450EC', '#F57FA6'],
  night: ['#0B1030', '#2C2175', '#7A45C4'],
};
const STARS = [[30, 60], [84, 26], [128, 84], [52, 142], [292, 40], [346, 84], [370, 28], [318, 146], [18, 206], [382, 200], [-90, 70], [-180, 130], [500, 60], [600, 140]] as const;

/** A abertura: a lua (ou o sol) guarda o símbolo do ROUTIG, e a estrada chega até ele. O chão vira o fundo da tela. */
export function WelcomeScene({ period, className }: { period: Period; className?: string }) {
  const { t } = useSettings();
  const [a, b, c] = SKY[period];
  const night = period === 'night';
  return (
    <div className={className} style={{ backgroundImage: `linear-gradient(${a}, ${b} 55%, ${c})` }}>
      <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMax meet" className="block h-full w-full overflow-visible" role="img" aria-label={t('app.name')}>
        <defs>
          <linearGradient id="wl-road" gradientUnits="userSpaceOnUse" x1="0" y1="400" x2="0" y2="236">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor="#FFD98A" />
          </linearGradient>
          <radialGradient id="wl-glow">
            <stop offset="0.55" stopColor={night ? '#CFC6FF' : '#FFE9B8'} stopOpacity="0.55" />
            <stop offset="1" stopColor={night ? '#CFC6FF' : '#FFE9B8'} stopOpacity="0" />
          </radialGradient>
        </defs>
        {night && STARS.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1.4 : 2.3} fill="#fff" className="animate-twinkle" style={{ animationDelay: `${i * 210}ms` }} />)}
        <circle cx="200" cy="168" r="152" fill="url(#wl-glow)" className="animate-pulse" style={{ animationDuration: '5s' }} />
        <circle cx="200" cy="168" r="88" fill={night ? '#F3F0FF' : '#FFF6DF'} />
        <g transform="translate(143 104)">
          <RoutigMark size={114} animated />
        </g>
        <path d="M-900 300Q-600 236-300 280T60 250Q120 226 200 238T400 262T720 250T1300 280V420H-900z" fill={night ? '#3B2A8C' : '#7A4BE6'} />
        <path d="M-900 330Q-500 280-200 318T120 300T400 306T760 296T1300 320V420H-900z" fill={night ? '#241B63' : '#5B34C9'} />
        <path d="M150 412C186 384 300 376 292 344S150 326 160 298S214 268 200 239" fill="none" stroke="url(#wl-road)" strokeWidth="13" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="animate-draw-route" />
        {[[40, 330], [66, 338], [338, 326], [362, 334], [-60, 336], [470, 330]].map(([x, y]) => (
          <path key={x} d={`M${x} ${y! - 44}l17 38h-34z`} fill={night ? '#150F45' : '#361C8A'} />
        ))}
        <path d="M-900 372Q-400 350-100 376T200 384T500 368T900 378T1300 366V440H-900z" fill="rgb(var(--bg))" />
      </svg>
    </div>
  );
}
