import { usualMinutes as usualOf } from '@/domain/shelf';
import { loadPlan, weekFirst } from './planStore';
import { isWorkTitle, schoolWeek, type SchoolDay } from '@/domain/schoolWeek';
import { loadSteps, stepsOf } from './routineRepo';
import { getDb, touch } from './db';
import { newId, nowIso } from '@/domain/ids';
import type { ChangeEntry } from '@/domain/entity';
import { capitalizeFirst, addDays, diffDays, startOfWeek, toDateKey, todayKey, type DateKey, weekday } from '@/domain/dates';
import { coversDay, occurrencesInRange, toMinutes, type EventOccurrence } from '@/domain/events';
import { isOpenGoal, emptyGoalInput, type Goal, type GoalArea } from '@/domain/goals';
import { familyLogs, parentOf, waiting } from '@/domain/goalFamily';
import { goalsOf, habitsFedBy, sameThing, chaptersOf, goalFor } from '@/domain/habitLink';
import { defaultFrequency, emptyHabitInput, habitInputOf, scheduleAt, todayStatus, type Habit } from '@/domain/habits';
import { completionTimes, isClosedKind, statusKind, emptyTaskInput, type Recurrence, type Task } from '@/domain/tasks';
import { emptyEventInput } from '@/domain/events';
import { usualMinutes, buildDay, computeStreak, currentBook, chapterMark, dayMode, dayPart, isRouteOver, readMark, routeOf, shortName, usualPart, type DayMode, type DayPart, type GoalRoute, type RouteLog, type Stop, type Streak, stepIsDue } from '@/domain/route';
import { lightest, seasonLoad, SEASON_LOAD, type SeasonKind } from '@/domain/seasons';
import { iconFor, type RouteIcon } from '@/domain/routeIcons';
import { isExamTitle, studyFor, uniqueExams, type Exam } from '@/domain/study';
import type { QuickItem } from '@/domain/quickParse';
import { emptyAssessmentInput } from '@/domain/academy';
import { detectAssessmentType, matchSubject } from '@/domain/academyImport';
import { createAssessment, restoreAssessment, softDeleteAssessment } from './academyRepo';
import { isLastNight, isLateSleep, isSleep, isWake, nightAt, wakeOf } from '@/domain/night';
import { vacationEnd } from './quickKindsRepo';
import { createEvent, restoreEvent, softDeleteEvent, updateEvent, updateOccurrence } from './eventsRepo';
import { createGoal, linkGoal, refuseHabit, restoreGoal, setGoalParent, softDeleteGoal, toggleMilestone } from './goalsRepo';
import { bookTitleOf, linkBook, patchBook, trackChapters } from './libraryRepo';
import { shelfBook, shelfPatch, shelfStep } from '@/domain/shelf';
import { clearHabitDay, createHabit, restoreHabit, setHabitLog, softDeleteHabit, softDeleteHabitLog, updateHabit } from './habitsRepo';
import { createTask, loadTasksConfig, restoreTask, softDeleteTask, toggleDone, undoOccurrence, updateTask } from './tasksRepo';

async function log(entry: Omit<ChangeEntry, 'at' | 'seq'>): Promise<void> {
  await getDb().changelog.add({ at: nowIso(), ...entry });
}

/* ---------- Sequência ---------- */

/** Dias que contam: qualquer coisa feita em qualquer módulo (parada, tarefa, hábito, foco, estudo, treino, música). */
export async function countedDays(today: DateKey): Promise<Set<DateKey>> {
  const db = getDb();
  const from = addDays(today, -400);
  const days = new Set<DateKey>();
  const add = (rows: Array<{ date: DateKey; deletedAt: string | null }>) => rows.forEach((r) => !r.deletedAt && r.date <= today && days.add(r.date));
  const [route, tasks, habits, focus, study, langs, sports, practice] = await Promise.all([
    db.routeLogs.where('date').between(from, today, true, true).filter((l) => l.kind === 'done' && !isLateSleep(l.title, new Date(l.createdAt))).toArray(),
    db.tasks.filter((t) => !t.deletedAt).toArray(),
    db.habitLogs.where('date').between(from, today, true, true).filter((l) => l.value > 0).toArray(),
    db.focusSessions.where('date').between(from, today, true, true).filter((s) => s.actualMin > 0).toArray(),
    db.studySessions.filter((s) => s.date >= from && !!s.completedAt).toArray(),
    db.languageSessions.where('date').between(from, today, true, true).toArray(),
    db.sportActivities.where('date').between(from, today, true, true).toArray(),
    db.practiceSessions.filter((s) => s.date >= from).toArray(),
  ]);
  for (const i of await db.libraryItems.filter((x) => !x.deletedAt && !!x.readLog).toArray()) for (const [d, n] of Object.entries(i.readLog!)) if (n > 0 && d <= today && d >= from) days.add(d);
  [route, habits, focus, study, langs, sports, practice].forEach((r) => add(r as Array<{ date: DateKey; deletedAt: string | null }>));
  for (const t of tasks) for (const at of completionTimes(t)) if (at && !isLateSleep(t.title, new Date(at))) days.add(toDateKey(new Date(at)));
  return days;
}

export const loadStreak = async (today: DateKey, weekStartsOn: 0 | 1): Promise<Streak> => computeStreak(await countedDays(today), today, weekStartsOn);

/* ---------- Provas ---------- */

/** Provas a partir de um dia, venham do Calendar, do Tasks ou da Academy. */
export async function loadExams(from: DateKey): Promise<Exam[]> {
  const db = getDb();
  const [events, tasks, cfg, assessments, subjects] = await Promise.all([
    db.events.filter((e) => !e.deletedAt && !e.recurrence && e.start >= from && e.start === e.endDate && (e.categoryId === 'exam' || isExamTitle(e.title))).toArray(),
    db.tasks.filter((t) => !t.deletedAt && !t.recurrence && !!t.dueDate && t.dueDate >= from && isExamTitle(t.title)).toArray(),
    loadTasksConfig(),
    db.assessments.filter((a) => !a.deletedAt && !!a.date && a.date >= from && a.score === null && (a.type === 'test' || a.type === 'quiz' || isExamTitle(a.name))).toArray(),
    db.subjects.toArray(),
  ]);
  const day = (iso: string) => toDateKey(new Date(iso));
  return uniqueExams([
    ...events.map((e) => ({ key: `event:${e.id}`, title: e.title, date: e.start, since: day(e.createdAt) })),
    ...tasks.filter((t) => !isClosedKind(statusKind(cfg, t.statusId))).map((t) => ({ key: `task:${t.id}`, title: t.title, date: t.dueDate!, since: day(t.createdAt) })),
    ...assessments.map((a) => ({ key: `assess:${a.id}`, title: `${a.name} · ${subjects.find((s) => s.id === a.subjectId)?.name ?? ''}`, date: a.date!, since: day(a.createdAt), ...(a.topics ? { about: a.topics } : {}) })),
  ]).sort((a, b) => a.date.localeCompare(b.date));
}

