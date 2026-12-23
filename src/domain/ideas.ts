import { diffDays, type DateKey } from './dates';
import type { Done } from './history';
import { plain, type RouteIcon } from './routeIcons';

/* Sorteia para mim: escolhe pelo que a pessoa já fez, desde o começo. Roda no aparelho, com uma lista
   escrita à mão (sem internet e sem IA), então só conhece os livros e filmes daqui; do resto, usa o próprio histórico. */

type Work = [pt: string, en: string];
interface Series {
  tag: string;
  works: Work[];
}
const BOOKS: Series[] = [
  { tag: 'dystopia', works: [['Jogos Vorazes', 'The Hunger Games'], ['Em Chamas', 'Catching Fire'], ['A Esperança', 'Mockingjay'], ['A Cantiga dos Pássaros e das Serpentes', 'The Ballad of Songbirds and Snakes'], ['Amanhecer na Colheita', 'Sunrise on the Reaping']] },
  { tag: 'dystopia', works: [['Divergente', 'Divergent'], ['Insurgente', 'Insurgent'], ['Convergente', 'Allegiant']] },
  { tag: 'dystopia', works: [['Maze Runner: Correr ou Morrer', 'The Maze Runner'], ['Maze Runner: Prova de Fogo', 'The Scorch Trials'], ['Maze Runner: A Cura Mortal', 'The Death Cure']] },
  { tag: 'dystopia', works: [['O Doador de Memórias', 'The Giver']] },
  { tag: 'scifi', works: [["O Jogo do Exterminador", "Ender's Game"]] },
  { tag: 'scifi', works: [['O Guia do Mochileiro das Galáxias', "The Hitchhiker's Guide to the Galaxy"]] },
  { tag: 'scifi', works: [['Vinte Mil Léguas Submarinas', 'Twenty Thousand Leagues Under the Sea']] },
  { tag: 'fantasy', works: [['O Ladrão de Raios', 'The Lightning Thief'], ['O Mar de Monstros', 'The Sea of Monsters'], ['A Maldição do Titã', "The Titan's Curse"], ['A Batalha do Labirinto', 'The Battle of the Labyrinth'], ['O Último Olimpiano', 'The Last Olympian']] },
  { tag: 'fantasy', works: [['Harry Potter e a Pedra Filosofal', "Harry Potter and the Sorcerer's Stone"], ['Harry Potter e a Câmara Secreta', 'Harry Potter and the Chamber of Secrets'], ['Harry Potter e o Prisioneiro de Azkaban', 'Harry Potter and the Prisoner of Azkaban'], ['Harry Potter e o Cálice de Fogo', 'Harry Potter and the Goblet of Fire']] },
  { tag: 'fantasy', works: [['O Hobbit', 'The Hobbit'], ['A Sociedade do Anel', 'The Fellowship of the Ring'], ['As Duas Torres', 'The Two Towers'], ['O Retorno do Rei', 'The Return of the King']] },
  { tag: 'mystery', works: [['Um Estudo em Vermelho', 'A Study in Scarlet'], ['O Signo dos Quatro', 'The Sign of the Four']] },
  { tag: 'mystery', works: [['E Não Sobrou Nenhum', 'And Then There Were None'], ['Assassinato no Expresso do Oriente', 'Murder on the Orient Express']] },
  { tag: 'life', works: [['Extraordinário', 'Wonder']] },
];
const FILMS: Series[] = [
  { tag: 'dystopia', works: [['Jogos Vorazes', 'The Hunger Games'], ['Jogos Vorazes: Em Chamas', 'The Hunger Games: Catching Fire'], ['Jogos Vorazes: A Esperança', 'The Hunger Games: Mockingjay']] },
  { tag: 'hero', works: [['Homem-Aranha no Aranhaverso', 'Spider-Man: Into the Spider-Verse'], ['Homem-Aranha: Através do Aranhaverso', 'Spider-Man: Across the Spider-Verse']] },
  { tag: 'hero', works: [['Os Incríveis', 'The Incredibles'], ['Os Incríveis 2', 'Incredibles 2']] },
  { tag: 'feel', works: [['Divertida Mente', 'Inside Out'], ['Divertida Mente 2', 'Inside Out 2']] },
  { tag: 'feel', works: [['Viva: A Vida é uma Festa', 'Coco']] },
  { tag: 'scifi', works: [['De Volta para o Futuro', 'Back to the Future'], ['De Volta para o Futuro 2', 'Back to the Future Part II'], ['De Volta para o Futuro 3', 'Back to the Future Part III']] },
  { tag: 'scifi', works: [['WALL-E', 'WALL-E']] },
  { tag: 'fantasy', works: [['Como Treinar o seu Dragão', 'How to Train Your Dragon'], ['Como Treinar o seu Dragão 2', 'How to Train Your Dragon 2']] },
  { tag: 'fantasy', works: [['Harry Potter e a Pedra Filosofal', "Harry Potter and the Sorcerer's Stone"], ['Harry Potter e a Câmara Secreta', 'Harry Potter and the Chamber of Secrets']] },
];
const SONGS: Record<'strings' | 'keys', string[]> = {
  strings: ['Asa Branca', 'Stand by Me', 'Three Little Birds', "Knockin' on Heaven's Door", 'Trem-Bala', 'Riptide', 'Wish You Were Here'],
  keys: ['Ode à Alegria', 'Let It Be', 'Für Elise', 'Asa Branca', 'Clocks'],
};
const SPORTS: Array<[RegExp, Work[]]> = [
  [/futebol|futsal|soccer|football/, [['Tênis', 'Tennis'], ['Basquete', 'Basketball'], ['Vôlei', 'Volleyball'], ['Futsal', 'Futsal']]],
  [/tenis|tennis|badminton/, [['Ping-pong', 'Table tennis'], ['Futebol', 'Soccer'], ['Badminton', 'Badminton']]],
  [/basquete|volei|basketball|volleyball/, [['Tênis', 'Tennis'], ['Futebol', 'Soccer'], ['Handebol', 'Handball']]],
  [/academia|gym|treino|workout|muscula/, [['Natação', 'Swimming'], ['Corrida leve', 'An easy run'], ['Tênis', 'Tennis'], ['Bicicleta', 'Cycling']]],
  [/corrida|correr|run|bike|bicicleta|natacao|swim|cycl/, [['Trilha', 'Hiking'], ['Natação', 'Swimming'], ['Bicicleta', 'Cycling'], ['Basquete', 'Basketball']]],
];

