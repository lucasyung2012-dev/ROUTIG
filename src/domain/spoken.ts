import { plain } from './routeIcons';

/* O ditador às vezes escreve a hora por extenso: "das nove às nove e quarenta", "Sete e meia". */

const HOURS: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const TENS: Record<string, number> = { cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
const H = Object.keys(HOURS).join('|');
const M = `(?:(?:vinte|trinta|quarenta|cinquenta) e cinco|${Object.keys(TENS).join('|')})`;
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const minutes = (m: string) => m.split(' e ').reduce((n, w) => n + TENS[w]!, 0);
/** O que vem depois de uma hora de verdade; "das duas provas" e "ler três livros" ficam como estão. */
const AFTER = `(?=\\s*(?:$|[,.;!]|(?:da|de) (?:manha|tarde|noite|madrugada)|horas?\\b|h\\b|e meia\\b|(?:as|ate|a) (?:as )?(?:\\d|${H}|mei[oa])|(?:eu|vou|irei|quero|preciso|tenho|fui|fiz|li|vi|comi|depois|ai|entao)\\b|[a-z]+(?:ar|er|ir|ei)\\b))`;

export function spokenHours(s: string): string {
  let out = s.replace(/,(?=[^\s\d])/g, ', ');
  const swap = (re: RegExp, by: (m: RegExpExecArray) => string) => {
    let from = 0;
    for (let i = 0; i < 40; i++) {
      const m = re.exec(flat(out).slice(from));
      if (!m) return;
      const at = from + m.index;
      const v = by(m);
      // O começo (preposição) fica com a escrita da pessoa.
      const keep = m[1]!.length;
      out = out.slice(0, at + keep) + v + out.slice(at + m[0].length);
      from = at + keep + v.length;
    }
  };
  const two = (n: number) => String(n).padStart(2, '0');
  // "sete e quarenta", "Sete 40": com minutos, é sempre hora.
  swap(new RegExp(`(^|[\\s,])(${H}) e (${M})(?![a-z]| (?:e |capitulo|pagina|minuto|livro|vez))`), (m) => `${HOURS[m[2]!]}:${two(minutes(m[3]!))}`);
  swap(new RegExp(`(^|[\\s,])(${H}) ([0-5]\\d)(?!\\d|:|/|h| (?:capitulo|pagina|minuto|livro|vez))`), (m) => `${HOURS[m[2]!]}:${m[3]}`);
  // Sem minutos, precisa da preposição antes e de um fim de hora depois.
  swap(new RegExp(`((?<!(?:capitulos?|paginas?|partes?) [a-z\\d]+)(?:^|[\\s,])(?:as|das|ate as|ate|umas|pelas|desde as|entre as|e as) )(${H})(?![a-z])${AFTER}`), (m) => `${HOURS[m[2]!]}${/^\s*(?:horas?\b|h\b)/.test(flat(out).slice(flat(out).indexOf(m[0]) + m[0].length)) ? '' : 'h'}`);
  return out;
}

/** "Arrumarei" é futuro; "comprei", "tirei" e "parei" são passado. */
const PAST_REI = /^(?:tir|retir|atir|gir|vir|revir|par|repar|prepar|compar|separ|dispar|esper|liber|ger|super|oper|consider|recuper|alter|cooper|admir|respir|inspir|suspir|encar|amparar|temper|aceler|exager|numer|moder|colabor)ei$/;
export const isFuture = (w: string): boolean => /^[a-z]+(?:ar|er|ir)ei$/.test(w) && !PAST_REI.test(w);
/** "me arrumarei" → "me arrumar". */
export const futureToPlan = (s: string): string => s.replace(/^((?:eu )?(?:me |te |nos )?)(\S+?)ei(?=\s|$)/i, (all, a: string, v: string) => (isFuture(plain(`${v}ei`)) ? `${a.replace(/^eu /i, '')}${v}` : all));
/** "Quando voltar da academia irei tomar banho" → "irei tomar banho". */
export const dropWhen = (s: string): string => {
  const m = /^(?:quando|assim que|logo que) .*?(?=\b(?:vou|irei|quero|preciso) )/.exec(flat(s));
  return m ? s.slice(m[0].length) : s;
};
