import { addDays, weekday, type DateKey } from './dates';
import { regularPast, theirPast } from './pastVerbs';
import { parseQuick } from './quickParse';
import { flat } from './swap';

/*
 * O dia dito no começo vale para a frase toda: "dia 25 às 15h tenho inglês e às 17h vou correr".
 * As regras do "+" conhecem bem "amanhã" e "ontem"; por isso a frase é lida com uma dessas palavras
 * no lugar do dia, e o dia de verdade volta depois.
 */
const WD = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const W = `(?:${WD.join('|')})(?:-feira| feira)?`;
const MONTH = 'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const DAY = `(?:(?:n[ao] )?(?:proxim[ao] )?${W}(?: que vem| passad[ao])?|(?:no )?dia \\d{1,2}(?:/\\d{1,2}| d[eo] (?:${MONTH}|\\d{1,2}))?|daqui a (?:\\d{1,2}|uma|um|duas|dois|tres|quatro|cinco) (?:dias?|semanas?)|depois de amanha|anteontem)`;
const HELLO = '(?:(?:oi|ola|entao|ah|olha|bom|tipo|e|ai|ei),? )*';
/** O que pode vir depois do dia para ele valer para o resto. "Quinta série" e "segunda e quarta" ficam de fora. */
const NEXT = '(?!(?:parte|metade|vez|fase|temporada|serie|etapa|rodada|aula|prova|guerra|opcao|edicao|semana)\\b)(?=(?:as|das|umas|de manha|de tarde|de noite|a tarde|a noite|pela manha|eu|a gente|nos|vou|vamos|tenho|preciso|quero|acordo|(?:[oa]s? |meus? |minhas? )[a-z]+ |[a-z]+)(?![a-z]))';
const LEAD = new RegExp(`^${HELLO}(${DAY}),? ${NEXT}`);
const TAIL = new RegExp(`^(?:eu )?([a-z]+) [^,.;\\n]*?(?<! (?:pra|para|pro|de|da|do|ate|na|no|a|e)),? (${DAY})[.!]?$`);
/** Outro dia, repetição ou "agora" no resto: cada parte tem o seu dia, e a frase fica como foi dita. */
const OTHER = new RegExp(`\\b(?:hoje|ontem|anteontem|amanha|agora|${WD.join('|')}|dia \\d|dias|tod[oa]s?|cada|sempre|semanas?|mes|meses|quinzenal|ferias|natal|carnaval|pascoa|feriado|vespera|${MONTH})(?:s|-feiras?)?\\b|\\d/\\d`);
const IRREGULAR = /^(?:fiz|fui|tive|estive|vim|pus|trouxe|disse|dei|sai|cai|fomos|fizemos|vimos|jogamos|assistimos|ganhamos|perdemos|almocamos|jantamos|estudamos|chegamos|ficamos|viajamos|teve|choveu|faltou)$/;
const AHEAD = /^(?:vou|vamos|quero|preciso|tenho|irei|acordo|vai|tem|que)$/;
const isDone = (rest: string): boolean => {
  const w = flat(rest).split(/[^a-z0-9]+/).filter(Boolean).slice(0, 9);
  const past = w.findIndex((x) => IRREGULAR.test(x) || regularPast(x) || theirPast(x));
  const ahead = w.findIndex((x) => AHEAD.test(x) || /^[a-z]{2,}[aei]r$/.test(x));
  return past >= 0 && (ahead < 0 || past < ahead);
};

export interface DaySaid {
  /** Como a pessoa disse o dia. */
  said: string;
  rest: string;
  /** A frase conta o que já passou. */
  past: boolean;
}
export function daySaid(s: string): DaySaid | null {
  const p = flat(s);
  const m = LEAD.exec(p);
  let said = '';
  let rest = '';
  if (m) {
    const at = p.indexOf(m[1]!, m[0].length - m[1]!.length - 2 < 0 ? 0 : m[0].lastIndexOf(m[1]!));
    said = s.slice(at, at + m[1]!.length);
    rest = s.slice(m[0].length);
  } else {
    const t = TAIL.exec(p);
    if (!t || !(IRREGULAR.test(t[1]!) || regularPast(t[1]!))) return null;
    const at = p.lastIndexOf(t[2]!);
    said = s.slice(at, at + t[2]!.length);
    rest = s.slice(0, at).replace(/[\s,]+$/, '');
  }
  if (OTHER.test(flat(rest))) return null;
  // "Dia 5 a 9 vou viajar": o dia abre um intervalo, quem lê é a regra de intervalo.
  if (m && /^(?:ao?|ate)(?: o)?(?: dia)? \d{1,2}(?!\d|:| ?h\b| horas?\b)/.test(flat(rest))) return null;
  const past = /^(?:anteontem|.*passad[ao])$/.test(flat(said)) || isDone(rest);
  if (past && /^(?:daqui|depois|.*(?:que vem|proxim))/.test(flat(said))) return null;
  return { said, rest, past };
}
/** O dia de verdade: "segunda joguei" é a que passou, "segunda vou jogar" é a que vem. */
export function dateSaid({ said, past }: DaySaid, today: DateKey): DateKey | null {
  const p = flat(said);
  if (p === 'anteontem') return addDays(today, -2);
  if (past) {
    const w = WD.findIndex((x) => p.includes(x));
    if (w >= 0) {
      const back = (weekday(today) - w + 7) % 7 || 7;
      return addDays(today, -back);
    }
    const d = parseQuick(`x ${said}`, today)?.date;
    if (!d) return null;
    if (d <= today) return d;
    const n = Number(/dia (\d+)$/.exec(p)?.[1] ?? 0);
    if (n) {
      for (let i = 1; i <= 62; i++) if (Number(addDays(today, -i).slice(8)) === n) return addDays(today, -i);
      return null;
    }
    const y = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
    return y <= today ? y : null;
  }
  const ahead = /^daqui a (\d+|umas?|um|duas|dois|tres|quatro|cinco) (dia|semana)/.exec(p);
  if (ahead) return addDays(today, (Number(ahead[1]) || { um: 1, uma: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5 }[ahead[1]!] || 1) * (ahead[2] === 'semana' ? 7 : 1));
  const q = parseQuick(`x ${said}`, today);
  return q?.hasDate && q.date > today ? q.date : null;
}
/** Arruma a frase como se o dia fosse "amanhã" ou "ontem", e devolve o dia dito em cada linha. */
export function keepDay(line: string, fix: (l: string) => string): string {
  const d = daySaid(line);
  if (!d) return fix(line);
  const word = d.past ? 'ontem' : 'amanhã';
  const lines = fix(`${word} ${d.rest}`).split('\n');
  // O texto pode voltar sem acento ("amanha").
  const bare = flat(word);
  const lead = new RegExp(`^${bare}(?![a-z])`);
  // Se o dia sumiu do começo ou mudou de lugar, é melhor não arriscar.
  if (!lead.test(flat(lines[0]!))) return fix(line);
  return lines.map((l) => (lead.test(flat(l)) ? d.said + l.slice(word.length) : flat(l).startsWith('hoje') ? l : `${d.said} ${l}`)).join('\n');
}
