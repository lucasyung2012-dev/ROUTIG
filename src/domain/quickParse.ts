import { addDays, addMonths, diffDays, isDateKey, parseDateKey, toDateKey, weekday, type DateKey } from './dates';
import type { DayPart } from './route';
import { fromMinutes } from './events';
import { shortTitle } from './quickTitle';
import { iconFor, plain, type RouteIcon } from './routeIcons';

/**
 * Entende uma frase escrita ou ditada ("almoço de família sábado, aproximadamente meio-dia e 10 até 2")
 * e devolve o que criar. Roda no aparelho, sem internet; o resultado sempre aparece para conferir antes de salvar.
 */
export type QuickKind = 'event' | 'span' | 'task' | 'goal' | 'habit';

export interface QuickItem {
  kind: QuickKind;
  title: string;
  icon: RouteIcon;
  date: DateKey;
  /** Último dia (viagens, férias). Igual a `date` nos outros. */
  endDate: DateKey;
  time: string | null;
  durationMin: number;
  /** Horário aproximado: aparece com "≈". */
  approx: boolean;
  /** Dias da semana em que se repete (0 = domingo). Vazio = não repete. */
  repeat: number[];
  /** A pessoa disse o dia? (Sem dia, uma tarefa entra hoje.) */
  hasDate: boolean;
  /** Só para objetivos. */
  perWeek: number | null;
  /** Objetivo: o maior de que ele faz parte, os hábitos ligados e os que a pessoa não quis. */
  parentId?: string | null;
  habitIds?: string[];
  noHabits?: string[];
  chapters: number | null;
  steps: boolean;
  /** "até o fim das férias": o prazo é o último dia das férias marcadas. */
  untilSeason?: boolean;
  /** "até dia 27": o prazo do objetivo. */
  deadline?: DateKey;
  /** Tarefa com prazo: "até sexta", e não "na sexta". */
  due?: boolean;
  /** O motivo dito ("porque…"): fica nas observações, fora do nome. */
  note?: string;
  /** A pessoa disse que é mesmo isto, e não o objetivo parecido que já existe. */
  own?: boolean;
  /** A hora não foi dita: esta é só um palpite, e o "+" pergunta. */
  guess?: string;
  /** Parece compromisso, mas sem dia nenhum: o "+" pergunta qual. */
  noDay?: boolean;
  /** "de manhã", "à noite": quando o objetivo combina mais. */
  when?: DayPart;
  /** "Estou estudando": está acontecendo agora. */
  live?: boolean;
  /** A pessoa disse quanto dura ou até que horas. */
  ends?: boolean;
  /** Ninguém disse quanto dura: veio do costume. */
  usual?: boolean;
  /** O que acontece dentro dela: banho e dente em "preparar pra dormir". */
  inside?: string[];
  /** Último dia do que se repete: "toda quarta até março". */
  last?: DateKey;
  /** Horário de aula: nas férias, só começa depois delas. */
  classes?: true;
  /** Volta todo ano (aniversários). */
  yearly?: boolean;
  /** "Todo dia 10": uma vez por mês. */
  monthly?: boolean;
  /** "Quarta sim, quarta não": de 2 em 2 semanas. */
  every?: 2;
  /** "urgente" ou "importante" dito junto: vale para a tarefa. */
  priority?: 'urgent' | 'high';
  /** Dito em sequência ("depois…, depois…"): entra na rota nessa ordem. */
  queue?: boolean;
  /** Vem logo depois disto, que já está no dia. */
  after?: { key: string; title: string };
}

const WEEKDAYS = ['domingos?|sunday', 'segundas?(?:-feiras?| feiras?)?|monday', 'tercas?(?:-feiras?| feiras?)?|tuesday', 'quartas?(?:-feiras?| feiras?)?|wednesday', 'quintas?(?:-feiras?| feiras?)?|thursday', 'sextas?(?:-feiras?| feiras?)?|friday', 'sabados?|saturday'];
const ANY_DAY = WEEKDAYS.map((w) => `(?:${w})`).join('|');
const MONTHS = ['janeiro|january', 'fevereiro|february', 'marco|march', 'abril|april', 'maio|may', 'junho|june', 'julho|july', 'agosto|august', 'setembro|september', 'outubro|october', 'novembro|november', 'dezembro|december'];
const NUMBERS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
/** Horas: "15", "15h", "15h30", "15:30", "15 horas", "3 e meia", "3 e 20", com "da tarde" no fim. */
const HOUR = '(\\d{1,2})(?:(?::|\\s?h(?:oras?)?(?![a-z]))\\s?([0-5]\\d(?!\\d))?)?(?:\\s?(am|pm)(?![a-z]))?(?:\\s+e\\s+(meia|[0-5]?\\d))?(?:\\s+(?:da|de)\\s+(manha|tarde|noite|madrugada))?';

const SHORT: Record<string, string> = { seg: 'segunda', ter: 'terça', qua: 'quarta', qui: 'quinta', sex: 'sexta', sab: 'sábado', dom: 'domingo' };
const S_DAY = '(?:seg|ter|qua|qui|sex|s[aá]b|dom)';
/** "seg e qua", "ter, qui e sáb", "toda sex": só em par ou depois de "toda", porque "ter" e "dom" também são palavras. */
export const longDays = (s: string): string =>
  s.replace(new RegExp(`(?<!\\p{L})(?:${S_DAY}(?:(?:\\s*[,/]\\s*(?:e )?| e )${S_DAY})+|(?<=(?:tod[ao]s?|na|no|pr[oó]xim[ao]) )${S_DAY})(?!\\p{L})\\.?`, 'giu'), (m) => m.replace(/\s*\/\s*/g, ', ').replace(/\p{L}{3}/gu, (d) => SHORT[plain(d)] ?? d));

