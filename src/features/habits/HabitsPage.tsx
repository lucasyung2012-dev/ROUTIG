import { useEffect, useState } from 'react';
import { PurgeButton } from '@/features/trash/PurgeButton';
import { Link } from 'react-router-dom';
import { Archive, ChevronLeft, ChevronRight, Pause, Plus, Repeat, RotateCcw, Sparkles } from 'lucide-react';
import { habitColor } from '@/features/today/routeLook';
import { useSettings } from '@/app/SettingsProvider';
import { restoreHabit, setHabitArchived } from '@/data/habitsRepo';
import { addDays, capitalizeFirst, formatDateKey, monthGrid, startOfMonth, startOfWeek, todayKey, weekday, type DateKey } from '@/domain/dates';
import { currentFrequency, dayState, openPause, todayStatus, type Habit, type HabitInput } from '@/domain/habits';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { Segmented } from '@/ui/Segmented';
import { EmptyState, LoadingState } from '@/ui/States';
import { WeekStrip } from '@/ui/WeekStrip';
import { Surface } from '@/ui/Surface';
import { cn } from '@/ui/cn';
import { dayLook, HABIT_EXAMPLES, HabitIcon, Heatmap, Legend, LogDialog, QuickLog, useTapDay, useFrequencyLabel, useWeekdayNames } from './habitsUi';
import { HabitDialog } from './HabitForm';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '@/data/db';
import { completeStop } from '@/data/routeRepo';
import { habitStop } from '@/data/journalRepo';
import { loadSteps, stepsOf } from '@/data/routineRepo';
import { isRoutineName } from '@/domain/pace';
import { plain } from '@/domain/routeIcons';
import { Steps } from '@/features/today/Steps';
import { MakeRoutine } from './MakeRoutine';
import { useHabits, type HabitsData } from './useHabits';

type View = 'today' | 'week' | 'month' | 'year';
export type HabitsView = View;
const VIEW_KEY = 'routig.habits.view';

