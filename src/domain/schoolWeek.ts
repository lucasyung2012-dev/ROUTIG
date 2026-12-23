import { addDays, type DateKey } from './dates';
import { studyFor, type Exam, type StudyStep } from './study';
import { plain } from './routeIcons';

/** Uma coisa da escola num dia: a prova, a entrega ou a parte do estudo. */
export interface SchoolThing {
  kind: 'exam' | 'work' | 'study';
  /** A prova ou o trabalho de onde veio: "assess:id", "event:id", "task:id". */
  key: string;
  title: string;
  step?: StudyStep;
}
export interface SchoolDay {
  date: DateKey;
  things: SchoolThing[];
}
export interface Work {
  key: string;
  title: string;
  date: DateKey;
}

const WORK = /\b(trabalho|licao|dever|redacao|seminario|apresentacao|homework|assignment|essay|projeto de (?:ciencias|historia|geografia|matematica|portugues|ingles|arte)|entregar)\b/;
export const isWorkTitle = (title: string) => WORK.test(plain(title));

/** Os próximos sete dias: o que vence e o que estudar em cada um, como se nenhum dia falhasse. */
export function schoolWeek(exams: readonly Exam[], works: readonly Work[], studied: ReadonlyArray<{ key: string; date: DateKey }>, today: DateKey): SchoolDay[] {
  const days = Array.from({ length: 7 }, (_, i): SchoolDay => ({ date: addDays(today, i), things: [] }));
  const at = new Map(days.map((d) => [d.date, d.things]));
  for (const e of exams) at.get(e.date)?.push({ kind: 'exam', key: e.key, title: e.title });
  for (const w of works) at.get(w.date)?.push({ kind: 'work', key: w.key, title: w.title });
  for (const e of exams) {
    const done = studied.filter((s) => s.key === e.key).map((s) => s.date);
    for (const d of days) {
      const step = studyFor(e, d.date, done);
      if (!step) continue;
      d.things.push({ kind: 'study', key: e.key, title: e.title, step });
      done.push(d.date);
    }
  }
  return days;
}
