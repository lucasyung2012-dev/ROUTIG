import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Route } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { putToday, stopOf, type Thing } from '@/data/onTodayRepo';
import { loadRouteDay } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import type { Stop } from '@/domain/route';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';

/** As paradas de hoje, sempre em dia com a rota. */
export function useTodayStops(skip = false): Stop[] | undefined {
  const { settings } = useSettings();
  const today = todayKey();
  return useLiveQuery(async () => (skip ? [] : (await loadRouteDay(today, today, settings.weekStartsOn)).stops), [today, settings.weekStartsOn, skip]);
}

const TONES = {
  soft: 'h-12 rounded-xl bg-accent/10 px-5 font-semibold text-accent',
  /** Sobre um cartão colorido. */
  white: 'h-12 rounded-xl bg-black/25 px-5 font-bold text-white',
  /** Dentro de uma lista. */
  line: 'min-h-11 text-sm font-semibold text-accent',
};

/** "Pôr no Hoje". O que já está na rota diz a hora e leva para lá. */
export function OnToday({ thing, stops, tone = 'soft', className }: { thing: Thing; stops?: readonly Stop[]; tone?: keyof typeof TONES; className?: string }) {
  const { t } = useSettings();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const own = useTodayStops(!!stops);
  const list = stops ?? own;
  if (!list) return null;
  const stop = stopOf(thing, list);
  const look = cn('inline-flex w-fit max-w-full items-center gap-2 transition active:scale-95', TONES[tone], className);
  if (stop)
    return (
      <Link to="/" className={look}>
        {stop.done ? <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden /> : <Route className="h-5 w-5 shrink-0" aria-hidden />}
        {stop.done ? t('onToday.done') : stop.at !== null && stop.at >= 0 ? t('onToday.at', { time: fromMinutes(stop.at % 1440) }) : t('onToday.on')}
      </Link>
    );
  const go = async () => {
    setBusy(true);
    try {
      const undo = await putToday(thing);
      playSfx('added');
      toast.show(t('onToday.added', { title: thing.title }), 'success', { label: t('today.undo'), run: () => void undo().catch(() => toast.show(t('today.failed'), 'error')) });
    } catch {
      toast.show(t('today.failed'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" disabled={busy} onClick={() => void go()} aria-label={`${t('onToday.put')}: ${thing.title}`} className={look}>
      <Route className="h-5 w-5 shrink-0" aria-hidden />
      {t('onToday.put')}
    </button>
  );
}
