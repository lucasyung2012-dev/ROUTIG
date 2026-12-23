import { addDays, addMonths, isDateKey, weekday, type DateKey } from './dates';
import { plain } from './routeIcons';

const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

/** "Lanche 25 ontem", "açaí 15 na segunda" → o texto sem o dia, e o dia. Sem dia dito, é hoje. Vale para o que já aconteceu: a segunda é a que passou. */
export function saidDay(text: string, today: DateKey): { text: string; date: DateKey } {
  const at = (from: number, length: number, date: DateKey) => ({ text: `${text.slice(0, from)} ${text.slice(from + length)}`.replace(/\s+/g, ' ').trim(), date });
  const m = /(?<![\p{L}])(?:anteontem|ontem|hoje|yesterday|today)(?![\p{L}])/iu.exec(text);
  if (m) return at(m.index, m[0].length, addDays(today, /^ante/i.test(m[0]) ? -2 : /^(?:ontem|yesterday)/i.test(m[0]) ? -1 : 0));
  // "Dia 10", no que já aconteceu, é o último dia 10.
  const n = /(?<![\p{L}])(?:no )?dia (\d{1,2})(?![\d/])/iu.exec(text);
  if (n && Number(n[1]) >= 1 && Number(n[1]) <= 31)
    for (let i = 0; i < 12; i++) {
      const d = `${addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7)}-${n[1]!.padStart(2, '0')}`;
      if (isDateKey(d) && d <= today) return at(n.index, n[0].length, d);
    }
  const p = [...text].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
  const w = new RegExp(`(?<![a-z])(?:n[ao] )?(${DAYS.join('|')})(?:[- ]feira)?(?: passad[ao])?(?![a-z])`).exec(p);
  // "Segunda camisa" não é dia: segunda, terça, quarta e quinta precisam do "na".
  if (!w || (/^(?:segunda|terca|quarta|quinta)$/.test(w[0]) && w.index + w[0].length < p.trimEnd().length)) return { text, date: today };
  return at(w.index, w[0].length, addDays(today, -((weekday(today) - DAYS.indexOf(w[1]!) + 7) % 7 || 7)));
}
