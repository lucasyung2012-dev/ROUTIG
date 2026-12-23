import { useSettings } from '@/app/SettingsProvider';
import { cn } from './cn';

/** O dia começa às 6h, e a madrugada fica no fim, depois das 23h. */
const HOURS = Array.from({ length: 24 }, (_, i) => (i + 6) % 24);
const MINUTES = ['00', '15', '30', '45'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Horário em botões: a hora num toque, os minutos em outro. Tocar em "sem horário" tira. */
export function TimePick({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label: string }) {
  const { t } = useSettings();
  const [h, m] = value ? value.split(':') : [null, null];
  const chip = (on: boolean) => cn('flex h-11 min-w-0 items-center justify-center rounded-xl text-base font-bold tabular transition active:scale-90', on ? 'animate-pop bg-accent text-white' : 'bg-surface-2 text-fg');
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-sm font-semibold text-fg">
          {label}
          <span key={value} className={cn('ml-2 inline-block animate-pop tabular', value ? 'text-2xl font-bold' : 'text-base font-medium text-muted')}>{value ?? t('forms.noTime')}</span>
        </span>
        {value && (
          <button type="button" onClick={() => onChange(null)} className="h-11 rounded-xl bg-surface-2 px-4 text-sm font-semibold text-fg transition active:scale-95">
            {t('forms.dropTime')}
          </button>
        )}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {HOURS.map((x) => (
          <button key={x} type="button" aria-pressed={h === pad(x)} aria-label={t('forms.hour', { h: x })} onClick={() => onChange(`${pad(x)}:${m ?? '00'}`)} className={chip(h === pad(x))}>
            {x}h
          </button>
        ))}
      </div>
      {h !== null && (
        <div className="grid animate-fade-up grid-cols-4 gap-1.5">
          {[...new Set([...MINUTES, m!])].sort().map((x) => (
            <button key={x} type="button" aria-pressed={m === x} aria-label={`${h}:${x}`} onClick={() => onChange(`${h}:${x}`)} className={chip(m === x)}>
              :{x}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
