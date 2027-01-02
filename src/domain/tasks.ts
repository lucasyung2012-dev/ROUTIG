import { z } from 'zod';
import type { BaseEntity } from './entity';
import { addDays, addMonths, addYears, diffDays, isBetween, parseDateKey, startOfWeek, weekday, type DateKey } from './dates';

/* ---------- Tipos ---------- */

export const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 };

/** Natureza do status: decide se a tarefa conta como aberta, feita ou fechada. */
export const STATUS_KINDS = ['open', 'active', 'waiting', 'done', 'cancelled', 'archived'] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export interface TaskStatus {
  id: string;
  /** Vazio nos status de fábrica: o nome vem da tradução. */
  name: string;
  kind: StatusKind;
  builtin: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  order: number;
  createdAt: string;
  /** Só depois da primeira mudança: é o que leva o nome novo ao outro aparelho. */
  updatedAt?: string;
  rev?: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskLinkAttachment {
  id: string;
  name: string;
  url: string;
}

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  /** Só para semanal: dias da semana (0 = domingo). Vazio = o mesmo dia do prazo. */
  weekdays: number[];
  /** Períodos sem ocorrências (férias, feriados, recesso). */
  pauses: Array<{ from: DateKey; to: DateKey; label: string }>;
  /** Ocorrências puladas uma a uma. */
  exceptions: DateKey[];
  /** Fim da série (inclusive). null = sem fim. */
  until: DateKey | null;
  /**
   * Dia escolhido para a série, quando a tarefa repete por semana, mês ou ano. O prazo pode mudar só
   * desta vez (fechar o dia) ou cair num mês curto; as próximas vezes saem daqui. Sem ele, saem do prazo.
   */
  anchor?: DateKey;
  /**
   * A vez que foi mudada de dia só desta vez: `from` é o dia dela na série, `to` o prazo posto no lugar.
   * Feita antes do dia, a próxima conta a partir de `from`. Só vale enquanto o prazo for `to`.
   */
  turn?: { from: DateKey; to: DateKey };
  /**
   * "A cada N semanas" conta a semana de segunda a domingo. Só nas séries criadas depois da versão 27:
   * as de antes contam de domingo a sábado, senão as datas e o que foi anotado em cada uma se soltam.
   */
  monday?: true;
}

export interface Occurrence {
  date: DateKey;
  completedAt: string;
  kind: 'done' | 'skipped';
  /** O dia dela na série, quando foi feita em outro. */
  turn?: DateKey;
}

export interface Task extends BaseEntity {
  title: string;
  description: string;
  notes: string;
  statusId: string;
  priority: Priority;
  dueDate: DateKey | null;
  dueTime: string | null;
  listId: string | null;
  category: string;
  tags: string[];
  /** Subtarefa: aponta para a tarefa mãe (a subtarefa é uma tarefa completa). */
  parentId: string | null;
  checklist: ChecklistItem[];
  attachments: TaskLinkAttachment[];
  projectId: string | null;
  goalId: string | null;
  /** Disciplina da Academy (atividade escolar), quando houver. */
  subjectId?: string | null;
  /** Módulo em que a tarefa nasceu (tasks, projects, academy…). */
  originModule: string;
  recurrence: Recurrence | null;
  /** A hora de agora vale só para esta vez; ao fazer ou pular, volta esta. */
  once?: { time: string | null } | null;
  /** Quanto leva, quando a pessoa disse. */
  minutes?: number | null;
  /** Quantas vezes o dia dela foi empurrado para a frente. */
  moved?: number;
  occurrences: Occurrence[];
  dependsOn: string[];
  completedAt: string | null;
  order: number;
}

export const DEFAULT_STATUSES: TaskStatus[] = [
  { id: 'todo', name: '', kind: 'open', builtin: true },
  { id: 'doing', name: '', kind: 'active', builtin: true },
  { id: 'waiting', name: '', kind: 'waiting', builtin: true },
  { id: 'done', name: '', kind: 'done', builtin: true },
  { id: 'cancelled', name: '', kind: 'cancelled', builtin: true },
  { id: 'archived', name: '', kind: 'archived', builtin: true },
];

