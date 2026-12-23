import { emptyAssessmentInput, periodForDate, type AcademicPeriod, type Assessment, type AssessmentInput, type Subject } from '@/domain/academy';
import { detectAssessmentType } from '@/domain/academyImport';
import type { DateKey } from '@/domain/dates';
import { gradeAbout, partIn, spokenGrade, subjectIn, waiting } from '@/domain/spokenGrade';
import { createAssessment, softDeleteAssessment, updateAssessment } from './academyRepo';
import { getDb } from './db';

export interface GradeTarget {
  subject: Subject;
  score: number;
  max: number;
  /** A prova que já estava marcada, ou nada quando a nota entra como nova. */
  cur: Assessment | null;
  input: AssessmentInput;
}

const inputOf = ({ subjectId, periodId, componentId, name, type, date, time, maxScore, score, weight, notes, topics, contentIds, noteIds }: Assessment): AssessmentInput => ({ subjectId, periodId, componentId, name, type, date, time, maxScore, score, weight, notes, topics, contentIds, noteIds });

/** O último período que já começou, para o dia que cai entre dois. */
const periodOf = (periods: AcademicPeriod[], on: DateKey) => periodForDate(periods, on) ?? periods.filter((p) => p.start && p.start <= on).at(-1)?.id ?? periods[0]?.id ?? null;

/** Para onde vai "tirei 9,5 em matemática", ou nada quando a matéria não existe no ano. */
export async function gradeTarget(text: string, on: DateKey, nameOf: (subject: string) => string): Promise<GradeTarget | null> {
  const said = spokenGrade(text);
  if (!said) return null;
  const db = getDb();
  const years = await db.academicYears.filter((y) => !y.deletedAt).toArray();
  const year = years.find((y) => y.current) ?? years[0];
  if (!year) return null;
  const subject = subjectIn(text, await db.subjects.where('yearId').equals(year.id).filter((s) => !s.deletedAt).toArray());
  if (!subject) return null;
  const model = subject.model ?? year.model;
  const part = partIn(text, model);
  const list = await db.assessments.where('subjectId').equals(subject.id).filter((a) => !a.deletedAt).toArray();
  const type = detectAssessmentType(text);
  const about = gradeAbout(text).replace(/[.!]+$/, '');
  const name = part ? part.name : type ? about.charAt(0).toUpperCase() + about.slice(1) : nameOf(subject.name);
  // A mesma nota dita de novo no mesmo dia é uma correção.
  const cur = waiting(text, list, on, part?.id ?? null) ?? list.find((a) => a.date === on && a.name === name) ?? null;
  // Sem dizer de quanto: vale o máximo da prova marcada, o da parte ou 10, o primeiro em que a nota cabe.
  const max = said.max ?? [cur?.maxScore, part?.max, model.scale, 10, 100].find((m) => !!m && m >= said.score) ?? 100;
  const { score } = said;
  if (cur) return { subject, score, max, cur, input: { ...inputOf(cur), score, maxScore: max, componentId: cur.componentId ?? part?.id ?? null } };
  return { subject, score, max, cur, input: { ...emptyAssessmentInput(subject.id, periodOf(year.periods, on)), name, type: type ?? 'test', date: on, componentId: part?.id ?? null, maxScore: max, score } };
}

export async function saveGrade(g: GradeTarget): Promise<() => Promise<unknown>> {
  if (g.cur) {
    const before = inputOf(g.cur);
    await updateAssessment(g.cur.id, g.input);
    return () => updateAssessment(g.cur!.id, before);
  }
  const a = await createAssessment(g.input);
  return () => softDeleteAssessment(a.id);
}
