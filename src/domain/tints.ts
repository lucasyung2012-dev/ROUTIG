import { isOpenGoal, type Goal } from './goals';
import { goalsOf, sameThing } from './habitLink';
import { DEFAULT_HABIT_COLOR, type Habit } from './habits';
import { routeOf } from './route';
import { plain, type RouteIcon } from './routeIcons';

/**
 * A cor de cada assunto é uma só. Quem escolheu azul para o Kumon vê azul no hábito, no objetivo,
 * na parada da rota, no calendário e no caderno.
 */
type H = Pick<Habit, 'id' | 'name' | 'color'>;
type G = Pick<Goal, 'id' | 'name' | 'refs' | 'status' | 'milestones' | 'route'>;

const chosen = (h: H) => (h.color.toUpperCase() === DEFAULT_HABIT_COLOR ? undefined : h.color);

/** Nome → cor escolhida. A do hábito vale também para os objetivos dele, e a do objetivo, para o hábito sem cor. */
export function buildTints(habits: readonly H[], goals: readonly G[]): Map<string, string> {
  const out = new Map<string, string>();
  const put = (name: string, color: string | undefined) => {
    const k = plain(name).trim();
    if (color && k && !out.has(k)) out.set(k, color);
  };
  const open = goals.filter((g) => isOpenGoal(g));
  const pairs = habits.map((h) => ({ h, own: goalsOf(h, open) }));
  for (const { h, own } of pairs) put(h.name, chosen(h) ?? (own.length === 1 ? routeOf(own[0]!).color : undefined));
  // Dois livros e um hábito "Ler": cada livro fica com a cor dele.
  for (const { h, own } of pairs) if (own.length === 1) put(own[0]!.name, chosen(h));
  for (const g of goals) put(g.name, routeOf(g).color);
  return out;
}

let tints: ReadonlyMap<string, string> = new Map();
const memo = new Map<string, string | undefined>();
/** Guarda as cores para as telas. Devolve se algo mudou. */
export function setTints(next: ReadonlyMap<string, string>): boolean {
  if (next.size === tints.size && [...next].every(([k, v]) => tints.get(k) === v)) return false;
  tints = next;
  memo.clear();
  return true;
}
/** A cor escolhida para isto: pelo nome igual ou pelo mesmo assunto ("Fiz Kumon" e "Fazer Kumon"). */
export function tintOf(title: string, icon: RouteIcon): string | undefined {
  if (!tints.size) return undefined;
  const name = plain(title).replace(/^[^a-z0-9]+/, '').trim();
  const key = `${icon}|${name}`;
  if (!memo.has(key)) memo.set(key, tints.get(name) ?? [...tints].find(([k]) => sameThing(k, name, icon))?.[1]);
  return memo.get(key);
}
