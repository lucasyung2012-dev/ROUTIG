import { toDateKey, type DateKey } from '@/domain/dates';
import { buildFilm, type Done, type Film } from '@/domain/history';
import { dayMoods, type MoodId } from '@/domain/moods';
import { routeOf } from '@/domain/route';
import type { RouteIcon } from '@/domain/routeIcons';
import { getDb } from './db';
import { loadHistory } from './historyRepo';

/* A retrospectiva: só o que foi registrado no app, contado uma vez cada. */

export interface YearData {
  year: number;
  /** O primeiro e o último dia com alguma coisa feita. */
  from: DateKey;
  to: DateKey;
  film: Film;
  /** Coisas feitas em cada mês, de janeiro a dezembro. */
  months: number[];
  /** O dia mais cheio e o que foi feito nele. */
  best: { date: DateKey; count: number; titles: string[] } | null;
  areas: Array<{ icon: RouteIcon; count: number; minutes: number }>;
  reading: { days: number; finished: string[]; now: string[] };
  songs: { top: Array<{ name: string; count: number }>; mastered: string[] };
  moods: Array<{ mood: MoodId; count: number }>;
  /** Média de sono em minutos e quantas noites entraram na conta. */
  sleep: { minutes: number; nights: number } | null;
  phrase: { text: string; date: DateKey } | null;
  goals: string[];
}

const AREAS: readonly RouteIcon[] = ['music', 'study', 'book', 'sport', 'language'];
/** A conta pura, para poder testar com datas fixas. */
export function yearNumbers(done: readonly Done[], year: number, today: DateKey): Pick<YearData, 'from' | 'to' | 'film' | 'months' | 'best' | 'areas'> | null {
  const list = done.filter((d) => d.date.startsWith(`${year}-`) && d.date <= today);
  if (!list.length) return null;
  const film = buildFilm(list);
  const months = Array.from({ length: 12 }, (_, m) => list.filter((d) => Number(d.date.slice(5, 7)) === m + 1).length);
  const top = [...film.perDay].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  const titles = top ? [...new Set(list.filter((d) => d.date === top[0]).map((d) => d.title))].slice(0, 4) : [];
  const areas = AREAS.map((icon) => {
    const mine = list.filter((d) => d.icon === icon);
    return { icon, count: mine.length, minutes: mine.reduce((n, d) => n + d.minutes, 0) };
  }).filter((a) => a.count).sort((a, b) => b.count - a.count);
  return { from: film.first!.date, to: film.last!.date, film, months, best: top ? { date: top[0], count: top[1], titles } : null, areas };
}

export async function loadYear(year: number, today: DateKey): Promise<YearData | null> {
  const db = getDb();
  const history = await loadHistory();
  const n = yearNumbers(history, year, today);
  if (!n) return null;
  const inYear = (d: string | null | undefined) => !!d && d.startsWith(`${year}-`) && d <= today;
  const [goals, items, songs, practice, changes, journal] = await Promise.all([
    db.goals.filter((g) => !g.deletedAt).toArray(),
    db.libraryItems.filter((i) => !i.deletedAt && i.kind === 'book').toArray(),
    db.songs.filter((s) => !s.deletedAt).toArray(),
    db.practiceSessions.filter((p) => !p.deletedAt && inYear(p.date)).toArray(),
    db.changelog.where('entityType').equals('song').filter((c) => c.note === 'status:mastered' && inYear(toDateKey(new Date(c.at)))).toArray(),
    db.journalDays.filter((d) => !d.deletedAt && inYear(d.date)).toArray(),
  ]);
  const read = history.filter((d) => d.icon === 'book' && inYear(d.date));
  const names = (l: string[]) => [...new Map(l.map((x) => [x.toLowerCase(), x])).values()];
  const inGoals = goals.flatMap((g) => (routeOf(g).kind === 'book' ? routeOf(g).books.map((b) => ({ ...b, goal: g })) : []));
  const lastRead = (i: { readLog?: Record<string, number>; updatedAt: string }) => Object.keys(i.readLog ?? {}).sort().at(-1) ?? toDateKey(new Date(i.updatedAt));
  const finished = names([
    ...items.filter((i) => i.readStatus === 'read' && inYear(lastRead(i))).map((i) => i.title),
    ...inGoals.filter((b) => b.chapters > 0 && b.read >= b.chapters && read.some((d) => d.refId === b.goal.id)).map((b) => b.title),
  ]);
  const now = names([...items.filter((i) => i.readStatus === 'reading').map((i) => i.title), ...inGoals.filter((b) => b.read > 0 && b.read < b.chapters).map((b) => b.title)]).filter((x) => !finished.some((f) => f.toLowerCase() === x.toLowerCase()));
  const count = new Map<string, number>();
  for (const p of practice) for (const id of p.songIds) count.set(id, (count.get(id) ?? 0) + 1);
  const moods = new Map<MoodId, number>();
  for (const d of journal) for (const m of new Set(d.feels?.length ? d.feels.flatMap((f) => f.moods) : dayMoods(d))) moods.set(m, (moods.get(m) ?? 0) + 1);
  const nights = journal.flatMap((d) => (d.bed !== null && d.wake !== null ? [(d.wake - d.bed + 1440) % 1440] : [])).filter((x) => x >= 120 && x <= 960);
  const phrases = journal.filter((d) => d.phrase.trim().length > 3 && d.phrase.length <= 160).sort((a, b) => (n.film.perDay.get(b.date) ?? 0) - (n.film.perDay.get(a.date) ?? 0) || b.date.localeCompare(a.date));
  return {
    year,
    ...n,
    reading: { days: new Set(read.map((d) => d.date)).size, finished, now },
    songs: {
      top: [...count].flatMap(([id, c]) => songs.filter((s) => s.id === id).map((s) => ({ name: s.name, count: c }))).sort((a, b) => b.count - a.count).slice(0, 4),
      mastered: names(changes.flatMap((c) => songs.filter((s) => s.id === c.entityId && s.status === 'mastered').map((s) => s.name))),
    },
    moods: [...moods].map(([mood, c]) => ({ mood, count: c })).sort((a, b) => b.count - a.count).slice(0, 4),
    sleep: nights.length >= 3 ? { minutes: Math.round(nights.reduce((a, b) => a + b, 0) / nights.length), nights: nights.length } : null,
    phrase: phrases[0] ? { text: phrases[0].phrase.trim(), date: phrases[0].date } : null,
    goals: goals.filter((g) => g.doneAt && inYear(toDateKey(new Date(g.doneAt)))).map((g) => g.name),
  };
}

/** De 20 de dezembro a 15 de janeiro, o Hoje oferece a retrospectiva. */
export const yearOffer = (today: DateKey): number | null => {
  const [y, md] = [Number(today.slice(0, 4)), today.slice(5)];
  return md >= '12-20' ? y : md <= '01-15' ? y - 1 : null;
};
/** Poucos dias não contam uma história. */
export const enoughYear = (done: readonly Done[], year: number) => new Set(done.filter((d) => d.date.startsWith(`${year}-`)).map((d) => d.date)).size >= 3;
