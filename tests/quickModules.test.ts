import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { loadDaySheet, saveDaySheet } from '@/data/notesRepo';
import type { Stroke } from '@/domain/notes';
import { createAssessment, createSubject, createYear } from '@/data/academyRepo';
import { saveReportCard } from '@/data/reportCardRepo';
import { emptyAssessmentInput, periodGrade } from '@/domain/academy';
import { parseMoney } from '@/domain/quickMoney';
import { parseReportCard } from '@/domain/reportCard';

describe('boletim colado', () => {
  it('tabela do site: tira faltas, média e situação', () => {
    const r = parseReportCard('Aluno: Fulano\nDisciplina\t1º Bim\tFaltas\t2º Bim\tMédia\tSituação\nMatemática\t8,5\t2\t7,0\t7,8\tCursando\nHistória\t9\t0\t\t9\tCursando');
    expect(r).toEqual({ columns: ['1º Bim', '2º Bim'], scale: 10, rows: [{ name: 'Matemática', scores: [8.5, 7] }, { name: 'História', scores: [9, null] }] });
  });
  it('escrito à mão, com espaços e traço', () => {
    expect(parseReportCard('Língua Portuguesa: 7,5 8 -\nEducação Física 10').rows).toEqual([
      { name: 'Língua Portuguesa', scores: [7.5, 8] },
      { name: 'Educação Física', scores: [10, null] },
    ]);
  });
  it('uma célula por linha, como cola no celular', () => {
    expect(parseReportCard('Matemática\n8,5\n7\nInglês\n9\n9,5').rows).toEqual([{ name: 'Matemática', scores: [8.5, 7] }, { name: 'Inglês', scores: [9, 9.5] }]);
  });
  it('nota até 100 e só a lista de matérias', () => {
    expect(parseReportCard('Química 85 90').scale).toBe(100);
    expect(parseReportCard('Química\nFísica\nQuímica').rows).toEqual([{ name: 'Química', scores: [] }, { name: 'Física', scores: [] }]);
  });
});

describe('dinheiro por frase', () => {
  it('gasto e entrada', () => {
    expect(parseMoney('lanche 25')).toEqual({ title: 'Lanche', amount: 25, kind: 'expense', category: 'food' });
    expect(parseMoney('gastei R$ 32,50 no uber')).toEqual({ title: 'Uber', amount: 32.5, kind: 'expense', category: 'transport' });
    expect(parseMoney('mesada 1.200,00')).toEqual({ title: 'Mesada', amount: 1200, kind: 'income', category: 'income' });
    expect(parseMoney('+50 vovó')).toMatchObject({ amount: 50, kind: 'income', title: 'Vovó' });
    expect(parseMoney('lanche')).toBeNull();
  });
});

describe('folha do dia', () => {
  beforeEach(() => setDbForTests(new RoutigDB(`t-paper-${Math.random()}`)));
  const s: Stroke = { color: '#1B1840', width: 4, points: [[1, 2, 0.5], [3, 4, 0.5]] };
  it('vira uma nota do dia, sem duplicar e sem apagar o que foi escrito nela', async () => {
    await saveDaySheet('2026-12-22', 'Folha', []);
    expect(await getDb().notes.count()).toBe(0);
    await saveDaySheet('2026-12-22', 'Folha', [s]);
    const n = (await getDb().notes.toArray())[0]!;
    await getDb().notes.put({ ...n, blocks: [{ id: 'p', type: 'paragraph', text: 'oi' }, ...n.blocks] });
    await saveDaySheet('2026-12-22', 'Folha', [s, s]);
    expect(await loadDaySheet('2026-12-22')).toHaveLength(2);
    const [only, ...rest] = await getDb().notes.toArray();
    expect(rest).toEqual([]);
    expect(only!.blocks[0]).toMatchObject({ text: 'oi' });
  });
});

describe('guardar o boletim', () => {
  beforeEach(() => setDbForTests(new RoutigDB(`t-rep-${Math.random()}`)));
  const text = { mean: 'Média do boletim', period: 'período', label: '2026' };
  const card = parseReportCard('Matemática 8,5 7\nHistória 9 -');
  it('cria ano, matérias e médias; colar de novo atualiza sem repetir', async () => {
    expect(await saveReportCard(card, null, text)).toMatchObject({ subjects: 2, grades: 3, kept: [] });
    const db = getDb();
    const year = (await db.academicYears.toArray())[0]!;
    const math = (await db.subjects.toArray()).find((s) => s.name === 'Matemática')!;
    const mine = () => db.assessments.filter((a) => a.subjectId === math.id && a.periodId === year.periods[0]!.id).toArray();
    expect(periodGrade(year.model, await mine())).toMatchObject({ status: 'ok', value: 8.5 });
    expect(await saveReportCard(parseReportCard('matematica 9,5 7'), year.id, text)).toMatchObject({ subjects: 0, grades: 2 });
    expect((await mine()).map((a) => a.score)).toEqual([9.5]);
    expect(await db.subjects.count()).toBe(2);
  });
  it('não passa por cima de provas lançadas à mão', async () => {
    const year = await createYear({ label: '2026', institution: '', grade: '' });
    const s = await createSubject({ yearId: year.id, name: 'História', kind: 'subject', color: '#7357F6', teacherId: null });
    await createAssessment({ ...emptyAssessmentInput(s.id, year.periods[0]!.id), name: 'PP', componentId: 'pp', score: 7 });
    const r = await saveReportCard(card, year.id, text);
    expect(r.kept).toEqual(['História']);
    expect((await getDb().subjects.get(s.id))!.model).toBeNull();
    expect(await getDb().assessments.filter((a) => a.subjectId === s.id).count()).toBe(1);
  });
});