/** A semana da escola: provas, entregas e a parte do estudo de cada dia. */
export async function loadSchoolWeek(today: DateKey): Promise<SchoolDay[]> {
  const db = getDb();
  const end = addDays(today, 6);
  const [exams, cfg, tasks, tests, subjects, events, studied] = await Promise.all([
    loadExams(today),
    loadTasksConfig(),
    db.tasks.filter((t) => !t.deletedAt && !!t.dueDate && t.dueDate >= today && t.dueDate <= end && !isExamTitle(t.title) && (!!t.subjectId || isWorkTitle(t.title))).toArray(),
    db.assessments.filter((a) => !a.deletedAt && a.score === null && !!a.date && a.date >= today && a.date <= end && a.type !== 'test' && a.type !== 'quiz' && !isExamTitle(a.name)).toArray(),
    db.subjects.toArray(),
    db.events.filter((e) => !e.deletedAt && !e.recurrence && e.start >= today && e.start <= end && e.categoryId !== 'exam' && !isExamTitle(e.title) && isWorkTitle(e.title)).toArray(),
    db.routeLogs.filter((l) => l.kind === 'done' && l.source === 'study' && !l.deletedAt && !!l.refId).toArray(),
  ]);
  const works = [
    ...tests.map((a) => ({ key: `assess:${a.id}`, title: [a.name, subjects.find((s) => s.id === a.subjectId)?.name].filter(Boolean).join(' · '), date: a.date! })),
    ...tasks.filter((t) => !isClosedKind(statusKind(cfg, t.statusId))).map((t) => ({ key: `task:${t.id}`, title: t.title, date: t.dueDate! })),
    ...events.map((e) => ({ key: `event:${e.id}`, title: e.title, date: e.start })),
  ];
  return schoolWeek(exams, works, studied.map((l) => ({ key: l.refId!, date: l.date })), today);
}

/* ---------- O dia ---------- */

export interface RouteDay {
  date: DateKey;
  mode: DayMode;
  /** A pessoa escolheu o tipo do dia (senão, foi o app). */
  chosen: boolean;
  stops: Stop[];
  /** Eventos de dia inteiro (férias, viagem, feriado). */
  tags: Array<{ id: string; title: string; categoryId: string; start: DateKey; end: DateKey }>;
  /** Existe algum objetivo em aberto. */
  hasGoals: boolean;
  /** Objetivos que não estão na rota agora: dá para pôr um a mais. */
  spare: SpareGoal[];
  /** Hábitos de hoje: ficam na fileira de bolinhas, fora da rota. */
  habits: DayHabit[];
  /** Em que parte do dia cada objetivo combina mais. */
  parts: ReadonlyMap<string, DayPart>;
  /** O dia abre em "Acordar": a hora, null se falta marcar, undefined se não aparece. */
  wake?: number | null;
  /** A que horas foi dormir. */
  bed: number | null;
}

export interface DayHabit {
  id: string;
  name: string;
  color: string;
  done: boolean;
  /** Quanto da meta já foi, de 0 a 1: "10 de 30 minutos". */
  part?: number;
  /** O objetivo de que ele faz parte, quando tem. */
  goalName: string | null;
  goalIcon: RouteIcon | null;
  /** Tem passos: aparece na rota, e não nas bolinhas. */
  routine?: true;
}

export interface SpareGoal {
  id: string;
  name: string;
  icon: RouteIcon;
  minutes: number;
  doneToday: boolean;
}

/* ---------- Paradas a mais ---------- */

const EXTRA_KEY = 'routeExtra';
/** O que ficou de hoje para amanhã: guardado à parte, para não mexer na rota de hoje. */
const NEXT_KEY = 'routeNext';
const readExtra = (raw: unknown, date: DateKey): string[] => {
  const r = raw as { date?: unknown; ids?: unknown } | undefined;
  return r?.date === date && Array.isArray(r.ids) ? r.ids.filter((x): x is string => typeof x === 'string') : [];
};
const readOrder = (raw: unknown, date: DateKey): string[] => {
  const r = raw as { date?: unknown; order?: unknown } | undefined;
  return r?.date === date && Array.isArray(r.order) ? r.order.filter((x): x is string => typeof x === 'string') : [];
};
/** "Kumon sete minutos" (`min`) e "depois vou ler" (`at`): o tempo e a hora, em minutos, só para hoje. */
const readMinutes = (raw: unknown, date: DateKey, what: 'min' | 'at' = 'min'): Record<string, number> => {
  const r = raw as { date?: unknown; min?: unknown; at?: unknown } | undefined;
  const v = r?.date === date ? r[what] : null;
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((x): x is [string, number] => typeof x[1] === 'number' && x[1] > 0 && x[1] <= 1440)) : {};
};
/** A ordem dita para o dia ("ler, depois violão"). O que for dito depois entra no fim. */
export async function setRouteOrder(date: DateKey, keys: string[]): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const cur = (await db.kv.get(EXTRA_KEY))?.value;
    const order = [...readOrder(cur, date).filter((k) => !keys.includes(k)), ...new Set(keys)];
    await db.kv.put({ key: EXTRA_KEY, value: { date, ids: readExtra(cur, date), order, min: readMinutes(cur, date), at: readMinutes(cur, date, 'at') }, updatedAt: nowIso() });
  });
}
/** Põe (ou tira) um objetivo a mais só neste dia. */
export async function setExtraStop(goalId: string, date: DateKey, on: boolean, minutes?: number, at?: number): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const next = (await db.kv.get(NEXT_KEY))?.value;
    if (!on && readExtra(next, date).includes(goalId)) await db.kv.put({ key: NEXT_KEY, value: { date, ids: readExtra(next, date).filter((x) => x !== goalId) }, updatedAt: nowIso() });
    const cur = (await db.kv.get(EXTRA_KEY))?.value;
    const ids = readExtra(cur, date).filter((x) => x !== goalId);
    const { [goalId]: _, ...hours } = readMinutes(cur, date, 'at');
    await db.kv.put({ key: EXTRA_KEY, value: { date, ids: on ? [...ids, goalId] : ids, order: readOrder(cur, date), min: { ...readMinutes(cur, date), ...(minutes ? { [goalId]: minutes } : {}) }, at: { ...hours, ...(on && at ? { [goalId]: at } : {}) } }, updatedAt: nowIso() });
  });
}

/** Fechando o dia: o objetivo que ficou entra na rota do dia seguinte. */
export async function setNextStop(goalId: string, date: DateKey, on: boolean): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    const ids = readExtra((await db.kv.get(NEXT_KEY))?.value, date).filter((x) => x !== goalId);
    await db.kv.put({ key: NEXT_KEY, value: { date, ids: on ? [...ids, goalId] : ids }, updatedAt: nowIso() });
  });
}
const extrasOf = async (date: DateKey) => (await getDb().kv.bulkGet([EXTRA_KEY, NEXT_KEY])).flatMap((r) => readExtra(r?.value, date));

/** Objetivo de ritmo conta uma vez por dia, por mais que se repita. Capítulos e passos contam todos. */
export function oncePerDay<L extends { kind: string; source: string | null; refId: string | null; date: DateKey }>(logs: readonly L[], goals: ReadonlyArray<Pick<Goal, 'id' | 'name' | 'type' | 'milestones' | 'route'>>): L[] {
  const rhythm = new Set(goals.filter((g) => routeOf(g).kind === 'rhythm').map((g) => g.id));
  const seen = new Set<string>();
  return logs.filter((l) => l.kind === 'done' && l.source === 'goal' && !!l.refId && (!rhythm.has(l.refId) || (!seen.has(`${l.refId}|${l.date}`) && !!seen.add(`${l.refId}|${l.date}`))));
}

const allDayOf = (os: EventOccurrence[]) => os.filter((o) => o.allDay);

