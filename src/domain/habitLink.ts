import { isOpenGoal, type Goal } from './goals';
import { routeOf, type Stop } from './route';
import { iconFor, plain, type RouteIcon } from './routeIcons';

/*
 * A ligação entre hábito, objetivo e parada. "Violão" (hábito) e "Tocar violão" (objetivo) são a mesma
 * coisa: feito um, o outro também vale. A ligação feita à mão no objetivo manda mais que o nome.
 */

/** Palavras que não dizem o assunto. */
const EMPTY = new Set('tocar toco estudar estudo praticar pratica aprender treinar fazer ir jogar ler leitura terminar comecar continuar um uma o a os as de do da dos das no na em com por para e meu minha todo toda todos dia dias hoje min minutos minuto hora horas vez vezes semana play playing study studying practice practise learn train read reading do go finish start the my every day daily for of to and minutes minute hour hours times week'.split(' '));
/** O assunto inteiro: "ler", "leitura" ou "treino" valem para qualquer livro ou qualquer esporte. */
const GENERIC: Array<[RegExp, RouteIcon[]]> = [
  [/^(ler|leitura|livro|read|reading|book)$/, ['book']],
  [/^(treino|treinar|esporte|exercicio|workout|exercise|sport)$/, ['sport']],
  [/^(estudar|estudo|study|studying)$/, ['study', 'language']],
  [/^(musica|instrumento|music|instrument)$/, ['music']],
  [/^(idioma|lingua|language)$/, ['language']],
];
/** "Menos celular" ou "sem doce" não se cumprem fazendo a coisa. */
const AVOID = /\b(menos|sem|nao|parar|evitar|less|no|stop|avoid|without)\b/;

const tokens = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !/^\d+$/.test(w));
const topic = (s: string) => [...new Set(tokens(s).filter((w) => !EMPTY.has(w)))];
const UNIT = /^(pagina|paginas|capitulo|capitulos|page|pages|chapter|chapters|min|minutos|minutes|dia|dias|day|todo|every|de|um|uma|a|the|por|hoje|hora|horas|fazer|do|hour|hours)$/;

/** O hábito e isto são a mesma coisa? `strict`: em tarefa e compromisso o assunto tem que ser só esse. */
export function sameThing(habit: string, title: string, icon: RouteIcon, strict = false): boolean {
  if (AVOID.test(plain(habit))) return false;
  const main = tokens(habit).filter((w) => !UNIT.test(w));
  const generic = main.length === 1 ? GENERIC.find(([re]) => re.test(main[0]!)) : undefined;
  if (generic) return !strict && generic[1].includes(icon);
  const [h, o] = [topic(habit), topic(title)];
  return h.length > 0 && h.every((w) => o.includes(w)) && (!strict || o.length === h.length);
}

type G = Pick<Goal, 'id' | 'name' | 'refs' | 'status'> & Parameters<typeof routeOf>[0];
const linkedByHand = (habitId: string, goals: readonly G[]) => goals.filter((g) => g.refs.some((r) => r.type === 'habit' && r.id === habitId));

/** Objetivos em aberto que este hábito cumpre: os ligados à mão ou, sem nenhum, os do mesmo assunto. */
export function goalsOf(habit: { id: string; name: string }, goals: readonly G[]): G[] {
  const open = goals.filter((g) => isOpenGoal(g));
  const hand = linkedByHand(habit.id, open);
  return hand.length ? hand : open.filter((g) => sameThing(habit.name, g.name, routeOf(g).icon));
}

/** Hábitos que esta parada também cumpre. */
export function habitsFedBy<H extends { id: string; name: string }>(stop: Pick<Stop, 'source' | 'refId' | 'title' | 'icon'>, habits: readonly H[], goals: readonly G[]): H[] {
  if (stop.source === 'habit') return [];
  if (stop.source === 'goal') return habits.filter((h) => goalsOf(h, goals).some((g) => g.id === stop.refId));
  return habits.filter((h) => sameThing(h.name, stop.title, stop.source === 'study' ? 'study' : iconFor(stop.title, 'task'), stop.source !== 'study'));
}
