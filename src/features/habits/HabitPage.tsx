import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ChevronLeft, PenLine, Pause, Play, Trash2, X } from 'lucide-react';
import { habitFacts } from '@/domain/habitFacts';
import { iconFor } from '@/domain/routeIcons';
import { habitColor, lookFor, paint } from '@/features/today/routeLook';
import { Columns } from '@/ui/Columns';
import { useSettings } from '@/app/SettingsProvider';
import { addPause, habitHistory, pauseHabit, removePause, restoreHabit, resumeHabit, setHabitArchived, softDeleteHabit } from '@/data/habitsRepo';
import { addDays, capitalizeFirst, formatDateKey, monthGrid, startOfMonth, todayKey, type DateKey } from '@/domain/dates';
import { consistency, currentFrequency, dayState, habitBuckets, habitPeriods, openPause, type Habit, type HabitBucket } from '@/domain/habits';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Dialog } from '@/ui/Dialog';
import { Field, Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { TabGrid } from '@/ui/TabGrid';
import { Segmented } from '@/ui/Segmented';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { dayLook, Heatmap, Legend, LogDialog, QuickLog, useFrequencyLabel, useValueLabel, useTapDay, useWeekdayNames } from './habitsUi';
import { HabitDialog } from './HabitForm';
import { useHabits, type HabitsData } from './useHabits';
import { LinkedGoals } from '@/features/goals/goalsUi';

const TABS = ['overview', 'charts', 'history'] as const;
type Tab = (typeof TABS)[number];

export function HabitPage() {
  const { id } = useParams();
  const { t, settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const data = useHabits();
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);
  const [logDate, setLogDate] = useState<DateKey | null>(null);
  const [pausing, setPausing] = useState(false);
  const freq = useFrequencyLabel();
  const tap = useTapDay((_, d) => setLogDate(d));
  if (data.loading) return <LoadingState label={t('common.loading')} lines={5} />;
  const habit = id ? data.byId.get(id) : undefined;
  if (!habit || habit.deletedAt)
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <Surface tone="flat">
          <EmptyState title={t('habits.notFound')} />
        </Surface>
      </div>
    );
  const today = todayKey();
  const logs = data.logsOf(habit.id);
  const paused = openPause(habit);
  const look = lookFor(habit.name, iconFor(habit.name, 'habit'));
  const facts = habitFacts(habit, logs, today, settings.weekStartsOn);
  const categories = [...new Set([...data.habits, ...data.archived].map((h) => h.category).filter(Boolean))].sort();

  const trash = async () => {
    await softDeleteHabit(habit.id);
    toast.show(t('habits.moved'), 'success', { label: t('notes.undo'), run: () => void restoreHabit(habit.id) });
    navigate('/habits');
  };

  return (
    <div className="flex flex-col gap-5">
      <BackLink />
      <section style={paint(look)} className="on-grid flex flex-col gap-5 rounded-3xl p-5 text-white sm:p-6">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <look.icon className="mb-3 h-11 w-11" aria-hidden />
            <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight">{habit.name}</h1>
            <p className="mt-1 font-medium">{[freq(currentFrequency(habit), habit), habit.time, habit.category].filter(Boolean).join(' · ')}</p>
            {(paused || habit.archived) && <Badge icon={paused ? <Pause className="h-3 w-3" /> : undefined} className="mt-2 bg-surface text-fg">{t(paused ? 'habits.paused' : 'habits.archived')}</Badge>}
            {habit.description && <p className="mt-2 max-w-2xl">{habit.description}</p>}
          </div>
          {!habit.archived && !paused && today >= habit.startDate && (
            <span className="rounded-3xl bg-surface p-1.5 text-fg">
              <QuickLog round habit={habit} log={logs.get(today)} date={today} onOpen={() => setLogDate(today)} />
            </span>
          )}
        </div>
        <dl className="grid grid-cols-3 gap-3">
          {[
            [facts.run, t(`habits.facts.${facts.unit}`, { count: facts.run })],
            [facts.best, t('habits.facts.best')],
            [facts.times, t('habits.facts.times', { count: facts.times })],
          ].map(([v, l]) => (
            <div key={l} className="flex flex-col-reverse justify-end">
              <dt className="text-sm leading-tight">{l}</dt>
              <dd className="text-3xl font-bold tabular">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <TabGrid label={habit.name} tabs={TABS} value={tab} onChange={setTab} name={(tb) => t(`habits.tabs.${tb}`)} />

      {tab === 'overview' && (
        <div className="flex flex-col gap-5 min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:items-start">
          <CalendarTab habit={habit} data={data} onPick={(d) => tap(habit, d, logs.get(d))} />
          <div className="flex min-w-0 flex-col gap-5">
          <Overview habit={habit} data={data} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 min-[1080px]:grid-cols-2">
            <Button icon={<PenLine className="h-4 w-4" aria-hidden />} onClick={() => setEditing(true)}>
              {t('habits.edit')}
            </Button>
            {paused ? (
              <Button icon={<Play className="h-4 w-4" aria-hidden />} onClick={() => void resumeHabit(habit.id).then(() => toast.show(t('habits.resumed')))}>
                {t('habits.resume')}
              </Button>
            ) : (
              <Button icon={<Pause className="h-4 w-4" aria-hidden />} onClick={() => setPausing(true)}>
                {t('habits.pause')}
              </Button>
            )}
            <Button icon={<Archive className="h-4 w-4" aria-hidden />} onClick={() => void setHabitArchived(habit.id, !habit.archived).then(() => toast.show(t(habit.archived ? 'habits.backToday' : 'habits.archivedNow'), 'success', { label: t('notes.undo'), run: () => void setHabitArchived(habit.id, habit.archived) }))}>
              {habit.archived ? t('habits.unarchive') : t('habits.archive')}
            </Button>
            <Button className="text-danger" icon={<Trash2 className="h-4 w-4" aria-hidden />} onClick={() => void trash()}>
              {t('habits.moveToTrash')}
            </Button>
          </div>
          </div>
        </div>
      )}
      {tab === 'charts' && <ChartsTab habit={habit} data={data} />}
      {tab === 'history' && <HistoryTab habit={habit} data={data} onPick={setLogDate} />}

      {editing && <HabitDialog habit={habit} hasLogs={logs.size > 0} categories={categories} onClose={() => setEditing(false)} />}
      {logDate && <LogDialog habit={habit} date={logDate} logs={logs} onClose={() => setLogDate(null)} />}
      {pausing && <PauseDialog habit={habit} onClose={() => setPausing(false)} />}
    </div>
  );
}

function BackLink() {
  const { t } = useSettings();
  return (
    <Link to="/habits" className="inline-flex w-fit items-center gap-1 text-sm text-muted hover:text-fg">
      <ChevronLeft className="h-4 w-4" aria-hidden />
      {t('habits.back')}
    </Link>
  );
}

/* ---------- Visão geral ---------- */

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Surface className="flex flex-col gap-1">
      <span className="text-2xl font-semibold tabular text-fg">{value}</span>
      <span className="text-xs text-muted">{label}</span>
      {hint && <span className="text-[0.6875rem] text-subtle">{hint}</span>}
    </Surface>
  );
}

function Overview({ habit, data }: { habit: Habit; data: HabitsData }) {
  const { t, settings } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const logs = data.logsOf(habit.id);
  const c30 = consistency(habitPeriods(habit, logs, addDays(today, -29), today, today, settings.weekStartsOn));
  const facts = habitFacts(habit, logs, today, settings.weekStartsOn);
  const topDay = facts.weekdays.indexOf(Math.max(...facts.weekdays));
  const names = useWeekdayNames();
  const [confirmPause, setConfirmPause] = useState<number | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {facts.times > 0 && (
        <section className="flex flex-col gap-3 py-2">
          <h2 className="text-xl font-bold text-fg">{t('habits.facts.weekdays')}</h2>
          <p className="text-lg leading-snug text-fg">
            {[facts.times >= 5 && t('habits.facts.top', { day: formatDateKey(addDays('2026-11-01', topDay), settings.locale, { weekday: 'long' }) }), c30.total > 0 && t(facts.unit === 'day' ? 'habits.facts.last30' : 'habits.facts.last30Weeks', c30)].filter(Boolean).join(' ')}
          </p>
          <Columns className="h-28" color={habitColor(habit)} items={Array.from({ length: 7 }, (_, i) => (i + settings.weekStartsOn) % 7).map((d) => ({ key: String(d), value: facts.weekdays[d]!, label: capitalizeFirst(names[d]!), full: names[d]!, now: d === topDay }))} />
        </section>
      )}
      <LinkedGoals refType="habit" refId={habit.id} preset={{ area: 'personal' }} />

      {(habit.pauses.length > 0 || habit.notes) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {habit.pauses.length > 0 && (
            <Surface className="flex flex-col gap-2">
              <h2 className="font-semibold text-fg">{t('habits.pausesTitle')}</h2>
              <ul className="flex flex-col gap-1.5">
                {habit.pauses.map((p, i) => (
                  <li key={`${p.from}-${i}`} className="flex items-center gap-2 text-sm">
                    <Pause className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 text-fg">
                      {formatDateKey(p.from, settings.locale)} – {p.to ? formatDateKey(p.to, settings.locale) : t('habits.untilResume')}
                      {p.label && <span className="text-muted"> · {p.label}</span>}
                    </span>
                    <IconButton label={t('habits.removePause')} icon={<X className="h-4 w-4" />} onClick={() => setConfirmPause(i)} />
                  </li>
                ))}
              </ul>
            </Surface>
          )}
          {habit.notes && (
            <Surface className="flex flex-col gap-2">
              <h2 className="font-semibold text-fg">{t('habits.fields.notes')}</h2>
              <p className="whitespace-pre-wrap text-sm text-fg">{habit.notes}</p>
            </Surface>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmPause !== null}
        title={t('habits.removePauseTitle')}
        body={t('habits.removePauseBody')}
        confirmLabel={t('habits.removePause')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setConfirmPause(null)}
        onConfirm={() => {
          if (confirmPause !== null) void removePause(habit.id, confirmPause).then(() => toast.show(t('habits.pauseRemoved')));
          setConfirmPause(null);
        }}
      />
    </div>
  );
}

/* ---------- Calendário (um mês, com valores) ---------- */

function CalendarTab({ habit, data, onPick }: { habit: Habit; data: HabitsData; onPick: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const names = useWeekdayNames();
  const label = useValueLabel();
  const today = todayKey();
  const [month, setMonth] = useState(() => startOfMonth(today));
  const logs = data.logsOf(habit.id);
  const grid = monthGrid(month, settings.weekStartsOn);
  const shift = (n: number) => {
    const d = new Date(`${month}T12:00`);
    d.setMonth(d.getMonth() + n);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  };
  return (
    <Surface className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => shift(-1)} aria-label={t('habits.prev')}>
          ‹
        </Button>
        <span className="min-w-40 text-center font-semibold text-fg">{capitalizeFirst(new Intl.DateTimeFormat(settings.locale, { month: 'long', year: 'numeric' }).format(new Date(`${month}T12:00`)))}</span>
        <Button size="sm" variant="secondary" onClick={() => shift(1)} disabled={month >= startOfMonth(today)} aria-label={t('habits.next')}>
          ›
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="text-center text-xs inline-block first-letter:uppercase text-subtle">
            {names[(i + settings.weekStartsOn) % 7]}
          </span>
        ))}
        {grid.map((d) => {
          if (d.slice(0, 7) !== month.slice(0, 7)) return <span key={d} />;
          const log = logs.get(d);
          const state = dayState(habit, log, d, today);
          const look = dayLook(state, habitColor(habit));
          const can = d <= today && d >= habit.startDate;
          const strong = state === 'met' || state === 'partial';
          const inner = (
            <>
              <span className={cn('text-xs font-semibold tabular', strong ? 'text-white' : d === today ? 'text-accent' : 'text-fg')}>{Number(d.slice(8))}</span>
              {log && habit.method !== 'check' && <span className={cn('truncate text-[0.625rem]', strong ? 'text-white/90' : 'text-muted')}>{label(habit, log.value)}</span>}
              {log?.note && <span className={cn('h-1 w-1 rounded-full', strong ? 'bg-white' : 'bg-muted')} aria-hidden />}
            </>
          );
          const cls = cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl p-1', look.className, d === today && 'ring-2 ring-accent/60');
          return can ? (
            <button key={d} type="button" className={cn(cls, 'transition hover:brightness-110')} style={look.style} aria-label={formatDateKey(d, settings.locale, { day: 'numeric', month: 'long' })} onClick={() => onPick(d)}>
              {inner}
            </button>
          ) : (
            <span key={d} className={cls} style={look.style}>
              {inner}
            </span>
          );
        })}
      </div>
      <Legend color={habitColor(habit)} />
    </Surface>
  );
}

