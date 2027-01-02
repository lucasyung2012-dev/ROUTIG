import { addDays, addMonths, isDateKey, weekday, type DateKey } from './dates';
import { holidayOf, type HolidayId } from './dayKind';
import { DAY, GOES } from './sayTime';
import { flat, swap } from './swap';

/*
 * Jeitos de dizer o DIA. Cada regra troca um jeito de falar pelo jeito que o resto do "+" já lê:
 * "dia 20/4", "toda terça", "de 20/4 a 2/5". Roda antes de tudo (ver `sayWhen.ts`); rodar de novo não muda nada.
 */
const WD = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const W = `(?:${WD.join('|')})(?:[- ]feira)?`;
const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const M = MONTHS.join('|');
const UNIT = ['um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
const DAYS: Record<string, number> = { primeiro: 1, catorze: 14, trinta: 30, 'trinta e um': 31, ...Object.fromEntries(UNIT.map((w, i) => [w, i + 1])), ...Object.fromEntries(UNIT.slice(0, 9).map((w, i) => [`vinte e ${w}`, 21 + i])) };
/** O dia do mês por extenso, do mais comprido para o mais curto. */
const DW = Object.keys(DAYS).sort((a, b) => b.length - a.length).join('|');
const TRIP = /\b(?:viag\w+|viaj\w+|acamp\w*|excurs\w+|ferias|retiro|passeio|praia|sitio|hotel|pousada|resort|hostel|chale|airbnb)\b/;
/** Aulas e treinos: dois ou mais dias ditos são de toda semana. */
const WEEKLY = /\b(?:aulas?|treinos?|treinar|academia|kumon|violao|piano|guitarra|bateria|futebol|futsal|natacao|volei|basquete|judo|danca|ballet|yoga|ingles|alemao|espanhol|frances|terapia|ensaios?|curso|reforco|escola|trabalho)\b/;
/** "Jogos da escola" e "campeonato de futebol" acontecem uma vez só, mesmo falando de escola e de futebol. */
const weekly = (p: string) => WEEKLY.test(p) && !/\b(?:jogos|campeonato|torneio|olimpiadas?|copa|visita|semana|feira|congresso|provas)\b/.test(p);
/** O que se faz um pouco por dia. */
const DAILY = /(?:^|\b(?:vou|quero|preciso) )(?:estudar|treinar|ler|tocar|praticar|correr|revisar|tomar|beber|fazer|arrumar|lavar|limpar)\b/;

const dm = (d: DateKey) => `${+d.slice(8)}/${+d.slice(5, 7)}`;
const key = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const lastOf = (first: DateKey) => addDays(addMonths(first, 1), -1);
const wdOf = (w: string) => WD.findIndex((x) => w.startsWith(x));
/** "Dia 20/3", com o ano só quando não é a próxima vez que esse dia chega. */
function dated(d: DateKey, today: DateKey): string {
  const md = d.slice(4);
  const y = +today.slice(0, 4);
  return `dia ${dm(d)}${[y, y + 1].map((n) => `${n}${md}`).find((k) => isDateKey(k) && k >= today) === d ? '' : `/${d.slice(0, 4)}`}`;
}
/** O primeiro dia do mês dito, daqui para a frente. */
const monthFirst = (name: string, today: DateKey, year?: number): DateKey => {
  const m = MONTHS.indexOf(name) + 1;
  const y = +today.slice(0, 4);
  return key(year ?? (m >= +today.slice(5, 7) ? y : y + 1), m, 1);
};

/* ---------- Feriados e datas comemorativas ---------- */

/** O nome falado e o feriado de `dayKind.ts`; o resto é dia fixo ou "o segundo domingo de maio". */
const FEAST: Array<[string, HolidayId | string]> = [
  ['(?:(?:domingo de )?pascoa)', 'easter'],
  ['(?:sexta(?:[- ]feira)? (?:santa|da paixao)|paixao de cristo)', 'goodFriday'],
  ['(?:quarta(?:[- ]feira)? de cinzas)', 'ashes'],
  ['segunda(?:[- ]feira)? de carnaval', 'carnival-1'],
  ['(?:terca(?:[- ]feira)? de )?carnaval', 'carnival'],
  ['(?:dia de )?corpus christi', 'corpus'],
  ['(?:dia de )?tiradentes', 'tiradentes'],
  ['dia d[oe] trabalho|dia do trabalhador', 'labour'],
  ['(?:dia da )?independencia(?: do brasil)?|(?:sete|7) de setembro', 'independence'],
  ['(?:dia de )?(?:nossa senhora )?aparecida', 'aparecida'],
  ['dia das criancas', 'aparecida'],
  ['(?:dia de )?finados', 'souls'],
  ['(?:dia da )?proclamacao da republica', 'republic'],
  ['(?:dia da )?consciencia negra', 'black'],
  ['(?:dia de )?ano[- ]novo', 'newYear'],
  ['virada(?: d[oe] ano)?|reveillon|vespera d[eo] (?:ano[- ]novo|reveillon)', 'nyEve'],
  ['dia das maes', '05:2'],
  ['dia dos pais', '08:2'],
  ['dia dos namorados', '06-12'],
  ['dia da mulher', '03-08'],
  ['(?:dia de )?sao joao', '06-24'],
  ['dia do estudante', '08-11'],
  ['dia do professor|dia dos professores', '10-15'],
  ['halloween|dia das bruxas', '10-31'],
];
function feastDate(id: string, today: DateKey): DateKey | null {
  const y = +today.slice(0, 4);
  const sunday = /^(\d\d):(\d)$/.exec(id);
  if (sunday) return [y, y + 1].map((n) => key(n, +sunday[1]!, 1)).map((f) => addDays(f, ((7 - weekday(f)) % 7) + 7 * (+sunday[2]! - 1))).find((d) => d >= today) ?? null;
  if (/^\d/.test(id)) return [y, y + 1].map((n) => `${n}-${id}`).find((d) => d >= today) ?? null;
  const [name, back] = id.split('-');
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, i);
    // O carnaval são vários dias: o dia dele é a terça.
    if (holidayOf(d) === name && (name !== 'carnival' || holidayOf(addDays(d, 1)) !== name)) return back ? addDays(d, -1) : d;
  }
  return null;
}
/** "No dia das mães", "na Páscoa": é quando. "Almoço de Páscoa" e "festa junina" são nomes. O Natal fica com `quickParse`. */
function feasts(s: string, today: DateKey): string {
  if (new RegExp(`\\d/\\d|\\bdia \\d|\\b(?:hoje|amanha|ontem)\\b`).test(flat(s))) return s;
  for (const [name, id] of FEAST)
    s = swap(s, new RegExp(`(?<![a-z])(?:n[ao]|em|durante [ao]) (?:feriado (?:d[eoa] )?)?(?:${name})( do (?:ano que vem|proximo ano))?(?=$|[,.!]| (?:${GOES}|as|das|de (?:manha|tarde|noite)|a (?:tarde|noite)|com|n[ao]|[a-z]+[aeio]r)\\b)`), (m) => {
      const d = feastDate(id, m[1] ? `${+today.slice(0, 4) + 1}-01-01` : today);
      return d && dated(d, today);
    });
  return s;
}

