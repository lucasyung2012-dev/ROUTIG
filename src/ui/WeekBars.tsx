import { useSettings } from '@/app/SettingsProvider';
import { capitalizeFirst, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { cn } from './cn';

/** Os últimos 7 dias em barras, com o número em cima. O dia vazio vira só um traço. */
export function WeekBars({ days, color, label }: { days: ReadonlyArray<{ date: DateKey; n: number }>; color: string; label: string }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const top = Math.max(1, ...days.map((d) => d.n));
  return (
    <ul className="flex h-28 items-end gap-2" aria-label={label}>
      {days.map((d) => (
        <li key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${formatDateKey(d.date, settings.locale, { day: 'numeric', month: 'long' })}: ${d.n}`}>
          {d.n > 0 && <span className="text-sm font-bold tabular text-fg">{d.n}</span>}
          <span className={cn('w-full max-w-9 rounded-t', !d.n && 'bg-surface-3')} style={{ height: d.n ? `${Math.max(6, (d.n / top) * 62)}%` : 4, ...(d.n ? { backgroundColor: color } : {}) }} />
          <span className={cn('text-xs', d.date === today ? 'font-bold text-fg' : 'text-muted')}>{d.date === today ? t('bookPage.today') : capitalizeFirst(formatDateKey(d.date, settings.locale, { weekday: 'short' }).replace('.', ''))}</span>
        </li>
      ))}
    </ul>
  );
}
