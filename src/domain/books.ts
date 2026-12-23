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

export interface BookState {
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
    if (book) return { chapters: book.chapters, read: Math.min(book.read, book.chapters), log, goal, book };
  }
  const goal = mine.find((g) => routeOf(g).icon === 'book' && !routeOf(g).books.length);
  return { chapters: item.chapters ?? 0, read: Math.min(item.read ?? 0, item.chapters ?? 0), log, ...(goal ? { goal } : {}) };
}

/** Quantos capítulos em cada um dos últimos `n` dias, do mais antigo para hoje. */
export const lastDays = (log: Record<DateKey, number>, today: DateKey, n = 7) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1)).map((date) => ({ date, n: log[date] ?? 0 }));

export interface Reading {
  left: number;
  /** Capítulos por dia nas últimas duas semanas; null sem leitura recente. */
  pace: number | null;
  /** Dia em que acaba, nesse ritmo. */
  ends: DateKey | null;
  /** Capítulos por dia para acabar no prazo do objetivo. */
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
  const need = deadline && left ? Math.ceil(left / (diffDays(deadline, today) + 1)) : null;
  return { left, pace, ends, need, deadline, onTime: deadline && ends ? ends <= deadline : null };
}
