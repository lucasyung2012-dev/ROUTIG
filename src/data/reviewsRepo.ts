import type { DateKey } from '@/domain/dates';
import { isDue } from '@/domain/srs';
import { getDb } from './db';

/** O que está na hora de rever: cartões da escola e palavras dos idiomas. O que tem mais vem primeiro. */
export async function dueReviews(today: DateKey): Promise<{ count: number; path: string } | null> {
  const db = getDb();
  const [cards, vocab] = await Promise.all([db.cards.filter((c) => !c.deletedAt && !!c.srs.due && isDue(c.srs, today)).toArray(), db.vocab.filter((v) => !v.deletedAt && !!v.srs.due && isDue(v.srs, today)).toArray()]);
  const by = new Map<string, number>([['/academy/review', cards.length]]);
  for (const v of vocab) by.set(`/languages/${v.languageId}?tab=reviews`, (by.get(`/languages/${v.languageId}?tab=reviews`) ?? 0) + 1);
  const top = [...by].sort((a, b) => b[1] - a[1])[0]!;
  return top[1] ? { count: top[1], path: top[0] } : null;
}
