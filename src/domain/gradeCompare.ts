import { periodGrade, periodResultId, type AcademicYear, type Assessment, type PeriodResult, type Subject } from './academy';

export interface GradeCell {
  value: number;
  passing: boolean;
  /** O ano ainda não tem todos os períodos com nota. */
  partial: boolean;
}
export interface CompareRow {
  key: string;
  /** Matéria do ano aberto, para abrir ao tocar. */
  id: string | null;
  name: string;
  color: string;
  cells: Array<GradeCell | null>;
  /** Da penúltima nota para a última; null quando só há uma. */
  change: number | null;
}
export interface Comparison {
  columns: string[];
  rows: CompareRow[];
  means: Array<number | null>;
  scale: number;
}
interface Books {
  years: readonly AcademicYear[];
  subjects: readonly Subject[];
  assessments: readonly Assessment[];
  results: readonly PeriodResult[];
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const r1 = (n: number) => Math.round(n * 100) / 100;

/** As notas de uma matéria, período por período, na escala pedida. Matérias e anos podem usar escalas diferentes. */
function periodsOf(b: Books, year: AcademicYear, s: Subject, scale: number): Array<GradeCell | null> {
  const model = s.model ?? year.model;
  return year.periods.map((p) => {
    const g = periodGrade(model, b.assessments.filter((a) => !a.deletedAt && a.subjectId === s.id && a.periodId === p.id), b.results.find((r) => r.id === periodResultId(s.id, p.id)) ?? null);
    return g.status === 'ok' && model.scale > 0 ? { value: r1((g.value / model.scale) * scale), passing: g.passing, partial: false } : null;
  });
}

function finish(columns: string[], rows: Omit<CompareRow, 'change'>[], scale: number): Comparison | null {
  const full = rows
    .filter((r) => r.cells.some(Boolean))
    .map((r) => {
      const v = r.cells.flatMap((c) => (c ? [c.value] : []));
      return { ...r, change: v.length > 1 ? r1(v.at(-1)! - v.at(-2)!) : null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const means = columns.map((_, i) => {
    const v = full.flatMap((r) => (r.cells[i] ? [r.cells[i]!.value] : []));
    return v.length ? r1(v.reduce((n, x) => n + x, 0) / v.length) : null;
  });
  // Uma coluna só não compara nada.
  return means.filter((m) => m !== null).length > 1 ? { columns, rows: full, means, scale } : null;
}

/** Um período do ano contra o outro. */
export function comparePeriods(b: Books, year: AcademicYear): Comparison | null {
  const scale = year.model.scale;
  const rows = b.subjects.filter((s) => !s.deletedAt && s.yearId === year.id).map((s) => ({ key: s.id, id: s.id, name: s.name, color: s.color, cells: periodsOf(b, year, s, scale) }));
  return finish(year.periods.map((p) => p.name), rows, scale);
}

/** O ano aberto e até dois anteriores, matéria por matéria. O nome liga as matérias de um ano às do outro. */
export function compareYears(b: Books, year: AcademicYear): Comparison | null {
  const scale = year.model.scale;
  const years = b.years.filter((y) => !y.deletedAt && y.label.localeCompare(year.label, undefined, { numeric: true }) <= 0).sort((a, c) => a.label.localeCompare(c.label, undefined, { numeric: true })).slice(-3);
  const rows = new Map<string, Omit<CompareRow, 'change'>>();
  years.forEach((y, i) => {
    for (const s of b.subjects.filter((x) => !x.deletedAt && x.yearId === y.id)) {
      const got = periodsOf(b, y, s, scale);
      const ok = got.flatMap((c) => (c ? [c] : []));
      if (!ok.length) continue;
      const key = fold(s.name);
      const row = rows.get(key) ?? { key, id: null, name: s.name, color: s.color, cells: years.map(() => null) };
      const model = s.model ?? y.model;
      const value = r1(ok.reduce((n, c) => n + c.value, 0) / ok.length);
      row.cells[i] = { value, passing: value >= r1((model.passing / model.scale) * scale), partial: ok.length < got.length };
      if (y.id === year.id) Object.assign(row, { id: s.id, name: s.name, color: s.color });
      rows.set(key, row);
    }
  });
  return finish(years.map((y) => y.label), [...rows.values()], scale);
}
