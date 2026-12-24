import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight, Columns3, Grid3x3, List, Plus, Rows3, SlidersHorizontal, Tags, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { addDays, addMonths, addYears, capitalizeFirst, formatDateKey, monthGrid, startOfMonth, startOfWeek, todayKey, type DateKey } from '@/domain/dates';
import { fromMinutes } from '@/domain/events';
import { useTaskEditor } from '@/features/tasks/TaskEditor';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { Segmented } from '@/ui/Segmented';
import { LoadingState } from '@/ui/States';
import { Switch } from '@/ui/Switch';
import { cn } from '@/ui/cn';
import { usePhone } from '@/ui/useMedia';
import { useQuickAdd } from '@/features/quick/QuickAdd';
import { CalendarConfigDialog, CalendarTrashDialog } from './CalendarDialogs';
import { MoodStrip } from '@/features/journal/MoodTotals';
import { AgendaView, MonthView, TimeGridView, YearView, type ViewHandlers } from './CalendarViews';
import { MonthPlan } from './MonthPlan';
import { PhoneDay, PhoneWeek } from './PhoneViews';
import { Seasons } from './Seasons';
import { useEventEditor } from './EventEditor';
import { toneLook, useCalendarData, useCategoryName, type CalendarItem } from './useCalendarData';

const VIEWS = [
  { id: 'day', icon: Rows3 },
  { id: 'week', icon: Columns3 },
  { id: 'month', icon: Grid3x3 },
  { id: 'year', icon: CalendarRange },
  { id: 'agenda', icon: List },
] as const;
type ViewId = (typeof VIEWS)[number]['id'];
export type CalendarView = ViewId;
const VIEW_KEY = 'routig.calendar.view';

function readView(): ViewId {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return VIEWS.some((x) => x.id === v) ? (v as ViewId) : 'month';
  } catch {
    return 'month';
  }
}

export function rangeFor(view: ViewId, anchor: DateKey, weekStartsOn: 0 | 1): { from: DateKey; to: DateKey } {
  switch (view) {
    case 'day':
      return { from: anchor, to: anchor };
    case 'week': {
      const from = startOfWeek(anchor, weekStartsOn);
      return { from, to: addDays(from, 6) };
    }
    case 'month': {
      const grid = monthGrid(anchor, weekStartsOn);
      return { from: grid[0]!, to: grid[grid.length - 1]! };
    }
    case 'year':
      return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
    case 'agenda':
      return { from: anchor, to: addDays(anchor, 60) };
  }
}

function step(view: ViewId, anchor: DateKey, dir: 1 | -1): DateKey {
  switch (view) {
    case 'day':
      return addDays(anchor, dir);
    case 'week':
      return addDays(anchor, 7 * dir);
    case 'month':
      return addMonths(startOfMonth(anchor), dir, 1);
    case 'year':
      return addYears(anchor, dir);
    case 'agenda':
      return addDays(anchor, 30 * dir);
  }
}

