import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '@/app/SettingsProvider';
import { usualSleep } from '@/data/dayTalkRepo';
import { clock, hoursText, sleepHours } from '@/domain/journal';

const STARS = Array.from({ length: 26 }, (_, i) => [(i * 61 + 17) % 100, (i * i * 13 + i * 7 + 4) % 38, 2 + (i % 3)] as const);

/** O fim do dia: a hora ficou guardada, e dá para ver quanto vai dormir. */
export function GoodNight({ bed, tomorrow, onClose, onReport, onWeek, onUndo }: { bed: number; tomorrow: string; onClose: () => void; onReport: () => void; /** Domingo: a semana também fechou. */ onWeek?: () => void; onUndo: () => void }) {
  const { t } = useSettings();
  const usual = useLiveQuery(usualSleep, []);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const wake = usual?.[1] ?? 7 * 60;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('night.title')} className="fixed inset-0 z-[64] flex animate-reveal flex-col items-center justify-center gap-8 overflow-hidden bg-[linear-gradient(180deg,#070A24,#1E1A5C_60%,#4A2C86)] px-6 text-center text-white">
      {STARS.map(([x, y, r]) => (
        <i key={`${x}.${y}`} aria-hidden className="absolute rounded-full bg-white opacity-70" style={{ left: `${x}%`, top: `${y}%`, width: r, height: r }} />
      ))}
      <svg viewBox="0 0 120 120" className="relative h-44 w-44 animate-pop" aria-hidden>
        <circle cx="60" cy="60" r="56" fill="#fff" opacity=".07" />
        <path d="M78 22a42 42 0 1 0 22 62A46 46 0 0 1 78 22z" fill="#FFE9A8" />
        <path d="M37 66q5 5 10 0M58 74q5 5 10 0" fill="none" stroke="#5A3A7A" strokeWidth="3" strokeLinecap="round" />
        <path d="M46 84q6 4 11 2" fill="none" stroke="#5A3A7A" strokeWidth="3" strokeLinecap="round" />
        <path d="M88 34h9l-9 11h9M102 18h7l-7 9h7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="relative">
        <h2 className="text-4xl font-bold tracking-tight">{t('night.title')}</h2>
        <p className="mx-auto mt-3 max-w-xs text-balance text-lg leading-snug text-white/90">{t('night.body', { bed: clock(bed), wake: clock(wake), time: hoursText(sleepHours({ bed, wake })!) })}</p>
        {tomorrow && <p className="mt-3 text-base text-white/80">{t('today.tomorrow', { title: tomorrow })}</p>}
      </div>
      <div className="relative flex w-full max-w-xs flex-col gap-2">
        <button ref={button} type="button" onClick={onReport} className="h-14 rounded-2xl bg-white text-lg font-bold text-[#2A1A80] transition active:scale-95">
          {t('weeklyReport.day.see')}
        </button>
        {onWeek && (
          <button type="button" onClick={onWeek} className="h-14 rounded-2xl bg-white text-lg font-bold text-[#2A1A80] transition active:scale-95">
            {t('weeklyReport.day.seeWeek')}
          </button>
        )}
        <button type="button" onClick={onClose} className="h-14 rounded-2xl bg-white/15 text-lg font-bold transition active:scale-95">
          {t('night.close')}
        </button>
        <button type="button" onClick={onUndo} className="h-12 rounded-2xl font-semibold text-white/90 transition active:scale-95">
          {t('night.undo')}
        </button>
      </div>
    </div>,
    document.body,
  );
}
