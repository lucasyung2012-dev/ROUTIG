import { z } from 'zod';
import type { BaseEntity } from './entity';
import { addDays, toDateKey, type DateKey } from './dates';
import type { FocusSession } from './focus';
import type { Goal } from './goals';
import { sameThing } from './habitLink';
import type { Done } from './history';
import { shortName } from './route';
import type { RouteIcon } from './routeIcons';
import type { Habit, HabitLog } from './habits';
import type { Instrument, Song } from './music';
import type { Sport, SportActivity } from './sports';

/* ---------- Interesses (Parte 21.2–21.4) ---------- */

/** Status escolhido pelo usuário; nunca inferido (Parte 21.4). */
export const INTEREST_STATUSES = ['exploring', 'developing', 'consolidated', 'paused'] as const;
export type InterestStatus = (typeof INTEREST_STATUSES)[number];

/** Categorias sugeridas (Parte 21.2). Personalizadas ficam no kv e têm id `cat_…`. */
export const BUILTIN_INTEREST_CATEGORIES = ['technology', 'science', 'engineering', 'languages', 'music', 'sports', 'reading', 'culture', 'creativity', 'finance', 'other'] as const;
export type BuiltinInterestCategory = (typeof BUILTIN_INTEREST_CATEGORIES)[number];

/** Ícones que o usuário pode escolher (nomes do Lucide, desenhados na tela de interesses). */
export const INTEREST_ICONS = ['sparkles', 'cpu', 'flask', 'wrench', 'languages', 'music', 'trophy', 'book', 'palette', 'lightbulb', 'piggy', 'globe', 'camera', 'gamepad', 'heart', 'star'] as const;
export type InterestIcon = (typeof INTEREST_ICONS)[number];

export interface InterestCategory {
  id: string;
  name: string;
}

export interface Interest extends BaseEntity {
  name: string;
  description: string;
  categoryId: string;
  icon: InterestIcon;
  color: string;
  coverFileId: string | null;
  startDate: DateKey | null;
  status: InterestStatus;
  /** Objetivos em texto (a ligação com Goals chega com o módulo Goals). */
  objectives: string[];
  /** Ligações por id: o registro continua no módulo dele, nada é copiado. */
  projectIds: string[];
  noteIds: string[];
}

export type InterestInput = Pick<Interest, 'name' | 'description' | 'categoryId' | 'icon' | 'color' | 'coverFileId' | 'startDate' | 'status' | 'objectives' | 'projectIds' | 'noteIds'>;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const interestInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(2000),
  categoryId: z.string().min(1).max(60),
  icon: z.enum(INTEREST_ICONS),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  coverFileId: z.string().nullable(),
  startDate: dateKey.nullable(),
  status: z.enum(INTEREST_STATUSES),
  objectives: z.array(z.string().trim().min(1).max(200)).max(30),
  projectIds: z.array(z.string()).max(100),
  noteIds: z.array(z.string()).max(200),
});

export function emptyInterestInput(): InterestInput {
  return { name: '', description: '', categoryId: 'other', icon: 'sparkles', color: '#7357F6', coverFileId: null, startDate: null, status: 'exploring', objectives: [], projectIds: [], noteIds: [] };
}

export function isBuiltinCategory(id: string): id is BuiltinInterestCategory {
  return (BUILTIN_INTEREST_CATEGORIES as readonly string[]).includes(id);
}

/* ---------- Minha história (Parte 21.6) ---------- */

/** Registro escrito pelo usuário na linha do tempo. */
export interface HistoryEntry extends BaseEntity {
  date: DateKey;
  title: string;
  description: string;
}

/** O usuário pode renomear ou ocultar qualquer registro, inclusive os automáticos. */
export interface TimelineOverride {
  title?: string;
  hidden?: boolean;
}

export type TimelineKind = 'manual' | 'interestStart' | 'projectCreated' | 'projectDone' | 'milestoneDone' | 'first' | 'count' | 'run' | 'goalDone' | 'bookDone' | 'songDone';

export interface TimelineItem {
  /** Chave estável: `kind:id` (ou `kind:projeto:marco`). */
  key: string;
  kind: TimelineKind;
  date: DateKey;
  title: string;
  /** Vezes (count) ou dias seguidos (run). */
  n?: number;
  /** Contexto: nome do projeto do marco, por exemplo. */
  context?: string;
  href: string;
  hidden: boolean;
  edited: boolean;
}

export interface TimelineSources {
  manual: Pick<HistoryEntry, 'id' | 'date' | 'title' | 'deletedAt'>[];
  interests: Pick<Interest, 'id' | 'name' | 'startDate' | 'deletedAt'>[];
  projects: {
    id: string;
    name: string;
    createdAt: string;
    deletedAt: string | null;
    status: string;
    /** Quando o status virou "concluído" (do histórico); null se não se sabe. */
    doneAt: string | null;
    milestones: { id: string; title: string; done: boolean; doneAt: string | null }[];
  }[];
}

