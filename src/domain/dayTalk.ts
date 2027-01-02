import { groupInside } from './insideDay';
import { aboutTime, endSaid } from './aboutTime';
import { roughDates } from './looseTalk';
import { weekLines } from './schoolHours';
import { gather, noPace, timeThem, type Pace } from './pace';
import { usualMinutes } from './shelf';
import { addDays, diffDays, weekday, type DateKey } from './dates';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { endOf, findAfter, sameSubject, toldAlready, type Known } from './known';
import { readMoods, saysMood, type MoodId } from './moods';
import { tidyHeard } from './heard';
import { splitDates } from './manyDates';
import { noAmounts, parseMoney, parseMonies, type QuickMoney } from './quickMoney';
import { dateSaid, daySaid } from './daySaid';
import { regularPast, theirPast, wePast } from './pastVerbs';
import { longDays, parseQuick, type QuickItem } from './quickParse';
import { retell, toPast } from './retell';
import { dropWhen, futureToPlan, isFuture, spokenHours } from './spoken';

/**
 * Entende o dia contado de uma vez: "acordei meio-dia, almocei às 14h, agora quero ler e depois tocar violão".
 * O que já passou vira anotação do caderno; o que falta vira plano para a rota, na ordem em que foi dito.
 */
export type DayFact =
  | { type: 'sleep'; date: DateKey; bed: number | null; wake: number | null; hours: number | null }
  | { type: 'screen'; date: DateKey; hours: number }
  | { type: 'mood'; date: DateKey; moods: MoodId[]; text: string }
  | { type: 'money'; date: DateKey; money: QuickMoney }
  | { type: 'did'; date: DateKey; title: string; icon: RouteIcon; at: number | null; approx: boolean; minutes: number; chapters: number | null; upTo: number | null; /** Os números são de páginas. */ pages?: true; until?: number; /** Já está no caderno: não entra de novo. */ known?: Known; /** Já estava no dia, e a pessoa disse outro fim. */ moved?: true | undefined; after?: string; /** Desde que chegou: começa na chegada e, sem outro fim, vai até agora. */ since?: true; /** Aconteceu durante a coisa de antes. */ within?: true; /** Faz parte da coisa de antes, que não é de dentro de nada. */ inner?: true };

export interface DayTalk {
  facts: DayFact[];
  plans: QuickItem[];
}

const TOLD =
  /^(?:mexi|dei|pus|trouxe|quis|cochilei|fomos|fizemos|jogamos|ganhamos|perdemos|empatamos|vencemos|assistimos|vimos|comemos|almocamos|jantamos|saimos|treinamos|fiz|fui|li|vi|comi|bebi|corri|escrevi|dormi|sai|assisti|tive|estive|aprendi|usei|conclui|vendi|venci|cumpri|decidi|resolvi|consegui|conheci|recebi|subi|abri|perdi|desci|sofri|tirei|comprei|virei|entrei|parei|esperei|encontrei|melhorei|demorei|preparei|adorei|paguei|devolvi|escolhi|respondi|atendi|corrigi|imprimi|construi|descobri|pedi|dividi|discuti|agradeci|assumi|cozi|vesti|servi|parti|reuni|repeti|transferi|did|went|woke|slept|played|studied|worked|watched|spent|finished|started|practiced|trained|i)$/;
const DID = { test: (w: string): boolean => TOLD.test(w) || regularPast(w) || wePast(w) };
/** "A gente nadou", "chegamos em casa", "meu amigo veio aqui", "o treino foi das 5 às 6": também já aconteceu. */
const WE = /^(?:(?:e|ai|dai|hoje|ontem|depois|entao) )*(?:(?:a gente|nos) (?:ja )?(?:me |nao )?(?!vai\b|ta\b)(?:[a-z]+(?:ou|eu|iu)|foi|fez|teve|veio|trouxe|quis)\b|(?:nos )?(?:chegamos|ficamos|viajamos|pegamos|voltamos|paramos|passamos|nadamos|brincamos|conversamos|andamos|passeamos|compramos|tomamos|encontramos|visitamos|estudamos|descansamos|dormimos|acordamos|corremos|bebemos|subimos|tocamos|demos|fomos)\b)/;
const THEY = /^(?:(?:e|ai|dai|hoje|ontem|depois|entao) )*(?:(?:nao )?teve|caiu|choveu|faltou|(?:[oa]s?|meus?|minhas?|um|uma) (?:[a-z]+ ){1,3}?(?:veio|vieram|passou aqui|apareceu aqui|comprou|trouxe|fez|me deu|me contou|me chamou|me levou|me levaram|me buscou|me ligou|me ajudou|terminou|acabou|comecou|ganhou|perdeu|empatou|chegou|foi (?:(?=[a-z]+[aei]r\b)|d[aeo]s? |as |ate |no |na |em )))\b/;
const LATER_ON = /\b(?:amanha|semana que vem|mes que vem|ano que vem|que vem|todo dia|toda)\b/;
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
/** O verbo no passado aparece logo no começo do pedaço. */
/** "O jantar foi bom", "a prova foi difícil": é o que achou do que já passou. O dia inteiro é humor, e não entra aqui. */
const FELT = 'bom|boa|bons|boas|legal|legais|otim[oa]|incrivel|incriveis|divertid[oa]|dificil|dificeis|facil|faceis|chat[oa]|ruim|ruins|pessim[oa]|horrivel|pesad[oa]|cansativ[oa]|tranquil[oa]|delicios[oa]|gostos[oa]|demais|top|massa|maravilhos[oa]|longo|longa|normal';
const OPINION = new RegExp(`^(?:(?:hoje|ontem|e|mas),? )*(?:[oa]s?|meus?|minhas?) (?!dia\\b)[a-z][a-z ]*? (?:(?:hoje|ontem|de hoje|de ontem) )?(?:foi|foram|tava|tavam|estava|estavam) (?:(?:muito|bem|super|meio|mais ou menos|tao|um pouco) )*(?:${FELT})\\b`);
/** Marcar e mandar valem para a frente: "a professora marcou prova sexta". */
const ORDERED = /^(?:marc|mand|ped|combin|mud|adi|cancel|remarc|pass|troc|antecip|atras|convid|cham|avis|fal|diss|deix|inclu)/;
const TO_DO = /\b(?:que|pra|para|[a-z]{2,}[aei]r|provas?|trabalhos?|licao|dever|tarefas?|testes?|reuniao|consulta|treino|aula|jogo)\b/;
const arranged = (verb: string, p: string) => ORDERED.test(verb) && TO_DO.test(p.slice(p.indexOf(verb) + verb.length));
const WEEKDAY = /\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \d)\b/;
/** "Meu pai gostou do presente", "o Tom não veio", "minha avó dormiu aqui": quem fez foi outra pessoa, e já passou. */
function otherDid(s: string): boolean {
  const p = plain(s).trim().replace(/^(?:(?:e|ai|dai|hoje|ontem|depois|entao|mas) )+/, '');
  if (p.includes('?') || LATER_ON.test(p) || (WEEKDAY.test(p) && !/passad[oa]/.test(p))) return false;
  // "Natália ligou", "mamãe viajou": o nome vem sem "o" nem "a".
  const named = /^(?!(?:eu|que|se|por|pra|para|de|do|da|em|no|na|com|quando|como|quem|onde|vou|nao|ja|ainda|tambem|so|ate|desde|depois|antes) )[a-z]{3,}(?: e [a-z]+)? (?:(?:nao|ja|me|se|nos|te|tambem|ainda|nunca|so) )*([a-z]+)\b/.exec(p);
  if (named && !/[aei]r /.test(p.slice(0, named[0].length)) && theirPast(named[1]!) && !arranged(named[1]!, p)) return true;
  const m = /^(?:[oa]s?|meus?|minhas?|nossos?|nossas?|el[ea]s?|um|uma) (.+)$/.exec(p);
  if (!m) return false;
  const w = (/^el[ea]s? /.test(p) ? ['ele', ...m[1]!.split(/[^a-z0-9]+/)] : m[1]!.split(/[^a-z0-9]+/)).slice(0, 6);
  const at = w.findIndex((x, i) => i > 0 && theirPast(x));
  // Nada de verbo por fazer antes ("o que preciso comprar…").
  return at > 0 && !arranged(w[at]!, p) && !w.slice(0, at).some((x) => x === 'que' || /[aei]r$/.test(x));
}
/** "Caí da bicicleta": sem o acento seria "cai", que é outra coisa. */
const FELL = /^(?:(?:e|eu|ai|aí|hoje|ontem|me|depois) )*(?:c|dist?r|atr|tr|contr)aí(?![a-zà-ú])/i;
const isPast = (s: string) => FELL.test(s.trim()) || otherDid(s) || OPINION.test(plain(s).trim()) || ((WE.test(plain(s).trim()) || THEY.test(plain(s).trim())) && !LATER_ON.test(plain(s))) || words(s).slice(0, 5).some((w) => DID.test(w) && !isFuture(w));

/* ---------- "Acabei de…", "faz 20 minutos": a hora é dita sem número ---------- */