export function sayDay(s: string, today: DateKey, told: boolean): string {
  const y = +today.slice(0, 4);
  const first = `${today.slice(0, 7)}-01`;
  const next = addMonths(first, 1);
  const monday = addDays(today, (8 - weekday(today)) % 7 || 7);

  /* ---------- A data escrita de outro jeito ---------- */
  // "Vinte e cinco de março", "primeiro de abril", "dia 1º".
  s = swap(s, new RegExp(`(?<![a-z])(?<!\\b(?:as|e) )(?:dia )?(${DW}) de (${M})(?![a-z])`), (m, own) => `dia ${DAYS[m[1]!]} de ${own.slice(own.length - m[2]!.length)}`);
  s = swap(s, new RegExp(`\\b(?:dia )?1[oº°] (?:de )?(?=(?:${M})(?![a-z]))`), () => 'dia 1 de ');
  s = swap(s, /\bdia 1[oº°](?![a-z])/, () => 'dia 1');
  // "Prova 20 do 3". "Exercício 3 do 2" é outra conta.
  s = swap(s, /(?<!\b(?:exercicio|capitulo|pagina|questao|parte|numero|volume|nivel|fase|das|as) )\b(?:dia )?([0-2]?\d|3[01]) do (0?[1-9]|1[0-2])(?=$|[,.]| (?:as|das|de|tenho|tem|vou|eu|n[ao])\b)/, (m) => `dia ${m[1]}/${m[2]}`);
  // "Todo dia cinco", "todo dia primeiro": uma vez por mês.
  s = swap(s, new RegExp(`\\b(todo dia )(${DW})(?= ${GOES} |$|[,.]| (?:de|do) | [a-z]+[aei]r )`), (m, own) => `${own.slice(0, m[1]!.length)}${DAYS[m[2]!]}`);

  /* ---------- Mês e ano ---------- */
  s = swap(s, /\b(dia \d{1,2}) d(?:esse|este|o) mes\b(?! (?:que vem|passado))/, (m, own) => own.slice(0, m[1]!.length));
  // "Dia 10 do mês que vem", "mês que vem no dia 15".
  const inNext = (d: string) => (isDateKey(key(+next.slice(0, 4), +next.slice(5, 7), +d)) ? dated(key(+next.slice(0, 4), +next.slice(5, 7), +d), today) : null);
  s = swap(s, /\b(?:n?o )?dia (\d{1,2}) (?:d|n)o (?:mes que vem|proximo mes)\b/, (m) => inNext(m[1]!));
  s = swap(s, /\b(?:n?o )?(?:mes que vem|proximo mes),? (?:n?o )?dia (\d{1,2})(?![\d/:h])/, (m) => inNext(m[1]!));
  // "No começo do mês que vem", "no fim da semana que vem", "no fim de semana que vem".
  s = swap(s, /\b(?:n?o )?(comeco|inicio|fim|final|meio) do (?:mes que vem|proximo mes)\b/, (m) => dated(/^f/.test(m[1]!) ? lastOf(next) : m[1] === 'meio' ? addDays(next, 14) : next, today));
  s = swap(s, /\b(?:n?o )?(comeco|inicio|fim|final|meio) da (?:semana que vem|proxima semana)\b/, (m) => dated(addDays(monday, /^f/.test(m[1]!) ? 4 : m[1] === 'meio' ? 2 : 0), today));
  if (!TRIP.test(flat(s))) s = swap(s, /\b(?:n?o )?(?:(?:fim|final) de semana que vem|proximo (?:fim|final) de semana)\b/, () => dated(addDays(monday, 5), today));
  // O ano dito: "20 de março de 2028", "20/03/2028", "dia 20 de março do ano que vem".
  s = swap(s, new RegExp(`\\b(?:dia )?(\\d{1,2})(?:/(\\d{1,2})| de (${M}))(?: d[eo] |/)(20\\d\\d|ano que vem|proximo ano)(?!\\d)`), (m) => {
    const d = key(/^2/.test(m[4]!) ? +m[4]! : y + 1, m[2] ? +m[2] : MONTHS.indexOf(m[3]!) + 1, +m[1]!);
    return isDateKey(d) && d >= today ? dated(d, today) : null;
  });
  if (told) return s;
  s = swap(s, new RegExp(`\\bem (${M}) (?:d[eo] )?(20\\d\\d|ano que vem|proximo ano)(?!\\d)`), (m) => {
    const d = monthFirst(m[1]!, today, /^2/.test(m[2]!) ? +m[2]! : y + 1);
    return d >= today ? dated(d, today) : null;
  });
  s = swap(s, new RegExp(`\\b(?:n?o )?(?:ano que vem|proximo ano) em (${M})\\b`), (m) => dated(monthFirst(m[1]!, today, y + 1), today));
  s = feasts(s, today);
  const goal = /\b(?:quero|aprender|objetivo|meta|ate|desde)\b/.test(flat(s));
  const other = new RegExp(`\\d/\\d|\\bdia \\d|\\b(?:tod[oa]s?|cada|hoje|amanha|ontem|${WD.join('|')})\\b`).test(flat(s));
  if (!goal && !other) {
    s = swap(s, /\b(?:n?o )?(?:ano que vem|proximo ano)\b/, () => dated(`${y + 1}-01-01`, today));
    // Consulta sem dia certo continua perguntando o dia.
    const asks = /^(?:ir (?:n[ao]|ao?) )?(?:dentista|medic[oa]|consulta|exame|reuniao|vacina|oftalmo|psicolog[oa]|fisioterapia)\b/.test(flat(s).trim());
    // "Viagem em julho", "prova em meados de maio": o começo ou o meio do mês, para a pessoa acertar.
    if (!asks) s = swap(s, new RegExp(`\\b(em|no mes de|n?o (?:comeco|inicio) de|em meados de|n?o meio de|n?o (?:fim|final) de) (${M})(?=$|[,.]| as \\d)`), (m) => {
      const at = monthFirst(m[2]!, today);
      if (at < today) return null;
      return dated(/meados|meio/.test(m[1]!) ? addDays(at, 14) : /fi/.test(m[1]!) ? lastOf(at) : at, today);
    });
  }
  s = swap(s, /(?<!\b(?:ate|ate o|antes do) )\b(?:n?o|pro|la pro|para o) (?:fim|final) do mes\b(?! que)/, () => dated(lastOf(first), today));

  /* ---------- O dia da semana junto com a data ---------- */
  // "Sexta dia 12", "na sexta, dia 12 de março": a data manda. "Amanhã dia 11" continua amanhã.
  const DATE = `(?:dia \\d{1,2}(?:/\\d{1,2}(?:/\\d{4})?| de (?:${M}))?|\\d{1,2}/\\d{1,2}(?:/\\d{4})?)(?![\\d:h])`;
  s = swap(s, new RegExp(`(?<!\\btod[oa] )(?<![a-z])(?:n[ao] )?(?:proxim[ao] )?${W}(?: que vem)?,? (?:que e |n?o )?(${DATE})`), (m, own) => own.slice(own.length - m[1]!.length));
  s = swap(s, new RegExp(`(?<![a-z\\d])(${DATE}),? (?:(?:que e )?n?(?:a|uma|o|um)? ?)${W}(?! (?:e|a|ate|que|sim) |,? ?dia)(?: *,)?(?=$|[ ,.])`), (m, own) => own.slice(0, m[1]!.length));
  const near = (w: string) => (w === 'hoje' ? today : addDays(today, /^dep/.test(w) ? 2 : 1));
  s = swap(s, new RegExp(`(?<![a-z])((?:depois de )?amanha|hoje),? (?:(?:que )?e )?(?:n?o )?dia (\\d{1,2})(?:/(\\d{1,2})| de (${M}))?(?![\\d:h])`), (m, own) => (+near(m[1]!).slice(8) === +m[2]! ? own.slice(0, m[1]!.length) : null));
  s = swap(s, new RegExp(`(?<![a-z])((?:depois de )?amanha|hoje),? (?:(?:que )?e )?(${W}),?(?=$|[ .])(?! (?:e|a|ate|que vem) )`), (m, own) => (weekday(near(m[1]!)) === wdOf(m[2]!) ? own.slice(0, m[1]!.length) : null));
  // "Sexta agora", "dia 25 agora": é a que vem.
  s = swap(s, new RegExp(`(?<!\\btod[oa] )(?<![a-z])(${W}|dia \\d{1,2}) agora(?![a-z])`), (m, own) => own.slice(0, m[1]!.length));
  s = swap(s, /\b(?:so )?na outra semana\b/, () => 'semana que vem');

  s = spans(s, today, monday);
  s = repeats(s, today, first);
  return manyDays(s);
}