export async function loadRouteDay(date: DateKey, today: DateKey, weekStartsOn: 0 | 1, force?: DayMode, now = new Date().getHours()): Promise<RouteDay> {
  const db = getDb();
  const week = startOfWeek(date, weekStartsOn);
  const [events, goals, logs, tasks, cfg, habits, habitLogs, dayRow, extraRow, nextRow] = await Promise.all([
    db.events.filter((e) => !e.deletedAt).toArray(),
    db.goals.filter((g) => !g.deletedAt && isOpenGoal(g)).toArray(),
    db.routeLogs.where('date').between(week, date, true, true).filter((l) => !l.deletedAt).toArray(),
    db.tasks.filter((t) => !t.deletedAt && !!t.dueDate && t.dueDate <= date).toArray(),
    loadTasksConfig(),
    date === today ? db.habits.filter((h) => !h.deletedAt && !h.archived).toArray() : [],
    date === today ? db.habitLogs.where('date').between(addDays(today, -366), today, true, true).filter((l) => !l.deletedAt).toArray() : [],
    db.routeLogs.get(`rday-${date}`),
    db.kv.get(EXTRA_KEY),
    db.kv.get(NEXT_KEY),
  ]);
  const [plan, picks] = await Promise.all([loadPlan(date), weekFirst(date, weekStartsOn)]);
  const extra = [...new Set([...readExtra(extraRow?.value, date), ...readExtra(nextRow?.value, date)])];
  const occ = events.flatMap((e) => occurrencesInRange(e, date, date)).filter((o) => coversDay(o, date));
  const doneRefs = new Set(logs.filter((l) => l.kind === 'done' && l.date === date).flatMap((l) => [`${l.source}:${l.refId}`, l.of ?? '']));
  const base = { from: '', done: false, short: false };
  const timed = occ.filter((o) => !o.allDay && o.startTime);
  const fixed: Stop[] = timed
    .map((o): Stop => ({ ...base, key: `event:${o.event.id}:${o.seriesDate}`, source: 'event', refId: `${o.event.id}:${o.seriesDate}`, title: o.title, icon: iconFor(o.title, 'star'), minutes: o.durationMin, at: nightAt(o.title, toMinutes(o.startTime!)), approx: !!o.event.approx }))
    .filter((s) => !doneRefs.has(`event:${s.refId}`));
  // Depois da meia-noite, o "Dormir" de ontem ainda está valendo.
  if (date === today && now < 5) {
    const eve = addDays(date, -1);
    const slept = new Set((await db.routeLogs.where('date').equals(eve).filter((l) => l.kind === 'done' && !l.deletedAt).toArray()).map((l) => l.of ?? `${l.source}:${l.refId}`));
    for (const o of events.flatMap((e) => occurrencesInRange(e, eve, eve))) {
      const id = `event:${o.event.id}:${o.seriesDate}`;
      if (!o.allDay && o.startTime && isSleep(o.title) && !slept.has(id) && !doneRefs.has(id)) fixed.push({ ...base, key: id, source: 'event', refId: id.slice(6), title: o.title, icon: 'habit', minutes: o.durationMin, at: nightAt(o.title, toMinutes(o.startTime)) - 1440, approx: !!o.event.approx });
    }
  }
  // Tarefas: todas as do dia e, só em hoje, até 3 atrasadas, para não virar uma lista sem fim.
  const open = tasks.filter((t) => !isClosedKind(statusKind(cfg, t.statusId)) && (t.dueDate === date || date === today)).sort((a, b) => b.dueDate!.localeCompare(a.dueDate!));
  const withTime = open.filter((t) => t.dueTime && t.dueDate === date);
  const loose = open.filter((t) => !withTime.includes(t));
  for (const t of [...withTime, ...loose.filter((t) => t.dueDate === date), ...loose.filter((t) => t.dueDate !== date).slice(0, 3)])
    fixed.push({ ...base, key: `task:${t.id}`, source: 'task', refId: t.id, title: t.title, icon: iconFor(t.title, 'task'), minutes: t.minutes ?? usualOf(t.title, usualMinutes(iconFor(t.title, 'task'))), ...(t.checklist.length ? { inside: t.checklist } : {}), ...(t.minutes ? {} : { guess: true as const }), at: withTime.includes(t) ? nightAt(t.title, toMinutes(t.dueTime!)) : null, approx: false });
  const byHabit = new Map<string, Map<DateKey, { value: number }>>();
  for (const l of habitLogs) byHabit.set(l.habitId, (byHabit.get(l.habitId) ?? new Map<DateKey, { value: number }>()).set(l.date, l));
  const steps = date === today ? await loadSteps(today) : {};
  const dayHabits: DayHabit[] = [];
  for (const h of habits.sort((a, b) => a.order - b.order)) {
    const st = todayStatus(h, byHabit.get(h.id) ?? new Map(), today, weekStartsOn);
    const v = byHabit.get(h.id)?.get(today)?.value ?? 0;
    const done = v > 0 && (h.method === 'check' || h.method === 'scale' || v >= (scheduleAt(h, today)?.target ?? 1));
    if (!st.due && !done) continue;
    // Dois objetivos para o mesmo hábito (dois livros e "Ler"): a bolinha fica com a cor dela.
    const own = goalsOf(h, goals);
    const g = own.length === 1 ? own[0] : undefined;
    dayHabits.push({ id: h.id, name: h.name, color: h.color, done, ...(v > 0 && !done ? { part: Math.min(1, v / (scheduleAt(h, today)?.target ?? 1)) } : {}), goalName: g?.name ?? null, goalIcon: g ? routeOf(g).icon : null, ...(h.steps?.length ? { routine: true as const } : {}) });
    if (h.steps?.length && !done) {
      const time = h.time ? nightAt(h.name, toMinutes(h.time)) : /\b(?:dormir|deitar|noite|sleep|bed|night)\b/i.test(h.name) ? 22 * 60 : null;
      fixed.push({ ...base, key: `habit:${h.id}`, source: 'habit', refId: h.id, title: h.name, icon: iconFor(h.name, 'habit'), minutes: usualOf(h.name, 15), at: time, approx: !h.time, guess: true, inside: stepsOf(h, steps) });
    }
  }
  const tags = allDayOf(occ).map((o) => ({ id: o.event.id, title: o.title, categoryId: o.categoryId, start: o.date, end: o.endDate }));
  const mode = force ?? dayMode(date, { override: dayRow && !dayRow.deletedAt ? dayRow.mode : null, season: lightest(allDayOf(occ).map((o) => seasonLoad(o.event, date))),
    // Viagem com ritmo escolhido segue a escolha.
    away: allDayOf(occ).some((o) => !o.event.load && (o.categoryId === 'travel' || o.categoryId === 'holiday')), busyMin: timed.reduce((n, o) => n + o.durationMin, 0) });
  // Prova dividida: a parte de estudo que cabe hoje. Dia fora fica livre, e a parte passa para o próximo.
  const exams = mode === 'away' ? [] : await loadExams(addDays(date, 1));
  if (exams.length) {
    const studied = await db.routeLogs.filter((l) => l.kind === 'done' && l.source === 'study' && !l.deletedAt).toArray();
    for (const e of exams) {
      const step = studyFor(e, date, studied.filter((l) => l.refId === e.key).map((l) => l.date));
      if (step) fixed.push({ ...base, key: `study:${e.key}`, source: 'study', refId: e.key, title: e.title, from: `study:${step}`, icon: 'study', minutes: mode === 'busy' ? 15 : 30, at: null, approx: false });
    }
  }
  const parts = new Map<string, DayPart>();
  if (date === today) {
    const past = await db.routeLogs.filter((l) => l.kind === 'done' && l.source === 'goal' && !l.deletedAt).toArray();
    for (const g of goals) {
      const p = g.route?.when ?? usualPart(past.filter((l) => l.refId === g.id).slice(-20).map((l) => new Date(l.createdAt).getHours()));
      if (p) parts.set(g.id, p);
    }
  }
  // De madrugada, "Dormir" vem primeiro até a pessoa dar boa noite. Depois disso é o da noite que vem.
  const bedtime = date === today && now < 5 && !(await db.journalDays.where('date').equals(today).filter((x) => !x.deletedAt && x.bed !== null).count());
  const weekCount = new Map<string, number>();
  for (const l of oncePerDay(logs, goals)) weekCount.set(l.refId!, (weekCount.get(l.refId!) ?? 0) + 1);
  const routed = goals.filter((g) => g.status === 'active' || g.status === 'planned');
  // "Hoje não": sai deste dia, sem apagar de onde veio e sem outra entrar no lugar.
  const skipped = new Set(logs.filter((l) => l.kind === 'skip' && l.date === date).map((l) => `${l.source}:${l.refId}`));
  // Compromisso ou tarefa do mesmo assunto de um objetivo vale por ele, uma vez por dia.
  const free = routed.filter((g) => !isRouteOver(g) && !doneRefs.has(`goal:${g.id}`));
  for (const s of fixed) {
    if ((s.source !== 'event' && s.source !== 'task') || skipped.has(`${s.source}:${s.refId}`)) continue;
    const g = goalFor(free, s.title, s.icon);
    if (!g) continue;
    free.splice(free.indexOf(g), 1);
    s.goal = { id: g.id, name: g.name };
    const book = routeOf(g).kind === 'book' && !/\d/.test(s.title) ? currentBook(routeOf(g)) : undefined;
    if (book) s.from = chapterMark(book);
    // "Ler capítulo 7" com o 7 já lido: a parada continua, e a tela pergunta.
    const now = routeOf(g).kind === 'book' ? currentBook(routeOf(g)) : undefined;
    const said = now && /\b(cap[íi]tulo|chapter|parte|part|edi[çc][ãa]o|issue)\s+(\d{1,4})\s*$/i.exec(s.title);
    if (now && said && Number(said[2]) <= now.read) s.old = { n: Number(said[2]), next: now.read + 1, title: `${s.title.slice(0, said.index)}${said[1]} ${now.read + 1}` };
  }
  // Objetivo dentro de outro: dividem os dias, e só um dos dois entra por dia.
  const wait = waiting(routed, logs.filter((l) => l.kind === 'done' && l.source === 'goal'), date, new Set([...fixed.flatMap((s) => (s.goal ? [s.goal.id] : [])), ...extra]));
  const ends = new Map<string, number>([
    ...timed.map((o) => [`event:${o.event.id}:${o.seriesDate}`, nightAt(o.title, toMinutes(o.startTime!)) + o.durationMin] as const),
    ...tasks.filter((t) => t.dueTime && t.dueDate === date).map((t) => [`task:${t.id}`, nightAt(t.title, toMinutes(t.dueTime!)) + (t.minutes ?? 0)] as const),
  ]);
  const ended = new Map(logs.flatMap((l) => {
    const end = l.kind === 'done' && l.date === date ? ends.get(l.of ?? `${l.source}:${l.refId}`) : undefined;
    return end === undefined ? [] : [[l.id, end] as const];
  }));
  const stops = buildDay({ date, mode, ended, goals: routed.filter((g) => stepIsDue(g, date) !== false || extra.includes(g.id)).filter((g) => !wait.has(g.id) || extra.includes(g.id)), weekCount, fixed, logs, extra: [...new Set([...extra, ...routed.filter((g) => stepIsDue(g, date)).map((g) => g.id)])], goalAt: readMinutes(extraRow?.value, date, 'at'), planAt: plan?.at, first: picks, order: readOrder(extraRow?.value, date), now: date === today ? dayPart(now) : undefined, parts, bedtime }).filter((s) => !(s.done && s.source === 'habit' && !dayHabits.some((h) => h.routine && h.id === s.refId))).filter((s) => s.done || (s.source === 'goal' && extra.includes(s.refId)) || !skipped.has(`${s.source}:${s.refId}`));
  for (const s of stops) {
    const g = s.source === 'goal' && !s.from ? routed.find((x) => x.id === s.refId) : undefined;
    const up = g && parentOf(g, routed);
    if (up) s.from = shortName(up.name);
  }
  const said = readMinutes(extraRow?.value, date);
  for (const s of stops) if (s.source === 'goal' && !s.done && said[s.refId]) s.minutes = said[s.refId]!;
  // Feita, a parada ainda conta o que tinha dentro.
  const routines = new Map(habits.filter((h) => h.steps?.length).map((h) => [h.id, h]));
  for (const s of stops) {
    if (!s.done) continue;
    const list = s.source === 'habit' ? stepsOf(routines.get(s.refId) ?? { id: '' }, steps) : s.source === 'task' ? ((await db.tasks.get(s.refId))?.checklist ?? []) : [];
    if (list.length) s.inside = list;
  }
  // Concluída em Tarefas, a do dia continua aqui, já feita.
  const shown = new Set(stops.map((s) => `${s.source}:${s.refId}`));
  for (const t of tasks)
    if (t.completedAt && isClosedKind(statusKind(cfg, t.statusId)) && toDateKey(new Date(t.completedAt)) === date && !doneRefs.has(`task:${t.id}`) && !shown.has(`task:${t.id}`) && !skipped.has(`task:${t.id}`))
      stops.push({ ...base, key: `task:${t.id}`, source: 'task', refId: t.id, title: t.title, icon: iconFor(t.title, 'task'), minutes: 0, at: null, approx: false, done: true, ...(t.checklist.length ? { inside: t.checklist } : {}) });
  // O "Dormir" marcado de madrugada ou de manhã é a noite que passou: hoje começa em "Acordar".
  const gone = new Set([
    ...logs.filter((l) => l.kind === 'done' && l.date === date && isLastNight(l.title, new Date(l.createdAt))).map((l) => l.id),
    ...tasks.filter((t) => t.completedAt && isLastNight(t.title, new Date(t.completedAt))).map((t) => `task:${t.id}`),
  ]);
  const seen = stops.filter((s) => !(s.done && isSleep(s.title) && gone.has(s.key)));
  const sheet = date === today ? await db.journalDays.where('date').equals(today).filter((x) => !x.deletedAt).first() : undefined;
  // A hora do que já foi: a contada no caderno vale mais que a marcada.
  const planned = new Map<string, { at: number; minutes: number; approx: boolean }>([
    ...timed.map((o) => [`event:${o.event.id}:${o.seriesDate}`, { at: nightAt(o.title, toMinutes(o.startTime!)), minutes: o.durationMin, approx: false }] as const),
    ...tasks.filter((t) => t.dueTime && t.dueDate === date).map((t) => [`task:${t.id}`, { at: nightAt(t.title, toMinutes(t.dueTime!)), minutes: t.minutes ?? 0, approx: false }] as const),
  ]);
  const ofLog = new Map(logs.map((l) => [l.id, l.of]));
  for (const s of seen) {
    if (!s.done) continue;
    const refs = [`${s.source}:${s.refId}`, ofLog.get(s.key) ?? ''];
    const told = sheet?.lines?.find((l) => l.ref && refs.includes(l.ref) && l.at !== null);
    const when = told ? { at: told.at!, minutes: told.minutes, approx: told.approx } : refs.flatMap((r) => planned.get(r) ?? [])[0];
    if (when) s.when = when;
  }
  // Quem anota o sono quase sempre também acorda quase sempre: o dia começa por aí.
  const lately = date === today && (await db.journalDays.where('date').between(addDays(today, -7), today, true, false).filter((x) => !x.deletedAt && (x.wake !== null || x.bed !== null)).count()) > 1;
  const tracks = lately || seen.length < stops.length || (sheet?.bed ?? null) !== null || (!bedtime && seen.some((s) => !s.done && s.source !== 'goal' && isSleep(s.title)));
  // Quem já tem o próprio "Acordar" na rota não ganha outro.
  const wake = date === today && !seen.some((s) => isWake(s.title)) ? wakeOf(sheet, tracks, now * 60 + 59) : undefined;
  const on = new Set(stops.filter((s) => !s.done && (s.source === 'goal' || s.goal)).map((s) => s.goal?.id ?? s.refId));
  const spare = routed.filter((g) => !on.has(g.id) && !isRouteOver(g)).map((g) => ({ id: g.id, name: g.name, icon: routeOf(g).icon, minutes: routeOf(g).minutes, doneToday: doneRefs.has(`goal:${g.id}`) }));
  return { date, mode, chosen: !!dayRow?.mode && !dayRow.deletedAt, stops: seen, wake, bed: sheet?.bed ?? null, tags, hasGoals: goals.length > 0, spare, habits: dayHabits, parts };
}

