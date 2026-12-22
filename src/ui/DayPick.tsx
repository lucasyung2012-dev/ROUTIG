import { useSettings } from '@/app/SettingsProvider';
import { addDays, capitalizeFirst, formatDateKey, todayKey, type DateKey } from '@/domain/dates';
import { cn } from './cn';

/** Os próximos sete dias em quadradinhos: a data mais comum sai num toque. O campo de data fica para o resto. */
export function DayPick({ value, onChange, required }: { value: DateKey | null; onChange: (d: DateKey | null) => void; required?: boolean }) {
  const { t, settings } = useSettings();
  const today = todayKey();
  return (
    <div role="group" aria-label={t('forms.nextDays')} className="grid grid-cols-7 gap-1.5">
      {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d, i) => {
        const on = d === value;
        return (
          <button key={d} type="button" aria-pressed={on} aria-label={formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onChange(on && !required ? null : d)} className={cn('flex h-16 min-w-0 flex-col items-center justify-center rounded-2xl font-bold transition active:scale-90', on ? 'animate-pop bg-accent text-white' : 'bg-surface-2 text-fg')}>
            <span className={cn('text-[0.6875rem] font-semibold', on ? 'text-white' : 'text-muted')}>{i === 0 ? t('forms.today') : capitalizeFirst(formatDateKey(d, settings.locale, { weekday: 'short' }).replace('.', ''))}</span>
            <span className="text-lg tabular">{Number(d.slice(8))}</span>
          </button>
        );
      })}
    </div>
  );
}