/** Dois dias do mês viram datas: o fim é a próxima vez que esse dia chega; o começo, a última vez antes dele. */
function monthSpan(a: number, b: number, month: number | null, today: DateKey): [DateKey, DateKey] | null {
  if (a < 1 || a > 31 || b < 1 || b > 31 || a === b) return null;
  let to: DateKey | null = null;
  for (let i = 0; i < 370 && !to; i++) {
    const d = addDays(today, i);
    if (+d.slice(8) === b && (!month || +d.slice(5, 7) === month)) to = d;
  }
  if (!to) return null;
  for (let i = 1; i <= 31; i++) if (+addDays(to, -i).slice(8) === a) return [addDays(to, -i), to];
  return null;
}
/** De um dia até outro: "de amanhã até domingo", "de terça a sábado", "viajar sexta por três dias". */
function spans(s: string, today: DateKey, monday: DateKey): string {
  // "Férias de julho começam dia 5 e vão até dia 30".
  s = swap(s, new RegExp(`(?:comecam?|vai|vao) (?:n?o )?dia (\\d{1,2})((?: de (?:${M})|/\\d{1,2})?) e (?:vai|vao|terminam?|acabam?) (?:ate )?(?:n?o )?dia (\\d{1,2})((?: de (?:${M})|/\\d{1,2})?)(?![\\d:h])`), (m) => {
    const of = m[4] || m[2] || new RegExp(` de (?:${M})(?![a-z])`).exec(flat(s).slice(0, m.index))?.[0] || '';
    return `do dia ${m[1]}${m[2] || of} ao dia ${m[3]}${of}`;
  });
  const p0 = flat(s);
  if (/\btod[oa]s? /.test(p0)) return s;
  // "Do dia 2 ao dia 4", "dias 2 a 4 no hotel": um intervalo de dias do mês, já com as datas.
  // "A viagem é do dia 2 ao dia 9": o "é" só liga, e sai; o "e" que junta duas coisas fica.
  const IS = '(?:(e|eh|sao|sera|serao|vai ser|vao ser) )?';
  const lead = (m: RegExpExecArray, own: string) => (m[1] === 'e' && !/^é/i.test(own) ? own.slice(0, 2) : '');
  s = swap(s, new RegExp(`(?<![a-z\\d])${IS}(?:(?:d?os|n?os|d[eo]|n?o) )?dias? (\\d{1,2}) (?:ao?|ate)(?: o)?(?: dia)? (\\d{1,2})(?: de (${M})|/(\\d{1,2}))?(?![\\d:/]| ?(?:h|x|km)\\b| (?:horas?|min|minutos?|paginas?|capitulos?|vezes|reais|pessoas?)\\b)`), (m, own) => {
    const r = monthSpan(+m[2]!, +m[3]!, m[4] ? MONTHS.indexOf(m[4]) + 1 : m[5] ? +m[5] : null, today);
    return r ? `${lead(m, own)}de ${dm(r[0])} a ${dm(r[1])}` : null;
  });
  // "Nos dias 2, 3 e 4 vou ficar no hotel": dias seguidos fora de casa são um período só, não três coisas.
  const verb = /\b([a-z]+(?:ar|er|ir))\b/.exec(flat(s))?.[1];
  if (TRIP.test(flat(s)) && !/\b(?:as|das) \d|\d ?h\b|\d ?horas?\b|\d:\d/.test(flat(s)) && (!verb || /^(?:viajar|ficar|estar|dormir|hospedar|passar|acampar)$/.test(verb)))
    s = swap(s, new RegExp(`(?<![a-z\\d])${IS}(?:n?os )?dias? (\\d{1,2}(?:(?:, ?(?:e )?| e | )\\d{1,2})+)(?: de (${M})|/(\\d{1,2}))?(?![\\d:h/])`), (m, own) => {
      const list = m[2]!.match(/\d+/g)!.map(Number);
      if (list.some((n, i) => i && n !== list[i - 1]! + 1 && !(n === 1 && list[i - 1]! >= 28))) return null;
      const r = monthSpan(list[0]!, list[list.length - 1]!, m[3] ? MONTHS.indexOf(m[3]) + 1 : m[4] ? +m[4] : null, today);
      return r ? `${lead(m, own)}de ${dm(r[0])} a ${dm(r[1])}` : null;
    });
  // "De segunda a sexta da semana que vem", "semana que vem de segunda a quarta".
  const week = new RegExp(`(?:semana que vem,? )?\\bde (${W}) (?:a|ate) (${W})(?: da semana que vem)?(?![a-z])`);
  if (/\bsemana que vem\b/.test(week.exec(p0)?.[0] ?? ''))
    return swap(s, week, (m) => {
      const [a, b] = [m[1]!, m[2]!].map((w) => addDays(monday, (wdOf(w) + 6) % 7)) as [string, string];
      return b > a ? `de ${dm(a)} a ${dm(b)}` : null;
    });
  if (TRIP.test(p0)) {
    s = swap(s, /\b(?:n?a )?semana que vem (?:inteira|toda)\b/, () => `de ${dm(monday)} a ${dm(addDays(monday, 6))}`);
    const sat = addDays(today, (6 - weekday(today) + 7) % 7);
    s = swap(s, /\b(?:n?o )?(?:fim|final) de semana (?:inteiro|todo)\b/, () => `de ${dm(sat)} a ${dm(addDays(sat, 1))}`);
  }
  const A = `hoje|(?:depois de )?amanha|${W}(?: que vem)?`;
  const at = (w: string, from: DateKey, same: boolean): DateKey => (w === 'hoje' ? today : /amanha/.test(w) ? addDays(today, /^dep/.test(w) ? 2 : 1) : addDays(from, (wdOf(w) - weekday(from) + 7) % 7 || (same ? 0 : 7)));
  // Ficar fora de casa; arrumar a mala ou pagar a viagem é tarefa, e hora marcada é compromisso.
  const stays = (p: string) => {
    const v = /\b([a-z]+(?:ar|er|ir))\b/.exec(p)?.[1];
    return TRIP.test(p) && !/\b(?:as|das) \d|\d ?h\b|\d ?horas?\b|\d:\d/.test(p) && (!v || /^(?:viajar|ficar|estar|dormir|hospedar|passar|acampar|sair|partir|embarcar)$/.test(v));
  };
  // "Vou viajar amanhã e volto na quarta", "viajo dia 5 e volto dia 9": a ida e a volta são um período só.
  if (stays(flat(s))) {
    const D = `hoje|(?:depois de )?amanha|${W}(?: que vem)?|dia \\d{1,2}(?: de (?:${M})|/\\d{1,2})?`;
    const on = (w: string, from: DateKey, same: boolean): DateKey | null => {
      if (w === 'semana que vem') return monday > from ? monday : null;
      const n = /^dia (\d{1,2})(?: de ([a-z]+)|\/(\d{1,2}))?/.exec(w);
      if (!n) return at(w, from, same);
      const month = n[2] ? MONTHS.indexOf(n[2]) + 1 : +(n[3] ?? 0);
      for (let i = same ? 0 : 1; i < 370; i++) {
        const d = addDays(from, i);
        if (+d.slice(8) === +n[1]! && (!month || +d.slice(5, 7) === month)) return d;
      }
      return null;
    };
    const p = flat(s);
    // "Volto domingo à noite", "viajo amanhã cedo": o período é de dias inteiros, e a parte do dia sai.
    const PART = '(?: (?:(?:bem )?cedo|(?:logo )?(?:de|a|na|pela) (?:manha|tarde|noite|madrugada|noitinha)(?: cedo)?))?';
    const back = new RegExp(`,? (?:e|mas)(?: (?:so|depois|ai|eu|a gente|nos))* (?:volto|volta|voltam|voltamos|retorno|(?:vou|vai|vamos|vao) voltar)(?: (?:pra|para) casa)?(?: so)? (?:(?:n[ao]|em) )?(${D}|semana que vem)(?![a-z\\d/:])${PART}(?: (?:pra|para) casa)?`).exec(p);
    const go = back && new RegExp(`(?<![a-z])(?:(?:n[ao]|em) )?(${D})(?![a-z\\d/:])${PART}`).exec(p.slice(0, back.index));
    // "Voltamos" também é passado: só vale com "vou", "vai" ou "vamos" antes.
    if (back && go && (!/ voltamos /.test(back[0]) || /\b(?:vou|vai|vamos|vao)\b/.test(p.slice(0, back.index)))) {
      // O dia da semana de hoje, dito pelo nome, é o da semana que vem, como no resto do "+".
      const from = on(go[1]!, today, go[1]!.startsWith('dia '));
      const to = from && on(back[1]!, from, false);
      if (from && to && to > from) s = `${s.slice(0, go.index)}de ${dm(from)} a ${dm(to)}${s.slice(go.index + go[0].length, back.index)}${s.slice(back.index + back[0].length)}`;
    }
  }
  // "Hoje e amanhã vou ficar no hotel": dois dias seguidos fora de casa são um período só.
  if (stays(flat(s)))
    s = swap(s, /(?<![a-z])(hoje|amanha) e (amanha|depois de amanha)(?![a-z])/, (m) => {
      const [from, to] = [at(m[1]!, today, true), at(m[2]!, today, true)];
      return to === addDays(from, 1) ? `de ${dm(from)} a ${dm(to)}` : null;
    });
  s = swap(s, new RegExp(`(?<![a-z])(?:(?:de|da|do|desde|n[ao]) )?(${A}) (?:a|ao|ate)(?: [oa])? (${W}|amanha|depois de amanha)(?: que vem)?(?![a-z]| de manha| a noite)`), (m) => {
    const before = flat(s).slice(0, m.index).trim();
    const [a, b] = [m[1]!, m[2]!];
    const named = new RegExp(`^${W}`).test(a);
    const timed = /\b(?:as|das) \d/.test(flat(s));
    // "De segunda a sexta" e "de segunda a quarta" já são de toda semana; "de amanhã até sexta" no começo é prazo.
    if (named && wdOf(a) === 1 && !/^(?:domingo)/.test(b) && !TRIP.test(flat(s))) return null;
    if (!named && !before && !TRIP.test(flat(s))) return null;
    // "Viagem de sexta a domingo" quem lê é o `tripDays` de `quickParse.ts`.
    if (named && !/que vem/.test(m[0]) && /\b(?:viag\w+|viaj\w+|acamp\w*|excurs\w+)\b/.test(flat(s))) return null;
    const from = at(a, today, true);
    const to = at(b, from, false);
    const list = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d) => d <= to);
    const each = `toda ${list.map((d) => WD[weekday(d)]!.replace('terca', 'terça').replace('sabado', 'sábado')).join(', ').replace(/, (?=[^,]*$)/, ' e ')}`;
    if (!TRIP.test(flat(s))) {
      if (named && weekly(flat(s))) return each;
      if (DAILY.test(flat(s)) || timed) return `${each} até dia ${dm(to)}`;
    }
    return `de ${dm(from)} a ${dm(to)}`;
  });
  // "Viagem sexta, sábado e domingo": dias seguidos de uma coisa só.
  s = swap(s, new RegExp(`(?<![a-z])(?:n[ao] )?(${W})(?:,? (?:e )?(?:n[ao] )?(${W}))? e (?:n[ao] )?(${W})(?![a-z])`), (m) => {
    const names = [m[1]!, ...(m[2] ? [m[2]] : []), m[3]!].map(wdOf);
    if (names.some((w, i) => i && w !== (names[i - 1]! + 1) % 7)) return null;
    if (!TRIP.test(flat(s)) && (names.length < 3 || weekly(flat(s)) || DAILY.test(flat(s)) || /\b(?:as|das) \d/.test(flat(s)))) return null;
    const from = at(m[1]!, today, true);
    return `de ${dm(from)} a ${dm(addDays(from, names.length - 1))}`;
  });
  // "Viajar sexta por três dias", "viagem por 3 dias a partir de sexta".
  if (TRIP.test(flat(s))) {
    const n = /,? por (\d{1,2}|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) (dias|semanas?)\b/.exec(flat(s));
    if (n) {
      const rest = s.slice(0, n.index) + s.slice(n.index + n[0].length);
      const count = (/\d/.test(n[1]!) ? +n[1]! : n[1] === 'duas' ? 2 : DAYS[n[1]!]!) * (/^s/.test(n[2]!) ? 7 : 1);
      const out = swap(rest, new RegExp(`(?<![a-z])(?:a partir d[eao] |n[ao] )?(${A})(?![a-z])`), (m) => {
        const from = at(m[1]!, today, false);
        return `de ${dm(from)} a ${dm(addDays(from, count - 1))}`;
      });
      if (out !== rest) return out;
    }
  }
  return s;
}