/** Troca o tipo do dia (null volta ao automático). */
export async function setDayMode(date: DateKey, mode: DayMode | null): Promise<void> {
  const db = getDb();
  const id = `rday-${date}`;
  const at = nowIso();
  await db.transaction('rw', db.routeLogs, db.changelog, async () => {
    const cur = await db.routeLogs.get(id);
    await db.routeLogs.put({ id, kind: 'day', date, title: '', icon: 'star', minutes: 0, source: null, refId: null, mode, createdAt: cur?.createdAt ?? at, updatedAt: at, deletedAt: null, rev: (cur?.rev ?? 0) + 1 });
    await log({ entityType: 'route', entityId: id, action: 'update', note: mode ?? 'auto' });
  });
}

/* ---------- Objetivo na rota ---------- */

/** Com `readOn`, os capítulos que andaram entram no diário do livro, nesse dia. */
export async function setGoalRoute(id: string, route: GoalRoute, readOn?: DateKey): Promise<void> {
  const db = getDb();
  const before = readOn ? (await db.goals.get(id))?.route?.books ?? [] : [];
  await db.transaction('rw', db.goals, db.changelog, async () => {
    const g = await db.goals.get(id);
    if (!g) return;
    g.route = route;
    touch(g);
    await db.goals.put(g);
    await log({ entityType: 'goal', entityId: id, action: 'update', note: 'route' });
  });
  if (readOn) await trackBooks(id, before, route.books, readOn);
}
async function trackBooks(goalId: string, before: GoalRoute['books'], after: GoalRoute['books'], date: DateKey): Promise<void> {
  for (const b of after) {
    const old = before.find((x) => x.title === b.title);
    if (!old || old.read === b.read) continue;
    const mine = await getDb().libraryItems.filter((i) => !i.deletedAt && i.refs.some((r) => r.type === 'goal' && r.id === goalId)).toArray();
    const item = mine.find((i) => sameThing(i.title, b.title, 'book') || sameThing(b.title, i.title, 'book')) ?? (mine.length === 1 && after.length === 1 ? mine[0] : undefined);
    if (item) await trackChapters(item.id, b.read - old.read, date, b.read >= b.chapters);
  }
}