/* ---------- Gráficos ---------- */

function ChartsTab({ habit, data }: { habit: Habit; data: HabitsData }) {
  const { t, settings } = useSettings();
  const [unit, setUnit] = useState<'week' | 'month'>('week');
  const today = todayKey();
  const list = data.listOf(habit.id);
  const buckets = habitBuckets(habit.method, list, unit, 12, today, settings.weekStartsOn);
  const f = currentFrequency(habit);
  const fmt = (v: number) => (habit.method === 'duration' ? `${v}′` : String(v));
  const labelOf = (b: HabitBucket) => (unit === 'week' ? formatDateKey(b.start, settings.locale) : new Intl.DateTimeFormat(settings.locale, { month: 'short' }).format(new Date(`${b.start}T12:00`)));
  const dist = habit.method === 'scale' ? Array.from({ length: habit.scaleMax }, (_, i) => list.filter((l) => l.value === i + 1).length) : [];
  const total = list.reduce((a, l) => a + l.value, 0);

  if (list.length === 0)
    return (
      <Surface tone="flat">
        <EmptyState title={t('habits.chartsEmptyTitle')} body={t('habits.chartsEmpty')} />
      </Surface>
    );
  return (
    <div className="flex flex-col gap-4">
      <Surface className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-fg">{t(`habits.charts.title.${habit.method}`, { unit: habit.unit })}</h2>
          <Segmented<'week' | 'month'> label={t('habits.charts.group')} value={unit} onChange={setUnit} options={[{ value: 'week', label: t('habits.charts.weeks') }, { value: 'month', label: t('habits.charts.months') }]} />
        </div>
        <Columns className="h-44" color={habitColor(habit)} format={fmt} items={buckets.map((b, n) => ({ key: b.start, value: b.value ?? 0, label: unit === 'month' ? labelOf(b).replace('.', '') : (buckets.length - 1 - n) % 3 ? '' : `${Number(b.start.slice(8))}/${Number(b.start.slice(5, 7))}`, full: labelOf(b), now: n === buckets.length - 1 }))} />
        {f.period === 'week' && unit === 'week' && habit.method === 'check' && <p className="text-xs text-muted">{t('habits.charts.weekTarget', { times: f.times })}</p>}
      </Surface>
      <Surface className="flex flex-col gap-3">
        <h2 className="font-semibold text-fg">{t('habits.consistencyTitle')}</h2>
        <Heatmap habit={habit} logs={data.logsOf(habit.id)} from={addDays(today, -7 * 26 + 1)} to={today} />
      </Surface>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {habit.method === 'scale' ? (
          <Surface className="flex flex-col gap-2">
            <h2 className="font-semibold text-fg">{t('habits.charts.distribution')}</h2>
            <ul className="flex flex-col gap-1.5">
              {dist.map((n, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  <span className="w-6 text-right font-medium tabular text-fg">{i + 1}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <span className="block h-full rounded-full" style={{ width: `${(n / Math.max(1, ...dist)) * 100}%`, background: habitColor(habit) }} />
                  </span>
                  <span className="w-8 text-xs tabular text-muted">{n}</span>
                </li>
              ))}
            </ul>
          </Surface>
        ) : habit.method !== 'check' ? (
          <Stat label={t('habits.charts.total')} value={habit.method === 'duration' ? t('habits.hours', { h: Math.round((total / 60) * 10) / 10 }) : `${total} ${habit.unit}`.trim()} />
        ) : null}
        <Stat label={t('habits.charts.firstLog')} value={formatDateKey(list[list.length - 1]!.date, settings.locale, { day: 'numeric', month: 'short', year: 'numeric' })} />
      </div>
    </div>
  );
}