const PLURAL = '(?:domingos|segundas|tercas|quartas|quintas|sextas|sabados)(?:-feiras| feiras)?';
const singular = (w: string) => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][WD.findIndex((x) => w.startsWith(x))]!;

/** O que se repete: por semana, de duas em duas semanas, por mês, até quando e a partir de quando. */
function repeats(s: string, today: DateKey, first: DateKey): string {
  const word = (w: string) => (/\d/.test(w) ? +w : /^um/.test(w) ? 1 : w === 'duas' ? 2 : (DAYS[w] ?? 1));
  s = swap(s, /\b(?:nos )?dias de semana\b/, () => 'de segunda a sexta');
  s = swap(s, new RegExp(`\\b(?:cada|uma vez por semana,? (?:n[ao]|as?|tod[oa])) (${W})(?![a-z])`), (m, own) => `toda ${own.slice(own.length - m[1]!.length)}`);
  // "Terças às 15h", "aula de desenho quintas às 15h".
  s = swap(s, new RegExp(`(?<=^|[a-z] )(?<!\\b(?:as|aos|nas|nos|os|todas|todos|e|duas|tres|muitas|varias|das|dos) )(${PLURAL})(?=$|[,.]| (?:as|das|de (?:manha|tarde|noite)|a (?:tarde|noite)|${GOES}) ?)`), (m) => `toda ${singular(m[1]!)}`);
  // "De duas em duas semanas", "semana sim semana não", "uma terça sim outra não".
  s = swap(s, /\b(?:de (?:duas|2) em (?:duas|2) semanas|(?:uma )?semana sim,? (?:e )?(?:outra |uma )?(?:semana )?nao)\b/, () => 'a cada duas semanas');
  s = swap(s, new RegExp(`\\buma (?=${W} sim,? (?:e )?(?:outra|uma|nao))`), () => '');
  // "Todo dia 20 de maio" é uma vez por ano.
  s = swap(s, new RegExp(`\\btodo (dia \\d{1,2} de (?:${M}))(?![a-z])`), (m, own) => (/aniversario|niver/.test(flat(s)) ? own.slice(5) : `todo ano ${own.slice(own.length - m[1]!.length)}`));
  // "Todo mês no último dia", "dia 5 de todos os meses", "pagar a internet todo mês".
  const MONTHLY = '(?:tod[oa]s? (?:os )?mes(?:es)?|mensalmente)';
  s = swap(s, new RegExp(`\\b${MONTHLY},? no ultimo dia\\b|\\bno ultimo dia de ${MONTHLY}`), () => `dia ${+lastOf(first).slice(8)} de todo mês`);
  s = swap(s, new RegExp(`\\b(dia \\d{1,2}) de todos os meses\\b`), (m, own) => `${own.slice(0, m[1]!.length)} de todo mês`);
  if (!new RegExp(`\\bdia \\d|\\b(?:${WD.join('|')})\\b|\\bvez|\\b(?:quero|objetivo|meta)\\b`).test(flat(s))) s = swap(s, new RegExp(`(?:^|(?<=[a-z] ))${MONTHLY}(?: eu(?= ))?(?=$| (?!que))`), () => `dia ${+today.slice(8)} de todo mês`);

  const said = new RegExp(`\\btod[oa]s? (?:[ao]s )?((?:${W}|dia)(?:(?:,? e |, )${W})*)|\\b(de segunda a sexta)\\b`).exec(flat(s));
  if (!said || /\btodo dia \d/.test(flat(s))) return s;
  // "Toda terça por um mês": até quando.
  s = swap(s, /,? (?:por|durante) (um|dois|duas|tres|quatro|cinco|seis|\d{1,2}) (mes|meses|semanas)\b/, (m) => ` até dia ${dm(/^m/.test(m[2]!) ? addMonths(today, word(m[1]!)) : addDays(today, 7 * word(m[1]!)))}`);
  // "A partir de abril", "começando dia 23": a primeira vez é o primeiro desses dias.
  const start = new RegExp(`,? ?\\b(?:a partir d(?:e|o|a)|comecando(?: n?[oa]| em)?|comeca(?: em| n?[oa])?) (?:(${M})|(semana que vem)|(mes que vem)|dia (\\d{1,2})(?:/(\\d{1,2})| de (${M}))?|(amanha)|(${W}))(?![a-z\\d:/])`);
  return swap(s, start, (m) => {
    const inMonth = (d: number, mo: number) => [key(+today.slice(0, 4), mo, d), key(+today.slice(0, 4) + 1, mo, d)].find((k) => isDateKey(k) && k >= today);
    const from = m[1] ? monthFirst(m[1], today) : m[2] ? addDays(today, (8 - weekday(today)) % 7 || 7) : m[3] ? addMonths(first, 1) : m[7] ? addDays(today, 1) : m[8] ? addDays(today, (wdOf(m[8]) - weekday(today) + 7) % 7 || 7)
      : m[5] || m[6] ? inMonth(+m[4]!, m[5] ? +m[5] : MONTHS.indexOf(m[6]!) + 1) : [first, addMonths(first, 1), addMonths(first, 2)].map((f) => key(+f.slice(0, 4), +f.slice(5, 7), +m[4]!)).find((k) => isDateKey(k) && k >= today);
    if (!from) return null;
    const list = said[2] ? [1, 2, 3, 4, 5] : said[1] === 'dia' ? [0, 1, 2, 3, 4, 5, 6] : [...said[1]!.matchAll(new RegExp(WD.join('|'), 'g'))].map((x) => WD.indexOf(x[0]));
    const at = Array.from({ length: 7 }, (_, i) => addDays(from, i)).find((d) => list.includes(weekday(d)));
    return at ? ` dia ${dm(at)}` : null;
  });
}

