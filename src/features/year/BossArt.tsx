import { useId, type ReactNode } from 'react';
import type { BossArtId } from '@/domain/myYear';

const N = '#170a33';
const Y = '#f4c81c';
const C = '#f5ead0';
const R = '#c92a1f';

/** O olho, a sobrancelha e a boca de todo chefão. Vencido, o olho vira um X. */
function Face({ cx, cy, s = 1, out, eye }: { cx: number; cy: number; s?: number; out: boolean; eye: ReactNode }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`}>
      <ellipse cy={-24} rx={56} ry={42} fill={C} />
      {out ? (
        <path d="M-24 -46 24 -2M24 -46 -24 -2" stroke={R} strokeWidth={13} strokeLinecap="round" />
      ) : (
        <>
          {eye}
          <path d="M-68 -40C-46 -82 42 -90 68 -46L66 -34C38 -60 -34 -60 -58 -26Z" fill={N} />
        </>
      )}
      {out ? (
        <path d="M-52 58C-28 36 30 36 54 56" stroke="#0b0418" strokeWidth={12} strokeLinecap="round" fill="none" />
      ) : (
        <>
          <path d="M-74 34C-40 54 40 54 74 32C68 86 -68 88 -74 34Z" fill="#0b0418" />
          <path d="M-66 39l10 17 12-12 12 18 13-15 14 17 14-17 14 16 12-18 12 13 10-17C40 53 -38 54 -66 39Z" fill={Y} />
          <path d="M-42 71l10-14 12 17 14-15 13 15 13-16 13 13C16 80 -22 80 -42 71Z" fill={Y} />
        </>
      )}
    </g>
  );
}

const pupil = (inside: ReactNode) => (
  <>
    <circle cx={8} cy={-20} r={29} fill={R} />
    {inside}
    <circle cx={-4} cy={-34} r={5} fill="#fff" opacity={0.85} />
  </>
);

const Horns = ({ y = 0 }: { y?: number }) => (
  <g transform={`translate(0 ${y})`}>
    <path d="M74 78C50 62 42 40 46 14 64 32 84 40 110 50ZM196 50C222 42 240 28 252 6 258 36 250 62 230 82Z" fill={N} />
    <path d="M68 60C58 50 53 40 53 30 64 41 76 46 90 50ZM216 50C230 44 240 36 247 26 247 42 242 54 232 66Z" fill={Y} />
  </g>
);

/** Os chefões: o rolo que não acaba, o relógio do depois, o travesseiro da preguiça e a palheta do "começo e paro". */
export function BossArt({ id, out = false, className }: { id: BossArtId; out?: boolean; className?: string }) {
  const g = useId();
  const body = `url(#${g})`;
  return (
    <svg viewBox="0 0 342 262" className={className} aria-hidden>
      <defs>
        <radialGradient id={g} cx=".62" cy=".34" r=".8">
          <stop stopColor="#5b2ab0" />
          <stop offset=".55" stopColor="#34146b" />
          <stop offset="1" stopColor="#120726" />
        </radialGradient>
      </defs>
      <ellipse cx={160} cy={246} rx={138} ry={11} fill="#000" opacity={0.28} />
      {id === 'reel' && (
        <>
          <path d="M196 196C250 214 262 238 318 236L342 236 342 190C300 192 280 176 240 150Z" fill={C} />
          <path d="M196 196C250 214 262 238 318 236L342 236 342 229C300 232 262 224 206 188Z" fill="#cdbb90" />
          <path d="M248 170l28 19-7 26-31-21ZM290 198l38 4v25l-40-3Z" fill={N} />
          <path d="M256 186l13 13-16-1ZM302 206l13 8-13 8Z" fill={R} />
          <Horns />
          <circle cx={150} cy={140} r={104} fill={body} />
          <g fill="none" stroke={C} strokeOpacity={0.18} strokeWidth={2.5}>
            <circle cx={150} cy={140} r={96} />
            <circle cx={150} cy={140} r={88} />
            <circle cx={150} cy={140} r={80} />
          </g>
          <path d="M196 58A94 94 0 0 1 238 110" stroke="#fff" strokeOpacity={0.4} strokeWidth={7} strokeLinecap="round" fill="none" />
          <Face cx={150} cy={138} out={out} eye={pupil(<path d="M-1 -36 27 -20 -1 -4Z" fill={C} />)} />
        </>
      )}
      {id === 'clock' && (
        <>
          <path d="M92 226l-20 24M208 226l20 24" stroke={N} strokeWidth={15} strokeLinecap="round" />
          <path d="M44 76A44 44 0 0 1 110 34ZM256 76A44 44 0 0 0 190 34Z" fill={Y} />
          <path d="M150 34V14M132 14h36" stroke={N} strokeWidth={12} strokeLinecap="round" />
          <circle cx={150} cy={140} r={106} fill={N} />
          <circle cx={150} cy={140} r={96} fill={body} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M150 50v11" stroke={C} strokeOpacity={0.75} strokeWidth={5} strokeLinecap="round" transform={`rotate(${i * 30} 150 140)`} />
          ))}
          <Face cx={150} cy={142} s={0.86} out={out} eye={pupil(<path d="M8 -38V-20L21 -12" stroke={C} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />)} />
        </>
      )}
      {id === 'pillow' && (
        <>
          <Horns y={14} />
          <path d="M34 62C76 78 224 78 268 58 290 54 296 76 284 92 272 130 272 176 288 214 292 234 274 244 256 238 200 226 100 226 46 240 26 244 12 230 18 212 32 174 32 126 18 90 12 70 20 58 34 62Z" fill={body} />
          <path d="M44 78C90 92 212 92 258 76M34 224C90 210 210 210 268 224" stroke={C} strokeOpacity={0.3} strokeWidth={3} strokeDasharray="9 8" fill="none" />
          <path d="M286 62h26l-24 26h26M316 26h18l-17 18h18" stroke={C} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Face cx={152} cy={148} s={0.92} out={out} eye={<>{pupil(<circle cx={8} cy={-20} r={11} fill={N} />)}<path d="M-56 -26C-50 -62 50 -62 56 -26Z" fill="#5b2ab0" /></>} />
        </>
      )}
      {id === 'pick' && (
        <>
          <path d="M258 236V120l54-14v108" stroke={N} strokeWidth={9} fill="none" />
          <ellipse cx={244} cy={236} rx={19} ry={13} fill={N} />
          <ellipse cx={298} cy={216} rx={19} ry={13} fill={N} />
          <path d="M282 134l22 26M304 134l-22 26" stroke={R} strokeWidth={7} strokeLinecap="round" />
          <Horns />
          <path d="M150 34C216 34 258 52 258 84 258 142 196 244 150 244S42 142 42 84C42 52 84 34 150 34Z" fill={body} />
          <path d="M150 46C210 46 246 62 246 86" stroke="#fff" strokeOpacity={0.4} strokeWidth={6} strokeLinecap="round" fill="none" />
          <Face cx={150} cy={122} s={0.88} out={out} eye={pupil(<path d="M1 -32V-8M15 -32V-8" stroke={C} strokeWidth={7} strokeLinecap="round" />)} />
        </>
      )}
    </svg>
  );
}

/** A vida dele: um pedaço por dia. */
export function LifeBar({ left, life, thin, label }: { left: number; life: number; thin?: boolean; label: string }) {
  return (
    <span role="img" aria-label={label} className="grid gap-1 rounded-lg bg-[#170a33] p-1" style={{ gridTemplateColumns: `repeat(${life}, minmax(0, 1fr))`, gap: life > 15 ? 2 : 4 }}>
      {Array.from({ length: life }, (_, i) => (
        <span key={i} className={thin ? 'h-2 rounded-[2px]' : 'h-5 rounded-[3px]'} style={{ background: i < left ? '#f4c81c' : '#4a3560' }} />
      ))}
    </span>
  );
}
