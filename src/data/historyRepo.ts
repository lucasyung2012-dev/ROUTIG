import { getDb } from './db';
import type { WeekTry } from '@/domain/weekTry';
import { nowIso } from '@/domain/ids';
import { startOfWeek, addDays, toDateKey, type DateKey } from '@/domain/dates';
import { isOpenGoal } from '@/domain/goals';
import { buildFilm, type Done, type Film } from '@/domain/history';
import { allIdeas, learnTaste, type Idea, type Taste } from '@/domain/ideas';
import { MOOD, type MoodId } from '@/domain/moods';
import { childrenOf, familyLogs, parentOf } from '@/domain/goalFamily';
import { buildMissions, type Mission } from '@/domain/missions';
import { sameThing } from '@/domain/habitLink';
import { currentBook, isRouteOver, routeOf, shortName } from '@/domain/route';
import { iconFor, plain } from '@/domain/routeIcons';
import { completionTimes, isClosedKind, statusKind } from '@/domain/tasks';
import { countedDays, loadExams, oncePerDay } from './routeRepo';
import { loadTasksConfig } from './tasksRepo';

const live = <T extends { deletedAt: string | null }>(l: T[]) => l.filter((x) => !x.deletedAt);

const stampOf = (iso: string, date: DateKey): { stamp?: number } => {
  const d = new Date(iso);
  return toDateKey(d) === date ? { stamp: d.getHours() * 60 + d.getMinutes() } : {};
};

