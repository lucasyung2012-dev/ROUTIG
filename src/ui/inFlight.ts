import { useRef, useState, useSyncExternalStore } from 'react';

/** O que está sendo guardado agora. Vale no app todo: a mesma tarefa aparece em mais de uma tela. */
let going: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
const set = (next: ReadonlySet<string>) => {
  going = next;
  subs.forEach((f) => f());
};

/** Um toque de cada vez: enquanto `key` está sendo guardado, outro toque nele não faz nada. */
export async function once<T>(key: string, run: () => Promise<T>): Promise<T | undefined> {
  if (going.has(key)) return undefined;
  set(new Set(going).add(key));
  try {
    return await run();
  } finally {
    set(new Set([...going].filter((k) => k !== key)));
  }
}

/** Quais chaves estão esperando, para o botão mostrar que já ouviu o toque. */
export const useGoing = () =>
  useSyncExternalStore((f) => {
    subs.add(f);
    return () => void subs.delete(f);
  }, () => going);

/** A trava de um formulário: `const [busy, lock] = useLock()` e `const save = lock(async () => …)`. Vale para o botão e para o Enter. */
export function useLock() {
  const on = useRef(false);
  const [busy, setBusy] = useState(false);
  const lock =
    <A extends unknown[], R>(run: (...a: A) => Promise<R>) =>
    async (...a: A): Promise<R | undefined> => {
      if (on.current) return undefined;
      on.current = true;
      setBusy(true);
      try {
        return await run(...a);
      } finally {
        on.current = false;
        setBusy(false);
      }
    };
  return [busy, lock] as const;
}
