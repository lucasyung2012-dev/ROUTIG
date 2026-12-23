import { bookState, type BookState } from '@/domain/books';
import { todayKey, type DateKey } from '@/domain/dates';
import type { Goal } from '@/domain/goals';
import { newId } from '@/domain/ids';
import type { LibraryItem } from '@/domain/library';
import { routeOf } from '@/domain/route';
import { getDb } from './db';
import { patchBook, trackChapters } from './libraryRepo';
import { completeStop, linkSession, setGoalRoute, unlinkSession } from './routeRepo';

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

/**
 * Leu até o capítulo `to` (ou voltou para ele). Com objetivo, vale como a parada de leitura do dia; sem ele, marca
 * o hábito de ler e entra no histórico. `chapterTitle` escreve o nome da parada no idioma da pessoa.
 */
export async function readTo(id: string, to: number, chapterTitle: (book: string, n: number) => string, date: DateKey = todayKey()): Promise<() => Promise<unknown>> {
  const { item, s } = await load(id);
  const n = Math.min(s.chapters, Math.max(0, Math.round(to)));
  if (n === s.read) return async () => {};
  const undo: Array<() => Promise<unknown>> = [];
  if (s.goal && s.book) {
    const { goal, book } = s;
    // O objetivo só conclui o livro da vez; outro livro da lista anda direto.
    const current = routeOf(goal).books.find((b) => b.read < b.chapters) === book && routeOf(goal).kind === 'book';
    if (n > s.read && current) undo.push(await completeStop({ key: `goal:${goal.id}`, source: 'goal', refId: goal.id, title: chapterTitle(book.title, s.read + 1), from: '', icon: 'book', minutes: routeOf(goal).minutes, at: null, approx: false, done: false, short: false }, date));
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
    if (n > s.read && first) await linkSession(session(id, date), item.title, 'book', date, 0);
    undo.push(async () => {
      await patchBook(id, { read: s.read, readStatus: item.readStatus });
      await trackChapters(id, s.read - n, date);
      if (first) await unlinkSession(session(id, date));
    });
  }
  return async () => {
    for (const u of undo.reverse()) await u();
  };
}

/** Quantos capítulos o livro tem. O objetivo de ler este livro passa a andar por capítulo. */
export async function setChapters(id: string, chapters: number): Promise<void> {
  const n = Math.min(300, Math.max(1, Math.round(chapters)));
  const { item, s } = await load(id);
  if (!s.goal) return patchBook(id, { chapters: n, read: Math.min(item.read ?? 0, n) });
  const r = routeOf(s.goal);
  await setGoalRoute(s.goal.id, s.book ? { ...r, books: r.books.map((b) => (b.title === s.book!.title ? { ...b, chapters: n, read: Math.min(b.read, n) } : b)) } : { ...r, kind: 'book', books: [{ title: item.title, chapters: n, read: Math.min(item.read ?? 0, n) }] });
}

export async function addThought(id: string, text: string, date: DateKey = todayKey()): Promise<void> {
  const { item, s } = await load(id);
  if (!text.trim()) return;
  await patchBook(id, { thoughts: [...(item.thoughts ?? []), { id: newId('th'), date, chapter: s.read || null, text: text.trim().slice(0, 2000) }] });
}
export async function removeThought(id: string, thought: string): Promise<() => Promise<unknown>> {
  const { item } = await load(id);
  const before = item.thoughts ?? [];
  await patchBook(id, { thoughts: before.filter((x) => x.id !== thought) });
  return () => patchBook(id, { thoughts: before });
}
