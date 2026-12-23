import { useSettings } from '@/app/SettingsProvider';
import { addDays, formatDateKey, startOfWeek, todayKey, type DateKey } from '@/domain/dates';
import { forWhite } from '@/features/today/routeLook';
import { Columns } from '@/ui/Columns';

/** Quantas vezes por semana, nas últimas oito. */
export function Weeks({ acts, color }: { acts: ReadonlyArray<{ date: DateKey; durationMin: number | null }>; color: string }) {
  const { t, settings } = useSettings();
  const first = startOfWeek(todayKey(), settings.weekStartsOn);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(first, (i - 7) * 7)).map((from, i) => {
    const list = acts.filter((a) => a.date >= from && a.date <= addDays(from, 6));
    return { from, now: i === 7, n: list.length, min: list.reduce((m, a) => m + (a.durationMin ?? 0), 0) };
  });
  if (!weeks.some((w) => w.n)) return null;
  const last = weeks.at(-1)!;
  const day = (d: DateKey) => formatDateKey(d, settings.locale, { day: 'numeric', month: 'numeric' });
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-fg">{t(last.n ? 'sports.weeks.title' : 'sports.weeks.none', { count: last.n })}</h2>
        <p className="text-muted">{last.min ? t('sports.weeks.lineMin', { min: last.min }) : t('sports.weeks.line')}</p>
      </div>
      <Columns color={forWhite(color)} className="h-32" items={weeks.map((w) => ({ key: w.from, value: w.n, now: w.now, label: w.now ? t('sports.weeks.now') : day(w.from), full: t('sports.weeks.of', { date: day(w.from) }) }))} />
    </section>
  );
}