/** Tudo o que foi feito, desde o começo, de todos os módulos. O que passou pela rota não conta duas vezes. */
export async function loadHistory(withEchoes = false): Promise<Done[]> {
  const db = getDb();
  const [logs, tasks, practice, instruments, activities, sports, langs, languages, study, habits, habitLogs, subjects, focus] = await Promise.all([
    db.routeLogs.filter((l) => l.kind === 'done' && !l.deletedAt).toArray(),
    db.tasks.toArray().then(live),
    db.practiceSessions.toArray().then(live),
    db.instruments.toArray(),
    db.sportActivities.toArray().then(live),
    db.sports.toArray(),
    db.languageSessions.toArray().then(live),
    db.languages.toArray(),
    db.studySessions.toArray().then(live),
    db.habits.toArray(),
    db.habitLogs.toArray().then(live),
    db.subjects.toArray(),
    db.focusSessions.toArray().then(live),
  ]);
  const books = (await db.libraryItems.toArray().then(live)).filter((i) => i.readLog);
  const linked = new Set(logs.filter((l) => l.session && l.source === 'goal').map((l) => l.session));
  const out: Done[] = logs.filter((l) => !l.session || l.source === 'goal').map((l) => ({ date: l.date, title: l.title, icon: l.icon, minutes: l.minutes, source: l.source ?? 'task', refId: l.refId ?? '', ...stampOf(l.createdAt, l.date), from: { table: 'routeLogs', id: l.id } }));
  const seen = new Set(out.map((d) => `${d.source}:${d.refId}:${d.date}`));
  // A tarefa que cumpriu um objetivo já entrou pelo objetivo, mesmo marcada depois da meia-noite.
  for (const l of logs) if (l.of?.startsWith('task:')) for (const d of [l.date, toDateKey(new Date(l.createdAt))]) seen.add(`${l.of}:${d}`);
  const push = (d: Done) => !seen.has(`${d.source}:${d.refId}:${d.date}`) && out.push(d);
  const echoes = new Set(logs.flatMap((l) => (l.fed ?? []).map((f) => `${f.id}:${l.date}`)));
  const nameOf = (l: Array<{ id: string; name: string }>, id: string) => l.find((x) => x.id === id)?.name ?? '';
  // Marcada só na lista, com o mesmo nome do que o objetivo já registrou no dia: também é a mesma coisa.
  const goalDay = new Set(logs.filter((l) => l.source === 'goal').map((l) => `${plain(shortName(l.title))}:${l.date}`));
  for (const t of tasks) for (const at of completionTimes(t)) if (at && !goalDay.has(`${plain(shortName(t.title))}:${toDateKey(new Date(at))}`)) push({ date: toDateKey(new Date(at)), title: t.title, icon: iconFor(t.title, 'task'), minutes: 0, source: 'task', refId: t.id, ...stampOf(at, toDateKey(new Date(at))), from: { table: 'tasks', id: t.id } });
  // Hábito marcado à mão no mesmo dia do objetivo do mesmo assunto: é a mesma coisa feita, e conta uma vez.
  const byGoal = (h: { habitId: string; date: DateKey }) => logs.some((l) => l.source === 'goal' && l.date === h.date && sameThing(nameOf(habits, h.habitId), l.title, l.icon));
  // Marcado nos dois aparelhos antes de juntar, o hábito pode ter dois registros no mesmo dia: conta uma vez.
  const perDay = new Map(habitLogs.filter((h) => h.value > 0).map((h) => [`${h.habitId}:${h.date}`, h]));
  for (const h of perDay.values()) push({ date: h.date, title: nameOf(habits, h.habitId), icon: iconFor(nameOf(habits, h.habitId), 'habit'), minutes: 0, source: 'habit', refId: h.habitId, from: { table: 'habitLogs', id: h.id }, ...(echoes.has(`${h.habitId}:${h.date}`) || byGoal(h) ? { echo: true as const } : {}) });
  // "Já fiz" no Hoje e depois os detalhes no módulo: é a mesma coisa, conta uma vez.
  const told = logs.filter((l) => (l.source === 'goal' || l.source === 'event' || l.source === 'task') && !l.session);
  const isNew = (id: string, date: DateKey, title: string, icon: Done['icon']) => {
    if (linked.has(id)) return false;
    const i = told.findIndex((l) => l.date === date && sameThing(l.title, title, icon));
    if (i >= 0) told.splice(i, 1);
    return i < 0;
  };
  for (const p of practice) if (isNew(p.id, p.date, nameOf(instruments, p.instrumentId), 'music')) out.push({ date: p.date, title: nameOf(instruments, p.instrumentId), icon: 'music', minutes: p.durationMin, source: 'practice', refId: p.instrumentId, from: { table: 'practiceSessions', id: p.id } });
  for (const a of activities) if (isNew(a.id, a.date, nameOf(sports, a.sportId), 'sport')) out.push({ date: a.date, title: nameOf(sports, a.sportId), icon: 'sport', minutes: a.durationMin ?? 0, source: 'sport', refId: a.sportId, from: { table: 'sportActivities', id: a.id } });
  for (const s of langs) if (isNew(s.id, s.date, nameOf(languages, s.languageId), 'language')) out.push({ date: s.date, title: nameOf(languages, s.languageId), icon: 'language', minutes: s.durationMin ?? 0, source: 'language', refId: s.languageId, from: { table: 'languageSessions', id: s.id } });
  for (const s of study) if (s.completedAt) out.push({ date: s.date, title: nameOf(subjects, s.subjectId), icon: 'study', minutes: s.actualMin ?? s.durationMin, source: 'studySession', refId: s.subjectId, from: { table: 'studySessions', id: s.id } });
  for (const f of focus) {
    if (f.actualMin < 5 || (f.ref?.type !== 'instrument' && f.ref?.type !== 'language')) continue;
    const music = f.ref.type === 'instrument';
    const title = nameOf(music ? instruments : languages, f.ref.id);
    if (isNew(f.id, f.date, title, music ? 'music' : 'language')) out.push({ date: f.date, title, icon: music ? 'music' : 'language', minutes: f.actualMin, source: music ? 'practice' : 'language', refId: f.ref.id, from: { table: 'focusSessions', id: f.id } });
  }
  // Livro com objetivo já entra pela rota; sem ele, cada dia de leitura conta uma vez.
  for (const b of books) for (const [date, n] of Object.entries(b.readLog!)) if (n > 0 && !b.refs.some((r) => r.type === 'goal') && isNew(`read:${b.id}:${date}`, date, b.title, 'book')) out.push({ date, title: b.title, icon: 'book', minutes: 0, source: 'library', refId: b.id });
  // Objetivo dentro de outro, os dois no mesmo dia: é o mesmo treino, e conta uma vez com o tempo somado.
  if (!withEchoes) {
    const inner = await db.goals.filter((g) => !!g.parentId && !g.deletedAt).toArray();
    for (const g of inner)
      for (const d of out.filter((x) => x.source === 'goal' && x.refId === g.id && !x.echo)) {
        const top = out.find((x) => x.source === 'goal' && x.refId === g.parentId && x.date === d.date && !x.echo);
        if (!top) continue;
        top.minutes += d.minutes;
        d.echo = true;
      }
  }
  return out.filter((d) => d.title && (withEchoes || !d.echo));
}

/* ---------- Sorteia para mim ---------- */

