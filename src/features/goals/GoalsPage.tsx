import { useModuleAdd } from '@/features/now/moduleAdd';
import { useEffect, useState } from 'react';
import { PurgeButton } from '@/features/trash/PurgeButton';
import { RotateCcw, Target } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { restoreGoal } from '@/data/goalsRepo';
import { isOpenGoal } from '@/domain/goals';
import { OnToday, useTodayStops } from '@/features/now/OnToday';
import { Button } from '@/ui/Button';
import { PageHeader } from '@/ui/PageHeader';
import { Segmented } from '@/ui/Segmented';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { childrenOf, parentOf } from '@/domain/goalFamily';
import { GoalCard, countLogs, useGoalLogs } from './GoalPace';
import { GoalDialog } from './goalsUi';
import { useGoals } from './useGoals';
import { ProjectsHere } from '@/features/projects/ProjectsPage';

type Show = 'open' | 'closed' | 'all';
const SHOW_KEY = 'routig.goals.show';

/** Goals (Parte 15): objetivos pessoais e acadêmicos, com progresso só quando ele é real. */
export function GoalsPage() {
  const { t } = useSettings();
  const data = useGoals();
  const [show, setShow] = useState<Show>(() => {
    try {
      const v = localStorage.getItem(SHOW_KEY);
      return v === 'closed' || v === 'all' ? v : 'open';
    } catch {
      return 'open';
    }
  });
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(SHOW_KEY, show);
    } catch {
      /* preferência só desta sessão */
    }
  }, [show]);

  const logs = useGoalLogs() ?? [];
  const stops = useTodayStops();
  useModuleAdd(t('goals.new'), () => setCreating(true));
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  const list = data.goals.filter((g) => (show === 'all' || (show === 'open') === isOpenGoal(g)));
  // Objetivo e os de dentro dele andam juntos; os que estão na rota de hoje vêm antes.
  const families = list.filter((g) => !parentOf(g, list)).map((g) => [g, ...childrenOf(g.id, list)]);
  const onRoute = (f: typeof list) => f.some((g) => stops?.some((s) => (s.source === 'goal' && s.refId === g.id) || s.goal?.id === g.id));
  const groups = (['today', 'others'] as const).map((id) => ({ id, families: families.filter((f) => onRoute(f) === (id === 'today')) }));
  const openCount = data.goals.filter(isOpenGoal).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('modules.goals')}
        title={t('modules.goals')}
        description={t('moduleSummary.goals')}
        icon={<Target className="h-7 w-7" aria-hidden />}
      />

      {data.goals.length === 0 ? (
        <Surface tone="flat">
          <EmptyState
            icon={<Target className="h-6 w-6" />}
            title={t('goals.emptyTitle')}
            body={t('goals.empty')}
          />
        </Surface>
      ) : (
        <>
          <div className={cn('flex flex-wrap items-center gap-2', data.goals.length < 5 && show === 'open' && data.goals.every(isOpenGoal) && 'hidden')}>
            <Segmented<Show>
              label={t('goals.show')}
              value={show}
              onChange={setShow}
              options={[
                { value: 'open', label: t('goals.showOpen', { count: openCount }) },
                { value: 'closed', label: t('goals.showClosed') },
                { value: 'all', label: t('goals.showAll') },
              ]}
            />
          </div>

          {list.length === 0 ? (
            <Surface tone="flat">
              <EmptyState title={t('goals.noMatch')} />
            </Surface>
          ) : (
            groups.map(({ id, families }) => families.length > 0 && (
              <section key={id} className="flex flex-col gap-3">
                {groups.every((x) => x.families.length) && <h2 className="text-lg font-bold tracking-tight text-fg">{t(`onToday.goals.${id}`)}</h2>}
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {families.flat().map((g) => (
                    <li key={g.id} className="flex flex-col">
                      <GoalCard goal={g} logs={countLogs(g, data.goals, logs)} checkins={data.checkinsOf(g.id)} parent={parentOf(g, data.goals)} inside={childrenOf(g.id, data.goals).length} />
                      {stops && (g.status === 'active' || g.status === 'planned') && <OnToday tone="line" thing={{ goalId: g.id, title: g.name }} stops={stops} className="px-1" />}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}

      <ProjectsHere />

      {data.trash.length > 0 && (
        <Surface tone="flat" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-fg">{t('goals.trash')}</h2>
          {data.trash.map((g) => (
            <div key={g.id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-muted">{g.name}</span>
              <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => void restoreGoal(g.id)}>
                {t('academy.assessment.restore')}
              </Button>
              <PurgeButton table="goals" id={g.id} />
            </div>
          ))}
        </Surface>
      )}

      {creating && <GoalDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
