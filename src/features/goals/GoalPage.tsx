import { OnToday } from '@/features/now/OnToday';
import { TabGrid } from '@/ui/TabGrid';
import { BackLink as BackTo } from '@/ui/BackLink';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, Check, Clapperboard, Link2, ListChecks, NotebookPen, Pause, PenLine, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { getDb } from '@/data/db';
import { addCheckin, addMilestone, goalHistory, GoalRuleError, linkGoal, refuseHabit, removeMilestone, restoreCheckin, restoreGoal, setGoalParent, setGoalStatus, softDeleteCheckin, softDeleteGoal, toggleMilestone, unlinkGoal } from '@/data/goalsRepo';
import { linkItem, unlinkItem } from '@/data/libraryRepo';
import { createNote, emptyNoteInput, linkNote, unlinkNote } from '@/data/notesRepo';
import { updateTask } from '@/data/tasksRepo';
import { formatDateKey, todayKey } from '@/domain/dates';
import { goalsOf } from '@/domain/habitLink';
import { goalPace } from '@/domain/goalPace';
import { wayOf } from '@/domain/goalWay';
import { GOAL_STATUSES, goalProgress, isGoalOverdue, isOpenGoal, looksReached, type Goal, type GoalRefType, type GoalStatus } from '@/domain/goals';
import { routeOf, shortName } from '@/domain/route';
import { childrenOf, parentOf } from '@/domain/goalFamily';
import { Inside } from './Inside';
import { plain } from '@/domain/routeIcons';
import { isClosedKind, statusKind } from '@/domain/tasks';
import { TaskRow } from '@/features/tasks/TaskRow';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { useTaskActions } from '@/features/tasks/useTaskActions';
import { useTasksData } from '@/features/tasks/useTasksData';
import { lookFor, paint } from '@/features/today/routeLook';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Input, Textarea } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { failKey } from '@/ui/failKey';
import { useToast } from '@/ui/toast';
import { unitWords } from '@/features/library/units';
import { cn } from '@/ui/cn';
import { useLock, wipe } from '@/ui/inFlight';
import { GoalDialog, GoalProgressView, StatusBadge } from './goalsUi';
import { StartFocus } from '@/features/focus/StartFocus';
import { GoalRhythm, PaceBar, countLogs, useGoalLogs, usePaceText, WeekDots } from './GoalPace';
import { GoalRouteCard } from './GoalRouteCard';
import { useGoals, type GoalsData } from './useGoals';

const PARTS = ['now', 'links', 'more'] as const;
type Part = (typeof PARTS)[number];

/** Progresso, etapas e como está indo; o que está ligado; e a rota com o que mudou. */
export function GoalPage() {
  const { id } = useParams();
  const { t } = useSettings();
  const data = useGoals();
  const logs = useGoalLogs() ?? [];
  const [part, setPart] = useState<Part>('now');
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  const goal = id ? data.byId.get(id) : undefined;
  if (!goal || goal.deletedAt)
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <Surface tone="flat">
          <EmptyState title={t('goals.notFound')} />
        </Surface>
      </div>
    );
  const stages = wayOf(goal) === 'end' || goal.milestones.length > 0;
  return (
    <div className="flex flex-col gap-5">
      <BackLink />
      <Hero goal={goal} data={data} />
      {/* No celular, três partes; no iPad, tudo à vista em duas colunas. */}
      <div className="lg:hidden">
        <TabGrid label={goal.name} tabs={PARTS} value={part} onChange={setPart} name={(x) => t(`goals.parts.${x}`)} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className={cn('flex-col gap-5 lg:flex', part === 'more' ? 'hidden' : 'flex')}>
          <div className={cn('flex-col gap-5 lg:flex', part === 'now' ? 'flex' : 'hidden')}>
            <GoalRhythm goal={goal} logs={countLogs(goal, data.goals, logs)} checkins={data.checkinsOf(goal.id)} />
            {!goal.parentId && (isOpenGoal(goal) || childrenOf(goal.id, data.goals).length > 0) && <Inside goal={goal} data={data} logs={logs} />}
            {stages && <Stages goal={goal} />}
            <HowItGoes goal={goal} data={data} />
          </div>
          <div className={cn('flex-col gap-5 lg:flex', part === 'links' ? 'flex' : 'hidden')}>
            <Linked goal={goal} data={data} />
          </div>
        </div>
        <div className={cn('flex-col gap-5 lg:flex', part === 'more' ? 'flex' : 'hidden')}>
          {goal.notes && (
            <Surface className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold text-fg">{t('goals.fields.notes')}</h2>
              <p className="whitespace-pre-wrap text-sm text-fg">{goal.notes}</p>
            </Surface>
          )}
          {isOpenGoal(goal) && <GoalRouteCard goal={goal} />}
          <History goal={goal} />
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  const { t } = useSettings();
  return (
    <BackTo to="/goals">{t('goals.back')}</BackTo>
  );
}

