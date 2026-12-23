import { Minus, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { IconButton } from './IconButton';

/** Número com menos e mais; também dá para digitar. */
export function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const { t } = useSettings();
  const to = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-fg">{label}</span>
      <span className="flex items-center gap-1">
        <IconButton label={t('today.goal.less', { name: label })} icon={<Minus className="h-4 w-4" />} disabled={value <= min} onClick={() => to(value - step)} />
        <input
          type="number"
          inputMode="numeric"
          aria-label={label}
          key={value}
          defaultValue={value}
          min={min}
          max={max}
          onBlur={(e) => {
            const v = Math.round(Number(e.target.value));
            if (e.target.value && Number.isFinite(v) && v !== value) to(v);
          }}
          className="h-11 w-14 animate-pop p-0 leading-[2.75rem] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none rounded-xl bg-transparent text-center text-lg font-bold tabular text-fg"
        />
        <IconButton label={t('today.goal.more', { name: label })} icon={<Plus className="h-4 w-4" />} disabled={value >= max} onClick={() => to(value + step)} />
      </span>
    </div>
  );
}
