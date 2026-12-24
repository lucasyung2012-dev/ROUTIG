/* Troféus saem só do que foi feito. Bronze, prata e ouro. */
export const TROPHY_STEPS = { streak: [7, 30, 100], books: [1, 5, 15], lessons: [5, 25, 80], songs: [1, 5, 15], gym: [4, 12, 40], focus: [10, 50, 200], goals: [1, 5, 15], tasks: [25, 100, 500], words: [50, 200, 1000] } as const;
export type TrophyKind = keyof typeof TROPHY_STEPS;
export interface Trophy {
  kind: TrophyKind;
  value: number;
  level: number;
  next: number | null;
}
export const trophies = (v: Record<TrophyKind, number>): Trophy[] =>
  (Object.keys(TROPHY_STEPS) as TrophyKind[]).map((kind) => ({ kind, value: v[kind], level: TROPHY_STEPS[kind].filter((s) => v[kind] >= s).length, next: TROPHY_STEPS[kind].find((s) => v[kind] < s) ?? null }));
