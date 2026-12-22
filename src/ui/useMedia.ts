import { useEffect, useState } from 'react';

const read = (q: string) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;

/** Acompanha uma consulta de tela (ex.: virar o iPad). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => read(query));
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const change = () => setOn(m.matches);
    change();
    m.addEventListener?.('change', change);
    return () => m.removeEventListener?.('change', change);
  }, [query]);
  return on;
}
export const usePhone = () => useMedia('(max-width: 639px)');
