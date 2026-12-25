import { addDays, todayKey, weekday, type DateKey } from '@/domain/dates';
import { dayKind, ideasFor, isOff, isSchool, holidayOf, type DayKind, type Idea } from '@/domain/dayKind';
import { occurrencesInRange, toMinutes } from '@/domain/events';
import { isSleep, isWake } from '@/domain/night';
import type { QuickItem } from '@/domain/quickParse';
import type { Stop } from '@/domain/route';
import { getDb } from './db';
import { createQuick, loadRouteDay, type RouteDay } from './routeRepo';

export interface KnownDay {
  date: DateKey;
  kind: DayKind;
  /** Os compromissos que já estão no dia. */
  stops: Stop[];
  /** Escola marcada num dia que parece sem aula: a tela pergunta. */
  doubt: Stop[];
  ideas: Idea[];
}
export function kindOfDay(day: Pick<RouteDay, 'date' | 'tags' | 'stops'>): DayKind {
  const school = day.stops.filter((s) => s.source === 'event' && s.at !== null && isSchool(s.title)).map((s) => ({ at: s.at!, minutes: s.minutes }));
  return dayKind(day.date, { tags: day.tags, school });
}

/** O tipo de cada dia, o que já está marcado e o que costuma ter num dia assim. */
export async function loadKnownDays(dates: readonly DateKey[], weekStartsOn: 0 | 1): Promise<KnownDay[]> {
  const today = todayKey();
  const from = addDays(today, -60);
  const events = await getDb().events.filter((e) => !e.deletedAt).toArray();
  const vacations = events.filter((e) => e.allDay && e.categoryId === 'vacation');
  const past = events.filter((e) => !e.allDay && !e.recurrence).flatMap((e) => occurrencesInRange(e, from, addDays(today, -1))).filter((x) => x.startTime && !isSleep(x.title) && !isWake(x.title)).map((x) => ({
    title: x.title, at: toMinutes(x.startTime!), minutes: x.durationMin, date: x.date,
    off: [0, 6].includes(weekday(x.date)) || !!holidayOf(x.date) || vacations.some((v) => x.date >= v.start && x.date <= v.endDate),
  }));
  return Promise.all(dates.map(async (date) => {
    const day = await loadRouteDay(date, today, weekStartsOn);
    const kind = kindOfDay(day);
    const stops = day.stops.filter((s) => s.source === 'event' && !s.done && s.at !== null && !isSleep(s.title) && !isWake(s.title)).sort((a, b) => a.at! - b.at!);
    return { date, kind, stops, doubt: isOff(kind) ? stops.filter((s) => isSchool(s.title)) : [], ideas: ideasFor(kind, date, past, stops.map((s) => s.title)) };
  }));
}

/** Guarda tudo o que a pessoa contou. Se uma falhar, nenhuma fica. */
export async function saveKnown(items: readonly QuickItem[]): Promise<() => Promise<void>> {
  const undos: Array<() => Promise<unknown>> = [];
  const back = async () => {
    for (const u of [...undos].reverse()) await u();
  };
  try {
    for (const i of items) undos.push((await createQuick(i)).undo);
  } catch (e) {
    await back();
    throw e;
  }
  return back;
}
