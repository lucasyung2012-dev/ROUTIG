import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Moon, SlidersHorizontal, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { CLOSE_HOURS, guessLeft, leftovers, loadClosePrefs, saveClosePrefs, settle, type ClosePrefs, type Leftover } from '@/data/closeDayRepo';
import { getDb } from '@/data/db';
import { loadRouteDay } from '@/data/routeRepo';
import { addDays, type DateKey } from '@/domain/dates';
import { isSleep } from '@/domain/night';
import { longTime, type Stop, type Streak } from '@/domain/route';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { FlameArt } from './FlameArt';
import { lookFor, paint } from './routeLook';

/** Fechar o dia: o que foi feito, e o que ficou já vai para amanhã. Só muda quem quiser. */
export function NightReview({ date, today, streak, titleOf, onClose, onReport, onSleep }: { date: DateKey; today: DateKey; streak: Streak; titleOf: (s: Stop) => string; onClose: () => void; onReport: () => void; onSleep: () => void }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const day = useLiveQuery(() => loadRouteDay(date, date, settings.weekStartsOn), [date, settings.weekStartsOn]);
  const prefs = useLiveQuery(loadClosePrefs, []);
  const own = useRef<HTMLElement>(null);
  const focus = useLiveQuery(async () => (await getDb().focusSessions.where('date').equals(date).filter((f) => !f.deletedAt).toArray()).reduce((n, f) => n + f.actualMin, 0), [date]);
  const [picks, setPicks] = useState<Record<string, Leftover | null>>({});
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const ready = !!day && !!prefs;
  useEffect(() => {
    if (!ready) return;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', key);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = was;
    };
  }, [ready]);
  if (!day || !prefs) return null;
  const target = addDays(date, 1);
  const word = target === today ? 'today' : 'tomorrow';
  // Depois da meia-noite, "ainda hoje" já é o outro dia.
  const rest = prefs.rest === 'stay' && word === 'today' ? 'next' : prefs.rest;
  const setPrefs = (p: Partial<ClosePrefs>) => {
    playSfx('tap');
    void saveClosePrefs({ ...prefs, ...p });
  };
  const did = day.stops.filter((s) => s.done && !isSleep(s.title));
  const left = leftovers(day.stops);
  const pickOf = (s: Stop) => (s.key in picks ? picks[s.key]! : guessLeft(s, rest));
  /** Ainda vai fazer alguma coisa: não é hora de dormir. */
  const staying = () => left.some((s) => pickOf(s) === 'stay');
  const open = left.filter((s) => s.source !== 'event');
  const asks = left.filter((s) => s.source === 'event');
  const habits = day.habits.length ? t('close.habits', { done: day.habits.filter((h) => h.done).length, total: day.habits.length }) : '';
  const facts = [habits, focus ? t('close.focus', { time: longTime(focus) }) : ''].filter(Boolean);

  const finish = async (sleep: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      for (const s of left) {
        const what = pickOf(s);
        if (what) await settle({ ...s, title: titleOf(s) }, what, date, target);
      }
      if (sleep) return onSleep();
      playSfx('done');
      if (left.length) toast.show(t('close.saved'), 'success');
      if (staying()) onClose();
      else onReport();
    } catch {
      toast.show(t('today.failed'), 'error');
      setBusy(false);
    }
  };

  const row = (s: Stop) => {
    const look = lookFor(s.title, s.icon);
    const Icon = look.icon;
    const on = pickOf(s);
    const event = s.source === 'event';
    const opts: Array<[Leftover, string]> = [
      ['next', t(`close.next.${word}`)],
      ['done', t(event ? 'close.went' : 'close.did')],
      ['drop', t(event ? 'close.missed' : 'close.drop')],
    ];
    if (event) opts.push(opts.shift()!);
    if (word === 'tomorrow') opts.splice(event ? 2 : 1, 0, ['stay', t(event ? 'close.stillGo' : 'close.stay')]);
    return (
      <li key={s.key} className="py-3">
        <div className="flex items-center gap-3">
          <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition', on === 'drop' && 'opacity-40')} style={paint(look)}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <p className={cn('min-w-0 flex-1 font-semibold leading-snug', on === 'drop' && 'line-through opacity-70')}>{titleOf(s)}</p>
        </div>
        <div role="group" aria-label={titleOf(s)} className={cn('mt-2 grid gap-1.5', opts.length > 3 ? 'grid-cols-4' : 'grid-cols-3')}>
          {opts.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={on === id}
              onClick={() => {
                playSfx('tap');
                setPicks((p) => ({ ...p, [s.key]: event && on === id ? null : id }));
              }}
              className={cn('min-h-12 rounded-xl px-1 text-sm font-semibold leading-tight transition active:scale-95', on === id ? 'bg-white text-[#2A1A5E]' : 'bg-white/10 text-white')}
            >
              {label}
            </button>
          ))}
        </div>
        {on === 'drop' && s.source === 'task' && <p className="mt-1.5 text-sm text-white/80">{t('close.dropTask')}</p>}
      </li>
    );
  };

  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('close.title')} className="fixed inset-0 z-[63] flex animate-reveal flex-col bg-[#1D1640] text-white outline-none">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-lg px-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-3xl font-bold tracking-tight">{t('close.title')}</h2>
            <button type="button" onClick={() => own.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })} aria-label={t('close.setup')} className="ml-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition active:scale-90">
              <SlidersHorizontal className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition active:scale-90">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>

          <section className="on-grid mt-5 animate-fade-up rounded-3xl bg-[#5A35C8] p-5" aria-label={t('close.done')}>
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl font-bold leading-tight tracking-tight">{did.length ? t('close.count', { count: did.length }) : t('close.none')}</p>
                <p>{facts.length ? facts.join(' · ') : did.length ? '' : t('close.noneSub')}</p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-2xl font-bold tabular">
                <FlameArt days={streak.days} awake={streak.todayCounts} className="h-14 w-12" />
                {streak.days}
              </span>
            </div>
            {did.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {did.map((s, i) => {
                  const look = lookFor(s.title, s.icon);
                  const Icon = look.icon;
                  return (
                    <li key={s.key} className="flex max-w-full animate-pop items-center gap-2 rounded-full bg-black/25 py-1 pl-1 pr-3.5" style={{ animationDelay: `${Math.min(i, 9) * 70}ms` }}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" style={paint(look)}>
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="truncate text-sm font-medium">{titleOf(s)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {asks.length > 0 && (
            <section className="mt-7" aria-labelledby="cl-asks">
              <h3 id="cl-asks" className="text-xl font-bold tracking-tight">{t('close.asks')}</h3>
              <ul className="divide-y divide-white/10">{asks.map(row)}</ul>
            </section>
          )}
          {open.length > 0 && (
            <section className="mt-7" aria-labelledby="cl-left">
              <h3 id="cl-left" className="text-xl font-bold tracking-tight">{t('close.left')}</h3>
              <p className="text-white/80">{rest === 'next' ? t('close.leftSub', { day: t(`close.${word}`) }) : t(rest === 'stay' ? 'close.leftStay' : 'close.leftAsk')}</p>
              <ul className="mt-1 divide-y divide-white/10">{open.map(row)}</ul>
            </section>
          )}
          {!left.length && did.length > 0 && <p className="mt-8 text-center text-lg font-semibold">{t('close.clean')}</p>}
          {day.stops.some((s) => !s.done && s.source === 'study') && <p className="mt-4 text-sm text-white/80">{t('close.study')}</p>}

          <section ref={own} aria-label={t('close.setup')} className="mt-10 rounded-3xl bg-white/5 p-4">
            <h3 className="text-xl font-bold tracking-tight">{t('close.setup')}</h3>
            <Pills label={t('close.restAsk')} value={prefs.rest} onPick={(rest) => setPrefs({ rest })} options={(['next', 'stay', 'ask'] as const).map((id) => [id, t(`close.rest.${id}`)])} />
            <Pills label={t('close.hourAsk')} value={prefs.hour} onPick={(hour) => setPrefs({ hour })} options={CLOSE_HOURS.map((h) => [h, h ? `${h}h` : t('close.never')])} />
          </section>
        </div>
      </div>
      <div className="shrink-0 border-t border-white/10 bg-[#1D1640]">
        <div className="mx-auto flex w-full max-w-lg flex-col px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {staying() ? (
            <button type="button" disabled={busy} onClick={() => void finish(false)} className="mb-1 flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#2A1A5E] transition active:scale-[0.98]">
              <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
              {t('close.keep')}
            </button>
          ) : (
            <>
          <button type="button" disabled={busy} onClick={() => void finish(true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-[#2A1A5E] transition active:scale-[0.98]">
            <Moon className="h-5 w-5 fill-current" aria-hidden />
            {t('close.sleep')}
          </button>
          <button type="button" disabled={busy} onClick={() => void finish(false)} className="min-h-12 font-semibold text-white/90 transition active:scale-95">
            {t('close.only')}
          </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Pills<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-3">
      <p className="mb-1.5 text-white/80">{label}</p>
      <div className={cn('grid gap-1.5', options.length > 3 ? 'grid-cols-5' : 'grid-cols-3')}>
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className={cn('min-h-12 rounded-xl px-1 text-sm font-semibold leading-tight transition active:scale-95', value === id ? 'bg-white text-[#2A1A5E]' : 'bg-white/10 text-white')}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
