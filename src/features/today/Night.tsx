import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sun } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { usualSleep } from '@/data/dayTalkRepo';
import { getDb } from '@/data/db';
import { saveJournalDay } from '@/data/journalRepo';
import type { DateKey } from '@/domain/dates';
import { clock, hoursText, sleepHours } from '@/domain/journal';
import { justWoke } from '@/domain/night';
import { playSfx } from '@/services/sfx';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/ui/toast';

const STARS = Array.from({ length: 26 }, (_, i) => [(i * 61 + 17) % 100, (i * i * 13 + i * 7 + 4) % 66, 2 + (i % 3)] as const);
const nowMin = () => new Date().getHours() * 60 + new Date().getMinutes();

/** O fim do dia: a hora ficou guardada, e dá para ver quanto vai dormir. */
export function GoodNight({ bed, tomorrow, onClose, onUndo }: { bed: number; tomorrow: string; onClose: () => void; onUndo: () => void }) {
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
        <button ref={button} type="button" onClick={onClose} className="h-14 rounded-2xl bg-white text-lg font-bold text-[#2A1A80] transition active:scale-95">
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

/** De manhã: um toque fecha a noite e o sono entra no caderno. */
export function GoodMorning({ today }: { today: DateKey }) {
  const { t } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const d = useLiveQuery(async () => (await getDb().journalDays.where('date').equals(today).filter((x) => !x.deletedAt).first()) ?? null, [today]);
  if (!d || !justWoke(d, nowMin())) return null;
  const wake = (then?: () => void) => {
    const now = nowMin();
    void saveJournalDay(today, { bed: d.bed, wake: now })
      .then(() => {
        playSfx('done');
        if (then) then();
        else toast.show(t('night.slept', { time: hoursText(sleepHours({ bed: d.bed, wake: now })!) }), 'success', { label: t('today.undo'), run: () => void saveJournalDay(today, { bed: d.bed, wake: null }) });
      })
      .catch(() => toast.show(t('today.failed'), 'error'));
  };
  return (
    <section className="mt-6 animate-fade-up rounded-3xl bg-[linear-gradient(130deg,#FFC24B,#F97B4F_65%,#EE4B7A)] p-4 text-[#2B0F00]">
      <div className="flex items-center gap-3">
        <Sun className="h-12 w-12 shrink-0" aria-hidden />
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold leading-tight">{t('night.morning')}</h2>
          <p className="text-sm font-semibold">{t('night.sleptAt', { bed: clock(d.bed!) })}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => wake()} className="h-12 rounded-2xl bg-white font-bold transition active:scale-95">
          {t('night.now')}
        </button>
        <button type="button" onClick={() => wake(() => navigate('/journal'))} className="h-12 rounded-2xl bg-white/40 font-bold transition active:scale-95">
          {t('night.before')}
        </button>
      </div>
    </section>
  );
}