/** Habits (Parte 14): acompanhar sem pressão. Nada de sequência para "não quebrar". */
/** `initialView`: abre numa visão (salas da Estufa de Hábitos no parque). */
export function HabitsPage({ initialView }: { initialView?: HabitsView } = {}) {
  const { t } = useSettings();
  const data = useHabits();
  const [view, setView] = useState<View>(() => {
    if (initialView) return initialView;
    try {
      const v = localStorage.getItem(VIEW_KEY);
      return v === 'week' || v === 'month' || v === 'year' ? v : 'today';
    } catch {
      return 'today';
    }
  });
  const [creating, setCreating] = useState<Partial<HabitInput> | null>(null);
  const [logging, setLogging] = useState<{ habit: Habit; date: DateKey } | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* preferência só desta sessão */
    }
  }, [view]);

  const openLog = (habit: Habit, date: DateKey) => setLogging({ habit, date });
  const tap = useTapDay(openLog);
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  const categories = [...new Set([...data.habits, ...data.archived].map((h) => h.category).filter(Boolean))].sort();
  const open = (habit: Habit, date: DateKey) => tap(habit, date, data.logsOf(habit.id).get(date));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('modules.habits')}
        title={t('modules.habits')}
        description={t('moduleSummary.habits')}
        icon={<Repeat className="h-7 w-7" aria-hidden />}
        actions={
          <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating({})}>
            {t('habits.new')}
          </Button>
        }
      />

      {data.habits.length === 0 && data.archived.length === 0 ? (
        <Surface tone="flat">
          <EmptyState
            icon={<Repeat className="h-6 w-6" />}
            title={t('habits.emptyTitle')}
            body={t('habits.empty')}
            action={
              <div className="flex flex-col items-center gap-3">
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating({})}>
                  {t('habits.new')}
                </Button>
                <span className="text-xs text-muted">{t('habits.examplesHint')}</span>
                <div className="flex flex-wrap justify-center gap-2">
                  {HABIT_EXAMPLES.map((ex) => (
                    <Button key={ex.key} size="sm" variant="secondary" icon={<Sparkles className="h-4 w-4" />} onClick={() => setCreating({ ...ex.input, name: t(`habits.examples.${ex.key}`) })}>
                      {t(`habits.examples.${ex.key}`)}
                    </Button>
                  ))}
                </div>
              </div>
            }
          />
        </Surface>
      ) : (
        <>
          <div>
            <Segmented<View>
              fill
              label={t('habits.view')}
              value={view}
              onChange={setView}
              options={(['today', 'week', 'month', 'year'] as const).map((v) => ({ value: v, label: t(`habits.views.${v}`) }))}
            />
          </div>
          {data.habits.length === 0 ? (
            <Surface tone="flat">
              <EmptyState title={t('habits.allArchived')} />
            </Surface>
          ) : view === 'today' ? (
            <TodayView data={data} onLog={open} />
          ) : view === 'week' ? (
            <WeekView data={data} onLog={open} />
          ) : view === 'month' ? (
            <MonthView data={data} onLog={open} />
          ) : (
            <YearView data={data} />
          )}
        </>
      )}

      {data.archived.length > 0 && (
        <Surface tone="flat" className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Archive className="h-4 w-4 text-muted" aria-hidden />
            {t('habits.archivedTitle', { count: data.archived.length })}
          </h2>
          {data.archived.map((h) => (
              <div key={h.id} className="flex items-center gap-2 text-sm">
                <HabitIcon name={h.name} className="h-9 w-9 rounded-xl opacity-70" />
                <Link to={`/habits/${h.id}`} className="min-w-0 flex-1 truncate text-fg hover:text-accent">
                  {h.name}
                </Link>
                <Button size="sm" variant="secondary" onClick={() => void setHabitArchived(h.id, false)}>
                  {t('habits.unarchive')}
                </Button>
              </div>
            ))}
        </Surface>
      )}

      {data.trash.length > 0 && (
        <Surface tone="flat" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-fg">{t('habits.trash')}</h2>
          {data.trash.map((h) => (
            <div key={h.id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-muted">{h.name}</span>
              <Button size="sm" variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => void restoreHabit(h.id)}>
                {t('academy.assessment.restore')}
              </Button>
              <PurgeButton table="habits" id={h.id} />
            </div>
          ))}
        </Surface>
      )}

      {creating && <HabitDialog preset={creating} categories={categories} onClose={() => setCreating(null)} />}
      {logging && <LogDialog habit={logging.habit} date={logging.date} logs={data.logsOf(logging.habit.id)} onClose={() => setLogging(null)} />}
    </div>
  );
}

/* ---------- Hoje (painel) ---------- */

