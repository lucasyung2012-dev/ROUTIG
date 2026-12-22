import { getDb } from './db';
import { defaultGradingModel, emptyAssessmentInput, type AcademicYear } from '@/domain/academy';
import { fold } from '@/domain/academyImport';
import { newId } from '@/domain/ids';
import type { ReportCard } from '@/domain/reportCard';
import { createAssessment, createSubject, createYear, updateAssessment, updateSubject, updateYear } from './academyRepo';

const COLORS = ['#7357F6', '#438BEA', '#E5484D', '#30A46C', '#F59E0B', '#EC6695', '#16B8A6', '#F76B15', '#8E4EC6', '#0E8F83', '#A0522D', '#5B5F73'];

export interface ReportResult {
  subjects: number;
  grades: number;
  /** Matérias que já tinham provas lançadas uma a uma: a média do boletim não entra por cima. */
  kept: string[];
}

/**
 * Guarda o boletim: cria o ano, as matérias que faltam e a média de cada período. Colar de novo atualiza as
 * mesmas médias. Período com provas lançadas à mão não é tocado.
 */
export async function saveReportCard(card: ReportCard, yearId: string | null, text: { mean: string; period: string; label: string }): Promise<ReportResult> {
  const db = getDb();
  const average = { ...defaultGradingModel(), method: 'average' as const, components: [], scale: card.scale, passing: card.scale * 0.6, recovery: { enabled: false, cap: card.scale * 0.6 }, bonus: { enabled: false, max: 0, above: 0 } };
  let year: AcademicYear | undefined = yearId ? await db.academicYears.get(yearId) : undefined;
  if (!year) {
    const n = Math.max(1, card.columns.length);
    const names = Array.from({ length: Math.max(n, card.columns.length ? n : 4) }, (_, i) => (/[a-z]{2}/i.test(card.columns[i] ?? '') ? card.columns[i]! : `${i + 1}º ${text.period}`));
    year = await createYear({ label: text.label, institution: '', grade: '', periods: names.map((name) => ({ id: newId('per'), name, start: null, end: null })), model: average });
  } else if (year.periods.length < card.columns.length) {
    const extra = card.columns.slice(year.periods.length).map((c, i) => ({ id: newId('per'), name: /[a-z]{2}/i.test(c) ? c : `${year!.periods.length + i + 1}º ${text.period}`, start: null, end: null }));
    await updateYear(year.id, { periods: [...year.periods, ...extra] });
    year = (await db.academicYears.get(year.id))!;
  }
  const out: ReportResult = { subjects: 0, grades: 0, kept: [] };
  const existing = await db.subjects.where('yearId').equals(year.id).filter((s) => !s.deletedAt).toArray();
  for (const row of card.rows) {
    if (!row.name.trim()) continue;
    let s = existing.find((x) => fold(x.name) === fold(row.name.trim()));
    if (!s) {
      s = await createSubject({ yearId: year.id, name: row.name, kind: 'subject', color: COLORS[existing.length % COLORS.length]!, teacherId: null });
      existing.push(s);
      out.subjects++;
    }
    const mine = await db.assessments.where('subjectId').equals(s.id).filter((a) => !a.deletedAt).toArray();
    const own = mine.filter((a) => !a.name.startsWith(text.mean));
    // O ano soma partes (PP, PU…): a média pronta do boletim precisa do cálculo por média nesta matéria.
    if ((s.model ?? year.model).method === 'sum') {
      if (own.length) {
        if (row.scores.some((v) => v !== null)) out.kept.push(s.name);
        continue;
      }
      if (row.scores.some((v) => v !== null)) await updateSubject(s.id, { model: average });
    }
    let kept = false;
    for (const [i, score] of row.scores.entries()) {
      const period = year.periods[i];
      const periodId = period?.id;
      if (score === null || !periodId) continue;
      if (own.some((a) => a.periodId === periodId)) {
        kept = true;
        continue;
      }
      const cur = mine.find((a) => a.name.startsWith(text.mean) && a.periodId === periodId);
      const input = { ...emptyAssessmentInput(s.id, periodId), name: `${text.mean} · ${period.name}`, type: 'other' as const, maxScore: card.scale, score };
      if (cur) await updateAssessment(cur.id, { ...input, notes: cur.notes });
      else await createAssessment(input);
      out.grades++;
    }
    if (kept) out.kept.push(s.name);
  }
  return out;
}
