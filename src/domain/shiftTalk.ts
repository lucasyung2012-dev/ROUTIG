import { plain } from './routeIcons';

/* "Adia tudo em 50 minutos", "tô atrasado meia hora", "adia o violão 50 minutos e as próximas também". */

export interface ShiftSaid {
  /** Vazio: o dia todo. */
  q: string;
  /** Minutos para mais ou para menos; nulo é "para agora". */
  by: number | null;
  tomorrow?: true;
  /** "Pra amanhã": o dia dito, para a frase ser lida por quem sabe que dia é hoje. */
  to?: string;
  /** Só esta parada; as próximas ficam, a não ser que a pessoa toque nelas. */
  alone?: true;
}

const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quinze: 15, vinte: 20, trinta: 30, meia: 30 };
const n = (x: string | undefined) => (x ? (NUM[x] ?? Number(x)) : 0);
const N = '(?:\\d{1,3}|uma?|duas|dois|tres|quinze|vinte|trinta)';
const LONG = `(?:(?:em |por |mais |uns |umas |de |cerca de )*(?:meia hora|\\d{1,2}h\\d{2}|${N} ?(?:min(?:utos?|utinhos?)?|h(?:oras?)?)(?: e (?:meia|\\d{1,2}|quinze)(?: ?min(?:utos?)?)?)?))`;
const LATER = '(?:adi(?:ar?|e|ei)|atras(?:ar?|e|ei)|empurr(?:ar?|e))';
const SOONER = '(?:adiant(?:ar?|e|ei)|antecip(?:ar?|e|ei)|pux(?:ar?|e))';
const ALL = '(?:tudo(?: (?:o )?que (?:falta|faltou|sobrou|(?:eu )?nao (?:fiz|deu)))?|o que (?:falta|faltou|sobrou|(?:eu )?nao (?:fiz|deu))|(?:o |meu |o meu )?(?:resto do dia|dia(?: todo| inteiro)?|resto)|(?:tod[ao]s )?(?:as |os |minhas |meus )?(?:minhas |meus )?(?:proxim[ao]s )?(?:paradas|tarefas|coisas|compromissos|proxim[ao]s))';

function minutesOf(said: string): number {
  if (/meia hora/.test(said)) return 30;
  const m = new RegExp(`(${N}) ?(h|min)[a-z]*(?:(?: e )?(meia|quinze|\\d{1,2}))?`).exec(said);
  return m ? (m[2] === 'h' ? n(m[1]) * 60 + n(m[3]) : n(m[1])) : 0;
}

export function readShift(input: string): ShiftSaid | null {
  const s = input.replace(/[\s.,!;]+$/, '').trim();
  const p = flat(s);
  const ok = (by: number) => Math.abs(by) > 0 && Math.abs(by) < 720;
  let m = new RegExp(`^(?:(?:pode|quero|preciso|vou|tenho que|por favor|entao) )*(?:(${LATER})|${SOONER}) ${ALL}( d[eo] (?:hoje|amanha)| amanha| hoje)?(?: (${LONG}))?(?: hoje)?$`).exec(p);
  if (m) {
    const by = (m[3] ? minutesOf(m[3]) : 30) * (m[1] ? 1 : -1);
    return ok(by) ? { q: '', by, ...(/amanha/.test(m[2] ?? '') ? { tomorrow: true as const } : {}) } : null;
  }
  // "Tô atrasado meia hora", "estou 30 minutos atrasado", "me atrasei 40 minutos", "vou atrasar uma hora".
  m = new RegExp(`^(?:(?:eu|ja|acho que) )*(?:(?:to|estou|fiquei|vou ficar) (?:(${LONG}) )?(atrasad[oa]|adiantad[oa])|(?:me |vou (?:me )?)(atras(?:ei|ar)|adiant(?:ei|ar))|(?:o |meu |o meu )?dia (atrasou|adiantou))(?: (${LONG}))?(?: hoje)?$`).exec(p);
  if (m) {
    const by = (m[1] || m[5] ? minutesOf((m[1] ?? m[5])!) : 30) * (/^atras/.test((m[2] ?? m[3] ?? m[4])!) ? 1 : -1);
    return ok(by) ? { q: '', by } : null;
  }
  // "Adia tudo pra amanhã", "joga o resto do dia pra sábado".
  m = new RegExp(`^(?:(?:pode|quero|preciso|vou|por favor|entao) )*(?:${LATER}|pass(?:ar?|e)|mud(?:ar?|e)|jog(?:ar?|ue)|deix(?:ar?|e)|transfer(?:ir?|e)|remar(?:car?|que)|mov(?:er?|a)) ${ALL}( d[eo] (?:hoje|amanha))? (?:para|pra|pro) (?:o |a )?((?:depois de )?amanha|(?:proxim[ao] )?(?:segunda|terca|quarta|quinta|sexta)(?:-feira| feira)?|(?:proxim[ao] )?(?:sabado|domingo)|dia \\d{1,2}(?: de [a-z]+)?)$`).exec(p);
  if (m) return { q: '', by: null, to: s.slice(p.length - m[2]!.length), ...(/amanha/.test(m[1] ?? '') ? { tomorrow: true as const } : {}) };
  // "Tô atrasado pro Kumon", "vou chegar 20 minutos atrasado na aula": sem dizer quanto, 10 minutos, e dá para mudar no cartão.
  m = new RegExp(`^(?:(?:eu|ja|acho que) )*(?:(?:to|estou|vou (?:chegar|ficar)|cheguei) (?:(${LONG}) )?atrasad[oa]|(?:me |vou (?:me )?)atras(?:ei|ar))(?: (${LONG}))? (?:para|pra|pro|no|na) (?:[oa]s? |meu |minha )?(.+?)(?: (${LONG}))?$`).exec(p);
  if (m) return { q: s.slice(p.lastIndexOf(m[3]!), p.lastIndexOf(m[3]!) + m[3]!.length), by: minutesOf(m[1] ?? m[2] ?? m[4] ?? '') || 10 };
  const name = (x: string) => {
    const at = p.indexOf(x, p.indexOf(' '));
    return s.slice(at, at + x.length);
  };
  // "Adia o violão 50 minutos e as próximas também".
  m = new RegExp(`^(?:(?:pode|quero|preciso|vou) )*(?:(${LATER})|${SOONER}) (?:[oa]s? |meu |minha )?(.+?) (${LONG})[ ,]+(?:e |com |junto com )+(?:leva |adia |adianta )?${ALL}(?: (?:tambem|junto|juntas|juntos))*$`).exec(p);
  if (m && ok(minutesOf(m[3]!))) return { q: name(m[2]!), by: minutesOf(m[3]!) * (m[1] ? 1 : -1) };
  m = new RegExp(`^(?:(?:pode|quero|preciso|vou) )*(?:${LATER}|${SOONER}|pass(?:ar?|e)|mud(?:ar?|e)|traz(?:er)?) (?:[oa]s? |meu |minha )?(.+?) (?:para|pra) (?:agora|ja)( e ${ALL}(?: (?:tambem|junto|juntas|juntos))*)?$`).exec(p);
  if (m) return { q: name(m[1]!), by: null, ...(m[2] ? {} : { alone: true as const }) };
  return null;
}