/** A cor do objetivo. O hábito que é a mesma coisa muda junto: é uma cor só. */
export async function setGoalColor(id: string, color: string): Promise<void> {
  const db = getDb();
  const g = await db.goals.get(id);
  if (!g) return;
  const [habits, goals] = await Promise.all([db.habits.filter((h) => !h.deletedAt).toArray(), db.goals.filter((x) => !x.deletedAt).toArray()]);
  await setGoalRoute(id, { ...routeOf(g), color });
  for (const h of habits) {
    const own = goalsOf(h, goals);
    if (own.length === 1 && own[0]!.id === id) await updateHabit(h.id, { ...habitInputOf(h), color });
  }
}

/* ---------- Concluir ---------- */

/* ---------- Hábito e objetivo andam juntos ---------- */

/** O objetivo de ritmo que este hábito cumpre, se for um só e ainda não estiver feito no dia. Livro e etapas pedem saber o que foi feito. */
async function goalOfHabit(habitId: string, date: DateKey): Promise<Goal | null> {
  const db = getDb();
  const [h, all] = await Promise.all([db.habits.get(habitId), db.goals.filter((g) => !g.deletedAt).toArray()]);
  const list = h ? goalsOf(h, all) : [];
  const g = list.length === 1 ? all.find((x) => x.id === list[0]!.id)! : null;
  if (!g || routeOf(g).kind !== 'rhythm' || routeOf(g).off || (g.status !== 'active' && g.status !== 'planned')) return null;
  const day = await db.routeLogs.where('date').equals(date).filter((l) => l.kind === 'done' && l.source === 'goal' && !l.deletedAt).toArray();
  return familyLogs(g, all, day).length ? null : g;
}

/** Marca os hábitos que esta parada também cumpre. O que a pessoa já tinha marcado fica como estava. */
async function feedHabits(stop: Stop, date: DateKey, minutes: number, force?: string, goalId?: string): Promise<Array<{ id: string; value: number }>> {
  const db = getDb();
  if (stop.source === 'habit') return [];
  const [habits, goals] = await Promise.all([db.habits.filter((h) => !h.deletedAt && !h.archived).toArray(), db.goals.filter((g) => !g.deletedAt).toArray()]);
  const list = [...habitsFedBy(stop, habits, goals), ...(goalId ? habitsFedBy({ ...stop, source: 'goal', refId: goalId }, habits, goals) : [])];
  return feed(habits.filter((x) => x.id === force || list.includes(x)), date, minutes, force);
}
async function feed(habits: Habit[], date: DateKey, minutes: number, force?: string): Promise<Array<{ id: string; value: number }>> {
  const db = getDb();
  const fed: Array<{ id: string; value: number }> = [];
  for (const h of habits) {
    const plan = scheduleAt(h, date);
    if (!plan) continue;
    const target = plan.target ?? 1;
    const cur = (await db.habitLogs.where('[habitId+date]').equals([h.id, date]).filter((l) => !l.deletedAt).first());
    const had = cur?.value ?? 0;
    // Marcado pela própria bolinha, ou feito sem dizer quanto tempo: vale a meta inteira. Nota quem dá é a pessoa.
    const value = h.id === force ? (h.method === 'check' ? 1 : Math.max(1, target)) - had : h.method === 'check' ? 1 - had : h.method === 'duration' ? (minutes > 0 ? Math.round(minutes) : target - had) : h.method === 'quantity' ? 1 : 0;
    if (value <= 0) continue;
    await setHabitLog(h.id, date, had + value, cur?.note ?? '');
    fed.push({ id: h.id, value });
  }
  return fed;
}

