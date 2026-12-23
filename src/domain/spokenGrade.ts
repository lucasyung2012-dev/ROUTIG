import type { GradingModel, Assessment } from './academy';
import { detectAssessmentType } from './academyImport';
import { diffDays, type DateKey } from './dates';
import { plain } from './routeIcons';

/*
 * A nota contada: "tirei 9,5 em matemática", "tirei 3 de 4 na PU de português".
 */
export interface SpokenGrade {
  score: number;
  max: number | null;
}

const N = '\\d{1,3}(?:[.,]\\d{1,2})?';
const HEAD = new RegExp(`^(?:(?:hoje|ontem|eu) )*(?:tirei|fiquei com|got|scored)(?: a| uma?)?(?: nota)? (${N}|zero)(?:(?: de |/| out of )(${N}))?(?: pontos?| points?)? (?:n[ao]s?|em|de|in|on|at) `);
const num = (s: string) => (s === 'zero' ? 0 : Number(s.replace(',', '.')));

export function spokenGrade(text: string): SpokenGrade | null {
  const m = HEAD.exec(plain(text).trim());
  if (!m) return null;
  const score = num(m[1]!);
  const max = m[2] ? num(m[2]) : null;
  return score > 100 || (max !== null && (max <= 0 || score > max)) ? null : { score, max };
}

/** O que sobra depois do número: "trabalho de ciências". */
export const gradeAbout = (text: string): string => {
  const flat = [...text.trim()].map((c) => (plain(c).length === 1 ? plain(c) : c)).join('');
  return text.trim().slice(HEAD.exec(flat)?.[0].length ?? 0);
};

/** Palavras que não dizem de que matéria é. "Língua Portuguesa" é português. */
const EMPTY = /^(?:linguas?|de|da|do|e|em|dos|das|a|o)$/;
const stems = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w && !EMPTY.test(w)).map((w) => w.slice(0, 5));

/** A matéria falada na frase: a que tem mais palavras em comum, com todas elas ditas. */
export function subjectIn<S extends { name: string }>(text: string, subjects: readonly S[]): S | undefined {
  const said = new Set(stems(text));
  const hits = subjects.map((s) => ({ s, w: stems(s.name) })).filter(({ w }) => w.length > 0 && w.every((x) => said.has(x))).sort((a, b) => b.w.length - a.w.length);
  return hits[1]?.w.length === hits[0]?.w.length ? undefined : hits[0]?.s;
}

/** A parte da nota dita pelo nome ou pela sigla: "na PU", "na prova parcial". */
export function partIn(text: string, model: GradingModel) {
  const t = ` ${plain(text).replace(/[^a-z0-9]+/g, ' ')} `;
  return model.method === 'sum' ? model.components.find((c) => t.includes(` ${plain(c.code)} `) || t.includes(` ${plain(c.name)} `)) : undefined;
}

type A = Pick<Assessment, 'id' | 'type' | 'date' | 'score' | 'componentId' | 'name'>;
/** A prova marcada que esta nota responde: a mais recente ainda sem nota, da mesma parte e do mesmo tipo quando foram ditos. */
export function waiting<T extends A>(text: string, list: readonly T[], on: DateKey, partId: string | null): T | undefined {
  const type = detectAssessmentType(text);
  return list
    .filter((a) => a.score === null && (!a.date || a.date <= on) && (!a.date || diffDays(a.date, on) <= 60) && (!type || a.type === type) && (!partId || !a.componentId || a.componentId === partId))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
}