function Hero({ goal, data }: { goal: Goal; data: GoalsData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const logs = countLogs(goal, data.goals, useGoalLogs() ?? []);
  const up = parentOf(goal, data.goals);
  const r = routeOf(goal);
  const look = lookFor(goal.name, r.icon);
  const Icon = look.icon;
  const overdue = isGoalOverdue(goal, todayKey());
  const open = isOpenGoal(goal);
  const checkins = data.checkinsOf(goal.id);
  const reached = open && looksReached(goalProgress(goal, checkins));
  const pace = goalPace(goal, checkins, logs, todayKey());
  const say = usePaceText();
  const [sure, setSure] = useState(false);
  const status = (s: GoalStatus) => void setGoalStatus(goal.id, s).then(() => (s === 'done' ? (toast.show(t('goals.pace.finished'), 'success', { label: t('today.undo'), run: () => void setGoalStatus(goal.id, goal.status).then(() => navigate(`/goals/${goal.id}`)) }), navigate(`/film/goal/${goal.id}`)) : toast.show(t(s === 'paused' ? 'goals.pace.paused' : 'goals.pace.back'))));
  const trash = async () => {
    await softDeleteGoal(goal.id);
    toast.show(t('goals.moved'), 'success', { label: t('notes.undo'), run: () => void restoreGoal(goal.id) });
    navigate('/goals');
  };
  return (
    <section className="flex flex-col gap-4">
      <div style={paint(look)} className="on-grid flex flex-col gap-5 rounded-3xl p-5 text-white sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <Icon className="mb-3 h-11 w-11" aria-hidden />
            <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight">{goal.name}</h1>
            {up && (
              <Link to={`/goals/${up.id}`} className="-mb-1 flex min-h-11 w-fit items-center gap-1 font-semibold underline decoration-white/50 underline-offset-4">
                {t('goals.family.of', { name: shortName(up.name) })}
              </Link>
            )}
            {goal.deadline && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 font-medium">
                <CalendarClock className="h-4 w-4" aria-hidden />
                {overdue ? t('goals.overdue', { date: formatDateKey(goal.deadline, settings.locale) }) : t('goals.until', { date: formatDateKey(goal.deadline, settings.locale, { day: 'numeric', month: 'long' }) })}
              </p>
            )}
          </div>
          <span className="-mr-2 -mt-2 flex shrink-0">
            <IconButton label={t('goals.edit')} icon={<PenLine className="h-5 w-5" />} onClick={() => setEditing(true)} className="!text-white hover:!bg-black/20" />
            <IconButton label={t('goals.moveToTrash')} icon={<Trash2 className="h-5 w-5" />} onClick={() => void trash()} className="!text-white hover:!bg-black/20" />
          </span>
        </div>
        {pace ? (
          <div className="flex flex-col gap-2">
            {r.books.length > 1 ? (
              r.books.map((b, n) => (
                <div key={n} className="flex flex-col gap-1.5">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-semibold">{b.title}</span>
                    <span className="shrink-0 text-sm">{t('goals.chapters', { ...unitWords(t, b.unit), read: b.read, total: b.chapters })}</span>
                  </p>
                  <PaceBar pace={{ ...pace, done: b.read, total: b.chapters }} />
                </div>
              ))
            ) : (
              <>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{pace.unit === 'chapters' ? t('goals.chapters', { ...unitWords(t, routeOf(goal).books[0]?.unit), read: pace.done, total: pace.total }) : say(pace, goal.deadline).left}</span>
                  <span className="text-4xl font-bold leading-none tabular">{Math.round((pace.done / Math.max(1, pace.total)) * 100)}%</span>
                </p>
                <PaceBar pace={pace} />
              </>
            )}
          </div>
        ) : (
          <WeekDots days={new Set(logs.map((l) => l.date))} target={r.perWeek} />
        )}
      </div>
      <div className="flex flex-col gap-4">
        {(!open || goal.status === 'paused') && (
          <span className="self-start">
            <StatusBadge status={goal.status} />
          </span>
        )}
        {goal.description && <p className="whitespace-pre-wrap text-fg">{goal.description}</p>}
        {!pace && goal.type !== 'qualitative' && <GoalProgressView goal={goal} checkins={checkins} />}
        {reached && <p className="font-medium text-fg">{t('goals.reachedHint')}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {open ? (
            <>
              <StartFocus refTo={{ type: 'goal', id: goal.id }} icon={r.icon} minutes={r.minutes} />
              {(goal.status === 'active' || goal.status === 'planned') && <OnToday thing={{ goalId: goal.id, title: goal.name }} />}
              <Button variant={reached ? 'primary' : 'secondary'} icon={<Check className="h-4 w-4" />} onClick={() => (pace && pace.left > 0 && !sure ? setSure(true) : status('done'))}>
                {sure && pace && pace.left > 0 ? t('goals.pace.sure', { left: say(pace, null).left }) : t('goals.finish')}
              </Button>
              <Button variant="secondary" icon={goal.status === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />} onClick={() => status(goal.status === 'paused' ? 'active' : 'paused')}>
                {t(goal.status === 'paused' ? 'goals.resume' : 'goals.pause')}
              </Button>
            </>
          ) : (
            <>
              {goal.status === 'done' && (
                <Button variant="primary" icon={<Clapperboard className="h-4 w-4" />} onClick={() => navigate(`/film/goal/${goal.id}`)}>
                  {t('film.watch')}
                </Button>
              )}
              <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => status('active')}>
                {t('goals.reopen')}
              </Button>
            </>
          )}
        </div>
      </div>
      {editing && <GoalDialog goal={goal} onClose={() => setEditing(false)} />}
    </section>
  );
}

