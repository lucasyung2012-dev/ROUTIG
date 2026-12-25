import { swap } from './swap';

/*
 * "Umas 3h30, 4h00 eu tomei açaí": quem fala duas horas coladas está em dúvida, e não contando duas coisas.
 * Vale a primeira, como hora aproximada; antes, a segunda sobrava no nome.
 */
const SOFT = '(?:(?:umas|uns|tipo|la pel[ao]s|pel[ao]s|(?:por |em |a )?volta d[ae]s?|perto das|mais ou menos|aproximadamente|quase|as),? )+';
const TIME = '(\\d{1,2})(?:h(\\d\\d)?|:(\\d\\d)| ?horas?|(?= e meia))(?: e (meia))?(?: da (?:noite|tarde|manha))?';
const START = '(?:^|[\\n,.;] ?|\\b(?:ai|e|depois|entao|dai|hoje|ontem) )';

const LASTS = '(?:estudei|toquei|li|joguei|treinei|dormi|programei|fiquei|assisti|trabalhei|ensaiei|pratiquei|andei|corri)';

const HOUR = '\\d{1,2}(?:h\\d\\d|:\\d\\d|h| ?horas?)?(?: e meia)?';
const same = (a: string, b: string) => {
  const n = (x: string) => /^(\d+)\D*?(\d\d)?(?:\D*?(meia))?$/.exec(x)!.slice(1).map((v) => (v === 'meia' ? '30' : v));
  const [[h1, m1, k1], [h2, m2, k2]] = [n(a), n(b)];
  return h1 === h2 && Number(m1 ?? k1 ?? 0) === Number(m2 ?? k2 ?? 0);
};

const mins = (h?: string, a?: string, b?: string, half?: string) => Number(h) * 60 + (half ? 30 : Number(a ?? b ?? 0));
/** Até uma hora de diferença; "11h30, meio-dia" chega aqui já em número. */
const near = (a: number, b: number) => b > a && b - a <= 60;