/** Registrado no módulo: faz o objetivo de ritmo do dia e marca os hábitos do mesmo assunto. */
export async function linkSession(id: string, title: string, icon: RouteIcon, date: DateKey, minutes: number, goalId?: string): Promise<void> {
  if (!title || date > todayKey()) return;
  const db = getDb();
  const [habits, goals, logs] = await Promise.all([
    db.habits.filter((h) => !h.deletedAt && !h.archived).toArray(),
    db.goals.filter((g) => !g.deletedAt && (g.status === 'active' || g.status === 'planned')).toArray(),
    db.routeLogs.where('date').equals(date).filter((l) => l.kind === 'done' && !l.deletedAt).toArray(),
  ]);
  if (logs.some((l) => l.session === id)) return;
  const all = goals.filter((g) => routeOf(g).kind === 'rhythm' && !routeOf(g).off && (goalId ? g.id === goalId : sameThing(title, g.name, routeOf(g).icon)));
  const own = all.filter((g) => !parentOf(g, all));
  const goal = own.length === 1 && !logs.some((l) => l.source === 'goal' && l.refId === own[0]!.id) ? own[0]! : null;
  const byGoal = goal ? habitsFedBy({ source: 'goal', refId: goal.id, title: goal.name, icon }, habits, goals) : [];
  const fed = await feed(habits.filter((h) => byGoal.includes(h) || sameThing(h.name, title, icon)), date, minutes);
  if (!goal && !fed.length) return;
  const at = nowIso();
  const row: RouteLog = { id: newId('rlog'), kind: 'done', date, title: goal?.name ?? title, icon: goal ? routeOf(goal).icon : icon, minutes: Math.round(minutes), source: goal ? 'goal' : 'habit', refId: goal?.id ?? fed[0]!.id, mode: null, fed, session: id, createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
  await db.transaction('rw', db.routeLogs, db.changelog, async () => {
    await db.routeLogs.add(row);
    await log({ entityType: 'route', entityId: row.id, action: 'complete' });
  });
}
/** O registro saiu do módulo: volta o que ele tinha marcado. */
export async function unlinkSession(id: string): Promise<void> {
  for (const l of await getDb().routeLogs.filter((x) => x.session === id && !x.deletedAt).toArray()) {
    await unfeed(l.fed ?? [], l.date, l.id);
    await dropLog(l.id);
  }
}

/** Devolve o que uma parada tinha marcado, menos o que outra parada do mesmo dia também cumpriu. */
async function unfeed(fed: Array<{ id: string; value: number }>, date: DateKey, except?: string): Promise<void> {
  const db = getDb();
  for (const f of fed) {
    const l = await db.habitLogs.where('[habitId+date]').equals([f.id, date]).filter((x) => !x.deletedAt).first();
    if (!l) continue;
    const other = except && (await db.habits.get(f.id))?.method === 'check' ? await db.routeLogs.where('date').equals(date).filter((r) => r.id !== except && !r.deletedAt && !!r.fed?.some((x) => x.id === f.id)).count() : 0;
    if (other) continue;
    if (l.value - f.value > 0) await setHabitLog(f.id, date, l.value - f.value, l.note);
    else await clearHabitDay(f.id, date);
  }
}

/** Avança (ou volta) capítulos do livro de um objetivo. */
async function moveBook(goalId: string, title: string, by: number, date: DateKey): Promise<void> {
  const g = await getDb().goals.get(goalId);
  if (!g) return;
  const r = routeOf(g);
  await setGoalRoute(goalId, { ...r, books: r.books.map((b) => (b.title === title ? { ...b, read: Math.min(b.chapters, Math.max(0, b.read + by)) } : b)) }, date);
}

async function moveShelf(id: string, by: number, date: DateKey): Promise<void> {
  const item = await getDb().libraryItems.get(id);
  if (item && !item.deletedAt) await patchBook(id, shelfPatch(item, by, date));
}
/** A parada de leitura também anda no livro que está na Biblioteca. */
async function readShelf(stop: Stop, date: DateKey, linked?: string): Promise<{ id: string; by: number } | null> {
  if (stop.source === 'habit' || stop.source === 'study') return null;
  const db = getDb();
  const goalId = stop.source === 'goal' ? stop.refId : linked;
  const icon = stop.source === 'goal' ? stop.icon : iconFor(stop.title, stop.icon);
  if (icon !== 'book') return null;
  const [items, goals] = await Promise.all([db.libraryItems.toArray(), db.goals.toArray()]);
  const item = shelfBook(items, stop.title, icon, goalId);
  const by = item ? shelfStep(item, goals, stop.title, date, stop.short) : 0;
  if (!item || !by) return null;
  await moveShelf(item.id, by, date);
  return { id: item.id, by };
}

/**
 * Conclui uma parada no módulo de onde ela veio (a tarefa fica concluída no Tasks, o hábito marcado no
 * Habits, o capítulo ou o passo avança no objetivo) e devolve como desfazer.
 */
export async function completeStop(stop: Stop, date: DateKey, minutes = stop.minutes, viaHabit?: string): Promise<() => Promise<void>> {
  const db = getDb();
  if (stop.source === 'habit') {
    const goal = await goalOfHabit(stop.refId, date);
    if (goal) return completeStop({ ...stop, key: `goal:${goal.id}`, source: 'goal', refId: goal.id, title: goal.name, icon: routeOf(goal).icon, minutes: 0 }, date, 0, stop.refId);
  }
  const undo: Array<() => Promise<unknown>> = [];
  if (stop.source === 'task') {
    const before = await db.tasks.get(stop.refId);
    if (!before) throw new Error('not_found');
    await toggleDone(stop.refId, before.dueDate);
    undo.push(async () => {
      const cur = await db.tasks.get(stop.refId);
      await db.tasks.put({ ...before, rev: (cur?.rev ?? before.rev) + 1, updatedAt: nowIso() });
    });
  } else if (stop.source === 'habit') {
    const h = await db.habits.get(stop.refId);
    if (!h) throw new Error('not_found');
    const target = scheduleAt(h, date)?.target ?? 1;
    const l = await setHabitLog(h.id, date, h.method === 'check' ? 1 : Math.max(1, target), '');
    undo.push(() => softDeleteHabitLog(l.id));
  } else if (stop.source === 'goal') {
    const before = await db.goals.get(stop.refId);
    if (!before) throw new Error('not_found');
    const r = routeOf(before);
    // Feita, a parada a mais sai da lista (senão voltaria logo em seguida).
    if ((await extrasOf(date)).includes(before.id)) {
      await setExtraStop(before.id, date, false);
      undo.push(() => setExtraStop(before.id, date, true));
    }
    if (!stop.short) {
      const book = r.kind === 'book' ? currentBook(r) : undefined;
      const step = r.kind === 'steps' ? before.milestones.find((m) => !m.done) : undefined;
      if (book) await setGoalRoute(before.id, { ...r, books: r.books.map((b) => (b === book ? { ...b, read: b.read + 1 } : b)) }, date);
      if (step) await toggleMilestone(before.id, step.id);
      if (book || step)
        undo.push(async () => {
          const cur = await db.goals.get(before.id);
          await db.goals.put({ ...before, rev: (cur?.rev ?? before.rev) + 1, updatedAt: nowIso() });
          if (book && cur?.route) await trackBooks(before.id, cur.route.books, r.books, date);
        });
    }
  }
  // "Ler às 21h" também é a parada do objetivo de hoje, se ela ainda não foi feita.
  const linked = stop.goal ? await db.goals.get(stop.goal.id) : undefined;
  const twice = linked && (await db.routeLogs.where('date').equals(date).filter((l) => l.kind === 'done' && l.source === 'goal' && l.refId === linked.id && !l.deletedAt).count());
  const goal = linked && !linked.deletedAt && isOpenGoal(linked) && !twice ? linked : undefined;
  const read = goal ? chaptersOf(goal, stop.title) : null;
  if (goal && read) {
    await moveBook(goal.id, read.title, read.count, date);
    undo.push(() => moveBook(goal.id, read.title, -read.count, date));
  }
  const shelf = await readShelf(stop, date, goal?.id);
  if (shelf) undo.push(() => moveShelf(shelf.id, -shelf.by, date));
  const fed = await feedHabits(stop, date, minutes, viaHabit, goal?.id);
  if (fed.length) undo.push(() => unfeed(fed, date));
  const at = nowIso();
  const row: RouteLog = { id: newId('rlog'), kind: 'done', date, title: stop.title, icon: stop.icon, minutes: Math.max(0, Math.round(minutes)), source: goal ? 'goal' : stop.source, refId: goal?.id ?? stop.refId, mode: null, ...(stop.source !== 'goal' && readMark(stop.from) ? { mark: stop.from } : {}), ...(goal ? { of: `${stop.source}:${stop.refId}` } : {}), ...(read ? { read } : {}), ...(shelf ? { shelf } : {}), ...(fed.length ? { fed } : {}), ...(viaHabit ? { via: 'habit' as const } : {}), createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
  await db.transaction('rw', db.routeLogs, db.changelog, async () => {
    await db.routeLogs.add(row);
    await log({ entityType: 'route', entityId: row.id, action: 'complete' });
  });
  return async () => {
    for (const u of undo) await u();
    await db.transaction('rw', db.routeLogs, db.changelog, async () => {
      await db.routeLogs.put({ ...row, deletedAt: nowIso(), updatedAt: nowIso(), rev: 2 });
      await log({ entityType: 'route', entityId: row.id, action: 'delete' });
    });
  };
}

/* ---------- Tirar da rota ---------- */

/** Tira uma parada só deste dia. Devolve como desfazer. */
export async function skipStop(stop: Stop, date: DateKey): Promise<() => Promise<unknown>> {
  const db = getDb();
  const at = nowIso();
  const row: RouteLog = { id: newId('rlog'), kind: 'skip', date, title: stop.title, icon: stop.icon, minutes: 0, source: stop.source, refId: stop.refId, mode: null, createdAt: at, updatedAt: at, deletedAt: null, rev: 1 };
  await db.transaction('rw', db.routeLogs, db.changelog, async () => {
    await db.routeLogs.add(row);
    await log({ entityType: 'route', entityId: row.id, action: 'update', note: 'skip' });
  });
  return () => dropLog(row.id);
}

/** A leitura do objetivo neste dia já está na rota? */
const readingRow = (goalId: string, date: DateKey) => getDb().routeLogs.where('date').equals(date).filter((l) => l.kind === 'done' && l.source === 'goal' && l.refId === goalId && !l.of && !l.deletedAt).first();
/** Não leu neste dia: tira a parada e o que ela marcou, sem mexer nos capítulos. Devolve os minutos dela. */
export async function dropReading(goalId: string, date: DateKey): Promise<number | null> {
  const row = await readingRow(goalId, date);
  if (!row) return null;
  await unfeed(row.fed ?? [], date, row.id);
  await dropLog(row.id);
  return row.minutes;
}
/** Leu neste dia: a parada entra como feita, sem mexer nos capítulos. */
export async function addReading(goalId: string, title: string, date: DateKey, minutes?: number): Promise<void> {
  const goal = await getDb().goals.get(goalId);
  if (!goal || (await readingRow(goalId, date))) return;
  await completeStop({ key: `goal:${goalId}`, source: 'goal', refId: goalId, title, from: '', icon: 'book', minutes: minutes ?? routeOf(goal).minutes, at: null, approx: false, done: false, short: true }, date);
}

export async function dropLog(id: string): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.routeLogs, db.changelog, async () => {
    const row = await db.routeLogs.get(id);
    if (!row) return;
    touch(row);
    row.deletedAt = nowIso();
    await db.routeLogs.put(row);
    await log({ entityType: 'route', entityId: id, action: 'delete' });
  });
}

