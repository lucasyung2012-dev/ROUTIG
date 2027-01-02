import { isFuture, regularPast } from './pastVerbs';
import { flat, once, swap } from './swap';

/*
 * Jeitos de dizer DINHEIRO. Cada regra troca um jeito de falar por "gastei 30 reais em pizza", "ganhei 50 reais de mesada"
 * ou "comprei caderno por 20 reais", que `quickMoney.ts` já lê. Número com outra unidade ("3 copos", "20 páginas") nunca é dinheiro.
 */
const ONE: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
const TEEN: Record<string, number> = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const TEN: Record<string, number> = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const HUNDRED: Record<string, number> = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const WORD = `(?:${[ONE, TEEN, TEN, HUNDRED].flatMap((x) => Object.keys(x)).join('|')}|mil)`;
const COIN = '(?:reais|real|contos?|pilas?|pratas?|paus?)';

/** "Vinte e cinco" é 25; "vinte e cinquenta" é 20,50; "dois mil" é 2000. */
function amount(said: string): [number, number] {
  let total = 0;
  let part = 0;
  let room = 1000;
  let cents = 0;
  for (const w of said.split(/ e | /)) {
    if (w === 'mil') { [total, part, room] = [total + (part || 1) * 1000, 0, 1000]; continue; }
    const n = ONE[w] ?? TEEN[w] ?? TEN[w] ?? HUNDRED[w]!;
    // Não cabe mais no número ("vinte" e "cinquenta"): são os centavos.
    if (cents || n >= room) cents += n;
    else { part += n; room = n >= 100 ? 100 : n >= 20 ? 10 : 1; }
  }
  return [total + part, cents];
}
const num = ([n, c]: [number, number]) => (c ? `${n},${String(c).padStart(2, '0')}` : String(n));

/** Os valores por extenso e com centavos viram "20,50 reais". */
function written(s: string): string {
  s = swap(s, new RegExp(`(?<![a-z\\d,])(${WORD}(?:(?: e | )${WORD})*)(?: ${COIN})?(?: e (${WORD}(?: e ${WORD})*|\\d{1,2}) centavos| ${COIN}\\b| centavos)`), (m) => {
    if (!m[2] && / centavos$/.test(m[0])) {
      const [n, c] = amount(m[1]!);
      return c ? `${num([n, c])} reais` : `${num([0, n])} reais`;
    }
    const [n, c] = amount(m[1]!);
    return `${num([n, m[2] ? (Number(m[2]) || amount(m[2])[0]) : c])} reais`;
  });
  s = swap(s, new RegExp(`(?<![\\d,.])(\\d+)(?: ${COIN})? e (\\d{1,2}|${WORD}(?: e ${WORD})*) centavos`), (m) => `${num([Number(m[1]), Number(m[2]) || amount(m[2]!)[0]])} reais`);
  s = swap(s, /(?<![\d,.])(\d{1,2}) centavos/, (m) => `${num([0, Number(m[1])])} reais`);
  s = swap(s, new RegExp(`(?<![\\d,.])(\\d{1,3}) mil(?: ${COIN})?(?![a-z])`), (m) => `${m[1]}000 reais`);
  // "Gastei trinta e cinco e noventa no lanche": sem dizer "reais", só depois do verbo de dinheiro.
  s = swap(s, new RegExp(`(\\b(?:gastei|paguei|custou|ganhei|recebi|por) )(${WORD}(?:(?: e | )${WORD})+)(?= (?:no|na|em|num|numa|com|de|do|da|pelo|pela)\\b|$|[,.])`), (m, own) => `${own.slice(0, m[1]!.length)}${num(amount(m[2]!))} reais`);
  return swap(s, new RegExp(`(\\d) (?:contos?|pilas?|pratas?|paus)(?![a-z])`), (m) => `${m[1]} reais`);
}

