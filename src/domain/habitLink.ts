import { isOpenGoal, type Goal } from './goals';
import { currentBook, routeOf, shortName, type Stop } from './route';
import { isExamTitle } from './study';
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
const UNIT = /^(pagina|paginas|edicao|edicoes|capitulo|capitulos|page|pages|chapter|chapters|min|minutos|minutes|dia|dias|day|todo|every|de|um|uma|a|the|por|hoje|hora|horas|fazer|do|hour|hours)$/;

/** Quando e quanto não mudam o assunto: "Ler “The Hunger Games” antes de dormir, 1 capítulo por dia" é ler esse livro. */
const HOW = /[,(]?\s*\b(?:antes de (?:dormir|deitar)|(?:de|pela|a|à|todas? as?|toda) (?:manh[ãa]|tarde|noites?)|depois d[aoe] \S+|(?:pelo menos |s[óo] )?(?:\d+|uma?|dois|duas|tr[êe]s) (?:cap[íi]tulos?|p[áa]ginas?|edi[çc][õo]es|edi[çc][ãa]o|chapters?|pages?)(?: (?:por|a cada|per|a) (?:dia|day))?|before (?:bed|sleep)|every (?:night|morning))(?=$|[\s,.)])/giu;
function bare(habit: string): string {
  // O nome entre aspas é o assunto inteiro.
  const q = /^(\S+)\s.*?[“"«]([^”"»]{3,})[”"»]/u.exec(habit);
  if (q) return `${q[1]} ${q[2]}`;
  const s = habit.replace(HOW, ' ').trim();
  return topic(s).length ? s : habit;
}

/** O hábito e isto são a mesma coisa? `strict`: em tarefa e compromisso o assunto tem que ser só esse. */
export function sameThing(habit: string, title: string, icon: RouteIcon, strict = false): boolean {
  if (AVOID.test(plain(habit))) return false;
  habit = bare(habit);
  const main = tokens(habit).filter((w) => !UNIT.test(w));
  const generic = main.length === 1 ? GENERIC.find(([re]) => re.test(main[0]!)) : undefined;
  // "Ler Secret Wars" cumpre o hábito "Ler"; "devolver o livro", não.
  if (generic) return (!strict || ACT.test(tokens(title)[0] ?? '')) && generic[1].includes(icon);
  const [h, o] = [topic(habit), topic(title)];
  // "Bebi água" é "Beber água"; "arrumei a cama" é "Arrumar a cama".
  const same = (a: string, b: string) => a === b || (root(a).length > 2 && a !== root(a) && b !== root(b) && root(a) === root(b));
  return h.length > 0 && h.every((w) => o.some((x) => same(w, x))) && (!strict || o.length === h.length);
}

/** O assunto do objetivo, sem o prazo escrito junto ("… até o final das férias"). */
const topicOf = (g: { name: string }) => shortName(g.name);

type G = Pick<Goal, 'id' | 'name' | 'refs' | 'status' | 'parentId' | 'unlinked'> & Parameters<typeof routeOf>[0];
const linkedByHand = (habitId: string, goals: readonly G[]) => goals.filter((g) => g.refs.some((r) => r.type === 'habit' && r.id === habitId));

const ACT = /^(?:comecar|continuar|continuei|comecei|terminar|terminei|ler|li|tocar|toquei|estudar|estudei|praticar|pratiquei|treinar|treinei|fazer|fiz|ir|fui|jogar|joguei|desenvolver|trabalhar|trabalhei|revisar|revisei|read|play|played|study|studied|practice|do|go|went)$/;
const BOOKISH = new Set(['livro', 'capitulo', 'capitulos', 'pagina', 'paginas', 'edicao', 'edicoes', 'parte', 'partes', 'mais', 'ate', 'continuar', 'comecei', 'continuei', 'li', 'pouco', 'eu', 'book', 'chapter', 'chapters']);
/** Com o maior e o de dentro no mesmo assunto, vale o maior: o de dentro só quando a frase diz o que ele tem de próprio. */
const top = <T extends G>(list: T[]): T[] => list.filter((g) => !g.parentId || !list.some((p) => p.id === g.parentId));
const SOFT = new Set('saber aprender conseguir melhorar tecnica tecnicas final ate novo nova novos novas mais bem'.split(' '));
/** "Treinei slap": o objetivo de dentro que tem essa palavra. */
function inner<T extends G>(goals: readonly T[], title: string): T | undefined {
  const said = tokens(title);
  if (!said.some((x) => ACT.test(x))) return undefined;
  const hit = goals.filter((g) => {
    const p = g.parentId ? goals.find((x) => x.id === g.parentId) : undefined;
    if (!p) return false;
    const own = topic(topicOf(g)).filter((w) => w.length > 2 && !SOFT.has(w) && !topic(topicOf(p)).includes(w));
    return own.length > 0 && own.filter((w) => said.includes(w)).length >= Math.ceil(own.length / 2);
  });
  return hit.length === 1 ? hit[0] : undefined;
}
/** O único objetivo em aberto do mesmo assunto. "Ler o livro" ou "ler capítulo 5" valem para o livro da vez, se for um só. */
export function matchGoal<T extends G>(goals: readonly T[], title: string, icon: RouteIcon, past = false): T | undefined {
  const w = tokens(title);
  if (!past && !ACT.test(w[0] ?? '')) return undefined;
  const open = goals.filter((g) => isOpenGoal(g) && !routeOf(g).off);
  const own = inner(open, title);
  if (own) return own;
  const same = top(open.filter((g) => sameThing(topicOf(g), title, icon)));
  if (same.length) return same.length === 1 ? same[0] : undefined;
  // "Estudar alemão" serve para "Chegar no A1 de alemão": tudo o que foi dito está no objetivo, e ele é um só.
  const said = topic(title).filter((x) => !SOFT.has(x));
  const wide = said.length ? top(open.filter((g) => routeOf(g).icon === icon && said.every((x) => topic(topicOf(g)).includes(x)))) : [];
  if (wide.length) return wide.length === 1 ? wide[0] : undefined;
  if (icon !== 'book' && !w.some((x) => /^(li|livro|capitulos?|paginas?|edicao|edicoes)$/.test(x))) return undefined;
  if (w.some((x) => !EMPTY.has(x) && !BOOKISH.has(x))) return undefined;
  const books = open.filter((g) => routeOf(g).icon === 'book');
  return books.length === 1 ? books[0] : undefined;
}

