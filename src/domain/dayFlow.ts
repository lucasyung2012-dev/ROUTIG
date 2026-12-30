import { isSleep } from './night';
import type { Stop } from './route';
import { passed } from './shift';

/* O desenho da rota do dia: o que já foi encolhe, o agora vem em cima e cada bloco tem o tamanho do tempo dele. */

export type FlowPart = 'any' | 'morning' | 'afternoon' | 'evening';
/** Menos que isso entre duas coisas não é tempo livre, é só o caminho. */
export const FREE_MIN = 45;

export const partAt = (at: number): FlowPart => (at < 12 * 60 ? 'morning' : at < 18 * 60 ? 'afternoon' : 'evening');

/** Feito, o que passou sem resposta, o de agora, o que tem hora, o que é quando quiser e, por fim, dormir. */
export function flowOrder<T extends Stop>(stops: readonly T[], nextKey: string | undefined, now: number): T[] {
  const rank = (s: T) => (s.done ? 0 : s.key === nextKey ? 2 : passed(s, now) ? 1 : isSleep(s.title) ? 5 : s.at !== null ? 3 : 4);
  return stops.map((s, i) => ({ s, i, r: rank(s) })).sort((a, b) => a.r - b.r || (a.r === 3 ? a.s.at! - b.s.at! : 0) || a.i - b.i).map((x) => x.s);
}

/** A altura do bloco: 15 min é um quadradinho, e de duas horas e meia em diante ele para de crescer. */
export const blockHeight = (s: Pick<Stop, 'minutes' | 'title'>): number => (isSleep(s.title) ? 44 : Math.round(44 + Math.min(Math.max(s.minutes - 15, 0), 135) * 0.6));

export interface FlowMark {
  /** A parte do dia que começa aqui. */
  part?: FlowPart;
  /** Minutos sem nada marcado antes desta parada. */
  free?: number;
}
/** O que vai escrito antes de cada parada, na mesma ordem delas. */
export function flowMarks(stops: readonly Stop[], nextKey: string | undefined, now: number): FlowMark[] {
  let cur = now;
  let part: FlowPart | undefined;
  return stops.map((s) => {
    const out: FlowMark = {};
    if (s.done || (passed(s, now) && s.key !== nextKey)) return out;
    // Dormir fecha o dia: não precisa de título.
    if (isSleep(s.title)) return out;
    if (s.at === null) {
      // O de agora já está grande em cima.
      if (s.key !== nextKey && part !== 'any') out.part = part = 'any';
      return out;
    }
    if (s.at - cur >= FREE_MIN) out.free = s.at - cur;
    const p = partAt(s.at);
    if (p !== part) out.part = part = p;
    cur = Math.max(cur, s.at + s.minutes);
    return out;
  });
}