const N = '(?:\\d+(?:[.,]\\d{1,2})?|\\d{1,3}(?:\\.\\d{3})+(?:,\\d{2})?)';
/** Valor com sinal de dinheiro: "30 reais", "R$ 30". */
const SURE = `(?:r\\$ ?${N}(?: reais)?|${N} (?:reais|real))(?![\\d:])`;
/** Coisas que, com um número solto do lado, são preço: "pizza 30", "uber 15". Almoço, jantar e café podem ser a hora. */
const CHEAP = '(?:lanche|pizza|sorvete|acai|hamburguer|salgado|coxinha|pastel|refrigerante|refri|suco|doce|bala|chocolate|pipoca|ifood|padaria|uber|taxi|estacionamento|gasolina|figurinhas?|coca|picole|bolo|brigadeiro|comida)';
const PERSON = '(?:(?:a |o )?(?:minha |meu )?(?:mae|pai|vo|avo|vovo|tia|tio|irma|irmao|prima|primo|madrinha|padrinho))';
/** O que não é nome de gasto. */
const NOT = /^(?:(?:ja|eu|e|hoje|ontem) )*(?:objetivo|meta|habito|tarefa|lembrete|ideia|anot|nota|lista|frase|quer|preciso|vou|tenho|tem\b|falta|quant|qual|urgente|importante|dev|nao\b|so\b|mais\b|guard|junt|econom|mesada|salario|se\b|quando|me\b|vendi|ganh|entrega|capitulo|pagina|saldo|sobr(?:ou|a|aram)\b|rest(?:a|ou|am)\b|perdi|emprest|dei|achei|tirei|troco|desconto|cofr|pote|poup)/;
const SAVE = /\b(?:pote|cofr\w*|poupanca|banco|cofrinho|caixinha|guard\w*|junt\w*|econom\w*)\b/;
const INF = /^(?:me )?(?:ir|ler|ver|dar|[a-z]{2,}(?:ar|er|ir))\b(?!^(?:bar|mar|lar|jantar|celular)\b)/;
const MEAL = /^(?:uber|jantar|celular|bar|hamburguer|lugar|colher)\b/;

const noun = (x: string) => x.replace(/^(?:n[oa]s?|d[oae]s?|em|num|numa|com|pel[oa]|pr[oa]|para|[oa]s?|uma?)\s+/i, '').replace(/^(?:[oa]s?|uma?)\s+/i, '').trim();
const plainThing = (x: string) => {
  const p = flat(x);
  return !!p && !/\d| me$/.test(p) && p.split(' ').length <= 5 && !NOT.test(p) && (!INF.test(p) || MEAL.test(p)) && !SAVE.test(p) && !p.split(' ').some((w) => (w.length > 3 && regularPast(w)) || isFuture(w) || /^(?:foi|fui|fiz|li|vi|comi|corri|dia|as|ate|que)$/.test(w));
};
const spent = (n: string, x = '') => `gastei ${n.replace(/^r\$ ?/i, '').replace(/ (?:reais|real)$/i, '')} reais${x ? ` em ${noun(x)}` : ''}`;
const got = (n: string, x = '') => `ganhei ${n.replace(/^r\$ ?/i, '').replace(/ (?:reais|real)$/i, '')} reais${x ? ` ${x}` : ''}`;

/** "Pizza 30", "30 reais de pizza", "a pizza foi 30 reais": gasto sem o verbo. `label`: a pessoa já disse "gasto". */
function price(s: string, label: boolean): string | null {
  const p = flat(s);
  const cut = (a: string, at = 0) => s.slice(p.indexOf(a, at), p.indexOf(a, at) + a.length);
  let m: RegExpExecArray | null;
  if (new RegExp(`^(?:${SURE}${label ? `|${N}` : ''})$`).test(p)) return spent(s);
  // "Pizza 30", "pizza de 30 reais".
  if ((m = new RegExp(`^(.+?) (?:de |por |a )?(${SURE}|${N})$`).exec(p))) {
    const name = s.slice(0, m[1]!.length);
    const cheap = new RegExp(`^(?:[oa] )?${CHEAP}$`).test(m[1]!) || /^\d+,\d\d$/.test(m[2]!);
    if (plainThing(name) && !/ (?:foi|deu|ficou|ficou em|saiu|saiu por|custou)$/.test(m[1]!) && (label || cheap || /reais|real|r\$/.test(m[2]!))) return spent(m[2]!, name);
  }
  // "30 reais na pizza", "20 no lanche", "30 reais pizza".
  if ((m = new RegExp(`^(${SURE}|${N}) ((?:n[oa]s?|numa?|em|com|de|d[oa]|pr[oa]) )?(.+)$`).exec(p))) {
    const name = s.slice(s.length - m[3]!.length);
    const sure = /reais|real|r\$/.test(m[1]!);
    if (plainThing(name) && (sure || (m[2] && (label || new RegExp(`^${CHEAP}$`).test(m[3]!))) || (label && m[3]!.split(' ').length < 3))) return spent(m[1]!, name);
  }
  // "A pizza foi 30 reais", "o lanche saiu por 20 reais".
  if ((m = new RegExp(`^(.+?) (?:foi|deu|ficou(?: em)?|saiu(?: por)?|custou) (${SURE}|${N})$`).exec(p))) {
    const name = s.slice(0, m[1]!.length);
    if (new RegExp(`^${PERSON}$`).test(m[1]!)) return null;
    if (plainThing(name) && (/reais|real|r\$/.test(m[2]!) || new RegExp(`^(?:[oa] )?${CHEAP}$`).test(m[1]!))) return spent(m[2]!, name);
  }
  // "Deu 20 reais o lanche".
  if ((m = new RegExp(`^(?:foi|deu|saiu|custou) (${SURE}) ((?:[oa]|n[oa]) .+)$`).exec(p)) && plainThing(noun(m[2]!))) return spent(m[1]!, cut(m[2]!, 4));
  return null;
}

