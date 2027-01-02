import { addDays, addMonths, weekday, type DateKey } from './dates';
import { plain } from './routeIcons';

/**
 * O ditador escreve sem vírgula, com "tipo", "né" e com a correção no meio: "amanhã às 3 não às 5".
 * Aqui a frase é arrumada antes de ser entendida. Rodar de novo não muda mais nada.
 */
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
/** Troca pela versão sem acento, mexendo no texto original. */
function swap(s: string, re: RegExp, by: (m: RegExpExecArray, s: string) => string | null): string {
  let from = 0;
  for (let i = 0; i < 20; i++) {
    const m = re.exec(flat(s).slice(from));
    if (!m) break;
    const at = from + m.index;
    const v = by(Object.assign([...m] as unknown as RegExpExecArray, { index: at, input: s }), s);
    if (v === null) {
      from = at + Math.max(1, m[0].length);
      continue;
    }
    s = s.slice(0, at) + v + s.slice(at + m[0].length);
    from = at + v.length;
  }
  return s;
}

const UNITS = ['um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const WORDS: Record<string, number> = Object.fromEntries([...UNITS.map((w, i) => [w, i + 1]), ['uma', 1], ['duas', 2], ['catorze', 14], ['vinte', 20], ['trinta', 30], ['quarenta', 40], ['cinquenta', 50], ['sessenta', 60], ['setenta', 70], ['oitenta', 80], ['noventa', 90], ['cem', 100], ['cento', 100], ['duzentos', 200], ['trezentos', 300], ['quatrocentos', 400], ['quinhentos', 500], ['seiscentos', 600], ['setecentos', 700], ['oitocentos', 800], ['novecentos', 900]]) as Record<string, number>;
const W = [...Object.keys(WORDS), 'mil'].sort((a, b) => b.length - a.length).join('|');
const MANY = `(?:${W})(?:(?: e | )(?:${W}))*`;
/** "mil e duzentos" → 1200. */
export function wordsToNumber(s: string): number {
  let total = 0;
  let part = 0;
  for (const w of plain(s).split(/[^a-z]+/).filter((x) => x && x !== 'e')) {
    if (w === 'mil') [total, part] = [total + (part || 1) * 1000, 0];
    else part += WORDS[w] ?? 0;
  }
  return total + part;
}

const HOURS: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const DAY = '(?:domingos?|segundas?|tercas?|quartas?|quintas?|sextas?|sabados?)(?:[- ]feiras?)?';
const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const dayIndex = (s: string) => DAYS.findIndex((d) => plain(s).trim().startsWith(d));
const PART = '(?: da (?:manha|tarde|noite|madrugada))?';
const CLOCK = `(?:(?:(?:as|pelas|la pelas) )(?:\\d{1,2}(?::\\d\\d|\\s?h(?:oras?)?(?:\\d\\d)?(?![a-z]))?(?: e (?:meia|\\d\\d))?|mei[oa][- ](?:dia|noite)(?: e meia)?)|\\d{1,2}(?::\\d\\d|\\s?h(?:\\d\\d)?(?![a-z]))|ao meio[- ]dia(?: e meia)?)${PART}`;
const WHEN = `(?:(?:n?[oa] |pr[ao] )?(?:${DAY}|depois de amanha|amanha|hoje|dia \\d{1,2}(?:/\\d{1,2})?)(?: que vem)?)`;
const OOPS = '(?:(?:nao|quer dizer|ou melhor|na verdade|alias|opa|pera(?: ai)?|perai|espera|errei|digo|desculpa|corrigindo)[\\s,.]+)+';

/** A última hora (ou o último dia) dito antes da correção dá lugar ao novo. */
function fixes(s: string): string {
  for (let i = 0; i < 4; i++) {
    const p = flat(s);
    const m = new RegExp(`[\\s,.]+${OOPS}(?:e |eh |era )?(${CLOCK}|\\d{1,2}(?=$|[,.]| da (?:manha|tarde|noite))${PART}|${WHEN})(?=$|[\\s,.!])`).exec(p);
    if (!m) return s;
    const said = m[1]!;
    const isDay = new RegExp(`^${WHEN}$`).test(said);
    const before = p.slice(0, m.index);
    const old = [...before.matchAll(new RegExp(`(?<![a-z0-9:/])${isDay ? WHEN : CLOCK}(?![a-z0-9])`, 'g'))].at(-1);
    if (!old) return s;
    const at = m.index + m[0].length - said.length;
    let now = s.slice(at, at + said.length);
    if (!isDay) {
      if (/^\d/.test(said)) now = `às ${now}`;
      const part = new RegExp(' da (?:manha|tarde|noite|madrugada)$').exec(old[0])?.[0];
      if (part && !/ da /.test(said)) now += s.slice(old.index + old[0].length - part.length, old.index + old[0].length);
    }
    s = `${s.slice(0, old.index)}${now}${s.slice(old.index + old[0].length, m.index)}${s.slice(at + said.length)}`;
  }
  return s;
}

/** Assuntos que se repetem toda semana quando a pessoa diz dois dias: "violão terça e quinta". */
const WEEKLY = /\b(?:aulas?|treinos?|treinar|academia|kumon|violao|piano|guitarra|bateria|futebol|futsal|handebol|capoeira|karate|crossfit|pilates|teatro|coral|catequese|volei|basquete|natacao|judo|jiu|danca|ballet|yoga|ingles|alemao|chines|espanhol|frances|terapia|ensaios?|curso|reforco|class)\b/;

function days(s: string): string {
  // "segunda quarta e sexta" → "segunda, quarta e sexta".
  s = swap(s, new RegExp(`(?<![a-z])${DAY}(?: ${DAY})+(?: e ${DAY})?(?![a-z])`), (m, all) => {
    const text = all.slice(m.index, m.index + m[0].length);
    const names = [...flat(text).matchAll(new RegExp(DAY, 'g'))].map((x) => text.slice(x.index, x.index + x[0].length));
    return names.length < 2 ? null : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
  });
  // Dois dias certos: toda semana, se é aula ou treino ou se foi dito no plural.
  const p = flat(s);
  const pair = new RegExp(`(?<![a-z])((?:n?[ao]s? )?${DAY})(?:,? e |, )((?:n?[ao]s? )?${DAY})(?![a-z])`).exec(p);
  if (pair) {
    const [before, after] = [p.slice(0, pair.index), p.slice(pair.index + pair[0].length)];
    const [d1, d2] = [pair[1]!, pair[2]!].map((d) => DAYS[dayIndex(d.replace(/^n?[ao]s? /, ''))]!);
    const lone = !/(?:tod[oa]s?(?: [oa]s)?|menos|exceto|de|,| e) $/.test(before) && !new RegExp(`^(?:,| e) (?:n?[ao]s? )?${DAY}`).test(after) && !new RegExp(`(?<![a-z])${DAY}(?![a-z])`).test(before + after);
    const many = /s(?:[- ]feiras)?$/.test(pair[1]!);
    // "Reunião terça e sexta às 6": sem ser aula ou treino, são dois compromissos.
    if (lone && d1 !== d2 && !many && !WEEKLY.test(p) && before.trim() && !/,| e |\b(?:ate|entre|viaj\w+|viagem|ferias)\b/.test(before + after)) return [pair[1]!.length, 0].map((_, i) => `${s.slice(0, pair.index)}${i ? s.slice(pair.index + pair[0].length - pair[2]!.length, pair.index + pair[0].length) : s.slice(pair.index, pair.index + pair[1]!.length)}${s.slice(pair.index + pair[0].length)}`).join('\n');
    if (lone && d1 !== d2 && (many || WEEKLY.test(p))) s = `${s.slice(0, pair.index)}toda ${d1} e ${d2}${s.slice(pair.index + pair[0].length)}`;
  }
  return s;
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "Na primeira segunda de fevereiro", "na última sexta do mês". */
function nthDay(nth: string, day: string, month: string, today: DateKey): DateKey {
  const w = dayIndex(day);
  const pick = (first: DateKey): DateKey => {
    if (nth.startsWith('ultim')) {
      const last = addDays(addMonths(first, 1), -1);
      return addDays(last, -((weekday(last) - w + 7) % 7));
    }
    return addDays(first, ((w - weekday(first) + 7) % 7) + 7 * ['prim', 'segu', 'terc', 'quar'].findIndex((x) => nth.startsWith(x)));
  };
  const now = `${today.slice(0, 7)}-01`;
  const i = MONTH_NAMES.findIndex((x) => month.startsWith(x));
  if (i >= 0) {
    const here = `${today.slice(0, 4)}-${String(i + 1).padStart(2, '0')}-01`;
    return pick(here) >= today ? pick(here) : pick(addMonths(here, 12));
  }
  if (/que vem|proximo/.test(month)) return pick(addMonths(now, 1));
  return pick(now) >= today ? pick(now) : pick(addMonths(now, 1));
}

const dm = (d: DateKey) => `${+d.slice(8)}/${+d.slice(5, 7)}`;

function dates(s: string, today: DateKey): string {
  // "dia vinte e oito".
  s = swap(s, new RegExp(`\\bdia (${MANY})(?![a-z])`), (m) => (wordsToNumber(m[1]!) <= 31 ? `dia ${wordsToNumber(m[1]!)}` : null));
  s = swap(s, /\b(?:d[oe] )?dia (\d{1,2}) (?:ao?|ate)(?: o)? dia (\d{1,2})(?!\d)/, (m) => `dia ${m[1]} a ${m[2]}`);
  s = swap(s, new RegExp(`(?<![a-z])(?:n?[ao] |todo |toda )?(primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|ultim[ao]) (${DAY}) d[eo] ((?:${MONTH_NAMES.join('|')})|mes que vem|proximo mes|mes)(?![a-z])`), (m) => `dia ${dm(nthDay(m[1]!, m[2]!, m[3]!, today))}`);
  // "mês que vem dia 10", "dia 10 do mês que vem".
  const month = +addMonths(`${today.slice(0, 7)}-01`, 1).slice(5, 7);
  s = swap(s, /\b(?:no )?(?:mes que vem|proximo mes),? (?:no )?dia (\d{1,2})(?![\d/])/, (m) => `dia ${m[1]}/${month}`);
  s = swap(s, /\bdia (\d{1,2}) (?:do|no) (?:mes que vem|proximo mes)\b/, (m) => `dia ${m[1]}/${month}`);
  // "semana que vem … na terça": a terça da outra semana.
  const next = /\b(?:n?[ad]a |a )?(?:semana que vem|proxima semana)\b,?/;
  if (next.test(flat(s)) && new RegExp(`(?<![a-z])${DAY}(?![a-z])`).test(flat(s))) {
    const monday = addDays(today, (8 - weekday(today)) % 7 || 7);
    s = swap(s, next, () => '').replace(/\s+/g, ' ');
    s = swap(s, new RegExp(`(?<![a-z])(?:n?[ao] )?(${DAY})(?![a-z])`), (m) => {
      const i = dayIndex(m[1]!);
      return `dia ${dm(addDays(monday, (i + 6) % 7))}`;
    });
  }
  return s;
}

function hours(s: string): string {
  s = swap(s, /\bao (?=meio[- ]dia\b)/, () => 'às ');
  // "às oito" com crase é sempre hora; "oito e vinte" fica para quem lê os minutos.
  for (const [w, n] of Object.entries(HOURS)) s = s.replace(new RegExp(`([Àà]s )${w === 'tres' ? 'tr[êe]s' : w}(?![a-zà-ú]| e (?:cinco|dez|quinze|vinte|trinta|quarenta|cinquenta))`, 'gi'), `$1${n}`);
  // Acordar é de manhã, dormir é de noite. Com a hora na frente também: "amanhã às 6 tenho que acordar".
  s = swap(s, /\b((?:as|pelas|umas) (\d{1,2})(?::\d\d|\s?h(?:\d\d)?(?![a-z])| horas?)?(?: e meia)?)(?= (?:(?:eu|vou|quero|preciso|tenho que|ja) )*(acordar|levantar|despertar|dormir|deitar)\b)/, (m, all) => {
    const h = Number(m[2]);
    const said = all.slice(m.index, m.index + m[1]!.length);
    return /^[dal]/.test(m[3]!) && !/^(?:dormir|deitar)$/.test(m[3]!) ? (h >= 3 && h <= 11 ? `${said} da manhã` : null) : h >= 7 && h <= 11 ? `${said} da noite` : null;
  });
  s = swap(s, /\b(acordar|levantar|despertar|me acorda|despertador|alarme)\b((?:(?!\b(?:e|depois|dormir)\b|\bas \d)[^,.;]){0,40}?) ((?:as|pelas|la pelas|umas) )(\d{1,2})((?::\d\d|\s?h(?:oras?)?(?:\d\d)?(?![a-z]))?)( e meia)?(?![\d:]|\s?h\b| e meia| da )/, (m, all) => {
    const h = Number(m[4]);
    return h >= 3 && h <= 11 ? `${all.slice(m.index, m.index + m[0].length)} da manhã` : null;
  });
  s = swap(s, /\b(dormir|deitar|para a cama|pra cama)\b((?:(?!\b(?:e|depois|acordar)\b|\bas \d)[^,.;]){0,40}?) ((?:as|pelas|la pelas|umas) )(\d{1,2})((?::\d\d|\s?h(?:oras?)?(?:\d\d)?(?![a-z]))?)( e meia)?(?![\d:]|\s?h\b| e meia| da )/, (m, all) => {
    const h = Number(m[4]);
    const said = all.slice(m.index, m.index + m[0].length);
    if (h === 12) return m[6] || m[5] ? null : said.replace(/(?:às|as|pelas|umas) 12$/i, 'à meia-noite');
    return h >= 7 && h <= 11 ? `${said} da noite` : h >= 1 && h <= 4 ? `${said} da madrugada` : null;
  });
  return s;
}

/** Uma frase que são várias, com a hora ou o dia de cada uma. */
function several(s: string): string {
  const p = flat(s);
  // "Levar o cachorro para passear às 5 e às 9 da noite".
  const twice = new RegExp(`^(.{4,}?) ((?:as) \\d{1,2}(?::\\d\\d|h\\d{0,2})?(?: e meia)?${PART}) e (as \\d{1,2}(?::\\d\\d|h\\d{0,2})?(?: e meia)?${PART})$`).exec(p);
  if (twice && !/\b(?:das|entre|de)$/.test(twice[1]!)) {
    const b = s.slice(p.length - twice[3]!.length);
    return `${s.slice(0, p.length - twice[3]!.length - 3)}\n${s.slice(0, twice[1]!.length)} ${b}`;
  }
  // "Prova de matemática prova de português e prova de ciências sexta".
  const same = new RegExp(`^((prova|trabalho|dever|aula|licao|recuperacao)s? de (?:[a-z]+)(?:(?:,| e)? \\2 de [a-z]+)+)((?: .*)?)$`).exec(p);
  if (same) {
    const head = s.slice(0, same[1]!.length);
    const parts = flat(head).split(new RegExp(`(?:,| e)? (?=${same[2]} de )`));
    let at = 0;
    return parts
      .map((x) => {
        at = flat(head).indexOf(x, at);
        const own = head.slice(at, at + x.length);
        at += x.length;
        return `${own}${s.slice(same[1]!.length)}`;
      })
      .join('\n');
  }
  // "Três provas: matemática segunda português terça e ciências quinta".
  const exams = new RegExp(`^(?:.*?)\\b(?:\\d+|${W}) (prova|trabalho)s\\b[:,]? ((?:[a-z]+ (?:n?[ao] )?(?:${DAY}|dia \\d{1,2}/\\d{1,2})(?:,? e |, | |$)){2,})$`).exec(p);
  if (exams) {
    const from = p.length - exams[2]!.length;
    return [...exams[2]!.matchAll(new RegExp(`([a-z]+) ((?:n?[ao] )?(?:${DAY}|dia \\d{1,2}/\\d{1,2}))`, 'g'))].map((m) => `${exams[1] === 'prova' ? 'Prova' : 'Trabalho'} de ${s.slice(from + m.index, from + m.index + m[0].length)}`).join('\n');
  }
  return s;
}

/** Uma anotação, uma frase do dia ou uma lista fica exatamente como foi dita. */
const AS_SAID = /^\s*(?:anot|nota\b|nova nota|frase\b|ideia\b|(?:tive )?uma ideia|lista\b|take a note|note\b)/;

function clean(line: string, today: DateKey): string {
  if (!line.trim() || AS_SAID.test(flat(line))) return line;
  let s = line.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 6; i++) s = s.replace(/^(?:(?:ent[ãa]o|a[íi]|da[íi]|tipo|ah+|olha|bom(?! dia)|cara|mano|n[ée]|[ée] que|sabe)[\s,]+(?!\d)|(?:eu )?(?:(?:me )?lembrei(?: que)?|esqueci que)[\s,]+(?=(?:eu )?(?:tenho|preciso|tem|vou)\b))/i, '');
  for (let i = 0; i < 4; i++) s = s.replace(/[\s,]+(?:n[ée]|sabe|t[áa] bom|(?<!\b(?:que|n[ãa]o|quem|ele|ela|eu)[\s,]+)viu|beleza|t[áa] ligado|entendeu|por favor)[\s.!?]*$/i, '');
  s = s
    .replace(/(?<!\b(?:o|um|esse|este|algum|que|de|do|seu|meu))[\s,]+tipo(?=\s+(?:eu|que|assim|amanh[ãa]|hoje|um|uma|o|a)\b|,)/gi, '')
    .replace(/\b(?:eu )?vou ter que (?=[a-zà-ú]+r\b)/gi, 'tenho que ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^(?:ser[áa] que )?(?:d[áa]|daria|posso|pode|d[áa] pra) (?:pra |para )?(?:eu )?(?=(?:marcar|colocar|adicionar|ir|fazer)\b)/i, '').replace(/^ser[áa] que (?=(?:marcar|colocar)\b)/i, '');
  s = s.replace(/^(marc\S*|coloca\S*|bota\S*|p[õo]e|adiciona\S*) a[íi]\s+/i, '$1 ').replace(/\bdaqui a pouco\b/i, 'hoje').replace(/\b(?:n[ãa]o (?:posso )?esque(?:cer|[çc]a)|n[ãa]o me deixa esquecer) (?:de |que )/i, '');
  // "Pras 9" é "para as 9"; "às 5 e 40" é 5:40.
  s = swap(s, /\bpras (?=\d|uma\b|duas\b|[a-z]+ (?:da|e meia)\b)/, () => 'para as ');
  s = swap(s, /\b(as|pelas) (\d{1,2}) e ([0-5]\d)(?![\d:h]| (?:e (?:\d|meia)|min))/, (m, all) => `${all.slice(m.index, m.index + m[1]!.length)} ${m[2]}:${m[3]}`);
  s = swap(s, /\bdia primeiro\b/, () => 'dia 1');
  s = swap(s, /\bmudou(?: de (?:horario|hora|dia))?,? (?:e )?agora (?:e|vai ser|sera)\b/, () => 'mudou para');
  s = swap(s, /^(marc[a-z]*|combin[a-z]*) com (?=[oa]s? |meu|minha|[a-z]+ )/, (m) => `${m[1]} encontro com `);
  // "Empurra a academia uma hora pra frente", "puxa o dentista pra mais cedo uma hora".
  if (/^(?:empurr|pux|jog|pass|mud|adi|atras|antecip)\w* .*\b(?:\d+|uma?|duas|meia|dois) ?(?:min|h|hora|dia)/.test(flat(s))) {
    const early = /\b(?:pra|para) (?:a )?(?:tras|mais cedo)\b/;
    const late = /\b(?:pra|para) (?:a )?(?:frente|mais tarde)\b/;
    const way = early.test(flat(s)) ? 'antecipa' : late.test(flat(s)) ? 'adia' : null;
    if (way) s = swap(swap(s, early.test(flat(s)) ? early : late, () => ''), /^\w+/, () => way).replace(/\s+/g, ' ').trim();
  }
  if (/\b(?:foco|focar|timer|pomodoro)\b/.test(flat(s))) s = swap(s, /\b(meia hora|uma hora e meia|uma hora|duas horas)\b/, (m) => ({ 'meia hora': '30 minutos', 'uma hora e meia': '90 minutos', 'uma hora': '60 minutos' })[m[1]!] ?? '120 minutos');
  s = swap(s, /\btoda (manha|tarde|noite)\b/, (m, all) => `todo dia de ${all.slice(m.index + 5, m.index + m[0].length)}`);
  // "Cochilei uma hora" é quanto tempo; "3 a 1" num jogo é placar.
  s = swap(s, /\b([a-z]{3,}ei|dormi|li|corri) uma hora(?! da)\b/, (m, all) => `${all.slice(m.index, m.index + m[1]!.length)} por 1 hora`);
  if (/\b(?:jogo|jogos|partida|ganh\w+|perd\w+|empat\w+|venc\w+|placar)\b/.test(flat(s))) s = swap(s, /(?<!\b(?:as|das|dia|ate) )\b(?:de |por )?(\d{1,2}) (?:a|x) (\d{1,2})(?![\d:h/]| da | de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b)/, (m) => `${m[1]}×${m[2]}`);
  // Jeitos de perguntar e de pedir que são o mesmo pedido.
  s = swap(s, /\b(todo dia \d{1,2}) e (?=[a-z]{4,} )/, (m) => `${m[1]}\n`);
  s = swap(s, /^a que (?=horas?\b)/, () => 'que ');
  s = swap(s, /^(quando|que dia|que horas) que (?=e\b|vai|tem|tenho)/, (m) => `${m[1]} `);
  s = swap(s, /^(?:eu )?tenho (.+) que (dia|horas?)\??$/, (m, all) => `que ${m[2]} eu tenho ${all.slice(m.index + m[0].indexOf(m[1]!), m.index + m[0].indexOf(m[1]!) + m[1]!.length)}`);
  s = swap(s, /^(?:eu )?(?:queria|gostaria de|quero) (?:marcar|agendar|adicionar) (?:uma? )?/, () => '');
  s = swap(s, /^(?:marc|coloc|bot|deix)[a-z]* (?:[oa] )?(.+) como (?:entregue|feit[oa]|concluid[oa]|pront[oa]|complet[oa]|terminad[oa])$/, (m, all) => { const at = all.length - m[0].length + m[0].lastIndexOf(m[1]! + ' como'); return `terminei a tarefa de ${all.slice(at, at + m[1]!.length)}`; });
  s = swap(s, new RegExp(`^((?:n[ao] )?(?:${DAY}|hoje|amanha)) nao (?:vai ter|vou ter|tem|tenho|teremos) (.+)$`), (m, all) => `não tem ${all.slice(all.length - m[2]!.length)} ${all.slice(m.index, m.index + m[1]!.length)}`);
  s = swap(s, new RegExp(`\\b(?:toda? )?(${DAY}) sim,? (?:e )?(?:outra |outro |\\1 )?(?:\\1 )?nao\\b`), (m) => `toda ${m[1]} a cada 2 semanas`);
  s = swap(s, new RegExp(`\\bna outra (${DAY})\\b`), (m) => `semana que vem ${m[1]}`);
  s = swap(s, /\b(acordar|levantar|despertar|despertador|alarme) (?:pr?as? |para )?(\d{1,2})(?: horas?(?=$|,| amanha| hoje))?(?=(?: e (?:meia|\d\d))?(?: amanha| hoje| da |$)|:\d\d|h)/, (m) => `${m[1]} às ${m[2]}`);
  s = swap(s, /\b(as) (\d{1,2}) e ([0-5]\d)(?=$| (?:amanha|hoje))/, (m) => `às ${m[2]}:${m[3]}`);
  s = swap(s, new RegExp(`^me (?:avis|lembr)[a-z]* ((?:(?:amanha|hoje|${DAY}) )?as \\d{1,2}(?::\\d\\d|h\\d{0,2})?(?: e meia)?(?: da (?:manha|tarde|noite))?) (?:pra|para|de|que) (.+)$`), (m, all) => `${all.slice(all.length - m[2]!.length)} ${all.slice(all.length - m[2]!.length - m[0].slice(0, -m[2]!.length).length + m[0].indexOf(m[1]!), all.length - m[2]!.length - m[0].slice(0, -m[2]!.length).length + m[0].indexOf(m[1]!) + m[1]!.length)}`);
  // "Amanhã de manhã tenho X às 9 e de tarde Y às 3": a parte do dia vai para junto da hora.
  if (new RegExp(`^(?:amanha|hoje|(?:n[ao] )?${DAY}) de (?:manha|tarde|noite) .* as \\d`).test(flat(s)) && !/\b(?:fui|fiz|li|dormi|comi|[a-z]{2,}ei)\b/.test(flat(s)))
    s = swap(s, /(?:^| )(?:de|a) (manha|tarde|noite) ((?:(?! (?:de|a) (?:manha|tarde|noite) ).)*? as \d{1,2}(?::\d\d|h\d{0,2})?(?: e meia)?)(?! da |[\d:])/, (m, all) => ` ${all.slice(m.index + m[0].length - m[2]!.length, m.index + m[0].length)} da ${m[1] === 'manha' ? 'manhã' : m[1]}`);
  s = hours(s);
  s = fixes(s);
  s = dates(s, today);
  s = days(s);
  s = swap(s, /\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) (?=(?:capitulos?|paginas?|litros?|copos?)\b)/, (m) => `${WORDS[m[1]!]} `);
  s = swap(s, new RegExp(`\\b(gastei|paguei|recebi|ganhei|custou|vendi por) (${MANY})(?= (?:no|na|nos|nas|em|com|pra|para|de|do|da|reais|conto|pila)\\b|$)`), (m) => `${m[1]} ${wordsToNumber(m[2]!)}`);
  return s.split('\n').map((l) => several(l.replace(/\s+/g, ' ').trim())).join('\n');
}

export const tidyHeard = (input: string, today: DateKey): string => input.split('\n').map((l) => clean(l, today)).join('\n');
