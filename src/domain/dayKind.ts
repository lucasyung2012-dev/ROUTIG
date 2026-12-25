import { addDays, weekday, type DateKey } from './dates';
import { easterOf } from './festive';
import { plain } from './routeIcons';

/* Que tipo de dia é: férias, feriado, carnaval, fim de semana, escola até a tarde ou dia livre. */

export type HolidayId = 'newYear' | 'carnival' | 'ashes' | 'goodFriday' | 'easter' | 'tiradentes' | 'labour' | 'corpus' | 'independence' | 'aparecida' | 'souls' | 'republic' | 'black' | 'xmasEve' | 'xmas' | 'nyEve';
const FIXED: Record<string, HolidayId> = { '01-01': 'newYear', '04-21': 'tiradentes', '05-01': 'labour', '09-07': 'independence', '10-12': 'aparecida', '11-02': 'souls', '11-15': 'republic', '11-20': 'black', '12-24': 'xmasEve', '12-25': 'xmas', '12-31': 'nyEve' };
/** Os feriados do Brasil inteiro, e os dias em que quase tudo para. Os da cidade entram pelo Calendário. */
export function holidayOf(date: DateKey): HolidayId | null {
  const fixed = FIXED[date.slice(5)];
  if (fixed) return fixed;
  const easter = easterOf(Number(date.slice(0, 4)));
  if (date >= addDays(easter, -50) && date <= addDays(easter, -47)) return 'carnival';
  const moving: Array<[number, HolidayId]> = [[-46, 'ashes'], [-2, 'goodFriday'], [0, 'easter'], [60, 'corpus']];
  return moving.find(([n]) => addDays(easter, n) === date)?.[1] ?? null;
}

/** "Escola", "ir para o colégio", "aulas". Aula de violão, festa e reunião na escola são outra coisa. */
export function isSchool(title: string): boolean {
  const p = plain(title).trim();
  if (/^(?:reuniao|festa|buscar|levar|jogo|apresentacao|prova)\b/.test(p) || /\bescola d[ea] (?:musica|danca|idiomas?|ingles|futebol)\b/.test(p)) return false;
  return /\b(?:escola|colegio|school)\b/.test(p) || /^(?:ter |ir (?:para |pra )?(?:a )?)?aulas?(?: (?:da|de) (?:manha|tarde))?$/.test(p);
}

export type DayKindId = 'travel' | 'holiday' | 'vacation' | 'weekend' | 'schoolLong' | 'school' | 'free';
export interface DayKind {
  id: DayKindId;
  /** Feriado nacional, ou o nome do que está no Calendário. */
  holiday: HolidayId | null;
  name: string | null;
  /** Está dentro das férias, mesmo que também seja feriado ou sábado. */
  vacation: boolean;
  weekend: boolean;
  /** A hora em que a escola acaba, em minutos. */
  schoolEnd: number | null;
}
/** A partir daqui a escola tomou a tarde. */
const LONG = 15 * 60;
export function dayKind(date: DateKey, o: { tags: ReadonlyArray<{ title: string; categoryId: string }>; school: ReadonlyArray<{ at: number; minutes: number }> }): DayKind {
  const tag = (...ids: string[]) => o.tags.find((x) => ids.includes(x.categoryId));
  const holiday = holidayOf(date);
  const own = tag('holiday');
  const trip = tag('travel');
  const vacation = !!tag('vacation');
  const weekend = [0, 6].includes(weekday(date));
  const schoolEnd = o.school.length ? Math.max(...o.school.map((s) => s.at + s.minutes)) : null;
  const id: DayKindId = trip ? 'travel' : holiday || own ? 'holiday' : vacation ? 'vacation' : schoolEnd !== null ? (schoolEnd >= LONG ? 'schoolLong' : 'school') : weekend ? 'weekend' : 'free';
  return { id, holiday, name: trip?.title ?? own?.title ?? null, vacation, weekend, schoolEnd };
}
/** Dia sem escola, a não ser que a pessoa diga o contrário. */
export const isOff = (k: DayKind) => k.id === 'travel' || k.id === 'holiday' || k.id === 'vacation';

export interface Idea {
  title: string;
  at: number;
  minutes: number;
}
const COMMON: Record<'school' | 'off', Idea[]> = {
  school: [
    { title: 'Escola', at: 7 * 60, minutes: 300 },
    { title: 'Jantar em família', at: 20 * 60, minutes: 60 },
    { title: 'Médico', at: 15 * 60, minutes: 60 },
  ],
  off: [
    { title: 'Almoço em família', at: 12 * 60 + 30, minutes: 90 },
    { title: 'Cinema', at: 16 * 60, minutes: 150 },
    { title: 'Jantar em família', at: 20 * 60, minutes: 90 },
    { title: 'Festa', at: 19 * 60, minutes: 180 },
  ],
};
/** O que costuma ter num dia assim: primeiro o que a pessoa já fez, depois o que é comum. */
export function ideasFor(k: DayKind, date: DateKey, past: ReadonlyArray<Idea & { date: DateKey; off: boolean }>, here: readonly string[]): Idea[] {
  const off = isOff(k) || k.weekend;
  const key = (s: string) => plain(s).trim();
  const seen = new Set(here.map(key));
  const by = new Map<string, { last: Idea & { date: DateKey }; score: number }>();
  for (const x of past) {
    if (isSchool(x.title) && (off || k.schoolEnd !== null)) continue;
    const cur = by.get(key(x.title));
    const score = (cur?.score ?? 0) + 1 + (weekday(x.date) === weekday(date) ? 2 : 0) + (x.off === off ? 1 : 0);
    by.set(key(x.title), { last: !cur || x.date > cur.last.date ? x : cur.last, score });
  }
  const mine = [...by.values()].filter((x) => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, 4).map(({ last }) => ({ title: last.title, at: last.at, minutes: last.minutes }));
  const common = COMMON[off ? 'off' : 'school'].filter((x) => !(isSchool(x.title) && k.schoolEnd !== null));
  const out: Idea[] = [];
  for (const x of [...mine, ...common]) {
    if (seen.has(key(x.title))) continue;
    seen.add(key(x.title));
    out.push(x);
  }
  return out.slice(0, 5);
}