/** "Almocei em família, que acabou por volta das 14:50" diz o fim, e não o começo. */
export function endSaid(input: string): string {
  const end = `(?:,? (?:que|e|e (?:isso|ele|ela)) |, )(?:so )?(?:acabou|terminou|durou ate|foi ate) (?:(?:por|em) volta d[ae]s? |la pel[ao]s? |perto das |mais ou menos |quase )*(?:as |a |umas |ao )?(?=\\d{1,2}(?::\\d\\d|\\s?h)?(?!\\d)|mei[oa][- ])`;
  let s = swap(input, new RegExp(`\\b(?:depois|apos) d[eo] (almoco|jantar|lanche)((?: (?!que\\b)[a-z]+){0,4})(?=${end})`), (m, own) => `${{ almoco: 'almocei', jantar: 'jantei', lanche: 'lanchei' }[m[1]!]}${own.slice(m[0].indexOf(m[1]!) + m[1]!.length).slice(0, m[2]!.length)}`);
  // "O almoço acabou às 14:50", "o almoço foi até 14:50".
  s = swap(s, /(?<=^|[\n.;,] ?)(?:hoje )?(?:[oa] |meu )?(almoco|jantar|lanche)((?: (?!que\b|e\b)[a-z]+){0,4}?) (?:so )?(?:(?:acabou|terminou) (?:(?:por|em) volta d[ae]s? |la pel[ao]s? |as |a |umas |ao )+|(?:foi|durou) ate (?:as |a |umas |ao |o )*)(?=\d|mei[oa][- ])/, (m, own) => `${{ almoco: 'almocei', jantar: 'jantei', lanche: 'lanchei' }[m[1]!]}${own.slice(m[0].indexOf(m[1]!) + m[1]!.length).slice(0, m[2]!.length)} até ${/volta|la pel|umas/.test(m[0]) ? 'umas ' : ''}`);
  s = swap(s, new RegExp(end), (m) => (/volta|la pel|perto|mais ou|quase|umas/.test(m[0]) ? ' até umas ' : ' até '));
  return s;
}
export function aboutTime(input: string): string {
  // "Por volta das 4", "perto das 4 horas", "lá pelas 4": tudo vira "umas 4h".
  let s = swap(input, /\b(?:por|em|a) volta da hora do (almoco|jantar)\b/, (m) => (m[1] === 'almoco' ? 'umas 12h30' : 'umas 20h'));
  s = swap(s, /\b(?:(?:por |em |a )?volta d[ae]s?|perto das|la pel[ao]s|quase as) (?:umas |as )?(\d{1,2})(?!\d)(?=( ?h\b| ?horas?\b|h\d|:\d)?)( ?horas?\b)?/, (m) => `umas ${m[1]}${m[3] || !m[2] ? 'h' : ''}`);
  s = swap(s, new RegExp(`(${START})quase (?=\\d{1,2}(?:h| ?horas?|:\\d\\d) (?:eu |a gente ))`), (m, own) => `${own.slice(0, m[1]!.length)}umas `);
  s = swap(s, /\bumas (\d{1,2})(?=,? (?:ou )?umas \d)/, (m) => `umas ${m[1]}h`);
  // "Por volta das 3h30, volta das 3h30, 4 horas": a pessoa repetiu a mesma hora enquanto pensava.
  s = swap(s, new RegExp(`\\b(${SOFT})(${HOUR}),? (?:ou )?(?:${SOFT})?(${HOUR})(?![\\dh:])`), (m, own) => (same(m[2]!, m[3]!) ? own.slice(0, m[1]!.length + m[2]!.length) : null));
  // "Umas 3h30, 4h00": no começo da frase, ou fechando a frase ("toquei violão umas 3h30, 4h00").
  s = swap(s, new RegExp(`(${START})(?:${SOFT})?${TIME}(?:,? ou|,)? (?:${SOFT})?${TIME}(?![\\dh:])(?! (?:ate|as|a) \\d)(?:,(?= ))?`), (m, own) => {
    const [a, b] = [mins(m[2], m[3], m[4], m[5]), mins(m[6], m[7], m[8], m[9])];
    return near(a, b) ? `${own.slice(0, m[1]!.length)}umas ${clock(a)}` : null;
  });
  s = swap(s, new RegExp(`\\b${SOFT}${TIME}(?:,? ou|,)? (?:${SOFT})?${TIME}(?=\\s*(?:$|[\\n,.;]))`), (m) => {
    const [a, b] = [mins(m[1], m[2], m[3], m[4]), mins(m[5], m[6], m[7], m[8])];
    return near(a, b) ? `umas ${clock(a)}` : null;
  });
  // "Estudei umas 3, 4 horas" é quanto durou.
  s = swap(s, new RegExp(`(\\b${LASTS}\\b[a-z ]*?) (?:por )?(?:umas )?(\\d{1,2})(?:,? ou|,) (\\d{1,2}) ?h(?:oras?)?(?=\\s*(?:$|[\\n,.;]))`), (m, own) => (Number(m[3]) === Number(m[2]) + 1 ? `${own.slice(0, m[1]!.length)} por ${m[2]} horas` : null));
  // "Tomei açaí 4h00": o ditado escreve a hora assim. No que dura ("estudei 2h00"), continua sendo duração.
  s = swap(s, /(?<=^|[\n,.;] ?)([^\n,.;]*[a-z]{3,}) (\d{1,2}h00)(?=\s*(?:$|[\n,.;]))/, (m, own) => (new RegExp(`\\b(?:${LASTS}|durou|durante|por|ate|desde|umas|pelas|das|vou|irei|quero)\\b`).test(m[1]!) ? null : `${own.slice(0, m[1]!.length)} às ${m[2]}`));
  // "Umas 5, 6 horas": sem o "h", só quando não pode ser duração ("estudei umas 3, 4 horas").
  s = swap(s, new RegExp(`(${START}|\\b(?:vou|irei) (?:n[ao]|pr[ao]|ao?) [a-z ]+? )${SOFT}(\\d{1,2})(?:,? ou|,)? (\\d{1,2}) ?h(?:oras?)?\\b(?! e meia)`), (m, own) => (Number(m[3]) === Number(m[2]) + 1 ? `${own.slice(0, m[1]!.length)}umas ${m[2]}h` : null));
  // "Entre 3h30 e 4h00 eu tomei açaí".
  s = swap(s, new RegExp(`(${START})entre (?:as )?(\\d{1,2}(?:h\\d\\d|:\\d\\d|h| ?horas)?(?: e meia)?) e (?:as )?(\\d{1,2}(?:h\\d\\d|:\\d\\d|h| ?horas)(?: e meia)?)(?![\\dh:])`), (m, own) => `${own.slice(0, m[1]!.length)}das ${m[2]} às ${m[3]}`);
  return s;
}

const clock = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
