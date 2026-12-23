import { addDays, diffDays, type DateKey } from './dates';
import type { Goal } from './goals';
import { sameThing } from './habitLink';
import type { LibraryItem } from './library';
import { routeOf, type RouteBook } from './route';

/* Um livro da estante: os capítulos moram no objetivo de leitura, quando existe um; senão, no próprio livro. */

export interface Thought {
  id: string;
  date: DateKey;
  /** Até que capítulo a pessoa tinha lido. */
  chapter: number | null;
  text: string;
}

export const BOOK_UNITS = ['chapters', 'parts', 'issues', 'pages', 'none'] as const;
export type BookUnit = (typeof BOOK_UNITS)[number];
const COMIC = /\b(marvel|dc comics|hqs?|quadrinhos?|mang[aá]s?|comics?|graphic novel|gibi|secret wars|guerras secretas|batman|superman|spider-?man|homem-aranha|x-men|avengers|vingadores|turma da m[oô]nica|one piece|naruto|dragon ball)\b/i;
/** Quadrinhos vêm em edições; o resto, quase sempre em capítulos. É só a primeira opção: a pessoa escolhe. */
export const guessUnit = (i: Pick<LibraryItem, 'title' | 'author' | 'tags'>): BookUnit => (COMIC.test([i.title, i.author, ...i.tags].join(' ')) ? 'issues' : 'chapters');

/* O livro é lido em ordem: com quantos foram lidos em cada dia, dá para saber o dia de cada capítulo. */
/** O dia de cada capítulo lido, do 1 em diante. Os de antes de o app contar não têm dia. */
export function datesOf(log: Record<DateKey, number>, read: number): Array<DateKey | null> {
  const known = Object.keys(log).sort().flatMap((d) => Array.from({ length: log[d]! }, () => d as DateKey | null)).slice(-read || Infinity);
  return [...Array.from({ length: Math.max(0, read - known.length) }, () => null), ...known];
}
export function logOf(dates: ReadonlyArray<DateKey | null>): Record<DateKey, number> {
  const log: Record<DateKey, number> = {};
  for (const d of dates) if (d) log[d] = (log[d] ?? 0) + 1;
  return log;
}
/** Muda o dia do capítulo `n`. Quem vem antes não pode ter sido lido depois, nem quem vem depois, antes. */
export function redated(dates: ReadonlyArray<DateKey | null>, n: number, to: DateKey | null): Array<DateKey | null> {
  return dates.map((d, i) => (i === n - 1 ? to : i < n - 1 ? (to === null || (d && d > to) ? to : d) : to !== null && d !== null && d < to ? to : d));
}
/** Soma num dia. Ao voltar, sai primeiro desse dia e depois dos mais recentes. */
export function movedLog(log: Record<DateKey, number>, by: number, date: DateKey): Record<DateKey, number> {
  const next = { ...log };
  if (by > 0) next[date] = (next[date] ?? 0) + by;
  let left = -by;
  for (const d of [date, ...Object.keys(log).sort().reverse()]) {
    if (left <= 0) break;
    const out = Math.min(left, next[d] ?? 0);
    left -= out;
    if (next[d]! - out > 0) next[d] = next[d]! - out;
    else delete next[d];
  }
  return next;
}

export interface BookState {
  unit: BookUnit;
  chapters: number;
  read: number;
  /** Capítulos lidos em cada dia. */
  log: Record<DateKey, number>;
  goal?: Goal;
  /** O livro dentro do objetivo. */
  book?: RouteBook;
}

export function bookState(item: LibraryItem, goals: readonly Goal[]): BookState {
  const mine = goals.filter((g) => !g.deletedAt && item.refs.some((r) => r.type === 'goal' && r.id === g.id));
  const log = item.readLog ?? {};
  for (const goal of mine) {
    const books = routeOf(goal).books;
    const book = books.find((b) => sameThing(item.title, b.title, 'book') || sameThing(b.title, item.title, 'book')) ?? (books.length === 1 && mine.length === 1 ? books[0] : undefined);
    if (book) return { unit: book.unit ?? 'chapters', chapters: book.chapters, read: Math.min(book.read, book.chapters), log, goal, book };
  }
  const goal = mine.find((g) => routeOf(g).icon === 'book' && !routeOf(g).books.length);
  return { unit: item.unit ?? 'chapters', chapters: item.chapters ?? 0, read: Math.min(item.read ?? 0, item.chapters ?? 0), log, ...(goal ? { goal } : {}) };
}

/** Quantos capítulos em cada um dos últimos `n` dias, do mais antigo para hoje. */
export const lastDays = (log: Record<DateKey, number>, today: DateKey, n = 7) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1)).map((date) => ({ date, n: log[date] ?? 0 }));

export interface Reading {
  left: number;
  /** Capítulos por dia nas últimas duas semanas; null sem leitura recente. */
  pace: number | null;
  /** Dia em que acaba, nesse ritmo. */
  ends: DateKey | null;
  /** Capítulos por dia para acabar no prazo do objetivo. Menos de 1: um a cada tantos dias. */
  need: number | null;
  deadline: DateKey | null;
  /** Dá tempo nesse ritmo? */
  onTime: boolean | null;
}

/** O ritmo de leitura e quando o livro acaba. Menos de 3 dias de leitura contam como 3: um dia bom não vira promessa. */
export function readingOf(s: BookState, today: DateKey): Reading {
  const left = Math.max(0, s.chapters - s.read);
  const recent = Object.entries(s.log).filter(([d, n]) => n > 0 && d <= today && diffDays(today, d) < 14);
  const total = recent.reduce((n, [, x]) => n + x, 0);
  const first = recent.map(([d]) => d).sort()[0];
  const pace = first ? total / Math.max(3, diffDays(today, first) + 1) : null;
  const ends = pace && left ? addDays(today, Math.ceil(left / pace)) : null;
  const deadline = s.goal?.deadline && s.goal.deadline >= today ? s.goal.deadline : null;
  const need = deadline && left ? left / (diffDays(deadline, today) + 1) : null;
  return { left, pace, ends, need, deadline, onTime: deadline && ends ? ends <= deadline : null };
}