/* ---------- Etapas ---------- */

function Stages({ goal }: { goal: Goal }) {
  const { t, settings } = useSettings();
  const [title, setTitle] = useState('');
  const [, lock] = useLock();
  const add = lock(async () => {
    await addMilestone(goal.id, title, null);
    wipe(setTitle, title);
  });
  const next = goal.milestones.find((m) => !m.done);
  return (
    <Surface className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-fg">{t('goals.fields.stages')}</h2>
      <ul className="flex flex-col gap-1">
        {goal.milestones.map((m) => (
          <li key={m.id} className={cn('flex items-center gap-3 rounded-2xl pl-2', m === next && 'bg-accent/10')}>
            <button type="button" role="checkbox" aria-checked={m.done} aria-label={m.title} onClick={() => void toggleMilestone(goal.id, m.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left">
              <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 ring-inset transition', m.done ? 'bg-accent text-white ring-transparent' : 'ring-line')}>{m.done && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
              <span className={cn('min-w-0 flex-1', m.done ? 'text-muted line-through' : 'text-fg', m === next && 'font-semibold')}>{m.title}</span>
              {m.date && <span className="text-xs text-muted">{formatDateKey(m.date, settings.locale)}</span>}
            </button>
            <IconButton label={t('goals.removeStage', { name: m.title })} icon={<X className="h-4 w-4" />} onClick={() => void removeMilestone(goal.id, m.id)} />
          </li>
        ))}
      </ul>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) void add();
        }}
      >
        <Input aria-label={t('goals.newStage')} value={title} maxLength={200} placeholder={t('goals.milestonePlaceholder')} onChange={(e) => setTitle(e.target.value)} />
        <IconButton type="submit" label={t('goals.addMilestone')} icon={<Plus className="h-5 w-5" />} disabled={!title.trim()} />
      </form>
    </Surface>
  );
}

