import type { BudgetCategory, BudgetEntry } from './finance';
import type { DateKey } from './dates';

type E = Pick<BudgetEntry, 'date' | 'categoryId' | 'amount'>;
type C = Pick<BudgetCategory, 'id' | 'kind' | 'planned'>;

const daysIn = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
export const monthBefore = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, '0')}`;
};

/** Quanto já tinha saído até cada dia do mês. */
/** Tira a poeira da conta com centavos: 0,1 + 0,2 − 0,3 é zero. */
const clean = (n: number) => Math.round(n * 1e8) / 1e8 + 0;

function soFar(entries: readonly E[], spend: ReadonlySet<string>, month: string): number[] {
  const out = Array<number>(daysIn(month)).fill(0);
  for (const e of entries) if (e.date.startsWith(month) && spend.has(e.categoryId)) out[Number(e.date.slice(8, 10)) - 1]! += e.amount;
  for (let i = 1; i < out.length; i++) out[i]! += out[i - 1]!;
  return out;
}

export interface DayBudget {
  /** De onde vem a conta: o limite que a pessoa pôs, a soma dos limites das categorias ou o que entrou no mês. */
  from: 'limit' | 'categories' | 'income';
  base: number;
  left: number;
  /** Contando hoje. */
  days: number;
  perDay: number;
}

/** Quanto dá para gastar por dia até o fim do mês. Sem limite e sem entrada, não inventa um número. */
export function dayBudget(cats: readonly C[], entries: readonly E[], today: DateKey, limit: number): DayBudget | null {
  const month = today.slice(0, 7);
  const of = (kind: C['kind']) => new Set(cats.filter((c) => c.kind === kind).map((c) => c.id));
  const income = entries.filter((e) => e.date.startsWith(month) && of('income').has(e.categoryId)).reduce((n, e) => n + e.amount, 0);
  const planned = cats.filter((c) => c.kind === 'expense').reduce((n, c) => n + c.planned, 0);
  const [from, base] = limit > 0 ? (['limit', limit] as const) : planned > 0 ? (['categories', planned] as const) : (['income', income] as const);
  if (base <= 0) return null;
  const left = clean(base - soFar(entries, of('expense'), month).at(-1)!);
  const days = daysIn(month) - Number(today.slice(8, 10)) + 1;
  return { from, base, left, days, perDay: Math.max(0, left) / days };
}

export interface MonthRace {
  /** Até o dia de hoje no mês atual; o mês inteiro nos que já passaram. */
  now: number[];
  before: number[];
  day: number;
  /** Negativo: gastou menos que no mês passado até o mesmo dia. */
  diff: number;
}

/** Este mês contra o anterior, no mesmo dia. Sem gasto no anterior não há com o que comparar. */
export function monthRace(cats: readonly C[], entries: readonly E[], month: string, today: DateKey): MonthRace | null {
  if (month > today.slice(0, 7)) return null;
  const spend = new Set(cats.filter((c) => c.kind === 'expense').map((c) => c.id));
  const before = soFar(entries, spend, monthBefore(month));
  if (!before.at(-1)) return null;
  const all = soFar(entries, spend, month);
  const day = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : all.length;
  const now = all.slice(0, day);
  return { now, before, day, diff: clean(now.at(-1)! - before[Math.min(day, before.length) - 1]!) };
}
