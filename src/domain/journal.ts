import { daysInMonth, type DateKey } from './dates';
import type { BaseEntity } from './entity';
import { everyday } from './everyday';
import { cleanFeels, upOf, type Feel } from './moods';
import type { DoneFrom } from './history';
import type { RouteIcon } from './routeIcons';

/** O que a pessoa escreve no caderno. O resto da folha (hábitos, paradas, compromissos) vem dos módulos, sem cópia. */
export interface JournalDay extends BaseEntity {
  date: DateKey;
  /** 0 (péssimo) a 4 (ótimo): sai de `feels` e serve para comparar os dias. */
  mood: number | null;
  /** Como a pessoa disse que estava, na ordem do dia. */
  feels?: Feel[];
  /** Dormiu e acordou, em minutos do dia. */
  bed: number | null;
  wake: number | null;
  /** Horas de tela, com os minutos (2,5 = 2h30). */
  screen: number | null;
  phrase: string;
  photoId: string | null;
  /** O que a pessoa contou do dia, na ordem. */
  lines?: JournalLine[];
  /** Quando cada parte mudou por último ("phrase", "lines:<id>"), para juntar dois aparelhos (journalMerge.ts). */
  when?: Record<string, string>;
}
export interface JournalLine {
  id: string;
  text: string;
  icon: RouteIcon;
  /** Minutos do dia; null = sem hora. */
  at: number | null;
  approx: boolean;
  minutes: number;
  /** Objetivo ou hábito que ela marcou ("goal:id"): os dois viram uma linha só. */
  ref?: string;
  /** Outras anotações da mesma coisa que esta linha juntou ("event:id:data", "task:id"). */
  also?: string[];
  /** A linha dentro da qual isto aconteceu ("Monopoly" dentro do shopping). */
  of?: string;
}
/** Com hora, entra no lugar certo; sem hora, fica depois do que foi contado antes. */
export function placeLine(lines: readonly JournalLine[], l: JournalLine): JournalLine[] {
  const rest = lines.filter((x) => x.id !== l.id);
  const i = l.at === null ? -1 : rest.findIndex((x) => x.at !== null && x.at > l.at!);
  return i < 0 ? [...rest, l] : [...rest.slice(0, i), l, ...rest.slice(i)];
}
export type JournalPatch = Partial<Pick<JournalDay, 'mood' | 'bed' | 'wake' | 'screen' | 'phrase' | 'photoId' | 'feels'>>;

export const PHRASE_MAX = 1000;

const whole = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null);
export function cleanPatch(p: JournalPatch): JournalPatch {
  const out: JournalPatch = {};
  if ('mood' in p) out.mood = whole(p.mood, 0, 4);
  if (p.feels) {
    out.feels = cleanFeels(p.feels);
    const last = out.feels.at(-1);
    out.mood = last ? Math.round(upOf(last.moods)) : null;
  }
  if ('bed' in p) out.bed = whole(p.bed, 0, 1439);
  if ('wake' in p) out.wake = whole(p.wake, 0, 1439);
  if ('screen' in p) {
    const min = whole(p.screen === null || p.screen === undefined ? null : p.screen * 60, 0, 1440);
    out.screen = min === null ? null : min / 60;
  }
  if ('phrase' in p) out.phrase = (p.phrase ?? '').slice(0, PHRASE_MAX);
  if ('photoId' in p) out.photoId = p.photoId ?? null;
  return out;
}

/* ---------- Sono ---------- */

