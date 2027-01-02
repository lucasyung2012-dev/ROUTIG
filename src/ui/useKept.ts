import { useState, type Dispatch, type SetStateAction } from 'react';

interface Kept {
  area: string;
  value: unknown;
}
const kept = new Map<string, Kept>();

/**
 * Estado que continua valendo quando a pessoa abre um item e volta: cada endereço monta a tela de novo.
 * Fica só na memória, enquanto ela estiver dentro de `area` (ex.: "/notes").
 */
export function useKept<T>(key: string, area: string, initial: () => T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key)!.value as T) : initial()));
  const set: Dispatch<SetStateAction<T>> = (next) =>
    setValue((cur) => {
      const v = typeof next === 'function' ? (next as (c: T) => T)(cur) : next;
      kept.set(key, { area, value: v });
      return v;
    });
  return [value, set];
}

/** Terminou: o que estava guardado com este começo de nome não volta. */
export function dropKept(prefix: string): void {
  for (const k of kept.keys()) if (k.startsWith(prefix)) kept.delete(k);
}

/** Saiu da área: na próxima visita ela começa limpa. */
export function forgetKept(pathname: string): void {
  for (const [k, { area }] of kept) if (area !== '/' && pathname !== area && !pathname.startsWith(`${area}/`)) kept.delete(k);
}