/** `initialView`: abre numa visão (salas do Observatório Temporal no parque). */
export function CalendarPage({ initialView }: { initialView?: CalendarView } = {}) {
  const { t, settings } = useSettings();
  const events = useEventEditor();
  const tasks = useTaskEditor();
  const categoryName = useCategoryName();
  const navigate = useNavigate();
  const [view, setView] = useState<ViewId>(() => initialView ?? readView());
  const [anchor, setAnchor] = useState<DateKey>(todayKey());
  const [showTasks, setShowTasks] = useState(true);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const phone = usePhone();
  const quick = useQuickAdd();
  const [options, setOptions] = useState(false);
  /** Dia aberto embaixo do mês, no celular. */
  const [selected, setSelected] = useState<DateKey>(todayKey());
  const select = (d: DateKey) => {
    setSelected(d);
    if (d.slice(0, 7) !== anchor.slice(0, 7)) setAnchor(d);
  };
  const move = (dir: 1 | -1) => {
    const next = step(view, anchor, dir);
    setAnchor(next);
    if (view === 'month') setSelected(next.slice(0, 7) === todayKey().slice(0, 7) ? todayKey() : startOfMonth(next));
  };
  const range = rangeFor(view, anchor, settings.weekStartsOn);
  const cal = useCalendarData(range);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* preferência só desta sessão */
    }
  }, [view]);

  const items = useMemo(() => cal.itemsInRange(range.from, range.to, { showTasks, categoryId }), [cal, range.from, range.to, showTasks, categoryId]);

  const handlers: ViewHandlers = {
    onOpen: (i: CalendarItem) => {
      if (i.kind === 'task' && i.task) tasks.openTask(i.task.id);
      else if (i.kind === 'milestone' && i.projectId) navigate(`/projects/${i.projectId}`);
      else if (i.kind === 'assessment' && i.assessmentId) navigate(`/academy/assessments/${i.assessmentId}`);
      else if (i.kind === 'study') navigate('/academy/plan');
      else if (i.kind === 'habit' && i.habitId) navigate(`/habits/${i.habitId}`);
      else if (i.kind === 'goal' && i.goalId) navigate(`/goals/${i.goalId}`);
      else if (i.kind === 'sport' && i.sportId) navigate(`/sports/${i.sportId}`);
      else if (i.kind === 'language' && i.languageId) navigate(`/languages/${i.languageId}`);
      else if (i.kind === 'music' && i.instrumentId) navigate(`/music/${i.instrumentId}${i.songId ? `/songs/${i.songId}` : ''}`);
      else if (i.kind === 'focus') navigate('/focus');
      else if (i.occurrence) events.openEvent(i.occurrence.event.id, i.occurrence.seriesDate);
    },
    onNew: (date, startMin) => events.newEvent({ start: date, endDate: date, startTime: fromMinutes(startMin ?? 9 * 60) }),
    onPickDay: (date) => {
      setAnchor(date);
      setView('day');
    },
  };

  const title = (() => {
    const loc = settings.locale;
    switch (view) {
      case 'day':
        return formatDateKey(anchor, loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      case 'week':
        return `${formatDateKey(range.from, loc, { day: 'numeric', month: 'short' })} – ${formatDateKey(range.to, loc, { day: 'numeric', month: 'short', year: 'numeric' })}`;
      case 'month':
        return formatDateKey(anchor, loc, { month: 'long', year: 'numeric' });
      case 'year':
        return anchor.slice(0, 4);
      case 'agenda':
        return `${formatDateKey(range.from, loc, { day: 'numeric', month: 'short' })} – ${formatDateKey(range.to, loc, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
  })();

  const filtered = !!categoryId || !showTasks;
  /** No celular, trocar a visão leva junto o dia que estava aberto no mês. */
  const pickView = (id: ViewId) => {
    if (phone && view === 'month') setAnchor(selected);
    if (phone && id === 'month') setSelected(anchor);
    setView(id);
  };
  const phoneTitle = (() => {
    const loc = settings.locale;
    const year = anchor.slice(0, 4) === todayKey().slice(0, 4) ? '' : ` ${anchor.slice(0, 4)}`;
    if (view === 'year') return anchor.slice(0, 4);
    if (view === 'week') return `${Number(range.from.slice(8))}${range.from.slice(0, 7) === range.to.slice(0, 7) ? '' : ` ${formatDateKey(range.from, loc, { month: 'short' })}`} – ${formatDateKey(range.to, loc, { day: 'numeric', month: 'short' })}`;
    return formatDateKey(anchor, loc, { month: year ? 'short' : 'long' }) + year;
  })();
  const addOn = (d: DateKey) => quick.openOn(d);
  const phoneView = { date: anchor, items, events: cal.events, onOpen: handlers.onOpen, onDay: handlers.onPickDay, onAdd: addOn, onMove: move };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-2 max-sm:-mt-2">
        <h1 className="mr-auto min-w-0 text-2xl font-bold max-sm:whitespace-nowrap max-[380px]:text-xl tracking-tight text-fg sm:text-3xl" aria-live="polite">
          <span className="sr-only">{t('modules.calendar')}: </span>
          {capitalizeFirst(phone ? phoneTitle : title)}
        </h1>
        <div className="flex shrink-0 items-center">
          {!(todayKey() >= range.from && todayKey() <= range.to && (view !== 'month' || todayKey().slice(0, 7) === anchor.slice(0, 7))) && (
            <Button
              size="sm"
              variant="secondary"
              className="mr-1 animate-pop"
              onClick={() => {
                setAnchor(todayKey());
                setSelected(todayKey());
              }}
            >
              {t('calendar.today')}
            </Button>
          )}
          <IconButton label={t('calendar.prev')} icon={<ChevronLeft className="h-5 w-5" />} onClick={() => move(-1)} />
          <IconButton label={t('calendar.next')} icon={<ChevronRight className="h-5 w-5" />} onClick={() => move(1)} />
          <span className="relative">
            <IconButton label={t('calendar.options')} icon={<SlidersHorizontal className="h-5 w-5" />} onClick={() => setOptions(true)} />
            {filtered && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose" aria-hidden />}
          </span>
          <Button variant="primary" className="ml-2 hidden sm:inline-flex" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => handlers.onNew(view === 'day' || view === 'agenda' ? anchor : todayKey())}>
            {t('calendar.newEvent')}
          </Button>
        </div>
      </header>

      <Segmented fill label={t('calendar.viewLabel')} value={view} onChange={pickView} className="self-start max-sm:-mt-2" options={VIEWS.map(({ id, icon: Icon }) => ({ value: id, label: t(`calendar.views.${id}`), icon: phone ? undefined : <Icon className="h-4 w-4" aria-hidden /> }))} />

      {!phone && (
        <div className="flex flex-col gap-4 min-[1080px]:flex-row min-[1080px]:items-stretch">
          <div className="min-w-0 min-[1080px]:max-w-[55%]">
            <Seasons events={cal.events} />
          </div>
          {view === 'month' && <MoodStrip row month={anchor.slice(0, 7)} />}
        </div>
      )}

      {cal.loading ? (
        <LoadingState label={t('common.loading')} lines={5} />
      ) : view === 'month' && phone ? (
        <MonthPlan anchor={anchor} selected={selected} items={items} events={cal.events} onSelect={select} onMonth={move} onOpen={handlers.onOpen} onAdd={addOn} />
      ) : view === 'month' ? (
        <MonthView anchor={anchor} items={items} handlers={handlers} />
      ) : view === 'day' ? (
        <PhoneDay {...phoneView} week={cal.itemsInRange(startOfWeek(anchor, settings.weekStartsOn), addDays(startOfWeek(anchor, settings.weekStartsOn), 6), { showTasks, categoryId })} onFree={(m, title, minutes) => (title ? events.newEvent({ title, start: anchor, endDate: anchor, startTime: fromMinutes(m), durationMin: minutes ?? 45 }) : handlers.onNew(anchor, m))} />
      ) : phone && view === 'week' ? (
        <PhoneWeek {...phoneView} />
      ) : view === 'week' ? (
        <TimeGridView days={Array.from({ length: 7 }, (_, i) => addDays(range.from, i))} items={items} handlers={handlers} />
      ) : view === 'year' ? (
        <YearView year={Number(anchor.slice(0, 4))} items={items} handlers={handlers} />
      ) : (
        <AgendaView from={range.from} items={items} handlers={handlers} />
      )}

      {phone && view === 'month' && <MoodStrip month={anchor.slice(0, 7)} />}
      {phone && view === 'month' && <Seasons events={cal.events} />}

      <Dialog open={options} onClose={() => setOptions(false)} closeLabel={t('common.close')} title={t('calendar.options')} size="sm">
        <div className="flex flex-col gap-6 pb-4">
          <Switch label={t('calendar.showTasks')} checked={showTasks} onChange={setShowTasks} />
          <div role="radiogroup" aria-label={t('calendar.filterCategory')} className="flex flex-wrap gap-2">
            {[null, ...cal.config.categories].map((c) => (
              <button key={c?.id ?? 'all'} type="button" role="radio" aria-checked={categoryId === (c?.id ?? null)} onClick={() => setCategoryId(c?.id ?? null)} className={cn('inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition active:scale-95', categoryId === (c?.id ?? null) ? 'bg-accent/15 text-fg ring-2 ring-inset ring-accent' : 'bg-surface-2 text-fg')}>
                {c && <span className={cn('h-2.5 w-2.5 rounded-full', toneLook(c.tone, c.color).dot.className)} style={toneLook(c.tone, c.color).dot.style} aria-hidden />}
                {c ? categoryName(c) : t('calendar.allCategories')}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={<Tags className="h-4 w-4" aria-hidden />} onClick={() => (setOptions(false), setConfigOpen(true))}>
              {t('calendar.configButton')}
            </Button>
            <Button icon={<Trash2 className="h-4 w-4" aria-hidden />} onClick={() => (setOptions(false), setTrashOpen(true))}>
              {t('calendar.trashButton')}
            </Button>
          </div>
        </div>
      </Dialog>
      <CalendarTrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} cal={cal} />
      <CalendarConfigDialog open={configOpen} onClose={() => setConfigOpen(false)} cal={cal} />
    </div>
  );
}
