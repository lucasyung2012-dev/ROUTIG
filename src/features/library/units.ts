import type { BookUnit } from '@/domain/books';
import type { MessageKey } from '@/i18n';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** As palavras de cada divisão ("a edição", "edições"), prontas para entrar nas frases. */
export const unitWords = (t: T, unit: BookUnit = 'chapters') => {
  const one = t(`bookUnits.${unit}.one`);
  return { one, One: one.charAt(0).toLocaleUpperCase() + one.slice(1), the: t(`bookUnits.${unit}.the`), many: t(`bookUnits.${unit}.many`) };
};
/** "O Hobbit: capítulo 3" */
export const chapterName = (t: T, book: string, n: string | number, unit?: BookUnit) => t('today.chapter', { book, n, ...unitWords(t, unit) });