function TodayView({ data, onLog }: { data: HabitsData; onLog: (h: Habit, d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const freq = useFrequencyLabel();
  const today = todayKey();
  const steps = useLiveQuery(() => loadSteps(today), [today]) ?? {};
  // Uma tarefa de rotina já escrita, com passos: o app oferece, e a pessoa decide.
  const asks = useLiveQuery(async () => {
    const names = new Set(data.habits.map((h) => plain(h.name.trim())));
    const seen = new Set<string>();
    return (await getDb().tasks.filter((x) => !x.deletedAt && !x.recurrence && x.checklist.length > 0 && isRoutineName(x.title)).reverse().sortBy('createdAt')).filter((x) => {
      const k = plain(x.title.trim());
      return !names.has(k) && !seen.has(k) && !!seen.add(k);
    }).slice(0, 2);
  }, [data.habits]) ?? [];
  const loose = (r: { h: Habit }) => !r.h.steps?.length;
  const rows = data.habits.map((h) => ({ h, st: todayStatus(h, data.logsOf(h.id), today, settings.weekStartsOn) }));
  const done = rows.filter((r) => dayState(r.h, data.logsOf(r.h.id).get(today), today, today) === 'met');
  const todo = rows.filter((r) => r.st.due && !done.includes(r)).sort((a, b) => (a.h.time ?? '99').localeCompare(b.h.time ?? '99'));
  const rest = rows.filter((r) => !r.st.due && !done.includes(r));

  const card = ({ h, st }: (typeof rows)[number]) => {
    const paused = !!openPause(h) || h.startDate > today;
    const f = currentFrequency(h);
    const logs = data.logsOf(h.id);
    const periodic = (f.period === 'week' || f.period === 'month' || f.period === 'year') && st.expected > 0;
    return (
      <li key={h.id} className={cn('flex flex-col gap-3.5 rounded-3xl p-4', paused && 'opacity-70')} style={{ backgroundColor: `color-mix(in srgb, ${habitColor(h)} ${dayState(h, logs.get(today), today, today) === 'met' ? 26 : 10}%, rgb(var(--surface)))` }}>
        <div className="flex items-center gap-3">
          <Link to={`/habits/${h.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <HabitIcon name={h.name} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-lg font-bold leading-snug text-fg">{h.name}</span>
              <span className="mt-0.5 block text-sm text-muted">{[h.time, freq(f, h)].filter(Boolean).join(' · ')}</span>
            </span>
          </Link>
          {paused ? <Badge icon={<Pause className="h-3 w-3" />}>{h.startDate > today ? t('habits.startsOn', { date: formatDateKey(h.startDate, settings.locale) }) : t('habits.paused')}</Badge> : h.method !== 'scale' && <QuickLog round habit={h} log={logs.get(today)} date={today} onOpen={() => onLog(h, today)} />}
        </div>
        {!paused && h.method === 'scale' && <QuickLog habit={h} log={logs.get(today)} date={today} onOpen={() => onLog(h, today)} />}
        {periodic && (
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, (st.achieved / st.expected) * 100)}%`, background: habitColor(h) }} />
            </span>
            {t(`habits.periodProgress.${f.period as 'week' | 'month' | 'year'}`, { done: Math.min(st.achieved, st.expected), total: st.expected })}
          </div>
        )}
        {!paused && st.due && !!h.steps?.length && <Steps of={{ source: 'habit', refId: h.id }} items={stepsOf(h, steps)} onAll={() => dayState(h, logs.get(today), today, today) !== 'met' && void completeStop(habitStop(h, false), today, 0)} className="rounded-2xl bg-surface px-3 py-1" />}
        <WeekStrip color={habitColor(h)} days={new Set([...logs].filter(([, l]) => l.value > 0).map(([d]) => d))} />
      </li>
    );
  };
  const group = (title: string, list: typeof rows) =>
    list.length > 0 && (
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold tracking-tight text-fg">{title}</h2>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">{list.map(card)}</ul>
      </section>
    );

  return (
    <div className="flex flex-col gap-6">
      <DayRing data={data} done={done.length} total={done.length + todo.length} />
      {group(t('routine.title'), rows.filter((r) => r.h.steps?.length))}
      {asks.map((x) => (
        <div key={x.id} className="flex flex-col gap-2">
          <p className="text-sm text-muted">{t('routine.ask', { title: x.title })}</p>
          <MakeRoutine taskId={x.id} title={x.title} />
        </div>
      ))}
      {group(t('habits.groups.todo'), todo.filter(loose))}
      {group(t('habits.groups.done'), done.filter(loose))}
      {group(t('habits.otherTitle'), rest.filter(loose))}
    </div>
  );
}

