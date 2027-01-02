import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Pause, Play } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { formatClock, phaseElapsed, phaseRemaining } from '@/domain/focus';
import { fromMinutes } from '@/domain/events';
import type { Stop } from '@/domain/route';
import { useFocus, useFocusNow } from '@/features/focus/FocusProvider';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { isGuitar } from '@/domain/guitarPath';
import { TrainNow } from '@/features/music/Practice';
import { Confetti } from './Celebrate';
import { LengthPills } from './LengthPills';
import { canRide, rideStage, RideSlot } from '@/features/ride/Ride';

/**
 * O foco de uma parada: o sol nasce enquanto o tempo corre. Pausar escurece o céu e o sol para;
 * no fim, ele está inteiro no céu. O tempo é o mesmo do Focus (a sessão fica registrada lá).
 */
export function FocusJourney({ stop, p = 1, onFinish, onMinimize, onLeave, onLength }: { stop: Stop; /** Onde o ônibus está na estrada. */ p?: number; /** Mudou quanto dura: guarda também na parada. */ onLength: (minutes: number) => void; onFinish: (minutes: number) => void; onMinimize: () => void; onLeave: () => void }) {
  const { t } = useSettings();
  const focus = useFocus();
  const tick = useFocusNow();
  const main = useRef<HTMLButtonElement>(null);
  const minimize = useRef(onMinimize);
  minimize.current = onMinimize;
  useEffect(() => {
    main.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && minimize.current();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const ridden = canRide();
  // O salto das estrelas, e o ônibus parte sozinho.
  const [hello, setHello] = useState(true);
  useEffect(() => {
    rideStage()?.warp();
    const id = setTimeout(() => setHello(false), 2600);
    return () => clearTimeout(id);
  }, []);
  const timer = focus.timer;
  if (!timer) return null;
  const paused = timer.runningSince === null && !focus.ended;
  const now = paused ? Date.now() : tick;
  const total = (timer.plannedMin ?? stop.minutes) * 60_000;
  const left = focus.ended ? 0 : (phaseRemaining(timer, now) ?? 0);
  const ends = new Date(now + left);
  const done = Math.min(1, 1 - left / total);
  const elapsed = focus.ended ? total : phaseElapsed(timer, now);
  const label = focus.ended ? t('today.focus.ended') : paused ? t('today.focus.paused') : done > 0.8 ? t('today.focus.cheer') : t('today.focus.running');
  const planned = timer.plannedMin ?? stop.minutes;
  const length = (n: number) => {
    playSfx('tap');
    focus.resize(n);
    onLength(n);
  };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={stop.title} className="fixed inset-0 z-[60] animate-reveal overflow-hidden bg-[#0B1030] text-white">
      {ridden ? (
        <>
          <RideSlot view="window" driving={!paused && !focus.ended} p={p} className="absolute inset-0" />
          <div aria-hidden className={cn('absolute inset-0 bg-[linear-gradient(#120c26e0,#120c2600_34%,#120c2600_52%,#120c26e8_82%)] transition-colors duration-700', paused && 'bg-[#120c26]/55')} />
        </>
      ) : (
        <Sunrise done={done} paused={paused} />
      )}
      <div className="relative mx-auto flex h-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onMinimize} aria-label={t('today.focus.minimize')} title={t('today.focus.minimize')} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 transition active:scale-90">
          <ChevronDown className="h-6 w-6" aria-hidden />
        </button>
        <div className="mt-[4vh] text-center">
          {ridden && hello && (
            <p lang="en" aria-hidden className="absolute inset-x-0 top-[38%] animate-pop text-center text-[2rem] font-semibold leading-none text-[#ffd98a]" style={{ fontFamily: "'Pixelify Sans', monospace" }}>
              CHALLENGE ACCEPTED
            </p>
          )}
          <p className="text-xl font-semibold leading-tight">{stop.title}</p>
          <p role="timer" className="mt-2 text-7xl font-bold tabular tracking-tight">
            {formatClock(left)}
          </p>
          <p key={label} aria-live="polite" className="mt-1 animate-pop text-base text-white/85">
            {label}
            {!paused && !focus.ended && ` · ${t('acts.focusEnds', { time: fromMinutes(ends.getHours() * 60 + ends.getMinutes()) })}`}
          </p>
          {isGuitar(stop.title) && !focus.ended && planned >= 10 && <TrainNow minute={elapsed / 60_000} total={planned} />}
          {focus.ended && (
            <span className="relative mx-auto block w-0">
              <Confetti count={40} reach={220} />
            </span>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <LengthPills dark value={planned} onChange={length} />
          <button ref={main} type="button" onClick={() => onFinish(Math.round(elapsed / 60_000))} className={cn('flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#4A22C4] transition active:scale-95', focus.ended && 'animate-halo')}>
            <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
            {t('today.focus.finish')}
          </button>
          <div className="flex gap-3">
            {!focus.ended && (
              <button type="button" onClick={() => {
                  playSfx(paused ? 'start' : 'pause');
                  if (paused) focus.resume();
                  else focus.pause();
                }} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white/15 font-semibold transition active:scale-95">
                <span key={String(paused)} className="animate-pop" aria-hidden>
                  {paused ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
                </span>
                {t(paused ? 'today.focus.resume' : 'today.focus.pause')}
              </button>
            )}
            <button type="button" onClick={onLeave} className="h-12 flex-1 rounded-2xl bg-white/10 font-medium text-white/85 transition active:scale-95">
              {t('today.focus.leave')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** O desenho de quando o aparelho não tem 3D: o sol nasce enquanto o tempo corre. */
function Sunrise({ done, paused }: { done: number; paused: boolean }) {
  return (
    <>
      {/* Noite por trás; o amanhecer aparece aos poucos por cima. */}
      <div className="absolute inset-0 bg-[linear-gradient(#0B1030,#241B63_50%,#5A2FB8_80%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(#5340D6,#B24DE0_40%,#FF8A7A_68%,#FFD08A_90%)] transition-opacity duration-1000" style={{ opacity: paused ? done * 0.35 : done }} />
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} aria-hidden className="absolute h-1 w-1 animate-twinkle rounded-full bg-white" style={{ left: `${i % 2 ? (i * 53) % 20 : 80 + ((i * 53) % 18)}%`, top: `${4 + ((i * 29) % 44)}%`, animationDelay: `${i * 170}ms`, visibility: done > 0.7 ? 'hidden' : undefined }} />
      ))}
      <div aria-hidden className={cn('absolute left-1/2 h-56 w-56 -translate-x-1/2 transition-[bottom,filter] duration-1000 ease-linear', paused && 'brightness-50 saturate-50')} style={{ bottom: `calc(34% - 13rem + ${done * 15}rem)` }}>
        <span className={cn('absolute -inset-10 rounded-full bg-[#FFD98A]/25', !paused && 'animate-pulse')} />
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_40%_35%,#FFF0C4,#FFC766_60%,#FF9D5C)]" />
      </div>
      <svg viewBox="0 0 400 300" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[42%] w-full" aria-hidden>
        <path d="M0 60Q90 0 200 44T400 26V300H0z" fill="#3B2A8C" />
        <path d="M0 96Q120 50 230 88T400 74V300H0z" fill="#1C1650" />
      </svg>
    </>
  );
}
