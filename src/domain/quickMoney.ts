import { fold } from './academyImport';

/* "lanche 25" vira um gasto; "mesada 100" ou "+50" vira uma entrada. */

export interface QuickMoney {
  title: string;
  amount: number;
  kind: 'income' | 'expense';
  /** Nome da categoria sugerida (chave de tradução). */
  category: 'food' | 'transport' | 'fun' | 'school' | 'clothes' | 'gift' | 'other' | 'income';
}

const CATS: Array<[QuickMoney['category'], RegExp]> = [
  ['food', /lanche|almoco|jantar|cafe|pizza|sorvete|acai|hamburg|comida|restaurante|padaria|mercado|ifood|doce|snack|lunch|dinner|coffee|food/],
  ['transport', /uber|\b99\b|taxi|onibus|metro|trem|gasolina|estacionamento|passagem|\bbus\b|train/],
  ['fun', /cinema|filme|jogo|game|show|festa|passeio|parque|netflix|spotify|steam|movie|concert/],
  ['school', /escola|livro|caderno|caneta|material|curso|apostila|book|school/],
  ['clothes', /roupa|camisa|camiseta|tenis|calca|sapato|bone|shirt|shoes/],
  ['gift', /presente|gift/],
];

const WORD: Record<string, number> = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quinhentos: 500, mil: 1000 };
const W = Object.keys(WORD).join('|');
/** "Vinte e cinco reais" → "25 reais"; "12 e 50" → "12,50". */
const spelled = (s: string) =>
  s
    .replace(new RegExp(`(?<![a-zà-ú])((?:${W})(?: e (?:${W}))*)(?= (?:reais|real|conto|pila))`, 'gi'), (m) => String(m.toLowerCase().split(' e ').reduce((n, w) => n + (WORD[w] ?? 0), 0)))
    .replace(/(\d{1,4})(?: reais)? e (\d{2})(?: centavos)?(?!\d| (?:reais|no |na ))/g, '$1,$2')
    .replace(/(\d{1,4})(?: reais)? e (\d{2})(?= (?:no|na) )/g, '$1,$2');

/** Tira o que é quantidade: "2 cadernos", "3 copos de água", "30 minutos", "nota 10". O número que sobra pode ser preço. */
const UNITS = '(?:minutos?|min|horas?|dias?|m[eê]s|meses|semanas?|copos?|litros?|p[aá]ginas?|cap[ií]tulos?|pontos?|quilos?|kg|km|vezes|anos?|s[eé]ries|aulas?)';
export const noAmounts = (s: string): string =>
  s
    .replace(new RegExp(`(?<![\\d,.$]|r\\$ )\\b\\d{1,3} ${UNITS}(?![\\p{L}])`, 'giu'), ' ')
    .replace(/(?<![\p{L}])nota \d{1,2}(?:[.,]\d)?(?![\p{L}\d])/giu, ' ')
    .replace(/(?<![\p{L}])((?:comprei|comi|tomei|bebi|ganhei|recebi|vendi)(?: mais| s[oó])?) (?:1 (?!(?:real|conto|pila|d[aeo]s?|n[ao]s?|em|com|por|pr[ao]|e)(?![\p{L}]))\p{L}{3,}|(?:[2-9]|\d{2,3}) (?!reais|contos|pilas)\p{L}{2,}s(?![\p{L}]))/giu, '$1 ');

/** "20 no lanche e 15 no uber" são dois gastos. */
export function parseMonies(input: string): QuickMoney[] {
  // "Comprei um caderno de 20 e uma caneta de 5": o preço vem depois do nome.
  if (/^(?:eu )?comprei\b/i.test(input)) {
    const l = [...input.matchAll(/(?<![\p{L}])(?:uma?|uns|umas|o|a) ([^,\d]+?) (?:de|por) (?:r\$ ?)?(\d+(?:[.,]\d{1,2})?)(?: reais)?(?=\s*(?:$|,| e |[.!]))/giu)].map((m) => parseMoney(`comprei ${m[1]} ${m[2]} reais`)).filter((m): m is QuickMoney => !!m);
    if (l.length > 1) return l;
  }
  // "Açaí 12 e coca 6": cada coisa com o seu preço.
  const pairs = input.trim().split(/\s*,\s*(?:e\s+)?(?=\p{L})|(?<=\d(?: reais)?)\s+(?:e|mais)\s+(?=\p{L})/iu);
  if (pairs.length > 1 && pairs.every((x) => /^\p{L}[^\d]*? (?:r\$ ?)?\d+(?:[.,]\d{1,2})?(?: reais)?$/iu.test(x))) {
    const head = /^(?:eu )?(?:gastei|paguei|comprei|ganhei|recebi)/i.exec(input)?.[0] ?? '';
    const l = pairs.map((x, i) => parseMoney(i && head ? `${head} ${x}` : x)).filter((m): m is QuickMoney => !!m);
    if (l.length === pairs.length) return l;
  }
  const parts = input.split(/(?<!\d|reais|r\$)\s*(?:,|\s+e|\s+mais)\s+(?=(?:r\$\s*)?\d+(?:[.,]\d{1,2})?(?: reais)? (?:no|na|com|de|em|para|pra) )/i);
  const verb = /^(?:eu )?(?:gastei|paguei|comprei|ganhei|recebi)/i.exec(input)?.[0] ?? '';
  return parts.map((x, i) => parseMoney(i ? `${verb} ${x}` : x)).filter((m): m is QuickMoney => !!m);
}

