import { CalendarClock, ListTodo, Repeat, Target } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import type { QuickKind } from '@/domain/quickParse';
import { cn } from '@/ui/cn';

export const PICKS = [
  ['event', CalendarClock],
  ['task', ListTodo],
  ['habit', Repeat],
  ['goal', Target],
] as const;

/** "Acho que é uma tarefa. É isso?" Tocar em outro tipo troca na hora. */
export function KindPick({ title, value, onPick }: { title: string; value: QuickKind; onPick: (k: QuickKind) => void }) {
  const { t } = useSettings();
  return (
    <div className="w-full pr-2">
      <p className="mb-1.5 text-sm text-fg">{t(`quickAdd.ask.${value}`)}</p>
      <div role="radiogroup" aria-label={t('quickAdd.kindOf', { title })} className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-1.5">
        {PICKS.map(([k, Icon]) => {
          const on = k === value;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => !on && onPick(k)} className={cn('flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[0.6875rem] font-bold leading-tight transition active:scale-95', on ? 'bg-accent text-accent-fg' : 'bg-surface text-fg')}>
              <Icon className={cn('h-5 w-5', on && 'animate-pop')} aria-hidden />
              {t(`quickAdd.kinds.${k}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