/** Quantos saíram hoje, num anel, e a semana inteira ao lado. */
function DayRing({ data, done, total }: { data: HabitsData; done: number; total: number }) {
  const { t } = useSettings();
  const names = useWeekdayNames();
  const today = todayKey();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
    const st = data.habits.map((h) => dayState(h, data.logsOf(h.id).get(d), d, today)).filter((s) => s !== 'off' && s !== 'paused' && s !== 'future' && s !== 'before');
    return { d, n: st.filter((s) => s === 'met').length, of: st.length };
  });
  const top = Math.max(1, ...week.map((w) => w.n));
  const c = 2 * Math.PI * 34;
  const full = total > 0 && done === total;
  return (
    <section className="flex items-center gap-5 rounded-3xl bg-surface p-5 shadow-soft ring-1 ring-line/70">
      <span className="relative flex h-24 w-24 shrink-0 items-center justify-center">
        <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r="34" fill="none" strokeWidth="9" className="stroke-surface-3" />
          {done > 0 && <circle cx="40" cy="40" r="34" fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - done / total)} className={cn('transition-[stroke-dashoffset] duration-700', full ? 'stroke-success' : 'stroke-accent')} />}
        </svg>
        <span className="text-2xl font-bold tabular text-fg">
          {done}
          <span className="text-base font-semibold text-muted">/{total}</span>
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug text-fg">{t(total === 0 ? 'habits.nothingToday' : full ? 'habits.ring.full' : done ? 'habits.ring.some' : 'habits.ring.none', { count: total - done })}</p>
        <div role="img" aria-label={t('habits.ring.week', { count: week.reduce((s, w) => s + w.n, 0) })} className="mt-3 flex items-end gap-1.5">
          {week.map((w) => (
            <span key={w.d} className="flex flex-1 flex-col items-center gap-1 text-[0.6875rem] font-medium text-muted">
              <span className="flex h-9 w-full items-end">
                <span className={cn('w-full rounded-t', w.n ? 'bg-accent' : 'bg-surface-3')} style={{ height: w.n ? `${Math.max(18, (w.n / top) * 100)}%` : 4 }} />
              </span>
              <span className={cn('capitalize', w.d === today && 'font-bold text-accent')}>{names[weekday(w.d)]!.slice(0, 1)}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Semana ---------- */

function Nav({ label, onPrev, onNext, onToday, nextDisabled }: { label: string; onPrev: () => void; onNext: () => void; onToday: () => void; nextDisabled?: boolean }) {
  const { t } = useSettings();
  return (
    <div className="flex items-center gap-2">
      <IconButton label={t('habits.prev')} icon={<ChevronLeft className="h-5 w-5" />} onClick={onPrev} />
      <span className="min-w-0 flex-1 text-center font-semibold text-fg">{label}</span>
      {!nextDisabled && (
        <Button size="sm" variant="secondary" onClick={onToday}>
          {t('habits.thisPeriod')}
        </Button>
      )}
      <IconButton label={t('habits.next')} icon={<ChevronRight className="h-5 w-5" />} onClick={onNext} disabled={nextDisabled} />
    </div>
  );
}

function Cell({ habit, date, data, onLog, size = 'md' }: { habit: Habit; date: DateKey; data: HabitsData; onLog: (h: Habit, d: DateKey) => void; size?: 'md' | 'sm' }) {
  const { settings } = useSettings();
  const today = todayKey();
  const log = data.logsOf(habit.id).get(date);
  const state = dayState(habit, log, date, today);
  const look = dayLook(state, habitColor(habit));
  const clickable = date <= today && date >= habit.startDate;
  const label = `${habit.name} · ${formatDateKey(date, settings.locale, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const cls = cn('flex items-center justify-center rounded-lg text-[0.6875rem] font-semibold text-white transition', size === 'md' ? 'h-10 w-full' : 'aspect-square w-full', look.className, clickable && 'hover:ring-2 hover:ring-accent/50');
  const content = log && habit.method !== 'check' ? <span className="drop-shadow">{habit.method === 'duration' ? `${log.value}′` : log.value}</span> : null;
  return clickable ? (
    <button type="button" className={cls} style={look.style} aria-label={label} onClick={() => onLog(habit, date)}>
      {content}
    </button>
  ) : (
    <span className={cls} style={look.style} title={label} />
  );
}

function WeekView({ data, onLog }: { data: HabitsData; onLog: (h: Habit, d: DateKey) => void }) {
  const { settings } = useSettings();
  const names = useWeekdayNames();
  const today = todayKey();
  const [anchor, setAnchor] = useState(() => startOfWeek(today, settings.weekStartsOn));
  const days = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
  const label = `${formatDateKey(days[0]!, settings.locale)} – ${formatDateKey(days[6]!, settings.locale)}`;
  return (
    <Surface className="flex flex-col gap-4">
      <Nav label={label} onPrev={() => setAnchor(addDays(anchor, -7))} onNext={() => setAnchor(addDays(anchor, 7))} onToday={() => setAnchor(startOfWeek(today, settings.weekStartsOn))} nextDisabled={addDays(anchor, 7) > today} />
      {/* No celular o nome fica em cima dos sete dias: cabe inteiro e o toque é grande. */}
      <ul className="flex flex-col gap-5">
        {data.habits.map((h) => (
          <li key={h.id} className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-6">
            <Link to={`/habits/${h.id}`} className="flex min-h-11 items-center gap-3 font-semibold text-fg hover:text-accent lg:w-56">
              <HabitIcon name={h.name} className="h-10 w-10 rounded-xl" />
              <span className="min-w-0 truncate">{h.name}</span>
            </Link>
            <div className="grid flex-1 grid-cols-7 gap-1.5">
              {days.map((d) => (
                <div key={d} className="flex min-w-0 flex-col gap-1">
                  <span className={cn('text-center text-xs font-medium', d === today ? 'text-accent' : 'text-subtle')}>
                    <span className="block">{capitalizeFirst(names[weekday(d)]!)}</span>
                    <span className="block tabular">{Number(d.slice(8))}</span>
                  </span>
                  <Cell habit={h} date={d} data={data} onLog={onLog} />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <Legend />
    </Surface>
  );
}

/* ---------- Mês ---------- */

function MonthView({ data, onLog }: { data: HabitsData; onLog: (h: Habit, d: DateKey) => void }) {
  const { settings } = useSettings();
  const names = useWeekdayNames();
  const today = todayKey();
  const [month, setMonth] = useState(() => startOfMonth(today));
  const grid = monthGrid(month, settings.weekStartsOn);
  const label = capitalizeFirst(new Intl.DateTimeFormat(settings.locale, { month: 'long', year: 'numeric' }).format(new Date(`${month}T12:00`)));
  const shift = (n: number) => {
    const d = new Date(`${month}T12:00`);
    d.setMonth(d.getMonth() + n);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  };
  return (
    <div className="flex flex-col gap-4">
      <Nav label={label} onPrev={() => shift(-1)} onNext={() => shift(1)} onToday={() => setMonth(startOfMonth(today))} nextDisabled={month >= startOfMonth(today)} />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data.habits.map((h) => (
          <li key={h.id}>
            <Surface className="flex flex-col gap-3">
              <Link to={`/habits/${h.id}`} className="flex items-center gap-2 font-medium text-fg hover:text-accent">
                <HabitIcon name={h.name} className="h-10 w-10 rounded-xl" />
                <span className="truncate">{h.name}</span>
              </Link>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className="text-center text-[0.625rem] inline-block first-letter:uppercase text-subtle">
                    {names[(i + settings.weekStartsOn) % 7]}
                  </span>
                ))}
                {grid.map((d) =>
                  d.slice(0, 7) === month.slice(0, 7) ? (
                    <Cell key={d} habit={h} date={d} data={data} onLog={onLog} size="sm" />
                  ) : (
                    <span key={d} />
                  ),
                )}
              </div>
            </Surface>
          </li>
        ))}
      </ul>
      <Legend />
    </div>
  );
}

/* ---------- Ano (calendário de consistência) ---------- */

function YearView({ data }: { data: HabitsData }) {
  const { t } = useSettings();
  const today = todayKey();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  return (
    <div className="flex flex-col gap-4">
      <Nav label={String(year)} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} onToday={() => setYear(Number(today.slice(0, 4)))} nextDisabled={year >= Number(today.slice(0, 4))} />
      <p className="text-sm text-muted">{t('habits.yearHint')}</p>
      <ul className="flex flex-col gap-3">
        {data.habits.map((h) => (
          <li key={h.id}>
            <Surface className="flex flex-col gap-2">
              <Link to={`/habits/${h.id}`} className="flex items-center gap-2 font-medium text-fg hover:text-accent">
                <HabitIcon name={h.name} className="h-10 w-10 rounded-xl" />
                <span className="truncate">{h.name}</span>
              </Link>
              <Heatmap habit={h} logs={data.logsOf(h.id)} from={from} to={year === Number(today.slice(0, 4)) ? today : to} />
            </Surface>
          </li>
        ))}
      </ul>
      <Legend />
    </div>
  );
}