/** Troca o nome da parada. No compromisso que se repete, só o deste dia. */
export async function renameStop(stop: Stop, title: string): Promise<() => Promise<unknown>> {
  if (stop.source === 'task') return await updateTask(stop.refId, { title }), () => updateTask(stop.refId, { title: stop.title });
  if (stop.source !== 'event') throw new Error('invalid');
  const id = stop.refId.split(':')[0]!;
  const day = stop.refId.slice(id.length + 1);
  const e = await getDb().events.get(id);
  if (!e) throw new Error('not_found');
  if (e.recurrence) return await updateOccurrence(id, day, { title }), () => updateOccurrence(id, day, { title: stop.title });
  return await updateEvent(id, { ...e, title }), async () => updateEvent(id, { ...e, title: stop.title });
}

/** Apaga de onde a parada veio (vai para a Lixeira do módulo). Na prova dividida, apaga a prova. */
export async function removeStop(stop: Stop): Promise<() => Promise<unknown>> {
  const [kind, id] = stop.source === 'study' ? (stop.refId.split(':') as [string, string]) : [stop.source, stop.source === 'event' ? stop.refId.split(':')[0]! : stop.refId];
  if (kind === 'goal') return await softDeleteGoal(id), () => restoreGoal(id);
  if (kind === 'habit') return await softDeleteHabit(id), () => restoreHabit(id);
  if (kind === 'event') return await softDeleteEvent(id), () => restoreEvent(id);
  if (kind === 'assess') return await softDeleteAssessment(id), () => restoreAssessment(id);
  return await softDeleteTask(id), () => restoreTask(id);
}

/** A tarefa volta a ficar por fazer. A que se repete já tinha ido para a próxima vez: volta para a deste dia. */
async function reopenTask(t: Task, date: DateKey): Promise<void> {
  if (t.occurrences?.some((o) => o.kind === 'done' && toDateKey(new Date(o.completedAt)) === date)) return undoOccurrence(t.id, date);
  if (isClosedKind(statusKind(await loadTasksConfig(), t.statusId))) await toggleDone(t.id);
}

/** Desmarca uma parada concluída por engano e volta atrás no módulo dela. */
export async function uncheckStop(stop: Stop, date: DateKey): Promise<void> {
  const db = getDb();
  const made = await db.routeLogs.get(stop.key);
  if (made?.of) {
    // Feito por um compromisso ou tarefa: volta o que ele avançou, e ele volta para a rota.
    if (made.read) await moveBook(made.refId!, made.read.title, -made.read.count, date);
    const t = made.of.startsWith('task:') ? await db.tasks.get(made.of.slice(5)) : undefined;
    if (t) await reopenTask(t, date);
  } else if (stop.source === 'task') {
    const t = await db.tasks.get(stop.refId);
    if (t) await reopenTask(t, date);
  } else if (stop.source === 'habit') {
    await clearHabitDay(stop.refId, date);
  } else if (stop.source === 'goal') {
    const g = await db.goals.get(stop.refId);
    const r = g && routeOf(g);
    if (g && r?.kind === 'book') {
      const n = Number(/(\d+)\D*$/.exec(stop.title)?.[1]);
      const i = r.books.findIndex((b) => b.read === n && stop.title.startsWith(b.title));
      if (i >= 0) await setGoalRoute(g.id, { ...r, books: r.books.map((b, k) => (k === i ? { ...b, read: b.read - 1 } : b)) }, date);
    }
    const step = r?.kind === 'steps' ? g!.milestones.find((m) => m.done && m.title === stop.title) : undefined;
    if (g && step) await toggleMilestone(g.id, step.id);
  }
  if (stop.source === 'habit') {
    // O hábito veio de uma parada: marcado por ele, sai inteiro; feito pela parada, só o hábito volta.
    for (const l of await db.routeLogs.where('date').equals(date).filter((x) => !x.deletedAt && !!x.fed?.some((f) => f.id === stop.refId)).toArray()) {
      if (l.via) {
        await unfeed(l.fed!.filter((f) => f.id !== stop.refId), date, l.id);
        await dropLog(l.id);
      } else await db.routeLogs.put({ ...l, fed: l.fed!.filter((f) => f.id !== stop.refId), updatedAt: nowIso(), rev: l.rev + 1 });
    }
  } else {
    const row = await db.routeLogs.get(stop.key);
    if (row?.fed && !row.deletedAt) await unfeed(row.fed, date, row.id);
    if (row?.shelf && !row.deletedAt) await moveShelf(row.shelf.id, -row.shelf.by, date);
  }
  // Marcado na fileira, o registro da rota é achado pelo hábito.
  const own = stop.source === 'habit' ? await db.routeLogs.where('date').equals(date).filter((l) => l.kind === 'done' && l.source === 'habit' && l.refId === stop.refId && !l.deletedAt).toArray() : [];
  for (const l of own) await dropLog(l.id);
  await dropLog(stop.key);
}

/* ---------- Adicionar por frase ---------- */

const AREA: Partial<Record<RouteIcon, GoalArea>> = { book: 'learning', language: 'learning', study: 'academic', sport: 'sports', music: 'creative', game: 'creative', code: 'professional' };
const weekly = (weekdays: number[]): Recurrence => ({ freq: 'weekly', interval: 1, weekdays, pauses: [], exceptions: [], until: null });

/** Lembretes do que nasce por frase: meia hora antes e na hora. */
export const QUICK_REMINDERS = [30, 0];

function categoryOf(i: QuickItem): string {
  const p = i.title.toLowerCase();
  if (i.kind === 'span') return /f[ée]rias|vacation/.test(p) ? 'vacation' : /\b(provas?|exams?)\b/.test(p) ? 'exam' : /\b(aulas?|classes|school)\b/.test(p) ? 'class' : i.icon === 'trip' ? 'travel' : 'holiday';
  if (/\b(prova|exam)\b/.test(p)) return 'exam';
  if (/\b(aula|class)\b/.test(p)) return 'class';
  return i.icon === 'food' || i.icon === 'party' ? 'other' : 'appointment';
}