export type Moment = Omit<TimelineItem, 'hidden' | 'edited'>;
const COUNTS = [10, 25, 50, 100, 200, 365];
const RUNS = [7, 30, 100, 365];
/** Onde cada coisa mora, para abrir com um toque. */
const HOME: Record<string, string> = { goal: '/goals/', practice: '/music/', sport: '/sports/', language: '/languages/', habit: '/habits/', library: '/library/' };

/** Os momentos que os registros já contam sozinhos: o primeiro dia, a 10ª vez, as sequências e o que foi terminado. */
export function bigMoments(o: {
  history: readonly Done[];
  goals: ReadonlyArray<{ id: string; name: string; doneAt: string | null }>;
  books: ReadonlyArray<{ id: string; title: string; date: DateKey }>;
  songs: ReadonlyArray<{ id: string; instrumentId: string; name: string; date: DateKey }>;
  /** Quantos dias seguidos a sequência tinha em cada dia que conta. */
  runs: ReadonlyArray<{ date: DateKey; days: number }>;
}): Moment[] {
  const out: Moment[] = [];
  const list = [...o.history].sort((a, b) => a.date.localeCompare(b.date));
  if (list[0]) out.push({ key: 'first:day', kind: 'first', date: list[0].date, title: list[0].title, href: '' });
  const times = new Map<string, number>();
  for (const d of list) {
    if (!HOME[d.source] || !d.refId) continue;
    const k = `${d.source}:${d.refId}`;
    const n = (times.get(k) ?? 0) + 1;
    times.set(k, n);
    if (COUNTS.includes(n)) out.push({ key: `count:${k}:${n}`, kind: 'count', date: d.date, title: shortName(d.title), n, href: `${HOME[d.source]}${d.refId}` });
  }
  for (const n of RUNS) {
    const first = o.runs.filter((r) => r.days >= n).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (first) out.push({ key: `run:${n}`, kind: 'run', date: first.date, title: '', n, href: '' });
  }
  for (const g of o.goals) if (g.doneAt) out.push({ key: `goalDone:${g.id}`, kind: 'goalDone', date: toDateKey(new Date(g.doneAt)), title: shortName(g.name), href: `/goals/${g.id}` });
  for (const b of o.books) out.push({ key: `bookDone:${b.id}`, kind: 'bookDone', date: b.date, title: b.title, href: `/library/${b.id}` });
  for (const s of o.songs) out.push({ key: `songDone:${s.id}`, kind: 'songDone', date: s.date, title: s.name, href: `/music/${s.instrumentId}/songs/${s.id}` });
  return out;
}

/** O que a pessoa faz de verdade e ainda não está nos interesses. */
const LIKE: Partial<Record<RouteIcon, { categoryId: BuiltinInterestCategory; icon: InterestIcon; color: string }>> = {
  music: { categoryId: 'music', icon: 'music', color: '#A32A60' },
  language: { categoryId: 'languages', icon: 'languages', color: '#0F766E' },
  sport: { categoryId: 'sports', icon: 'trophy', color: '#0D7A5F' },
  book: { categoryId: 'reading', icon: 'book', color: '#8A4B16' },
  code: { categoryId: 'technology', icon: 'cpu', color: '#2A5FC0' },
  game: { categoryId: 'creativity', icon: 'gamepad', color: '#6542E0' },
  study: { categoryId: 'science', icon: 'flask', color: '#6A35D4' },
};
export function suggestInterests(history: readonly Done[], interests: ReadonlyArray<Pick<Interest, 'name'>>, limit = 5): InterestInput[] {
  const by = new Map<string, { d: Done; name: string; count: number; first: DateKey }>();
  for (const d of history) {
    if (!['practice', 'sport', 'language', 'goal'].includes(d.source) || !LIKE[d.icon]) continue;
    const name = shortName(d.title);
    const k = [...by.keys()].find((x) => sameThing(by.get(x)!.name, name, d.icon) || sameThing(name, by.get(x)!.name, by.get(x)!.d.icon)) ?? name.toLowerCase();
    const cur = by.get(k);
    // "Violão" diz melhor que "Tocar violão": fica o nome mais curto.
    by.set(k, { d, name: cur && cur.name.length <= name.length ? cur.name : name, count: (cur?.count ?? 0) + 1, first: cur && cur.first < d.date ? cur.first : d.date });
  }
  return [...by.values()]
    .filter((x) => x.count >= 2 && !interests.some((i) => i.name.trim().toLowerCase() === x.name.toLowerCase() || sameThing(i.name, x.name, x.d.icon) || sameThing(x.name, i.name, x.d.icon)))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((x) => ({ ...emptyInterestInput(), ...LIKE[x.d.icon]!, name: x.name.slice(0, 80), status: 'developing', startDate: x.first }));
}