/* ---------- Como está indo ---------- */

function HowItGoes({ goal, data }: { goal: Goal; data: GoalsData }) {
  const { t, settings } = useSettings();
  const [busy, lock] = useLock();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [value, setValue] = useState('');
  const [indId, setIndId] = useState(goal.indicators[0]?.id ?? null);
  const [level, setLevel] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const checkins = data.checkinsOf(goal.id);
  const measured = goal.type === 'measurable' && goal.indicators.length > 0;
  const ind = goal.indicators.find((i) => i.id === indId) ?? goal.indicators[0];
  const save = lock(async () => {
    try {
      const v = measured && value.trim() ? Number(value) : null;
      await addCheckin(goal.id, { date: todayKey(), indicatorId: v === null ? null : (ind?.id ?? null), value: v, level, note });
      wipe(setNote, note);
      wipe(setValue, value);
      wipe(setLevel, level, null);
      toast.show(t('goals.checkinSaved'));
    } catch (e) {
      toast.show(e instanceof GoalRuleError && e.code === 'future' ? t('goals.errors.future') : t('goals.errors.checkin'), 'error');
    }
  });
  return (
    <Surface className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-fg">{t('goals.checkinTitle')}</h2>
      {measured && goal.indicators.length > 1 && (
        <Chips>
          {goal.indicators.map((i) => (
            <Chip key={i.id} on={i.id === ind?.id} onClick={() => setIndId(i.id)}>
              {i.name}
            </Chip>
          ))}
        </Chips>
      )}
      {measured && <Input type="number" inputMode="decimal" step="any" aria-label={t('goals.nowAt')} placeholder={ind?.unit ? t('goals.nowAtUnit', { unit: ind.unit }) : t('goals.nowAt')} value={value} onChange={(e) => setValue(e.target.value)} />}
      {goal.type === 'skill' && (
        <Chips label={t('goals.fields.level')}>
          {Array.from({ length: goal.levelMax }, (_, i) => i + 1).map((n) => (
            <Chip key={n} on={level === n} onClick={() => setLevel(level === n ? null : n)}>
              {n}
            </Chip>
          ))}
        </Chips>
      )}
      <Textarea rows={2} maxLength={4000} aria-label={t('goals.checkinTitle')} placeholder={t('goals.reflectionPlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
      {(note.trim() || value.trim() || level !== null) && (
        <Button loading={busy} variant="primary" onClick={() => void save()} className="self-start">
          {t('common.save')}
        </Button>
      )}
      {checkins.length > 0 && (
        <ul className="flex flex-col divide-y divide-line/60">
          {(all ? checkins : checkins.slice(0, 5)).map((c) => (
            <li key={c.id} className="flex items-start gap-3 py-2">
              <div className="min-w-0 flex-1">
                <span className="block text-xs text-muted">{formatDateKey(c.date, settings.locale, { day: 'numeric', month: 'short' })}</span>
                {c.value !== null && (
                  <span className="block font-semibold text-fg">
                    {goal.indicators.length > 1 && `${goal.indicators.find((i) => i.id === c.indicatorId)?.name ?? t('goals.indicatorRemoved')}: `}
                    {c.value.toLocaleString(settings.locale, { maximumFractionDigits: 2 })} {goal.indicators.find((i) => i.id === c.indicatorId)?.unit}
                  </span>
                )}
                {c.level !== null && <span className="block font-semibold text-fg">{t('goals.progress.level', { current: c.level, max: goal.levelMax })}</span>}
                {c.note && <p className="whitespace-pre-wrap text-fg">{c.note}</p>}
              </div>
              <IconButton label={t('goals.removeCheckin')} icon={<X className="h-4 w-4" />} onClick={() => void softDeleteCheckin(c.id).then(() => toast.show(t('goals.checkinRemoved'), 'success', { label: t('notes.undo'), run: () => void restoreCheckin(c.id) }))} />
            </li>
          ))}
        </ul>
      )}
      {!all && checkins.length > 5 && (
        <Button variant="ghost" onClick={() => setAll(true)} className="self-start">
          {t('goals.showAllCheckins', { count: checkins.length })}
        </Button>
      )}
    </Surface>
  );
}

const Chips = ({ children, label }: { children: ReactNode; label?: string }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {children}
  </div>
);
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn('min-h-11 min-w-11 rounded-full px-4 font-medium ring-1 ring-inset transition active:scale-95', on ? 'bg-accent text-white ring-transparent' : 'bg-surface-2 text-fg ring-line')}>
    {children}
  </button>
);

