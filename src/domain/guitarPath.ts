import type { DateKey } from './dates';
import { plain } from './routeIcons';

/* O caminho do violão: cinco técnicas, quatro níveis em cada. O treino do dia escolhe uma. */

export const SKILLS = ['chords', 'rhythm', 'pick', 'finger', 'slap'] as const;
export type Skill = (typeof SKILLS)[number];
export const TOP = 4;
/** Dias em que precisa sair limpo para subir. */
export const CLEAN_DAYS = 2;

export interface SkillState {
  /** 1 a 4. Acima disso, concluída. */
  level: number;
  clean: number;
  last: DateKey | null;
}
export interface GuitarPath {
  skills: Partial<Record<Skill, SkillState>>;
  /** A que a pessoa escolheu para a próxima vez. */
  pick: Skill | null;
}
export const stateOf = (p: GuitarPath, s: Skill): SkillState => p.skills[s] ?? { level: 1, clean: 0, last: null };

export const isGuitar = (title: string): boolean => /\b(?:violao|guitarra|guitar|slap|fingerstyle|dedilhad[oa]|palhetada)\b/.test(plain(title));
const SAID: ReadonlyArray<readonly [Skill, RegExp]> = [
  ['slap', /\bslap\b/],
  ['finger', /\b(?:fingerstyle|dedilhad[oa]|dedilhar|fingerpicking)\b/],
  ['pick', /\b(?:palhetada|palheta|picking)\b/],
  ['rhythm', /\b(?:ritmo|batidas?|strumming)\b/],
  ['chords', /\b(?:acordes?|pestana|chords?)\b/],
];

/** A técnica de hoje: a que o nome da parada diz, a escolhida, ou a que está há mais tempo sem treino. */
export function skillToday(p: GuitarPath, title: string): Skill {
  const said = SAID.find(([, re]) => re.test(plain(title)))?.[0];
  if (said) return said;
  if (p.pick) return p.pick;
  const open = SKILLS.filter((s) => stateOf(p, s).level <= TOP);
  return [...(open.length ? open : SKILLS)].sort((a, b) => (stateOf(p, a).last ?? '').localeCompare(stateOf(p, b).last ?? ''))[0]!;
}

/** Como foi o treino. Limpo em dois dias diferentes: sobe de nível. */
export function trained(p: GuitarPath, s: Skill, date: DateKey, clean: boolean): { path: GuitarPath; up: boolean } {
  const was = stateOf(p, s);
  const again = was.last === date;
  const n = clean && !(again && was.clean > 0) ? was.clean + 1 : was.clean;
  const up = n >= CLEAN_DAYS && was.level <= TOP;
  return { up, path: { pick: null, skills: { ...p.skills, [s]: { level: up ? was.level + 1 : was.level, clean: up ? 0 : n, last: date } } } };
}

export type Part = 'warm' | 'skill' | 'song';
/** Aquecer, técnica e música, nesta ordem. A música fica por último, como prêmio. */
export function partAt(minute: number, total: number): Part {
  const warm = Math.min(5, total * 0.2);
  return minute < warm ? 'warm' : minute < warm + total * 0.4 ? 'skill' : 'song';
}
