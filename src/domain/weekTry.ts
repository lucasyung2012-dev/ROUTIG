import { addDays, type DateKey } from './dates';

/* Uma mudança só por semana, tirada do que aconteceu. Na semana seguinte, os números dizem se valeu. */

export type TryKind = 'small' | 'early' | 'plan';
export interface WeekTry {
  kind: TryKind;
  /** O objetivo da mudança, quando ela é sobre um. */
  goalId?: string;
  name?: string;
  /** Em quantos dias acontecia antes, e a meta. */
  was: number;
  aim: number;
  /** Semana (primeiro dia) em que vale. */
  week: DateKey;
}
export interface TryFacts {
  goals: ReadonlyArray<{ id: string; name: string; perWeek: number; days: number }>;
  /** Dias com alguma coisa importante feita antes do meio-dia. */
  early: number;
  /** Dias que tiveram um plano. */
  planned: number;
  /** Dias com alguma coisa feita. */
  active: number;
}

/** A que mais ajuda: destravar o que quase não saiu, depois começar mais cedo, depois planejar. */
export function chooseTry(f: TryFacts, week: DateKey, picks: readonly string[], last: TryKind | null): WeekTry | null {
  if (!f.active) return null;
  const weak = f.goals
    .filter((g) => g.perWeek >= 2 && g.days < g.perWeek / 2 + 0.5 && g.days < g.perWeek)
    .sort((a, b) => +picks.includes(b.id) - +picks.includes(a.id) || a.days / a.perWeek - b.days / b.perWeek)[0];
  const all: Array<WeekTry | null> = [
    weak ? { kind: 'small', goalId: weak.id, name: weak.name, was: weak.days, aim: Math.min(weak.perWeek, weak.days + 2), week } : null,
    f.active >= 3 && f.early < 4 ? { kind: 'early', was: f.early, aim: Math.min(7, f.early + 2), week } : null,
    f.planned < 5 ? { kind: 'plan', was: f.planned, aim: Math.min(7, f.planned + 3), week } : null,
  ];
  const can = all.filter((x): x is WeekTry => !!x);
  // Não insiste na mesma duas semanas seguidas se houver outra.
  return can.find((x) => x.kind !== last) ?? can[0] ?? null;
}

export const factOf = (t: WeekTry, f: TryFacts): number => (t.kind === 'early' ? f.early : t.kind === 'plan' ? f.planned : (f.goals.find((g) => g.id === t.goalId)?.days ?? 0));
export const weekDays = (week: DateKey): DateKey[] => Array.from({ length: 7 }, (_, i) => addDays(week, i));
