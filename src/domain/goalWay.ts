import type { Goal, GoalArea, GoalInput } from './goals';
import { routeOf, shortName, type GoalRoute } from './route';
import { iconFor, plain } from './routeIcons';

/**
 * Como a pessoa avança num objetivo. É a única escolha na tela: o tipo guardado (mensurável, por
 * etapas…) e o jeito de entrar na rota saem daqui.
 */
export const GOAL_WAYS = ['week', 'end', 'book', 'number'] as const;
export type GoalWay = (typeof GOAL_WAYS)[number];

export function wayOf(g: Pick<Goal, 'name' | 'type' | 'route' | 'milestones'>): GoalWay {
  const kind = routeOf(g).kind;
  if (kind === 'book') return 'book';
  if (g.type === 'measurable') return 'number';
  return g.type === 'stages' || kind === 'steps' ? 'end' : 'week';
}

/** Pelo nome: "juntar 500 reais", "ler Hunger Games", "terminar o jogo". Na dúvida, toda semana. */
export function guessWay(name: string): GoalWay {
  const s = plain(name).trim();
  if (/\b(juntar|economizar|guardar|poupar|perder|ganhar|save|lose|earn)\b.*\d/.test(s) || /^(ler|read) \d+ (livros|books)\b/.test(s)) return 'number';
  if (/^((terminar|acabar|comecar|continuar)( de| a)? )?(ler|a leitura|read|finish reading)\b/.test(s) || /\b(livro|book)\b/.test(s)) return 'book';
  if (/^(terminar|acabar|finalizar|concluir|lancar|publicar|construir|criar|montar|finish|complete|launch|release|build|create)\b/.test(s)) return 'end';
  return 'week';
}

/** Número e unidade escritos no nome: "ler 12 livros" → 12 livros. */
export function readTarget(name: string): { target: number; unit: string } | null {
  const m = /(R\$|US\$|\$|€)?\s*(\d[\d.,]*)(?:\s*(mil|milhão|milhões|milhao|milhoes)(?!\p{L})(?:\s+de(?!\p{L}))?)?\s*([\p{L}%]+)?/iu.exec(name);
  if (!m) return null;
  // Vírgula com até duas casas no fim é decimal; o resto separa milhares.
  const n = (m[3] ? (/^mil$/i.test(m[3]) ? 1000 : 1_000_000) : 1) * Number(m[2]!.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.').replace(/\.$/, ''));
  if (!Number.isFinite(n) || n === 0) return null;
  return { target: n, unit: (m[1] ?? (/^(ate|em|por|de|no|na|to|by|in|for)$/.test(plain(m[4] ?? '')) ? '' : (m[4] ?? ''))).slice(0, 30) };
}

export const bookTitle = (name: string) => shortName(name).replace(/^((terminar|acabar|come[cç]ar|continuar)( de| a)? )?(ler|read|finish reading)\s+(o livro\s+|the book\s+)?/i, '').trim() || name;

const AREA: Partial<Record<GoalRoute['icon'], GoalArea>> = { sport: 'sports', study: 'academic', language: 'learning', book: 'learning', music: 'creative' };
export const areaFor = (name: string): GoalArea => AREA[iconFor(name)] ?? 'personal';

/** O que muda no objetivo quando a pessoa escolhe outro jeito. Nada já escrito se perde. */
export const typeFor = (way: GoalWay, before?: GoalInput['type']): GoalInput['type'] => (way === 'number' ? 'measurable' : way === 'end' ? 'stages' : before === 'skill' ? 'skill' : 'qualitative');
export const kindFor = (way: GoalWay): GoalRoute['kind'] => (way === 'book' ? 'book' : way === 'end' ? 'steps' : 'rhythm');