/* ---------- Ligado a ---------- */

type LinkKind = GoalRefType | 'goal' | 'task' | 'library' | 'note';
interface LinkRow {
  kind: LinkKind;
  id: string;
  name: string;
  color?: string;
  to?: string;
  linked: boolean;
  /** Ligado pelo nome: o app faz sozinho. */
  auto?: boolean;
}

/** Tudo o que pode ser ligado, de todos os módulos, com o que já está. */
function useLinkRows(goal: Goal, data: GoalsData): LinkRow[] | undefined {
  const { t } = useSettings();
  return useLiveQuery(async () => {
    const db = getDb();
    const live = <T extends { deletedAt?: string | null }>(x: T) => !x.deletedAt;
    const [projects, habits, languages, subjects, instruments, sports, tasks, items, notes] = await Promise.all([db.projects.filter(live).toArray(), db.habits.filter(live).toArray(), db.languages.filter(live).toArray(), db.subjects.filter(live).toArray(), db.instruments.filter(live).toArray(), db.sports.filter(live).toArray(), db.tasks.filter(live).toArray(), db.libraryItems.filter(live).toArray(), db.notes.filter(live).toArray()]);
    const ref = (kind: GoalRefType, path: string, list: Array<{ id: string; name: string; color?: string }>) => list.map((x): LinkRow => ({ kind, id: x.id, name: x.name, color: x.color, to: path + x.id, linked: goal.refs.some((r) => r.type === kind && r.id === x.id) }));
    return [
      ...ref('habit', '/habits/', habits).map((h) => (h.linked ? h : { ...h, auto: goalsOf(h, data.goals).some((g) => g.id === goal.id) })),
      ...items.map((i): LinkRow => ({ kind: 'library', id: i.id, name: i.title, to: `/library/${i.id}`, linked: i.refs.some((r) => r.type === 'goal' && r.id === goal.id) })),
      ...notes.map((n): LinkRow => ({ kind: 'note', id: n.id, name: n.title || t('notes.untitled'), to: `/notes/${n.id}`, linked: n.links.some((l) => l.type === 'goal' && l.id === goal.id) })),
      ...(goal.parentId ? [] : data.goals.filter((g) => isOpenGoal(g) && g.id !== goal.id && !g.parentId && !childrenOf(g.id, data.goals).length).map((g): LinkRow => ({ kind: 'goal', id: g.id, name: g.name, linked: false }))),
      ...ref('project', '/projects/', projects),
      ...ref('subject', '/academy/subjects/', subjects),
      ...ref('language', '/languages/', languages),
      ...ref('instrument', '/music/', instruments),
      ...ref('sport', '/sports/', sports),
      ...tasks.filter((x) => !x.goalId).map((x): LinkRow => ({ kind: 'task', id: x.id, name: x.title, linked: false })),
    ];
  }, [goal.id, goal.rev, data.goals]);
}

