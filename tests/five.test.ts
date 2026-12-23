import { beforeEach, describe, expect, it } from 'vitest';
import { createAssessment, createSubject, createYear } from '@/data/academyRepo';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { saveFact } from '@/data/dayTalkRepo';
import { captureText } from '@/data/inboxRepo';
import { deliveriesOf } from '@/data/inboxSend';
import { createNote, emptyNoteInput } from '@/data/notesRepo';
import { createProject, mendProjectColors } from '@/data/projectsRepo';
import { defaultGradingModel, defaultPeriods, emptyAssessmentInput } from '@/domain/academy';
import { parseAll, type DayFact } from '@/domain/dayTalk';
import { gradeTrend, trendOf } from '@/domain/gradeTrend';
import { dayBudget, monthRace } from '@/domain/monthPace';
import { hasTag, tagCounts, tagsOf } from '@/domain/notes';
import { emptyProjectInput, nextColor } from '@/domain/projects';
import { spokenFix } from '@/domain/quickTitle';
import { spokenGrade, subjectIn } from '@/domain/spokenGrade';

const T = '2026-12-23';
beforeEach(() => setDbForTests(new RoutigDB(`test-five-${Math.random().toString(36).slice(2)}`)));

describe('a nota falada', () => {
  it('lê o número, e não outra coisa que se tira', () => {
    expect(spokenGrade('Tirei 9,5 em matemática')).toEqual({ score: 9.5, max: null });
    expect(spokenGrade('Tirei 3 de 4 na PU de português')).toEqual({ score: 3, max: 4 });
    expect(spokenGrade('Tirei zero em física')).toEqual({ score: 0, max: null });
    expect(spokenGrade('Tirei 20 fotos na praia')).toBeNull();
    expect(spokenGrade('Tirei o lixo')).toBeNull();
  });
  it('acha a matéria pelo jeito que se fala', () => {
    const l = [{ name: 'Língua Portuguesa' }, { name: 'Educação Física' }, { name: 'Matemática' }];
    expect(subjectIn('tirei 8 em português', l)?.name).toBe('Língua Portuguesa');
    expect(subjectIn('tirei 8 em física', l)).toBeUndefined();
    expect(subjectIn('tirei 8 em educação física', l)?.name).toBe('Educação Física');
  });

  const year = async () => {
    const y = await createYear({ label: '2026', institution: '', grade: '', periods: defaultPeriods(), model: defaultGradingModel() } as Parameters<typeof createYear>[0]);
    const s = await createSubject({ yearId: y.id, name: 'Matemática', kind: 'subject', color: '#438BEA', teacherId: null, model: null, notes: '' } as Parameters<typeof createSubject>[0]);
    return { y, s };
  };
  const say = async (text: string) => {
    const facts = parseAll(spokenFix(text).text, T, T, 980).facts as DayFact[];
    const undo: Array<() => Promise<unknown>> = [];
    for (const f of facts) undo.push(await saveFact(f, { sleep: [0, 0], category: '', today: T, gradeName: (n) => `Nota de ${n}` }));
    return async () => { for (const u of undo.reverse()) await u(); };
  };
  const all = async () => (await getDb().assessments.toArray()).filter((a) => !a.deletedAt);

  it('entra na matéria, fica no caderno e dá para desfazer', async () => {
    await year();
    const undo = await say('tirei nove e meio em matemática');
    expect(await all()).toMatchObject([{ score: 9.5, maxScore: 10, name: 'Nota de Matemática', date: T }]);
    expect((await getDb().journalDays.toArray())[0]?.lines).toHaveLength(1);
    await undo();
    expect(await all()).toHaveLength(0);
  });
  it('preenche a prova que esperava a nota e desfaz sem apagar a prova', async () => {
    const { s, y } = await year();
    await createAssessment({ ...emptyAssessmentInput(s.id, y.periods[0]!.id), name: 'Prova de frações', date: '2026-12-18' });
    const undo = await say('minha nota da prova de matemática foi 8');
    expect(await all()).toMatchObject([{ name: 'Prova de frações', score: 8 }]);
    await undo();
    expect(await all()).toMatchObject([{ name: 'Prova de frações', score: null }]);
  });
  it('a parte dita vale o máximo dela, e repetir corrige', async () => {
    await year();
    await say('tirei 3 na PU de matemática');
    await say('tirei 3,5 na PU de matemática');
    expect(await all()).toMatchObject([{ componentId: 'pu', score: 3.5, maxScore: 4 }]);
  });
  it('a Caixa também leva: "Matemática 9"', async () => {
    const { s } = await year();
    const d = await deliveriesOf(await captureText('Matemática 9'), T);
    expect(d.map((x) => [x.to, x.key])).toEqual([['academy', s.id]]);
    expect((await deliveriesOf(await captureText('Lanche 9'), T)).map((x) => x.to)).toEqual(['finance']);
  });
});