export interface TasksConfig {
  statuses: TaskStatus[];
  categories: string[];
}

export function defaultTasksConfig(): TasksConfig {
  return { statuses: DEFAULT_STATUSES.map((s) => ({ ...s })), categories: [] };
}

/* ---------- Validação ---------- */

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const recurrenceSchema = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(365),
  weekdays: z.array(z.number().int().min(0).max(6)),
  pauses: z.array(z.object({ from: dateKey, to: dateKey, label: z.string().max(80) })).refine((ps) => ps.every((p) => p.from <= p.to), 'pause_range'),
  exceptions: z.array(dateKey),
  until: dateKey.nullable(),
  anchor: dateKey.optional(),
  turn: z.object({ from: dateKey, to: dateKey }).optional(),
  monday: z.literal(true).optional(),
});

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'title_required').max(300),
  description: z.string().max(20_000),
  notes: z.string().max(20_000),
  statusId: z.string().min(1),
  priority: z.enum(PRIORITIES),
  dueDate: dateKey.nullable(),
  dueTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  listId: z.string().nullable(),
  category: z.string().max(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(30),
  parentId: z.string().nullable(),
  checklist: z.array(z.object({ id: z.string(), text: z.string().max(500), done: z.boolean() })).max(200),
  attachments: z.array(z.object({ id: z.string(), name: z.string().max(200), url: z.string().url() })).max(50),
  projectId: z.string().nullable(),
  goalId: z.string().nullable(),
  subjectId: z.string().nullable().optional(),
  originModule: z.string(),
  recurrence: recurrenceSchema.nullable(),
  once: z.object({ time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable() }).nullable().optional(),
  minutes: z.number().int().min(1).max(600).nullable().optional(),
  dependsOn: z.array(z.string()),
});

export type TaskInput = z.infer<typeof taskInputSchema>;

export function emptyTaskInput(overrides: Partial<TaskInput> = {}): TaskInput {
  return {
    title: '',
    description: '',
    notes: '',
    statusId: 'todo',
    priority: 'none',
    dueDate: null,
    dueTime: null,
    listId: null,
    category: '',
    tags: [],
    parentId: null,
    checklist: [],
    attachments: [],
    projectId: null,
    goalId: null,
    originModule: 'tasks',
    recurrence: null,
    dependsOn: [],
    ...overrides,
  };
}

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase();
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out;
}

/* ---------- Status ---------- */

export function statusKind(config: TasksConfig, statusId: string): StatusKind {
  return config.statuses.find((s) => s.id === statusId)?.kind ?? 'open';
}

/** Feita, cancelada ou arquivada: sai das listas de pendências. */
/** Cada conclusão da tarefa (ISO): a atual e as ocorrências feitas de uma recorrente, sem contar a mesma duas vezes. */
export function completionTimes(task: Pick<Task, 'completedAt' | 'occurrences'>): string[] {
  const times = new Set((task.occurrences ?? []).filter((o) => o.kind === 'done').map((o) => o.completedAt));
  if (task.completedAt) times.add(task.completedAt);
  return [...times];
}

export function isClosedKind(kind: StatusKind): boolean {
  return kind === 'done' || kind === 'cancelled' || kind === 'archived';
}

export function firstStatusOfKind(config: TasksConfig, kind: StatusKind): string {
  return config.statuses.find((s) => s.kind === kind)?.id ?? (kind === 'done' ? 'done' : 'todo');
}

/* ---------- Recorrência ---------- */

export function isPaused(date: DateKey, r: Recurrence): boolean {
  return r.pauses.some((p) => isBetween(date, p.from, p.to));
}

/**
 * Próxima data da série depois de `from`, pulando exceções e pausas.
 * Retorna null quando a série termina (`until`) ou não há próxima data.
 */
