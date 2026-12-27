import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import { COURSE_KEYS, courseOf, loadCourse } from '@/domain/course';
import { courseFaults } from '@/domain/course/check';
import { doneUnits, inExam, knownTopic, knownUnits, nextUnit, placement, unitAsks, unitTopic } from '@/domain/course/pick';
import { makeSum, SUMS } from '@/domain/course/sums';
import { check, finished, rightText, type Ask } from '@/domain/lesson';
import { mastered, missDue, tried, type Miss } from '@/domain/misses';

const DAY = '2026-11-18';
const right = (a: Ask) => (a.kind === 'choice' ? a.answer : a.kind === 'blank' ? a.answer : a.kind === 'order' ? a.parts : []);

describe('o curso', () => {
  it.each(COURSE_KEYS)('%s está bem feito', async (k) => {
    const c = await loadCourse(k);
    expect(c.units.length).toBeGreaterThan(8);
    expect(courseFaults(c)).toEqual([]);
    for (const u of c.units) for (const a of u.asks) expect([u.id, a.q, check(a, right(a))]).toEqual([u.id, a.q, true]);
  });
  it('reconhece a matéria pelo nome', () => {
    expect(['Matemática II', 'Mathe', 'Física', 'Deutsch', 'Língua Portuguesa', 'Ciências', 'História Geral', 'Inglês'].map(courseOf)).toEqual(['matematica', 'matematica', 'fisica', 'alemao', 'portugues', 'biologia', 'historia', 'ingles']);
    expect(['Educação Física', 'Ed. Física', 'Artes', 'Filosofia'].map(courseOf)).toEqual([null, null, null, null]);
  });
  it('cada conta sai certa, com passos, em centenas de números', () => {
    for (const k of Object.keys(SUMS)) for (let i = 0; i < 300; i++) {
      const a = makeSum(k, `t${i}`);
      expect(JSON.stringify(a)).not.toMatch(/NaN|undefined|Infinity/);
      expect([k, check(a, right(a)), a.why.length > 10]).toEqual([k, true, true]);
      if (a.kind === 'choice') expect([k, new Set(a.options).size === a.options.length && a.options.length >= 3]).toEqual([k, true]);
    }
  });
  it('confere as contas por outro caminho', () => {
    const n = (s: string) => Number(s.replace('−', '-').replace(',', '.'));
    for (let i = 0; i < 300; i++) {
      const e2 = makeSum('equacao2', `v${i}`) as Extract<Ask, { kind: 'choice' }>;
      const m = /^x² ([+−]) (\d*)x ([+−]) (\d+)/.exec(e2.q)!;
      const [b, c] = [n(`${m[1] === '−' ? '-' : ''}${m[2] || 1}`), n(`${m[3] === '−' ? '-' : ''}${m[4]}`)];
      const zero = (o: string) => o.split(' e ').every((x) => Math.abs(n(x) ** 2 + b * n(x) + c) < 1e-9);
      expect(e2.options.map(zero)).toEqual(e2.options.map((_, j) => j === 0));
      const e1 = makeSum('equacao1', `v${i}`) as Extract<Ask, { kind: 'blank' }>;
      const side = (s: string, x: number) => new Function('x', `return ${s.replace(/−/g, '-').replace(/(\d)x/g, '$1*x')}`)(x) as number;
      const [l, r] = e1.q.split('.')[0]!.split(' = ') as [string, string];
      expect(side(l, n(e1.answer))).toBeCloseTo(side(r, n(e1.answer)));
      const f = makeSum('fracoes', `v${i}`) as Extract<Ask, { kind: 'blank' }>;
      const frac = (s: string) => new Function(`return ${s.replace(/−/g, '-')}`)() as number;
      expect(frac(f.answer)).toBeCloseTo(frac(f.q.split(' = ')[0]!));
      const q = makeSum('inequacao', `v${i}`) as Extract<Ask, { kind: 'choice' }>;
      const holds = (o: string, x: number) => (o.includes('>') ? x > n(o.slice(4)) : x < n(o.slice(4)));
      const [iq, k] = q.q.split('.')[0]!.split(' > ') as [string, string];
      expect(q.options.map((o) => Array.from({ length: 81 }, (_, j) => j / 2 - 20.25).every((x) => holds(o, x) === side(iq, x) > n(k)))).toEqual(q.options.map((_, j) => j === 0));
    }
  });
  it('aceita o jeito de escrever, e não o número errado', () => {
    for (const s of ['3', 'x = 3', '3 m/s', '3,0', ' 3. ']) expect([s, rightText(s, '3')]).toEqual([s, true]);
    for (const s of ['-3', '33', '3 e 4', '3/4', 'três e 5']) expect([s, rightText(s, '3')]).toEqual([s, false]);
    expect([rightText('1.500', '1500'), rightText('1,5', '1500'), rightText('-5', '−5'), rightText('0,75', '3/4'), rightText('6/8', '3/4'), rightText('quatro', '4', ['quatro'])]).toEqual([true, false, true, true, false, true]);
  });
  it('a lição tem 8 perguntas, começa pelo erro e muda a cada volta', async () => {
    const c = await loadCourse('matematica');
    const u = c.units.find((x) => x.id === 'mat-equacao2')!;
    let t = unitTopic(u, 'Matemática', DAY);
    const one = unitAsks(u, t);
    expect(one).toHaveLength(8);
    expect(new Set(one.map((a) => a.id)).size).toBe(8);
    expect(one.filter((a) => a.id.startsWith('@')).length).toBeGreaterThanOrEqual(3);
    const bad = [one.find((a) => a.id.startsWith('@'))!.id, one.find((a) => !a.id.startsWith('@'))!.id];
    t = finished(t, DAY, 6, 8, bad);
    const two = unitAsks(u, t);
    expect(two[0]!.id.split(':')[0]).toBe(bad[0]!.split(':')[0]);
    expect(two[0]!.q).not.toBe(one.find((a) => a.id === bad[0])!.q);
    expect(two[1]!.id).toBe(bad[1]);
    expect(unitAsks(u, { ...t, bad: [bad[1]!] }).some((a) => a.id === bad[1])).toBe(false);
    // Em poucas voltas passa por todas as perguntas escritas.
    const seen = new Set<string>();
    for (let r = 0, x = unitTopic(u, 'M', DAY); r < 8; r++, x = finished(x, addDays(DAY, r), 8, 8, [])) unitAsks(u, x).forEach((a) => seen.add(a.id));
    expect(u.asks.every((a) => seen.has(a.id))).toBe(true);
  });
  it('a certa não fica sempre no mesmo lugar', async () => {
    const c = await loadCourse('alemao');
    const at = c.units.flatMap((u) => unitAsks(u, unitTopic(u, 'Alemão', DAY), { count: 30 })).filter((a) => a.kind === 'choice').map((a) => (a.kind === 'choice' ? a.answer : 0));
    for (const i of [0, 1, 2, 3]) expect(at.filter((x) => x === i).length / at.length).toBeGreaterThan(0.12);
  });
  it('sem voz no aparelho, não pede para ouvir', async () => {
    const u = (await loadCourse('alemao')).units[0]!;
    expect(unitAsks(u, unitTopic(u, 'Alemão', DAY), { voice: false, count: 40 }).some((a) => a.kind === 'blank' && a.say)).toBe(false);
  });
  it('o teste do começo pula só o que a pessoa mostrou que sabe', async () => {
    const c = await loadCourse('matematica');
    const p = placement(c, 'a');
    expect(p).toHaveLength(10);
    expect([p[0]!.unit.id, p.at(-1)!.unit.id]).toEqual([c.units[0]!.id, c.units.at(-1)!.id]);
    expect(knownUnits(c, p, [])).toHaveLength(c.units.length);
    expect(knownUnits(c, p, p.map((x) => x.ask.id))).toEqual([]);
    const some = knownUnits(c, p, p.slice(4).map((x) => x.ask.id));
    expect(some).toContain(p[3]!.unit.id);
    expect(some).not.toContain(p[4]!.unit.id);
    expect(some).toHaveLength(c.units.indexOf(p[3]!.unit) + 1);
    const rows = some.map((id, i) => knownTopic(c.units.find((u) => u.id === id)!, 'Matemática', DAY, i));
    expect(new Set(rows.map((r) => r.due)).size).toBe(rows.length);
    expect(rows.every((r) => r.due > DAY)).toBe(true);
    expect(nextUnit(c, rows)!.id).toBe(c.units[some.length]!.id);
    expect(doneUnits(c, rows)).toBe(some.length);
  });
  it('a prova marcada passa na frente', async () => {
    const c = await loadCourse('matematica');
    expect(nextUnit(c, [])!.id).toBe('mat-sinais');
    expect(nextUnit(c, [], 'Prova de matemática: logaritmos')!.id).toBe('mat-log');
    expect(nextUnit(c, [], 'prova de funções exponenciais')!.id).toMatch(/^mat-(funcao|exponencial|afim)$/);
    expect(nextUnit(c, [], 'Prova de matemática')!.id).toBe('mat-sinais');
    expect(inExam(c.units.find((u) => u.id === 'mat-porcento')!, 'porcentagem e juros')).toBe(true);
  });
});

describe('caderno de erros', () => {
  const m: Miss = { id: 'a', subject: 'Física', fileId: 'f', answer: '', note: '', rights: 0, due: addDays(DAY, 2), tries: [], createdAt: '', deletedAt: null };
  it('volta em 2, 7 e 21 dias e sai depois de três acertos', () => {
    expect([missDue(m, DAY), missDue(m, addDays(DAY, 2))]).toEqual([false, true]);
    const a = tried(m, addDays(DAY, 2), true);
    expect(a.due).toBe(addDays(DAY, 9));
    const b = tried(a, a.due, true);
    expect(b.due).toBe(addDays(a.due, 21));
    expect(mastered(b)).toBe(false);
    expect(mastered(tried(b, b.due, true))).toBe(true);
  });
  it('errar volta ao começo, e duas vezes no dia contam uma', () => {
    const a = tried(tried(m, DAY, true), DAY, true);
    expect(a.rights).toBe(1);
    expect(tried(a, addDays(DAY, 7), false)).toMatchObject({ rights: 0, due: addDays(DAY, 9) });
  });
});
