import { Check } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { toggleStep } from '@/data/routineRepo';
import type { Stop } from '@/domain/route';
import { todayKey } from '@/domain/dates';
import { playSfx } from '@/services/sfx';
import { cn } from '@/ui/cn';

export const STEP_H = 44;

/** Os passos, para marcar ali mesmo. `onAll`: marcou o último. */
export function Steps({ of, items, onAll, className }: { of: Pick<Stop, 'source' | 'refId'>; items: NonNullable<Stop['inside']>; onAll?: () => void; className?: string }) {
  const { t } = useSettings();
  return (
    <ul aria-label={t('stop.inside')} className={className}>
      {items.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            aria-pressed={c.done}
            style={{ height: STEP_H }}
            onClick={() => {
              if (!c.done) playSfx('tap');
              void toggleStep(of, c.id, todayKey()).then((all) => all && !c.done && onAll?.());
            }}
            className="flex w-full items-center gap-2.5 text-left text-[0.9375rem] font-medium text-fg transition active:scale-[0.98]"
          >
            <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2', c.done ? 'animate-pop border-transparent bg-brand text-white' : 'border-muted')}>{c.done && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
            <span className={cn('min-w-0 truncate', c.done && 'text-muted line-through')}>{c.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
