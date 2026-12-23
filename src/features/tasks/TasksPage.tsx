import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Columns3, Flag, FolderKanban, List, ListTodo, Plus, Search, Settings2, Shapes, SlidersHorizontal, Timer, Trash2 } from 'lucide-react';
import { useSettings } from '@/app/SettingsProvider';
import { createTask, updateTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { compareTasks, EMPTY_FILTER, emptyTaskInput, isClosedKind, matchesFilter, PRIORITIES, statusKind, type Priority, type Task, type TaskFilter } from '@/domain/tasks';
import { playSfx } from '@/services/sfx';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Input } from '@/ui/Field';
import { IconButton } from '@/ui/IconButton';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, LoadingState } from '@/ui/States';
import { Surface } from '@/ui/Surface';
import { useMedia } from '@/ui/useMedia';
import { useToast } from '@/ui/toast';
import { cn } from '@/ui/cn';
import { useTaskEditor } from './TaskEditor';
import { useTaskActions } from './useTaskActions';
import { useTasksData } from './useTasksData';
import { BoardView, CalendarView, DoneView, GroupedView, ListView, useGroups } from './views';
import { TasksConfigDialog, TrashDialog } from './TasksDialogs';

const VIEWS = [
  { id: 'list', icon: List },
  { id: 'board', icon: Columns3 },
  { id: 'calendar', icon: CalendarDays },
  { id: 'priority', icon: Flag },
  { id: 'due', icon: Timer },
  { id: 'project', icon: FolderKanban },
  { id: 'category', icon: Shapes },
] as const;
type ViewId = (typeof VIEWS)[number]['id'];
export type TasksView = ViewId;

/** No celular o quadro e o calendário não cabem: o Calendário já é um módulo. */
const SMALL: readonly ViewId[] = ['due', 'priority', 'project', 'category'];
const VIEW_KEY = 'routig.tasks.view.3';

function readView(): ViewId {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return VIEWS.some((x) => x.id === v) ? (v as ViewId) : 'due';
  } catch {
    return 'due';
  }
}

