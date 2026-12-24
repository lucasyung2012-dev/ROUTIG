import { addDays, startOfWeek, type DateKey } from './dates';
import type { GymMove } from './areaTalk';
import { plain } from './routeIcons';

const weekStart = (d: DateKey) => startOfWeek(d, 1);
type A = { date: DateKey; title: string; sets?: ReadonlyArray<{ ex: string; reps: number; unit?: 's' | 'min' }> };
const KNOWN = ['Esteira', 'Escada', 'Bicicleta', 'Elíptico', 'Perna', 'Braço', 'Peito', 'Costas', 'Ombro', 'Abdômen', 'Glúteo', 'Tríceps', 'Bíceps', 'Alongamento', 'Corda'];
/** O que foi feito nesses treinos, sem repetir, com os minutos quando foram ditos. */
export function movesOf(acts: readonly A[]): GymMove[] {
  const out = new Map<string, GymMove>();
  const put = (name: string, minutes: number | null) => {
    const k = KNOWN.find((x) => plain(x) === plain(name)) ?? name;
    out.set(k, { name: k, minutes: minutes ?? out.get(k)?.minutes ?? null });
  };
  for (const a of acts) {
    for (const n of a.title.split(',').map((x) => x.trim())) if (KNOWN.some((k) => plain(k) === plain(n))) put(n, null);
    for (const s of a.sets ?? []) if (s.unit === 'min') put(s.ex, s.reps);
  }
  return [...out.values()];
}
/** Semanas seguidas com treino (a atual ainda pode estar em aberto) e o que mais treinou em 90 dias. */
export function gymCard(acts: readonly A[], today: DateKey, monday = weekStart(today)): { weeks: number; top: Array<{ name: string; count: number }> } {
  const trained = new Set(acts.map((a) => weekStart(a.date)));
  let w = trained.has(monday) ? monday : addDays(monday, -7);
  let weeks = 0;
  for (; trained.has(w); w = addDays(w, -7)) weeks++;
  const n = new Map<string, number>();
  for (const a of acts) if (a.date > addDays(today, -90)) for (const m of movesOf([a])) n.set(m.name, (n.get(m.name) ?? 0) + 1);
  return { weeks, top: [...n].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) };
}
