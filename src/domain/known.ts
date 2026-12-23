import type { DateKey } from './dates';
import { plain } from './routeIcons';

/** O que já está no caderno ou na rota do dia. "Depois do almoço" se apoia nele, e nada entra duas vezes. */
export interface Known {
  key: string;
  date: DateKey;
  title: string;
  at: number | null;
  minutes: number;
  /** `journal`: já foi contado. `route`: está marcado para hoje. */
  place: 'journal' | 'route';
  done?: boolean;
}

const FILL = new Set(
  'eu fiquei ficar fiz fazer fui ir toquei tocar joguei jogar estudei estudar li ler vi ver assisti assistir treinei treinar pratiquei praticar comecei comecar continuei continuar vendo jogando estudando tocando lendo fazendo assistindo acho que so ja um uma o a os as de do da dos das no na nos nas em com por para pra pro e meu minha meus minhas pouco'.split(' '),
);
const MEALS: Array<[RegExp, string]> = [
  [/^almo[cç]/, 'almoco'],
  [/^(?:jantar|jantei|janta)$/, 'jantar'],
  [/^(?:lanche|lanchei|lanchar)$/, 'lanche'],
  [/^(?:cafe)$/, 'cafe'],
];
const mealOf = (w: string[]) => MEALS.find(([re]) => w.some((x) => re.test(x)))?.[1];
const wordsOf = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
/** "Toquei violão" e "Tocar violão" têm o mesmo assunto; "Li o capítulo 5" e "Li o capítulo 6", não. */
export function sameSubject(a: string, b: string): boolean {
  const [x, y] = [wordsOf(a), wordsOf(b)];
  if (mealOf(x) || mealOf(y)) return mealOf(x) === mealOf(y);
  const key = (w: string[]) => [...new Set(w.filter((t) => !FILL.has(t)))].sort().join(' ');
  return !!key(x) && key(x) === key(y);
}

const near = (a: number | null, b: Known) => a === null || b.at === null || (a >= b.at - 45 && a <= b.at + Math.max(b.minutes, 0) + 45);
/** A mesma coisa já contada neste dia. Com horas bem diferentes é outra vez, e não repetição. */
export const toldAlready = (known: readonly Known[], f: { title: string; date: DateKey; at: number | null }): Known | undefined => known.find((k) => k.place === 'journal' && k.date === f.date && near(f.at, k) && sameSubject(k.title, f.title));
/** O "almoço" de "depois do almoço": vale o que já foi contado ou marcado neste dia. */
export function findAfter(known: readonly Known[], what: string, date: DateKey): Known | undefined {
  const w = wordsOf(what).filter((x) => !FILL.has(x));
  const day = known.filter((k) => k.date === date);
  return day.find((k) => sameSubject(k.title, what)) ?? (w.length ? day.find((k) => w.every((x) => wordsOf(k.title).includes(x))) : undefined);
}
/** Quando ela acabou. Refeição sem fim dito leva uma meia hora. */
export const endOf = (k: Known): number | null => (k.at === null ? null : k.minutes > 0 ? k.at + k.minutes : mealOf(wordsOf(k.title)) ? k.at + 30 : null);
