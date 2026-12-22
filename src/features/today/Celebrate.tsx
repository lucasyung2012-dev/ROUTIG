import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Flame, Moon } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { formatDateKey } from '@/domain/dates';
import type { Streak } from '@/domain/route';
import { reducedMotion } from '@/features/home/period';
import { cn } from '@/ui/cn';

const COLORS = ['#7B3FF6', '#EE4B7A', '#FFC24B', '#2DD4BF', '#438BEA', '#FFFFFF'];

/** Chuva de papel a partir do meio do elemento em que está. */
export function Confetti({ count = 26, reach = 150 }: { count?: number; reach?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const d = reach * (0.45 + Math.random() * 0.6);
        return { dx: `${Math.cos(angle) * d}px`, dy: `${Math.sin(angle) * d + 30}px`, rot: `${Math.random() * 720 - 360}deg`, color: COLORS[i % COLORS.length]!, w: 6 + (i % 3) * 2, delay: Math.random() * 90 };
      }),
    [count, reach],
  );
  if (reducedMotion()) return null;
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2 z-20" aria-hidden>
      {bits.map((b, i) => (
        <span key={i} className="absolute animate-confetti rounded-[2px]" style={{ width: b.w, height: b.w * 1.6, background: b.color, animationDelay: `${b.delay}ms`, '--dx': b.dx, '--dy': b.dy, '--rot': b.rot } as CSSProperties} />
      ))}
    </span>
  );
}

/** Os 7 dias da semana: feito, folga, hoje ou por vir. */
export function WeekDots({ streak, light = false }: { streak: Streak; light?: boolean }) {
  const { t, settings } = useSettings();
  return (
    <ul className="grid grid-cols-7 gap-1.5">
      {streak.week.map((d, i) => (
        <li key={d.date} className="flex flex-col items-center gap-1.5 text-xs font-medium" aria-label={`${formatDateKey(d.date, settings.locale, { weekday: 'long' })}: ${t(`today.streak.state.${d.state}`)}`}>
          <span aria-hidden className={light ? 'text-white/80' : 'text-muted'}>
            {formatDateKey(d.date, settings.locale, { weekday: 'narrow' })}
          </span>
          <span
            aria-hidden
            style={{ animationDelay: `${180 + i * 70}ms` }}
            className={cn(
              'flex h-9 w-9 animate-pop items-center justify-center rounded-full',
              d.state === 'done' ? 'bg-gradient-to-br from-[#FFB23E] to-[#EE4B7A] text-white' : d.state === 'rest' ? (light ? 'bg-white/25 text-white' : 'bg-accent/15 text-accent') : light ? 'bg-white/10 text-white/60' : 'bg-surface-2 text-subtle',
              d.state === 'today' && 'ring-2 ring-[#EE4B7A]',
            )}
          >
            {d.state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} /> : d.state === 'rest' ? <Moon className="h-4 w-4" /> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Primeira coisa feita no dia: a chama cresce e a semana acende. */
export function StreakCelebration({ streak, onClose }: { streak: Streak; onClose: () => void }) {
  const { t } = useSettings();
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    button.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, []);
  const title = t('today.celebrate.title', { count: streak.days });
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[65] flex animate-reveal flex-col items-center justify-center gap-7 overflow-hidden bg-[linear-gradient(170deg,#2A1A80,#7B3FF6_50%,#EE4B7A)] px-6 text-center text-white">
      <span aria-hidden className="absolute left-1/2 top-[38%] h-[140vmax] w-[140vmax] -translate-x-1/2 -translate-y-1/2">
        <span className="block h-full w-full animate-spinslow bg-[repeating-conic-gradient(rgb(255_255_255/0.07)_0_12deg,transparent_12deg_24deg)]" />
      </span>
      <div className="relative">
        <Confetti count={44} reach={260} />
        <span className="flex h-36 w-36 animate-pop items-center justify-center rounded-full bg-white/15">
          <Flame className="h-24 w-24 origin-bottom animate-flame fill-[#FFC24B] text-[#FF8A3D]" aria-hidden />
        </span>
      </div>
      <div className="relative">
        <p className="animate-pop text-4xl font-bold tracking-tight" style={{ animationDelay: '160ms' }}>
          {title}
        </p>
        <p className="mt-2 text-lg text-white/90">{t(`today.celebrate.b${(streak.days % 3) as 0 | 1 | 2}`)}</p>
      </div>
      <div className="relative w-full max-w-xs">
        <WeekDots streak={streak} light />
      </div>
      <button ref={button} type="button" onClick={onClose} className="relative h-14 w-full max-w-xs rounded-2xl bg-white text-lg font-bold text-[#5B2FD6] transition active:scale-95">
        {t('today.celebrate.go')}
      </button>
    </div>,
    document.body,
  );
}
