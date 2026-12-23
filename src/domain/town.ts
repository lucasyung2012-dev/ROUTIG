import type { DateKey } from './dates';
import { addDays, diffDays, startOfWeek, toDateKey } from './dates';
import { isOpenGoal, type Goal } from './goals';
import type { Done } from './history';
import { MARKS, routeOf, shortName } from './route';
import { plain, type RouteIcon } from './routeIcons';

/* Cada objetivo vira uma construção do parque. Quem ergue é o que a pessoa faz de verdade. */

export const THEMES = ['tower', 'stage', 'gym', 'field', 'school', 'german', 'pagoda', 'language', 'lab', 'arcade', 'bank', 'studio', 'greenhouse', 'station', 'cafe', 'workshop'] as const;
export type Theme = (typeof THEMES)[number];
/** Quantas partes tem uma construção (a torre dos livros tem um andar por capítulo). */
export const PARTS = 8;
/** Sem um fim marcado, em que vez cada parte chega: rápido no começo, com calma depois. */
export const STEPS = [1, 3, 6, 10, 16, 24, 34, 46] as const;

const BY_NAME: Array<[RegExp, Theme]> = [
  [/\b(alemao|alema|alemanha|german|deutsch)\b/, 'german'],
  [/\b(chines|mandarim|china|chinese|mandarin|japones|japanese|coreano|korean)\b/, 'pagoda'],
  [/\b(kumon|matematica|escola|provas?|vestibular|redacao|faculdade|curso|math|school|exams?)\b/, 'school'],
  [/\b(juntar|guardar|economizar|poupar|dinheiro|poupanca|reais|save|saving|savings|money)\b/, 'bank'],
  [/\b(desenvolver|programar|programacao|codigo|aplicativos?|apps?|sites?|ias?|robotica|robos?|develop|code|coding|robots?)\b/, 'lab'],
  [/\b(academia|musculacao|malhar|treinar|treino|peso|flexoes|gym|workout|muscle)\b/, 'gym'],
  [/\b(desenhar|desenho|pintar|pintura|fotografia|fotos?|videos?|filmar|escrever|artes?|draw|drawing|paint|write|photo|art)\b/, 'studio'],
  [/\b(agua|dormir|sono|meditar|meditacao|saude|respirar|horta|plantas?|water|sleep|meditate|health|garden)\b/, 'greenhouse'],
];
const BY_ICON: Record<RouteIcon, Theme> = { book: 'tower', music: 'stage', sport: 'field', study: 'school', language: 'language', code: 'lab', game: 'arcade', health: 'greenhouse', trip: 'station', food: 'cafe', party: 'cafe', task: 'workshop', habit: 'workshop', star: 'workshop' };
/** A construção que combina com o objetivo. Livro é sempre torre; no resto, a palavra diz mais que o tipo. */
export function themeFor(name: string, icon: RouteIcon, book = false): Theme {
  if (book) return 'tower';
  const p = plain(name);
  // "Estudar" e "ler" sobre um assunto continuam sendo escola e torre.
  return BY_NAME.find(([re]) => re.test(p))?.[1] ?? BY_ICON[icon];
}

export interface Built {
  id: string;
  name: string;
  icon: RouteIcon;
  theme: Theme;
  /** O que já foi feito: capítulos, passos ou vezes. `total` só quando há um fim. */
  n: number;
  total: number | null;
  unit: 'chapters' | 'steps' | 'times';
  /** Partes erguidas, de `full`. */
  parts: number;
  full: number;
  /** Quanto falta para a próxima parte; null com tudo erguido. */
  next: number | null;
  /** Dia em que o objetivo foi concluído: vira monumento. */
  doneAt: DateKey | null;
}

export function partsAt(n: number, total: number | null, theme: Theme): number {
  if (n <= 0) return 0;
  if (total === null) return STEPS.filter((s) => n >= s).length;
  if (theme === 'tower') return Math.min(n, total);
  return Math.max(1, Math.min(PARTS, Math.floor((PARTS * n) / total)));
}

