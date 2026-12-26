import { isSleep } from './night';
import type { BaseEntity } from './entity';
import { addDays, diffDays, startOfWeek, toDateKey, type DateKey } from './dates';
import { iconFor, type RouteIcon } from './routeIcons';

/* A rota do dia (V3): objetivos, compromissos, tarefas e hábitos viram as paradas de hoje. */

export type DayMode = 'free' | 'busy' | 'away';
export const DAY_MODES: readonly DayMode[] = ['free', 'busy', 'away'];
/** Quantas paradas de objetivo ele sugere (dia livre: todas; pôr mais é sempre permitido), e de quantos minutos (null = a duração do próprio objetivo). */
export const MODE_LOAD: Record<DayMode, { stops: number; minutes: number | null }> = { free: { stops: Infinity, minutes: null }, busy: { stops: 2, minutes: 10 }, away: { stops: 1, minutes: 5 } };
/** Compromissos que somam isto ou mais deixam o dia corrido. */
export const BUSY_MINUTES = 120;
/** Dias por semana que podem falhar sem quebrar a sequência. */
export const RESTS_PER_WEEK = 2;

export interface RouteBook {
  title: string;
  chapters: number;
  read: number;
  /** O que se conta, quando não são capítulos (quadrinhos em edições, livro em partes). */
  unit?: 'parts' | 'issues';
}

/** Como um objetivo entra na rota. Campo opcional do objetivo: sem ele, valem os padrões. */
export interface GoalRoute {
  icon: RouteIcon;
  kind: 'rhythm' | 'steps' | 'book';
  minutes: number;
  perWeek: number;
  books: RouteBook[];
  /** Parte do dia em que combina mais. Só muda a ordem das sugestões: nada é fixo. */
  when?: DayPart;
  /** Cor escolhida. Sem ela, vale a do assunto. */
  color?: string;
  /** Dividido em passos com dia: só entra no Hoje quando chega o dia do próximo. */
  byDate?: boolean;
  /** Fora da rota (o objetivo continua existindo). */
  off?: boolean;
}

