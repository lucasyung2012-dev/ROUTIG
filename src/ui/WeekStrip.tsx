import { Check } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addDays, todayKey, weekday, type DateKey } from '@/domain/dates';
import { cn } from './cn';

/** Os últimos 7 dias em bolinhas: cheias quando houve registro. Hoje tem um contorno. */
export function WeekStrip({ days, color, className }: { days: ReadonlySet<DateKey>; color: string; className?: string }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const list = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const letter = new Intl.DateTimeFormat(settings.locale, { weekday: 'narrow' });
  return (
    <div role="img" aria-label={t('weekStrip', { count: list.filter((d) => days.has(d)).length })} className={cn('flex justify-between gap-1', className)}>
      {list.map((d) => (
        <span key={d} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[0.6875rem] font-medium text-muted">
          {letter.format(new Date(2026, 0, 4 + weekday(d), 12))}
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-white', !days.has(d) && 'bg-surface-3', d === today && 'ring-2 ring-accent/60 ring-offset-2 ring-offset-surface')} style={days.has(d) ? { background: color } : undefined}>
            {days.has(d) && <Check className="h-4 w-4" strokeWidth={3} />}
          </span>
        </span>
      ))}
    </div>
  );
}
