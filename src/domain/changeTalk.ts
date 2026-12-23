import { plain } from './routeIcons';

/* "Muda o jantar das oito pras nove": deixa todo pedido de mudança no mesmo formato, "muda o jantar para as 9". */

const H: Record<string, number> = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const MIN: Record<string, number> = { cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, meia: 30, quarenta: 40, cinquenta: 50 };
const W = Object.keys(H).join('|');
/** Uma hora dita de qualquer jeito: "nove", "9", "9h", "21:30", "nove e meia", "meio-dia". */
const T = `(?:(mei[oa])[- ](?:dia|noite)|(${W}|\\d{1,2})(?::(\\d\\d)|\\s?h(?:oras?)?(\\d\\d)?(?![a-z\\d]))?)(?: e (${Object.keys(MIN).join('|')}|[1-5]?\\d))?(?![a-z\\d:/])`;
const VERB = '(?:mud|pass|adi|remarc|troc|mov|antecip|adiant|jog|transf|empurr|atras|arrum|ajust|alter|corrig|corrij|coloc|bot|deix)';
const ASK = new RegExp(`^(?:(?:pode|por favor|quero|preciso|queria) )*${VERB}[a-z]* `);
const flat = (s: string) => [...s].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');

function clock(g: Array<string | undefined>): string | null {
  const [mid, hour, a, b, extra] = g;
  const h = mid ? (mid === 'meio' ? 12 : 0) : (H[hour!] ?? Number(hour));
  const m = a || b ? Number(a ?? b) : extra ? (MIN[extra] ?? Number(extra)) : 0;
  return h > 23 || m > 59 ? null : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
/** Do jeito falado: "9h", "9:30". Sem o zero na frente, que já quer dizer de manhã. */
const say = (t: string) => (t.endsWith(':00') ? `${Number(t.slice(0, 2))}h` : `${Number(t.slice(0, 2))}${t.slice(2)}`);

export interface Change {
  text: string;
  /** A hora de antes, quando foi dita: escolhe qual dos dois treinos. */
  was?: string;
  /** Sem nada parecido marcado, é isto que se adiciona. */
  alt?: string;
}

export function changeTalk(input: string): Change {
  let s = input;
  let p = flat(s);
  // "O jantar não é às oito, é às nove", "não é às oito o jantar, é às nove".
  const not = new RegExp(`^(?:(?:[oa]s?|meu|minha) (.+?) )?nao (?:e|era|vai ser)(?: mais)? (?:as |ao )?${T}(?: (?:[oa]s?|meu|minha) ([^,]+?))?,? (?:e|e sim|vai ser|mas) (?:as |ao )?${T}$`).exec(p);
  if (not && !!not[1] !== !!not[7]) {
    const name = (not[1] ?? not[7])!;
    const at = p.indexOf(name);
    const to = clock(not.slice(8, 13));
    const was = clock(not.slice(2, 7));
    if (to && was) return { text: `muda ${s.slice(at, at + name.length)} para as ${say(to)}`, was };
  }
  // "Jantar das oito pras nove", sem verbo.
  const bare = new RegExp(`^(?:[oa]s? |meu |minha )?([a-z][a-z ]+?) (?:das|do) ${T} (?:pras|para as|pra as|pra|pro) (?:as )?${T}$`).exec(p);
  if (bare && !ASK.test(p) && !/\b(?:mudou|passou|foi|ei)\b/.test(bare[1]!)) {
    const at = p.indexOf(bare[1]!);
    const was = clock(bare.slice(2, 7));
    const to = clock(bare.slice(7, 12));
    const name = s.slice(at, at + bare[1]!.length);
    if (was && to) return { text: `muda ${name} para as ${say(to)}`, was, alt: `${name} das ${say(was)} às ${say(to)}` };
  }
  if (/\b(?:capitulos?|paginas?|nivel|fase|partes?) d[eo]\b/.test(p)) return { text: input };
  if (!ASK.test(p) && !/^(?:[oa]s?|meu|minha) .+ (?:mudou|passou|ficou|foi [a-z]+d[oa]) /.test(p)) return { text: input };
  const swap = (re: RegExp, by: (m: RegExpExecArray) => string | null): RegExpExecArray | null => {
    const m = re.exec(p);
    const v = m && by(m);
    if (!m || v === null) return null;
    s = `${s.slice(0, m.index)}${v}${s.slice(m.index + m[0].length)}`;
    p = flat(s);
    return m;
  };
  const END = '(?=$|[,.;!]| (?:da (?:manha|tarde|noite)|hoje|amanha|e|por favor|n[oa]|d[eoa] )\\b)';
  // "Pras nove", "pra nove e meia", "pras às 9:30".
  const to = swap(new RegExp(` (?:pras|pros|pra as|para as|para a|para|pra|pro)(?: as)? ${T}${END}`), (m) => {
    const t = clock(m.slice(1, 6));
    return t && ` para ${m[1] ? 'o meio-' + (m[1] === 'meio' ? 'dia' : 'noite') + (t.endsWith('30') ? ' e meia' : '') : `as ${say(t)}`}`;
  });
  // A hora de antes sai do nome.
  let was: string | undefined;
  swap(new RegExp(` (?:das|d[ao]|de|que (?:e|era|estava|tava|seria) (?:as|ao)|as) ${T}(?: da (?:manha|tarde|noite))?(?= (?:para|pra|pro)s? )`), (m) => {
    // "O capítulo de 5 para 6" não é hora: precisa do "das" ou de uma hora depois.
    if (/^ de /.test(m[0]) && !to) return null;
    was = clock(m.slice(1, 6)) ?? undefined;
    return was ? '' : null;
  });
  return { text: s, ...(was ? { was } : {}) };
}

/** "Muda o jantar pras nove e o treino pra amanhã": o verbo vale para os dois. */
export function eachChange(line: string): string {
  const p = flat(line);
  if (!ASK.test(p)) return line;
  let out = '';
  let from = 0;
  for (const m of p.matchAll(/(?:,| e) (?=(?:[oa]s?|meu|minha) [^,]+? (?:pras?|pros?|para) )/g)) {
    if (!/ (?:pras?|pros?|para) /.test(p.slice(from, m.index))) continue;
    out += `${line.slice(from, m.index)}. muda `;
    from = m.index + m[0].length;
  }
  return out + line.slice(from);
}