describe('dinheiro por dia', () => {
  const cats = [{ id: 'g', kind: 'expense' as const, planned: 0 }, { id: 'm', kind: 'income' as const, planned: 0 }];
  const e = (date: string, amount: number, categoryId = 'g') => ({ date, amount, categoryId });
  it('divide o que sobra pelos dias que faltam', () => {
    expect(dayBudget(cats, [e('2026-12-01', 200, 'm'), e('2026-12-10', 110)], T, 0)).toMatchObject({ from: 'income', left: 90, days: 9, perDay: 10 });
    expect(dayBudget(cats, [e('2026-12-10', 110)], T, 100)).toMatchObject({ from: 'limit', left: -10, perDay: 0 });
    expect(dayBudget(cats, [], T, 0)).toBeNull();
  });
  it('compara no mesmo dia do mês passado', () => {
    const r = monthRace(cats, [e('2026-11-05', 50), e('2026-11-28', 100), e('2026-12-20', 30)], '2026-12', T)!;
    expect(r).toMatchObject({ day: 23, diff: -20 });
    expect(r.before.at(-1)).toBe(150);
    expect(monthRace(cats, [e('2026-12-20', 30)], '2026-12', T)).toBeNull();
    expect(monthRace(cats, [e('2025-12-05', 50), e('2026-01-05', 80)], '2026-01', T)).toMatchObject({ day: 31, diff: 30 });
  });
});

describe('projetos, notas e evolução', () => {
  it('cada projeto ganha uma cor, e os antigos iguais se separam uma vez só', async () => {
    const [a, b, c] = [await createProject(emptyProjectInput({ name: 'A' })), await createProject(emptyProjectInput({ name: 'B' })), await createProject(emptyProjectInput({ name: 'C' }))];
    await mendProjectColors();
    const colors = await Promise.all([a, b, c].map(async (p) => (await getDb().projects.get(p.id))!.color));
    expect(new Set(colors).size).toBe(3);
    expect(colors).not.toContain(nextColor(colors));
  });
  it('etiquetas da nota e as escritas no texto', async () => {
    const n = await createNote(emptyNoteInput({ title: 'Aula', tags: ['escola'], blocks: [{ id: 'b', type: 'paragraph', text: 'ver #Escola e #alemão, item #1' }] }));
    expect(tagsOf(n)).toEqual(['escola', 'alemão']);
    expect(tagCounts([n, n])[0]).toMatchObject({ count: 2 });
    expect(hasTag(n, 'alemao')).toBe(true);
  });
  it('notas de tamanhos diferentes na mesma escala', () => {
    const a = (date: string, score: number | null, maxScore: number) => ({ id: date, name: date, date, score, maxScore });
    const d = gradeTrend([a('2026-06-01', 3, 4), a('2026-03-01', 5, 10), a('2026-07-01', null, 10), a('2026-04-01', 1, 2), a('2026-08-01', 9, 10)], 10);
    expect(d.map((x) => x.value)).toEqual([5, 5, 7.5, 9]);
    expect(trendOf(d, 10)).toBe('up');
  });
});
