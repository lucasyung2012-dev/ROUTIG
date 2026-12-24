import type { DateKey } from '@/domain/dates';

const KEY = 'routig.dayReport.seen';
export const dayReportPath = (date: DateKey) => `/insights/weekly?dia=${date}`;
/** O último dia cujo relatório a pessoa já abriu depois de o dia acabar. */
export function dayReportSeen(date: DateKey): boolean {
  try {
    return (localStorage.getItem(KEY) ?? '') >= date;
  } catch {
    return false;
  }
}
/** Aberto no meio da tarde não conta: o dia ainda não acabou. */
export function seeDayReport(date: DateKey, today: DateKey, hour = new Date().getHours()): void {
  if (dayReportSeen(date) || (date === today && hour < 19)) return;
  try {
    localStorage.setItem(KEY, date);
  } catch {
    /* sem armazenamento */
  }
}
