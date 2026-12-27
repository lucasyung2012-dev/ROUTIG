import type { Goal } from '@/domain/goals';
import { isOpenGoal } from '@/domain/goals';
import type { LibraryItem } from '@/domain/library';
import { currentBook, routeOf } from '@/domain/route';
import { fold } from '@/domain/academyImport';

/** O objetivo de leitura que está andando. */
export const heroGoal = (goals: readonly Goal[]): Goal | undefined => goals.find((g) => !g.deletedAt && isOpenGoal(g) && g.route?.kind === 'book' && currentBook(routeOf(g)));

/** O livro que o cartão de cima mostra: o do objetivo de leitura ou, sem ele, o último mexido. */
export function heroBook(goals: readonly Goal[], items: readonly LibraryItem[]): LibraryItem | undefined {
  const reading = items.filter((i) => !i.deletedAt && i.kind === 'book' && i.readStatus === 'reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const goal = heroGoal(goals);
  const book = goal && currentBook(routeOf(goal));
  return book ? reading.find((i) => fold(i.title) === fold(book.title)) : reading[0];
}