/** Monta a linha do tempo só com dados reais, do mais recente para o mais antigo. */
export function buildTimeline(src: TimelineSources, overrides: Record<string, TimelineOverride>, moments: readonly Moment[] = []): TimelineItem[] {
  const raw: Moment[] = [...moments];
  for (const m of src.manual) if (!m.deletedAt) raw.push({ key: `manual:${m.id}`, kind: 'manual', date: m.date, title: m.title, href: '' });
  for (const i of src.interests) if (!i.deletedAt && i.startDate) raw.push({ key: `interestStart:${i.id}`, kind: 'interestStart', date: i.startDate, title: i.name, href: `/profile/interests/${i.id}` });
  for (const p of src.projects) {
    if (p.deletedAt) continue;
    const href = `/projects/${p.id}`;
    raw.push({ key: `projectCreated:${p.id}`, kind: 'projectCreated', date: toDateKey(new Date(p.createdAt)), title: p.name, href });
    if (p.status === 'done' && p.doneAt) raw.push({ key: `projectDone:${p.id}`, kind: 'projectDone', date: toDateKey(new Date(p.doneAt)), title: p.name, href });
    for (const m of p.milestones)
      if (m.done && m.doneAt) raw.push({ key: `milestoneDone:${p.id}:${m.id}`, kind: 'milestoneDone', date: toDateKey(new Date(m.doneAt)), title: m.title, context: p.name, href });
  }
  return raw
    .map((r) => {
      const o = overrides[r.key];
      return { ...r, title: o?.title?.trim() || r.title, hidden: !!o?.hidden, edited: !!o?.title?.trim() };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

/* ---------- Minha evolução (Parte 21.5) ---------- */

export interface WeekBucket {
  /** Segunda-feira da semana. */
  start: DateKey;
  count: number;
}

/** Segunda-feira da semana de uma data. */
export function weekStart(day: DateKey): DateKey {
  const d = new Date(`${day}T12:00:00`);
  const dow = (d.getDay() + 6) % 7;
  return addDays(day, -dow);
}

/** Conta datas por semana nas últimas `weeks` semanas (inclui a atual). Datas fora do período são ignoradas. */
export function countByWeek(dates: DateKey[], today: DateKey, weeks: number): WeekBucket[] {
  const last = weekStart(today);
  const buckets: WeekBucket[] = Array.from({ length: weeks }, (_, i) => ({ start: addDays(last, -7 * (weeks - 1 - i)), count: 0 }));
  const index = new Map(buckets.map((b, i) => [b.start, i]));
  for (const d of dates) {
    const i = index.get(weekStart(d));
    if (i !== undefined) buckets[i]!.count++;
  }
  return buckets;
}

/* ---------- Minha evolução: os outros módulos ---------- */

export const EVOLUTION_MODULES = ['habits', 'focus', 'goals', 'music', 'sports'] as const;
export type EvolutionModule = (typeof EVOLUTION_MODULES)[number];

export interface EvolutionModuleData {
  habits: Array<Pick<Habit, 'id' | 'deletedAt'>>;
  habitLogs: Array<Pick<HabitLog, 'habitId' | 'deletedAt'>>;
  focus: Array<Pick<FocusSession, 'actualMin' | 'deletedAt'>>;
  goals: Array<Pick<Goal, 'status' | 'deletedAt'>>;
  instruments: Array<Pick<Instrument, 'id' | 'deletedAt'>>;
  songs: Array<Pick<Song, 'instrumentId' | 'status' | 'deletedAt'>>;
  sports: Array<Pick<Sport, 'id' | 'deletedAt'>>;
  activities: Array<Pick<SportActivity, 'sportId' | 'deletedAt'>>;
}

/**
 * Um número por módulo, contado agora a partir dos registros (nada fora da Lixeira): registros de hábitos,
 * minutos de foco, objetivos concluídos, músicas dominadas e atividades de esporte. Só entra o módulo que tem
 * algum registro (um hábito, uma sessão, um objetivo, um instrumento ou um esporte).
 */
export function moduleEvolution(d: EvolutionModuleData): Array<{ module: EvolutionModule; value: number }> {
  const habitIds = new Set(d.habits.filter((h) => !h.deletedAt).map((h) => h.id));
  const focus = d.focus.filter((s) => !s.deletedAt);
  const goals = d.goals.filter((g) => !g.deletedAt);
  const instrumentIds = new Set(d.instruments.filter((i) => !i.deletedAt).map((i) => i.id));
  const sportIds = new Set(d.sports.filter((s) => !s.deletedAt).map((s) => s.id));
  const out: Array<{ module: EvolutionModule; value: number }> = [];
  if (habitIds.size) out.push({ module: 'habits', value: d.habitLogs.filter((l) => !l.deletedAt && habitIds.has(l.habitId)).length });
  if (focus.length) out.push({ module: 'focus', value: focus.reduce((a, s) => a + s.actualMin, 0) });
  if (goals.length) out.push({ module: 'goals', value: goals.filter((g) => g.status === 'done').length });
  if (instrumentIds.size) out.push({ module: 'music', value: d.songs.filter((s) => !s.deletedAt && instrumentIds.has(s.instrumentId) && s.status === 'mastered').length });
  if (sportIds.size) out.push({ module: 'sports', value: d.activities.filter((a) => !a.deletedAt && sportIds.has(a.sportId)).length });
  return out;
}
