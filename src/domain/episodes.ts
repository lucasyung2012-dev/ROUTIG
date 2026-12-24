import { addDays, startOfWeek, type DateKey } from './dates';
import { plain } from './routeIcons';

export interface Episode {
  monday: DateKey;
  season: number;
  number: number;
  /** O que mais marcou a semana e quantas vezes. */
  star: string | null;
  count: number;
  total: number;
}
const DULL = /^(?:acordar|dormir|almocar|jantar|tomar banho|banho|escovar|tomar cafe|beber agua|wake|sleep|lunch|dinner|shower)\b/;
/** Cada semana é um episódio; cada ano com registro, uma temporada. O nome sai do que mais apareceu e é menos comum nas outras semanas. */
export function episodes(history: ReadonlyArray<{ date: DateKey; title: string }>, today: DateKey, count = 4): Episode[] {
  if (!history.length) return [];
  const first = history.reduce((m, d) => (d.date < m ? d.date : m), history[0]!.date);
  const weeks = new Map<DateKey, Map<string, { title: string; n: number }>>();
  const everywhere = new Map<string, number>();
  for (const h of history) {
    const w = startOfWeek(h.date, 1);
    const m = weeks.get(w) ?? weeks.set(w, new Map()).get(w)!;
    const k = plain(h.title.trim());
    const cur = m.get(k);
    if (cur) cur.n++;
    else {
      m.set(k, { title: h.title.trim(), n: 1 });
      everywhere.set(k, (everywhere.get(k) ?? 0) + 1);
    }
  }
  const all = weeks.size;
  const out: Episode[] = [];
  for (let w = startOfWeek(today, 1); w >= startOfWeek(first, 1) && out.length < count; w = addDays(w, -7)) {
    const m = weeks.get(w);
    const best = m && [...m].filter(([k]) => !DULL.test(k)).sort(([a, x], [b, y]) => y.n * (1 + Math.log(all / everywhere.get(b)!)) - x.n * (1 + Math.log(all / everywhere.get(a)!)) || a.localeCompare(b))[0]?.[1];
    // A quinta-feira diz de que ano é a semana.
    const year = Number(addDays(w, 3).slice(0, 4));
    let start = startOfWeek(`${year}-01-04`, 1);
    const from = startOfWeek(first, 1);
    if (from > start) start = from;
    out.push({ monday: w, season: year - Number(addDays(from, 3).slice(0, 4)) + 1, number: Math.round((Date.parse(w) - Date.parse(start)) / 6048e5) + 1, star: best?.title ?? null, count: best?.n ?? 0, total: m ? [...m.values()].reduce((n, x) => n + x.n, 0) : 0 });
  }
  return out;
}
/** "Ler Hunger Games" vira "Aquela de ler Hunger Games"; um nome vira "Aquela com Dentista". */
export const isVerb = (title: string) => /^[a-zà-ú]*(?:ar|er|ir|or|ôr)$/i.test(title.split(' ')[0] ?? '');
