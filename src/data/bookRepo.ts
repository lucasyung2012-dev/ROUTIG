import { closeToday } from './onTodayRepo';
import { bookState, datesOf, logOf, redated, type BookState, type BookUnit } from '@/domain/books';
import { todayKey, type DateKey } from '@/domain/dates';
import type { Goal } from '@/domain/goals';
import { newId } from '@/domain/ids';
import type { LibraryItem } from '@/domain/library';
import { routeOf } from '@/domain/route';
import { getDb } from './db';
import { patchBook, trackChapters } from './libraryRepo';
import { addReading, completeStop, dropReading, linkSession, setGoalRoute, unlinkSession } from './routeRepo';

type Log = Record<DateKey, number>;
type Undo = () => Promise<unknown>;
/** Escreve o nome da parada ("O Hobbit: capítulo 3") no idioma da pessoa. */
type NameOf = (book: string, n: number) => string;
const MAX: Record<BookUnit, number> = { chapters: 300, parts: 100, issues: 300, pages: 5000, none: 0 };

const session = (id: string, date: DateKey) => `read:${id}:${date}`;

async function load(id: string): Promise<{ item: LibraryItem; s: BookState }> {
  const db = getDb();
  const item = await db.libraryItems.get(id);
  if (!item) throw new Error('not_found');
  return { item, s: bookState(item, await db.goals.toArray()) };
}
const withRead = (g: Goal, title: string, read: number) => {
  const r = routeOf(g);
  return { ...r, books: r.books.map((b) => (b.title === title ? { ...b, read } : b)) };
};
/** Livro sem capítulos no objetivo: a leitura do dia cumpre o objetivo de ritmo ligado a ele. */
const rhythmOf = (s: BookState) => (s.goal && !s.book && routeOf(s.goal).kind === 'rhythm' ? s.goal.id : undefined);

/** Guarda os dias de leitura. Dia que ficou sem leitura sai da rota; dia que ganhou, entra. */
async function setLog(id: string, after: Log, nameOf: NameOf): Promise<void> {
  const { item, s } = await load(id);
  const before = s.log;
  await patchBook(id, { readLog: after });
  const lost = Object.keys(before).filter((d) => !after[d]);
  const won = Object.keys(after).filter((d) => !before[d]);
  if (!s.goal || !s.book) {
    for (const d of lost) await unlinkSession(session(id, d));
    for (const d of won) await linkSession(session(id, d), item.title, 'book', d, 0, rhythmOf(s));
    for (const d of won) await closeToday('library', [item.title], d);
    return;
  }
  const goal = s.goal.id;
  // Outro livro do mesmo objetivo, lido no mesmo dia, segura a parada.
  const others = await getDb().libraryItems.filter((i) => i.id !== id && !i.deletedAt && i.refs.some((r) => r.type === 'goal' && r.id === goal)).toArray();
  let minutes: number | null = null;
  for (const d of lost) if (!others.some((i) => i.readLog?.[d])) minutes = (await dropReading(goal, d)) ?? minutes;
  const dates = datesOf(after, s.read);
  for (const d of won) await addReading(goal, nameOf(s.book.title, Math.max(1, dates.indexOf(d) + 1)), d, lost.length === 1 && won.length === 1 && minutes !== null ? minutes : undefined);
}

/**
 * Leu até o capítulo `to` (ou voltou para ele). Com objetivo, vale como a parada de leitura do dia; sem ele, marca
 * o hábito de ler e entra no histórico.
 */
export async function readTo(id: string, to: number, nameOf: NameOf, date: DateKey = todayKey()): Promise<Undo> {
  const { item, s } = await load(id);
  const n = Math.min(s.chapters, Math.max(0, Math.round(to)));
  if (n === s.read) return async () => {};
  if (n < s.read) {
    const place = async (read: number) => {
      if (s.goal && s.book) await setGoalRoute(s.goal.id, withRead((await getDb().goals.get(s.goal.id))!, s.book.title, read));
      else await patchBook(id, { read });
    };
    // Some a leitura desses capítulos, no dia em que cada um foi lido.
    await setLog(id, logOf(datesOf(s.log, s.read).slice(0, n)), nameOf);
    await place(n);
    if (item.kind === 'book') await patchBook(id, { readStatus: 'reading' });
    return async () => {
      await place(s.read);
      await patchBook(id, { readStatus: item.readStatus });
      await setLog(id, s.log, nameOf);
    };
  }
  const undo: Undo[] = [];
  if (s.goal && s.book) {
    const { goal, book } = s;
    // O objetivo só conclui o livro da vez; outro livro da lista anda direto.
    const current = routeOf(goal).books.find((b) => b.read < b.chapters) === book && routeOf(goal).kind === 'book';
    if (current) undo.push(await completeStop({ key: `goal:${goal.id}`, source: 'goal', refId: goal.id, title: nameOf(book.title, s.read + 1), from: '', icon: 'book', minutes: routeOf(goal).minutes, at: null, approx: false, done: false, short: false }, date));
    const cur = (await getDb().goals.get(goal.id))!;
    const had = routeOf(cur).books.find((b) => b.title === book.title)!.read;
    if (had !== n) {
      await setGoalRoute(goal.id, withRead(cur, book.title, n), date);
      undo.push(async () => setGoalRoute(goal.id, withRead((await getDb().goals.get(goal.id))!, book.title, had), date));
    }
  } else {
    const first = !s.log[date];
    await patchBook(id, { read: n });
    await trackChapters(id, n - s.read, date, n >= s.chapters);
    if (first) await linkSession(session(id, date), item.title, 'book', date, 0, rhythmOf(s));
    if (n > s.read) await closeToday('library', [item.title], date);
    undo.push(async () => {
      await trackChapters(id, s.read - n, date);
      await patchBook(id, { read: s.read, readStatus: item.readStatus });
      if (first) await unlinkSession(session(id, date));
    });
  }
  return async () => {
    for (const u of undo.reverse()) await u();
  };
}

