import { addDays, type DateKey } from './dates';
import type { JournalDay } from './journal';
import { plain } from './routeIcons';

/** "Dormir", "ir dormir", "dormir cedo". "Me arrumar para dormir" é outra coisa. */
export const isSleep = (title: string) => /^(?:(?:hora de|vou|ir|go to) )*(?:dormir(?: (?:cedo|bem|mais))?|deitar|para a cama|pra cama|sleep|bed)$/.test(plain(title).trim());
/** "Dormir à meia-noite" de hoje é o fim de hoje, e não o começo: passa das 24h para ficar no fim da rota. */
export const nightAt = (title: string, min: number) => (min < 5 * 60 && /\b(?:dormir|deitar|cama|sleep|bed)\b/.test(plain(title)) ? min + 1440 : min);
/** Das 18h às 6h. Fora disso é cochilo, que não conta como a noite. */
export const isBedtime = (min: number) => min >= 18 * 60 || min < 6 * 60;
/** A noite fica na folha do dia em que a pessoa acorda. */
export const nightOf = (today: DateKey, min: number): DateKey => (min >= 12 * 60 ? addDays(today, 1) : today);
/** De manhã, com a hora de dormir guardada e sem a de acordar: falta um toque. */
export const justWoke = (d: Pick<JournalDay, 'bed' | 'wake'> | null | undefined, min: number): boolean => !!d && d.bed !== null && d.wake === null && min >= 4 * 60 && min < 15 * 60 && min !== d.bed;
/** Ir dormir de madrugada fecha o dia que passou: não conta como começo do dia novo. */
export const isLateSleep = (title: string, at: Date) => at.getHours() < 5 && isSleep(title);