/** Texto original e a versão sem acento lado a lado (mesmo tamanho), para cortar os dois juntos. */
class Text {
  p: string;
  constructor(public s: string) {
    this.p = [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
  }
  /** Acha, corta e devolve o trecho. */
  take(re: RegExp): RegExpExecArray | null {
    const m = re.exec(this.p);
    if (!m) return null;
    this.s = `${this.s.slice(0, m.index)} ${this.s.slice(m.index + m[0].length)}`;
    this.p = `${this.p.slice(0, m.index)} ${this.p.slice(m.index + m[0].length)}`;
    return m;
  }
  /** Troca um trecho por outro. */
  swap(re: RegExp, by: (m: RegExpExecArray) => string): void {
    for (let i = 0; i < 6; i++) {
      const m = re.exec(this.p);
      if (!m) return;
      const v = by(m);
      this.s = this.s.slice(0, m.index) + v + this.s.slice(m.index + m[0].length);
      this.p = this.p.slice(0, m.index) + v + this.p.slice(m.index + m[0].length);
    }
  }
}

/** Próxima data com esse dia (e mês, se dito) a partir de hoje. */
function dayOf(day: number, month: number, today: DateKey): DateKey | null {
  const now = parseDateKey(today);
  const key = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (month) return [now.getFullYear(), now.getFullYear() + 1].map((y) => key(y, month)).find((k) => isDateKey(k) && k >= today) ?? null;
  for (let i = 0; i < 12; i++) {
    const m = parseDateKey(addMonths(toDateKey(new Date(now.getFullYear(), now.getMonth(), 1, 12)), i));
    const k = key(m.getFullYear(), m.getMonth() + 1);
    if (isDateKey(k) && k >= today) return k;
  }
  return null;
}

/** "até dia 27", "até sexta", "até o fim do mês", "em duas semanas". Hora ("até 14h") não é prazo. */
function takeDue(x: Text, today: DateKey): DateKey | null {
  const to = '(?:^|[\\s,.;])(?:ate|until|by) (?:[oa] )?';
  const m = x.take(new RegExp(`${to}(?:dia (\\d{1,2})(?:/(\\d{1,2}))?|(\\d{1,2})/(\\d{1,2}))(?!\\d|\\s?h|:)`));
  if (m) return dayOf(Number(m[1] ?? m[3]), Number(m[2] ?? m[4] ?? 0), today);
  if (x.take(new RegExp(`${to}(?:fim|final) d[oe] semestre(?![a-z])`))) return `${today.slice(0, 4)}-${today.slice(5, 7) <= '06' ? '06-30' : '12-31'}`;
  if (x.take(new RegExp(`${to}depois de amanha(?![a-z])`))) return addDays(today, 2);
  if (x.take(new RegExp(`${to}(?:fim|final) d[oe] mes(?![a-z])`))) return addDays(addMonths(`${today.slice(0, 7)}-01`, 1), -1);
  if (x.take(new RegExp(`${to}(?:fim|final) d[oe] ano(?![a-z])`))) return `${today.slice(0, 4)}-12-31`;
  if (x.take(new RegExp(`${to}(?:fim|final) da semana(?![a-z])`))) return addDays(today, (7 - weekday(today)) % 7 || 7);
  if (x.take(new RegExp(`${to}(?:amanha|tomorrow)(?![a-z])`))) return addDays(today, 1);
  for (let i = 0; i < 12; i++) if (x.take(new RegExp(`${to}(?:fim de |final de )?(?:${MONTHS[i]})(?![a-z])`))) return addDays(addMonths(dayOf(1, i + 1, today)!, 1), -1);
  for (let i = 0; i < 7; i++) if (x.take(new RegExp(`${to}(?:pr[oa]xim[oa] )?(?:${WEEKDAYS[i]})(?: que vem)?(?=$|[\\s,.;!?])`))) return addDays(today, (i - weekday(today) + 7) % 7 || 7);
  const n = x.take(/(?:^|[\s,.;])(?:em|daqui a|in) (\d{1,2}|uma?|duas|dois|tres|quatro) (semanas?|mes(?:es)?|weeks?|months?)(?![a-z])/);
  if (n) {
    const k = Number(n[1]) || NUMBERS[n[1]!] || 1;
    return /^(?:s|w)/.test(n[2]!) ? addDays(today, k * 7) : addMonths(today, k);
  }
  return null;
}

/** Lição, redação, capítulo: mesmo com prazo longo, é uma tarefa com dia, e não um objetivo. */
const SCHOOL = /\b(?:redacao|trabalho (?:de|da|do)|relatorio|resumo|licao|dever|tarefa|capitulo \d|paginas? \d|lista de exercicios|exercicios? (?:de|da|do)|slides?|apresentacao|seminario|maquete|cartaz)\b/;
/** O que se alcança aos poucos: com um prazo longe, é objetivo. "Entregar" e "pagar" são tarefas. */
const REACH = /^\s*(?:(?:eu )?(?:preciso|vou) )?(?:conseguir|juntar|guardar|economizar|poupar|perder \d|emagrecer|chegar n[oa]|nadar|correr|tirar \d|melhorar|aprender|zerar|montar uma?|fazer (?:\d+ (?!exercicio|questo|pagina|licoe|trabalho)|uma? (?:jogo|robo|app|aplicativo|site|livro|canal|filme|musica|video)))\b/;

/** Minutos do dia a partir das partes de HOUR. Sem "da manhã", 1 a 6 é da tarde. */
function minutesOf(g: Array<string | undefined>, evening: boolean): number | null {
  let h = Number(g[0]);
  const min = g[1] ? Number(g[1]) : g[3] === 'meia' ? 30 : g[3] ? Number(g[3]) : 0;
  if (h > 24 || min > 59) return null;
  if (h === 24) h = 0;
  const part = g[4];
  if (g[2] === 'pm' || part === 'tarde' || part === 'noite') h = h < 12 ? h + 12 : h;
  else if (g[2] === 'am' || part === 'manha' || part === 'madrugada') h = h === 12 ? 0 : h;
  else if ((h >= 1 && h <= 6 && g[0]!.length === 1) || (evening && h >= 7 && h < 12)) h += 12;
  return h * 60 + min;
}

const B = '(?:^|[\\s,.;])';
const E = '(?=$|[\\s,.;!?])';
const word = (w: string) => new RegExp(`${B}(?:${w})${E}`);

/** Coisas que se praticam sempre, sem fim marcado: sem dia nem hora, viram objetivo e não tarefa. */
const dm = (d: DateKey) => `${+d.slice(8)}/${+d.slice(5, 7)}`;
export const PRACTICE = /^\s*(?:(?:tocar|praticar|treinar) |(?:estudar|aprender|falar) (?:alemao|chines|mandarim|ingles|espanhol|frances|japones|coreano|italiano)|(?:ir (?:na|a|pra|para a) |fazer )?(?:academia|kumon|musculacao|yoga|natacao|esportes?|exercicios?(?! (?:de (?:matematica|portugues|historia|geografia|ciencias|fisica|quimica|biologia|ingles|gramatica|redacao|fixacao|casa)|d[ao]s? (?:pagina|livro|apostila|escola|capitulo|aula|prova|caderno)|\d)))\b|correr\b|meditar\b|(?:practice|play the|play guitar|work out|study german|study chinese)\b)/;

const WD = 'domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado';
/** "Viagem para a praia sexta a domingo", "vou viajar de sexta até domingo": os dois dias viram datas. */
function tripDays(s: string, today: DateKey): string {
  if (!/\b(?:viag(?:em|ens)|viaj\w+|acampa\w*|excurs[ãa]o|trip)\b/i.test(s)) return s;
  s = s.replace(/\b(?:(?:eu )?(?:vou|irei) )?estar viajando\b/i, 'viagem');
  return s.replace(new RegExp(`(?:\\b(?:de|da|na|no) )?(?<!\\p{L})(${WD})(?:-feira)? (?:a|à|ao|at[ée])(?: [oa])? (${WD})(?:-feira)?(?!\\p{L})`, 'iu'), (_m, a: string, b: string) => {
    const n = (w: string) => ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].indexOf(plain(w));
    const from = addDays(today, (n(a) - weekday(today) + 7) % 7);
    return `de ${dm(from)} a ${dm(addDays(from, (n(b) - n(a) + 7) % 7 || 7))}`;
  });
}
/** Filme e jogo na TV duram umas duas horas. */
const LONG_WATCH = /^(?:assistir|ver)\b.*\b(?:filmes?|jogo|star wars|la la land|vingadores|marvel|jogos vorazes|hunger games|cidade de deus|tropa de elite|de volta para o futuro|back to the future)\b|^jogo d[oae]\b/;
export function parseQuick(input: string, today: DateKey): QuickItem | null {
  input = longDays(input);
  // "Urgente: pagar a conta", "pagar a conta sexta, urgente". No meio do nome fica como foi dito.
  const pr = /^\s*(?:(?:é |e )?(urgente|urgent)|importante|important)\s*[:,!-]\s*(?=\S)/iu.exec(input) ?? /(?<=\S)[\s,.;!-]+(?:(?:que )?(?:é |e |it's )?(?:muito |bem )?(urgente|urgent)|com (urg[êe]ncia)|(?:que )?(?:é |e )(?:muito |bem )?importante|it's important)[!.\s]*$/iu.exec(input);
  if (pr) {
    const q = parseQuick(input.replace(pr[0], ' '), today);
    return q && { ...q, priority: pr[1] || pr[2] ? 'urgent' : 'high' };
  }
  // "Capítulos 5 a 10" não é das 5 às 10.
  const caps = /\b(?:os )?(?:cap[íi]tulos?|p[áa]ginas?) \d{1,3} (?:a|ao|at[ée]|e) (?:o )?\d{1,3}\b/i.exec(input);
  if (caps) {
    const q = parseQuick(input.replace(caps[0], 'qqcap').replace(/\s+(?:n?essa|n?esta|na) semana\b/i, ''), today);
    return q && { ...q, title: q.title.replace(/qqcap/i, caps[0].replace(/^os /i, '')), icon: iconFor(input) };
  }
  // "De 8 em 8 horas" é o intervalo, e não às 8h: fica no nome e vale todo dia.
  const gap = /\bde (\d{1,2}) em \1 (?:horas|h)\b/i.exec(input);
  if (gap) {
    const q = parseQuick(input.replace(gap[0], 'qqgap'), today);
    return q && { ...q, title: q.title.replace(/qqgap/i, gap[0]), repeat: q.repeat.length ? q.repeat : [0, 1, 2, 3, 4, 5, 6], hasDate: true };
  }
  input = tripDays(input, today);
  const x = new Text(` ${input.replace(/\s+/g, ' ').trim()} `);
  if (!x.s.trim()) return null;
  const seasonSaid = x.take(/,?\s(?:ate|antes d[oe]|until|by) (?:o |the )?(?:fim|final|end) (?:d[ae]s? |of (?:the |my )?)(?:minhas )?(?:ferias|vacation|holidays)/);
  const untilSeason = !!seasonSaid;
  // "Todo dia menos domingo", "de segunda a sexta", "dia sim, dia não".
  const less = x.take(new RegExp(`${B}(?:menos|exceto|except) (?:n?[ao]s? |de )?((?:${ANY_DAY})(?:(?:,? e |, ?)(?:n?[ao]s? )?(?:${ANY_DAY}))*)${E}`));
  const weekdays = !!x.take(new RegExp(`${B}(?:de |toda )?segunda(?:-feira)? (?:a|ate) sexta(?:-feira)?${E}`)) || !!x.take(word('(?:tod[oa]s? (?:os )?)?dias? (?:de semana|uteis)|weekdays'));
  const alternate = !!x.take(word('(?:um )?dia sim,? (?:e )?(?:outro |um )?dia nao|every other day'));
  x.swap(/ (?:na |a )?(?:semana que vem|proxima semana|next week)(?![a-z])/, () => ` dia ${dm(addDays(today, (8 - weekday(today)) % 7 || 7))} `);
  x.swap(/ (?:no |o )?(?:mes que vem|proximo mes|next month)(?![a-z])/, () => ` dia ${dm(`${addMonths(`${today.slice(0, 7)}-01`, 1)}`)} `);
  let weekend = false;
  x.swap(/ (?:n?[oe]ss?t?e |no |este |esse |o )?(?:fim de semana|final de semana|weekend)(?![a-z])/, () => {
    weekend = true;
    return ` dia ${dm(addDays(today, (6 - weekday(today) + 7) % 7))} `;
  });
  x.swap(/ (?:ate|antes d[oe]) (?:o )?natal(?![a-z])/, () => ' ate dia 24/12 ');
  if (/^\s*(?!r\$)[a-z]/.test(x.p)) x.swap(/ (?:por|ao) dia(?![a-z]| \d)/, () => ' todo dia ');
  // Comprar o presente ou o bolo "do aniversário" é uma vez só: todo ano volta o aniversário, e não o que se faz por causa dele.
  const errand = /(?<![a-z])(?!(?:ir|ser|ter) )[a-z]{2,}[aei]r (?!(?:de )?(?:[oa] )?(?:aniversario|niver)\b)[^,;]*\b(?:aniversario|niver)\b/.test(x.p);
  const yearly = !!x.take(word('tod[oa]s? (?:os )?anos?|every year')) || (!errand && /\b(?:aniversario|niver|birthday)\b/.test(x.p));
  const all = plain(x.s);
  const evening = /\b(jantar|noite|dinner|tonight)/.test(all);
  // "Filme amanhã 9" é de noite.
  // Festa, show, teatro e pizza também. "Festa da escola" e "aula de teatro" não.
  const late = evening || /\b(?:filme|cinema|balada)\b/.test(all) || (/(?<!\b(?:d[eoa]s?|comprar|arrumar|fazer|ensaiar) )\b(?:festa|show|teatro|pizza|pizzaria|barzinho|boate)\b/.test(all) && !/\b(?:escola|colegio|infantil|junina|cafe)\b/.test(all));

  // Números falados antes de "vezes", "horas", "minutos" e "capítulos".
  x.swap(new RegExp(`${B}(${Object.keys(NUMBERS).join('|')}) (?=vez|hora|min|capitulo|dias por)`), (m) => ` ${NUMBERS[m[1]!]} `);
  // "Entre 16h e 17h" é o mesmo que "das 16h às 17h".
  x.swap(/ (?:entre|between) (?:as |o )?((?:\d\S*|meio[- ]dia|meia[- ]noite)(?: e meia)?(?: da (?:manha|tarde|noite))?) (?:e|and) (?:as |o )?(?=\d|mei[oa][- ])/, (m) => ` das ${m[1]} as `);
  // Meio-dia e meia-noite viram hora.
  x.swap(/meio[- ]dia(?: e (meia|[0-5]?\d)(?!\d|\s?(?:h|:)))?/, (m) => `12:${m[1] === 'meia' ? '30' : (m[1] ?? '0').padStart(2, '0')}`);
  x.swap(/meia[- ]noite/, () => '00:00');
  MONTHS.forEach((m, i) => x.swap(new RegExp(`(\\d{1,2})o? (?:de )?(?:${m})(?![a-z])`), (g) => `${g[1]}/${i + 1}`));

  /* ---------- Aproximado ---------- */
  let approx = false;
  if (x.take(word('aproximadamente|mais ou menos|por volta d[aeo]s?|la pel[ao]s?|cerca d[aeo]s?|approximately|around'))) approx = true;
  while (x.take(word('aproximadamente|mais ou menos|por volta d[aeo]s?|la pel[ao]s?|cerca d[aeo]s?'))) approx = true;
  if (x.take(new RegExp(`${B}(?:umas|uns|tipo)(?= (?:as )?\\d)`))) approx = true;
  // "De 12:00 até mais ou menos 14:00": tirado o meio, as duas horas voltam a ficar juntas.
  x.swap(/ {2,}/, () => ' ');

  /* ---------- Objetivo: ritmo e capítulos ---------- */
  let perWeek: number | null = null;
  const times = x.take(/(\d)\s?(?:x|vez(?:es)?|dias?) (?:por|n?a|da) semana/) ?? x.take(/(\d) times a week/);
  if (times) perWeek = Math.min(7, Math.max(1, Number(times[1])));
  let chapters: number | null = null;
  // "Ler 3 capítulos": é quanto ler agora, e fica no nome. "Ler Hunger Games, 27 capítulos" é o livro inteiro.
  const some = /^\s*(?:(?:hoje|amanha) )?(?:(?:eu )?(?:quero |vou |preciso ))?(?:ler|reler|estudar|revisar) \d{1,3} capitulos(?! (?:antes|depois))/.test(x.p);
  const ch = some ? null : x.take(/[(,]?\s?(?:\b(?:com|de) )?\b(\d{1,3}) (?:capitulos|chapters)\)?/);
  if (ch) chapters = Number(ch[1]);

  /* ---------- Repetição ---------- */
  // "Regar as plantas toda semana quinta".
  x.swap(new RegExp(` (?:toda semana|every week),? (?:n?[ao]s? |on )?(${ANY_DAY})(?![a-z])`), (m) => ` toda ${m[1]} `);
  // "Pagar conta todo dia 10", "dia 5 de todo mês".
  const monthly =
    !!x.take(/ (?:tod[oa]s? (?:os )?meses?|todo mes|cada mes|mensalmente|every month)(?=.* dia \d{1,2}(?!\d))/) ||
    /\bdia \d{1,2} (?:de |do )?(?:todo|cada) (?:o )?mes\b/.test(x.p) ||
    / (?:todo|cada) dia \d{1,2}(?=\s*$| (?:as|a|de (?:todo|cada))\b|[,.])/.test(x.p);
  if (monthly) {
    x.swap(/ (?:de |do )?(?:todo|cada) (?:o )?mes(?![a-z])/, () => ' ');
    x.swap(/ (?:todo|cada) (?=dia \d)/, () => ' ');
  }
  const every = !!x.take(word('a cada (?:duas|2) semanas|(?:de|a cada) (?:15 em )?(?:15|quinze) dias|quinzenalmente|every (?:two|other) weeks?'));
  let repeat: number[] = [];
  if (x.take(word('tod[oa]s? (?:os )?(?:santo )?dias?(?: da semana)?|diariamente|every day(?: of the week)?'))) repeat = [0, 1, 2, 3, 4, 5, 6];
  else {
    const rep = x.take(new RegExp(`${B}(?:tod[oa]s? (?:[ao]s )?|every )((?:${ANY_DAY})(?:(?:,| e| and) (?:(?:tod[oa]s? )?(?:[ao]s )?)?(?:${ANY_DAY}))*)${E}`));
    if (rep) repeat = WEEKDAYS.flatMap((w, i) => (new RegExp(`(?:^|\\s)(?:${w})(?=$|[\\s,])`).test(rep[1]!.replace(/,/g, ' ')) ? [i] : []));
  }

  if (weekdays) repeat = [1, 2, 3, 4, 5];
  if (less) {
    const out = less[1]!.replace(/,/g, ' ');
    repeat = (repeat.length ? repeat : [0, 1, 2, 3, 4, 5, 6]).filter((i) => !new RegExp(`(?:^|\\s)(?:${WEEKDAYS[i]})(?=$|\\s)`).test(out));
  }
  if (alternate) perWeek ??= 4;
  // "Academia segunda, quarta e sexta": três dias ou mais (ou um treino) são toda semana.
  if (!repeat.length) {
    const several = new RegExp(`${B}(?:(?:n?[ao]s?|de) )?((?:${ANY_DAY})(?:(?:,? e |, ?)(?:n?[ao]s? )?(?:${ANY_DAY}))+)${E}`);
    const days = several.exec(x.p)?.[1]?.replace(/,/g, ' ');
    const found = days ? WEEKDAYS.flatMap((w, i) => (new RegExp(`(?:^|\\s)(?:${w})(?=$|\\s)`).test(days) ? [i] : [])) : [];
    if (found.length > 2 || (found.length === 2 && (PRACTICE.test(all) || /\b(?:aulas?|treinos?|class)\b/.test(all)))) {
      x.take(several);
      repeat = found;
    }
  }

  /* ---------- Datas ---------- */
  let date: DateKey | null = null;
  let endDate: DateKey | null = null;
  let due: DateKey | null = null;
  // "As férias vão até dia 28/1": o período começa hoje.
  const until = /\b(ferias|viagem|vacation|holidays|trip)\b/.test(all) && !/\d.*\b(?:ate|until)\b/.test(all) ? x.take(/(?:vao |vai |go |last )?(?:ate|until)(?: o| a)?(?: dia)? (\d{1,2})(?:\/(\d{1,2}))?(?!\d|\s?h|:)/) : null;
  // "Passar com 9 até 20 de março": o 9 é a nota.
  const range = x.take(/(?<!\b(?:com|nota|tirar|tirando|media|de) )(?<!\d)(?:de |do |dia )*(?<!\b(?:com|nota|tirar|tirando|media) )(\d{1,2})(?:\/(\d{1,2}))? (?:ao?|ate|to)(?: o)?(?: dia)? (\d{1,2})(?:\/(\d{1,2}))(?!\d)/) ?? x.take(/(?:de |do )?dia (\d{1,2})(?:\/(\d{1,2}))? (?:ao?|ate)(?: o)?(?: dia)? (\d{1,2})(?:\/(\d{1,2}))?(?!\d|\s?h|:)/);
  if (until) {
    endDate = dayOf(Number(until[1]), Number(until[2] ?? 0), today);
    date = endDate && today;
  } else if (range) {
    const m2 = Number(range[4] ?? range[2] ?? 0);
    endDate = dayOf(Number(range[3]), m2, today);
    // O começo é o último dia assim antes do fim: férias que já começaram continuam valendo.
    const from = endDate && dayOf(Number(range[1]), Number(range[2] ?? 0) || ((parseDateKey(endDate).getMonth() + (Number(range[1]) > Number(range[3]) ? 11 : 0)) % 12) + 1, addDays(endDate, -365));
    date = from && from <= endDate! ? from : null;
    if (!date) endDate = null;
  } else {
    due = takeDue(x, today);
    const d = due ? null : x.take(new RegExp(`${B}(?:n?[oa] )?(?:dia )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${E}`)) ?? x.take(new RegExp(`${B}(?:n?[oa] )?dia (\\d{1,2})${E}`));
    if (due) date = null;
    else if (d) {
      // "20/3/2028": o ano dito vale, se ainda não passou.
      const full = d[3]?.length === 4 ? `${d[3]}-${d[2]!.padStart(2, '0')}-${d[1]!.padStart(2, '0')}` : '';
      date = isDateKey(full) && full >= today ? full : dayOf(Number(d[1]), Number(d[2] ?? 0), today);
    }
    else if (x.take(word('depois de amanha|day after tomorrow'))) date = addDays(today, 2);
    else if (x.take(word('amanha|tomorrow'))) date = addDays(today, 1);
    else if (x.take(word('hoje|today|tonight'))) date = today;
    else if (!repeat.length)
      for (let i = 0; i < 7 && !date; i++)
        if (x.take(new RegExp(`${B}(?:(?:n[ao]|d[eao]|on|esse|essa|nesse|nessa|neste|nesta|este|esta|pr[oa]xim[oa]) )*(?:${WEEKDAYS[i]})(?: que vem)?(?: (?:bem )?cedo(?= [a-z]))?${E}`))) date = addDays(today, (i - weekday(today) + 7) % 7 || 7);
    if (!date && !due && /(?<![a-z])(?:natal|christmas)(?![a-z])/.test(x.p)) {
      const eve = /(?<![a-z])(?:vespera d[eo] natal|christmas eve)(?![a-z])/.test(x.p);
      // Dito na madrugada do dia 25, a véspera foi ontem.
      if (/^\s*(?:comprar|embrulhar|encomendar|escolher|montar|buy|wrap) /.test(x.p)) due = dayOf(24, 12, today);
      else date = eve ? dayOf(24, 12, addDays(today, -1)) : dayOf(25, 12, today);
      // "Festa de Natal com os primos": faz parte do nome e fica no lugar. Só "no Natal" é a data.
      if (!eve && !/(?<![a-z])(?:de|do|natal na?|christmas) ?(?:natal|christmas)?(?![a-z])/.test(x.p) && x.take(word('(?:n?o )?(?:natal|christmas)'))) x.s += ' Natal';
    }
  }

  // "Sábado o dia inteiro na casa da vó": sem hora, ocupa o dia.
  const whole = !!date && !repeat.length && !!x.take(word('(?:o |pelo )?dia (?:inteiro|todo)|all day'));

  /* ---------- Duração ---------- */
  let duration: number | null = null;
  const hrs = x.take(new RegExp(`${B}(?:por|durante|for) (\\d{1,2})\\s?h(?:oras?|ours?)?(?:\\s?(?:e )?(meia|\\d{1,2})(?:\\s?min(?:utos)?)?)?${E}`));
  if (hrs) duration = Number(hrs[1]) * 60 + (hrs[2] === 'meia' ? 30 : Number(hrs[2] ?? 0));
  else if (x.take(word('(?:por |durante )?meia hora'))) duration = 30;
  else {
    const min = x.take(new RegExp(`${B}(?:por |durante |de |for )?(\\d{1,3})\\s?min(?:utos?|utes?)?${E}`));
    if (min) duration = Number(min[1]);
  }

  /* ---------- Horas ---------- */
  let start: number | null = null;
  const between = x.take(new RegExp(`${B}(?:(?:d?[ao]s|do|de|from|desde(?: as| o)?|a partir d[aeo]s?) )?${HOUR}\\s?(?:ate|as|a|-|to|until)\\s?(?:(?:as|a) )?${HOUR}${E}`));
  if (between) {
    const a = between.slice(1, 6);
    const b = between.slice(6, 11);
    // "das 9 às 11 da manhã": o período dito no fim vale para os dois.
    if (!a[4] && !a[2] && b[4] && Number(a[0]) < 12 && Number(a[0]) <= Number(b[0])) a[4] = b[4];
    start = minutesOf(a, late);
    const raw = Number(b[0]) * 60 + (b[1] ? Number(b[1]) : b[3] === 'meia' ? 30 : Number(b[3] ?? 0));
    let end = b[4] || b[2] ? minutesOf(b, late) : raw;
    if (start !== null && end !== null) {
      while (end <= start) end += 12 * 60;
      if (end - start <= 24 * 60) duration = end - start;
    }
  } else {
    // Precisa de um sinal de hora ("às", "h", ":" ou "da tarde"): "ler 2 livros" não é horário.
    const one = x.take(new RegExp(`${B}(?:as|at|pelas) ${HOUR}${E}`)) ?? x.take(new RegExp(`${B}(?=\\d{1,2}(?::\\d|\\s?h(?:oras?)?(?![a-z])|\\s?[ap]m(?![a-z])|(?: e \\w+)? da (?:manha|tarde|noite)))${HOUR}${E}`));
    if (one) start = minutesOf(one.slice(1, 6), late);
  }

  // "De tarde estudar alemão": o período dito antes.
  const lead = start === null ? /^\s*(?:e\s+)?(?:de|pela|a|in the) (manha|tarde|noite|morning|afternoon|evening)\s+(?=[a-z]{3,})/.exec(x.p) : null;
  if (lead) {
    x.take(/^\s*(?:e\s+)?(?:de|pela|a|in the) (?:manha|tarde|noite|morning|afternoon|evening)\s+/);
    start = /^m/.test(lead[1]!) ? 9 * 60 : /^[ta]/.test(lead[1]!) ? 15 * 60 : 20 * 60;
    approx = true;
  }

  /* ---------- Nome ---------- */
  let title = x.s
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/[,.;]+(?=[,.;])/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const wantsGoal = /^\s*(?:(?:meu |novo )?(?:objetivo|meta|goal)\b|(?:eu )?quero (?:aprender|terminar|comecar|ler|virar|melhorar|conseguir)|aprender )/.test(all) || perWeek !== null || chapters !== null || untilSeason || (!!due && start === null && diffDays(due, today) > 7 && /^\s*(?:(?:eu )?quero|terminar|acabar|finalizar|desenvolver|ler|escrever|criar|finish|build|read)\b/.test(all) && !(SCHOOL.test(all) && !/^\s*(?:eu )?quero\b/.test(all))) || (!!due && start === null && diffDays(due, today) > 7 && REACH.test(all) && !SCHOOL.test(all)) || (start === null && !date && !(due && diffDays(due, today) <= 7) && (!repeat.length || repeat.length === 7 || less) && PRACTICE.test(all.replace(/^\s*(?:quero |vou )?(?:comecar|voltar|passar) a /, ''))) || (start === null && !date && repeat.length === 7 && /^\s*(?:quero |vou )?(?:ler|escrever|desenhar|read)\b/.test(all));
  // "Tocar violão todo dia" é um objetivo de 7 vezes por semana.
  if (wantsGoal && (repeat.length === 7 || less) && start === null && perWeek === null) perWeek = repeat.length;
  // "Marcar o dentista", "colocar o lixo pra fora": sem dia nem hora, o verbo é a tarefa, e não um pedido ao app.
  const keep = !date && start === null && !repeat.length && /^(?:(?:eu )?(?:preciso|vou|quero) )?(?:marcar (?:[oa]|uma?) |colocar [oa]s? )/i.test(title);
  for (let i = 0; i < 4; i++)
    title = (keep && /^(?:marcar|colocar)\b/i.test(title) ? `=${title}` : title)
      .replace(/^(?:(?:meu |novo )?(?:objetivo|meta|goal)(?: [ée])?:?|(?:eu )?(?:tenho|preciso) (?:que|de)(?= [a-zà-ú]+r\b)|eu (?:tenho|vou ter|quero)|tenho|tem(?= [a-zà-ú]{4})|vou ter|quero|(?:eu )?(?:vou|irei|preciso|pretendo)(?= [a-zà-ú]+r\b)|adicion(?:ar?|e)|coloc(?:ar?|que)|bota(?:r)?|marc(?:ar?|que)|(?:me |eu )?lembr(?:ar|a|e)(?: eu| me)? (?:de|que)|(?:um )?(?:lembrete|alarme|aviso) (?:para|pra|de)(?= [a-zà-ú]+r\b)|bora|remind me to)\s+/i, '')
      .replace(/^(?:[,.;:-]|(?:e|de|do|da|no|na|às|as|em|um|uma)(?=\s))\s*/i, '')
      .replace(/^=/, '')
      .replace(/(?:[\s,.;:-]+(?:a partir|e|de|do|da|no|na|às|as|em|até|ao|aos|a|o|das|dos|por|para|pra|pro|at|on))$|[\s,.;:-]+$/i, '')
      .trim();
  // "Comemoração à noite dia 24": sem hora dita, vale uma aproximada.
  if ((date || (repeat.length && repeat.length < 7)) && !endDate && start === null && !wantsGoal) {
    const part = /,?\s+(?:de|pela|à|a|in the|at)\s+(manh[ãa]|tarde|noite|morning|afternoon|evening|night)$/i.exec(title);
    if (part && !/^(?:natal|ano[- ]novo|v[ée]spera)/i.test(title)) {
      title = title.slice(0, part.index).trim();
      start = /^m/i.test(part[1]!) ? 9 * 60 : /^(?:t|a)/i.test(part[1]!) ? 15 * 60 : 20 * 60;
      approx = true;
    }
  }
  title = title
    .replace(/^me acord(?:a|e|ar)\b/i, 'Acordar')
    .replace(/^vou (?=(?:para|pra|na|no|ao|à|a) )/i, 'Ir ')
    .replace(/\s+(?:para|pra|de|em|que tem)\s+(?=(?:com|no|na|em|para|pra)\s|$)/gi, ' ')
    .replace(/(?<=\S{3})[,]?\s+(?:agora(?: mesmo)?|right now)$/i, '')
    .replace(/\s+que (?:tem|é|vai ser|será|começa)$/i, '')
    .trim();
  title = title.charAt(0).toLocaleUpperCase() + title.slice(1);
  if (!title) return null;
  // O "pra entregar" já é o dia.
  if (date || due) title = title.replace(/^((?:trabalho|redação|lição|projeto|tarefa|resumo|relatório)\b.+?),? (?:para|pra) entregar$/i, '$1');
  const short = shortTitle(title);
  title = short.title;
  const isGoal = wantsGoal && start === null && !date;
  // Fora de um objetivo, "até sexta" é o dia da tarefa.
  if (due && !isGoal && !repeat.length) date = due;

  const icon = iconFor(input);
  const vacation = /\b(ferias|vacation|holidays)\b/.test(all);
  // "Reservar o hotel" e "arrumar a mala da viagem" são tarefas; ficar, dormir ou passar uns dias lá é que tira o dia de casa.
  const chore = new RegExp(`^\\s*(?:(?:hoje|(?:depois de )?amanha|(?:n[ao] )?(?:proxim[ao] )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?(?: que vem)?|(?:n?o )?dia \\d{1,2}(?:/\\d{1,2})?),? )*(?:(?:eu|a gente|nos) )?(?:(?:vou|vamos|vai|irei|quero|preciso|tenho que|tenho de|devo) )?(?:me )?(?!viajar\\b|ir\\b|ficar\\b|estar\\b|dormir\\b|hospedar\\b|passar (?:[ao]s? |uns |umas |\\d+ )?(?:dias?|semanas?|noites?|feriado|ferias|natal|ano novo|carnaval|pascoa)\\b${weekend ? '|passar\\b' : ''})[a-z]+(?:ar|er|ir)\\b`).test(all.replace(/\s+/g, ' '));
  const about = /^\s*(?:(?:[oa]s?|um|uma|meu|minha) )?(?:trabalho|redacao|licao|tarefa|dever|pesquisa|apresentacao|seminario|aula|filme|livro|video|fotos?|album|reuniao|documentario|serie|desenho|texto|relatorio)\b/.test(all.replace(/\s+/g, ' '));
  const away = !due && (vacation || (icon === 'trip' && !chore && !about) || /\b(feriado|natal|ano novo|ano-novo|reveillon)\b/.test(all));
  // "Passar o fim de semana na praia": sábado e domingo fora.
  if (weekend && away && icon === 'trip' && !endDate && !repeat.length && start === null && date && weekday(date) === 6) endDate = addDays(date, 1);
  // Prova com dia marcado ocupa o dia no calendário, não é uma tarefa de riscar.
  const exam = /^(?:(?:tenho|tem|vou ter|a|uma|minha) )*(?:prova|simulado|recuperacao)\b/.test(all.trim()) && !due;
  const appointment = /^(?:ir (?:no |na |ao |a )?)?(?:dentista|medic[oa]|consulta|exame|reuniao|cinema|show|teatro|festa|vacina|oftalmo|dermato|psicolog[oa]|fisioterapia|dentist|doctor|appointment|meeting)\b/.test(all.trim());
  const social = appointment || (!/^\s*(?:quero |vou )?(?:comprar|levar|arrumar|lavar|buscar|fazer)\b/.test(all) && (icon === 'food' || icon === 'party' || icon === 'health'));
  const kind: QuickKind = isGoal ? 'goal' : endDate || (whole && start === null) || (yearly && start === null && date) || (exam && start === null && date && !repeat.length) || (away && start === null && date) ? 'span' : start !== null || (social && !!date) ? 'event' : 'task';
  const likely = icon === 'health' ? 9 * 60 : evening || /\b(?:jantar|dinner)\b/.test(all) ? 20 * 60 : /almoco|lunch/.test(all) ? 12 * 60 + 30 : 15 * 60;
  const blind = kind === 'event' && start === null;
  if (blind) {
    start = likely;
    approx = true;
  }
  const noDay = kind === 'task' && !date && !repeat.length && start === null && (appointment || /^(?:prova|simulado|recuperacao|aula|trabalho)(?: de [a-z]+)?$/.test(all.trim()));
  // Num objetivo, "à noite" é quando combina mais, não um horário.
  let when: DayPart | undefined;
  if (kind === 'goal')
    title = title.replace(/,?\s+(?:de|pela|à|a|in the|at)\s+(manh[ãa]|tarde|noite|morning|afternoon|evening|night)(?=\s|$)/i, (all_, p: string) => {
      if (title.length <= all_.length) return all_;
      when = /^m/i.test(p) ? 'morning' : /^(t|a)/i.test(p) ? 'afternoon' : 'evening';
      return '';
    });
  if (every && !repeat.length) repeat = [weekday(date ?? today)];
  const first = date ?? (repeat.length ? Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((d) => repeat.includes(weekday(d)))! : today);
  return {
    kind,
    title: title.slice(0, 160),
    icon,
    date: first,
    endDate: endDate ?? first,
    time: start === null ? null : fromMinutes(start),
    durationMin: Math.min(24 * 60, Math.max(5, duration ?? (kind === 'goal' ? 25 : ((icon === 'food' || icon === 'party') && kind !== 'task') || (kind === 'event' && LONG_WATCH.test(plain(title))) ? 120 : 60))),
    approx: approx && start !== null,
    repeat,
    hasDate: !!date || repeat.length > 0,
    perWeek,
    chapters,
    steps: chapters === null && /\b(terminar|finalizar|acabar|concluir|desenvolver|lancar|construir|montar|criar|finish|build)\b/.test(all),
    ...(untilSeason ? { untilSeason } : {}),
    ...(due && isGoal ? { deadline: due } : due && repeat.length ? { last: due } : due && kind === 'task' ? { due: true } : {}),
    ...(short.note ? { note: short.note.replace(/_/g, ' ') } : {}),
    ...(yearly && date && !endDate ? { yearly } : {}),
    ...(monthly && date ? { monthly } : {}),
    ...(every ? { every: 2 as const } : {}),
    ...(blind || (noDay && appointment) ? { guess: fromMinutes(blind ? start! : likely) } : {}),
    ...(noDay ? { noDay } : {}),
    ...(when ? { when } : {}),
    ...(duration !== null ? { ends: true } : {}),
  };
}

/** Várias coisas de uma vez: uma por linha (ou separadas por ponto e vírgula). */
export function parseMany(input: string, today: DateKey): QuickItem[] {
  return input
    .split(/[\n;]+/)
    .map((l) => parseQuick(l, today))
    .filter((i): i is QuickItem => !!i)
    .slice(0, 30);
}