function Linked({ goal, data }: { goal: Goal; data: GoalsData }) {
  const { t } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const tasks = useTasksData();
  const editor = useTaskEditor();
  const actions = useTaskActions(tasks);
  const [picking, setPicking] = useState(false);
  const rows = useLinkRows(goal, data);
  const mine = tasks.active.filter((x) => x.goalId === goal.id);
  const closed = (id: string) => isClosedKind(statusKind(tasks.config, id));
  const linked = (rows ?? []).filter((r) => r.linked || r.auto);
  const unlink = (r: LinkRow) => (r.kind === 'library' ? unlinkItem(r.id, { type: 'goal', id: goal.id }) : r.kind === 'note' ? unlinkNote(r.id, { type: 'goal', id: goal.id }) : r.auto ? refuseHabit(goal.id, r.id) : unlinkGoal(goal.id, { type: r.kind, id: r.id }));
  const newNote = () =>
    createNote(emptyNoteInput({ title: goal.name, links: [{ type: 'goal', id: goal.id }] })).then(
      (n) => navigate(`/notes/${n.id}`),
      (e: unknown) => toast.show(t(failKey(e)), 'error'),
    );
  return (
    <Surface className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-fg">{t('goals.linkedTo')}</h2>
      {rows && !linked.length && !mine.length && <p className="text-sm text-muted">{t('goals.linkedHint')}</p>}
      {linked.length > 0 && (
        <ul className="flex flex-col">
          {linked.map((r) => (
            <li key={r.kind + r.id} className="flex min-h-12 items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full bg-accent" style={r.color ? { background: r.color } : undefined} aria-hidden />
              <Link to={r.to ?? '/goals'} className="min-w-0 flex-1 truncate font-medium text-fg">
                {r.name}
              </Link>
              <span className="text-sm text-muted">{r.auto ? t('goals.auto') : t(`goals.refTypes.${r.kind}`)}</span>
              <IconButton label={t('goals.unlinkOne', { name: r.name })} icon={<X className="h-4 w-4" />} onClick={() => void unlink(r)} />
            </li>
          ))}
        </ul>
      )}
      {mine.length > 0 && (
        <ul className="flex flex-col gap-1">
          {[...mine.filter((x) => !closed(x.statusId)), ...mine.filter((x) => closed(x.statusId))].map((task) => (
            <li key={task.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <TaskRow task={task} data={tasks} onOpen={editor.openTask} onToggle={actions.toggle} />
              </div>
              <IconButton label={t('goals.unlinkOne', { name: task.title })} icon={<X className="h-4 w-4" />} onClick={() => void updateTask(task.id, { goalId: null })} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={<Link2 className="h-4 w-4" />} onClick={() => setPicking(true)}>
          {t('goals.linkButton')}
        </Button>
        <Button variant="secondary" icon={<ListChecks className="h-4 w-4" />} onClick={() => editor.newTask({ goalId: goal.id })}>
          {t('goals.addTask')}
        </Button>
        <Button variant="secondary" icon={<NotebookPen className="h-4 w-4" />} onClick={() => void newNote()}>
          {t('goals.addNote')}
        </Button>
      </div>
      {picking && <LinkPicker goal={goal} rows={(rows ?? []).filter((r) => !r.linked && !r.auto)} onClose={() => setPicking(false)} />}
      {actions.dialogs}
    </Surface>
  );
}

function LinkPicker({ goal, rows, onClose }: { goal: Goal; rows: LinkRow[]; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const [q, setQ] = useState('');
  const found = useMemo(() => rows.filter((r) => plain(r.name).includes(plain(q.trim()))).slice(0, 60), [rows, q]);
  const link = async (r: LinkRow) => {
    const ref = { type: 'goal', id: goal.id } as const;
    await (r.kind === 'library' ? linkItem(r.id, ref) : r.kind === 'note' ? linkNote(r.id, ref) : r.kind === 'task' ? updateTask(r.id, { goalId: goal.id }) : r.kind === 'goal' ? setGoalParent(r.id, goal.id) : linkGoal(goal.id, { type: r.kind, id: r.id }));
    toast.show(t('goals.linked'));
    onClose();
  };
  return (
    <Dialog open module="goals" onClose={onClose} closeLabel={t('common.close')} title={t('goals.linkTitle')}>
      <div className="flex flex-col gap-3">
        <Input type="search" aria-label={t('goals.linkSearch')} placeholder={t('goals.linkSearch')} value={q} onChange={(e) => setQ(e.target.value)} />
        {found.length === 0 ? (
          <p className="text-sm text-muted">{t('goals.linkNone')}</p>
        ) : (
          <ul className="flex flex-col">
            {found.map((r) => (
              <li key={r.kind + r.id}>
                <button type="button" onClick={() => void link(r)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left transition active:bg-surface-2">
                  <span className="h-3 w-3 shrink-0 rounded-full bg-accent" style={r.color ? { background: r.color } : undefined} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-fg">{r.name}</span>
                  <span className="text-sm text-muted">{t(`goals.refTypes.${r.kind}`)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

/* ---------- O que mudou ---------- */

function History({ goal }: { goal: Goal }) {
  const { t, settings } = useSettings();
  const changes = useLiveQuery(() => goalHistory(goal.id), [goal.id, goal.rev]) ?? [];
  const text = (note: string | undefined, action: string): string => {
    if (action === 'create') return t('goals.history.created');
    if (action === 'delete') return t('goals.history.deleted');
    if (action === 'restore') return t('goals.history.restored');
    if (!note) return t('goals.history.edited');
    const [kind, ...rest] = note.split(':');
    const value = rest.join(':');
    switch (kind) {
      case 'status':
        return t('goals.history.status', { status: (GOAL_STATUSES as readonly string[]).includes(value) ? t(`goals.statuses.${value as GoalStatus}`) : value });
      case 'deadline':
        return value ? t('goals.history.deadline', { date: formatDateKey(value, settings.locale, { day: 'numeric', month: 'short', year: 'numeric' }) }) : t('goals.history.deadlineRemoved');
      case 'targets':
        return t('goals.history.targets', { targets: value.split('|').join(', ').split('=').join(': ') });
      case 'level':
        return value ? t('goals.history.level', { level: value }) : t('goals.history.levelRemoved');
      case 'milestone':
        return t('goals.history.milestone', { title: value });
      case 'type':
        return t('goals.history.type');
      case 'link':
        return t('goals.history.link');
      case 'unlink':
        return t('goals.history.unlink');
      default:
        return t('goals.history.edited');
    }
  };
  if (!changes.some((c) => c.note !== 'route')) return null;
  return (
    <Surface className="flex flex-col gap-2">
      <h2 className="font-semibold text-fg">{t('goals.historyTitle')}</h2>
      <ul className="flex flex-col gap-2">
        {changes.filter((c) => c.note !== 'route').slice(0, 5).map((c) => (
          <li key={c.seq ?? c.at} className="flex gap-3 text-sm">
            <span className="w-28 shrink-0 text-muted">{new Intl.DateTimeFormat(settings.locale, { dateStyle: 'medium' }).format(new Date(c.at))}</span>
            <span className="text-fg">{text(c.note, c.action)}</span>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