/** "Ensaio amanhã e sexta às 15h", "prova dias 20, 21 e 22": a mesma coisa em cada dia, com a mesma hora. */
function manyDays(s: string): string {
  const p = flat(s);
  const H = '(?: (?:as \\S+(?: e meia)?|das \\S+ (?:as|ate as) \\S+)(?: da (?:manha|tarde|noite))?)?';
  // "Nos dias 20 e 21 de abril".
  const nums = new RegExp(`(?:n?os )?\\bdias? (\\d{1,2}(?:(?:, ?(?:e )?| e | )\\d{1,2})+)( de (?:${M})|/\\d{1,2})?(?![\\d:h/])`).exec(p);
  const list = nums?.[1]!.match(/\d+/g)!.map(Number);
  if (nums && list && (/dias/.test(nums[0]) || list.length > 2) && list.every((n, i) => n >= 1 && n <= 31 && (!i || n > list[i - 1]!))) {
    const [a, b] = [s.slice(0, nums.index), s.slice(nums.index + nums[0].length)];
    if (!/[,;.\n]|\b(?:de|do) $/.test(flat(a)) && !/\d.*\bdia\b/.test(b)) return list.map((n) => `${a}dia ${n}${nums[2] ?? ''}${b}`).join('\n');
  }
  // Um deles é hoje ou amanhã; dois dias da semana já têm a leitura deles.
  const pair = new RegExp(`^((?:(?!(?:tod[oa]s?|ate|de|entre|e|${DAY})\\b)[a-z]+ )+)(${DAY})(?:,? (${DAY}))?,? e (?:n[ao] )?(${DAY})(${H})$`).exec(p);
  if (pair && !/^(?:n?[ao]s? |eu )?$/.test(pair[1]!) && [pair[2], pair[3], pair[4]].some((d) => d && /hoje|amanha/.test(d))) {
    const head = s.slice(0, pair[1]!.length);
    const tail = pair[5] ? s.slice(-pair[5].length) : '';
    return [pair[2], pair[3], pair[4]].filter(Boolean).map((d) => `${head}${d!.replace('amanha', 'amanhã')}${tail}`).join('\n');
  }
  return s;
}
