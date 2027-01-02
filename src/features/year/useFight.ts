import { useLiveQuery } from 'dexie-react-hooks';
import { loadHistory } from '@/data/historyRepo';
import { changeMyYear, loadMyYear } from '@/data/myYearRepo';
import { type DateKey } from '@/domain/dates';
import { bossMonth, bossTurn, fightOf, yearFor } from '@/domain/myYear';

/** O ano, o chefão da vez e quanto falta para vencer. */
export function useFight(today: DateKey) {
  const year = yearFor(today);
  const month = bossMonth(year, today);
  return useLiveQuery(async () => {
    const data = await loadMyYear(year);
    // Nos últimos dias de dezembro o plano já é o do ano que vem, mas o chefão de dezembro ainda vale.
    const thisYear = +today.slice(0, 4);
    const now = thisYear === year ? data : await loadMyYear(thisYear);
    const done = [...Object.values(data.bosses), ...Object.values(now.bosses)].some((b) => b.auto) ? await loadHistory() : [];
    const fight = (m: string) => (data.bosses[m] ? fightOf(data.bosses[m], `${year}-${m}`, today, done) : null);
    const at = bossTurn(today, now);
    const boss = (at.year === year ? data : now).bosses[at.month];
    const turn = { ...at, boss, fight: boss ? fightOf(boss, `${at.year}-${at.month}`, today, done) : null };
    return { year, month, data, fight, turn };
  }, [year, month, today]);
}

/** Dá (ou tira) o golpe de hoje. */
export const hitBoss = (year: number, month: string, today: DateKey, on: boolean) =>
  changeMyYear(year, (y) => {
    const b = y.bosses[month];
    if (b) b.hits = on ? [...new Set([...b.hits, today])] : b.hits.filter((d) => d !== today);
    return y;
  });
