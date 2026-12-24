import { useEffect, useRef, useSyncExternalStore } from 'react';

interface Add {
  label: string;
  run: () => void;
}
let current: Add | null = null;
const listeners = new Set<() => void>();
const put = (a: Add | null) => {
  current = a;
  listeners.forEach((f) => f());
};

/** A página do módulo entrega o formulário completo, e ele abre pelo cartão do topo: um lugar só para adicionar. */
export function useModuleAdd(label: string | null, run: () => void): void {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!label) return;
    const mine: Add = { label, run: () => latest.current() };
    put(mine);
    return () => {
      if (current === mine) put(null);
    };
  }, [label]);
}

export const useCurrentAdd = (): Add | null =>
  useSyncExternalStore(
    (f) => (listeners.add(f), () => void listeners.delete(f)),
    () => current,
  );