/** O verbo já no passado e há quantos minutos aquilo terminou. */
interface Just {
  verb: string;
  ago: number;
  /** Quanto durou, quando foi dito ("tô programando há 2 horas"). */
  len?: number;
}
/** Acontecem num instante: não têm começo e fim. */
const INSTANT = /^(?:cheguei|sai|entrei|voltei|entreguei|mandei|enviei|liguei|paguei|recebi|desliguei|perdi|encontrei|ganhei|marquei)$/;
const SLEEPY = /^(?:acordei|dormi|deitei|levantei)$/;
const AGO = /\s*,?\s*\b(?:(?:agora )?(?:ha|faz) (?:uns |umas |mais ou menos |cerca de )*(?:(\d{1,3}) ?min(?:utos?)?|(\d|uma|meia|duas) ?h(?:oras?)?(?: e (meia))?|pouco(?: tempo)?|pouquinho)(?: atras)?|(\d{1,3}) min(?:utos?)? atras|(meia|\d|uma|duas) horas? atras|agora pouco|agora mesmo|agorinha(?: mesmo)?|ainda agora|agora(?=\s*(?:[,.;!\n]|e |$)))(?![a-z])/;
const clockSaid = (verb: string, min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${verb} às ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}${m >= 60 && m < 720 ? ' da manhã' : ''}`;
};
function justNow(input: string, now: number): { text: string; marks: Just[] } {
  const marks: Just[] = [];
  let s = input;
  const yesterday = (i: number) => /\b(?:ante)?ontem\b[^.;\n]*$/.test(flat(s.slice(0, i)));
  const DONE = /\b(?:acabei(?: agora(?: mesmo)?| agorinha)? de|terminei (?:agora(?: mesmo)?|agorinha) (?:de )?)\s*([a-z]+[aeio]r)\b/g;
  for (let m = DONE.exec(flat(s)); m; m = DONE.exec(flat(s))) {
    const verb = /^(?:dormir|acordar|levantar)$/.test(m[1]!) ? clockSaid('acordei', now) : toPast(m[1]!);
    if (!verb) continue;
    s = `${s.slice(0, m.index)}${verb}${s.slice(m.index + m[0].length)}`;
    let last = verb;
    // "Acabei de lavar a louça, arrumar a cama e levar o lixo": tudo já foi.
    const rest = m.index + verb.length;
    const stop = /[.;!\n]|\b(?:agora|depois|vou|quero|preciso|tenho|amanha|daqui)\b/.exec(flat(s).slice(rest));
    const list = s.slice(rest, stop ? rest + stop.index : undefined);
    const told = list.replace(/(,\s*(?:e\s+)?|\s+e\s+)([a-zç]+[aeio]r)(?=\s|$)/gi, (all, gap: string, inf: string) => {
      const v = toPast(plain(inf));
      if (!v) return all;
      last = v;
      return `${gap}${v}`;
    });
    s = `${s.slice(0, rest)}${told}${s.slice(rest + list.length)}`;
    if (!last.includes(' ') && !yesterday(m.index)) marks.push({ verb: plain(last), ago: 0 });
    DONE.lastIndex = rest;
  }
  for (let i = 0, from = 0; i < 6; i++) {
    const m = AGO.exec(flat(s).slice(from));
    if (!m) break;
    const at = from + m.index;
    from = at + m[0].length;
    if (yesterday(at)) continue;
    // O verbo está antes ("levei o cachorro faz 20 minutos") ou logo depois ("agora há pouco levei").
    const before = words(s.slice(0, at).split(/[,.;!\n]/).at(-1)!);
    const after = words(s.slice(from).split(/[,.;!\n]/)[0]!).slice(0, 3);
    const past = (w: string) => DID.test(w) && !isFuture(w);
    const verb = before.filter(past).at(-1) ?? after.find(past);
    const said = m[2] ?? m[5];
    const hours = said ? ({ uma: 1, meia: 0.5, duas: 2 }[said] ?? Number(said)) : 0;
    const ago = m[1] || m[4] ? Number(m[1] ?? m[4]) : hours ? hours * 60 + (m[3] ? 30 : 0) : /pouc/.test(m[0]) ? 10 : 0;
    const doing = /\b(?:to|tou|estou) ([a-z]+?)(ando|endo|indo)\b[^,.;!\n]*$/.exec(flat(s.slice(0, at)));
    if (doing && ago) {
      const v = toPast(doing[1]! + { ando: 'ar', endo: 'er', indo: 'ir' }[doing[2]!]!);
      const start = doing.index;
      const tail = s.slice(start, at).replace(/^\S+\s+\S+/, '');
      s = `${s.slice(0, start)}${v}${tail} ${s.slice(from).trimStart()}`;
      marks.push({ verb: plain(v), ago: 0, len: ago });
      from = start + v.length + tail.length;
      continue;
    }
    if (!verb) {
      // Sem nada no passado, "há pouco" não diz nada: só sai do nome.
      if (/pouc/.test(m[0]) && before.length) (s = `${s.slice(0, at)}${s.slice(from)}`), (from = at);
      continue;
    }
    if (SLEEPY.test(verb) || before.includes('dormir') || before.includes('deitar')) {
      if (!ago) continue;
      const text = clockSaid('', now - ago);
      s = `${s.slice(0, at)}${text}${s.slice(from)}`;
      from = at + text.length;
      continue;
    }
    const had = marks.find((x) => x.verb === verb);
    if (had) had.ago = ago;
    else marks.push({ verb, ago });
    s = `${s.slice(0, at)} ${s.slice(from).trimStart()}`.trimStart();
    from = at;
  }
  return { text: s, marks };
}
/** Põe a hora no que acabou de acontecer: termina agora e começa a duração dita antes, ou uma meia hora. */
function placeJust(facts: DayFact[], marks: readonly Just[], today: DateKey, now: number): void {
  // O mais antigo primeiro: o seguinte começa quando ele acaba.
  for (const { verb, ago, len: told } of [...marks].sort((a, b) => b.ago - a.ago)) {
    const f = facts.find((x) => x.type === 'did' && x.date === today && (x.at === null || x.approx) && !x.until && words(x.title).slice(0, 3).includes(verb));
    if (f?.type !== 'did') continue;
    const end = now - ago;
    if (told) f.minutes = told;
    if (end < 0) continue;
    const prev = facts.slice(0, facts.indexOf(f)).reduce((n, x) => Math.max(n, x.date !== today ? 0 : x.type === 'did' && x.at !== null && x !== f ? x.at + x.minutes : x.type === 'sleep' ? (x.wake ?? 0) : 0), 0);
    const len = INSTANT.test(verb) ? 0 : f.minutes || 30;
    f.at = f.minutes ? Math.max(0, end - len) : Math.min(end, Math.max(0, prev < end ? prev : 0, end - len));
    f.minutes = end - f.at;
    f.approx = true;
  }
}

const WANT = /^(?:(?:eu|ja|tambem|so) )*(?:quero|vou|irei|preciso|pretendo|espero|queria|falta|tenho que|tenho de|gostaria de|i want to|i will|i need to|going to)\b(?: (?:comecar a|so|ja|logo)(?![a-z]))*/;
const INF = '[a-z]+(?:ar|er|ir)';
const isInf = (s: string) => new RegExp(`^(?:ler|ir|ver|${INF})\\b`).test(plain(s).trim());
const FILL = /^(?:[\s,.;:-]+|(?:acho que|creio que|e|ai|dai|entao|tipo|ne|hoje|eu|la|sei la|mais tarde|logo|then|and|today|so)(?=[\s,]|$))/;

/** Corta pela versão sem acento, que tem o mesmo tamanho do texto. */
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
function cut(s: string, re: RegExp): string {
  const m = re.exec(flat(s));
  return m ? `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() : s;
}
function bare(s: string): string {
  let out = s.trim();
  for (let i = 0; i < 8; i++) {
    const m = FILL.exec(flat(out));
    if (!m || !m[0].length) break;
    out = out.slice(m[0].length).trim();
  }
  return out;
}

const BREAK = new RegExp(
  `\\s*[.;!]\\s+|,\\s+|\\s+(?=(?:e )?(?:ai|dai|entao|em seguida|a seguir|por ultimo|por fim|apos isso|logo apos|logo depois|agora|depois(?! d[aeo]s? ))(?:[\\s,]|$))|\\s+e\\s+(?=(?:eu |ja )?(?:me )?(?:(?:ler|ir|ver|${INF})\\b|(?:[a-z]+ei|fiz|fui|li|vi|comi|corri|dormi|sai)\\b))|\\s+e\\s+(?=(?:nos |a gente )?(?:voltamos|fomos|ficamos|jantamos|almocamos|comemos|jogamos|assistimos|saimos|chegamos|passeamos|andamos)\\b)|(?<!\\bentre (?:as )?\\S+)\\s+e\\s+(?=(?:as|la pelas|umas) \\d{1,2}(?::\\d\\d|\\s?h(?:oras?)?(?:\\d\\d)?)?(?: da (?:manha|tarde|noite))? [a-z]{3,})|\\s+e\\s+(?=d(?:as?|e|o) \\S+(?: (?:da (?:manha|tarde|noite)|e meia))? (?:ate as|ate|as|a) (?:as |umas )?\\S+(?: (?:da (?:manha|tarde|noite)|e meia))?,? (?:eu )?(?:ja )?(?:me )?(?:(?:vou|quero|preciso|ler|ir|ver|${INF})\\b|(?:[a-z]+ei|fiz|fui|li|vi|comi|corri|dormi|sai|tive|assisti)\\b))|\\s+e\\s+(?=(?:a|de|pela) (?:manha|tarde|noite) [a-z]{3,})|\\s+e\\s+(?=(?:amanha|depois de amanha|hoje|ontem) (?:(?:eu|ja) )*(?:tenho|tem|vou|vai|quero|preciso|fui|fiz|${INF})\\b)|\\s+e\\s+(?=(?:eu )?(?:to|tou|estou) [a-z])|\\s+(?:and )?then\\s+|\\s+and\\s+(?=i )`,
);
function pieces(s: string): string[] {
  const out: string[] = [];
  let rest = s.trim();
  for (let i = 0; i < 60; i++) {
    const m = BREAK.exec(flat(rest));
    if (!m) break;
    out.push(rest.slice(0, m.index));
    rest = rest.slice(m.index + m[0].length);
  }
  return [...out, rest].map((c) => c.trim()).filter(Boolean);
}

/* ---------- Ditado: sem vírgula, quem separa é o verbo ---------- */

const T_ONE = '(?:\\d{1,2}(?::\\d\\d|\\s?h(?:oras?)?(?:\\s?\\d\\d)?(?![a-z]))?(?: e meia)?(?: da (?:manha|tarde|noite|madrugada))?|meio[- ]dia(?: e meia)?|meia[- ]noite)';
const T_PRE = '(?:(?:mais ou menos|por volta d[aeo]s?|la pel[ao]s?|umas|as|das|do|de|desde|a partir d[aeo]s?|pelas|ate as|ate) )*';
const T_SOFT = '(?:mais ou menos |por volta d[aeo]s? |umas |as )*';
/** Uma hora, ou um intervalo dito como intervalo ("das 21 às 22", "21 até 22"). "Até 5h30 às 19h" são duas coisas. */
const T_ANY = `(?:(?:mais ou menos )?(?:das?|do|de|desde(?: as| o)?|a partir d[aeo]s?) ${T_SOFT}${T_ONE} (?:ate as|ate|as|a) ${T_SOFT}${T_ONE}|(?<!(?:ate|menos|umas|volta das?) )(?:as )?${T_ONE} ate ${T_SOFT}${T_ONE}|${T_PRE}${T_ONE})`;
const FUTURE = '(?:vou|irei|quero|preciso|pretendo|tenho que|gostaria de)';
/** Antes disto, o verbo continua a frase: "o jogo que terminei", "feliz porque ganhei". */
const HOLDS = /\b(?:que|porque|pq|quando|enquanto|onde|se|como|nao|ja|because|when|while|that|i)\s*$/;
const hasTime = (s: string) => new RegExp(`(?<!por|durante)(?:^|\\s)(?:(?:as|das|pelas|umas|ate) \\d|\\d{1,2}(?::\\d|\\s?h)|meio[- ]dia|meia[- ]noite)`).test(s);

/** "acordei às 7 tomei café às 8 às 9 eu vou sair": corta antes de cada verbo novo, com a hora do lado certo. */
function byVerb(s: string): string[] {
  const p = flat(s);
  const cuts: number[] = [];
  let from = 0;
  let open = false;
  let future = false;
  for (const m of p.matchAll(new RegExp(`(?<![a-z0-9])(?:eu )?(?:(?:ja|tambem) )?(?:me )?(?:(${FUTURE})(?= )|([a-z]+))(?![a-z])`, 'g'))) {
    const verb = m[1] ?? (DID.test(m[2]!) || isFuture(m[2]!) ? m[2] : undefined);
    const ahead = !!m[1] || isFuture(m[2] ?? '');
    if (!verb) continue;
    const before = p.slice(from, m.index);
    if (!open) {
      open = true;
      future = ahead;
      continue;
    }
    if (HOLDS.test(before)) continue;
    let at = m.index;
    // "Por 2 horas" é duração, não hora.
    const lead = new RegExp(`(?<![a-z0-9])(?<!(?:por|durante|umas) )${T_ANY}\\s+$`).exec(before);
    // A hora entre dois verbos é do de trás, a não ser que ele já tenha a sua ou que dali em diante seja plano.
    if (lead?.[0].trim()) {
      const rest = before.slice(0, lead.index);
      if (hasTime(rest) || (ahead && !future)) at = from + lead.index;
    }
    if (at > from) cuts.push(at);
    future = ahead;
    from = at;
  }
  return [0, ...cuts].map((c, i) => s.slice(c, cuts[i]).trim().replace(/(?:\s+(?:e|a[íi]|da[íi]|eu|and))+$/i, '')).filter(Boolean);
}

/** O ditador repete a preposição quando a pessoa hesita: "até as até meio-dia", "ler as das 21". */
function unstutter(s: string): string {
  const re = /(^|\s)((?:(?:ate|as|das) )+)(?=\d|meio|meia)/g;
  let out = '';
  let last = 0;
  for (const m of flat(s).matchAll(re)) {
    const w = m[2]!.trim().split(' ');
    if (w.length < 2 || (w.length === 2 && w[0] === 'ate' && w[1] === 'as')) continue;
    const start = m.index + m[1]!.length;
    out += s.slice(last, start) + (w.includes('ate') ? 'até ' : 'das ');
    last = start + m[2]!.length;
  }
  return out + s.slice(last);
}

const clauses = (s: string) => pieces(unstutter(s.replace(/\s+/g, ' '))).flatMap(byVerb);

