import { plain } from './routeIcons';

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const MONTH = '(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
const ROUGH = new RegExp(`(?:\\b(?:d?no|do|desde o|a partir do) )?\\b(?:comeco|inicio) de (${MONTH})\\b,?(.*?),?\\s*\\bate (?:[ao] |mais ou menos )*(metade|meio|meados|fim|final) d[eo] (${MONTH})\\b`);

/** "No começo de maio vou viajar até metade de maio": vira do dia 1 ao 15, que a pessoa ajusta no cartão. */
export function roughDates(s: string): string {
  const m = ROUGH.exec(flat(s));
  if (!m) return s;
  const mid = flat(s).slice(m.index, m.index + m[0].length).indexOf(m[2]!);
  const what = s.slice(m.index + mid, m.index + mid + m[2]!.length).trim();
  const last = /^(?:fim|final)/.test(m[3]!) ? (m[4] === 'fevereiro' ? 28 : 30) : 15;
  const same = m[1] === m[4];
  return `${s.slice(0, m.index)}${what} de 1${same ? '' : ` de ${m[1]}`} a ${last} de ${m[4]}${s.slice(m.index + m[0].length)}`.trim();
}

/** "Tenho 40 minutos livres": não é uma tarefa, é um pedido de sugestão. */
export function freeTime(s: string): number | null {
  const m = /^(?:(?:agora|hoje|eu|to com|estou com|tenho|sobrou|sobraram|me|so|uns|mais|ainda) )*(?:(meia hora)|(?:(\d{1,2}|uma|duas) horas?(?: e (meia|\d{1,2}))?)|(\d{2,3}) ?min(?:utos)?)(?: (?:livres?|sobrando|de sobra|vagos?|sem nada|sem fazer nada|agora|pra gastar))+[.!?]?(?: (?:o que (?:eu )?(?:faco|posso fazer|da pra fazer)|que que eu faco)\??)?$/.exec(plain(s).trim());
  if (!m || !/livre|sobr|vago|sem /.test(plain(s))) return null;
  if (m[1]) return 30;
  if (m[4]) return Math.min(180, Number(m[4]));
  const h = m[2] === 'uma' ? 1 : m[2] === 'duas' ? 2 : Number(m[2]);
  return Math.min(180, h * 60 + (m[3] === 'meia' ? 30 : Number(m[3] ?? 0)));
}
