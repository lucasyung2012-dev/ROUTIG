import Dexie from 'dexie';
import { getDb, touch, touchById } from './db';
import { leavePurged } from './purged';
import { toDateKey, todayKey } from '@/domain/dates';
import { newId, nowIso } from '@/domain/ids';
import type { ChangeEntry } from '@/domain/entity';
import {
  anchorFor,
  defaultTasksConfig,
  firstStatusOfKind,
  isClosedKind,
  movedTurn,
  nextTurn,
  normalizeTags,
  STATUS_KINDS,
  statusKind,
  taskInputSchema,
  wouldCreateCycle,
  type Recurrence,
  type Task,
  type TaskInput,
  type TaskList,
  type TasksConfig,
  type TaskStatus,
} from '@/domain/tasks';

const CONFIG_KEY = 'tasks.config';
const ENTITY = 'task';

/** Erro de regra de negócio, com código para a interface traduzir. */
export class TaskRuleError extends Error {
  constructor(public code: 'dependency_cycle' | 'dependency_missing' | 'not_found' | 'status_in_use' | 'status_missing' | 'invalid') {
    super(code);
  }
}

/* ---------- Configuração (status e categorias) ---------- */

export async function loadTasksConfig(): Promise<TasksConfig> {
  const rec = await getDb().kv.get(CONFIG_KEY);
  return migrateTasksConfig(rec?.value);
}

export function migrateTasksConfig(raw: unknown): TasksConfig {
  const base = defaultTasksConfig();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<TasksConfig>;
  const statuses = Array.isArray(r.statuses)
    ? r.statuses.filter(
        (s): s is TaskStatus =>
          !!s && typeof s.id === 'string' && typeof s.name === 'string' && (STATUS_KINDS as readonly string[]).includes(s.kind),
      )
    : [];
  // Os status de fábrica sempre existem (podem ser renomeados, não apagados).
  for (const b of base.statuses) if (!statuses.some((s) => s.id === b.id)) statuses.push(b);
  const categories = Array.isArray(r.categories) ? [...new Set(r.categories.filter((c): c is string => typeof c === 'string' && c.trim() !== ''))] : [];
  return { statuses, categories };
}

export async function saveTasksConfig(config: TasksConfig): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, db.changelog, async () => {
    const at = nowIso();
    await db.kv.put({ key: CONFIG_KEY, value: config, updatedAt: at });
    await db.changelog.add({ at, entityType: 'tasks.config', entityId: CONFIG_KEY, action: 'update' });
  });
}

export async function addStatus(name: string, kind: TaskStatus['kind']): Promise<TaskStatus> {
  const config = await loadTasksConfig();
  const status: TaskStatus = { id: newId('st'), name: name.trim().slice(0, 40), kind, builtin: false };
  if (!status.name) throw new TaskRuleError('invalid');
  await saveTasksConfig({ ...config, statuses: [...config.statuses, status] });
  return status;
}

export async function renameStatus(id: string, name: string): Promise<void> {
  const config = await loadTasksConfig();
  if (!config.statuses.some((s) => s.id === id)) throw new TaskRuleError('status_missing');
  await saveTasksConfig({ ...config, statuses: config.statuses.map((s) => (s.id === id ? { ...s, name: name.trim().slice(0, 40) } : s)) });
}

/** Só status criados pelo usuário e sem tarefas podem ser removidos. */
export async function removeStatus(id: string): Promise<void> {
  const config = await loadTasksConfig();
  const status = config.statuses.find((s) => s.id === id);
  if (!status || status.builtin) throw new TaskRuleError('status_missing');
  const used = await getDb().tasks.where('statusId').equals(id).count();
  if (used > 0) throw new TaskRuleError('status_in_use');
  await saveTasksConfig({ ...config, statuses: config.statuses.filter((s) => s.id !== id) });
}

export async function addCategory(name: string): Promise<void> {
  const config = await loadTasksConfig();
  const clean = name.trim().slice(0, 60);
  if (!clean || config.categories.includes(clean)) return;
  await saveTasksConfig({ ...config, categories: [...config.categories, clean] });
}

/* ---------- Listas ---------- */

export async function createList(name: string, color: string): Promise<TaskList> {
  const db = getDb();
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new TaskRuleError('invalid');
  const count = await db.taskLists.count();
  const list: TaskList = { id: newId('list'), name: clean, color, order: count, createdAt: nowIso() };
  await db.transaction('rw', db.taskLists, db.changelog, async () => {
    await db.taskLists.add(list);
    await log({ entityType: 'taskList', entityId: list.id, action: 'create' });
  });
  return list;
}

