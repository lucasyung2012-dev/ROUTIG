import { nightOf } from '@/domain/night';
import type { DateKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { currentBook, routeOf } from '@/domain/route';
import { openGoals, saveFact } from './dayTalkRepo';
import { matchGoal } from '@/domain/habitLink';
import { loadJournalDay, saveJournalDay } from './journalRepo';

/** "Boa noite": guarda a hora em que foi dormir. A de acordar vem de manhã. */
export async function saveBed(today: DateKey, min: number): Promise<() => Promise<void>> {
  const date = nightOf(today, min);
  const old = await loadJournalDay(date);
  await saveJournalDay(date, { bed: min, wake: null });
  return () => saveJournalDay(date, { bed: old?.bed ?? null, wake: old?.wake ?? null });
}

/** Acordou: a hora entra na folha de hoje. Devolve como desfazer. */
export async function saveWake(today: DateKey, min: number): Promise<{ bed: number | null; undo: () => Promise<void> }> {
  const old = await loadJournalDay(today);
  await saveJournalDay(today, { wake: min });
  return { bed: old?.bed ?? null, undo: () => saveJournalDay(today, { wake: old?.wake ?? null }) };
}

/** A frase do dia fala de um capítulo que o objetivo ainda não tem? */
export async function chapterIn(phrase: string, date: DateKey) {
  if (!/cap[íi]tulo/i.test(phrase)) return null;
  for (const f of parseAll(phrase, date, date).facts) {
    if (f.type !== 'did' || !f.upTo || f.pages) continue;
    const goal = matchGoal(await openGoals(), f.title, f.icon, true);
    const book = goal && routeOf(goal).kind === 'book' ? currentBook(routeOf(goal)) : undefined;
    if (goal && book && f.upTo > book.read && f.upTo <= book.chapters) return { fact: f, name: goal.name, n: f.upTo, save: () => saveFact(f, { sleep: [0, 0], category: '', today: date }) };
  }
  return null;
}