export type IdeaKind = 'nextBook' | 'likeBook' | 'film' | 'nextFilm' | 'song' | 'songAgain' | 'sport' | 'speak' | 'songLang' | 'test' | 'improve' | 'resume' | 'bit' | 'chapter' | 'recall' | 'walk' | 'draw' | 'friend' | 'tidy' | 'cook';
export interface Idea {
  id: string;
  kind: IdeaKind;
  icon: RouteIcon;
  /** O nome que entra na frase (livro, música, esporte, idioma, objetivo). */
  name: string;
  minutes: number;
  why: { kind: 'did' | 'gap' | 'new'; name: string; count: number };
  goalId?: string;
}

export interface IdeaInput {
  today: DateKey;
  locale: string;
  history: Done[];
  /** Livros do app (objetivos e Library), com o que já foi terminado. */
  books: Array<{ title: string; finished: boolean }>;
  /** Músicas que a pessoa já cadastrou ou tocou. */
  songs: string[];
  goals: Array<{ id: string; name: string; icon: RouteIcon; minutes: number; book?: string }>;
}

const has = (text: string, w: Work) => w.some((x) => plain(text).includes(plain(x)));

/** Continuação da série primeiro; depois, algo do mesmo gênero que ainda não apareceu. */
function follow(list: Series[], known: string[], pick: 0 | 1): { next: Array<[string, string]>; like: Array<[string, string]> } {
  const next: Array<[string, string]> = [];
  const like: Array<[string, string]> = [];
  const seen = (w: Work) => known.some((k) => has(k, w));
  const tags = new Map<string, string>();
  for (const s of list) {
    let last = -1;
    s.works.forEach((w, i) => seen(w) && (last = i));
    if (last < 0) continue;
    tags.set(s.tag, s.works[last]![pick]);
    if (s.works[last + 1]) next.push([s.works[last + 1]![pick], s.works[last]![pick]]);
  }
  for (const s of list) if (tags.has(s.tag) && !s.works.some(seen)) like.push([s.works[0]![pick], tags.get(s.tag)!]);
  return { next, like };
}

const mostOf = (l: Done[]) => {
  const by = new Map<string, { title: string; n: number }>();
  for (const d of l) by.set(plain(d.title), { title: d.title, n: (by.get(plain(d.title))?.n ?? 0) + 1 });
  return [...by.values()].sort((a, b) => b.n - a.n)[0];
};