export async function updateList(id: string, patch: Partial<Pick<TaskList, 'name' | 'color'>>): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.taskLists, db.changelog, async () => {
    await db.taskLists.where('id').equals(id).modify((l) => {
      Object.assign(l, patch, patch.name !== undefined ? { name: patch.name.trim().slice(0, 60) } : {});
      touch(l);
    });
    await log({ entityType: 'taskList', entityId: id, action: 'update', fields: Object.keys(patch) });
  });
}

/** Remove a lista; as tarefas dela continuam existindo, sem lista. */
export async function deleteList(id: string): Promise<number> {
  const db = getDb();
  return db.transaction('rw', db.taskLists, db.tasks, db.kv, db.changelog, async () => {
    const at = nowIso();
    await leavePurged([['taskLists', id]]);
    const affected = await db.tasks
      .where('listId')
      .equals(id)
      .modify((t) => {
        t.listId = null;
        touch(t, at);
      });
    await db.taskLists.delete(id);
    await log({ entityType: 'taskList', entityId: id, action: 'purge', note: String(affected) });
    return affected;
  });
}

/* ---------- Tarefas ---------- */

async function log(entry: Omit<ChangeEntry, 'at' | 'seq'>): Promise<void> {
  await getDb().changelog.add({ at: nowIso(), ...entry });
}

function clean(input: TaskInput): TaskInput {
  const parsed = taskInputSchema.safeParse({ ...input, tags: normalizeTags(input.tags) });
  if (!parsed.success) throw new TaskRuleError('invalid');
  return parsed.data;
}

/** Série por semana, mês ou ano guarda o dia escolhido: adiar uma vez não muda as próximas. */
function anchored(r: Recurrence | null, anchor: string | undefined): Recurrence | null {
  if (!r) return null;
  const { anchor: _, turn: _t, ...rest } = r;
  return anchor && r.freq !== 'daily' ? { ...rest, anchor } : rest;
}
const sameRule = (a: Recurrence, b: Recurrence) => a.freq === b.freq && a.interval === b.interval && [...a.weekdays].sort().join() === [...b.weekdays].sort().join();

async function checkDependencies(taskId: string, dependsOn: string[]): Promise<void> {
  if (dependsOn.length === 0) return;
  const all = await getDb().tasks.toArray();
  const byId = new Map(all.map((t) => [t.id, t]));
  for (const dep of dependsOn) {
    if (!byId.has(dep)) throw new TaskRuleError('dependency_missing');
    if (wouldCreateCycle(taskId, dep, byId)) throw new TaskRuleError('dependency_cycle');
  }
}

export async function createTask(input: TaskInput): Promise<Task> {
  const db = getDb();
  const data = clean(input);
  const id = newId('task');
  await checkDependencies(id, data.dependsOn);
  const at = nowIso();
  const config = await loadTasksConfig();
  const task: Task = {
    ...data,
    recurrence: anchored(data.recurrence && { ...data.recurrence, monday: true }, data.recurrence ? anchorFor(data.dueDate, data.recurrence) : undefined),
    id,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    rev: 1,
    occurrences: [],
    completedAt: isClosedKind(statusKind(config, data.statusId)) ? at : null,
    order: Date.now(),
  };
  await db.transaction('rw', db.tasks, db.changelog, async () => {
    await db.tasks.add(task);
    await log({ entityType: ENTITY, entityId: id, action: 'create' });
  });
  return task;
}

/** "Só hoje" acabou: a próxima vez volta para a hora de sempre. */
const usualTime = (t: Pick<Task, 'once'>) => (t.once ? { dueTime: t.once.time, once: null } : {});

export interface UpdateResult {
  task: Task;
  /** Preenchido quando uma ocorrência de tarefa recorrente foi concluída. */
  completedOccurrence?: { date: string; next: string | null };
}

/** O mesmo pedido, feito de novo antes de o primeiro terminar (toque repetido com o banco ocupado), é um só. */
const busy = new Map<string, Promise<UpdateResult>>();
function once(key: string, run: () => Promise<UpdateResult>): Promise<UpdateResult> {
  // Dentro de outra gravação, cada pedido segue o dela.
  if (Dexie.currentTransaction) return run();
  const open = busy.get(key);
  if (open) return open;
  const mine = run().finally(() => busy.delete(key));
  busy.set(key, mine);
  return mine;
}
/** A vez pedida já foi feita ou pulada: nada muda, e a resposta é a daquela hora. Só adiada, ela é a vez de agora. */
const passed = (t: Task, turn: string | null | undefined): UpdateResult | null =>
  turn === undefined || turn === null || !t.recurrence || t.dueDate === turn || !t.occurrences?.some((o) => o.date === turn) ? null : { task: t, completedOccurrence: { date: turn, next: t.dueDate } };