/** "18h30 eu vou jantar" → "eu vou jantar às 18h30". */
function timeLast(c: string): string {
  const m = new RegExp(`^(${T_ANY}),?\\s+(?=[a-z])`).exec(flat(c));
  if (!m || !m[1]!.trim()) return c;
  const time = c.slice(0, m[1]!.length).trim();
  return `${c.slice(m[0].length)} ${/^\d/.test(time) ? `às ${time}` : time}`;
}

/* ---------- Horas ---------- */

const NUM: Record<string, string> = { uma: '1', duas: '2', tres: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9', dez: '10', onze: '11', doze: '12' };
/** Números falados e meio-dia/meia-noite viram algarismos. */
const digits = (s: string) =>
  flat(s)
    .replace(/\bmeio[- ]dia(?: e (?:meia|[0-5]?\d)(?!\d|h|:))?/g, (m) => (/meia/.test(m) ? '12:30 da tarde' : `12:${(/\d+$/.exec(m)?.[0] ?? '0').padStart(2, '0')} da tarde`))
    .replace(/\bmeia[- ]noite(?: e meia)?/g, (m) => (/ e meia/.test(m) ? '0:30 da madrugada' : '0:00 da madrugada'))
    .replace(new RegExp(`\\b(${Object.keys(NUM).join('|')})\\b(?= h| e meia|$| da | horas?)`, 'g'), (m) => NUM[m]!);
const CLOCK = /(\d{1,2})(?:(?::|\s?h(?:oras?)?\s?)([0-5]\d))?(?:\s?h(?:oras?)?)?(?: e (meia|[0-5]?\d))?(?: da (manha|tarde|noite|madrugada))?/;
/** `turn`: sem "da manhã", a que horas vira tarde (acordar e dormir pensam diferente). */
function clockAt(s: string, turn: (h: number) => number): number | null {
  const m = CLOCK.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : m[3] === 'meia' ? 30 : Number(m[3] ?? 0);
  if (h > 24) return null;
  if (m[4] === 'tarde' || m[4] === 'noite') h = h < 12 ? h + 12 : h === 12 && m[4] === 'noite' ? 0 : h;
  else if (!m[4]) h = turn(h);
  return (h % 24) * 60 + min;
}
const wakeAt = (s: string) => clockAt(s, (h) => (h >= 1 && h <= 3 ? h + 12 : h));
const bedAt = (s: string) => clockAt(s, (h) => (h >= 8 && h <= 11 ? h + 12 : h === 12 ? 0 : h));
/** "5h40", "5 horas e 40 min", "40 min" → minutos. */
function span(s: string): number | null {
  const m = /(\d{1,2})\s?h(?:oras?)?(?:\s?(?:e )?(meia|\d{1,2})(?:\s?min(?:utos?)?)?)?/.exec(s);
  if (m) return Number(m[1]) * 60 + (m[2] === 'meia' ? 30 : Number(m[2] ?? 0));
  const only = /(\d{1,3})\s?min/.exec(s);
  return only ? Number(only[1]) : null;
}

const MEALS: Array<[RegExp, string]> = [
  [/\balmocei\b/, 'almoço'],
  [/\bjantei\b/, 'jantar'],
  [/\blanchei\b/, 'lanche'],
  [/\btomei (?:o )?cafe(?: da manha)?\b/, 'café da manhã'],
];
/** "Depois do almoço eu joguei": o almoço só diz quando foi. "Depois das férias" é outro dia. */
const AFTER = /^(?:e |ai |dai )*(?:logo )?(?:depois|apos) d[ao]s? (?!\d|ferias|natal|ano|semana|mes|dia|feriado|fim|meio|uma |duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|que\b)/;
function splitAfter(c: string): { what: string; rest: string; said: string } | null {
  const m = AFTER.exec(flat(c));
  if (!m) return null;
  const w = c.slice(m[0].length).trim().split(/\s+/);
  for (let n = 1; n <= Math.min(4, w.length); n++) {
    const rest = bare(w.slice(n).join(' '));
    if (!rest || DID.test(plain(rest.split(/\s+/)[0]!)) || /^(?:me |ja )?(?:vou|quero|irei|preciso|pretendo)\b/.test(plain(rest)) || /^me [a-z]+ei\b/.test(plain(rest))) return { what: w.slice(0, n).join(' ').replace(/,$/, ''), rest, said: `depois ${/d[ao]s?/i.exec(flat(c).slice(flat(c).search(/(?:depois|apos) /) + 5))![0]}` };
  }
  return null;
}
/** "Vou ver o que faço depois" não é nada para fazer. */
/** "Depois eu vejo se faço Kumon": ainda não decidiu. */
const MAYBE = /^(?:(?:eu|ai|e|depois|entao|dai) )*(?:vou ver|vejo) se (?:eu |vou |da |consigo )/;
const TAIL = / (?:logo )?depois d[ao]s? ([a-z ]{3,30}?)[.!]?$/;
const LATER = /^(?:(?:eu|ai|e|depois|entao|dai) )*(?:(?:vou|quero|preciso) )?(?:ver|vejo|decidir|decido|pensar|penso|descobrir|descubro) (?:depois )?(?:o )?que (?:(?:eu|que|e|mais|vou|ainda) )*(?:faco|fazer|farei)\b(?: (?:depois|agora|hoje|mais tarde|a tarde|a noite))*[.!]?$/;
const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

const PART = '(?:capitulos?|edic(?:ao|oes)|partes?|paginas?)';
/** "3 capítulos", "da edição 2 até a 4", "até a página 50". */
/** "Ontem foi muito corrido": é como o dia foi. */
const DAY_FELT = new RegExp(`^(?:(?:hoje|ontem|o|meu) )*(?:(?:o )?dia )?foi (?:um dia )?(?:(?:muito|bem|super|meio|tao|um pouco) )*(?:${FELT}|corrid[oa])$`);
const READ = new RegExp(`\\b(?:\\d{1,4} ${PART}|${PART} \\d{1,4}(?:(?:, | e | a(?:o|te)? (?:[ao] )?)\\d{1,4})*)\\b(?!\\s?(?:h\\b|horas?|da (?:tarde|noite|manha)))`);
function pastFact(raw: string, date: DateKey, today: DateKey): DayFact | null {
  const reads = /\b(?:li|lendo|leitura|terminei|acabei|read)\b/.test(flat(raw)) || /\bcapitulos?\b/.test(flat(raw));
  if (reads) raw = raw.replace(/(?<![a-zà-ú])(uma|um|duas|dois)(?= (?:p[áa]ginas?|edi[çc][ãa]o|edi[çc][õo]es|partes?|cap[íi]tulos?)(?![a-zà-ú]))/gi, (w) => (/^u/i.test(w) ? '1' : '2'));
  const p = digits(raw);
  const moods = DAY_FELT.test(p.trim()) ? (readMoods(raw).length ? readMoods(raw) : /corrid|cansativ|pesad|dificil/.test(p) ? (['tired'] as MoodId[]) : []) : /\b(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta|esteve|was)\b/.test(p) ? readMoods(raw) : saysMood(raw);
  if (moods.length) return { type: 'mood', date, moods, text: capital(raw.trim()) };
  // Falar por telefone e arrumar o celular não são tempo de tela.
  const call = /\b(?:conversei|falei|liguei|conversamos|falamos|arrumei|consertei|limpei|configurei|carreguei|comprei)\b|\b(?:no|ao|pelo|por) telefone com\b/.test(p);
  if (!call && /\b(?:celular|telefone|tela|phone|screen)\b/.test(p) && !/\b(?:sem|menos)\b|\bate (?:as |umas |la pelas |mais ou menos |umas? )*(?:\d|mei[oa])/.test(p)) {
    const min = span(p);
    if (min !== null && min <= 1440) return { type: 'screen', date, hours: min / 60 };
  }
  // "Dormi bem", "acordei com sede": sem hora, é uma frase do caderno.
  const plainSleep = !/\d|\b(?:as|umas|meio|meia)\b/.test(p) && /^(?:(?:eu|hoje|ja|ai|e|depois|de madrugada) )*(?:dormi|acordei|levantei|deitei) (?:tao |muito |super |bem |demais|pouco|mais |um pouco|cedo|tarde|com |sem |n[oa] |em |de |como |[oa] |minha |meu |tranquil|atrasad|assustad|animad|doente|feliz|triste|dispost|enjoad)/.test(`${p.trim()} `);
  if (!plainSleep && /\b(?:acordei|acordamos|levantei|woke)\b/.test(p)) return { type: 'sleep', date, bed: null, wake: wakeAt(p), hours: null };
  if (!plainSleep && /\b(?:dormi|fui (?:me )?(?:dormir|deitar)|fui (?:pra|para a) cama|deitei|slept|went to bed)\b/.test(p)) {
    const two = /\b(?:da?s?|de|as|desde|umas) (.+?) (?:as|ate) (.+)$/.exec(p.replace(/.*?\b(?:dormi|dormir|deitar|deitei|cama|slept)\b/, ''));
    if (two && /\d/.test(two[1]!) && /\d/.test(two[2]!)) return { type: 'sleep', date, bed: bedAt(two[1]!), wake: wakeAt(two[2]!), hours: null };
    // "Dormi até as 11" diz a hora de acordar.
    const til = /^(?:(?:eu|hoje|ja|ai|e) )*dormi ate (?:as |umas |o |ao )*(.+)$/.exec(p.trim());
    if (til && clockAt(til[1]!, (h) => h) !== null && clockAt(til[1]!, (h) => h)! >= 300) return { type: 'sleep', date, bed: null, wake: wakeAt(til[1]!), hours: null };
    const long = span(p);
    if (!/\b(?:as|at|pelas|umas|volta)\b/.test(p) && !/ da (?:manha|tarde|noite|madrugada)/.test(p) && long !== null && long >= 60 && long <= 14 * 60) return { type: 'sleep', date, bed: null, wake: null, hours: long / 60 };
    return { type: 'sleep', date, bed: bedAt(p), wake: null, hours: null };
  }
  // "Fiquei programando até as 4": o começo sai do que veio antes.
  const pagesTo = reads ? READ.exec(flat(raw)) : null;
  const til = pagesTo && /\d ate /.test(pagesTo[0]) ? null : new RegExp(`\\bate ${T_PRE}(${T_ONE})(?=$|\\s)`).exec(flat(raw));
  const end = til && !new RegExp(`(?:das?|do|as|de|desde|partir d[aeo]s?) ${T_ONE} ate`).test(flat(raw)) ? parseQuick(`x às ${til[1]}`, today)?.time : null;
  if (til && end) raw = `${raw.slice(0, til.index)}${raw.slice(til.index + til[0].length)}`;
  if (/\b(?:gastei|paguei|ganhei|recebi|comprei)\b/.test(p) || (/^(?:comi|bebi|tomei|almocei|lanchei|jantei)\b/.test(p.trim()) && /\d (?:reais|conto)\b|r\$|\bde \d+(?:,\d\d)?$/.test(p.trim()))) {
    const money = /\d/.test(noAmounts(raw)) || !/\d/.test(raw) ? parseMoney(raw) : null;
    if (money) return { type: 'money', date, money };
  }

  let text = raw;
  const read = reads ? READ.exec(flat(raw)) : null;
  const pages = !!read && read[0].includes('pagina');
  const amount = read && /^\d/.test(read[0]) ? Number(/^\d+/.exec(read[0])![0]) : null;
  const upTo = read && amount === null ? Number(/(\d+)$/.exec(read[0])![1]) : null;
  let said = '';
  const meal = MEALS.find(([re]) => re.test(flat(text)));
  if (meal) {
    const m = meal[0].exec(flat(text))!;
    said = text.slice(m.index, m.index + m[0].length);
    text = `${text.slice(0, m.index)}${meal[1]}${text.slice(m.index + m[0].length)}`;
  } else if (!/\bate\b|\b(?:de|das|do|desde|entre) (?:as |o )?(?:\d|mei[oa])/.test(flat(text)))
    // "Toquei 1 hora" é quanto tempo, não a que horas.
    text = text.replace(/(^|\s)(às|as|das|até|ate|pelas|umas|uns|por|durante|e)?(\s?)(\d)(\s?h(?:oras?)?)(?![a-z])/gi, (all, a: string, before: string | undefined, _s: string, n: string, h: string) => (before ? all : `${a}por ${n}${h}`));
  // "3 capítulos" e "capítulo 5" ficam no texto, fora da leitura de números.
  const cap = reads ? READ.exec(flat(text)) : null;
  const kept = cap ? text.slice(cap.index, cap.index + cap[0].length) : '';
  const q = parseQuick(cap ? `${text.slice(0, cap.index)}qqcap${text.slice(cap.index + cap[0].length)}` : text, today);
  if (!q) return null;
  return { type: 'did', date, title: capital((meal ? q.title.replace(new RegExp(meal[1], 'i'), said) : q.title).replace(/qqcap/i, kept).replace(/^j[áa]\s+/i, '')), icon: read && ['star', 'task', 'habit'].includes(iconFor(text)) ? 'book' : iconFor(text), at: q.time ? +q.time.slice(0, 2) * 60 + +q.time.slice(3) : null, approx: q.approx, minutes: q.ends ? q.durationMin : 0, chapters: amount, upTo, ...(pages ? { pages: true as const } : {}), ...(end ? { until: +end.slice(0, 2) * 60 + +end.slice(3) } : {}) };
}
const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Só uma hora ("mais ou menos 2h30"): completa o pedaço de antes. */
const ONLY_TIME = /^(?:(?:mais ou menos|por volta d[aeo]s?|umas|uns|la pelas|as|das|cerca de|aproximadamente|da|e|meia|manha|tarde|noite|horas?|h|ate|\d{1,2}(?::\d\d)?|\d{1,2}h\d{0,2})(?:\s+|$))+$/;

/**
 * Uma linha. Devolve null quando não é um dia contado: aí vale a leitura de sempre.
 * `date` é o dia da folha; num dia que já passou, tudo o que for dito é passado.
 */
export function parseTalk(input: string, today: DateKey, date: DateKey = today, clockNow = new Date().getHours() * 60 + new Date().getMinutes(), known: readonly Known[] = []): DayTalk | null {
  const line = spokenHours(input);
  const parts = clauses(line);
  const over = date < today;
  const starts = plain(bare(line));
  const chain = (flat(line).match(/\bdepois\b(?! d[aeo]s? )/g) ?? []).length > 0 && parts.length > 1;
  const single = /^(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)\b/.test(plain(line).trim()) || DAY_FELT.test(plain(parts[0] ?? '').trim());
  const feels = parts.some((c) => saysMood(c).length > 0);
  const rests = parts.some((c) => !!splitAfter(c)) || (known.length > 0 && parts.some((c) => { const m = TAIL.exec(flat(c)); return !!m && !!findAfter(known, m[1]!, today); }));
  if (!over && !rests && !parts.some((c) => isPast(bare(timeLast(bare(c))))) && !single && !feels && !(/^agora\b/.test(starts) && parts.length > 0) && !chain && !(parts.length > 1 && parts.slice(1).some((c) => /^(?:a|de|pela) (?:manha|tarde|noite) /.test(flat(c)))) && parts.filter((c) => WANT.test(plain(timeLast(bare(c))))).length < 2) return null;

  const out: DayTalk = { facts: [], plans: [] };
  let nowAt: number | null = null;
  let past = over;
  let day = date;
  let planDate: DateKey | null = null;
  let after = '';
  let afterSaid = '';
  /** "Acordei", dito sozinho e sem hora. */
  let woke = '';
  for (const raw of parts) {
    const since = /\bqqdesde\b/.test(raw);
    const within = /\bqqmeio\b/.test(raw);
    let c = since || within ? raw.replace(/\s*\bqq(?:desde|meio)\b\s*/g, ' ').trim() : raw;
    if (LATER.test(plain(c).trim()) || MAYBE.test(plain(c).trim())) continue;
    const ref = splitAfter(c);
    if (ref) {
      after = ref.what;
      afterSaid = ref.said;
      c = ref.rest;
      if (!c || LATER.test(plain(c).trim())) continue;
    }
    const low = plain(c);
    // "Tô cansado, mas feliz": é uma coisa só.
    const felt = out.facts.at(-1);
    if (felt?.type === 'mood' && past && /^(?:mas|porem|e|but|and) /.test(low) && readMoods(c).length && !isPast(bare(c.replace(/^\S+\s+/, '').split(/\b(?:porque|pq|because)\b/i)[0]!))) {
      felt.text = `${felt.text}, ${c}`;
      felt.moods = [...new Set([...felt.moods, ...readMoods(c)])].slice(0, 2);
      continue;
    }
    if (/\bnao dormi (?:(?:nada |muito |tao )*bem|quase nada|nada|direito)\b|\bdormi (?:muito |super )?mal\b/.test(low)) {
      out.facts.push({ type: 'mood', date: day, moods: ['tired'], text: capital(c.trim()) });
      continue;
    }
    if (/\banteontem\b/.test(low)) day = addDays(today, -2);
    else if (/\bontem\b|\byesterday\b/.test(low)) day = addDays(today, -1);
    else if (/\bhoje\b/.test(low) && !over) day = today;
    c = bare(cut(c, /\b(?:ante)?ontem\b(?: a noite| de manha| a tarde)?|\byesterday\b/));
    const now = /^agora\b/.test(plain(c));
    if (now) c = bare(c.slice(5));
    c = bare(cut(c, /^(?:em seguida|a seguir|por ultimo|por fim|apos isso|logo apos|logo depois|depois(?! d[aeo]s? )(?: disso)?)\b/));
    c = bare(timeLast(c));
    c = dropWhen(c);
    const later = futureToPlan(c);
    const will = later !== c;
    c = later;
    if (/^(?:hoje )?(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)/.test(plain(raw).trim())) c = raw.trim();
    if (!c || !/[a-zà-ú0-9]/i.test(c)) {
      if (now && !over) past = false;
      continue;
    }
    // "À tarde tenho kumon às 5", depois do que já fez: ainda vai acontecer.
    const has = over || isPast(c) || saysMood(c).length ? null : /^(?:(?:(?:de|a|pela) (?:manha|tarde|noite)|mais tarde|logo mais|depois) )?(?:(?:eu|ainda) )*(?:tenho|tem|vai ter|vou ter) /.exec(flat(c));
    if (has) {
      c = c.slice(has[0].length);
      past = false;
    }
    const did = DAY_FELT.test(plain(raw).trim()) || saysMood(c).length > 0 || isPast(c) || /^(?:hoje )?(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)/.test(plain(c));
    if (ONLY_TIME.test(`${flat(c)} `.replace(/\bmeio[- ]dia\b/, '12h'))) {
      const last = out.facts.at(-1);
      // "Acordei, às 7, tomei café".
      if (past && woke && !out.facts.length) {
        out.facts.push({ type: 'sleep', date: day, bed: null, wake: wakeAt(digits(c)), hours: null });
        continue;
      }
      if (past && last?.type === 'did' && last.at === null) {
        const q = parseQuick(`x ${/\d$/.test(c) ? `${c}h` : c}`, today);
        if (q?.time) Object.assign(last, { at: +q.time.slice(0, 2) * 60 + +q.time.slice(3), approx: q.approx });
      }
      continue;
    }
    if (!over) past = did && !will && !has ? true : now || has || will || WANT.test(plain(c)) || isInf(c) || (!did && /\bamanha\b/.test(low)) ? false : past;
    // "Não fui na academia" não conta como feito.
    if (past && /^(?:(?:eu|hoje|ainda|mas) )*nao (?!teve\b)/.test(plain(c)) && !saysMood(c).length && !/\bdormi\b/.test(plain(c))) continue;
    if (past) {
      // "No domingo fui ao cinema": o domingo que passou.
      let at = day;
      if (!over) {
        const w = DAYS.findIndex((d) => new RegExp(`\\b(?:no|na) ${d}(?:-feira)?\\b`).test(plain(c)));
        if (w >= 0) {
          at = addDays(today, -((weekday(today) - w + 7) % 7 || 7));
          // "Sexta fui no cinema e sábado fui na praia", dito no sábado: é hoje.
          const before = out.facts.at(-1);
          if (weekday(today) === w && before && before.date < today && diffDays(today, before.date) < 7) at = today;
          c = cut(c, new RegExp(`\\b(?:no|na) ${DAYS[w]}(?:-feira)?\\b`));
        }
      }
      // "À tarde eu joguei": a parte do dia diz mais ou menos quando foi, e sai do nome.
      const turn = /^(?:de|a|pela) (manha|tarde|noite),? (?:eu (?=[a-z]))?(?=[a-z])/.exec(flat(c));
      if (turn) c = capital(c.slice(turn[0].length));
      const dark = /^(?:de )?madrugada,? (?:eu )?(?=[a-z])/.exec(flat(c));
      if (dark) c = `${capital(c.slice(dark[0].length))} de madrugada`;
      const f = pastFact(c, at, today);
      if (turn && f?.type === 'did' && f.at === null && !f.until) {
        const about = { manha: 540, tarde: 900, noite: 1200 }[turn[1]!]!;
        const last = clockOf(out, f.date);
        if ((last === null || last < about) && (f.date !== today || over || about <= clockNow)) Object.assign(f, { at: about, approx: true });
      }
      // "Voltei às 5 e joguei até as 7": o fim vem depois do que já foi dito.
      if (f?.type === 'did' && f.until && f.until < 720 && f.at === null && !SAID_AM.test(low)) {
        const last = ranTo(out, f.date);
        if (last !== null ? f.until <= last && f.until + 720 > last : f.date === today && !over && f.until >= 300 && f.until <= 540 && f.until + 720 <= clockNow && !out.facts.some((x) => x.type === 'sleep')) f.until += 720;
      }
      if (f?.type === 'did' && f.at !== null && f.at < 720 && !SAID_AM.test(low)) {
        const last = clockOf(out, f.date);
        if (last !== null && f.at < last && f.at + 720 >= last) f.at += 720;
      }
      // "Ontem dormi às 23h30 e acordei às 7": acordou hoje, e o café também é de hoje.
      if (f?.type === 'sleep' && f.wake !== null && day === addDays(today, -1) && !/\bontem\b/.test(low) && !over) {
        if (/\bdormi ate\b/.test(low)) day = f.date = today;
        const bed = out.facts.at(-1);
        if (bed?.type === 'sleep' && bed.bed !== null && bed.wake === null && bed.date === day) {
          day = today;
          bed.date = f.date = today;
        }
      }
      if (f?.type === 'did' && f.at !== null && f.at < 360 && f.date === today && !over && clockOf(out, today) === null && f.at + 720 <= clockNow && !SAID_AM.test(low)) f.at += 720;
      if (f?.type === 'did' && after) f.after = after;
      if (f?.type === 'did' && since) f.since = true;
      if (f?.type === 'did' && within) f.within = true;
      after = '';
      if (!f) continue;
      if (f.type === 'sleep' && f.bed === null && f.wake === null && f.hours === null) {
        // Sem hora não é a noite de sono: "acordei" abre o dia, "almocei e dormi" foi um cochilo.
        const w = /^(?:eu )?(acordei|acordamos|dormi|dormimos)\b/.exec(plain(c));
        const rest = parts.slice(parts.indexOf(raw) + 1).join(' ');
        if (w?.[1]!.startsWith('acord')) woke ||= capital(c.replace(/^eu /i, '').replace(/,? hoje$/i, ''));
        else if (w && (!/\b(?:acordei|acordamos)\b/.test(flat(rest)))) out.facts.push({ type: 'did', date: at, title: capital(c.replace(/^eu /i, '')), icon: iconFor('dormir'), at: null, approx: false, minutes: 0, chapters: null, upTo: null });
        continue;
      }
      const before = f.type === 'sleep' ? out.facts.find((x) => x.type === 'sleep' && x.date === f.date) : undefined;
      // "Fui dormir às 3 e acordei meio-dia" é um sono só.
      if (before?.type === 'sleep' && f.type === 'sleep') Object.assign(before, { bed: f.bed ?? before.bed, wake: f.wake ?? before.wake, hours: f.hours ?? before.hours });
      else out.facts.push(f);
      continue;
    }
    c = bare(cut(c, WANT));
    // "Vou voltar e tomar banho": o que conta é o banho.
    c = c.replace(/^voltar (?:e |de |para |pra |a )?(?:casa )?(?:e |para |pra )?(?=[a-z]+[aei]r\b)/i, '');
    // "Agora vou programar até as 4": começa já (ou quando acaba o de antes).
    const til = new RegExp(`\\bate ${T_PRE}(${T_ONE})(?=$|\\s|,)`).exec(flat(c));
    const stop = til && !hasTime(flat(c).slice(0, til.index)) && !/\b(?:cap|pagina|dia|livro)/.test(til[0]) ? parseQuick(`x às ${til[1]}`, today)?.time : null;
    const q = c ? parseQuick(til && stop ? `${c.slice(0, til.index)}${c.slice(til.index + til[0].length)}` : c, today) : null;
    if (!q) continue;
    if (stop && !q.time) {
      const prev = out.plans.at(-1);
      const from = prev?.time ? minutesIn(prev.time) + prev.durationMin : clockNow;
      const len = minutesIn(stop) - from;
      if (len >= 5) Object.assign(q, { time: `${String(Math.floor(from / 60)).padStart(2, '0')}:${String(from % 60).padStart(2, '0')}`, durationMin: len, ends: true, approx: true, kind: q.kind === 'goal' ? 'event' : q.kind === 'task' ? 'event' : q.kind });
    }
    const goal = q.kind === 'goal' && (q.perWeek !== null || q.chapters !== null || !!q.untilSeason || /\b(?:objetivo|meta|goal)\b/.test(plain(c)));
    if (q.hasDate) planDate = q.date;
    // Depois das 19h, "às 7h40" é da noite.
    if (q.time && minutesIn(q.time) < 720 && !SAID_AM.test(low)) {
      const last = clockOf(out, q.hasDate ? q.date : (planDate ?? today));
      const at = minutesIn(q.time);
      if (last !== null && at < last && at + 720 >= last) q.time = `${Math.floor(at / 60) + 12}:${String(at % 60).padStart(2, '0')}`;
    }
    if (now && q.time) nowAt = minutesIn(q.time);
    // "Ler depois do Kumon": se o Kumon já está no dia, a leitura vem logo em seguida.
    const tail = TAIL.exec(flat(q.title));
    const what = after || (tail ? q.title.slice(tail.index + tail[0].length - tail[1]!.length) : '');
    after = '';
    const base = what && !q.hasDate ? findAfter(known, what, today) : undefined;
    if (base) {
      if (tail) q.title = q.title.slice(0, tail.index).trim();
      q.after = { key: base.key, title: base.title };
      const end = endOf(base);
      if (!q.time && end !== null && end < 1440 && end >= clockNow - 5) Object.assign(q, { time: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`, approx: true });
    } else if (what && !tail) q.title = `${q.title} ${afterSaid} ${what}`;
    out.plans.push({ ...q, kind: q.kind === 'goal' && !goal ? 'task' : q.kind, ...(q.hasDate || goal || !planDate ? {} : { date: planDate, endDate: planDate, hasDate: true }), ...(goal || q.kind === 'span' ? {} : { queue: true }) });
  }
  if (woke && !out.facts.length && !out.plans.length) out.facts.push({ type: 'did', date: day, title: woke, icon: iconFor('dormir'), at: null, approx: false, minutes: 0, chapters: null, upTo: null });
  // "Chegamos às 7, jantamos e dormimos": quem chega e janta chegou de noite.
  out.facts.forEach((f, i) => {
    const next = out.facts[i + 1];
    if (f.type === 'did' && next?.type === 'did' && f.at !== null && f.at >= 300 && f.at < 720 && !SAID_AM.test(flat(input)) && /^(?:cheguei|chegamos|voltei|voltamos)\b/.test(plain(f.title)) && /^(?:jantei|jantamos)\b/.test(plain(next.title)) && f.date === next.date && (f.date < today || f.at + 720 <= clockNow)) f.at += 720;
  });
  inOrder(out.facts, input);
  for (const f of out.facts) {
    if (f.type !== 'did') continue;
    const k = toldAlready(known, f);
    // "Almocei até 14:50", com o almoço já na folha ou marcado às 11:30: muda só o fim.
    const from = f.until && f.at === null ? (k ?? known.find((x) => x.place === 'route' && x.date === f.date && x.at !== null && sameSubject(x.title, f.title))) : undefined;
    if (from?.at != null && from.at < f.until!) Object.assign(f, { at: from.at, minutes: f.until! - from.at, approx: false, ...(k ? { known: k } : {}), moved: true });
    else if (k) Object.assign(f, { known: k, ...(f.at === null && k.at !== null ? { at: k.at, minutes: f.minutes || k.minutes, approx: false } : {}) });
    else if (f.after && f.at === null) {
      const i = out.facts.indexOf(f);
      const told = out.facts.slice(0, i).some((x) => x.type === 'did' && x.at !== null);
      const base = told ? undefined : findAfter(known, f.after, f.date);
      const end = base ? endOf(base) : null;
      if (end !== null && end < 1440) Object.assign(f, { at: end, approx: true });
    }
  }
  flowPast(out.facts, nowAt ?? firstTime(out.plans, today), today, clockNow, known);
  // "O treino foi das 5 às 6": o nome é "O treino".
  for (const f of out.facts) if (f.type === 'did') f.title = f.title.replace(/^([OA]s? .+) (?:foi|foram)$/, '$1');
  groupInside(out.facts);
  flowNext(out.plans);
  return out.facts.length || out.plans.length ? out : null;
}

const SAID_AM = /\bmanha\b|\bmadrugada\b|\bcedo\b|\bam\b/;
/** A última hora já dita neste dia. */
function clockOf(t: DayTalk, date: DateKey): number | null {
  const p = t.plans.filter((q) => q.time && q.date === date).at(-1);
  if (p) return minutesIn(p.time!);
  const f = t.facts.filter((x) => x.date === date && ((x.type === 'did' && x.at !== null) || (x.type === 'sleep' && x.wake !== null))).at(-1);
  return f?.type === 'did' ? f.at : f?.type === 'sleep' ? f.wake : null;
}
/** Até quando o dia já foi contado. */
function ranTo(t: DayTalk, date: DateKey): number | null {
  const n = t.facts.filter((x) => x.date === date).map((x) => (x.type === 'did' ? (x.until ?? (x.at !== null ? x.at + x.minutes : null)) : x.type === 'sleep' ? x.wake : null)).filter((x): x is number => x !== null);
  return n.length ? Math.max(...n) : null;
}
const minutesIn = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3);
const firstTime = (plans: QuickItem[], today: DateKey) => (plans[0]?.time && plans[0].date === today ? minutesIn(plans[0].time) : null);

/** Uma coisa começa quando a outra acaba: completa as horas que dá para saber, sempre como aproximadas. */
function flowPast(facts: DayFact[], now: number | null, today: DateKey, clock: number, known: readonly Known[] = []): void {
  let cursor: number | null = null;
  let arrived: number | null = null;
  let day = '';
  facts.forEach((f, i) => {
    if (f.date !== day) [cursor, arrived, day] = [null, null, f.date];
    if (f.type === 'sleep') cursor = f.wake;
    if (f.type !== 'did') return;
    if (f.since && f.at === null) {
      // Sem dizer quando chegou, vale a chegada que já está no caderno.
      const from = arrived ?? cursor ?? known.filter((x) => x.date === f.date && x.at !== null && /^(?:voltei|voltamos|voltar|cheguei|chegamos|chegar)\b/.test(plain(x.title))).at(-1)?.at ?? null;
      const to = f.until ?? (f.date === today ? clock : null);
      if (from !== null && to !== null && to > from) Object.assign(f, { at: from, approx: true, minutes: to - from });
      cursor = to ?? cursor;
      return;
    }
    // "Durante isso eu almocei": sem hora dita, não empurra o que vem depois.
    if (f.within && f.at === null && !f.minutes) return;
    const home = /^(?:voltei|voltamos|cheguei|chegamos)\b/.test(plain(f.title));
    const same = /^(?:fiquei|ficamos) (?:em|na) (?:minha )?casa$/.test(plain(f.title));
    const next = facts.slice(i + 1).find((x) => x.type === 'did');
    // Com a hora do que veio depois, o caminho de volta vai até lá.
    const open = (home || same) && !(next?.type === 'did' && next.date === f.date && next.at !== null);
    if (open && f.at === null && cursor !== null && !f.minutes && !f.until) Object.assign(f, { at: cursor, approx: true });
    if (open && (home || arrived === null)) arrived = f.at;
    if (open && f.at !== null && !f.minutes && !f.until) {
      cursor = f.at;
      return;
    }
    const was: number | null = cursor;
    const stop = f.until ?? (next?.type === 'did' && next.date === f.date ? next.at : !next && f.date === today ? now : null);
    if (f.at === null && cursor !== null) {
      if (f.icon === 'food' && !f.minutes && !f.until && (stop === null || stop >= cursor)) Object.assign(f, { at: cursor, approx: true });
      else if (f.minutes || (stop !== null && stop > cursor)) Object.assign(f, { at: cursor, approx: true, minutes: f.minutes || stop! - cursor });
    } else if (f.at !== null && f.until && !f.minutes && f.until > f.at) f.minutes = f.until - f.at;
    // Uma refeição sem fim dito leva uma meia hora.
    cursor = f.at === null ? (f.until ?? null) : f.minutes ? f.at + f.minutes : f.icon === 'food' ? f.at + 30 : null;
    if (home && !open) arrived = cursor ?? f.at;
    if (f.within && was !== null) cursor = Math.max(was, cursor ?? was);
  });
}

/** Depois do que começa agora, cada coisa dita em seguida entra na sequência, com o tempo que costuma levar. */
function inRow(plans: QuickItem[], today: DateKey): void {
  let end: number | null = null;
  for (const q of plans) {
    if (q.live) end = minutesIn(q.time!);
    else if (end === null || q.kind === 'habit' || q.kind === 'goal' || q.date !== today || q.repeat.length || q.due || q.noDay) continue;
    else if (q.time) end = minutesIn(q.time);
    else if (end < 1440) Object.assign(q, { time: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`, approx: true, queue: false });
    end += q.ends ? q.durationMin : usualMinutes(q.title, q.durationMin);
  }
}

/** "Vi um filme às 8:50, depois fui no dentista às 9:50, depois li às 11:05": o que veio antes também foi de manhã. */
function inOrder(facts: DayFact[], said: string): void {
  const p = flat(said);
  if (/\b(?:noite|tarde|ontem)\b/.test(p)) return;
  for (let i = facts.length - 2; i >= 0; i--) {
    const f = facts[i]!;
    const next = facts.slice(i + 1).find((x) => x.type !== 'did' || x.date !== f.date || x.at !== null) ?? facts[i + 1]!;
    if (f.type !== 'did' || next.type !== 'did' || f.date !== next.date || f.at === null || next.at === null || next.within || f.at < 780) continue;
    const h = Math.floor(f.at / 60);
    if (f.at > next.at && f.at - 720 < next.at && !new RegExp(`(?<!\\d)${h}(?::|h|\\b)`).test(p)) f.at -= 720;
  }
}

/** O plano sem fim dito acaba quando começa o próximo; o que vem depois do último horário começa ali. */
function flowNext(plans: QuickItem[]): void {
  let end: number | null = null;
  let day = '';
  plans.forEach((q, i) => {
    if (!q.queue || q.date !== day) [end, day] = [null, q.date];
    if (q.time) {
      const at = minutesIn(q.time);
      // Acordar é um instante, e não uma hora inteira.
      if (!q.ends && q.durationMin > 10 && /^(?:acordar|levantar)$/.test(plain(q.title).trim())) q.durationMin = 10;
      const next = plans[i + 1];
      const stop = next?.time && next.date === q.date ? minutesIn(next.time) : null;
      if (!q.ends && stop !== null && stop > at) q.durationMin = Math.min(q.durationMin, stop - at);
      end = at + q.durationMin;
    } else if (end !== null && end < 1440 && q.queue && q.kind === 'task') {
      const time = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
      Object.assign(q, { time, approx: true });
      end = null;
    }
  });
}

/** Verbos de casa e de escola que só separam com uma coisa depois: "tirar o lixo", "secar a louça". "Dar uma volta" e "começar a ler" não. */
const MORE = '(?:tirar (?!fotos?\\b)|dar (?!uma?\\b|certo\\b|tempo\\b)|passar (?!(?:a|o|na|no|em|de|mal|bem|com|por|pel[oa]) (?:tarde|noite|dia|manha|fim|casa)\\b|(?:n[oa]|em|de|mal|bem|com|por)\\b)|falar com |comecar (?!a [a-z]+[aei]r\\b)|colocar (?!n[oa]\\b|em\\b|para\\b|pra\\b|dentro\\b)|(?:secar|separar|consertar|corrigir|organizar|recolher|revisar|responder|imprimir|apresentar|estender|encher|encapar|copiar|resolver|cortar|carregar|enviar|pesquisar) )(?=[a-z])';
/** "Comprar pão, estudar alemão e tocar violão": cada verbo é uma coisa. */
function chores(s: string): string[] {
  const from = new RegExp(`^${'(?:(?:hoje|(?:depois de )?amanha) )?(?:eu )?(?:quero|vou|preciso|tenho que|tenho de)'} `).exec(flat(s.trim()));
  const day = /^(?:hoje|(?:depois de )?amanha) /.exec(flat(s.trim()))?.[0] ?? '';
  let t = from ? s.trim().slice(from[0].length) : s.trim();
  // Sem vírgula, quem separa é o verbo: "fazer Kumon estudar alemão e tocar violão".
  const cuts: number[] = [];
  const p = flat(t);
  // "Pedir pra mamãe comprar pão": o segundo verbo é o recado para a outra pessoa.
  const told = new RegExp(`\\b(?:pedir|lembrar|avisar|falar|mandar|dizer|ajudar|ensinar|convidar|chamar|levar)\\b(?![^,]*\\be )(?=[^,]* ${INF}|[^,]*$)`).test(p) && !/^(?!.*\b(?:pedir|lembrar|avisar|dizer|ajudar|ensinar|convidar|chamar)\b.* e ).* e (?:falar com|(?:levar|mandar) (?!pr[oa]|para|n[oa]s? )) ?[^,]*$/.test(p);
  if (!told) for (const m of p.matchAll(new RegExp(`(?<=([a-z0-9]+) )(?:(?:${VERBS})(?= )|(?=${MORE}))`, 'g'))) if (!/^(?:o|a|os|as|um|uma|de|do|da|e|em|no|na|para|pra|pro|por|sem|que|com|ate|ao|vou|quero|preciso|nao|so|meu|minha|ou)$/.test(m[1]!) && !new RegExp(`^${INF}$`).test(m[1]!)) cuts.push(m.index);
  for (const c of cuts.reverse()) t = `${t.slice(0, c).trimEnd()}, ${t.slice(c)}`;
  const l = t.split(/\s*,\s*(?:e\s+)?|\s+e\s+/).map((x) => x.trim()).filter(Boolean);
  // "Correr e estudar matemática": o primeiro já está completo, então são duas coisas.
  const alone = l.length === 2 && /^(?:correr|treinar|almocar|jantar|lanchar|nadar|malhar|caminhar|meditar|descansar|cozinhar|dormir|passear|(?!(?:ficar|sentar|deitar|parar|ir|sair|voltar|tentar|pegar) )\S+ (?!e\b).+)$/.test(flat(l[0]!)) && new RegExp(`^(?:(?:${VERBS})\\b|${MORE})`).test(flat(l[1]!)) && !told;
  return (t.includes(',') || alone) && l.length > 1 && l.every(isInf) ? l.map((x, i) => (i ? x : `${s.trim().slice(0, day.length)}${x}`)) : [s];
}
const VERBS = 'fazer|estudar|tocar|ler|jogar|tomar|ir|lavar|arrumar|comprar|terminar|correr|treinar|jantar|almocar|assistir|programar|dormir|acordar|escrever|limpar|ligar|praticar|desenhar|passear|cozinhar|escovar|ver|beber|comer|mandar|pagar|levar|buscar|pegar|guardar|dobrar|varrer|regar|descansar|meditar|caminhar|nadar|malhar|montar|gravar|editar|trocar|visitar|brincar|devolver|entregar|lanchar|escutar|ouvir|cantar|pintar|alongar|preparar';

/** "Almoço 13h Kumon 14h academia 18h": sem vírgula nem verbo, quem separa é a hora. */
function byClock(l: string): string[] | null {
  const p = flat(l);
  if (clauses(l).some((c) => isPast(bare(c)))) return null;
  const T = '(?:(?:as|la pelas|umas) \\d{1,2}(?::\\d\\d|\\s?h(?:\\d\\d)?)?|(?:[01]?\\d|2[0-3])(?::\\d\\d|\\s?h(?:\\d\\d)?)|(?:ao )?meio[- ]dia)(?: e meia)?(?: da (?:manha|tarde|noite))?(?![a-z\\d:])';
  const hits = [...p.matchAll(new RegExp(`(?<![a-z0-9:/])${T}`, 'g'))].filter((m) => !/\b(?:por|durante|dura|de|do|da|das|ate|ate as|entre|e as|a|as|umas)\s+$/.test(p.slice(0, m.index)));
  if (hits.length < 2 || /\b(?:das?|de|entre|desde) (?:as )?\d{1,2}(?::\d\d|h\d*)? (?:as|ate|a|e) |\bate\b/.test(p)) return null;
  const first = !p.slice(0, hits[0]!.index).replace(/^(?:hoje|(?:depois de )?amanha|(?:no |na )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado))\b/, '').trim();
  const at = first ? hits.slice(1).map((m) => m.index) : hits.slice(0, -1).map((m) => m.index + m[0].length);
  const out = [0, ...at].map((c, i) => l.slice(c, at[i]).replace(/^\s*(?:[,.;]|e\s|depois\s(?!de amanh)|a[ií]\s)+\s*|[\s,.;]+(?:e|depois|a[ií])?\s*$/gi, '').trim());
  // Cada pedaço precisa ter um nome além da hora; o que sobra no fim volta para o último.
  if (!first && l.slice(hits.at(-1)!.index + hits.at(-1)![0].length).trim() && /^\s*(?:,|e )/.test(p.slice(hits.at(-1)!.index + hits.at(-1)![0].length))) return null;
  return out.every((x) => flat(x).replace(new RegExp(T, 'g'), '').replace(/[^a-z]/g, '').length > 2) ? out : null;
}

/** Sobras de ditado nunca viram nome de nada. */
const EMPTY = /^(?:(?:por favor|nossa|caramba|credo|puxa|eita|ufa|porra|caraca|meu deus|certamente|felizmente|infelizmente|nao|opa|pera|perai|espera|alias|quer dizer|ou melhor|digo|errei|na verdade|e|ao?|as|de|do|da|que|tipo|ne|entao|ai)(?:\s+|$))+$/;
/** Coisas de horário comercial: "reunião às 9" dita à tarde é pergunta, não 21h. */
const MORNING = /\b(?:dentista|medic[oa]|consulta|exame|reuniao|prova|aula|escola|vacina|simulado|trabalho|banco|acordar|levantar)\b/;

/** Jeitos de começar que não mudam o assunto, e atalhos como "tela 3h" e "sono 8h". */
const loose = (input: string) =>
  input
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(?:(?:eu )?(?:esqueci|faltou|lembrei) (?:de )?(?:marcar|colocar|anotar|falar|dizer)(?: que)?|(?:eu )?acho que|talvez|provavelmente)\s+(?:eu\s+)?/i, '')
        .replace(/^\s*(?:(?:bom dia|boa tarde|boa noite|oi|ol[áa]|opa|e a[ií])[\s,.!]+)+(?=\S)/i, '')
        // "Depois quero lavar o carro", dito sozinho: o que conta é lavar o carro.
        .replace(/^\s*(?:e\s+|a[ií]\s+)?(?:depois|mais tarde)\s+(?=(?:eu\s+)?(?:quero|vou|preciso|irei|tenho)\s)/i, '')
        .replace(/\s+e\s+(?:volto|volta|voltamos|voltar)\s+(?:no )?(?=dia \d)/i, ' até ')
        .replace(/^\s*(?:tempo de )?tela:?\s+(\d.*)$/i, 'fiquei $1 no celular')
        .replace(/^\s*sono:?\s+(\d{1,2}(?:h\d*| horas?.*))$/i, 'dormi $1')
        .replace(/^\s*mud(?:a|ar|e) (?:o )?meu humor (?:para|pra)\s+/i, 'estou ')
        .replace(/^\s*(?:feit[oa]|pront[oa]):?\s+([a-zà-ú]+[aei]r)(?=\s|$)/i, (_all, v: string) => toPast(v))
        .replace(/^\s*(?:marc(?:a|ar|que)|coloca) (?:o |a )?(.+?) como (?:feit[oa]|conclu[íi]d[oa]|pront[oa])\s*$/i, 'fiz $1'),
    )
    .join('\n');

