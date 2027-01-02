import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '@/data/db';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { updateTask } from '@/data/tasksRepo';
import { addDays, addMonths, capitalizeFirst, formatDateKey, monthGrid, startOfMonth, toDateKey, todayKey, type DateKey } from '@/domain/dates';
import { DUE_BUCKETS, dueBucket, PRIORITIES, isClosedKind, PRIORITY_RANK, type Task } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { cn } from '@/ui/cn';
import { usePointerDrag } from '@/ui/usePointerDrag';
import { PRIORITY_CLASS, TaskRow } from './TaskRow';
import { useStatusName, type TasksData } from './useTasksData';

interface ViewProps {
  tasks: Task[];
  data: TasksData;
  onOpen: (id: string) => void;
  onToggle: (t: Task) => void;
  onNew: (defaults: { dueDate?: DateKey; statusId?: string }) => void;
}

/* ---------- Lista simples ---------- */

export function ListView({ tasks, data, onOpen, onToggle, hideDay }: ViewProps & { hideDay?: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-line/50">
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskRow task={t} data={data} onOpen={onOpen} onToggle={onToggle} hideDay={hideDay} />
        </li>
      ))}
    </ul>
  );
}

/* ---------- Agrupamentos (prioridade, prazo, projeto, categoria) ---------- */

export interface Group {
  key: string;
  label: string;
  tone?: string;
  /** O nome do grupo já diz o dia: a linha não repete. */
  sameDay?: boolean;
  /** Um botão para o grupo inteiro. */
  action?: { label: string; run: () => void };
  tasks: Task[];
}

export function GroupedView({ groups, data, onOpen, onToggle }: { groups: Group[] } & Omit<ViewProps, 'tasks' | 'onNew'>) {
  const visible = groups.filter((g) => g.tasks.length > 0);
  return (
    <div className="duo flex flex-col gap-6">
      {visible.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h3 className={cn('mb-1 flex items-center gap-2 px-2 text-base font-bold', g.tone ?? 'text-fg')}>
            {g.label}
            <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[0.7rem] tabular text-muted">{g.tasks.length}</span>
            {g.action && (
              <button type="button" onClick={g.action.run} className="-my-2 ml-auto min-h-11 px-1 text-sm font-bold text-accent transition active:scale-95">
                {g.action.label}
              </button>
            )}
          </h3>
          <ListView hideDay={g.sameDay} tasks={g.tasks} data={data} onOpen={onOpen} onToggle={onToggle} onNew={() => {}} />
        </section>
      ))}
    </div>
  );
}