/**
 * Altera uma tarefa. Se ela for recorrente e for marcada como concluída,
 * registra a ocorrência e avança o prazo para a próxima data da série.
 */
export function updateTask(id: string, patch: Partial<TaskInput>): Promise<UpdateResult> {
  return patch.statusId === undefined ? change(id, patch) : once(`${id}:${JSON.stringify(patch)}`, () => change(id, patch));
}
/** `turn`: o dia da vez que a pessoa viu. Se ela já foi feita ou pulada, não conclui a próxima. */
async function change(id: string, patch: Partial<TaskInput>, turn?: string | null): Promise<UpdateResult> {
  const db = getDb();
  const config = await loadTasksConfig();
  return db.transaction('rw', db.tasks, db.changelog, async () => {
    const current = await db.tasks.get(id);
    if (!current) throw new TaskRuleError('not_found');
    const gone = passed(current, turn);
    if (gone) return gone;
    const data = clean({ ...pickInput(current), ...patch });
    if (patch.dependsOn) await checkDependencies(id, data.dependsOn);
    // Hora nova escolhida no formulário vale sempre: deixa de ser "só desta vez".
    if (data.once && patch.once === undefined && (data.dueTime !== current.dueTime || !data.recurrence)) data.once = null;

    if (data.recurrence && data.dueDate) {
      const old = current.recurrence;
      const keep = old?.anchor ?? (old && old.freq !== 'daily' ? (current.dueDate ?? undefined) : undefined);
      const moved = data.dueDate !== current.dueDate;
      // Só o dia mudou (fechar o dia, outro horário): a série fica onde estava. Pelo formulário, a repetição
      // vem junto: dia ou regra novos recomeçam a série, a não ser que o dia já fosse dela.
      const anchor = !patch.recurrence && current.dueDate ? keep : !old || !sameRule(old, data.recurrence) ? data.dueDate : moved ? anchorFor(data.dueDate, { ...data.recurrence, anchor: keep }) : keep;
      const now = anchored(data.recurrence, anchor)!;
      // Pelo formulário, dia ou regra novos já são a vez certa. Senão, lembra de que dia era esta vez.
      const same = current.dueDate && old && (!patch.recurrence || (!moved && sameRule(old, data.recurrence)));
      data.recurrence = same ? movedTurn({ ...now, ...(old.turn ? { turn: old.turn } : {}) }, current.dueDate!, data.dueDate) : now;
    }

    const wasClosed = isClosedKind(statusKind(config, current.statusId));
    const nowKind = statusKind(config, data.statusId);
    const at = nowIso();
    let next: Task = { ...current, ...data, updatedAt: at, rev: current.rev + 1 };
    let completedOccurrence: UpdateResult['completedOccurrence'];
    // Já era para hoje (ou antes) e foi para a frente: conta como adiada. Voltar atrás desconta.
    if (!current.recurrence && current.dueDate && next.dueDate && next.dueDate !== current.dueDate) {
      const now = todayKey();
      if (next.dueDate > current.dueDate && current.dueDate <= now) next.moved = (current.moved ?? 0) + 1;
      else if (next.dueDate < current.dueDate && next.dueDate <= now && current.moved) next.moved = current.moved - 1;
    }

    if (nowKind === 'done' && !wasClosed && next.recurrence && next.dueDate) {
      const date = next.dueDate;
      const following = nextTurn(date, next.recurrence);
      const { turn, ...rule } = next.recurrence;
      next.occurrences = [...current.occurrences, { date, completedAt: at, kind: 'done' as const, ...(turn ? { turn: turn.from } : {}) }].slice(-200);
      if (following) {
        next = { ...next, recurrence: rule, dueDate: following, ...usualTime(next), statusId: firstStatusOfKind(config, 'open'), completedAt: null };
      } else {
        next.completedAt = at;
      }
      completedOccurrence = { date, next: following };
      await log({ entityType: ENTITY, entityId: id, action: 'complete', note: date });
    } else if (isClosedKind(nowKind) && !wasClosed) {
      next.completedAt = at;
    } else if (!isClosedKind(nowKind) && wasClosed) {
      next.completedAt = null;
    }

    // Campo ausente em tarefas antigas (ex.: subjectId) vale o mesmo que vazio: não conta como mudança.
    const fields = (Object.keys(data) as (keyof TaskInput)[]).filter((k) => JSON.stringify(current[k] ?? null) !== JSON.stringify(data[k] ?? null));
    await db.tasks.put(next);
    if (fields.length && !completedOccurrence) await log({ entityType: ENTITY, entityId: id, action: 'update', fields });
    return { task: next, completedOccurrence };
  });
}

