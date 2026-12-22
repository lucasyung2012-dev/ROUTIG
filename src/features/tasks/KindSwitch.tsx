import { CalendarClock, Check, ListTodo, Target } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { cn } from '@/ui/cn';

const KINDS = [
  ['task', ListTodo],
  ['event', CalendarClock],
  ['goal', Target],
] as const;
export type StopKind = (typeof KINDS)[number][0];

/** O que é cada coisa, dito com um exemplo. Tocar em outra troca o tipo. */
export function KindSwitch({ value, onChange }: { value: StopKind; onChange: (k: StopKind) => void }) {
  const { t } = useSettings();
  return (
    <div role="radiogroup" aria-label={t('kind.title')} className="grid grid-cols-3 gap-2">
      {KINDS.map(([k, Icon]) => {
        const on = k === value;
        return (
          <button key={k} type="button" role="radio" aria-checked={on} onClick={() => !on && onChange(k)} className={cn('flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1.5 py-3 text-center ring-2 ring-inset transition active:scale-95', on ? 'bg-accent/10 ring-accent' : 'bg-surface-2 ring-transparent')}>
            {on ? <Check className="h-5 w-5 animate-pop text-accent" strokeWidth={3} aria-hidden /> : <Icon className="h-5 w-5 text-muted" aria-hidden />}
            <span className="max-w-full text-[0.8125rem] font-bold leading-tight text-fg">{t(`kind.${k}`)}</span>
            <span className="text-xs leading-tight text-muted">{t(`kind.${k}Hint`)}</span>
          </button>
        );
      })}
    </div>
  );
}