/** `initialView` e `showClosed`: abre numa visão (salas do Centro de Operações no parque). */
export function TasksPage({ initialView, showClosed: closed }: { initialView?: TasksView; showClosed?: boolean } = {}) {
  const { t } = useSettings();
  const toast = useToast();
  const data = useTasksData();
  const editor = useTaskEditor();
  const actions = useTaskActions(data);
  const [chosen, setView] = useState<ViewId>(() => initialView ?? readView());
  const [filter, setFilter] = useState<TaskFilter>(() => ({ ...EMPTY_FILTER, showClosed: !!closed }));
  const [quick, setQuick] = useState('');
  const [quickDue, setQuickDue] = useState<'' | 'today' | 'tomorrow'>('');
  const [trashOpen, setTrashOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const tablet = useMedia('(min-width: 768px)');
  const [tab, setTab] = useState<'open' | 'done'>(closed ? 'done' : 'open');
  const quickRef = useRef<HTMLInputElement>(null);
  const view: ViewId = tablet || SMALL.includes(chosen) ? chosen : 'due';

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* preferência só desta sessão */
    }
  }, [view]);

  // Atalho: "n" cria tarefa quando o foco não está num campo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        quickRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showClosed = filter.showClosed || view === 'board';
  const visible = useMemo(() => {
    const f = { ...filter, showClosed };
    return data.active.filter((x) => !x.parentId || filter.text.trim() !== '').filter((x) => matchesFilter(x, f, data.config)).sort(compareTasks(data.config));
  }, [data, filter, showClosed]);

  const g = useGroups(visible, data);
  const done = useMemo(() => data.active.filter((x) => matchesFilter(x, { ...filter, showClosed: true }, data.config) && isClosedKind(statusKind(data.config, x.statusId))), [data, filter]);
  const left = useMemo(() => data.active.filter((x) => (!x.parentId || filter.text.trim() !== '') && matchesFilter(x, { ...filter, showClosed: false }, data.config)).length, [data, filter]);

  const addQuick = async () => {
    const title = quick.trim();
    if (!title) return;
    const today = todayKey();
    const listId = filter.listId && filter.listId !== 'none' ? filter.listId : null;
    // Limpa na hora: quem digita rápido já pode escrever a próxima sem perder texto.
    setQuick('');
    try {
      await createTask(emptyTaskInput({ title, listId, dueDate: quickDue === 'today' ? today : quickDue === 'tomorrow' ? addDays(today, 1) : null }));
      toast.show(t('tasks.added'));
    } catch (e) {
      setQuick((cur) => cur || title);
      actions.reportError(e);
    }
  };

  /** As atrasadas passam para hoje de uma vez; quem errou desfaz. */
  const toToday = async (list: Task[]) => {
    const today = todayKey();
    const old = list.map((x) => ({ id: x.id, dueDate: x.dueDate }));
    try {
      for (const x of old) await updateTask(x.id, { dueDate: today });
      playSfx('added');
      toast.show(t('tasks.movedToday', { count: old.length }), 'success', { label: t('today.undo'), run: () => void Promise.all(old.map((x) => updateTask(x.id, { dueDate: x.dueDate }))).catch(actions.reportError) });
    } catch (e) {
      actions.reportError(e);
    }
  };

  const filtered =
    filter.text !== '' || filter.statusIds.length > 0 || filter.priorities.length > 0 || filter.listId !== null || filter.tag !== null || filter.category !== null;

  // Sem nenhuma tarefa, não há o que organizar.
  const nothing = !data.loading && data.active.length === 0 && !filtered;

  const pills = <V extends string>(label: string, value: V, options: Array<[V, string]>, pick: (v: V) => void) => (
    <section>
      <h3 className="mb-2 font-semibold text-fg">{label}</h3>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => pick(v)} className={cn('min-h-11 rounded-full px-4 text-sm font-semibold transition active:scale-95', v === value ? 'bg-accent text-white' : 'bg-surface-2 text-fg')}>
            {name}
          </button>
        ))}
      </div>
    </section>
  );
  // Só aparece o que existe: sem lista nem tag criada, não há o que escolher.
  const sheet = (
    <div className="flex flex-col gap-6 pb-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
        <Input value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} placeholder={t('tasks.filters.search')} aria-label={t('tasks.filters.search')} className="pl-9" />
      </div>
      {tab === 'open' && pills(t('tasks.groupBy'), view, VIEWS.filter((v) => tablet || SMALL.includes(v.id)).map((v) => [v.id, t(`tasks.views.${v.id}`)]), setView)}
      {pills(t('tasks.filters.priority'), filter.priorities[0] ?? 'all', [['all', t('tasks.all')], ...PRIORITIES.filter((p) => p !== 'none').map((p): [Priority, string] => [p, t(`tasks.priority.${p}`)])] as Array<[Priority | 'all', string]>, (p) => setFilter({ ...filter, priorities: p === 'all' ? [] : [p] }))}
      {data.lists.length > 0 && pills(t('tasks.filters.list'), filter.listId ?? 'all', [['all', t('tasks.all')], ...data.lists.map((l): [string, string] => [l.id, l.name]), ['none', t('tasks.filters.noList')]], (v) => setFilter({ ...filter, listId: v === 'all' ? null : v }))}
      {data.tags.length > 0 && pills(t('tasks.filters.tag'), filter.tag ?? '', [['', t('tasks.all')], ...data.tags.map((x): [string, string] => [x, `#${x}`])], (v) => setFilter({ ...filter, tag: v || null }))}
      <Button
        icon={<Settings2 className="h-5 w-5" aria-hidden />}
        onClick={() => {
          setFiltersOpen(false);
          setConfigOpen(true);
        }}
      >
        {t('tasks.config.title')}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-violet/10 text-violet">
            <ListTodo className="h-7 w-7" aria-hidden />
          </div>
        }
        title={t('modules.tasks')}
        description={t('moduleSummary.tasks')}
        actions={
          <>
            {data.trash.length > 0 && <IconButton label={t('tasks.trashButton')} icon={<Trash2 className="h-5 w-5" />} onClick={() => setTrashOpen(true)} />}
            <Button variant="primary" size="sm" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => editor.newTask({ listId: filter.listId && filter.listId !== 'none' ? filter.listId : null })}>
              {t('tasks.newTask')}
            </Button>
          </>
        }
      />

      {/* Criação rápida. No celular, o cartão do topo já tem esse campo. */}
      <div className="hidden flex-col gap-2 rounded-2xl bg-surface p-2 shadow-soft ring-1 ring-line/70 xl:flex xl:flex-row xl:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
          <Plus className="h-5 w-5 shrink-0 text-accent" aria-hidden />
          <input
            ref={quickRef}
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void addQuick();
            }}
            maxLength={300}
            aria-label={t('tasks.quickAddPlaceholder')}
            placeholder={t('tasks.quickAddPlaceholder')}
            className="h-11 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-fg placeholder:text-subtle focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 px-1" role="group" aria-label={t('tasks.quickAddDate')}>
          {(['today', 'tomorrow'] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={quickDue === d}
              onClick={() => setQuickDue((v) => (v === d ? '' : d))}
              className={cn('h-9 rounded-lg px-3 text-sm font-medium ring-1 transition', quickDue === d ? 'bg-accent/15 text-accent ring-accent/40' : 'text-muted ring-line hover:text-fg')}
            >
              {t(`tasks.due.${d}`)}
            </button>
          ))}
        </div>
      </div>

      {!nothing && (
          <div className="flex items-center gap-2">
            <div role="tablist" aria-label={t('modules.tasks')} className="grid flex-1 grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
              {(['open', 'done'] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-11 rounded-xl text-sm font-semibold transition', tab === k ? 'bg-surface text-fg shadow-soft' : 'text-muted')}>
                  {t(`tasks.tabs.${k}`)} <span className="ml-1 tabular text-muted">{k === 'open' ? left : done.length}</span>
                </button>
              ))}
            </div>
            <span className="relative">
              <IconButton label={t('tasks.organize')} icon={<SlidersHorizontal className="h-5 w-5" />} onClick={() => setFiltersOpen(true)} />
              {filtered && <span className="pointer-events-none absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent" aria-hidden />}
            </span>
          </div>
      )}
        <Dialog
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          closeLabel={t('common.close')}
          title={t('tasks.organize')}
          footer={
            <>
              {filtered && <Button onClick={() => setFilter(EMPTY_FILTER)}>{t('tasks.filters.clear')}</Button>}
              <Button variant="primary" className="flex-1" onClick={() => setFiltersOpen(false)}>
                {t('common.done')}
              </Button>
            </>
          }
        >
          {sheet}
        </Dialog>

      <Surface padded={false} className="p-2 sm:p-3">
        {data.loading ? (
          <LoadingState label={t('common.loading')} lines={4} />
        ) : tab === 'done' ? (
          done.length ? <DoneView tasks={done} onOpen={editor.openTask} onToggle={actions.toggle} /> : <EmptyState icon={<ListTodo className="h-6 w-6" aria-hidden />} title={filtered ? t('tasks.empty.filtered') : t('tasks.noneDone')} />
        ) : visible.length === 0 && view !== 'calendar' && view !== 'board' ? (
          <EmptyState
            icon={<ListTodo className="h-6 w-6" aria-hidden />}
            title={filtered ? t('tasks.empty.filtered') : t('tasks.empty.title')}
            body={filtered ? undefined : t('tasks.empty.body')}
            action={
              filtered ? (
                <Button size="sm" onClick={() => setFilter(EMPTY_FILTER)}>
                  {t('tasks.filters.clear')}
                </Button>
              ) : undefined
            }
          />
        ) : view === 'list' ? (
          <ListView tasks={visible} data={data} onOpen={editor.openTask} onToggle={actions.toggle} onNew={(d) => editor.newTask(d)} />
        ) : view === 'board' ? (
          <BoardView tasks={visible} data={data} onOpen={editor.openTask} onToggle={actions.toggle} onNew={(d) => editor.newTask(d)} showClosed={filter.showClosed} />
        ) : view === 'calendar' ? (
          <CalendarView tasks={visible} data={data} onOpen={editor.openTask} onToggle={actions.toggle} onNew={(d) => editor.newTask(d)} />
        ) : (
          <>
            <GroupedView
              groups={view === 'priority' ? g.priority() : view === 'due' ? g.due().map((x) => (x.key === 'overdue' ? { ...x, action: { label: t('tasks.toToday'), run: () => void toToday(x.tasks) } } : x)) : view === 'project' ? g.project() : g.category()}
              data={data}
              onOpen={editor.openTask}
              onToggle={actions.toggle}
            />
          </>
        )}
      </Surface>

      <TrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} data={data} />
      <TasksConfigDialog open={configOpen} onClose={() => setConfigOpen(false)} data={data} />
      {actions.dialogs}
    </div>
  );
}