/** "Lanche 20 uber 15", "pizza 30, sorvete 10 e uber 15": cada preço é um gasto. */
function prices(s: string, label: boolean): string[] | null {
  const parts = [...s.matchAll(new RegExp(`\\s*(?:,|\\be\\b|\\bmais\\b)?\\s*([\\p{L}][\\p{L} ]*?) (?:de |por )?((?:r\\$ ?)?${N}(?: reais)?)(?=$|[\\s,])`, 'giu'))];
  if (parts.length < 2 || parts.map((m) => m[0]).join('').trim() !== s.trim()) return null;
  const all = parts.map((m) => price(`${m[1]!.trim()} ${m[2]}`, label));
  return all.every(Boolean) ? (all as string[]) : null;
}

export function sayMoney(line: string): string {
  let s = written(line);
  const p0 = flat(s);
  if (!/\d/.test(p0) || !/\d+(?:[.,]\d+)?(?: reais| real|$| )/.test(p0)) return s;
  /* ---------- O dia dito no meio ---------- */
  const MV = '(?:gastei|paguei|ganhei|recebi|comprei|torrei|vendi)';
  s = once(s, /^((?:(?:hoje|ontem|eu|ja) )*)(?:acabei gastando|torrei) /, (m, own) => `${own.slice(0, m[1]!.length)}gastei `);
  s = once(s, new RegExp(`^(?:(?:ja|eu) )+(?=${MV} )`), () => '');
  s = once(s, new RegExp(`^(?:ontem (?:eu )?|(?:eu )?)(${MV}) (?=.*\\d)(.*)$`), (m, own) => {
    let rest = own.slice(own.length - m[2]!.length);
    const eve = /^ontem/.test(m[0]) || /(?:^| )ontem(?= |$)/.test(flat(rest));
    // "Gastei uns 30", "quase 20 reais", "só 30": o valor é esse.
    rest = once(rest, new RegExp(`^(?:(?:hoje|ontem|agora|uns|umas|so|quase|tipo|mais ou menos|cerca de|apenas|um total de) )+(?=(?:r\\$ ?)?\\d)`), () => '');
    if (/^(?:gastei|paguei|ganhei|recebi)$/.test(m[1]!)) {
      rest = swap(rest, /(?<=\d|reais) (?:(?:hoje|ontem|agora|so|aqui)(?: (?:de manha|a tarde|a noite|cedo))? )+(?=(?:n[oa]|em|numa?|com|de|d[oa]|pel[oa]|pr[oa]) )/, () => ' ');
      rest = swap(rest, /,? (?:hoje|ontem|agora)(?: (?:de manha|(?:a|de) tarde|(?:a|de) noite|cedo))?(?: as \d{1,2}(?::\d\d|h(?:\d\d)?)?)?$/, () => '');
    }
    return `${eve ? 'ontem ' : ''}${m[1]} ${rest}`;
  });
  /* ---------- Duas coisas na mesma frase ---------- */
  const A = `(?:r\\$ ?)?${N}(?: reais)?`;
  // "Vendi brigadeiro e ganhei 30 reais", "comprei uma pizza que custou 30 reais": é um valor só.
  s = once(s, new RegExp(`^((?:ontem )?(?:vendi|comprei) (?:(?! e |,)[a-z ])+?),? (?:(?:e|que) )?(?:(?:eu )?(?:paguei|gastei|ganhei|recebi)|custou|custaram|foi|deu|saiu(?: por)?) (${A})$`), (m, own) => `${own.slice(0, m[1]!.length)} por ${m[2]!.replace(/^r\$ ?| reais$/g, '')} reais`);
  // "Comprei 2 cadernos de 10 reais": cada um custou 10.
  s = once(s, new RegExp(`^((?:ontem )?comprei (?:[2-9]|\\d\\d) [a-z]+s) (?:de|a) (${N})( reais)?$`), (m, own) => `${own.slice(0, m[1]!.length)} ${m[2]} reais cada`);
  s = swap(s, new RegExp(`(\\b(?:gastei|paguei) ${A} n[oa] [a-z]+) (?:e )?(?:mais )?(?=${A} n[oa] [a-z])`), (m, own) => `${own.slice(0, m[1]!.length)} e `);
  const more = `(?:(?:eu )?(?:(?:ja )?(?:gastei|paguei|ganhei|recebi) (?:r\\$ ?)?\\d|(?:(?:hoje|amanha) )?(?:eu )?(?:vou|quero|preciso|tenho que) [a-z]*[aei]r\\b))`;
  s = swap(s, new RegExp(`((?:^|\\n)(?:ontem )?(?:gastei|paguei|ganhei|recebi) ${A}[^\\n]*?)(?: e|,|\\.)? (?=${more})`), (m, own) => `${own.slice(0, m[1]!.length)}\n${/^ontem/.test(m[0].trim()) && !/(?:vou|quero|preciso|tenho)/.test(flat(s).slice(m.index + own.length, m.index + own.length + 12)) ? 'ontem ' : ''}`);
  // "Tomei banho e gastei 20 no lanche". "Fui no cinema e gastei trinta" continua um gasto só.
  s = once(s, new RegExp(`^((?:eu )?(?!fui|ontem|comprei|vendi|gastei|paguei|ganhei)([a-z]+)(?: [a-z ]+?)?),? e (?=gastei (?:r\\$ ?)?\\d)`), (m, own) => (regularPast(m[2]!) || /^(?:fiz|li|vi|comi|sai)$/.test(m[2]!) ? `${own.slice(0, m[1]!.length)}\n` : null));
  if (s.includes('\n')) return s.split('\n').map((l) => l.trim()).filter(Boolean).map(sayMoney).join('\n');

  /* ---------- Entrou dinheiro ---------- */
  const p = flat(s);
  let m: RegExpExecArray | null;
  const own = (x: string) => s.slice(p.lastIndexOf(x), p.lastIndexOf(x) + x.length);
  const PIX = '(?:(?:um )?pix de )?';
  if ((m = new RegExp(`^(?:mais|\\+) (${A}) ((?:d[ea] )?(?:minha )?(?:mesada|salario))$`).exec(p))) return got(m[1]!, own(m[2]!));
  if ((m = new RegExp(`^(?:caiu|entrou|entraram|cairam) ${PIX}(${A})(?: n[oa] (?:minha )?(?:conta|banco|cofrinho))?( d[aeo] .+)?$`).exec(p))) return got(m[1]!, m[2] ? own(m[2]).trim() : '');
  if ((m = new RegExp(`^(?:entrada|receita)(?: de|:) ?(?:([a-z]+) )?(${A})$`).exec(p))) return got(m[2]!, m[1] ? `de ${own(m[1])}` : '');
  if ((m = new RegExp(`^me (?:deram|mandaram|pagaram) ${PIX}(${A})( .+)?$`).exec(p))) return got(m[1]!, m[2] ? own(m[2]).trim() : '');
  if ((m = new RegExp(`^(${PERSON}) (?:me )?(?:deu|mandou) ${PIX}(${SURE}|${/ me /.test(p) || /\bpix\b/.test(p) ? N : SURE})(?: (?:pra|para) mim)?$`).exec(p)) && (!/ me deu /.test(p) || /\bpix\b/.test(p))) return got(m[2]!, `da ${s.slice(0, m[1]!.length)}`.replace(/^da (?:a )?(?=meu|pai|avô|tio|irmão|primo|padrinho)/i, 'do ').replace(/^da a /i, 'da ').replace(/^(?:do|da) o /i, 'do '));

  /* ---------- Gasto sem o verbo ---------- */
  if (new RegExp(`^(?:(?:ontem|hoje) )?(?:eu )?${MV}\\b`).test(p) || /\?$/.test(p)) return s;
  const when = /^(ontem|hoje),? |,? (ontem|hoje)$/.exec(p);
  const eve = (when?.[1] ?? when?.[2]) === 'ontem' ? 'ontem ' : '';
  let body = when ? (when[1] ? s.slice(when[0].length) : s.slice(0, s.length - when[0].length)) : s;
  const asked = /^(?:(?:por favor|adicion(?:a|ar|e)|coloc(?:a|ar|que)|bot(?:a|ar)|anot(?:a|ar|e)|registr(?:a|ar|e)|lanca|poe|novo|nova|mais|um|uma|ai) )*(?:gastos?|despesas?|compra(?= de (?:r\$ ?)?\d))(?: de)?[:,]? (?=.*\d)/.exec(flat(body));
  const put = asked ? null : new RegExp(`^(?:coloc(?:a|ar)|bot(?:a|ar)|registr(?:a|ar)|lanca|anota|adiciona|poe)(?: ai)? (?=(?:${SURE}) (?:n[oa]|de|em|com) )`).exec(flat(body));
  if (asked ?? put) body = body.slice((asked ?? put)![0].length);
  // "Excursão 50 reais" costuma ser o que falta pagar.
  if (!asked && /^(?:a |o )?(?:excursao|passeio|viagem|mensalidade|matricula|conta|contas|boleto|divida|multa)\b(?!.*\b(?:foi|deu|ficou|saiu|custou)\b)/.test(flat(body))) return s;
  const list = prices(body, !!asked);
  if (list) return list.map((x) => eve + x).join('\n');
  const one = price(body, !!asked);
  return one ? eve + one : s;
}
