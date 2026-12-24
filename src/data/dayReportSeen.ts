import { addDays, type DateKey } from '@/domain/dates';
import { loadJournalDay } from './journalRepo';

const KEY = 'routig.dayReport.seen';
export const dayReportPath = (date: DateKey) => `/insights/weekly?dia=${date}`;

/** O último dia que já fechou: fecha quando a pessoa vai dormir, ou de manhã, se ela esqueceu de marcar. */
export async function lastClosedDay(today: DateKey, now = new Date()): Promise<DateKey> {
  const hour = now.getHours();
  const yesterday = addDays(today, -1);
  const day = hour < 5 ? yesterday : today;
  // Lida sempre: com a tela aberta desde a tarde, o boa noite ainda atualiza.
  const slept = (await loadJournalDay(addDays(day, 1)))?.bed != null;
  if (hour >= 5 && hour < 18) return yesterday;
  return slept ? day : addDays(day, -1);
}
/** O último dia cujo relatório a pessoa já abriu depois de fechado. */
export function dayReportSeen(date: DateKey): boolean {
  try {
    return (localStorage.getItem(KEY) ?? '') >= date;
  } catch {
    return false;
  }
}
/** Aberto antes de dormir não conta: o dia ainda não fechou. */
export function seeDayReport(date: DateKey, closed: DateKey): void {
  if (date > closed || dayReportSeen(date)) return;
  try {
    localStorage.setItem(KEY, date);
  } catch {
    /* sem armazenamento */
  }
}