export function parseMoney(input: string): QuickMoney | null {
  // "2 cinemas 30 cada" são 60; "dividi pizza 60 por 3" são 20.
  const each = /^(.*?)\b(\d{1,2}|duas|dois|tr[êe]s|quatro|cinco) (\p{L}[^\d]*?) (?:de |a |por )?(?:r\$ ?)?(\d+(?:[.,]\d{1,2})?)(?: reais)? cada(?: um| uma)?\s*$/iu.exec(input);
  if (each) {
    const n = Number(each[2]) || WORD[fold(each[2]!)] || 2;
    const m = parseMoney(`${each[1]}${each[3]} ${each[4]}`);
    return m && { ...m, title: `${n} ${each[3]!.trim()}`, amount: Math.round(m.amount * n * 100) / 100 };
  }
  const split = /^(?:(?:eu )?(?:dividi|rachei|dividimos|rachamos) )(.*\d(?:[.,]\d{1,2})?(?: reais)?) (?:por|em|entre|pra|para) (\d{1,2})(?: pessoas| amigos)?\s*$/i.exec(input) ?? /^(.*\d(?:[.,]\d{1,2})?(?: reais)?) dividid[oa]s? (?:por|em|entre|pra|para) (\d{1,2})(?: pessoas| amigos)?\s*$/i.exec(input);
  if (split && Number(split[2]) > 1) {
    const m = parseMoney(split[1]!);
    return m && { ...m, amount: Math.round((m.amount / Number(split[2])) * 100) / 100 };
  }
  input = spelled(input.replace(/^(?:hoje |eu |ontem )+/i, ''));
  // "Ganhei o jogo de 3 a 1" é placar.
  if (/\d+ ?(?:a|x|×) ?\d+/.test(input) && !/reais|r\$|conto/i.test(input)) return null;
  // "Tomei açaí às 4h00" é hora, não dinheiro.
  // "Comprei 2 cadernos por 20 reais", "o livro 3 por 40": o preço é o que tem "reais", ou o que vem depois de "por".
  const sure = /(?<!\d)([+-])?(?:r\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*reais)?|(?<![\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)s?)(?![\p{L}\d])/iu.exec(input) ?? (/^comprei\b.*\d.*\bpor \d/i.test(input) ? /(?<=\bpor )()(\d+(?:[.,]\d{1,2})?)(?![\p{L}\d])/iu.exec(input) : null);
  const m = sure ?? /([+-])?\s*(?:r\$\s*)?(?<!\d|\dh|\d:)(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:reais|real|conto|pila|r\$))?(?!\d|:\d| ?h(?:\d|oras?\b|\b))/i.exec(input);
  if (!m) return null;
  const raw = (sure ? (m[2] ?? m[3]) : m[2])!;
  const amount = Number(/\.\d{3}/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.'));
  if (!(amount > 0) || amount > 10_000_000) return null;
  const rest = `${input.slice(0, m.index)} ${input.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  const f = fold(input);
  const kind = m[1] === '+' || (m[1] !== '-' && /mesada|salario|ganhei|\bme (?:deu|deram|pagou|mandou)\b|recebi|vendi|\bpix de\b|allowance|salary|earned|received|sold/.test(f)) ? 'income' : 'expense';
  const title = rest.replace(/\s+(?:no|na|em|de|com|pelo|por) (?:d[ée]bito|cr[ée]dito|pix|dinheiro|cart[ãa]o)(?: de (?:d[ée]bito|cr[ée]dito))?(?![\p{L}])/iu, '').replace(/\s+me (?:deu|deram|pagou|pagaram|mandou)(?= )/i, '').replace(/\s+(?:custou|custaram|foi|deu|me deu|me deram|me pagou|me mandou)$/i, '').replace(/^(?:gastei|paguei|vendi|comprei|comi|bebi|tomei|almocei|lanchei|jantei|ganhei|recebi|dividi|rachei|spent|paid|bought)\s+/i, '').replace(/^(?:do|da|dos|das|de|no|na|nos|nas|num|numa|nuns|numas|pelo|pela|pelos|pelas|pra|pro|para|com|em|um|uma|uns|umas|on|for|from)\s+(?:(?:meu|minha|my)\s+)?|^(?:o|a|meu|minha)\s+/i, '').replace(/^(?:meu|minha)\s+/i, '').replace(/\s+(?:de|por|no|na|com|em|for|on)$/i, '').replace(/ de (?=com )/i, ' ').trim();
  const name = title.charAt(0).toLocaleUpperCase() + title.slice(1);
  return { title: name.slice(0, 200), amount, kind, category: kind === 'income' ? 'income' : (CATS.find(([, r]) => r.test(f))?.[0] ?? 'other') };
}