export function nextOccurrence(from: DateKey, r: Recurrence, anchor: DateKey = from): DateKey | null {
  const interval = Math.max(1, r.interval);
  const anchorDate = parseDateKey(anchor);
  let candidate = from;

  for (let guard = 0; guard < 2000; guard++) {
    candidate = step(candidate);
    if (r.until && candidate > r.until) return null;
    if (r.exceptions.includes(candidate) || isPaused(candidate, r)) continue;
    return candidate;
  }
  return null;

  function firstAfter(d: DateKey, gap: number, at: (n: number) => DateKey): DateKey {
    let n = Math.floor(gap / interval) * interval;
    while (at(n) <= d) n += interval;
    return at(n);
  }

  function step(d: DateKey): DateKey {
    switch (r.freq) {
      case 'daily':
        return addDays(d, interval);
      case 'weekly': {
        const days = r.weekdays.length ? [...r.weekdays].sort((a, b) => a - b) : [weekday(anchor)];
        const first = r.monday ? 1 : 0;
        let next = addDays(d, 1);
        for (let i = 0; i < 7 * interval + 7; i++) {
          const weeks = Math.floor(diffDays(startOfWeek(next, first), startOfWeek(anchor, first)) / 7);
          if (days.includes(weekday(next)) && weeks % interval === 0) return next;
          next = addDays(next, 1);
        }
        return next;
      }
      // Conta a partir da âncora: `d` pode ser um prazo adiado, fora da série.
      case 'monthly':
        return firstAfter(d, 12 * (+d.slice(0, 4) - +anchor.slice(0, 4)) + (+d.slice(5, 7) - +anchor.slice(5, 7)), (n) => addMonths(anchor, n, anchorDate.getDate()));
      case 'yearly':
        return firstAfter(d, +d.slice(0, 4) - +anchor.slice(0, 4), (n) => addYears(anchor, n, { month: anchorDate.getMonth(), day: anchorDate.getDate() }));
    }
  }
}

/** Repetição nova, com a semana de segunda a domingo. */
export const newRecurrence = (freq: Recurrence['freq']): Recurrence => ({ freq, interval: 1, weekdays: [], pauses: [], exceptions: [], until: null, monday: true });

/** `day` é um dia da série? Não olha exceções, pausas nem o fim. */
export function inSeries(day: DateKey, r: Recurrence, start: DateKey): boolean {
  if (day < start) return false;
  if (r.freq === 'daily') return diffDays(day, start) % Math.max(1, r.interval) === 0;
  return day === start || nextOccurrence(addDays(day, -1), { ...r, pauses: [], exceptions: [], until: null }, start) === day;
}

/** O dia desta vez na série, se o prazo foi mudado só desta vez; senão, o próprio prazo. */
const turnOf = (dueDate: DateKey, r: Recurrence): DateKey => (r.freq !== 'daily' && r.turn?.to === dueDate ? r.turn.from : dueDate);

/** A próxima vez depois desta. Feita antes do dia, não volta para a mesma vez. */
export function nextTurn(dueDate: DateKey, r: Recurrence): DateKey | null {
  const from = turnOf(dueDate, r);
  return nextOccurrence(from > dueDate ? from : dueDate, r, anchorFor(dueDate, r));
}

/** A repetição depois de mudar só o prazo: lembra de que dia era esta vez. */
export function movedTurn(r: Recurrence, was: DateKey, dueDate: DateKey): Recurrence {
  const { turn: _, ...rest } = r;
  const from = turnOf(was, r);
  return r.freq === 'daily' || from === dueDate ? rest : { ...rest, turn: { from, to: dueDate } };
}

/** A âncora que vale com este prazo: a guardada, se o prazo ainda é um dia da série; senão, o próprio prazo. */
export function anchorFor(dueDate: DateKey | null, r: Recurrence): DateKey | undefined {
  if (!dueDate || r.freq === 'daily') return undefined;
  if (r.turn?.to === dueDate) return r.anchor ?? r.turn.from;
  return r.anchor && nextOccurrence(addDays(dueDate, -1), { ...r, pauses: [], exceptions: [], until: null }, r.anchor) === dueDate ? r.anchor : dueDate;
}

/** As próximas `count` datas da série a partir do prazo atual (inclusive). */
export function upcomingOccurrences(task: Pick<Task, 'dueDate' | 'recurrence'>, count: number): DateKey[] {
  if (!task.dueDate || !task.recurrence) return task.dueDate ? [task.dueDate] : [];
  const out: DateKey[] = [task.dueDate];
  let cur: DateKey | null = task.dueDate;
  while (out.length < count && cur) {
    cur = cur === task.dueDate ? nextTurn(cur, task.recurrence) : nextOccurrence(cur, task.recurrence, anchorFor(task.dueDate, task.recurrence));
    if (cur) out.push(cur);
  }
  return out;
}

