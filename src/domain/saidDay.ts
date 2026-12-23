import { addDays, type DateKey } from './dates';

/** "Lanche 25 ontem" → o texto sem o dia, e o dia. Sem dia dito, é hoje. */
export function saidDay(text: string, today: DateKey): { text: string; date: DateKey } {
  const m = /(?<![\p{L}])(?:anteontem|ontem|hoje|yesterday|today)(?![\p{L}])/iu.exec(text);
  if (!m) return { text, date: today };
  const back = /^ante/i.test(m[0]) ? 2 : /^(?:ontem|yesterday)/i.test(m[0]) ? 1 : 0;
  return { text: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(), date: addDays(today, -back) };
}
