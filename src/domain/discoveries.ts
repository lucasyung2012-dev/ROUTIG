import { diffDays, type DateKey } from './dates';
import { everyday } from './everyday';
import { findings, sleepHours, type Finding, type JournalSheet, type JournalThing } from './journal';

/* O que os dias da pessoa mostram quando comparados. Sem dias suficientes de cada lado, não diz nada. */

export type DayPart = 'morning' | 'afternoon' | 'night';
export type Discovery = Finding | { kind: 'sleepMood' } | { kind: 'time'; thing: string; part: DayPart; count: number; of: number } | { kind: 'weekday'; day: number; more: number; usual: number };

const MIN = 3;
const avg = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const partOf = (time: string): DayPart => {
  const h = Number(time.slice(0, 2));
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : 'night';
};

/** Dormir bem e acordar bem: compara o humor, e não quantas coisas foram feitas. */
function sleepMood(days: readonly JournalSheet[]): Discovery[] {
  const known = days.flatMap((d) => {
    const h = sleepHours(d.entry);
    return h !== null && d.entry?.mood != null ? [{ h, mood: d.entry.mood }] : [];
  });
  const [a, b] = [known.filter((x) => x.h >= 8), known.filter((x) => x.h < 8)];
  return a.length >= MIN && b.length >= MIN && avg(a.map((x) => x.mood)) - avg(b.map((x) => x.mood)) >= 0.6 ? [{ kind: 'sleepMood' }] : [];
}

/** "Ler é quase sempre à noite". Só vale a hora que a pessoa contou. */
function habitTime(days: readonly JournalSheet[], nameOf: (x: JournalThing) => string | null): Discovery[] {
  const by = new Map<string, Map<DateKey, DayPart>>();
  for (const d of days)
    for (const x of d.things) {
      const name = x.done && x.time && !everyday(x.title) ? nameOf(x) : null;
      if (!name) continue;
      const own = by.get(name) ?? new Map<DateKey, DayPart>();
      if (!own.has(d.date)) own.set(d.date, partOf(x.time!));
      by.set(name, own);
    }
  let best: Extract<Discovery, { kind: 'time' }> | null = null;
  for (const [thing, own] of by) {
    const parts = [...own.values()];
    if (parts.length < 5) continue;
    for (const part of ['morning', 'afternoon', 'night'] as const) {
      const count = parts.filter((p) => p === part).length;
      if (count / parts.length >= 0.7 && count > (best?.count ?? 0)) best = { kind: 'time', thing, part, count, of: parts.length };
    }
  }
  return best ? [best] : [];
}

/** O dia da semana mais cheio, com pelo menos três semanas de registro. */
function busiest(days: readonly JournalSheet[]): Discovery[] {
  const began = days.findIndex((d) => d.count > 0);
  const live = began < 0 ? [] : days.slice(began);
  if (live.length < 21) return [];
  const usual = avg(live.map((d) => d.count));
  const by = Array.from({ length: 7 }, (_, day) => ({ day, list: live.filter((d) => new Date(`${d.date}T12:00`).getDay() === day).map((d) => d.count) })).filter((x) => x.list.length >= MIN);
  const top = by.map((x) => ({ day: x.day, more: avg(x.list) })).sort((a, b) => b.more - a.more)[0];
  return top && top.more >= usual * 1.3 && top.more - usual >= 1 ? [{ kind: 'weekday', day: top.day, more: top.more, usual }] : [];
}

/** Do que mais ajuda a mudar o dia para o que é só curioso. `days`: em ordem, só dias que já acabaram. */
export function discoveries(days: JournalSheet[], nameOf: (x: JournalThing) => string | null, max = 4): Discovery[] {
  // "Joguei videogame" e "Jogar com meu irmão" são o mesmo assunto: compara pelo assunto.
  const base = findings(days.map((d) => ({ ...d, things: d.things.filter((x) => !everyday(x.title)).map((x) => ({ ...x, title: nameOf(x) ?? x.title })) })));
  return [...base.filter((f) => f.kind !== 'pair'), ...sleepMood(days), ...habitTime(days, nameOf), ...busiest(days), ...base.filter((f) => f.kind === 'pair')].slice(0, max);
}

/** Quanto tempo foi para cada assunto, do maior para o menor. O que passa de `max` vira "outros" (`key` vazio). */
export function timeBy(days: readonly JournalSheet[], keyOf: (x: JournalThing) => string | null, max = 8): Array<{ key: string; minutes: number }> {
  const by = new Map<string, number>();
  for (const d of days)
    for (const x of d.things) {
      const key = x.done && x.minutes > 0 ? keyOf(x) : null;
      if (key) by.set(key, (by.get(key) ?? 0) + x.minutes);
    }
  const all = [...by].map(([key, minutes]) => ({ key, minutes })).sort((a, b) => b.minutes - a.minutes);
  if (all.length <= max) return all;
  return [...all.slice(0, max - 1), { key: '', minutes: all.slice(max - 1).reduce((n, x) => n + x.minutes, 0) }];
}

/** O objetivo que andava e está parado há mais tempo. */
export function idleGoal<G extends { id: string }>(goals: readonly G[], lastOf: (g: G) => DateKey | undefined, today: DateKey, min = 3): { goal: G; days: number } | null {
  const list = goals.flatMap((goal) => {
    const last = lastOf(goal);
    const days = last && last <= today ? diffDays(today, last) : 0;
    return days >= min ? [{ goal, days }] : [];
  });
  return list.sort((a, b) => b.days - a.days)[0] ?? null;
}