const swapLog = async (id: string, log: Log, nameOf: NameOf): Promise<Undo> => {
  const { s } = await load(id);
  await setLog(id, log, nameOf);
  return () => setLog(id, s.log, nameOf);
};
/** Muda o dia em que o capítulo `n` foi lido (null: não lembro). */
export async function redate(id: string, n: number, date: DateKey | null, nameOf: NameOf): Promise<Undo> {
  const { s } = await load(id);
  return swapLog(id, logOf(redated(datesOf(s.log, s.read), n, date)), nameOf);
}
/** Passa toda a leitura de um dia para outro (null: tira o dia). */
export async function moveDay(id: string, from: DateKey, to: DateKey | null, nameOf: NameOf): Promise<Undo> {
  const { s } = await load(id);
  const { [from]: n = 0, ...rest } = s.log;
  return swapLog(id, to ? { ...rest, [to]: s.unit === 'none' ? 1 : (rest[to] ?? 0) + n } : rest, nameOf);
}
/** Livro sem divisão: leu neste dia. */
export async function markDay(id: string, date: DateKey, nameOf: NameOf): Promise<Undo> {
  const { item, s } = await load(id);
  const back = await swapLog(id, { ...s.log, [date]: 1 }, nameOf);
  await patchBook(id, { readStatus: 'reading' });
  return async () => {
    await back();
    await patchBook(id, { readStatus: item.readStatus });
  };
}

/** Como o livro é dividido e quantos tem. O objetivo de ler este livro passa a andar junto, menos por página ou sem divisão. */
export async function setChapters(id: string, chapters: number, unit: BookUnit = 'chapters'): Promise<Undo> {
  const { item, s } = await load(id);
  const n = Math.min(MAX[unit], Math.max(unit === 'none' ? 0 : 1, Math.round(chapters)));
  // 6 capítulos não são 6 páginas: outra divisão recomeça a contagem.
  const same = unit === s.unit || (!s.chapters && !s.read && s.unit !== 'none');
  const read = same ? Math.min(s.read || (item.read ?? 0), n) : 0;
  const before = s.goal?.route;
  await patchBook(id, { unit, chapters: n, read, ...(same ? {} : { readLog: {} }) });
  if (s.goal) {
    const r = routeOf(s.goal);
    const rest = s.book ? r.books.filter((b) => b.title !== s.book!.title) : r.books;
    if (unit === 'pages' || unit === 'none') await setGoalRoute(s.goal.id, { ...r, kind: rest.length ? r.kind : 'rhythm', books: rest });
    else {
      const book = { title: s.book?.title ?? item.title, chapters: n, read, ...(unit === 'chapters' ? {} : { unit }) };
      await setGoalRoute(s.goal.id, { ...r, kind: 'book', books: s.book ? r.books.map((b) => (b.title === s.book!.title ? book : b)) : [...r.books, book] });
    }
  }
  return async () => {
    await patchBook(id, { unit: item.unit, chapters: item.chapters, read: item.read, readLog: item.readLog });
    if (s.goal) await setGoalRoute(s.goal.id, before ?? routeOf({ ...s.goal, route: undefined }));
  };
}

export async function addThought(id: string, text: string, date: DateKey = todayKey()): Promise<void> {
  const { item, s } = await load(id);
  if (!text.trim()) return;
  await patchBook(id, { thoughts: [...(item.thoughts ?? []), { id: newId('th'), date, chapter: s.read || null, text: text.trim().slice(0, 2000) }] });
}
export async function removeThought(id: string, thought: string): Promise<Undo> {
  const { item } = await load(id);
  const before = item.thoughts ?? [];
  await patchBook(id, { thoughts: before.filter((x) => x.id !== thought) });
  return () => patchBook(id, { thoughts: before });
}
