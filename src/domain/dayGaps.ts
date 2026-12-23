/* O dia em linha do tempo: o que tem hora, na ordem, e os espaços livres no meio. */

export interface Slot {
  start: number;
  end: number;
}
export type DayRow<T> = { type: 'item'; item: T; clash: boolean } | ({ type: 'free' } & Slot);

/** Espaço menor que isto não é tempo livre, é intervalo. */
const LEAST = 45;

/** `from`: no dia de hoje, o que já passou não é tempo livre. */
export function dayRows<T extends { start: number | null; end: number | null }>(items: readonly T[], opts: { from?: number; day?: [number, number] } = {}): DayRow<T>[] {
  const [wake, bed] = opts.day ?? [8 * 60, 22 * 60];
  const timed = items.filter((i) => i.start !== null).sort((a, b) => a.start! - b.start! || (a.end ?? 0) - (b.end ?? 0));
  const rows: DayRow<T>[] = [];
  let at = Math.max(wake, opts.from ?? 0);
  const free = (to: number) => {
    const end = Math.min(to, bed);
    if (end - at >= LEAST) rows.push({ type: 'free', start: at, end });
  };
  let busy = -1;
  for (const i of timed) {
    free(i.start!);
    rows.push({ type: 'item', item: i, clash: i.start! < busy });
    busy = Math.max(busy, i.end ?? i.start!);
    at = Math.max(at, busy);
  }
  free(bed);
  return rows;
}