export async function loadIdeas(today: DateKey, locale: string): Promise<Array<Idea & { weight: number }>> {
  const db = getDb();
  const [history, goals, items, songs] = await Promise.all([loadHistory(), db.goals.toArray().then(live), db.libraryItems.toArray().then(live), db.songs.toArray().then(live)]);
  return allIdeas({
    today,
    locale,
    history: history.filter((d) => d.date <= today),
    books: [...goals.flatMap((g) => (g.route?.books ?? []).map((b) => ({ title: b.title, finished: b.read >= b.chapters }))), ...items.filter((i) => i.kind === 'book').map((i) => ({ title: i.title, finished: i.readStatus === 'read' }))],
    songs: songs.map((s) => s.name),
    goals: goals.filter((g) => isOpenGoal(g) && g.status !== 'paused' && !g.route?.off && !isRouteOver(g)).map((g) => ({ id: g.id, name: shortName(g.name), icon: routeOf(g).icon, minutes: routeOf(g).minutes, ...(currentBook(routeOf(g)) ? { book: currentBook(routeOf(g))!.title } : {}) })),
  });
}

const TASTE = 'drawTaste';
export async function loadTaste(): Promise<Taste> {
  const v = (await getDb().kv.get(TASTE))?.value;
  return v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === 'number')) as Taste) : {};
}
export async function tasteIdea(i: Idea, by: 1 | -1): Promise<void> {
  const db = getDb();
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: TASTE, value: learnTaste(await loadTaste(), i, by), updatedAt: nowIso() });
  });
}
/** O último humor que a pessoa contou hoje. */
export async function moodToday(today: DateKey): Promise<MoodId | null> {
  const d = await getDb().journalDays.filter((x) => !x.deletedAt && x.date === today).first();
  return d?.feels?.at(-1)?.moods[0] ?? null;
}
export const isLow = (m: MoodId | null) => !!m && MOOD[m].up <= 1;

/* ---------- Semana: escolhas de domingo e missões ---------- */

export interface WeekPlan {
  /** Semana (primeiro dia) em que as escolhas valem. */
  week: DateKey | null;
  goalIds: string[];
  /** Última semana revisada (o último dia dela). */
  closed: DateKey | null;
  /** Como foi cada semana revisada: 1 a 4. */
  moods: Record<DateKey, number>;
  /** Em que dias cada escolha ficou. */
  days?: Record<string, DateKey[]>;
  /** A mudança que a pessoa topou testar. */
  try?: WeekTry | null;
}
const KEY = 'weekPlan';
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
export async function loadWeekPlan(): Promise<WeekPlan> {
  const r = ((await getDb().kv.get(KEY))?.value ?? {}) as Partial<Record<keyof WeekPlan, unknown>>;
  const moods = r.moods && typeof r.moods === 'object' ? Object.fromEntries(Object.entries(r.moods as Record<string, unknown>).filter((e): e is [string, number] => !!date(e[0]) && typeof e[1] === 'number')) : {};
  return { week: date(r.week), closed: date(r.closed), goalIds: Array.isArray(r.goalIds) ? r.goalIds.filter((x): x is string => typeof x === 'string').slice(0, 3) : [], moods, ...(r.days && typeof r.days === 'object' ? { days: r.days as Record<string, DateKey[]> } : {}), ...(r.try && typeof r.try === 'object' ? { try: r.try as WeekTry } : {}) };
}
export const saveWeekPlan = async (p: WeekPlan) => void (await getDb().kv.put({ key: KEY, value: p, updatedAt: nowIso() }));