export const sleepHours = (d: Pick<JournalDay, 'bed' | 'wake'> | null): number | null => (!d || d.bed === null || d.wake === null ? null : ((d.wake - d.bed + 1440) % 1440) / 60);
export const clock = (min: number): string => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const hoursText = (h: number): string => {
  if (h > 0 && h < 1) return `${Math.round(h * 60)} min`;
  const m = Math.round(h * 60);
  return m % 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m / 60}h`;
};

/* ---------- Mês ---------- */

/** "2026-12" → todos os dias do mês. */
export const monthDays = (month: string): DateKey[] => Array.from({ length: daysInMonth(+month.slice(0, 4), +month.slice(5) - 1) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
export const shiftMonth = (month: string, by: number): string => {
  const n = +month.slice(0, 4) * 12 + +month.slice(5) - 1 + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
};

export interface JournalThing {
  key: string;
  title: string;
  icon: RouteIcon;
  done: boolean;
  time: string | null;
  minutes: number;
  approx?: boolean;
  /** A linha contada pela pessoa: dá para corrigir. */
  line?: JournalLine;
  /** De onde veio o que foi feito, para poder apagar. */
  from?: DoneFrom;
  /** O resto que ela juntou e que sai junto ao apagar. */
  more?: DoneFrom[];
  /** A hora em que foi marcado, para sugerir. */
  stamp?: number;
  /** Compromisso do calendário que ainda não foi marcado como feito. */
  event?: string;
}
export interface JournalSheet {
  date: DateKey;
  entry: JournalDay | null;
  /** Hábitos feitos no dia. */
  habits: string[];
  /** Hábitos que são deste dia: "ler de segunda a sexta" não conta no domingo. Sem isso, valem todos. */
  due?: string[];
  things: JournalThing[];
  /** A hora em que foi dormir no fim deste dia. Fica guardada na folha seguinte, junto com a de acordar. */
  nextBed?: number | null;
  /** Quantas coisas feitas, com os hábitos. */
  count: number;
}

/** Capítulo e "versão curta" não separam a mesma coisa. */
const base = (t: string) => t.replace(/\s*[:,]\s*(cap[ií]tulo|chapter)\s+\d+$/i, '').replace(/,\s*(versão curta|short version)$/i, '');

export type Finding =
  | { kind: 'sleep' | 'screen'; more: number; less: number; limit: number }
  | { kind: 'mood'; thing: string }
  | { kind: 'pair'; thing: string; other: string };

const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
/** Só vira descoberta com pelo menos 3 dias de cada lado e uma diferença que dá para notar. */
const MIN = 3;

export function findings(days: JournalSheet[]): Finding[] {
  const out: Finding[] = [];
  const compare = (kind: 'sleep' | 'screen', limit: number, of: (d: JournalSheet) => number | null, good: (v: number) => boolean) => {
    const known = days.filter((d) => of(d) !== null);
    const a = known.filter((d) => good(of(d)!)).map((d) => d.count);
    const b = known.filter((d) => !good(of(d)!)).map((d) => d.count);
    if (a.length < MIN || b.length < MIN) return;
    const [more, less] = [avg(a), avg(b)];
    if (more - less >= 0.5 && more >= less * 1.2) out.push({ kind, more, less, limit });
  };
  compare('sleep', 8, (d) => sleepHours(d.entry), (v) => v >= 8);
  compare('screen', 3, (d) => d.entry?.screen ?? null, (v) => v <= 3);

  const sets = days.filter((d) => d.count > 0).map((d) => ({ mood: d.entry?.mood ?? null, has: new Set(d.things.filter((x) => x.done && !everyday(x.title)).map((x) => base(x.title))) }));
  const names = [...new Set(sets.flatMap((s) => [...s.has]))];
  let best: { thing: string; gap: number } | null = null;
  const felt = sets.filter((s) => s.mood !== null);
  for (const thing of names) {
    const a = felt.filter((s) => s.has.has(thing)).map((s) => s.mood!);
    const b = felt.filter((s) => !s.has.has(thing)).map((s) => s.mood!);
    if (a.length < MIN || b.length < MIN) continue;
    const gap = avg(a) - avg(b);
    if (gap >= 0.6 && gap > (best?.gap ?? 0)) best = { thing, gap };
  }
  if (best) out.push({ kind: 'mood', thing: best.thing });

  let pair: { thing: string; other: string; lift: number } | null = null;
  for (const thing of names)
    for (const other of names) {
      if (thing === other) continue;
      const a = sets.filter((s) => s.has.has(thing));
      const rest = sets.filter((s) => !s.has.has(thing));
      const both = a.filter((s) => s.has.has(other)).length;
      if (both < MIN + 1 || rest.length < MIN) continue;
      const lift = both / a.length - rest.filter((s) => s.has.has(other)).length / rest.length;
      if (both / a.length >= 0.7 && lift >= 0.3 && lift > (pair?.lift ?? 0)) pair = { thing, other, lift };
    }
  if (pair) out.push({ kind: 'pair', thing: pair.thing, other: pair.other });
  return out;
}

/** Adesivos da capa: um por assunto que a pessoa mais fez no mês (a partir de 3 vezes), do maior para o menor. */
export function stickers(days: JournalSheet[]): Array<{ icon: RouteIcon; count: number }> {
  const by = new Map<RouteIcon, number>();
  for (const d of days) for (const x of d.things) if (x.done && x.icon !== 'task') by.set(x.icon, (by.get(x.icon) ?? 0) + 1);
  return [...by].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([icon, count]) => ({ icon, count }));
}
