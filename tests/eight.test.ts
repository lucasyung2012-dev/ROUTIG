import { computeStreak } from '@/domain/route';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/data/db';
import { saveReportCard } from '@/data/reportCardRepo';
import { createInstrument, createSong, editParts } from '@/data/musicRepo';
import { comparePeriods, compareYears } from '@/domain/gradeCompare';
import { defaultGradingModel, type AcademicYear, type Assessment, type Subject } from '@/domain/academy';
import { emptySongInput, GUITAR_PRESET } from '@/domain/music';
import { plantAll, readPlan, freeCells } from '@/domain/myPark';

const base = { createdAt: '', updatedAt: '', deletedAt: null, rev: 1 };
const model = (scale: number) => ({ ...defaultGradingModel(), method: 'average' as const, components: [], scale, passing: scale * 0.6, recovery: { enabled: false, cap: scale }, bonus: { enabled: false, max: 0, above: 0 } });
const year = (label: string, scale = 10) => ({ ...base, id: `y${label}`, label, institution: '', grade: '', current: false, periods: ['a', 'b'].map((x) => ({ id: `${label}${x}`, name: x, start: null, end: null })), model: model(scale) }) as unknown as AcademicYear;
const subject = (label: string, name: string) => ({ ...base, id: `${label}-${name}`, yearId: `y${label}`, name, kind: 'subject', color: '#112233', teacherId: null, model: null, notes: '' }) as Subject;
let n = 0;
const grade = (s: Subject, periodId: string, score: number, maxScore: number) => ({ ...base, id: `g${++n}`, subjectId: s.id, periodId, componentId: null, name: 'P', score, maxScore, weight: 1 }) as unknown as Assessment;

describe('comparar notas', () => {
  const [y1, y2] = [year('2025', 100), year('2026')];
  const [m1, m2, h2] = [subject('2025', 'Matemática'), subject('2026', 'matematica'), subject('2026', 'História')];
  const books = { years: [y2, y1], subjects: [m1, m2, h2], results: [], assessments: [grade(m1, '2025a', 60, 100), grade(m1, '2025b', 70, 100), grade(m2, '2026a', 8, 10), grade(h2, '2026a', 5, 10), grade(h2, '2026b', 7, 10)] };

  it('põe os anos na mesma escala e liga a matéria pelo nome', () => {
    const c = compareYears(books, y2)!;
    expect(c.columns).toEqual(['2025', '2026']);
    expect(c.rows.find((r) => r.id === m2.id)).toMatchObject({ change: 1.5, cells: [{ value: 6.5, passing: true, partial: false }, { value: 8, partial: true }] });
    expect(c.rows.find((r) => r.id === h2.id)).toMatchObject({ change: null, cells: [null, { value: 6 }] });
  });
  it('compara os períodos do ano, e não mostra nada com um só', () => {
    expect(comparePeriods(books, y2)).toMatchObject({ means: [6.5, 7], rows: [{ name: 'História', change: 2, cells: [{ passing: false }, { passing: true }] }, { change: null }] });
    expect(comparePeriods({ ...books, assessments: [books.assessments[2]!] }, y2)).toBeNull();
    expect(compareYears({ ...books, years: [y2] }, y2)).toBeNull();
  });
});

describe('guardar e desfazer', () => {
  beforeEach(async () => {
    await Promise.all(getDb().tables.map((t) => t.clear()));
  });
  const words = { mean: 'Média', period: 'bimestre', label: '2026' };
  const card = (v: number) => ({ scale: 10 as const, columns: ['1', '2'], rows: [{ name: 'Física', scores: [v, 8] }] });

  it('desfaz só o boletim, e volta à nota de antes', async () => {
    await saveReportCard(card(5), null, words);
    const y = (await getDb().academicYears.toArray())[0]!;
    const second = await saveReportCard({ ...card(9), rows: [...card(9).rows, { name: 'Artes', scores: [7, 7] }] }, y.id, words);
    const live = async () => (await getDb().assessments.toArray()).filter((a) => !a.deletedAt).map((a) => a.score).sort();
    expect(await live()).toEqual([7, 7, 8, 9]);
    await second.undo();
    expect(await live()).toEqual([5, 8]);
    expect((await getDb().subjects.toArray()).filter((s) => !s.deletedAt).map((s) => s.name)).toEqual(['Física']);
  });
  it('criar a primeira parte da música não zera o que já estava marcado', async () => {
    const ins = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    const song = await createSong({ ...emptySongInput(ins.id), name: 'Riptide', progress: 60 });
    await editParts(song.id, () => [{ id: 'p', name: 'Intro', level: 0 }]);
    expect((await getDb().songs.get(song.id))!.progress).toBe(60);
    await editParts(song.id, (l) => l.map((x) => ({ ...x, level: 1 })));
    expect((await getDb().songs.get(song.id))!.progress).toBe(50);
  });
});

it('todos os presentes entram no parque de uma vez, e o que não couber fica guardado', () => {
  const p = plantAll(readPlan({ gifts: ['lanterns', 'campfire', 'carousel'] }), ['lanterns', 'campfire', 'carousel']);
  expect(p.decor.map((d) => d.kind)).toEqual(['lanterns', 'campfire', 'carousel']);
  const full = readPlan({ decor: Array.from({ length: 39 }, (_, cell) => ({ cell, kind: 'tree' })) });
  expect(freeCells(plantAll(full, ['wheel', 'balloon']))).toEqual([]);
});

describe('folga da sequência', () => {
  it('começar na terça não gasta a segunda, mesmo com um dia solto lá atrás', () => {
    const s = computeStreak(new Set(['2026-12-01', '2026-12-22']), '2026-12-23', 1);
    expect(s).toMatchObject({ days: 1, rests: 2, rested: [] });
    expect(s.week.map((d) => d.state)).toEqual(['none', 'done', 'today', 'future', 'future', 'future', 'future']);
  });
  it('falhar no meio continua gastando', () => {
    const s = computeStreak(new Set(['2026-12-21', '2026-12-23']), '2026-12-23', 1);
    expect(s).toMatchObject({ days: 2, rests: 1, rested: ['2026-12-22'] });
  });
});
