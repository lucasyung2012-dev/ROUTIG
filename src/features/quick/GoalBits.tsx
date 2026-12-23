import { Check, Repeat } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { routeOf } from '@/domain/route';
import type { Goal } from '@/domain/goals';
import type { Habit } from '@/domain/habits';
import type { QuickItem } from '@/domain/quickParse';
import { LookPill, PartOf } from '@/features/goals/PartOf';
import { Stepper } from '@/ui/Stepper';
import type { CardEdit } from './DayFacts';

export const goalDays = (i: QuickItem) => i.perWeek ?? (i.repeat.length || (i.chapters ? 5 : 3));

/** No cartão de um objetivo novo: o ritmo, de qual ele faz parte e que hábito ele marca. */
export function GoalBits({ item, parent, habits, auto, onEdit }: { item: QuickItem; parent: Goal | undefined; habits: Habit[]; auto: ReadonlySet<string>; onEdit: (e: CardEdit) => void }) {
  const { t } = useSettings();
  const max = parent && item.parentId ? Math.max(routeOf(parent).perWeek, goalDays(item)) : 7;
  const isOn = (h: Habit) => (auto.has(h.id) ? !item.noHabits?.includes(h.id) : !!item.habitIds?.includes(h.id));
  const flip = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list ?? []), id]);
  return (
    <div className="order-last flex w-full flex-col gap-4 pb-1 pr-2 pt-1">
      <div className="flex flex-col">
        <Stepper label={t('today.goal.perWeek')} value={goalDays(item)} min={1} max={max} onChange={(perWeek) => onEdit({ perWeek })} />
        <Stepper label={t('today.goal.minutes')} value={item.durationMin} min={5} max={180} step={5} onChange={(minutes) => onEdit({ minutes })} />
      </div>
      {parent && <PartOf goals={[parent]} value={item.parentId ?? null} onPick={(parentId) => onEdit({ parentId })} />}
      {habits.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-fg">{t('goals.family.habit')}</p>
          <div className="flex flex-wrap gap-2">
            {habits.map((h) => (
              <LookPill key={h.id} role="checkbox" on={isOn(h)} onClick={() => onEdit(auto.has(h.id) ? { noHabits: flip(item.noHabits, h.id) } : { habitIds: flip(item.habitIds, h.id) })}>
                <span className="-ml-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: h.color }} aria-hidden>
                  {isOn(h) ? <Check className="h-4 w-4" strokeWidth={3} /> : <Repeat className="h-4 w-4" />}
                </span>
                <span className="min-w-0 truncate">{h.name}</span>
              </LookPill>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
