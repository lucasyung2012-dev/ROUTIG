import { bookState, movedLog } from './books';
import type { DateKey } from './dates';
import type { Goal } from './goals';
import { habitsFedBy, goalFor, sameThing, spokenChapters } from './habitLink';
import type { LibraryItem } from './library';
import { routeOf, type StopSource } from './route';
import { plain, type RouteIcon } from './routeIcons';

/* A estante, o objetivo e o hábito de ler andam juntos: "Ler Secret Wars" vale para o livro que já está na Biblioteca. */

const READS = /^(?:ler|li|leitura|continuar|continuei|terminar|terminei|comecar|comecei|acabar|acabei|read|reading|finish|start|continue)\b/;
type G = Parameters<typeof goalFor>[0][number];

/** O livro da estante que esta parada lê: o ligado ao objetivo ou, sem ele, o do nome dito. */
export function shelfBook(items: readonly LibraryItem[], title: string, icon: RouteIcon, goalId?: string): LibraryItem | undefined {
  const books = items.filter((i) => !i.deletedAt && (i.kind === 'book' || i.kind === 'pdf'));
  const named = (l: readonly LibraryItem[]) => l.filter((i) => sameThing(i.title, title, 'book') || sameThing(title, i.title, 'book'));
  if (goalId) {
    const mine = books.filter((i) => i.refs.some((r) => r.type === 'goal' && r.id === goalId));
    const hit = named(mine);
    if (hit.length === 1 || mine.length === 1) return hit[0] ?? mine[0];
    if (mine.length) return undefined;
  }
  if (icon !== 'book' && !goalId) return undefined;
  if (!READS.test(plain(title))) return undefined;
  const hit = named(books);
  return hit.length === 1 ? hit[0] : undefined;
}

/** Tudo o que uma parada nova também marca quando for feita: serve para mostrar no "+". */
export function linksOf<H extends { id: string; name: string }>(p: { title: string; icon: RouteIcon; source: StopSource; goal?: G }, all: { goals: readonly G[]; habits: readonly H[]; items: readonly LibraryItem[] }): { goal?: G; habits: H[]; book?: LibraryItem } {
  const goal = p.goal ?? (p.source === 'goal' ? undefined : goalFor(all.goals, p.title, p.icon));
  const fed = [
    ...habitsFedBy({ source: p.source, refId: '', title: p.title, icon: p.icon }, all.habits, all.goals),
    ...(goal ? habitsFedBy({ source: 'goal', refId: goal.id, title: goal.name, icon: routeOf(goal).icon }, all.habits, all.goals) : []),
  ];
  return { ...(goal ? { goal } : {}), habits: all.habits.filter((h) => fed.includes(h)), ...(p.icon === 'book' ? { book: shelfBook(all.items, p.title, p.icon, goal?.id) } : {}) };
}

/** Quanto a leitura anda no livro. O que mora no objetivo anda por lá; página, só com número dito. */
export function shelfStep(item: LibraryItem, goals: readonly Goal[], title: string, date: DateKey, quiet: boolean): number {
  const s = bookState(item, goals);
  if (s.book) return 0;
  // Sem capítulos ou páginas, vale o dia de leitura.
  if (s.unit === 'none' || !s.chapters) return s.log[date] ? 0 : 1;
  if (quiet) return 0;
  const said = spokenChapters(title, s.read, s.unit === 'pages');
  return Math.max(0, Math.min(s.chapters - s.read, said ?? (s.unit === 'pages' ? 0 : 1)));
}
/** O livro depois de andar `by` (negativo desfaz). */
export function shelfPatch(item: LibraryItem, by: number, date: DateKey): Partial<LibraryItem> {
  const log = movedLog(item.readLog ?? {}, by, date);
  if (item.unit === 'none' || !item.chapters) return { readLog: log, readStatus: 'reading' };
  const read = Math.min(item.chapters ?? 0, Math.max(0, (item.read ?? 0) + by));
  return { readLog: log, read, ...(item.kind === 'book' ? { readStatus: item.chapters && read >= item.chapters ? ('read' as const) : ('reading' as const) } : {}) };
}

const SHORT: Array<[RegExp, number]> = [
  [/^(?:me )?(?:preparar|arrumar|aprontar)(?: tudo)? (?:pra|para) (?:dormir|a cama|deitar)\b/, 30],
  [/\b(?:escovar|fio dental|remedio|agua|vitamina|lixo|arrumar a cama|regar|trocar de roupa)\b/, 5],
  [/\b(?:banho|lanchar|lanche|cafe da manha|tomar (?:um )?cafe|louca|varrer|alongar|meditar|mochila|ligar p|me arrumar|roupa)\b/, 15],
  // Fora de casa ou com visita, uma refeição demora mais.
  [/^(?:o )?(?:almocar|almoco|jantar|janta)\b(?!.*\b(?:com|na|no|em|fora|da|do|natal|pascoa|ano novo|aniversario|casamento|familia)\b)/, 30],
  [/\b(?:passear com|passeio com|levar) o cachorro\b/, 30],
];
/** Quanto leva, quando a pessoa não disse: escovar o dente não ocupa uma hora. */
export function usualMinutes(title: string, otherwise: number): number {
  const p = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return SHORT.find(([re]) => re.test(p))?.[1] ?? otherwise;
}
