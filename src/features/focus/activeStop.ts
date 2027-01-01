import { useSyncExternalStore } from 'react';
import type { DateKey } from '@/domain/dates';
import type { Stop } from '@/domain/route';

/** A parada do Hoje que está no foco: fechar e abrir o app, ou trocar de tela, não perde a ligação. */
export interface ActiveStop {
  stop: Stop;
  date: DateKey;
}
const KEY = 'routig.route.active';
const subs = new Set<() => void>();
let raw: string | null | undefined;
let value: ActiveStop | null = null;

export function readActive(): ActiveStop | null {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return value;
  }
  if (now !== raw) {
    raw = now;
    try {
      value = JSON.parse(now ?? 'null') as ActiveStop | null;
    } catch {
      value = null;
    }
  }
  return value;
}
export function writeActive(a: ActiveStop | null): void {
  value = a;
  raw = a && JSON.stringify(a);
  try {
    if (raw) localStorage.setItem(KEY, raw);
    else localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento: só não lembra depois de fechar */
  }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useActiveStop = () => useSyncExternalStore(subscribe, readActive);

/** A tela da viagem está aberta e cuida ela mesma do fim do tempo: a chegada vem antes de perguntar. */
let held = false;
export const holdEnd = (on: boolean) => void (held = on);
export const endHeld = () => held;