/**
 * Marca como concluída (ou reabre, se já estiver fechada). Na que se repete, `turn` é o dia da vez que a
 * pessoa viu na tela: pedir duas vezes a mesma vez conclui uma só.
 */
export function toggleDone(id: string, turn?: string | null): Promise<UpdateResult> {
  return once(`done:${id}`, () => toggle(id, turn));
}
async function toggle(id: string, turn?: string | null): Promise<UpdateResult> {
  const config = await loadTasksConfig();
  const task = await getDb().tasks.get(id);
  if (!task) throw new TaskRuleError('not_found');
  const closed = isClosedKind(statusKind(config, task.statusId));
  return change(id, { statusId: firstStatusOfKind(config, closed ? 'open' : 'done') }, closed ? undefined : (turn ?? task.dueDate));
}

/**
 * Desmarca a vez de uma tarefa que se repete feita em `day`: ela sai do histórico e, se foi a última,
 * a tarefa volta para aquele dia. A hora trocada "só desta vez" já se perdeu: vale a de sempre.
 */
export async function undoOccurrence(id: string, day: string): Promise<void> {
  const db = getDb();
  const config = await loadTasksConfig();
  await db.transaction('rw', db.tasks, db.changelog, async () => {
    const t = await db.tasks.get(id);
    const all = t?.occurrences ?? [];
    const i = all.map((o) => o.kind === 'done' && toDateKey(new Date(o.completedAt)) === day).lastIndexOf(true);
    if (!t || i < 0) return;
    const last = i === all.length - 1;
    await db.tasks.put({
      ...t,
      occurrences: all.filter((_, k) => k !== i),
      ...(last && t.recurrence && all[i]!.turn ? { recurrence: { ...t.recurrence, turn: { from: all[i]!.turn!, to: all[i]!.date } } } : {}),
      ...(last ? { dueDate: all[i]!.date, completedAt: null, ...(isClosedKind(statusKind(config, t.statusId)) ? { statusId: firstStatusOfKind(config, 'open') } : {}) } : {}),
      updatedAt: nowIso(),
      rev: t.rev + 1,
    });
    await log({ entityType: ENTITY, entityId: id, action: 'update', fields: ['occurrences'], note: all[i]!.date });
  });
}

/** Pula a ocorrência atual de uma tarefa recorrente (vira exceção da série). `turn` como em `toggleDone`. */
export function skipOccurrence(id: string, turn?: string | null): Promise<UpdateResult> {
  return once(`skip:${id}`, () => skip(id, turn));
}
async function skip(id: string, turn?: string | null): Promise<UpdateResult> {
  const db = getDb();
  return db.transaction('rw', db.tasks, db.changelog, async () => {
    const task = await db.tasks.get(id);
    if (!task?.recurrence || !task.dueDate) throw new TaskRuleError('invalid');
    const gone = passed(task, turn);
    if (gone) return gone;
    const date = task.dueDate;
    // Tarefa de antes da âncora: o dia pulado passa a ser o dia da série (senão o 31 vira 28 para sempre).
    const recurrence = anchored({ ...task.recurrence, exceptions: [...new Set([...task.recurrence.exceptions, date])] }, task.recurrence.anchor ?? date)!;
    const following = nextTurn(date, { ...recurrence, ...(task.recurrence.turn ? { turn: task.recurrence.turn } : {}) });
    const at = nowIso();
    const next: Task = {
      ...task,
      recurrence,
      dueDate: following ?? date,
      ...(following ? usualTime(task) : {}),
      occurrences: [...task.occurrences, { date, completedAt: at, kind: 'skipped' as const }].slice(-200),
      updatedAt: at,
      rev: task.rev + 1,
    };
    await db.tasks.put(next);
    await log({ entityType: ENTITY, entityId: id, action: 'skip', note: date });
    return { task: next, completedOccurrence: { date, next: following } };
  });
}