/** "Daqui a 2 horas", "daqui a 3 dias" viram a hora e o dia certos. */
function fromNow(input: string, today: DateKey, now: number): string {
  let s = input;
  for (let i = 0; i < 5; i++) {
    const m = /\bdaqui (?:a |ha )?(uma?|duas|dois|tres|quatro|cinco|meia|\d{1,3}) ?(h(?:oras?)?|min(?:utos?)?|dias?|semanas?)(?: e (meia))?(?![a-z])/.exec(flat(s));
    if (!m) break;
    const n = m[1] === 'meia' ? 0.5 : (({ um: 1, uma: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5 }) as Record<string, number>)[m[1]!] ?? Number(m[1]);
    let by: string;
    if (/^[ds]/.test(m[2]!)) {
      const d = addDays(today, n * (m[2]![0] === 's' ? 7 : 1));
      by = `dia ${+d.slice(8)}/${+d.slice(5, 7)}`;
    } else {
      const at = now + Math.round((n + (m[3] ? 0.5 : 0)) * (m[2]![0] === 'h' ? 60 : 1));
      const d = addDays(today, Math.floor(at / 1440));
      by = `${at >= 1440 ? `dia ${+d.slice(8)}/${+d.slice(5, 7)} ` : ''}às ${String(Math.floor(at / 60) % 24).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
    }
    s = `${s.slice(0, m.index)}${by}${s.slice(m.index + m[0].length)}`;
  }
  return s;
}

/** O que não se faz com hora marcada: "estou pensando", "estou gostando". */
const STATE = /^(?:pens|quer|precis|sent|aprend|tent|fic|gost|ach|pass|planej|consegu|hav|melhor|pior|t|s|est|ador|am|odi|chov|v)$/;
/** Esperar o ônibus é agora; esperar as férias, uma resposta ou "que dê certo", não. */
const WAITS = /^ (?:que|muito|demais|ansios[oa]|(?:[oa]s? |uma? |pel[oa]s? |(?:meu|minha) )?(?:ferias|natal|aniversario|resposta|resultado|nota|dia|fim|ano|semana|mes)\b)|^$/;
const LONE = 'almocando|jantando|lanchando|estudando|lendo|tocando|jogando|treinando|programando|assistindo|trabalhando|cozinhando|descansando|escrevendo|desenhando|correndo';
function swapPlain(s: string, re: RegExp, by: string, seen?: (word: string) => void): string {
  const m = re.exec(flat(s));
  if (!m) return s;
  seen?.(m[1]!);
  return s.slice(0, m.index) + by + s.slice(m.index + m[0].length);
}
/** "Estou almoçando agora" vira "almoçar", e a hora é a de agora. Devolve também o que está acontecendo. */
function ongoing(input: string): { text: string; now: string[] } {
  const now: string[] = [];
  // "Tô na academia" também está acontecendo.
  input = swapPlain(input, /(?<=^|[\n,.;] ?)(?:(?:agora|eu|ja) )*(?:to|tou|estou) (?=n[ao] (?:academia|escola|kumon|dentista|medico|aula|natacao|futebol|shopping|mercado|cinema|igreja|parque|praia|treino)\b)/, 'estou indo ');
  const re = new RegExp(`(^|[\\n,.;]\\s*|\\b(?:e|mas) )(?:(?:agora|eu|ja|hoje) )*(?:(?:to|tou|estou) (?:agora |aqui )?(me )?(?:([a-z]*)(ando|endo|indo))|(${LONE}))(?: (?:agora mesmo|agora|aqui|neste momento|nesse momento))?(?![a-z])`);
  let s = input;
  for (let i = 0, from = 0; i < 8; i++) {
    const m = re.exec(flat(s).slice(from));
    if (!m) break;
    const at = from + m.index + m[1]!.length;
    const own = s.slice(at, from + m.index + m[0].length);
    const word = own.match(/[a-zà-ú]*(?:ando|endo|indo)(?![a-zà-ú])/i)![0];
    const stem = m[5] ? plain(word).replace(/(?:ando|endo|indo)$/, '') : m[3]!;
    from = at + own.length;
    const after = flat(s.slice(from));
    let by: string | null = null;
    if (stem === 'sent' && m[2]) by = 'estou';
    else if (stem === 'precis') by = 'preciso';
    else if (stem === 'quer') by = 'quero';
    else if (stem === 'aprend') by = 'quero aprender';
    else if (word.toLowerCase() === 'vendo' || (!STATE.test(stem) && !/^ (?:\d+ anos|bem|mal)\b/.test(after) && !(stem === 'esper' && WAITS.test(after)))) {
      const inf = word.replace(/(a|e|i)ndo$/i, '$1r');
      // "Indo dormir" já é dormir.
      const goes = plain(inf) === 'ir' && /^ [a-z]+[aei]r\b/.test(after);
      by = m[2] ? `me ${inf}` : goes ? 'vou' : `vou ${inf}`;
      now.push(goes ? /[a-z]+/.exec(after)![0] : plain(inf));
      // O "agora" do fim da frase já foi entendido.
      const tail = /^([^,.;\n]*?) (?:agora mesmo|agora|neste momento|nesse momento)(?=$|[,.;\n])/.exec(after);
      if (tail) s = s.slice(0, from + tail[1]!.length) + s.slice(from + tail[0].length);
    }
    if (by === null) continue;
    s = s.slice(0, at) + by + s.slice(from);
    from = at + by.length;
  }
  return { text: s, now };
}

/** Tudo o que foi escrito no "+": cada linha é um dia contado ou uma coisa só. */
/** "Dentista amanhã 15h, redação até sexta, beber água todo dia": cada parte tem nome e o seu próprio quando. */
function ownWhen(l: string, today: DateKey): QuickItem[] | null {
  const parts = l.split(/\s*,\s*(?:e\s+)?/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2 || clauses(l).some((c) => isPast(bare(c))) || /\b(?:depois|agora|entao|then|after)\b/.test(flat(l))) return null;
  // "Segunda, quarta e sexta" são os dias de uma coisa só.
  if (parts.some((x) => /^(?:n?[ao]s? )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/.test(flat(x).trim()))) return null;
  const q = parts.map((x) => parseQuick(x, today));
  // Só com dias diferentes: no mesmo dia, a ordem falada já é tratada adiante.
  const when = q.map((x) => (x && /[a-zà-ú]{3}/i.test(x.title) && (x.hasDate || x.perWeek !== null || x.deadline || x.untilSeason) ? `${x.date}${x.repeat}${x.perWeek ?? ''}${x.deadline ?? ''}` : ''));
  return when.every(Boolean) && new Set(when).size > 1 ? (q as QuickItem[]) : null;
}

/** "Depois de tomar café eu arrumei…": o verbo que só diz quando foi. */
const refsIn = (input: string): string[] => [...flat(input).matchAll(/\b(?:depois|apos) de (?:eu )?(?:me )?([a-z]+[aei]r)\b/g)].flatMap((m) => [m[1]!, plain(toPast(m[1]!))]);
/** O que só diz quando foi e já está no dia, escrito no caderno ou marcado como feito, não entra de novo. Só se a frase traz a hora que faltava. */
const isRef = (refs: readonly string[], x: { title: string; date: DateKey; at?: number | null }, known: readonly Known[]): boolean =>
  refs.includes(words(x.title).find((w) => w !== 'me') ?? '') && known.some((k) => k.date === x.date && (k.at !== null || x.at == null) && (k.place === 'journal' || !!k.done) && sameSubject(k.title, x.title));

const ARRIVED = 'desde (?:a hora (?:em )?que|o momento (?:em )?que|que|quando) (?:eu |a gente |nos )?(?:cheguei|chegamos|voltei|voltamos)(?: (?:em|na|no|pra|para|a|de) (?:minha )?(?:casa|la|volta))?';
/** O mesmo dia no começo de todas as linhas: lê como "amanhã" ou "ontem" e põe o dia de verdade. */
function wholeDay(input: string, today: DateKey, now: number, known: readonly Known[], pace: Pace): DayTalk | null {
  const lines = input.split(/\n+/).filter((l) => l.trim());
  const days = lines.map((l) => daySaid(l.trim()));
  const first = days[0];
  if (!first || days.some((d) => !d || flat(d.said) !== flat(first.said))) return null;
  const past = days.some((d) => d!.past);
  const real = dateSaid({ ...first, past }, today);
  if (!real) return null;
  const like = addDays(today, past ? -1 : 1);
  const r = parseAll(days.map((d) => `${past ? 'ontem' : 'amanhã'} ${d!.rest}`).join('\n'), today, today, now, known, pace);
  if (real === like) return r;
  if (r.plans.some((q) => /^ontem\b/i.test(q.title))) return null;
  const by = diffDays(real, like);
  // O que virou outra coisa (repetição, outro dia) não é deste caso.
  if (r.plans.some((q) => q.repeat.length || (!past && q.date !== like))) return null;
  return { facts: r.facts.map((f) => (f.date === like ? { ...f, date: real } : f)), plans: r.plans.map((q) => (q.date === like ? { ...q, date: real, endDate: addDays(q.endDate, by), ...(q.deadline ? { deadline: addDays(q.deadline, by) } : {}) } : q)) };
}

/** "Desde a hora que cheguei em casa até agora" e "durante isso nós fomos": viram marcas, lidas na hora de pôr as horas. */
function sinceAndDuring(s: string): string {
  // "Desde que cheguei tô programando": a coisa vem primeiro.
  s = swapPlain(s, new RegExp(`(?<![a-z])${ARRIVED}(?: ate agora)?,? (?:eu )?(?:to|tou|estou|fiquei|ficamos) (?=[a-z]+ndo\\b)`), 'qqvem fiquei ', () => undefined);
  s = s.replace(/qqvem (fiquei [^,.;\n]+)/, '$1 qqdesde');
  const since = new RegExp(`(?<![a-z])(?:${ARRIVED}|desde entao)(?:,? ate (?:agora|este momento|esse momento)(?: mesmo)?)?(?![a-z])`);
  if (since.test(flat(s))) {
    s = swapPlain(s, new RegExp(`(?<![a-z])(?:to|tou|estou) (?=[a-z]+ndo\\b[^,.;\\n]* desde )`), 'fiquei ', () => undefined);
    s = swapPlain(s, since, 'qqdesde', () => undefined);
  }
  // "Dentro do shopping eu fui no Monopoly", "lá a gente comeu": também foi durante.
  for (let i = 0; i < 6; i++) s = swapPlain(s, /(?<=[a-z0-9])[\s,.;]+(?:(?:e|ai|dai|entao)[\s,]+)*(?:la dentro|la|dentro d[aeo]s? [a-z ]{2,30}?|enquanto isso),? +(?:(?:eu|nos|a gente) +(?=[a-z])|(?=(?:fui|fomos|comi|comemos|vi|vimos|joguei|jogamos|fiz|fizemos|fiquei|ficamos|comprei|compramos|almocei|almocamos|jantei|jantamos|assisti|assistimos) ))/, '. qqmeio ', () => undefined);
  return swapPlain(s, /,?\s+(?:e\s+)?durante\s+(?:(?:isso|esse tempo|este tempo),?\s+(?=[a-z])|(?:nos|a gente|eu)\s+(?=[a-z]))/, '. qqmeio ', () => undefined);
}

export function parseAll(input: string, today: DateKey, date: DateKey = today, now = new Date().getHours() * 60 + new Date().getMinutes(), known: readonly Known[] = [], pace: Pace = noPace): DayTalk {
  const fixed = weekLines(input);
  if (fixed) return { facts: [], plans: fixed.split('\n').flatMap((l) => (parseQuick(l, today) ? [{ ...parseQuick(l, today)!, classes: true as const }] : [])) };
  if (date === today) {
    const whole = wholeDay(input, today, now, known, pace);
    if (whole) return whole;
  }
  input = roughDates(input);
  if (date <= today) input = sinceAndDuring(input);
  const refs = refsIn(input);
  // "Festa das 19:07 até agora": o fim é a hora de agora, e então já aconteceu.
  const nowSaid = /\b(?:das?|do|desde(?: as| o)?|a partir d[aeo]s?|de) (?:\d|mei[oa]|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze)[^,.;\n]{0,24}? ate agora\b/.test(flat(input)) || (date === today && /\b(?:fiquei|ficamos|teve|[a-z]{3,}ei) [^,.;\n]* ate agora\b(?! ?(?:as )?\d)/.test(flat(input)));
  if (nowSaid) input = input.replace(/(?<![a-zà-ú])at[ée] agora(?: mesmo| h[áa] pouco)?/i, `até ${String(Math.floor(now / 60)).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`);
  input = aboutTime(endSaid(input));
  // "Comecei a almoçar agora" ainda está acontecendo.
  const begun: string[] = [];
  if (date === today) input = swapPlain(input, /(?<=^|[\n,.;] ?)(?:(?:agora|eu|ja) )*comecei a (?=([a-z]+[aei])r\b[^,.;\n]* agora\b)/, 'vou ', (v) => begun.push(`${v}r`));
  if (begun.length) input = input.replace(/ agora(?![a-zà-ú])/i, '');
  // "Agora eu vou escovar o dente": começa já, e o que foi dito em seguida vem logo depois.
  if (date === today) input = input.replace(/(?<![a-zà-ú])((?:eu )?(?:vou|irei)) agora(?= )/gi, 'agora $1');
  const going = date === today ? /(?:^|[^a-z])(?<!\b(?:de|ate|so|para|pra) )agora (?:eu )?(?:vou|irei) (?:me )?(?!aprender|comecar)([a-z]+[aei]r)\b/.exec(flat(input)) : null;
  const just = date === today ? justNow(input, now) : { text: input, marks: [] };
  const live = date === today ? ongoing(just.text) : { text: just.text, now: [] };
  input = live.text;
  const out: DayTalk = { facts: [], plans: [] };
  // "Capítulo 5, 6 e 7": a vírgula separa números, não coisas.
  input = input.replace(/(cap[íi]tulos? \d{1,3})(?:\s*,\s*\d{1,3}(?![\dh:]))+(?:\s*,?\s*e\s*\d{1,3}(?![\dh:]))?/gi, (all, head: string) => `${head} a ${/(\d+)$/.exec(all)![1]}`);
  input = tidyHeard(retell(longDays(loose(fromNow(input, today, now))), now), today);
  for (const l of input.split(/\n+/).filter((x) => x.trim() && ![x, splitAfter(x)?.rest ?? ''].some((y) => LATER.test(plain(y).trim()) || MAYBE.test(plain(y).trim()))).map(spokenHours)) {
    const own = date === today ? ownWhen(l, today) : null;
    if (own) {
      out.plans.push(...own);
      continue;
    }
    // Várias datas de uma vez viram várias coisas, cada uma no seu dia.
    const many = date < today || clauses(l).some((c) => isPast(bare(c))) || (parseQuick(l, today)?.repeat.length ?? 0) > 1 ? null : splitDates(l);
    if (many) {
      out.plans.push(...many.map((s) => parseQuick(s, today)).filter((q): q is QuickItem => !!q));
      continue;
    }
    // "Gastei 20 no lanche e 15 no uber", "o lanche custou 18 reais", "meu pai me deu 50 reais".
    const paid = flat(l).trim();
    // "Tomei banho às 7 por 30 minutos", "comprei 2 pães": os números são da hora ou da quantidade, e não do preço.
    const priced = /\d/.test(noAmounts(paid).replace(/\b(?:as|das|da|ate|pelas|umas|desde) (?:as |umas )?\d{1,2}(?::\d\d| ?h(?:oras?)?(?:\d\d)?(?![a-z]))?(?: e meia)?(?! ?(?:reais|real|conto|pila|,\d))|\b\d{1,3} ?(?:minutos?|min|horas?)\b/g, ' '));
    const cash = (priced && /^(?:(?:hoje|ontem|eu) )*(?:gastei|paguei|ganhei|recebi|vendi|comprei|dividi|dividimos|rachei|rachamos|(?:comi|tomei)\b(?=.*(?:\breais\b|\breal\b|\bconto|r\$|\b(?:por|de) \d+(?:,\d\d)?$)))\b(?!\D*$)/.test(paid) && !/\b(?:depois|acordei|almocei|agora)\b/.test(paid)) || /^(?:minha )?(?:mesada|salario) (?:de )?(?:r\$ ?)?\d/.test(paid) || /^(?:[oa]s? |meu |minha )?.{2,40} (?:custou|custaram|me (?:deu|deram|pagou|mandou)) (?:r\$ ?)?(?:\d|[a-z ]+ reais)/.test(paid) ? parseMonies(l) : [];
    if (cash.length) {
      const d = date === today && /\bontem\b/.test(paid) ? addDays(today, -1) : date;
      out.facts.push(...cash.map((money): DayFact => ({ type: 'money', date: d, money: { ...money, title: money.title.replace(/\s*\bontem\b\s*/i, ' ').trim() } })));
      continue;
    }
    const talk = parseTalk(l, today, date, now, known);
    const timed = !talk && date === today ? byClock(l) : null;
    if (timed) {
      let last: DateKey | null = null;
      for (const s of timed) {
        const q = parseQuick(s, today);
        if (!q) continue;
        if (q.hasDate) last = q.date;
        else if (last) Object.assign(q, { date: last, endDate: last, hasDate: true });
        out.plans.push(q);
      }
      flowNext(out.plans);
      continue;
    }
    if (talk) {
      out.facts.push(...talk.facts);
      out.plans.push(...talk.plans);
    } else for (const s of l.split(';')) {
      const l2 = chores(s).map((x) => parseQuick(x, today)).filter((q): q is QuickItem => !!q);
      // O dia dito uma vez vale para todas.
      const dated = l2.filter((q) => q.hasDate);
      if (l2.length > 1 && dated.length === 1 && !dated[0]!.repeat.length) for (const q of l2) if (!q.hasDate) Object.assign(q, { date: dated[0]!.date, endDate: dated[0]!.date, hasDate: true, kind: q.kind === 'goal' ? 'task' : q.kind });
      // Várias coisas para fazer são paradas do dia; objetivo novo se diz sozinho ou com o ritmo.
      out.plans.push(...l2.map((q) => (l2.length > 1 && q.kind === 'goal' && q.perWeek === null && !q.chapters && !q.untilSeason && !q.deadline && !/objetivo|meta/i.test(l) ? { ...q, kind: 'task' as const } : q)));
    }
  }
  if (nowSaid && date === today) {
    // Começou "às 19h" e agora é 1h: foi ontem.
    for (const q of out.plans) if (q.time && q.date >= today && !q.repeat.length && minutesIn(q.time) > now) Object.assign(q, { date: addDays(today, -1), endDate: addDays(today, -1), hasDate: true });
    for (const f of out.facts) if (f.type === 'did' && f.date === today && f.at !== null && f.at > now) f.date = addDays(today, -1);
  }
  const kept = out.plans.filter((q) => !EMPTY.test(plain(q.title).trim()));
  // "YouTube 30 minutos depois do violão": o depois é a ordem, e não o nome.
  for (const q of kept) if (q.ends && !q.time && /\S+ \S+ depois d[oa] \S+$/i.test(q.title)) q.title = q.title.replace(/ depois d[oa] \S+$/i, '');
  // O que está acontecendo começa agora; o que vem depois segue dali.
  for (const v of [...begun, ...live.now, ...(going ? [going[1]!] : [])]) {
    const q = kept.find((x) => !x.time && x.date === today && !x.repeat.length && new RegExp(`^(?:me )?${v}\\b`).test(plain(x.title)));
    if (q) Object.assign(q, { kind: 'task', time: clockSaid('', now).match(/\d+:\d+/)![0].padStart(5, '0'), noDay: false, approx: false, live: true });
  }
  if (going) inRow(kept, today);
  else if (begun.length + live.now.length) flowNext(kept);
  // Dito às 16h: "fiz academia das 6 às 7" foi de manhã, e "ligar às 7" é hoje à noite.
  const p = flat(input);
  const am = SAID_AM.test(p) || /\b0\d(?::|h)/.test(p);
  if (date === today) {
    for (const f of out.facts) {
      if (f.type !== 'did' || f.date !== today || f.at === null || f.at <= now || f.at < 780 || f.at - 720 > now || /\b(?:tarde|noite|1[3-9]|2[0-3])\b|\b(?:1[3-9]|2[0-3])(?::|h)/.test(p)) continue;
      f.at -= 720;
      if (f.until && f.until >= 720) f.until -= 720;
    }
    for (const q of kept) {
      // O que se repete e já passou hoje começa na próxima vez.
      if (q.time && q.repeat.length && q.date === today && minutesIn(q.time) + q.durationMin <= now) {
        const next = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).find((d) => q.repeat.includes(weekday(d)))!;
        Object.assign(q, { date: next, endDate: next });
      }
      if (!q.time || q.date !== today || q.repeat.length || am || q.kind === 'habit') continue;
      const at = minutesIn(q.time);
      if (at < 60 || at >= 720 || at + q.durationMin > now || at + 720 <= now || MORNING.test(plain(q.title)) || (at >= 600 && /\b(?:almoc\w*|brunch|lunch)\b/.test(plain(q.title))) || /\bcafe da manha\b/.test(plain(q.title))) continue;
      q.time = `${String(Math.floor(at / 60) + 12).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
    }
  }
  // Meia-noite e quarenta: "fui no cinema às 9 da noite" foi no dia que acabou de acabar, com tudo o que veio antes.
  if (date === today && now < 300) {
    const eve = (f: DayFact) => f.date === today && ((f.type === 'did' && f.at !== null && f.at > now + 30) || (f.type === 'sleep' && f.wake !== null && f.wake > now + 30));
    let after = false;
    if (out.facts.some(eve)) for (const f of out.facts) {
      if (f.date !== today) continue;
      if (!eve(f) && ((f.type === 'did' && f.at !== null) || (f.type === 'sleep' && f.wake !== null))) after = true;
      else if (eve(f)) after = false;
      if (after) continue;
      if (f.type === 'did' && f.at !== null && f.until !== undefined && f.until <= now && f.at > f.until) f.minutes = f.until + 1440 - f.at;
      f.date = addDays(today, -1);
    }
  }
  // "Ontem fui numa festa, voltei às 2 da manhã": a volta já foi no dia seguinte.
  out.facts.forEach((f, i) => {
    if (f.type !== 'did' || f.date >= today || f.at === null || f.at >= 300 || !/\b(?:noite|festa|balada|madrugada|2[0-3]h?)\b/.test(p)) return;
    const was = out.facts.slice(0, i).filter((x) => x.type === 'did' && x.date === f.date);
    if (was.length && was.every((x) => x.type === 'did' && (x.at === null || x.at > f.at!))) f.date = addDays(f.date, 1);
  });
  // "Jantei pizza oito horas" foi de noite.
  if (!am) for (const f of out.facts) if (f.type === 'did' && f.at !== null && f.at >= 300 && f.at < 720 && /^jantei\b/.test(plain(f.title))) f.at += 720;
  // "Dormir às dez e acordar às seis e meia": acordar é amanhã.
  for (const q of kept) if (date === today && q.time && q.date === today && !q.repeat.length && /^(?:acordar|levantar)\b/.test(plain(q.title)) && minutesIn(q.time) <= now) Object.assign(q, { date: addDays(today, 1), endDate: addDays(today, 1), hasDate: true });
  // "Dormi tarde, fui deitar às 2": a hora já conta que foi tarde.
  if (out.facts.some((f) => f.type === 'sleep')) out.facts = out.facts.filter((f) => f.type !== 'did' || !/^(?:dormi|acordei|levantei|deitei) (?:muito |bem |super |mais )?(?:cedo|tarde)$/.test(plain(f.title)));
  // Nenhuma marca interna pode sobrar no nome.
  for (const q of kept) if (/qq(?:desde|meio|vem)/i.test(q.title)) q.title = capital(q.title.replace(/\s*qq(?:desde|meio|vem)\s*/gi, ' ').trim());
  for (const f of out.facts) if (f.type === 'did') f.title = capital(f.title.replace(/^mas (?=\S)/i, '').replace(/\s*qq(?:desde|meio|vem)\s*/gi, ' ').trim());
  inOrder(out.facts, input);
  // A hora mudou para respeitar a ordem: olha de novo se já estava no caderno.
  for (const f of out.facts) if (f.type === 'did' && !f.known && f.at !== null) {
    const k = toldAlready(known, f);
    if (k && !out.facts.some((x) => x.type === 'did' && x.known?.key === k.key)) f.known = k;
  }
  placeJust(out.facts, just.marks, today, now);
  const seen = { facts: out.facts.filter((f) => f.type !== 'did' || f.moved || !isRef(refs, f, known)), plans: kept.filter((q) => q.time || !isRef(refs, q, known)) };
  // Sozinha, a frase não é só referência.
  const { facts, plans: rest } = seen.facts.length + seen.plans.length ? seen : { facts: out.facts, plans: kept };
  const plans = gather(rest);
  for (const q of plans) q.title = q.title.replace(/^(Pr[ao]) (?=[a-zà-ú]+$)/, (x) => `Ir ${x.toLowerCase()}`);
  timeThem(plans, pace);
  return { facts: facts.slice(0, 40), plans: plans.slice(0, 30) };
}

/** A que horas dormiu, quando só se sabe a que horas acordou: o costume, se fizer sentido; senão, 8 horas antes. */
export function fillSleep(f: { bed: number | null; wake: number | null; hours: number | null }, usual: readonly [number, number]): [number, number] {
  const wake = f.wake ?? (f.bed !== null && f.hours ? (f.bed + f.hours * 60) % 1440 : usual[1]);
  if (f.bed !== null) return [f.bed, wake];
  if (f.hours) return [(((wake - f.hours * 60) % 1440) + 1440) % 1440, wake];
  const slept = (wake - usual[0] + 1440) % 1440;
  return [slept >= 300 && slept <= 660 ? usual[0] : (wake - 480 + 1440) % 1440, wake];
}