/* ---------- Dependências ---------- */

/** Tarefas das quais esta depende e que ainda não terminaram. */
export function blockers(task: Task, byId: Map<string, Task>, config: TasksConfig): Task[] {
  return task.dependsOn
    .map((id) => byId.get(id))
    .filter((t): t is Task => !!t && !t.deletedAt && !isClosedKind(statusKind(config, t.statusId)));
}

/** Ligar `taskId` → `dependencyId` criaria um ciclo (A depende de B que depende de A)? */
export function wouldCreateCycle(taskId: string, dependencyId: string, byId: Map<string, Task>): boolean {
  if (taskId === dependencyId) return true;
  const stack = [dependencyId];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const dep of byId.get(id)?.dependsOn ?? []) stack.push(dep);
  }
  return false;
}

/* ---------- Agrupamentos ---------- */

export type DueBucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';
export const DUE_BUCKETS: DueBucket[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'none'];

export function dueBucket(due: DateKey | null, today: DateKey): DueBucket {
  if (!due) return 'none';
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  if (due === addDays(today, 1)) return 'tomorrow';
  if (due <= addDays(today, 7)) return 'week';
  return 'later';
}

export function isOverdue(task: Task, today: DateKey, config: TasksConfig): boolean {
  return !!task.dueDate && task.dueDate < today && !isClosedKind(statusKind(config, task.statusId));
}

/** Ordem padrão: abertas primeiro, depois prazo, prioridade e ordem manual. */
export function compareTasks(config: TasksConfig) {
  return (a: Task, b: Task): number => {
    const ca = isClosedKind(statusKind(config, a.statusId)) ? 1 : 0;
    const cb = isClosedKind(statusKind(config, b.statusId)) ? 1 : 0;
    if (ca !== cb) return ca - cb;
    const da = a.dueDate ? `${a.dueDate}T${a.dueTime ?? '99:99'}` : '9999';
    const db = b.dueDate ? `${b.dueDate}T${b.dueTime ?? '99:99'}` : '9999';
    if (da !== db) return da < db ? -1 : 1;
    const pr = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (pr !== 0) return pr;
    return a.order - b.order || a.createdAt.localeCompare(b.createdAt);
  };
}

/* ---------- Filtros ---------- */

export interface TaskFilter {
  text: string;
  statusIds: string[];
  priorities: Priority[];
  listId: string | 'none' | null;
  tag: string | null;
  category: string | null;
  showClosed: boolean;
}

export const EMPTY_FILTER: TaskFilter = { text: '', statusIds: [], priorities: [], listId: null, tag: null, category: null, showClosed: false };

export function normalizeSearch(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function taskSearchText(t: Task): string {
  return normalizeSearch([t.title, t.description, t.notes, t.category, ...t.tags, ...t.checklist.map((c) => c.text)].join(' '));
}

export function matchesFilter(t: Task, f: TaskFilter, config: TasksConfig): boolean {
  if (t.deletedAt) return false;
  if (!f.showClosed && f.statusIds.length === 0 && isClosedKind(statusKind(config, t.statusId))) return false;
  if (f.statusIds.length && !f.statusIds.includes(t.statusId)) return false;
  if (f.priorities.length && !f.priorities.includes(t.priority)) return false;
  if (f.listId === 'none' && t.listId) return false;
  if (f.listId && f.listId !== 'none' && t.listId !== f.listId) return false;
  if (f.tag && !t.tags.includes(f.tag)) return false;
  if (f.category && t.category !== f.category) return false;
  if (f.text.trim()) {
    const words = normalizeSearch(f.text.trim()).split(/\s+/);
    const hay = taskSearchText(t);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Progresso do checklist e das subtarefas. Sem itens, não há porcentagem (Parte 19.5). */
export function checklistProgress(t: Task): { done: number; total: number } | null {
  if (t.checklist.length === 0) return null;
  return { done: t.checklist.filter((c) => c.done).length, total: t.checklist.length };
}
