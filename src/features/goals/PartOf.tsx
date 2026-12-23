import type { ReactNode } from 'react';
import { useSettings } from '@/app/SettingsProvider';
import type { Goal } from '@/domain/goals';
import { routeOf, shortName } from '@/domain/route';
import { lookFor, paint } from '@/features/today/routeLook';
import { cn } from '@/ui/cn';

/** Uma escolha com o desenho e a cor da coisa. */
export function LookPill({ on, onClick, role = 'radio', children }: { on: boolean; onClick: () => void; role?: 'radio' | 'checkbox'; children: ReactNode }) {
  return (
    <button type="button" role={role} aria-checked={on} onClick={onClick} className={cn('flex min-h-11 max-w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold ring-2 ring-inset transition active:scale-95', on ? 'bg-accent/15 text-fg ring-accent' : 'bg-surface text-fg ring-line')}>
      {children}
    </button>
  );
}
export function GoalMark({ goal }: { goal: Goal }) {
  const look = lookFor(goal.name, routeOf(goal).icon);
  const Icon = look.icon;
  return (
    <span style={paint(look)} className="-ml-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" aria-hidden>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/** "Faz parte de": o objetivo maior, ou nenhum. */
export function PartOf({ goals, value, onPick }: { goals: Goal[]; value: string | null; onPick: (id: string | null) => void }) {
  const { t } = useSettings();
  const up = goals.find((g) => g.id === value);
  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-sm font-medium text-fg">{t('goals.family.partOf')}</p>
      <div role="radiogroup" aria-label={t('goals.family.partOf')} className="flex flex-wrap gap-2">
        {goals.map((g) => (
          <LookPill key={g.id} on={g.id === value} onClick={() => onPick(g.id)}>
            <GoalMark goal={g} />
            <span className="min-w-0 truncate">{shortName(g.name)}</span>
          </LookPill>
        ))}
        <LookPill on={!up} onClick={() => onPick(null)}>
          {t('goals.family.alone')}
        </LookPill>
      </div>
      {up && <p className="text-sm text-muted">{t('goals.family.share', { name: shortName(up.name), count: routeOf(up).perWeek })}</p>}
    </div>
  );
}