export function useGroups(tasks: Task[], data: TasksData) {
  const { t } = useSettings();
  const projects = useLiveQuery(() => getDb().projects.toArray(), []);
  const projectName = (id: string) => projects?.find((p) => p.id === id)?.name ?? t('tasks.noProject');
  const today = todayKey();
  return {
    priority: (): Group[] =>
      [...PRIORITIES]
        .sort((a, b) => PRIORITY_RANK[b] - PRIORITY_RANK[a])
        .map((p) => ({ key: p, label: t(`tasks.priority.${p}`), tone: PRIORITY_CLASS[p], tasks: tasks.filter((x) => x.priority === p) })),
    due: (): Group[] =>
      DUE_BUCKETS.map((b) => ({
        key: b,
        label: t(`tasks.due.${b}`),
        sameDay: b === 'today' || b === 'tomorrow',
        tone: b === 'overdue' ? 'text-danger' : b === 'today' ? 'text-accent' : undefined,
        tasks: tasks.filter((x) => dueBucket(x.dueDate, today) === b),
      })),
    /** Agora, hoje e depois: uma lista só, na ordem de fazer. */
    plain: (): Group[] => {
      const now = tasks.filter((x) => !!x.dueDate && x.dueDate <= today).sort((a, b) => Number(b.dueDate === today && !!b.dueTime) - Number(a.dueDate === today && !!a.dueTime) || PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || a.dueDate!.localeCompare(b.dueDate!));
      const later = tasks.filter((x) => !x.dueDate || x.dueDate > today).sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
      return [
        { key: 'now', label: t('tasks.plain.now'), tone: 'text-accent', tasks: now.slice(0, 1) },
        { key: 'today', label: t('tasks.plain.today'), tasks: now.slice(1) },
        { key: 'later', label: t('tasks.plain.later'), tasks: later },
      ];
    },
    project: (): Group[] => {
      const ids = [...new Set(tasks.map((x) => x.projectId))];
      return ids
        .sort((a, b) => (a === null ? 1 : b === null ? -1 : projectName(a).localeCompare(projectName(b))))
        .map((id) => ({ key: id ?? 'none', label: id ? projectName(id) : t('tasks.noProject'), tasks: tasks.filter((x) => x.projectId === id) }));
    },
    category: (): Group[] => {
      const cats = [...new Set(tasks.map((x) => x.category))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
      return cats.map((c) => ({ key: c || 'none', label: c || t('tasks.noCategory'), tasks: tasks.filter((x) => x.category === c) }));
    },
    data,
  };
}

/* ---------- Feitas ---------- */

/** O que já foi feito, por dia, do mais novo para o mais antigo. Uma linha cada; tocar no círculo reabre. */
export function DoneView({ tasks, onOpen, onToggle }: Pick<ViewProps, 'tasks' | 'onOpen' | 'onToggle'>) {
  const { t, settings } = useSettings();
  const [all, setAll] = useState(false);
  const today = todayKey();
  const sorted = [...tasks].sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  const days = new Map<string, Task[]>();
  for (const x of all ? sorted : sorted.slice(0, DONE_FIRST)) {
    const d = x.completedAt ? toDateKey(new Date(x.completedAt)) : '';
    days.set(d, [...(days.get(d) ?? []), x]);
  }
  const name = (d: string) => (!d ? t('tasks.setAside') : d === today ? t('tasks.due.today') : d === addDays(today, -1) ? t('dayTalk.yesterday') : formatDateKey(d, settings.locale, { weekday: 'long', day: 'numeric', month: 'short' }));
  return (
    <div className="flex flex-col gap-5">
      {[...days].map(([d, items]) => (
        <section key={d} aria-label={capitalizeFirst(name(d))}>
          <h3 className="px-2 text-base font-bold text-fg">{capitalizeFirst(name(d))}</h3>
          <ul>
            {items.map((x) => (
              <li key={x.id} className="flex items-center gap-1">
                <button type="button" onClick={() => onToggle(x)} aria-pressed={!!x.completedAt} aria-label={t('tasks.reopen', { title: x.title })} className="flex h-11 w-11 shrink-0 items-center justify-center">
                  <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', x.completedAt ? 'bg-success text-white' : 'bg-surface-3 text-muted')}>
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </button>
                <button type="button" onClick={() => onOpen(x.id)} className="min-h-11 min-w-0 flex-1 py-2 pr-2 text-left leading-snug text-muted">
                  {x.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!all && sorted.length > DONE_FIRST && (
        <Button className="w-full" onClick={() => setAll(true)}>
          {t('tasks.doneMore', { count: sorted.length - DONE_FIRST })}
        </Button>
      )}
    </div>
  );
}
const DONE_FIRST = 20;

/* ---------- Quadro (Kanban por status) ---------- */

export function BoardView({ tasks, data, onOpen, onToggle, onNew, showClosed }: ViewProps & { showClosed: boolean }) {
  const { t } = useSettings();
  const statusName = useStatusName();
  const columns = data.config.statuses.filter((s) => showClosed || (s.kind !== 'archived' && s.kind !== 'cancelled'));

  const move = (taskId: string, statusId: string) => {
    const task = data.byId.get(taskId);
    if (!task || task.statusId === statusId) return;
    if (data.config.statuses.find((s) => s.id === statusId)?.kind === 'done') onToggle(task);
    else void updateTask(taskId, { statusId });
  };
  const drag = usePointerDrag({ onDrop: move });
  // Um botão só: a próxima coluna. Para as outras, é arrastar ou abrir a tarefa.
  const after = (id: string) => {
    const i = columns.findIndex((c) => c.id === id);
    return isClosedKind(columns[i]!.kind) ? undefined : columns[i + 1];
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-subtle">{t('tasks.dragHintPointer')}</p>
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {columns.map((col) => {
          const items = tasks.filter((x) => x.statusId === col.id);
          return (
            <section
              key={col.id}
              aria-label={statusName(col)}
              {...drag.targetProps(col.id)}
              className={cn('flex w-[280px] shrink-0 snap-start flex-col rounded-2xl bg-surface-2/60 p-2 ring-1 transition', drag.overId === col.id ? 'ring-accent/60' : 'ring-line/60')}
            >
              <header className="flex items-center justify-between px-2 py-1.5">
                <h3 className="text-sm font-semibold text-fg">
                  {statusName(col)} <span className="ml-1 text-xs font-normal tabular text-subtle">{items.length}</span>
                </h3>
                <IconButton size="sm" label={`${t('tasks.newTask')}: ${statusName(col)}`} icon={<Plus className="h-4 w-4" />} onClick={() => onNew({ statusId: col.id })} />
              </header>
              <ul className="flex min-h-[3rem] flex-col gap-2">
                {items.map((task) => (
                  <li
                    key={task.id}
                    {...drag.itemProps(task.id)}
                    className={cn('rounded-xl bg-surface shadow-soft ring-1 ring-line/70', drag.draggingId === task.id && 'relative z-20 cursor-grabbing opacity-90 shadow-lift ring-accent/60')}
                  >
                    <TaskRow task={task} data={data} onOpen={onOpen} onToggle={onToggle} compact />
                    {after(col.id) && (
                      <button type="button" onClick={() => move(task.id, after(col.id)!.id)} className="flex min-h-11 w-full items-center gap-2 border-t border-line/50 px-3 text-left text-sm font-semibold text-accent">
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                        {statusName(after(col.id)!)}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Calendário (mês) ---------- */

export function CalendarView({ tasks, data, onOpen, onNew }: ViewProps) {
  const { t, settings } = useSettings();
  const today = todayKey();
  const [month, setMonth] = useState(startOfMonth(today));
  const days = monthGrid(month, settings.weekStartsOn);
  const byDay = new Map<string, Task[]>();
  for (const task of tasks) if (task.dueDate) byDay.set(task.dueDate, [...(byDay.get(task.dueDate) ?? []), task]);
  const weekdayLabels = days.slice(0, 7).map((d) => formatDateKey(d, settings.locale, { weekday: 'short' }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-lg font-semibold tracking-tight text-fg">{capitalizeFirst(formatDateKey(month, settings.locale, { month: 'long', year: 'numeric' }))}</h3>
        <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(today))}>
          {t('tasks.calendar.today')}
        </Button>
        <IconButton size="sm" label={t('tasks.calendar.prev')} icon={<ChevronLeft className="h-4 w-4" />} onClick={() => setMonth(addMonths(month, -1, 1))} />
        <IconButton size="sm" label={t('tasks.calendar.next')} icon={<ChevronRight className="h-4 w-4" />} onClick={() => setMonth(addMonths(month, 1, 1))} />
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[480px] grid-cols-7 overflow-hidden rounded-2xl ring-1 ring-line/70">
          {weekdayLabels.map((w, i) => (
            <div key={i} className="bg-surface-2 px-2 py-2 text-center text-[0.7rem] font-semibold uppercase tracking-wider text-subtle">
              {w}
            </div>
          ))}
          {days.map((d) => {
            const items = byDay.get(d) ?? [];
            const inMonth = d.slice(0, 7) === month.slice(0, 7);
            return (
              <div key={d} className={cn('group relative min-h-[6.5rem] border-t border-line/50 p-1.5 [&:not(:nth-child(7n+1))]:border-l', inMonth ? 'bg-surface' : 'bg-surface-2/40')}>
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium tabular',
                      d === today ? 'bg-brand text-white' : inMonth ? 'text-fg' : 'text-subtle',
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <button
                    type="button"
                    aria-label={t('tasks.calendar.addOn', { date: formatDateKey(d, settings.locale, { dateStyle: 'long' }) })}
                    onClick={() => onNew({ dueDate: d })}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-subtle opacity-0 transition hover:bg-surface-2 hover:text-fg focus:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <ul className="mt-1 flex flex-col gap-1">
                  {items.slice(0, 3).map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(task.id)}
                        className={cn(
                          'w-full truncate rounded-md px-1.5 py-0.5 text-left text-xs font-medium',
                          task.completedAt ? 'bg-surface-3 text-subtle line-through' : 'bg-accent/10 text-fg hover:bg-accent/20',
                        )}
                      >
                        {task.dueTime && <span className="mr-1 tabular text-muted">{task.dueTime}</span>}
                        {task.title}
                      </button>
                    </li>
                  ))}
                  {items.length > 3 && <li className="px-1.5 text-[0.7rem] text-muted">{t('tasks.calendar.more', { count: items.length - 3 })}</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
      <TasksWithoutDate tasks={tasks} data={data}>
        {(n) => n}
      </TasksWithoutDate>
    </div>
  );
}

function TasksWithoutDate({ tasks, children }: { tasks: Task[]; data: TasksData; children: (n: ReactNode) => ReactNode }) {
  const { t } = useSettings();
  const count = tasks.filter((x) => !x.dueDate).length;
  if (count === 0) return null;
  return <p className="text-xs text-subtle">{children(`${t('tasks.due.none')}: ${count}`)}</p>;
}
