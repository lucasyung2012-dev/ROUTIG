import { addDays, weekday, type DateKey } from './dates';
import { iconFor, plain, type RouteIcon } from './routeIcons';
import { readMoods, saysMood, type MoodId } from './moods';
import { splitDates } from './manyDates';
import { parseMoney, type QuickMoney } from './quickMoney';
import { parseQuick, type QuickItem } from './quickParse';

/**
 * Entende o dia contado de uma vez: "acordei meio-dia, almocei às 14h, agora quero ler e depois tocar violão".
 * O que já passou vira anotação do caderno; o que falta vira plano para a rota, na ordem em que foi dito.
 */
export type DayFact =
  | { type: 'sleep'; date: DateKey; bed: number | null; wake: number | null; hours: number | null }
  | { type: 'screen'; date: DateKey; hours: number }
  | { type: 'mood'; date: DateKey; moods: MoodId[]; text: string }
  | { type: 'money'; date: DateKey; money: QuickMoney }
  | { type: 'did'; date: DateKey; title: string; icon: RouteIcon; at: number | null; approx: boolean; minutes: number; chapters: number | null; upTo: number | null };

export interface DayTalk {
  facts: DayFact[];
  plans: QuickItem[];
}

const DID =
  /^(?:fiz|fui|li|vi|comi|bebi|corri|escrevi|dormi|sai|assisti|tive|estive|aprendi|resolvi|consegui|conheci|recebi|subi|abri|perdi|desci|sofri|tirei|comprei|virei|entrei|parei|esperei|encontrei|melhorei|demorei|preparei|adorei|paguei|did|went|woke|slept|played|studied|worked|watched|spent|finished|started|practiced|trained|[a-z]{2,}[^raeio\s]ei)$/;
const NOT_DID = new Set(['sei', 'lei', 'rei', 'hei']);
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
/** O verbo no passado aparece logo no começo do pedaço. */
const isPast = (s: string) => words(s).slice(0, 5).some((w) => DID.test(w) && !NOT_DID.has(w));