/** Desfaz o "pular": a tarefa volta ao dia, à hora e à repetição que tinha, sem mexer no resto. */
export async function undoSkip(before: Task): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.tasks, db.changelog, async () => {
    const cur = await db.tasks.get(before.id);
    if (!cur) return;
    const i = cur.occurrences.map((o) => o.kind === 'skipped' && o.date === before.dueDate).lastIndexOf(true);
    const { recurrence, dueDate, dueTime, once } = before;
    await db.tasks.put({ ...cur, recurrence, dueDate, dueTime, ...(once !== undefined || cur.once ? { once: once ?? null } : {}), occurrences: cur.occurrences.filter((_, k) => k !== i), updatedAt: nowIso(), rev: cur.rev + 1 });
    await log({ entityType: ENTITY, entityId: before.id, action: 'update', fields: ['recurrence', 'dueDate'] });
  });
}

/** Manda para a Lixeira (junto com as subtarefas). Nada é apagado de verdade aqui. */
export async function softDeleteTask(id: string): Promise<number> {
  const db = getDb();
  return db.transaction('rw', db.tasks, db.changelog, async () => {
    const at = nowIso();
    const ids = await withDescendants(id);
    for (const tid of ids) {
      await touchById(db.tasks, tid, { deletedAt: at }, at);
      await log({ entityType: ENTITY, entityId: tid, action: 'delete' });
    }
    return ids.length;
  });
}

/** Restaura da Lixeira a tarefa e as subtarefas que saíram junto com ela. */
export async function restoreTask(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.tasks, db.changelog, async () => {
    const task = await db.tasks.get(id);
    if (!task?.deletedAt) return;
    const stamp = task.deletedAt;
    const at = nowIso();
    for (const tid of await withDescendants(id)) {
      const t = await db.tasks.get(tid);
      if (t?.deletedAt === stamp) {
        await touchById(db.tasks, tid, { deletedAt: null }, at);
        await log({ entityType: ENTITY, entityId: tid, action: 'restore' });
      }
    }
    // Se a mãe continua na Lixeira, a subtarefa restaurada vira tarefa solta.
    if (task.parentId) {
      const parent = await db.tasks.get(task.parentId);
      if (!parent || parent.deletedAt) await touchById(db.tasks, id, { parentId: null });
    }
  });
}

/** Exclusão definitiva (só pela Lixeira, com confirmação). Remove também das dependências. */
export async function purgeTask(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.tasks, db.changelog, async () => {
    const ids = await withDescendants(id);
    const gone = new Set(ids);
    await db.tasks.bulkDelete(ids);
    const dependents = await db.tasks.filter((t) => t.dependsOn.some((d) => gone.has(d))).toArray();
    for (const t of dependents) await touchById(db.tasks, t.id, { dependsOn: t.dependsOn.filter((d) => !gone.has(d)) });
    for (const tid of ids) await log({ entityType: ENTITY, entityId: tid, action: 'purge' });
  });
}

export async function taskHistory(id: string): Promise<ChangeEntry[]> {
  return getDb().changelog.where('[entityType+entityId]').equals([ENTITY, id]).reverse().sortBy('seq');
}

async function withDescendants(id: string): Promise<string[]> {
  const db = getDb();
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    const children = await db.tasks.where('parentId').equals(out[i]!).primaryKeys();
    for (const c of children) if (!out.includes(c)) out.push(c);
  }
  return out;
}

function pickInput(t: Task): TaskInput {
  return {
    title: t.title,
    description: t.description,
    notes: t.notes,
    statusId: t.statusId,
    priority: t.priority,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    ...(t.once ? { once: t.once } : {}),
    ...(t.minutes ? { minutes: t.minutes } : {}),
    listId: t.listId,
    category: t.category,
    tags: t.tags,
    parentId: t.parentId,
    checklist: t.checklist,
    attachments: t.attachments,
    projectId: t.projectId,
    goalId: t.goalId,
    subjectId: t.subjectId ?? null,
    originModule: t.originModule,
    recurrence: t.recurrence,
    dependsOn: t.dependsOn,
  };
}

/** A pessoa decidiu o que fazer com a que vivia sendo adiada: a conta recomeça. */
export async function forgetMoves(id: string): Promise<void> {
  const db = getDb();
  const t = await db.tasks.get(id);
  if (t) await db.tasks.put({ ...t, moved: 0, rev: t.rev + 1, updatedAt: nowIso() });
}