export const DAY_PARTS = ['morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];
export const dayPart = (hour: number): DayPart => (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening');

/** Sem escolha da pessoa, a parte do dia em que ela mais faz aquilo (a partir de 3 vezes, e mais da metade delas). */
export function usualPart(hours: number[]): DayPart | undefined {
  if (hours.length < 3) return undefined;
  const parts = hours.map(dayPart);
  return DAY_PARTS.find((p) => parts.filter((x) => x === p).length > hours.length / 2);
}

export type StopSource = 'goal' | 'event' | 'task' | 'habit' | 'study';

/** Uma linha por parada concluída (dois aparelhos não se atropelam) e uma por dia com ajuste. */
export interface RouteLog extends BaseEntity {
  /** 'skip': a parada foi tirada só deste dia. */
  kind: 'done' | 'day' | 'skip';
  date: DateKey;
  title: string;
  icon: RouteIcon;
  minutes: number;
  source: StopSource | null;
  refId: string | null;
  mode: DayMode | null;
  /** Hábitos que esta parada também marcou, e quanto: desmarcar a parada devolve. */
  fed?: Array<{ id: string; value: number }>;
  /** A parada foi feita marcando o hábito na fileira ou no caderno. */
  via?: 'habit';
  /** Veio de um registro feito no módulo (prática, atividade ou sessão de idioma). */
  session?: string;
  /** O compromisso ou a tarefa que cumpriu este objetivo ("event:id:data", "task:id"). */
  of?: string;
  /** Livro e capítulos que ela avançou: desmarcar devolve. */
  read?: { title: string; count: number };
  /** Em que capítulo a leitura estava ("chapter:7"), para a parada feita dizer qual foi. */
  mark?: string;
  /** O livro da estante que ela leu, e quanto andou. */
  shelf?: { id: string; by: number };
}

export interface RouteGoal {
  id: string;
  name: string;
  route?: GoalRoute;
  milestones: Array<{ id: string; title: string; done: boolean; date?: DateKey | null }>;
}

/** Quanto cada tipo de tarefa costuma levar, para quem não disse. É um chute, e a tela trata como chute. */
const USUAL: Partial<Record<RouteIcon, number>> = { study: 45, book: 30, language: 30, music: 30, sport: 60, game: 45, code: 60, health: 60, food: 45, party: 120, trip: 60 };
export const usualMinutes = (icon: RouteIcon): number => USUAL[icon] ?? 20;

export interface Stop {
  key: string;
  /** O que acontece dentro dela (a lista da tarefa). */
  inside?: ReadonlyArray<{ id: string; text: string; done: boolean }>;
  source: StopSource;
  refId: string;
  title: string;
  /** De onde veio: o nome do objetivo, "chapter:n" num livro ou "study:parte" antes de uma prova. */
  from: string;
  icon: RouteIcon;
  minutes: number;
  /** Minutos do dia; null = sem hora marcada. */
  at: number | null;
  approx: boolean;
  /** A hora veio de "Montar meu dia": o app pode mudar quando o dia anda. */
  planned?: true;
  /** Ninguém disse quanto leva: não dá para mostrar a hora do fim. */
  guess?: true;
  done: boolean;
  /** Feita: a que horas foi, quando se sabe. */
  when?: { at: number; minutes: number; approx: boolean };
  /** Versão curta (dia corrido ou fora): não avança capítulo nem passo. */
  short: boolean;
  /** O objetivo que este compromisso ou tarefa também cumpre. */
  goal?: { id: string; name: string };
  /** O nome pede um capítulo que já foi lido, e como ele ficaria com o próximo. */
  old?: { n: number; next?: number; title?: string };
}

export function routeOf(g: Pick<RouteGoal, 'name' | 'route' | 'milestones'>): GoalRoute {
  return g.route ?? { icon: iconFor(g.name), kind: g.milestones.length ? 'steps' : 'rhythm', minutes: 25, perWeek: 3, books: [] };
}

/** "chapter:7" ou "chapter:7:issues": a tela escreve no idioma da pessoa. */
export const chapterMark = (b: RouteBook): string => `chapter:${b.read + 1}${b.unit ? `:${b.unit}` : ''}`;
export function readMark(from: string): { n: string; unit: 'chapters' | 'parts' | 'issues' } | null {
  const m = /^chapter:(\d+)(?::(parts|issues))?$/.exec(from);
  return m ? { n: m[1]!, unit: (m[2] as 'parts' | 'issues' | undefined) ?? 'chapters' } : null;
}
export const currentBook = (r: GoalRoute): RouteBook | undefined => r.books.find((b) => b.read < b.chapters);

/** O que fazer agora neste objetivo. Livro: `from` leva "chapter:n", que a tela escreve no idioma da pessoa. */
export function nextStep(g: RouteGoal): { text: string; from: string } {
  const r = routeOf(g);
  if (r.kind === 'book') {
    const b = currentBook(r);
    if (b) return { text: b.title, from: chapterMark(b) };
  }
  if (r.kind === 'steps') {
    const m = g.milestones.find((x) => !x.done);
    if (m) return { text: m.title, from: g.name };
  }
  return { text: g.name, from: '' };
}

/** Livro lido até o fim não pede mais paradas. */
/** Dividido em passos com dia: o que já chegou o dia. `null` é o objetivo comum, que segue o ritmo da semana. */
export function stepIsDue(g: Pick<RouteGoal, 'name' | 'route' | 'milestones'>, date: DateKey): boolean | null {
  if (!g.route?.byDate) return null;
  const m = g.milestones.find((x) => !x.done);
  return !m ? false : !m.date || m.date <= date;
}

export const isRouteOver = (g: RouteGoal) => {
  const r = routeOf(g);
  return !!r.off || (r.kind === 'book' && r.books.length > 0 && !currentBook(r));
};

const FEASTS: Record<string, 'xmasEve' | 'xmas' | 'nyEve' | 'ny'> = { '12-24': 'xmasEve', '12-25': 'xmas', '12-31': 'nyEve', '01-01': 'ny' };
/** O nome sem o prazo escrito junto ("… até o final das férias"). */
export const shortName = (name: string) => name.replace(/,?\s+(?:at[ée]|until|by)\s+(?:o\s+|the\s+)?(?:fim|final|end)\s+(?:d[ae]s\s+|of\s+(?:the\s+|my\s+)?)(?:minhas\s+)?(?:f[ée]rias|vacation|holidays)\.?$/i, '') || name;

export const feastOf = (date: DateKey) => FEASTS[date.slice(5)] ?? null;

export function dayMode(date: DateKey, o: { override: DayMode | null; away: boolean; busyMin: number; season?: DayMode | null }): DayMode {
  if (o.override) return o.override;
  if (o.season === 'away') return 'away';
  if (o.away || feastOf(date)) return 'away';
  return o.busyMin >= BUSY_MINUTES ? 'busy' : (o.season ?? 'free');
}

export interface DayInput {
  /** Madrugada, e ainda sem o boa noite. */
  bedtime?: boolean;
  date: DateKey;
  mode: DayMode;
  goals: RouteGoal[];
  /** Paradas de cada objetivo já feitas nesta semana. */
  weekCount: ReadonlyMap<string, number>;
  /** Compromissos, tarefas e hábitos do dia, ainda por fazer. */
  fixed: Stop[];
  logs: RouteLog[];
  /** Objetivos que a pessoa pôs a mais neste dia: entram mesmo fora do limite ou com a semana cumprida. */
  extra?: readonly string[];
  /** "Depois vou ler": a hora, mais ou menos, dos objetivos postos hoje. */
  goalAt?: Readonly<Record<string, number>>;
  /** Horas de "Montar meu dia", por parada. A hora que a pessoa disse vale mais. */
  planAt?: Readonly<Record<string, number>>;
  /** Escolhidos para a semana: num dia curto, entram antes dos outros. */
  first?: readonly string[];
  /** A ordem que a pessoa disse para hoje (chaves das paradas): vem antes de qualquer sugestão. */
  order?: readonly string[];
  /** Parte do dia agora e a de cada objetivo: o que combina com a hora vem primeiro. */
  now?: DayPart;
  /** Do que já foi feito e tinha hora marcada: em que minuto do dia acabou (id do registro). */
  ended?: ReadonlyMap<string, number>;
  parts?: ReadonlyMap<string, DayPart>;
}

const LATE = 45;
/** Marcado bem depois da hora ("tomei açaí às 15h30", às 20h45): volta para o lugar dele no dia. O resto fica na ordem em que foi feito. */
function backInTime(done: Stop[], logs: RouteLog[], ended: ReadonlyMap<string, number>) {
  const marked = new Map(
    logs.map((l) => {
      const d = new Date(l.createdAt);
      return [l.id, toDateKey(d) > l.date ? 1440 : d.getHours() * 60 + d.getMinutes()] as const;
    }),
  );
  const when = (id: string) => Math.min(marked.get(id)!, ended.get(id) ?? 1440);
  for (const s of [...done]) {
    if (marked.get(s.key)! - when(s.key) < LATE) continue;
    const from = done.indexOf(s);
    let to = from;
    while (to > 0 && when(done[to - 1]!.key) > when(s.key)) to--;
    done.splice(to, 0, ...done.splice(from, 1));
  }
}

/**
 * Monta o dia: o que já foi feito, depois compromissos e objetivos em ordem de hora. Os objetivos entram
 * em rodízio (muda a cada dia, igual em todos os aparelhos); quem já cumpriu a semana dá a vez.
 */
export function buildDay(o: DayInput): Stop[] {
  const load = MODE_LOAD[o.mode];
  const logs = o.logs.filter((l) => l.kind === 'done' && l.date === o.date && !l.deletedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done: Stop[] = logs.map((l) => ({ key: l.id, source: l.source ?? 'task', refId: l.refId ?? '', title: l.title, from: l.mark ?? '', icon: l.icon, minutes: l.minutes, at: null, approx: false, done: true, short: false }));
  if (o.ended?.size) backInTime(done, logs, o.ended);
  const doneGoals = new Set(logs.filter((l) => l.source === 'goal').map((l) => l.refId));

  const pool = o.goals.filter((g) => !isRouteOver(g)).sort((a, b) => a.id.localeCompare(b.id));
  const extra = new Set(o.extra);
  // O compromisso que já é o objetivo do dia ("ler às 21h") entra no lugar da parada dele.
  const held = new Set(o.fixed.flatMap((f) => (f.goal ? [f.goal.id] : [])));
  const n = pool.length;
  const shift = n ? (((diffDays(o.date, '2026-01-05') * Math.min(load.stops, 8)) % n) + n) % n : 0;
  const goals: Stop[] = pool
    .map((_, i) => pool[(i + shift) % n]!)
    .filter((g) => !extra.has(g.id) && !held.has(g.id) && !doneGoals.has(g.id) && (o.weekCount.get(g.id) ?? 0) < routeOf(g).perWeek)
    .sort((a, b) => +!!o.first?.includes(b.id) - +!!o.first?.includes(a.id))
    .slice(0, Math.max(0, load.stops - doneGoals.size - held.size))
    .concat(pool.filter((g) => extra.has(g.id) && !held.has(g.id)))
    .map((g) => {
      const r = routeOf(g);
      const s = nextStep(g);
      return { key: `goal:${g.id}`, source: 'goal', refId: g.id, title: load.minutes && !r.byDate ? g.name : s.text, from: load.minutes && !r.byDate ? '' : s.from, icon: r.icon, minutes: load.minutes ?? r.minutes, at: o.goalAt?.[g.id] ?? null, approx: !!o.goalAt?.[g.id], done: false, short: load.minutes !== null };
    });

  const both = [...o.fixed, ...goals].map((s): Stop => (s.at === null && o.planAt?.[s.key] !== undefined ? { ...s, at: o.planAt[s.key]!, approx: true, planned: true } : s));
  const timed = both.filter((f) => f.at !== null).sort((a, b) => a.at! - b.at!);
  const flow = both.filter((f) => f.at === null);
  if (o.now) {
    const now = DAY_PARTS.indexOf(o.now);
    // Combina com agora, sem preferência, mais tarde, já passou (continua ali, só que por último).
    const rank = (s: Stop) => {
      const p = s.source === 'goal' ? o.parts?.get(s.refId) : undefined;
      if (!p) return 1;
      const d = DAY_PARTS.indexOf(p) - now;
      return d === 0 ? 0 : d > 0 ? 1 + d : 4;
    };
    flow.sort((a, b) => rank(a) - rank(b));
  }
  if (o.order?.length) {
    const place = (s: Stop) => (o.order!.indexOf(s.key) + 1 || o.order!.length + 1);
    flow.sort((a, b) => place(a) - place(b));
  }
  const out: Stop[] = [];
  // O que não tem hora se encaixa entre os compromissos, a partir das 10h.
  let clock = 10 * 60;
  while (timed.length || flow.length) {
    if (timed.length && (!flow.length || timed[0]!.at! < clock + flow[0]!.minutes)) {
      const e = timed.shift()!;
      out.push(e);
      clock = Math.max(clock, e.at! + e.minutes);
    } else {
      const f = flow.shift()!;
      out.push(f);
      clock += f.minutes + 30;
    }
  }
  // Dormir sem hora é o fim do dia, ou a primeira coisa se já é madrugada.
  const bed = out.filter((s) => s.at === null && s.source !== 'goal' && isSleep(s.title));
  const rest = out.filter((s) => !bed.includes(s));
  return [...done, ...(o.bedtime ? [...bed, ...rest] : [...rest, ...bed])];
}

export interface Streak {
  days: number;
  /** Folgas que ainda sobram nesta semana. */
  rests: number;
  todayCounts: boolean;
  /** Dias que viraram folga sem quebrar a sequência. */
  rested: DateKey[];
  week: Array<{ date: DateKey; state: 'done' | 'rest' | 'today' | 'future' | 'none' }>;
}

/**
 * Dias seguidos com pelo menos uma coisa feita. Até 2 dias por semana podem falhar: viram folga sozinhos,
 * sem precisar avisar. Hoje ainda em aberto não conta nem quebra.
 */
export function computeStreak(counted: ReadonlySet<DateKey>, today: DateKey, weekStartsOn: 0 | 1): Streak {
  const first = [...counted].sort()[0];
  const used = new Map<DateKey, number>();
  const rested = new Set<DateKey>();
  let days = counted.has(today) ? 1 : 0;
  if (first)
    for (let d = addDays(today, -1); d >= first; d = addDays(d, -1)) {
      if (counted.has(d)) {
        days++;
        continue;
      }
      const w = startOfWeek(d, weekStartsOn);
      const u = used.get(w) ?? 0;
      if (u >= RESTS_PER_WEEK) break;
      used.set(w, u + 1);
      rested.add(d);
    }
  const w0 = startOfWeek(today, weekStartsOn);
  // Folga só existe entre dias feitos: antes do primeiro dia da sequência, ninguém gastou nada.
  const oldest = [...counted].filter((d) => d <= today).sort((a, b) => b.localeCompare(a))[days - 1];
  const spent = oldest ? [...rested].filter((d) => d > oldest) : [];
  const week = Array.from({ length: 7 }, (_, i) => addDays(w0, i)).map((date) => ({
    date,
    state: counted.has(date) ? ('done' as const) : date === today ? ('today' as const) : date > today ? ('future' as const) : spent.includes(date) ? ('rest' as const) : ('none' as const),
  }));
  return { days, rested: spent, rests: RESTS_PER_WEEK - spent.filter((d) => d >= w0).length, todayCounts: counted.has(today), week };
}

/** Marcos da sequência. */
export const MARKS = [3, 7, 14, 30, 50, 100, 200, 365] as const;
/** Depois de um ano, um marco a cada 100 dias. */
export const nextMark = (days: number): number => MARKS.find((m) => m > days) ?? Math.floor(days / 100) * 100 + 100;

/** A maior sequência já feita, com a mesma regra de folgas. */
export function bestStreak(counted: ReadonlySet<DateKey>, weekStartsOn: 0 | 1): number {
  let best = 0;
  // Só o último dia de cada trecho interessa: os do meio têm sequência menor.
  for (const d of counted) if (!counted.has(addDays(d, 1))) best = Math.max(best, computeStreak(counted, d, weekStartsOn).days);
  return best;
}

/** 170 → "2h50". */
export const longTime = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`);
