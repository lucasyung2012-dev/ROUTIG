import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '@/app/SettingsProvider';
import { childrenOf } from '@/domain/goalFamily';
import { goalPace } from '@/domain/goalPace';
import { isOpenGoal, type Goal } from '@/domain/goals';
import { startOfWeek, todayKey } from '@/domain/dates';
import { routeOf, shortName, type RouteLog } from '@/domain/route';
import { lookFor, paint } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { GoalDialog } from './goalsUi';
import { PaceBar, usePaceText } from './GoalPace';
import type { GoalsData } from './useGoals';

/** Os objetivos menores deste: o que falta em cada um, e os que já foram conquistados. */
export function Inside({ goal, data, logs }: { goal: Goal; data: GoalsData; logs: readonly RouteLog[] }) {
  const { t, settings } = useSettings();
  const say = usePaceText();
  const [creating, setCreating] = useState(false);
  const kids = childrenOf(goal.id, data.goals).sort((a, b) => Number(!isOpenGoal(a)) - Number(!isOpenGoal(b)));
  const today = todayKey();
  const week = startOfWeek(today, settings.weekStartsOn);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold tracking-tight text-fg">{t('goals.family.inside')}</h2>
      {!kids.length && <p className="text-sm text-muted">{t('goals.family.insideHint')}</p>}
      {kids.length > 0 && (
        <ul className="flex flex-col gap-3">
          {kids.map((k) => {
            const look = lookFor(k.name, routeOf(k).icon);
            const own = logs.filter((l) => l.refId === k.id);
            const pace = goalPace(k, data.checkinsOf(k.id), own, today);
            const done = k.status === 'done';
            const days = new Set(own.filter((l) => l.date >= week).map((l) => l.date)).size;
            const Icon = done ? Check : look.icon;
            return (
              <li key={k.id}>
                <Link to={`/goals/${k.id}`} style={paint(look)} className={cn('on-grid flex flex-col gap-2 rounded-2xl p-3.5 text-white transition active:scale-[0.98]', !isOpenGoal(k) && 'opacity-80')}>
                  <span className="flex items-center gap-3">
                    <Icon className="h-7 w-7 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-bold leading-tight">{shortName(k.name)}</span>
                      <span className="text-sm">{done ? t('goals.family.won') : pace ? say(pace, null).left : t('goals.family.week', { done: days, total: routeOf(k).perWeek })}</span>
                    </span>
                    {pace && !done && <span className="text-xl font-bold tabular">{Math.round((pace.done / Math.max(1, pace.total)) * 100)}%</span>}
                  </span>
                  {pace && !done && <PaceBar pace={pace} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)} className="self-start">
        {t('goals.family.create')}
      </Button>
      {creating && <GoalDialog parentId={goal.id} onClose={() => setCreating(false)} />}
    </section>
  );
}