const root = (w: string) => w.replace(/(?:ar|er|ir|ei|ou|i)$/, '').replace(/gu$/, 'g').replace(/qu$/, 'c').slice(0, 7);
const TASK_FILL = new Set(['terminei', 'acabei', 'conclui', 'fiz', 'ja', 'eu', 'de', 'a', 'o', 'as', 'os', 'tarefa', 'da', 'do', 'das', 'dos', 'para', 'pra', 'com', 'e', 'em', 'no', 'na', 'fazer']);
/** "Terminei a tarefa de devolver o livro", "comprei o presente da mãe": a tarefa aberta que isto conclui. */
export function matchTask<T extends { title: string }>(tasks: readonly T[], said: string): T | undefined {
  const w = tokens(said).filter((x) => !TASK_FILL.has(x)).map(root);
  const clear = /\btarefa\b/.test(plain(said));
  const hit = tasks.filter((t) => {
    const k = tokens(t.title).filter((x) => !TASK_FILL.has(x)).map(root);
    if (!k.length || !w.length) return false;
    if (clear) return w.every((x) => k.includes(x)) || k.every((x) => w.includes(x));
    return k.length > 1 && k.every((x) => w.includes(x));
  });
  return hit.length === 1 ? hit[0] : undefined;
}

/** O objetivo que um compromisso ou uma tarefa cumpre: "ler às 21h", "Kumon". Prova não é estudo. */
export function goalFor<T extends G>(goals: readonly T[], title: string, icon: RouteIcon): T | undefined {
  if (isExamTitle(title)) return undefined;
  const m = matchGoal(goals, title, icon);
  if (m) return m;
  const same = top(goals.filter((g) => isOpenGoal(g) && !routeOf(g).off && sameThing(topicOf(g), title, icon, true)));
  return same.length === 1 ? same[0] : undefined;
}

/** O número dito: "2 capítulos" anda dois; "até o capítulo 8" anda até lá. */
export function spokenChapters(title: string, read: number, pages = false): number | null {
  const p = plain(title);
  const part = pages ? '(?:paginas?|pages?)' : '(?:capitulos?|chapters?|edicao|edicoes|issues?|partes?|parts?)';
  const upTo = new RegExp(`\\b${part} (\\d{1,4})\\b`).exec(p);
  const many = new RegExp(`\\b(\\d{1,4}) ${part}\\b`).exec(p);
  return upTo ? Number(upTo[1]) - read : many ? Number(many[1]) : null;
}

/** Quantos capítulos o compromisso avança: o que o nome diz ("ler 2 capítulos", "até o capítulo 8") ou um. */
export function chaptersOf(g: G, title: string): { title: string; count: number } | null {
  const book = routeOf(g).kind === 'book' ? currentBook(routeOf(g)) : undefined;
  if (!book) return null;
  const said = spokenChapters(title, book.read);
  // "Ler 20 páginas" não diz quantos capítulos andaram.
  if (said === null && /\b(?:paginas?|pages?)\b/.test(plain(title))) return null;
  const count = Math.min(book.chapters - book.read, said ?? 1);
  return count > 0 ? { title: book.title, count } : null;
}

/** Objetivos em aberto que este hábito cumpre: os ligados à mão ou, sem nenhum, os do mesmo assunto. */
export function goalsOf(habit: { id: string; name: string }, goals: readonly G[]): G[] {
  const open = goals.filter((g) => isOpenGoal(g));
  const hand = linkedByHand(habit.id, open);
  return hand.length ? hand : top(open.filter((g) => !g.unlinked?.includes(habit.id) && sameThing(habit.name, topicOf(g), routeOf(g).icon)));
}

/** Hábitos que esta parada também cumpre. */
export function habitsFedBy<H extends { id: string; name: string }>(stop: Pick<Stop, 'source' | 'refId' | 'title' | 'icon'>, habits: readonly H[], goals: readonly G[]): H[] {
  if (stop.source === 'habit') return [];
  if (stop.source === 'goal') {
    // O que se faz no de dentro conta para o maior, então marca os hábitos dele também.
    const me = goals.find((g) => g.id === stop.refId);
    // Ligado à mão a outro objetivo, o hábito com o nome deste mesmo assunto também vale.
    return habits.filter((h) => (me && !me.unlinked?.includes(h.id) && topic(bare(h.name)).length > 0 && sameThing(h.name, topicOf(me), routeOf(me).icon)) || goalsOf(h, goals).some((g) => g.id === stop.refId || (!!me?.parentId && g.id === me.parentId && !me.unlinked?.includes(h.id))));
  }
  return habits.filter((h) => sameThing(h.name, stop.title, stop.source === 'study' ? 'study' : iconFor(stop.title, 'task'), stop.source !== 'study'));
}
