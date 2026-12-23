import type { DateKey } from './dates';
import { longDays, parseQuick } from './quickParse';
import { plain } from './routeIcons';

export interface QuickHabit {
  title: string;
  times: number | null;
  /** Vezes por mês. */
  month?: number;
  weekdays: number[];
  time: string | null;
}
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** "Nadar segunda e quarta", "correr 3x por semana", "meditar 10 min às 7h": os dias e a hora não são parte do nome. */
export function parseHabit(input: string, today: DateKey): QuickHabit | null {
  let text = longDays(input).replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const m = /,?\s+(\d{1,2}|uma?|duas|dois|tr[êe]s) ?(?:x|vez(?:es)?) (?:por|ao|no|a cada) m[êe]s(?!\p{L})/iu.exec(text) ?? /,?\s+tod[oa]s? (?:o |os )?m[êe]s(?:es)?(?!\p{L})/iu.exec(text);
  if (m) {
    const n = m[1] ? Number(m[1]) || ({ dois: 2, duas: 2, tres: 3 } as Record<string, number>)[plain(m[1])] || 1 : 1;
    return { title: cap(`${text.slice(0, m.index)}${text.slice(m.index + m[0].length)}`.trim()), times: null, month: Math.min(28, n), weekdays: [], time: null };
  }
  // Quanto tempo dura fica no nome; a hora do dia, não.
  const long = /\s(?:por )?\d{1,3} ?(?:min(?:utos?)?|horas?)(?!\p{L})/iu.exec(text);
  if (long) text = text.replace(long[0], ' qqlong');
  const q = parseQuick(text.replace(/(?<!tod[ao]s? (?:[ao]s )?)(?<!\p{L})(?=(?:(?:domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)s?(?:-feira)?(?:,| e|$)))/iu, 'toda '), today);
  if (!q) return null;
  const said = q.repeat.length > 0 || q.perWeek !== null || q.time !== null;
  const title = (said ? q.title : text).replace(/ ?qqlong/i, long?.[0] ?? '');
  return { title: cap(title.trim()), times: q.perWeek && q.perWeek < 7 ? q.perWeek : null, weekdays: q.repeat.length === 7 ? [] : q.repeat, time: q.time };
}
