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

export function parseMoney(input: string): QuickMoney | null {
  const m = /([+-])?\s*(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:reais|real|conto|pila|r\$))?(?!\d)/i.exec(input);
  if (!m) return null;
  const raw = m[2]!;
  const amount = Number(/\.\d{3}/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.'));
  if (!(amount > 0) || amount > 10_000_000) return null;
  const rest = `${input.slice(0, m.index)} ${input.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  const f = fold(input);
  const kind = m[1] === '+' || (m[1] !== '-' && /mesada|salario|ganhei|recebi|vendi|\bpix de\b|allowance|salary|earned|received|sold/.test(f)) ? 'income' : 'expense';
  const title = rest.replace(/^(?:gastei|paguei|comprei|ganhei|recebi|spent|paid|bought)\s+/i, '').replace(/^(?:do|da|dos|das|de|no|na|com|em|um|uma|on|for|from)\s+(?:(?:meu|minha|my)\s+)?/i, '').replace(/\s+(?:de|por|no|na|com|em|for|on)$/i, '').trim();
  const name = title.charAt(0).toLocaleUpperCase() + title.slice(1);
  return { title: name.slice(0, 200), amount, kind, category: kind === 'income' ? 'income' : (CATS.find(([, r]) => r.test(f))?.[0] ?? 'other') };
}