type G = Pick<Goal, 'id' | 'name' | 'route' | 'milestones' | 'status' | 'doneAt' | 'createdAt' | 'deletedAt'>;
export function townOf(goals: readonly G[], done: readonly Done[], looks: Readonly<Record<string, Theme>> = {}): Built[] {
  const times = new Map<string, number>();
  // Uma vez por dia: repetir no mesmo dia não faz a construção crescer duas vezes.
  const seen = new Set<string>();
  for (const d of done) if (d.source === 'goal' && !seen.has(`${d.refId}|${d.date}`)) (seen.add(`${d.refId}|${d.date}`), times.set(d.refId, (times.get(d.refId) ?? 0) + 1));
  return goals
    .filter((g) => !g.deletedAt && (isOpenGoal(g) || g.status === 'done'))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((g) => {
      const r = routeOf(g);
      const book = r.kind === 'book' && r.books.length > 0;
      const steps = r.kind === 'steps' && g.milestones.length > 0;
      const total = book ? r.books.reduce((n, b) => n + b.chapters, 0) || null : steps ? g.milestones.length : null;
      const n = book && total ? r.books.reduce((s, b) => s + Math.min(b.read, b.chapters), 0) : steps ? g.milestones.filter((m) => m.done).length : (times.get(g.id) ?? 0);
      const theme = looks[g.id] ?? themeFor(g.name, r.icon, book);
      const full = theme === 'tower' && total ? total : PARTS;
      const over = g.status === 'done';
      const parts = over ? full : partsAt(n, total, theme);
      let next: number | null = null;
      if (parts < full) for (next = 1; partsAt(n + next, total, theme) <= parts; ) next++;
      return { id: g.id, name: shortName(g.name), icon: r.icon, theme, n, total, unit: book && !r.books.some((b) => b.unit) ? 'chapters' : book ? 'steps' : steps ? 'steps' : 'times', parts, full, next, doneAt: over ? toDateKey(new Date(g.doneAt ?? g.createdAt)) : null };
    });
}

/** A construção aberta mais perto de ganhar uma parte. */
export const nearest = (town: readonly Built[]): Built | null => [...town].filter((b) => b.next !== null).sort((a, b) => a.next! - b.next! || b.n - a.n)[0] ?? null;

/* ---------- Voltar todo dia ---------- */

/** Prêmios da sequência: um enfeite que só se ganha assim. Uma vez ganho, é para sempre. */
export const PRIZES = ['lanterns', 'campfire', 'carousel', 'wheel', 'balloon', 'dragon', 'rocket', 'castle'] as const;
export type Prize = (typeof PRIZES)[number];
export const prizeAt = (mark: number): Prize | null => PRIZES[(MARKS as readonly number[]).indexOf(mark)] ?? null;
export const isPrize = (v: unknown): v is Prize => (PRIZES as readonly unknown[]).includes(v);
export const prizesFor = (best: number): Prize[] => PRIZES.filter((_, i) => best >= MARKS[i]!);

/** A partir de quantos dias seguidos cada dia rende duas mudas. */
export const DOUBLE_FROM = 7;
/** Depois de quantos dias fora a volta é comemorada, e com quantas mudas. */
export const AWAY = 4;
export const WELCOME = 2;
export const awayDays = (days: ReadonlySet<DateKey>, today: DateKey): number => {
  const last = [...days].filter((d) => d < today).sort().at(-1);
  return last ? diffDays(today, last) - 1 : 0;
};

/** Mudas que cada dia rendeu: uma, duas com a sequência em 7 ou mais, e o presente de boas-vindas na volta. */
export function seedsEarned(days: Iterable<DateKey>, weekStartsOn: 0 | 1 = 0): number {
  let run = 0;
  let seeds = 0;
  let prev: DateKey | null = null;
  const rests = new Map<DateKey, number>();
  for (const d of [...new Set(days)].sort()) {
    const out = prev ? diffDays(d, prev) - 1 : 0;
    let broke = out > 4;
    for (let i = 1; i <= out && !broke; i++) {
      const w = startOfWeek(addDays(prev!, i), weekStartsOn);
      rests.set(w, (rests.get(w) ?? 0) + 1);
      broke = rests.get(w)! > 2;
    }
    if (broke) rests.clear();
    run = broke ? 1 : run + 1;
    seeds += (run >= DOUBLE_FROM ? 2 : 1) + (out >= AWAY ? WELCOME : 0);
    prev = d;
  }
  return seeds;
}