const WANT = /^(?:(?:eu|ja|tambem|so) )*(?:quero|vou|preciso|pretendo|espero|queria|falta|tenho que|tenho de|gostaria de|i want to|i will|i need to|going to)\b(?: (?:comecar a|so))?/;
const INF = '[a-z]+(?:ar|er|ir)';
const isInf = (s: string) => new RegExp(`^(?:ler|ir|ver|${INF})\\b`).test(plain(s).trim());
const FILL = /^(?:[\s,.;:-]+|(?:e|ai|dai|entao|tipo|ne|hoje|eu|sei la|mais tarde|logo|then|and|today|so)(?=[\s,]|$))/;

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
  `[.;!]\\s+|,\\s+|\\s+(?=(?:e )?(?:ai|dai|entao|em seguida|por ultimo|agora|depois(?! d[aeo]s? ))(?:[\\s,]|$))|\\s+e\\s+(?=(?:eu |ja )?(?:(?:ler|ir|ver|${INF})\\b|(?:[a-z]+ei|fiz|fui|li|vi|comi|corri|dormi|sai)\\b))|\\s+(?:and )?then\\s+|\\s+and\\s+(?=i )`,
);
function clauses(s: string): string[] {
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

/* ---------- Horas ---------- */

const NUM: Record<string, string> = { uma: '1', duas: '2', tres: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9', dez: '10', onze: '11', doze: '12' };
/** Números falados e meio-dia/meia-noite viram algarismos. */
const digits = (s: string) =>
  flat(s)
    .replace(/\bmeio[- ]dia(?: e meia)?/g, (m) => (/meia/.test(m) ? '12:30 da tarde' : '12:00 da tarde'))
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
const wakeAt = (s: string) => clockAt(s, (h) => (h >= 1 && h <= 4 ? h + 12 : h));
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
const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

function pastFact(raw: string, date: DateKey, today: DateKey): DayFact | null {
  const p = digits(raw);
  const moods = /\b(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta|esteve|was)\b/.test(p) ? readMoods(raw) : saysMood(raw);
  if (moods.length) return { type: 'mood', date, moods, text: capital(raw.trim()) };
  if (/\b(?:celular|telefone|tela|phone|screen)\b/.test(p) && !/\b(?:sem|menos)\b/.test(p)) {
    const min = span(p);
    if (min !== null && min <= 1440) return { type: 'screen', date, hours: min / 60 };
  }
  if (/\b(?:acordei|levantei|woke)\b/.test(p)) return { type: 'sleep', date, bed: null, wake: wakeAt(p), hours: null };
  if (/\b(?:dormi|fui dormir|deitei|slept|went to bed)\b/.test(p)) {
    const two = /\bda?s? ?(.+?) (?:as|ate) (.+)$/.exec(p.replace(/.*?\b(?:dormi|dormir|deitei|slept)\b/, ''));
    if (two && /\d/.test(two[1]!) && /\d/.test(two[2]!)) return { type: 'sleep', date, bed: bedAt(two[1]!), wake: wakeAt(two[2]!), hours: null };
    const long = span(p);
    if (!/\b(?:as|at|pelas|umas|volta)\b/.test(p) && !/ da (?:manha|tarde|noite|madrugada)/.test(p) && long !== null && long >= 60 && long <= 14 * 60) return { type: 'sleep', date, bed: null, wake: null, hours: long / 60 };
    return { type: 'sleep', date, bed: bedAt(p), wake: null, hours: null };
  }
  if (/\b(?:gastei|paguei|ganhei|recebi|comprei)\b/.test(p)) {
    const money = parseMoney(raw);
    if (money) return { type: 'money', date, money };
  }

  let text = raw;
  const upTo = /\b(?:ate )?(?:o )?capitulo (\d{1,3})\b/.exec(flat(raw));
  const count = /\b(\d{1,3}) capitulos?\b/.exec(flat(raw));
  const meal = MEALS.find(([re]) => re.test(flat(text)));
  if (meal) {
    const m = meal[0].exec(flat(text))!;
    text = `${text.slice(0, m.index)}${meal[1]}${text.slice(m.index + m[0].length)}`;
  } else
    // "Toquei 1 hora" é quanto tempo, não a que horas.
    text = text.replace(/(^|\s)(às|as|das|até|ate|pelas|umas|uns|por|durante|e)?(\s?)(\d)(\s?h(?:oras?)?)(?![a-z])/gi, (all, a: string, before: string | undefined, _s: string, n: string, h: string) => (before ? all : `${a}por ${n}${h}`));
  const long = /\bpor \d|\bdurante \d|\d\s?min|meia hora/.test(flat(text)) || /\bdas? .*\d.*\b(?:as|ate)\b.*\d/.test(flat(text));
  // "3 capítulos" e "capítulo 5" ficam no texto, fora da leitura de números.
  const cap = /\b(?:\d{1,3} capitulos?|capitulo \d{1,3})\b/.exec(flat(text));
  const kept = cap ? text.slice(cap.index, cap.index + cap[0].length) : '';
  const q = parseQuick(cap ? `${text.slice(0, cap.index)}qqcap${text.slice(cap.index + cap[0].length)}` : text, today);
  if (!q) return null;
  return { type: 'did', date, title: capital(q.title.replace(/qqcap/i, kept)), icon: iconFor(text), at: q.time ? +q.time.slice(0, 2) * 60 + +q.time.slice(3) : null, approx: q.approx, minutes: long ? q.durationMin : 0, chapters: count ? Number(count[1]) : null, upTo: upTo ? Number(upTo[1]) : null };
}
const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Só uma hora ("mais ou menos 2h30"): completa o pedaço de antes. */
const ONLY_TIME = /^(?:(?:mais ou menos|por volta d[aeo]s?|umas|uns|la pelas|as|das|cerca de|aproximadamente|da|e|meia|manha|tarde|noite|horas?|h|ate|\d{1,2}(?::\d\d)?|\d{1,2}h\d{0,2})(?:\s+|$))+$/;

/**
 * Uma linha. Devolve null quando não é um dia contado: aí vale a leitura de sempre.
 * `date` é o dia da folha; num dia que já passou, tudo o que for dito é passado.
 */
export function parseTalk(line: string, today: DateKey, date: DateKey = today): DayTalk | null {
  const parts = clauses(line);
  const over = date < today;
  const starts = plain(bare(line));
  const chain = (flat(line).match(/\bdepois\b(?! d[aeo]s? )/g) ?? []).length > 0 && parts.length > 1;
  const single = /^(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)\b/.test(plain(line).trim());
  const feels = parts.some((c) => saysMood(c).length > 0);
  if (!over && !parts.some((c) => isPast(bare(c))) && !single && !feels && !(/^agora\b/.test(starts) && parts.length > 0) && !chain) return null;

  const out: DayTalk = { facts: [], plans: [] };
  let past = over;
  let day = date;
  let planDate: DateKey | null = null;
  for (const raw of parts) {
    let c = raw;
    const low = plain(c);
    // "Tô cansado, mas feliz": é uma coisa só.
    const felt = out.facts.at(-1);
    if (felt?.type === 'mood' && past && /^(?:mas|porem|e|but|and) /.test(low) && readMoods(c).length && !isPast(bare(c.replace(/^\S+\s+/, '').split(/\b(?:porque|pq|because)\b/i)[0]!))) {
      felt.text = `${felt.text}, ${c}`;
      felt.moods = [...new Set([...felt.moods, ...readMoods(c)])].slice(0, 2);
      continue;
    }
    if (/\banteontem\b/.test(low)) day = addDays(today, -2);
    else if (/\bontem\b|\byesterday\b/.test(low)) day = addDays(today, -1);
    else if (/\bhoje\b/.test(low) && !over) day = today;
    c = bare(cut(c, /\b(?:ante)?ontem\b(?: a noite| de manha| a tarde)?|\byesterday\b/));
    const now = /^agora\b/.test(plain(c));
    if (now) c = bare(c.slice(5));
    c = bare(cut(c, /^(?:em seguida|por ultimo|depois(?! d[aeo]s? )(?: disso)?)\b/));
    if (/^(?:hoje )?(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)/.test(plain(raw).trim())) c = raw.trim();
    if (!c || !/[a-zà-ú0-9]/i.test(c)) {
      if (now && !over) past = false;
      continue;
    }
    const did = saysMood(c).length > 0 || isPast(c) || /^(?:hoje )?(?:o |meu )?(?:dia|hoje) (?:foi|ta|esta)/.test(plain(c));
    if (ONLY_TIME.test(`${flat(c)} `.replace(/\bmeio[- ]dia\b/, '12h'))) {
      const last = out.facts.at(-1);
      if (past && last?.type === 'did' && last.at === null) {
        const q = parseQuick(`x ${/\d$/.test(c) ? `${c}h` : c}`, today);
        if (q?.time) Object.assign(last, { at: +q.time.slice(0, 2) * 60 + +q.time.slice(3), approx: q.approx });
      }
      continue;
    }
    if (!over) past = did ? true : now || WANT.test(plain(c)) || isInf(c) ? false : past;
    if (past) {
      // "No domingo fui ao cinema": o domingo que passou.
      let at = day;
      if (!over) {
        const w = DAYS.findIndex((d) => new RegExp(`\\b(?:no|na) ${d}(?:-feira)?\\b`).test(plain(c)));
        if (w >= 0) {
          at = addDays(today, -((weekday(today) - w + 7) % 7 || 7));
          c = cut(c, new RegExp(`\\b(?:no|na) ${DAYS[w]}(?:-feira)?\\b`));
        }
      }
      const f = pastFact(c, at, today);
      if (!f) continue;
      const before = f.type === 'sleep' ? out.facts.find((x) => x.type === 'sleep' && x.date === f.date) : undefined;
      // "Fui dormir às 3 e acordei meio-dia" é um sono só.
      if (before?.type === 'sleep' && f.type === 'sleep') Object.assign(before, { bed: f.bed ?? before.bed, wake: f.wake ?? before.wake, hours: f.hours ?? before.hours });
      else out.facts.push(f);
      continue;
    }
    c = bare(cut(c, WANT));
    const q = c ? parseQuick(c, today) : null;
    if (!q) continue;
    const goal = q.kind === 'goal' && (q.perWeek !== null || q.chapters !== null || !!q.untilSeason || /\b(?:objetivo|meta|goal)\b/.test(plain(c)));
    if (q.hasDate) planDate = q.date;
    out.plans.push({ ...q, kind: q.kind === 'goal' && !goal ? 'task' : q.kind, ...(q.hasDate || goal || !planDate ? {} : { date: planDate, endDate: planDate, hasDate: true }), ...(goal || q.kind === 'span' ? {} : { queue: true }) });
  }
  return out.facts.length || out.plans.length ? out : null;
}

/** Tudo o que foi escrito no "+": cada linha é um dia contado ou uma coisa só. */
export function parseAll(input: string, today: DateKey, date: DateKey = today): DayTalk {
  const out: DayTalk = { facts: [], plans: [] };
  for (const l of input.split(/\n+/)) {
    if (!l.trim()) continue;
    // Várias datas de uma vez viram várias coisas, cada uma no seu dia.
    const many = date < today || clauses(l).some((c) => isPast(bare(c))) ? null : splitDates(l);
    if (many) {
      out.plans.push(...many.map((s) => parseQuick(s, today)).filter((q): q is QuickItem => !!q));
      continue;
    }
    const talk = parseTalk(l, today, date);
    if (talk) {
      out.facts.push(...talk.facts);
      out.plans.push(...talk.plans);
    } else for (const s of l.split(';')) {
      const q = parseQuick(s, today);
      if (q) out.plans.push(q);
    }
  }
  return { facts: out.facts.slice(0, 40), plans: out.plans.slice(0, 30) };
}

/** A que horas dormiu, quando só se sabe a que horas acordou: o costume, se fizer sentido; senão, 8 horas antes. */
export function fillSleep(f: { bed: number | null; wake: number | null; hours: number | null }, usual: readonly [number, number]): [number, number] {
  const wake = f.wake ?? (f.bed !== null && f.hours ? (f.bed + f.hours * 60) % 1440 : usual[1]);
  if (f.bed !== null) return [f.bed, wake];
  if (f.hours) return [(((wake - f.hours * 60) % 1440) + 1440) % 1440, wake];
  const slept = (wake - usual[0] + 1440) % 1440;
  return [slept >= 300 && slept <= 660 ? usual[0] : (wake - 480 + 1440) % 1440, wake];
}