/** Todas as ideias possíveis agora, com o peso de cada assunto (quanto mais a pessoa faz, mais aparece). */
export function allIdeas(o: IdeaInput): Array<Idea & { weight: number }> {
  const pick = o.locale.startsWith('pt') ? 0 : 1;
  const of = (...icons: RouteIcon[]) => o.history.filter((d) => icons.includes(d.icon));
  const w = (n: number) => 1 + Math.log2(1 + n);
  const out: Array<Idea & { weight: number }> = [];
  const add = (group: Idea[], weight: number) => group.forEach((i) => out.push({ ...i, weight: weight / group.length }));
  const idea = (kind: IdeaKind, icon: RouteIcon, name: string, minutes: number, why: Idea['why'], goalId?: string): Idea => ({ id: `${kind}:${plain(name)}`, kind, icon, name, minutes, why, ...(goalId ? { goalId } : {}) });

  // Leitura: o que veio depois, algo parecido e o filme do livro terminado.
  const reads = of('book');
  const known = [...o.books.map((b) => b.title), ...reads.map((d) => d.title)];
  const finished = o.books.filter((b) => b.finished).map((b) => b.title);
  if (known.length) {
    const f = follow(BOOKS, known, pick);
    add(
      [
        ...f.next.map(([n, from]) => idea('nextBook', 'book', n, 20, { kind: 'did', name: from, count: 0 })),
        ...f.like.map(([n, from]) => idea('likeBook', 'book', n, 20, { kind: 'did', name: from, count: 0 })),
        ...FILMS.flatMap((s) => s.works).filter((x) => finished.some((b) => plain(b) === plain(x[0]) || plain(b) === plain(x[1]))).map((x) => idea('film', 'party', x[pick], 120, { kind: 'did', name: x[pick], count: 0 })),
      ],
      w(reads.length + 1),
    );
  }

  // Filmes vistos.
  const watched = o.history.filter((d) => /\b(filme|cinema|assistir|movie|watch)\b/.test(plain(d.title)) || FILMS.some((s) => s.works.some((x) => d.icon !== 'book' && has(d.title, x))));
  if (watched.length) {
    const f = follow(FILMS, watched.map((d) => d.title), pick);
    add([...f.next, ...f.like].map(([n, from]) => idea('nextFilm', 'party', n, 120, { kind: 'did', name: from, count: 0 })), w(watched.length));
  }

  // Música: uma nova, ou uma que já conhece.
  const music = of('music');
  if (music.length) {
    const top = mostOf(music)!;
    const keys = music.some((d) => /piano|teclado|keyboard/.test(plain(d.title)));
    const strings = music.some((d) => /violao|guitarra|ukulele|guitar/.test(plain(d.title))) || !keys;
    const list = [...new Set([...(strings ? SONGS.strings : []), ...(keys ? SONGS.keys : [])])].filter((s) => ![...o.songs, ...music.map((d) => d.title)].some((k) => plain(k).includes(plain(s))));
    const why = { kind: 'did' as const, name: top.title, count: top.n };
    add([...list.map((s) => idea('song', 'music', s, 25, why)), ...o.songs.slice(0, 6).map((s) => idea('songAgain', 'music', s, 15, why))], w(music.length) * 1.2);
  }

  // Esporte: um parecido que ainda não fez.
  const sport = of('sport');
  if (sport.length) {
    const top = mostOf(sport)!;
    const did = sport.map((d) => plain(d.title));
    const near = SPORTS.filter(([re]) => did.some((d) => re.test(d))).flatMap(([, l]) => l).filter((x) => !did.some((d) => d.includes(plain(x[pick])) || d.includes(plain(x[0]))));
    add([...new Map(near.map((x) => [x[0], x])).values()].map((x) => idea('sport', 'sport', x[pick], 45, { kind: 'did', name: top.title, count: top.n })), w(sport.length));
  }

  const lang = of('language');
  if (lang.length) {
    const top = mostOf(lang)!;
    const why = { kind: 'did' as const, name: top.title, count: top.n };
    add([idea('speak', 'language', top.title, 10, why), idea('songLang', 'language', top.title, 10, why)], w(lang.length));
  }
  const make = of('code', 'game');
  if (make.length) {
    const top = mostOf(make)!;
    const why = { kind: 'did' as const, name: top.title, count: top.n };
    add([idea('test', 'game', top.title, 15, why), idea('improve', 'code', top.title, 25, why)], w(make.length));
  }
  const study = of('study');
  if (study.length) {
    const top = mostOf(study)!;
    add([idea('recall', 'study', top.title, 10, { kind: 'did', name: top.title, count: top.n })], w(study.length) * 0.7);
  }

  // Objetivos parados há dias: vale mais quanto mais tempo.
  for (const g of o.goals) {
    const last = o.history.filter((d) => d.refId === g.id).map((d) => d.date).sort().at(-1);
    const gap = last ? diffDays(o.today, last) : 0;
    if (last && gap === 0) continue;
    if (g.book) add([idea('chapter', 'book', g.book, g.minutes, last ? { kind: gap > 4 ? 'gap' : 'did', name: g.book, count: gap > 4 ? gap : 0 } : { kind: 'new', name: g.book, count: 0 }, g.id)], 1.5);
    else if (last && gap < 5) add([idea('bit', g.icon, g.name, Math.min(15, g.minutes), { kind: 'did', name: g.name, count: o.history.filter((d) => d.refId === g.id).length }, g.id)], 1);
    else add([idea('resume', g.icon, g.name, g.minutes, last ? { kind: 'gap', name: g.name, count: gap } : { kind: 'new', name: g.name, count: 0 }, g.id)], last ? Math.min(4, 1 + gap / 7) : 1.5);
  }

  // Para quem está começando (e uma surpresa de vez em quando).
  const none = { kind: 'new' as const, name: '', count: 0 };
  add([idea('walk', 'sport', '', 20, none), idea('draw', 'star', '', 15, none), idea('friend', 'party', '', 10, none), idea('tidy', 'task', '', 10, none), idea('cook', 'food', '', 30, none)], out.length ? 0.8 : 5);
  return out;
}