/* ---------- Histórico ---------- */

function HistoryTab({ habit, data, onPick }: { habit: Habit; data: HabitsData; onPick: (d: DateKey) => void }) {
  const { t, settings } = useSettings();
  const label = useValueLabel();
  const list = data.listOf(habit.id);
  const changes = useLiveQuery(() => habitHistory(habit.id), [habit.id, habit.rev]) ?? [];
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? list : list.slice(0, 60);
  const changeText = (note: string | undefined, action: string) => {
    if (action === 'create') return t('habits.history.created');
    if (action === 'delete') return t('habits.history.deleted');
    if (action === 'restore') return t('habits.history.restored');
    if (note?.startsWith('frequency:')) return t('habits.history.frequency');
    if (note === 'pause' || note === 'resume' || note === 'archive' || note === 'unarchive' || note === 'pause_removed') return t(`habits.history.${note}`);
    return t('habits.history.edited');
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
      <Surface className="flex flex-col gap-2">
        <h2 className="font-semibold text-fg">{t('habits.logsTitle')}</h2>
        {list.length === 0 ? (
          <p className="text-sm text-muted">{t('habits.noLogs')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line/60">
            {shown.map((l) => (
              <li key={l.id}>
                <button type="button" className="flex w-full items-start gap-3 py-2 text-left hover:bg-surface-2/50" onClick={() => onPick(l.date)}>
                  <span className="w-28 shrink-0 text-sm text-muted">{formatDateKey(l.date, settings.locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-sm font-medium text-fg">{label(habit, l.value)}</span>
                    {l.note && <span className="block whitespace-pre-wrap text-sm text-muted">{l.note}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {list.length > shown.length && (
          <Button size="sm" variant="ghost" className="w-fit" onClick={() => setShowAll(true)}>
            {t('habits.showAll', { count: list.length })}
          </Button>
        )}
      </Surface>
      <Surface className="flex flex-col gap-2">
        <h2 className="font-semibold text-fg">{t('habits.changesTitle')}</h2>
        <ul className="flex flex-col gap-1.5">
          {changes.map((c) => (
            <li key={c.seq ?? c.at} className="text-sm">
              <span className="text-fg">{changeText(c.note, c.action)}</span>
              <span className="block text-xs text-muted">{new Intl.DateTimeFormat(settings.locale, { dateStyle: 'medium' }).format(new Date(c.at))}</span>
            </li>
          ))}
        </ul>
      </Surface>
    </div>
  );
}

/* ---------- Pausar ---------- */

function PauseDialog({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const { t } = useSettings();
  const toast = useToast();
  const today = todayKey();
  const [mode, setMode] = useState<'open' | 'range'>('open');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 6));
  const [label, setLabel] = useState('');
  const save = async () => {
    try {
      if (mode === 'open') await pauseHabit(habit.id, label);
      else await addPause(habit.id, from, to, label);
      toast.show(t('habits.pausedToast'));
      onClose();
    } catch {
      toast.show(t('habits.errors.pauseRange'), 'error');
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      closeLabel={t('common.close')}
      title={t('habits.pauseTitle')}
      description={t('habits.pauseHint')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('habits.pause')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented<'open' | 'range'> label={t('habits.pauseTitle')} value={mode} onChange={setMode} options={[{ value: 'open', label: t('habits.pauseOpen') }, { value: 'range', label: t('habits.pauseRange') }]} />
        {mode === 'range' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('habits.fields.from')}>{(id) => <Input id={id} type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />}</Field>
            <Field label={t('habits.fields.to')}>{(id) => <Input id={id} type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />}</Field>
          </div>
        )}
        <Field label={t('habits.fields.pauseLabel')} optionalLabel={t('common.optional')}>
          {(id) => <Input id={id} value={label} maxLength={80} placeholder={t('habits.pauseLabelPlaceholder')} onChange={(e) => setLabel(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}
