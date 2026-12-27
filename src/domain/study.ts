import { addDays, diffDays, type DateKey } from './dates';
import { plain } from './routeIcons';

/* Prova dividida sozinha: o estudo se espalha pelos dias antes da prova. Nada é gravado: o plano é refeito
   a cada dia, então um dia perdido só empurra a parte dele para o dia seguinte. */

export interface Exam {
  /** "event:id", "task:id" ou "assess:id". */
  key: string;
  title: string;
  date: DateKey;
  /** Quando a pessoa contou da prova: o plano não começa antes. */
  since: DateKey;
  /** O que cai, quando a pessoa anotou. */
  about?: string;
}

const EXAM = /\b(provas?|simulado|teste de|exam|quiz|midterm|test on)\b/;
export const isExamTitle = (title: string) => EXAM.test(plain(title));

/** Dias antes da prova em que cada parte entra: mais perto, mais seguido. */
const BEFORE = [1, 2, 4, 6, 9];
export function studyDays(e: Pick<Exam, 'date' | 'since'>): DateKey[] {
  return BEFORE.map((n) => addDays(e.date, -n)).filter((d) => d >= e.since).sort();
}

export type StudyStep = 'read' | 'practice' | 'summary' | 'errors' | 'final';
const STEPS: StudyStep[] = ['read', 'practice', 'summary', 'errors'];
/** A última parte é sempre a revisão; antes dela, ler, praticar, resumir e refazer o que errou. */
export const stepAt = (i: number, n: number): StudyStep => (i >= n - 1 ? 'final' : STEPS[i]!);

/** A parte que cabe neste dia, ou null (prova passou, dia de folga ou já em dia). */
export function studyFor(e: Exam, date: DateKey, done: DateKey[]): StudyStep | null {
  if (date >= e.date || done.includes(date)) return null;
  const plan = studyDays(e);
  const due = plan.filter((d) => d <= date).length;
  if (done.length >= due) return null;
  // Na véspera, a revisão, mesmo que alguma parte tenha ficado para trás.
  return diffDays(e.date, date) === 1 ? 'final' : stepAt(done.length, plan.length);
}

const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !EXAM.test(w));
/** A mesma prova anotada em dois lugares (Calendar e Academy) conta uma vez. */
export function uniqueExams(list: Exam[]): Exam[] {
  const out: Exam[] = [];
  for (const e of list) if (!out.some((o) => o.date === e.date && (words(o.title).some((w) => words(e.title).includes(w)) || plain(o.title) === plain(e.title)))) out.push(e);
  return out;
}