export async function loadMissions(today: DateKey, weekStartsOn: 0 | 1): Promise<Mission[]> {
  const db = getDb();
  const week = startOfWeek(today, weekStartsOn);
  const end = addDays(week, 6);
  const [goals, plan, logs, exams, tasks, cfg, days] = await Promise.all([
    db.goals.filter((g) => !g.deletedAt && (g.status === 'active' || g.status === 'planned')).toArray(),
    loadWeekPlan(),
    db.routeLogs.filter((l) => l.kind === 'done' && !l.deletedAt).toArray(),
    loadExams(week),
    db.tasks.filter((t) => !t.deletedAt && !t.recurrence && !!t.dueDate && t.dueDate >= week && t.dueDate <= end).toArray(),
    loadTasksConfig(),
    countedDays(today),
  ]);
  const weekCount = new Map<string, number>();
  for (const l of oncePerDay(logs, goals)) if (l.date >= week && l.date <= end) weekCount.set(l.refId!, (weekCount.get(l.refId!) ?? 0) + 1);
  // O que se faz no objetivo de dentro conta no maior, e a missão é uma só para os dois.
  const week1 = logs.filter((l) => l.source === 'goal' && l.date >= week && l.date <= end);
  const parents = goals.filter((g) => childrenOf(g.id, goals).length);
  for (const p of parents) if (routeOf(p).kind === 'rhythm') weekCount.set(p.id, new Set(familyLogs(p, goals, week1).map((l) => l.date)).size);
  const picks = plan.week === week ? plan.goalIds : [];
  const inWeek = (from: DateKey) => [...days].filter((d) => d >= from && d <= addDays(from, 6)).length;
  return buildMissions({
    week,
    goals: goals.filter((g) => picks.includes(g.id) || !parentOf(g, parents)),
    picks,
    weekCount,
    doneToday: new Set(week1.filter((l) => l.date === today).flatMap((l) => [l.refId ?? '', goals.find((g) => g.id === l.refId)?.parentId ?? ''])),
    exams: exams.map((exam) => ({ exam, done: logs.filter((l) => l.source === 'study' && l.refId === exam.key).map((l) => l.date) })),
    tasks: { total: tasks.length, done: tasks.filter((t) => isClosedKind(statusKind(cfg, t.statusId))).length },
    days: inWeek(week),
    lastWeekDays: inWeek(addDays(week, -7)),
  });
}

/** Troca o objetivo de uma missão pelo próximo que não está na lista. Devolve se havia outro. */
export async function swapMission(id: string, today: DateKey, weekStartsOn: 0 | 1): Promise<boolean> {
  const week = startOfWeek(today, weekStartsOn);
  const [plan, list, goals] = await Promise.all([loadWeekPlan(), loadMissions(today, weekStartsOn), getDb().goals.filter((g) => !g.deletedAt && (g.status === 'active' || g.status === 'planned')).toArray()]);
  const cur = list.filter((m) => m.id.startsWith('goal:')).map((m) => m.id.slice(5));
  if (!cur.includes(id)) return false;
  const all = goals.map((g) => g.id).sort();
  const at = all.indexOf(id);
  for (const next of [...all.slice(at + 1), ...all.slice(0, at)].filter((x) => !cur.includes(x))) {
    await saveWeekPlan({ ...plan, week, goalIds: cur.map((x) => (x === id ? next : x)) });
    // Objetivo pronto ou parado não vira missão: tenta o seguinte.
    if ((await loadMissions(today, weekStartsOn)).some((m) => m.id === `goal:${next}`)) return true;
  }
  await saveWeekPlan(plan);
  return false;
}

/* ---------- Filmes ---------- */

export type FilmKind = 'goal' | 'season' | 'range';
export interface FilmData {
  title: string;
  from: DateKey;
  to: DateKey;
  film: Film;
  /** Objetivos concluídos no período. */
  goals: string[];
}
export async function loadFilm(kind: FilmKind, id: string, today: DateKey): Promise<FilmData | null> {
  const db = getDb();
  const [history, goals] = await Promise.all([loadHistory(), db.goals.toArray().then(live)]);
  const finished = (from: DateKey, to: DateKey) => goals.filter((g) => g.doneAt && toDateKey(new Date(g.doneAt)) >= from && toDateKey(new Date(g.doneAt)) <= to).map((g) => g.name);
  if (kind === 'goal') {
    const g = goals.find((x) => x.id === id);
    if (!g) return null;
    const done = history.filter((d) => d.source === 'goal' && d.refId === id);
    const from = [toDateKey(new Date(g.createdAt)), ...done.map((d) => d.date)].sort()[0]!;
    return { title: g.name, from, to: g.doneAt ? toDateKey(new Date(g.doneAt)) : today, film: buildFilm(done), goals: [] };
  }
  let from: DateKey, to: DateKey, title = '';
  if (kind === 'season') {
    const e = await db.events.get(id);
    if (!e || e.deletedAt) return null;
    [from, to, title] = [e.start, e.endDate, e.title];
  } else {
    const m = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(id);
    if (!m) return null;
    [from, to] = [m[1]!, m[2]!];
  }
  return { title, from, to, film: buildFilm(history.filter((d) => d.date >= from && d.date <= to && d.date <= today)), goals: finished(from, to) };
}