/** Sorteia uma, sem repetir as últimas que já saíram. */
export function drawIdea(ideas: Array<Idea & { weight: number }>, recent: string[], rnd: () => number = Math.random): Idea | null {
  const fresh = ideas.filter((i) => !recent.includes(i.id));
  const pool = fresh.length ? fresh : ideas;
  let x = rnd() * pool.reduce((n, i) => n + i.weight, 0);
  return pool.find((i) => (x -= i.weight) <= 0) ?? pool.at(-1) ?? null;
}

/* ---------- As três cartas ---------- */

export type Slot = 'quick' | 'goal' | 'surprise';
export const SLOTS: readonly Slot[] = ['quick', 'goal', 'surprise'];
/** O que a pessoa já jogou fora ou fez, por assunto: de -4 a 4. */
export type Taste = Record<string, number>;
export interface DrawNow {
  /** Minutos do dia. */
  now: number;
  /** Quanto falta para o próximo compromisso (ou para dormir). */
  free: number;
  /** Como a pessoa disse que está. */
  low: boolean;
}
type Weighed = Idea & { weight: number };
const LIGHT: readonly IdeaKind[] = ['walk', 'draw', 'songAgain', 'songLang', 'friend', 'film', 'nextFilm', 'chapter'];
const LOUD: readonly IdeaKind[] = ['song', 'songAgain'];
const OUT: readonly IdeaKind[] = ['sport', 'walk'];

/** O que cabe agora: na hora, no tempo livre, no humor e no gosto. Um objetivo encolhe para caber; o resto sai. */
export function fitIdeas(ideas: readonly Weighed[], taste: Taste, o: DrawNow): Weighed[] {
  const h = o.now / 60;
  const night = h >= 21 || h < 6;
  return ideas.flatMap((i) => {
    const minutes = i.goalId && i.minutes > o.free ? Math.max(10, Math.floor(o.free / 5) * 5) : i.minutes;
    if (minutes > Math.max(10, o.free)) return [];
    if (night && (OUT.includes(i.kind) || i.icon === 'sport')) return [];
    if ((h >= 22 || h < 8) && (LOUD.includes(i.kind) || i.icon === 'music')) return [];
    let weight = i.weight * 2 ** (0.6 * ((taste[i.kind] ?? 0) + 2 * (taste[i.id] ?? 0)));
    if (o.low) weight *= LIGHT.includes(i.kind) ? 2 : minutes > 25 ? 0.3 : 1;
    return [{ ...i, minutes, weight }];
  });
}

const slotFits = (s: Slot, i: Idea) => (s === 'goal' ? !!i.goalId : s === 'quick' ? !i.goalId && i.minutes <= 15 : !i.goalId);

/** Sorteia uma carta para o lugar. Sem nenhuma que sirva, vale qualquer uma que ainda não esteja na mesa. */
export function dealOne(slot: Slot, ideas: readonly Weighed[], out: readonly string[], recent: string[], rnd: () => number = Math.random): Idea | null {
  const table = ideas.filter((i) => !out.includes(i.id));
  const fit = table.filter((i) => slotFits(slot, i));
  return drawIdea(fit.length ? fit : table, recent, rnd);
}
export function dealThree(ideas: readonly Weighed[], recent: string[], rnd: () => number = Math.random): Array<Idea | null> {
  const out: string[] = [];
  return SLOTS.map((s) => {
    const i = dealOne(s, ideas, out, recent, rnd);
    if (i) out.push(i.id);
    return i;
  });
}

/** Jogar fora pesa no assunto e naquela ideia; fazer pesa a favor. */
export function learnTaste(t: Taste, i: Idea, by: 1 | -1): Taste {
  const put = (k: string, n: number) => Math.max(-4, Math.min(4, (t[k] ?? 0) + n));
  return Object.fromEntries(Object.entries({ ...t, [i.kind]: put(i.kind, by * 0.5), [i.id]: put(i.id, by) }).slice(-150));
}
