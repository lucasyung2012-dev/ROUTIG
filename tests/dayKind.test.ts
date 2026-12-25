import { describe, expect, it } from 'vitest';
import { dayKind, holidayOf, ideasFor, isSchool } from '@/domain/dayKind';
import { fromIdea, readKnown } from '@/domain/knownSaid';

const kind = (date: string, tags: string[] = [], school: Array<[number, number]> = []) => dayKind(date, { tags: tags.map((categoryId) => ({ title: categoryId, categoryId })), school: school.map(([at, minutes]) => ({ at, minutes })) });

describe('que tipo de dia é', () => {
  it('reconhece feriados fixos e os que mudam de data', () => {
    expect(['2026-12-25', '2027-02-06', '2027-02-09', '2027-02-10', '2027-02-11', '2027-03-26', '2027-03-28', '2027-05-27', '2027-09-07'].map(holidayOf)).toEqual(['xmas', 'carnival', 'carnival', 'ashes', null, 'goodFriday', 'easter', 'corpus', 'independence']);
  });
  it('separa férias, fim de semana, escola até a tarde e dia livre', () => {
    expect(kind('2027-01-13', ['vacation']).id).toBe('vacation');
    expect(kind('2027-01-16', ['vacation'])).toMatchObject({ id: 'vacation', weekend: true });
    expect(kind('2026-12-25', ['vacation'])).toMatchObject({ id: 'holiday', holiday: 'xmas', vacation: true });
    expect(kind('2027-01-13', ['vacation', 'travel']).id).toBe('travel');
    expect(kind('2027-03-10', ['holiday'])).toMatchObject({ id: 'holiday', holiday: null, name: 'holiday' });
    expect(kind('2027-03-13').id).toBe('weekend');
    expect(kind('2027-03-10', [], [[420, 610]])).toMatchObject({ id: 'schoolLong', schoolEnd: 1030 });
    expect(kind('2027-03-11', [], [[420, 310]])).toMatchObject({ id: 'school', schoolEnd: 730 });
    expect(kind('2027-03-12').id).toBe('free');
  });
  it('sabe o que é a escola, e o que não é', () => {
    expect(['Escola', 'Ir pra escola', 'Colégio', 'Aulas'].every(isSchool)).toBe(true);
    expect(['Aula de violão', 'Festa na escola', 'Escola de música', 'Kumon'].some(isSchool)).toBe(false);
  });
  it('sugere a escola só em dia de escola, e o que a pessoa costuma fazer vem primeiro', () => {
    const titles = (k: ReturnType<typeof kind>, d: string, past: Parameters<typeof ideasFor>[2] = [], here: string[] = []) => ideasFor(k, d, past, here).map((x) => x.title);
    expect(titles(kind('2027-03-12'), '2027-03-12')).toContain('Escola');
    expect(titles(kind('2027-03-13'), '2027-03-13')).not.toContain('Escola');
    expect(titles(kind('2027-01-13', ['vacation']), '2027-01-13')).not.toContain('Escola');
    const past = [{ title: 'Futebol com os amigos', at: 600, minutes: 90, date: '2027-03-06', off: true }];
    expect(titles(kind('2027-03-13'), '2027-03-13', past)[0]).toBe('Futebol com os amigos');
    expect(titles(kind('2027-03-13'), '2027-03-13', past, ['futebol com os amigos'])).not.toContain('Futebol com os amigos');
  });
});

describe('o que a pessoa já sabe do dia', () => {
  const T = '2027-03-08';
  const r = (s: string, d = '2027-03-09') => readKnown(s, d, T, 1290).map((q) => [q.title, q.date, q.time, q.kind === 'event' ? q.durationMin : 0]);
  it('separa cada compromisso, mesmo sem hora', () => {
    expect(r('ir pra escola, ir no cinema com meu pai, jantar em família')).toEqual([['Ir pra escola', '2027-03-09', '07:00', 300], ['Ir no cinema com meu pai', '2027-03-09', '15:00', 120], ['Jantar em família', '2027-03-09', '20:00', 90]]);
    expect(r('escola das 7 às 12 e almoçar com a vó e o vô')).toEqual([['Escola', '2027-03-09', '07:00', 300], ['Almoçar com a vó e o vô', '2027-03-09', '12:30', 90]]);
  });
  it('"até 5h10" é a hora de sair da escola', () => {
    expect(r('vou ficar na escola até 17:10 depois kumon às 6')).toEqual([['Escola', '2027-03-09', '07:00', 610], ['Kumon', '2027-03-09', '18:00', 60]]);
  });
  it('o dia dito vale para ele e para o que vem depois', () => {
    expect(r('terça escola até 5h10, kumon às 6, quarta cinema às 7 da noite', '2027-03-13').map((x) => x.slice(0, 3))).toEqual([['Escola', '2027-03-09', '07:00'], ['Kumon', '2027-03-09', '18:00'], ['Cinema', '2027-03-10', '19:00']]);
    expect(r('cinema com meu pai 4 da tarde', '2027-03-13').map((x) => x.slice(0, 3))).toEqual([['Cinema com meu pai', '2027-03-13', '16:00']]);
  });
  it('"não tenho nada" não vira compromisso', () => {
    expect([r('nada'), r('não tenho nada'), r('  ')]).toEqual([[], [], []]);
  });
  it('a sugestão entra no dia com hora', () => {
    expect(fromIdea({ title: 'Jantar em família', at: 1200, minutes: 90 }, '2027-03-13', T)).toMatchObject({ kind: 'event', date: '2027-03-13', time: '20:00', durationMin: 90, repeat: [] });
  });
});
