import type { DateKey } from './dates';
import type { Goal } from './goals';
import { sameThing } from './habitLink';
import { isRouteOver, routeOf, shortName, type RouteLog } from './route';
import type { RouteIcon } from './routeIcons';

/*
 * Um objetivo dentro de outro ("Slap no violão" dentro de "Tocar violão"). O de dentro é uma peça do maior:
 * dividem os mesmos dias, e o que se faz em um conta no outro. Só um nível, para nunca dar volta.
 */

type Member = Pick<Goal, 'id' | 'name' | 'milestones' | 'route' | 'parentId'>;
type Done = Pick<RouteLog, 'refId' | 'date'>;

export const parentOf = <T extends Pick<Goal, 'id' | 'parentId'>>(g: Pick<Goal, 'parentId'>, goals: readonly T[]): T | undefined => (g.parentId ? goals.find((p) => p.id === g.parentId && !p.parentId) : undefined);
export const childrenOf = <T extends Pick<Goal, 'id' | 'parentId'>>(id: string, goals: readonly T[]): T[] => goals.filter((g) => g.parentId === id);

/** O que conta para um objetivo: o dele e o dos que estão dentro. */
export function familyLogs<L extends Done>(g: Pick<Goal, 'id'>, goals: ReadonlyArray<Pick<Goal, 'id' | 'parentId'>>, logs: readonly L[]): L[] {
  const ids = new Set([g.id, ...childrenOf(g.id, goals).map((c) => c.id)]);
  return logs.filter((l) => !!l.refId && ids.has(l.refId));
}

/** Os dias que cabem ao de dentro quando ninguém disse quantos: um pouco mais da metade dos dias do maior. */
export const shareDays = (parentDays: number) => Math.max(1, Math.ceil(parentDays / 2));

/**
 * Quem espera hoje. Em cada família só um entra na rota por dia, e só até os dias do maior.
 * A vez é de quem está mais longe da própria parte da semana; no empate, do de dentro.
 */
export function waiting(goals: readonly Member[], logs: readonly Done[], today: DateKey, held: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  const open = goals.filter((g) => !isRouteOver(g));
  for (const p of open) {
    const kids = p.parentId ? [] : childrenOf(p.id, open).sort((a, b) => a.id.localeCompare(b.id));
    if (!kids.length) continue;
    const family = [...kids, p];
    const mine = familyLogs(p, goals, logs);
    const own = (g: Member) => new Set(mine.filter((l) => l.refId === g.id).map((l) => l.date)).size;
    const kidDays = kids.reduce((n, k) => n + routeOf(k).perWeek, 0);
    const total = Math.max(...family.map((g) => routeOf(g).perWeek));
    const taken = family.find((g) => held.has(g.id));
    const full = mine.some((l) => l.date === today) || new Set(mine.map((l) => l.date)).size >= total;
    const part = (g: Member) => (g === p ? Math.max(0, routeOf(p).perWeek - kidDays) : routeOf(g).perWeek);
    const turn = taken ?? (full ? undefined : family.filter((g) => own(g) < part(g)).sort((a, b) => own(a) / part(a) - own(b) / part(b))[0]);
    for (const g of family) if (g !== turn) out.add(g.id);
  }
  return out;
}

/** O objetivo maior de que este parece fazer parte: "slap no violão" tem tudo o que "Tocar violão" diz. */
export function guessParent<T extends Pick<Goal, 'id' | 'name' | 'parentId'>>(title: string, icon: RouteIcon, goals: readonly T[]): T | undefined {
  const same = (s: string) => shortName(s).trim().toLowerCase();
  const hit = goals.filter((g) => !g.parentId && same(g.name) !== same(title) && sameThing(shortName(g.name), title, icon) && !sameThing(title, shortName(g.name), icon));
  return hit.length === 1 ? hit[0] : undefined;
}