async function examInSubject(title: string, date: DateKey, note?: string): Promise<{ id: string; path: string; undo: () => Promise<unknown> } | null> {
  const db = getDb();
  const years = await db.academicYears.filter((y) => !y.deletedAt).toArray();
  const year = years.find((y) => y.current) ?? years[0];
  if (!year) return null;
  const subjectId = matchSubject(title, await db.subjects.where('yearId').equals(year.id).filter((s) => !s.deletedAt).toArray());
  if (!subjectId) return null;
  const periodId = year.periods.find((p) => p.start && p.end && date >= p.start && date <= p.end)?.id ?? year.periods[0]?.id ?? null;
  try {
    const a = await createAssessment({ ...emptyAssessmentInput(subjectId, periodId), name: title, type: detectAssessmentType(title) ?? 'test', date, notes: note ?? '' });
    return { id: a.id, path: `/academy/assessments/${a.id}`, undo: () => softDeleteAssessment(a.id) };
  } catch {
    // Já existe uma igual, ou a data não cabe no ano: fica no Calendário.
    return null;
  }
}

/** Cria no módulo certo o que a frase pediu. Devolve onde ficou e como desfazer. */
export async function createQuick(i: QuickItem): Promise<{ id: string; path: string; undo: () => Promise<unknown> }> {
  // Aula marcada durante as férias começa no primeiro dia depois delas.
  const off = i.classes ? await vacationEnd() : null;
  if (off && i.date <= off) {
    let d = addDays(off, 1);
    while (!i.repeat.includes(weekday(d))) d = addDays(d, 1);
    i = { ...i, date: d, endDate: d };
  }
  const recurrence = i.yearly ? { ...weekly([]), freq: 'yearly' as const } : i.monthly ? { ...weekly([]), freq: 'monthly' as const } : i.repeat.length ? { ...weekly(i.repeat), interval: i.every ?? 1, until: i.last ?? null } : null;
  if (i.kind === 'goal') {
    // "até o fim das férias": o prazo sai das férias que já estão no Calendar.
    const deadline = i.deadline ?? (i.untilSeason ? await vacationEnd() : null);
    const weeks = deadline ? Math.max(1, (diffDays(deadline, todayKey()) + 1) / 7) : null;
    if (weeks && i.chapters && !i.perWeek) i = { ...i, perWeek: Math.min(7, Math.max(1, Math.ceil(i.chapters / weeks))) };
    const kind = i.chapters ? 'book' : i.steps ? 'steps' : 'rhythm';
    const g: Goal = await createGoal(emptyGoalInput({ name: i.title, area: AREA[i.icon] ?? 'personal', type: kind === 'steps' ? 'stages' : 'qualitative', status: 'active', deadline, description: i.note ?? '' }));
    await setGoalRoute(g.id, { icon: i.icon, kind, minutes: Math.min(180, i.durationMin), perWeek: i.perWeek ?? (i.repeat.length || (kind === 'book' ? 5 : 3)), books: i.chapters ? [{ title: capitalizeFirst(i.title.replace(/^(?:ler|read)\s+/i, '')), chapters: i.chapters, read: 0 }] : [], ...(i.when ? { when: i.when } : {}) });
    if (i.parentId) {
      await setGoalParent(g.id, i.parentId);
      const made = await getDb().goals.get(g.id);
      // O número de dias foi visto no cartão: vale o que estava lá.
      if (made && i.perWeek) await setGoalRoute(g.id, { ...routeOf(made), perWeek: i.perWeek });
    }
    for (const id of i.habitIds ?? []) await linkGoal(g.id, { type: 'habit', id });
    for (const id of i.noHabits ?? []) await refuseHabit(g.id, id);
    const unlink = await linkBook(i.chapters && !bookTitleOf(g.name) ? { id: g.id, name: `Ler ${g.name}` } : g);
    return { id: g.id, path: `/goals/${g.id}`, undo: async () => (await unlink(), softDeleteGoal(g.id)) };
  }
  if (i.kind === 'task') {
    const t = await createTask(emptyTaskInput({ title: i.title, description: i.note ?? '', priority: i.priority ?? 'none', dueDate: i.date, dueTime: i.time, recurrence, ...(i.inside ? { checklist: i.inside.map((text) => ({ id: newId('chk'), text, done: false })) } : {}), ...(i.ends || i.usual ? { minutes: Math.min(600, Math.max(1, i.durationMin)) } : {}) }));
    return { id: t.id, path: '/tasks', undo: () => softDeleteTask(t.id) };
  }
  if (i.kind === 'habit') {
    const days = i.repeat.length === 7 ? [] : i.repeat;
    const h = await createHabit(emptyHabitInput(todayKey(), { ...(i.inside ? { steps: i.inside.map((text) => ({ id: newId('stp'), text })) } : {}), name: i.title, description: i.note ?? '', time: i.time, frequency: { ...defaultFrequency(), ...(i.perWeek && i.perWeek < 7 && !days.length ? { period: 'week' as const, times: i.perWeek } : { weekdays: days }) } }));
    return { id: h.id, path: `/habits/${h.id}`, undo: () => softDeleteHabit(h.id) };
  }
  const span = i.kind === 'span';
  const cat = categoryOf(i);
  // Prova de uma matéria que está na Academy entra lá, com a nota esperando.
  if (span && cat === 'exam' && i.endDate === i.date) {
    const test = await examInSubject(i.title, i.date, i.note);
    if (test) return test;
  }
  const season = span && i.endDate > i.date && cat in SEASON_LOAD ? { load: SEASON_LOAD[cat as SeasonKind], yearly: cat === 'vacation' } : {};
  const e = await createEvent(
    emptyEventInput({
      title: i.title,
      description: [i.note, i.inside?.join(', ')].filter(Boolean).join('\n'),
      categoryId: cat,
      allDay: span,
      start: i.date,
      endDate: span ? i.endDate : i.date,
      startTime: span ? null : (i.time ?? '09:00'),
      durationMin: i.durationMin,
      recurrence: span && !i.yearly ? null : recurrence,
      reminders: span ? [] : QUICK_REMINDERS,
      ...(i.approx ? { approx: true } : {}),
      ...season,
    }),
  );
  return { id: e.id, path: '/calendar', undo: () => softDeleteEvent(e.id) };
}

/** Troca o tipo do que foi criado como tarefa. A tarefa vai para a Lixeira, e desfazer traz de volta. */
export async function convertTask(id: string, to: 'event' | 'goal'): Promise<{ path: string; undo: () => Promise<unknown> }> {
  const task = await getDb().tasks.get(id);
  if (!task) throw new Error('not_found');
  const today = todayKey();
  const date = task.dueDate && task.dueDate >= today ? task.dueDate : today;
  const r = task.recurrence;
  let made: { path: string; undo: () => Promise<unknown> };
  if (to === 'goal') {
    const perWeek = r?.freq === 'daily' ? 7 : r?.freq === 'weekly' ? Math.max(1, r.weekdays.length) : null;
    made = await createQuick({ kind: 'goal', title: task.title, icon: iconFor(task.title, 'star'), date, endDate: date, time: null, durationMin: 25, approx: false, repeat: [], hasDate: false, perWeek, chapters: null, steps: false });
  } else {
    const e = await createEvent(emptyEventInput({ title: task.title, description: task.description, notes: task.notes, start: date, endDate: date, startTime: task.dueTime ?? '15:00', recurrence: r, reminders: QUICK_REMINDERS }));
    made = { path: '/calendar', undo: () => softDeleteEvent(e.id) };
  }
  await softDeleteTask(id);
  return { path: made.path, undo: async () => (await made.undo(), restoreTask(id)) };
}
