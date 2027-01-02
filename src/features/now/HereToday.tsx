import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, LoaderCircle } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { comingHere, stopsHere, type TodayModule } from '@/data/onTodayRepo';
import { completeStop, loadRouteDay, uncheckStop } from '@/data/routeRepo';
import { addDays, formatDateKey, todayKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { readMark, type Stop } from '@/domain/route';
import { getDb } from '@/data/db';
import { heroGoal } from '@/features/library/current';
import { chapterName } from '@/features/library/units';
import { playSfx } from '@/services/sfx';
import { capitalizeFirst } from '@/features/dashboard/DashboardPage.tsx';
import { cn } from '@/ui/cn';
import { useToast } from '@/ui/toast';
import { once, useGoing } from '@/ui/inFlight';

const HERE: readonly string[] = ['music', 'sports', 'languages', 'library', 'academy', 'projects'] satisfies TodayModule[];
export const hasToday = (id: string): id is TodayModule => HERE.includes(id);

/** Todo módulo começa igual: o que é de hoje, depois o que vem, e só então o resto. */
export function HereToday({ id }: { id: TodayModule }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const d = useLiveQuery(async () => {
    const stops = await stopsHere(id, (await loadRouteDay(today, today, settings.weekStartsOn)).stops);
    // O livro da vez já está no cartão grande da Biblioteca.
    const hero = id === 'library' ? heroGoal(await getDb().goals.toArray()) : undefined;
    return hero ? stops.filter((s) => s.key !== `goal:${hero.id}`) : stops;
  }, [id, today, settings.weekStartsOn]);
  const going = useGoing();
  if (!d?.length) return null;
  const nameOf = (s: Stop) => {
    if (s.source === 'study') return t('onToday.study', { name: s.title });
    const m = !s.short && s.source === 'goal' ? readMark(s.from) : null;
    return m ? chapterName(t, s.title, Number(m.n), m.unit) : s.title;
  };
  const toggle = (s: Stop) => once(s.key, async () => {
    try {
      if (s.done) return await uncheckStop(s, today);
      const undo = await completeStop({ ...s, title: s.source === 'study' ? s.title : nameOf(s) }, today, s.minutes);
      playSfx('done');
      toast.show(t('now.saved', { title: nameOf(s) }), 'success', { label: t('today.undo'), run: () => void undo() });
    } catch {
      toast.show(t('today.failed'), 'error');
    }
  });
  return (
    <section className="mb-6">
      <h2 className="text-lg font-bold tracking-tight text-fg">{t('onToday.title')}</h2>
      <ul className="mt-1 flex flex-col divide-y divide-line/60">
        {d.map((s) => (
          <li key={s.key} className="flex min-h-14 items-center gap-3">
            <button type="button" aria-pressed={s.done} aria-label={t(s.done ? 'tasks.reopen' : 'tasks.markDone', { title: nameOf(s) })} onClick={() => void toggle(s)} className={cn('relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 transition before:absolute before:-inset-2.5 before:content-[""] active:scale-90', s.done ? 'bg-success text-white ring-success' : 'ring-line')}>
              {going.has(s.key) ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : s.done && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
            </button>
            <Link to="/" className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3">
              <span className={cn('min-w-0 font-semibold', s.done ? 'text-muted' : 'text-fg')}>{nameOf(s)}</span>
              {!s.done && s.at !== null && s.at >= 0 && <span className="shrink-0 tabular text-muted">{fromMinutes(s.at % 1440)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** O que já está marcado no módulo para os próximos dias. */
export function HereNext({ id }: { id: TodayModule }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const d = useLiveQuery(() => comingHere(id, today), [id, today]);
  if (!d?.length) return null;
  const day = (x: string) => (x === addDays(today, 1) ? t('onToday.tomorrow') : capitalizeFirst(formatDateKey(x, settings.locale, { weekday: 'long' })));
  return (
    <section className="mb-6">
      <h2 className="text-lg font-bold tracking-tight text-fg">{t('onToday.next')}</h2>
      <ul className="mt-1 flex flex-col divide-y divide-line/60">
        {d.map((x) => (
          <li key={x.key} className="flex min-h-12 items-center justify-between gap-3">
            <span className="min-w-0 font-medium text-fg">{x.title}</span>
            <span className="shrink-0 text-sm text-muted">{[day(x.date), x.time].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
