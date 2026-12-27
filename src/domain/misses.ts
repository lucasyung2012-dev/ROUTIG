import { addDays, type DateKey } from './dates';

/* Caderno de erros: a questão errada volta em 2, 7 e 21 dias, até sair certa três vezes. */

export interface Miss {
  id: string;
  subject: string;
  /** Foto da questão. */
  fileId: string;
  answer: string;
  /** O que a pessoa errou, com as palavras dela. */
  note: string;
  /** Quantas vezes seguidas já saiu certa. */
  rights: number;
  due: DateKey;
  tries: Array<{ date: DateKey; ok: boolean }>;
  createdAt: string;
  deletedAt: string | null;
}
export const MISS_GAPS = [2, 7, 21] as const;
export const mastered = (m: Pick<Miss, 'rights'>) => m.rights >= MISS_GAPS.length;
export const missDue = (m: Miss, today: DateKey) => !m.deletedAt && !mastered(m) && m.due <= today;
/** Acertou: espera mais. Errou: volta em 2 dias, do começo. Duas vezes no mesmo dia não conta como duas. */
export function tried(m: Miss, date: DateKey, ok: boolean): Miss {
  const today = m.tries.filter((t) => t.date === date);
  const rights = !ok ? 0 : today.some((t) => t.ok) ? m.rights : m.rights + 1;
  return { ...m, rights, due: addDays(date, MISS_GAPS[Math.min(MISS_GAPS.length - 1, rights)]!), tries: [...m.tries, { date, ok }].slice(-20) };
}
/** As que esperam hoje, a mais atrasada primeiro. Antes da prova da matéria, todas as que ainda não saíram. */
export const missesFor = (list: readonly Miss[], today: DateKey, all = false) => list.filter((m) => (all ? !m.deletedAt && !mastered(m) : missDue(m, today))).sort((a, b) => a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt));
