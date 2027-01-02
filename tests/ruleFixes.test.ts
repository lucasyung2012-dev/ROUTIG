import { describe, expect, it, vi } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { saveFocusSession } from '@/data/focusRepo';
import { modelProblems, rescale, yearGrade, type GradingModel } from '@/domain/academy';
import { findDate, parseIcs, parseText } from '@/domain/academyImport';
import { discoveries } from '@/domain/discoveries';
import type { CalendarEvent } from '@/domain/events';
import { everyday } from '@/domain/everyday';
import { budgetMonth, parseDate, parseNumber, parseTransactionsCsv, rowError, typedNumber, typedText } from '@/domain/finance';
import { migrateFocusConfig, sessionFromTimer, startTimer } from '@/domain/focus';
import { emptyGoalInput, goalProgress, looksReached, type Goal, type GoalCheckin } from '@/domain/goals';
import { readTarget } from '@/domain/goalWay';
import { compareYears } from '@/domain/gradeCompare';
import { prepare, type GymExercise } from '@/domain/gym';
import { consistency, habitPeriods, todayStatus, type Habit } from '@/domain/habits';
import { parseDate as inboxDate } from '@/domain/inbox';
import { previousRange, rangeFor } from '@/domain/insights';
import { findings, type JournalDay, type JournalSheet } from '@/domain/journal';
import { dayBudget, monthRace } from '@/domain/monthPace';
import { chordsInSheet, isChordLine, parseChordList } from '@/domain/music';
import { bossTurn, emptyYear, fightOf, type Boss } from '@/domain/myYear';
import { strokesBounds, type Stroke } from '@/domain/notes';
import { iconFor } from '@/domain/routeIcons';
import { stepMinutes } from '@/domain/routineRun';
import { sleepLines } from '@/domain/schoolHours';
import { parseSong } from '@/domain/songs';
import { newSrsState, previewIntervals, RATINGS, review } from '@/domain/srs';
import { theoryRound, type TheoryText } from '@/domain/theory';
import { eventsToIcs, parseDateCell, parseIcsEvents, parseTasks } from '@/domain/transfer';

const ics = (...lines: string[]) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

describe('básico de todo dia', () => {
  it('banho, refeição e sono ditos de outro jeito também são o básico', () => {
    for (const s of ['Tomei um banho quente', 'Fui tomar banho', 'Ir tomar banho', 'Já tomei banho', 'Banho de noite', 'Tomei banho às 7', 'Café', 'Tomei café com leite', 'Fui almoçar', 'Hora de dormir', 'Vou dormir', 'Dormir às 22h', 'Dormir às 22h30', 'Dormir mais cedo', 'Acordei às 7', 'Acordei às 7 da manhã', 'Me arrumei pra escola', 'Tomei um banho quente e fui dormir', 'Went to bed', 'Go to bed', 'Go to bed at 10pm', 'Ate lunch', 'Take a bath', 'Took a hot shower', 'Bedtime'])
      expect([s, everyday(s)]).toEqual([s, true]);
  });
  it('o que conta uma história continua ficando', () => {
    for (const s of ['Jantar em família', 'Jantei com a minha avó', 'Café com a vovó', 'Dormir na casa do Pedro', 'Banho no cachorro', 'Dei banho no cachorro', 'Fui jantar no shopping', 'Vou correr', 'Hora de estudar', 'Me arrumei pra festa', 'Went to the movies', 'Lunch with grandma', 'Acordei às 5 para viajar', 'Comprei café'])
      expect([s, everyday(s)]).toEqual([s, false]);
  });
  it('"Tomei um banho quente" nunca vira descoberta', () => {
    for (const title of ['Tomei um banho quente', 'Fui tomar banho', 'Café', 'Vou dormir', 'Go to bed']) {
      const days = Array.from({ length: 12 }, (_, i): JournalSheet => {
        const titles = i % 2 ? [title, 'Outra'] : ['Outra'];
        return { date: `2027-01-${String(i + 1).padStart(2, '0')}`, entry: { mood: i % 2 ? 4 : 1, bed: null, wake: null, screen: null } as unknown as JournalDay, habits: [], count: titles.length, things: titles.map((x) => ({ key: x, title: x, icon: 'star', done: true, time: '08:00', minutes: 10 })) };
      });
      expect(discoveries(days, (x) => x.title).filter((d) => 'thing' in d && d.thing === title)).toEqual([]);
      expect(findings(days).filter((d) => 'thing' in d && d.thing === title)).toEqual([]);
    }
  });
});

describe('hábitos e objetivos', () => {
  const habit = (startDate: string): Habit => ({ schedule: [{ from: startDate, period: 'week', times: 3, target: 1, weekdays: [], every: 1 }], pauses: [], startDate, method: 'check', archived: false }) as unknown as Habit;
  const logs = (...days: string[]) => new Map(days.map((d) => [d, { value: 1 }]));
  it('3 vezes por semana, começado no domingo: a primeira semana só pede o dia que existiu', () => {
    const p = habitPeriods(habit('2027-01-10'), logs('2027-01-10', '2027-01-11', '2027-01-13', '2027-01-15'), '2027-01-10', '2027-01-18', '2027-01-18', 1);
    expect(p.map((x) => [x.start, x.expected, x.met])).toEqual([['2027-01-04', 1, true], ['2027-01-11', 3, true], ['2027-01-18', 3, false]]);
    expect(consistency(p)).toEqual({ met: 2, total: 2 });
    // Faltou no único dia: conta como não cumprido, e a semana cheia continua pedindo 3.
    expect(consistency(habitPeriods(habit('2027-01-10'), logs('2027-01-11', '2027-01-13'), '2027-01-10', '2027-01-18', '2027-01-18', 1))).toEqual({ met: 0, total: 2 });
    expect(todayStatus(habit('2027-01-09'), logs(), '2027-01-09', 1)).toMatchObject({ due: true, expected: 2 });
  });
  it('995 de 1000 é 99%, e só 1000 é chegada', () => {
    const goal = (targets: number[]) => ({ ...emptyGoalInput({ type: 'measurable' }), indicators: targets.map((target, i) => ({ id: `i${i}`, name: '', unit: '', start: 0, target })) }) as unknown as Goal;
    const at = (...v: number[]) => v.map((value, i) => ({ indicatorId: `i${i}`, value, date: '2027-01-01', createdAt: '1' })) as unknown as GoalCheckin[];
    const one = (v: number) => goalProgress(goal([1000]), at(v));
    expect([one(995), one(999.9), one(1000), one(1200), one(0)].map((p) => [p.kind === 'percent' && p.percent, looksReached(p)])).toEqual([[99, false], [99, false], [100, true], [100, true], [0, false]]);
    expect(goalProgress(goal([1000, 1000]), at(1000, 995))).toMatchObject({ percent: 99 });
    const steps = { ...emptyGoalInput({ type: 'stages' }), milestones: Array.from({ length: 200 }, (_, i) => ({ id: `${i}`, title: 'x', done: i > 0 })) } as unknown as Goal;
    expect(goalProgress(steps, [])).toMatchObject({ percent: 99 });
  });
  it('"juntar 10 mil reais" é 10.000, e quilômetro não muda', () => {
    expect([readTarget('Juntar 10 mil reais'), readTarget('Juntar R$ 10 mil'), readTarget('Juntar 1,5 mil'), readTarget('Juntar 2 milhões de reais'), readTarget('Correr 10 milhas'), readTarget('Ler 12 livros')]).toEqual([{ target: 10_000, unit: 'reais' }, { target: 10_000, unit: 'R$' }, { target: 1500, unit: '' }, { target: 2_000_000, unit: 'reais' }, { target: 10, unit: 'milhas' }, { target: 12, unit: 'livros' }]);
  });
});

describe('dinheiro', () => {
  it('ponto com três números é milhar; vírgula e ponto de centavos continuam', () => {
    expect(['1.500', 'R$ 12.000', '1.234.567', '-2.000', '1.234,56', '1,234.56', '12,50', '12.5', '12.50', '0.125', '0.50'].map(parseNumber)).toEqual([1500, 12_000, 1_234_567, -2000, 1234.56, 1234.56, 12.5, 12.5, 12.5, 0.125, 0.5]);
  });
  it('o que a pessoa digita: vazio é zero, letra não é número, e em inglês o milhar é a vírgula', () => {
    expect(['', ' ', '1.500', 'R$ 1.500', '12,50', '12.5', '1.234,56', '0', '-5'].map((v) => typedNumber(v))).toEqual([0, 0, 1500, 1500, 12.5, 12.5, 1234.56, 0, -5]);
    expect(['abc', '12x', '1,2,3', '-', 'R$'].map((v) => typedNumber(v))).toEqual([NaN, NaN, NaN, NaN, NaN]);
    expect(['1,500', '1.500', '12.5', '12,50', '1,234.56'].map((v) => typedNumber(v, 'en-US'))).toEqual([1500, 1.5, 12.5, 12.5, 1234.56]);
  });
  it('o número guardado volta igual quando o campo abre e salva', () => {
    for (const locale of ['pt-BR', 'en-US']) for (const n of [1.234, 1234, 1234567.5, 0.00000001, 12.5, 0.125, 1000, 38.505]) expect([locale, n, typedNumber(typedText(n, locale), locale)]).toEqual([locale, n, n]);
    expect([typedText(1.234), typedText(1.234, 'en-US')]).toEqual(['1,234', '1.234']);
  });
  it('31/02 e planilha americana não viram data', () => {
    expect(['31/02/2026', '12/31/2026', '2026-02-31', '29/02/2027'].map(parseDate)).toEqual([null, null, null, null]);
    expect(['31/12/2025', '29/02/2028', '2025-12-31', '1-2-26'].map(parseDate)).toEqual(['2025-12-31', '2028-02-29', '2025-12-31', '2026-02-01']);
    expect(['31/02/2027', '2027-02-31', '28/02/2027'].map(parseDateCell)).toEqual([null, null, '2027-02-28']);
    expect(parseTasks('titulo;prazo\nEntregar;31/02/2027', 'a.csv')[0]).toMatchObject({ title: 'Entregar', dueDate: null });
    expect(rowError({ date: '2026-02-31', ticker: 'X', type: 'buy', quantity: 1, price: 1, amount: 1 })).toBe('date');
    expect(parseTransactionsCsv('Data;Ativo;Tipo;Quantidade;Preço\n31/02/2026;PETR4;Compra;1.000;38,50').rows[0]).toMatchObject({ error: 'date', quantity: 1000, price: 38.5 });
  });
  it('"Transferir" e "Retirada" não são imposto; "IR" e "IRRF" são', () => {
    const types = (...l: string[]) => parseTransactionsCsv(`Data;Ativo;Tipo;Valor\n${l.map((x) => `05/01/2026;PETR4;${x};10`).join('\n')}`).rows.map((r) => r.type);
    expect(types('IR', 'IRRF', 'Imposto de renda', 'IR sobre venda futura')).toEqual(['fee', 'fee', 'fee', 'sell']);
    expect(types('Transferir', 'Retirada')).not.toContain('fee');
  });
  it('limite gasto certinho não passa do limite', () => {
    const cats = [{ id: 'c', kind: 'expense' as const, planned: 0 }] as never;
    const spent = (date: string, l: number[]) => l.map((amount) => ({ date, categoryId: 'c', amount }));
    expect(dayBudget(cats, spent('2027-01-01', [7, 25.5, 13.9, 11.5, 7.3, 8.7, 3.4, 22.7]) as never, '2027-01-02', 100)!.left).toBe(0);
    expect(monthRace(cats, [...spent('2026-12-01', [0.1, 0.2]), ...spent('2027-01-01', [0.3])] as never, '2027-01', '2027-01-02')!.diff).toBe(0);
    expect(budgetMonth(cats, spent('2027-01-01', [0.1, 0.2]) as never, '2027-01').expense.actual).toBe(0.3);
  });
});

describe('escola', () => {
  it('calendário em UTC entra na hora daqui; sem fuso, na hora escrita', () => {
    const one = (start: string) => parseIcs(ics('SUMMARY:Prova de Física', start), { subjects: [], defaultSubjectId: null })[0]!;
    // Como no horário de São Paulo, em qualquer máquina.
    const back = (d: Date) => new Date(+d - 3 * 3_600_000);
    const spies = [vi.spyOn(Date.prototype, 'getDate').mockImplementation(function (this: Date) { return back(this).getUTCDate(); }), vi.spyOn(Date.prototype, 'getHours').mockImplementation(function (this: Date) { return back(this).getUTCHours(); })];
    const z = one('DTSTART:20270311T010000Z');
    spies.forEach((s) => s.mockRestore());
    expect([z.date, z.time]).toEqual(['2027-03-10', '22:00']);
    const same = one('DTSTART;TZID=America/Sao_Paulo:20270311T130000');
    expect([same.date, same.time]).toEqual(['2027-03-11', '13:00']);
    const day = one('DTSTART;VALUE=DATE:20270311');
    expect([day.date, day.time]).toEqual(['2027-03-11', null]);
  });
  it('"8.5 de 10" é nota; com ponto, só é data se tiver o ano', () => {
    const rows = parseText('Prova de matemática 8.5 de 10\nProva de história nota 9.5\nProva de física 12/11 8.5/10', { year: 2027, subjects: [], defaultSubjectId: null });
    expect(rows.map((r) => [r.date, r.score, r.maxScore])).toEqual([[null, 8.5, 10], [null, 9.5, null], ['2027-11-12', 8.5, 10]]);
    expect(['12.11.2026', '12.11.26', '12/11', '12-11', '12.11'].map((x) => findDate(x, 2027)?.date ?? null)).toEqual(['2026-11-12', '2026-11-12', '2027-11-12', '2027-11-12', null]);
  });
  const model = (over: Partial<GradingModel>): GradingModel => ({ method: 'average', scale: 10, passing: 6, components: [], recovery: { enabled: false, cap: 6 }, bonus: { enabled: false, max: 1, above: 0 }, yearAggregation: 'average', ...over });
  it('a soma do ano que bate na média passa', () => {
    for (let p = 50; p <= 100; p++) for (const n of [2, 3, 4]) expect([p, n, yearGrade(model({ yearAggregation: 'sum', passing: p / 10 }), Array.from({ length: n }, () => ({ status: 'ok', value: p / 10 }) as never))]).toMatchObject([p, n, { passing: true }]);
    expect(yearGrade(model({ yearAggregation: 'sum', passing: 6.4 }), [6.4, 6.4, 6.39].map((value) => ({ status: 'ok', value }) as never))).toMatchObject({ passing: false });
  });
  it('comparar anos de escalas diferentes: nota igual à média passa', () => {
    for (const [scale, passing] of [[7, 5], [7, 3.9], [30, 16.8], [100, 56], [100, 68]] as const) {
      const year = (id: string, label: string, m: GradingModel) => ({ id, label, model: m, periods: [{ id: `${id}p`, name: 'P', start: null, end: null }], deletedAt: null });
      const years = [year('a', '2026', model({ scale, passing })), year('b', '2027', model({}))] as never as Parameters<typeof compareYears>[1][];
      const grade = (subjectId: string, periodId: string, maxScore: number, score: number) => ({ name: 'p', subjectId, periodId, componentId: null, maxScore, score, weight: 1 });
      const books = (score: number) => ({ years, subjects: [{ id: 's1', yearId: 'a', name: 'Mat', color: '', model: null }, { id: 's2', yearId: 'b', name: 'Mat', color: '', model: null }], assessments: [grade('s1', 'ap', scale, score), grade('s2', 'bp', 10, 8)], results: [] }) as never as Parameters<typeof compareYears>[0];
      expect([passing, compareYears(books(passing), years[1]!)!.rows[0]!.cells[0]!.passing]).toEqual([passing, true]);
      expect(compareYears(books(passing - scale * 0.05), years[1]!)!.rows[0]!.cells[0]!.passing).toBe(false);
    }
  });
  it('mudar a nota máxima não deixa as partes sem fechar', () => {
    const m = model({ method: 'sum', components: [3.33, 3.33, 3.34].map((max, i) => ({ id: `${i}`, code: `P${i}`, name: '', max })) });
    expect([5, 12, 15, 20, 25, 30, 100].filter((s) => modelProblems(rescale(m, s)).length)).toEqual([]);
    expect(rescale(model({ method: 'sum', components: [6, 4].map((max, i) => ({ id: `${i}`, code: `P${i}`, name: '', max })) }), 100).components.map((c) => c.max)).toEqual([60, 40]);
  });
  it('"durmo às 12" é meia-noite', () => {
    expect(sleepLines('acordo às 7 e durmo às 12')![1]).toMatch(/às 0:00$/);
    expect(sleepLines('durmo às 11')![0]).toMatch(/às 23:00$/);
    expect(sleepLines('acordo às 12')![0]).toMatch(/às 12:00$/);
  });
});

describe('foco, revisões e música', () => {
  it('foco esquecido ligado por mais de um dia pode ser terminado, com no máximo 24 horas', async () => {
    setDbForTests(new RoutigDB(`test-regras-${Math.random().toString(36).slice(2)}`));
    const t = startTimer({ mode: 'continuous', kind: 'free', taskId: null, ref: null, environment: 'minimal', sound: 'none' } as never, migrateFocusConfig(null), Date.parse('2027-01-04T20:00:00'), '2027-01-04');
    const s = sessionFromTimer(t, Date.parse('2027-01-05T20:30:00'), '');
    expect(s.actualMin).toBe(1440);
    await expect(saveFocusSession(s)).resolves.toMatchObject({ actualMin: 1440, completed: true });
    expect(sessionFromTimer(t, Date.parse('2027-01-04T21:10:00'), '').actualMin).toBe(70);
  });
  it('os botões da revisão nunca se invertem: Errei, Difícil, Bom, Fácil', () => {
    let states = [newSrsState()];
    for (let depth = 0; depth < 5; depth++) {
      for (const s of states) {
        const p = previewIntervals(s, '2027-01-07');
        expect([s, p.again <= p.hard, p.hard <= p.good, p.good <= p.easy]).toEqual([s, true, true, true]);
      }
      states = states.flatMap((s) => RATINGS.map((r) => review(s, r, '2027-01-07', '')));
    }
    const good = review(newSrsState(), 'good', '2027-01-07', '');
    expect(previewIntervals(good, '2027-01-08').good).toBe(3);
  });
  it('a cifra brasileira é reconhecida, e frase não', () => {
    const lines = ['C7M Am7 Dm7 G7', 'D7sus4 G7(9)', 'Bm7(b5) E7', 'F7M C/E', 'A° G#°', 'CM7', 'Cmaj7 Dsus4 Cadd9 Bbm6 E7(#9) Em7M'];
    expect(lines.filter((l) => !isChordLine(l))).toEqual([]);
    expect(['Amor', 'E agora', 'Cada dia', 'Com você', 'Dm de novo', 'A lua'].filter(isChordLine)).toEqual([]);
    expect(chordsInSheet('D7sus4 G7(9)\nE o sol\nA° D7sus4')).toEqual(['D7sus4', 'G7(9)', 'A°']);
    expect(parseChordList('CM7 Cm7 am Am')).toEqual(['CM7', 'Cm7', 'am']);
  });
  it('a lição de campo harmônico só oferece acordes de verdade', () => {
    const tx = { field: () => '', fieldWhy: () => '' } as unknown as TheoryText;
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    const bad = new Set<string>();
    for (let level = 1; level <= 5; level++) for (let n = 0; n < 60; n++) for (const a of theoryRound('field', level, tx, rnd)) {
      if (a.kind !== 'choice') continue;
      expect(new Set(a.options).size).toBe(4);
      for (const o of a.options) if (!/^[A-G][♯♭]?(?:m|7M|m7|7|dim|m7\(b5\))?$/.test(o)) bad.add(o);
    }
    expect([...bad]).toEqual([]);
  });
  it('"Hey, Soul Sister - Train": o traço vale mais que a vírgula', () => {
    expect([parseSong('Hey, Soul Sister - Train'), parseSong('Wonderwall, Oasis'), parseSong('Wonderwall - Oasis'), parseSong('Yellow')]).toEqual([{ name: 'Hey, Soul Sister', artist: 'Train' }, { name: 'Wonderwall', artist: 'Oasis' }, { name: 'Wonderwall', artist: 'Oasis' }, { name: 'Yellow', artist: '' }]);
  });
});

describe('períodos e chefão do ano', () => {
  it('"no mês passado" é o mês do calendário, e o ano também', () => {
    const before = (kind: 'week' | 'month' | 'year', day: string) => Object.values(previousRange(rangeFor(kind, day, 1)));
    expect(before('month', '2027-03-15')).toEqual(['2027-02-01', '2027-02-28']);
    expect(before('month', '2027-02-10')).toEqual(['2027-01-01', '2027-01-31']);
    expect(before('month', '2027-01-31')).toEqual(['2026-12-01', '2026-12-31']);
    expect(before('year', '2029-06-01')).toEqual(['2028-01-01', '2028-12-31']);
    expect(before('week', '2027-03-03')).toEqual(['2027-02-22', '2027-02-28']);
    expect(previousRange({ from: '2027-03-05', to: '2027-03-14' })).toEqual({ from: '2027-02-23', to: '2027-03-04' });
  });
  const boss = (over: Partial<Boss> = {}): Boss => ({ name: 'O Rolo', art: 'reel', life: 3, rule: '', hits: [], ...over });
  it('o chefão de dezembro fica até o dia 31 quando o plano deste ano tem um; sem ele, já é o de janeiro', () => {
    const plan = { ...emptyYear(), bosses: { '12': boss() } };
    expect(['2027-12-25', '2027-12-26', '2027-12-31'].map((d) => bossTurn(d, plan))).toEqual(Array(3).fill({ year: 2027, month: '12' }));
    expect(bossTurn('2028-01-01', emptyYear())).toEqual({ year: 2028, month: '01' });
    for (const only of [emptyYear(), { ...emptyYear(), bosses: { '11': boss() } }]) {
      expect(bossTurn('2027-12-28', only)).toEqual({ year: 2028, month: '01' });
      expect(bossTurn('2027-12-25', only)).toEqual({ year: 2027, month: '12' });
    }
  });
  it('o golpe automático vale pela palavra, não por um pedaço dela', () => {
    const left = (auto: string, title: string) => fightOf(boss({ auto }), '2027-03', '2027-03-10', [{ date: '2027-03-10', title }]).left;
    expect([left('arte', 'Fazer a parte do trabalho'), left('ver', 'Escrever a redação')]).toEqual([3, 3]);
    expect([left('violao', 'Toquei violão'), left('estud', 'Estudei alemão'), left('Arte', 'Aula de arte'), left('soul sister', 'Toquei Hey, Soul Sister')]).toEqual([2, 2, 2, 2]);
  });
});

describe('outras leituras', () => {
  it('"dia 31" num mês de 30 pula para o próximo que tem', () => {
    expect([inboxDate('pagar dia 31', '2027-04-10'), inboxDate('pagar dia 30', '2027-02-10'), inboxDate('festa 29/2', '2027-02-10'), inboxDate('pagar dia 5', '2027-12-10'), inboxDate('pagar dia 10', '2027-12-10'), inboxDate('dia 32', '2027-04-10'), inboxDate('31/02', '2027-04-10')]).toEqual(['2027-05-31', '2027-03-30', '2028-02-29', '2028-01-05', '2027-12-10', null, null]);
  });
  it('"Correr 400 m" não são minutos', () => {
    expect(stepMinutes('Correr 400 m')).toBeLessThan(60);
    expect(stepMinutes('Nadar 50 m')).toBe(stepMinutes('Nadar'));
    expect([stepMinutes('ler 10 min'), stepMinutes('ler 10m'), stepMinutes('ler 10 m'), stepMinutes('correr 20 minutos')]).toEqual([10, 10, 10, 20]);
  });
  it('em inglês, "shower" não é festa nem "apple" é programar', () => {
    for (const s of ['Take a shower', 'Appointment', 'Apple pie', 'Ready for school', 'Triple']) expect([s, ['party', 'code', 'book', 'trip'].includes(iconFor(s))]).toEqual([s, false]);
    expect(['Show do Coldplay', 'My app', 'Criar apps', 'Read a book', 'Reading', 'Trip to Rio', 'Running', 'Run 5k', 'Ler Dune'].map((s) => iconFor(s))).toEqual(['party', 'code', 'code', 'book', 'book', 'trip', 'sport', 'sport', 'book']);
  });
  it('a academia diz "até falhar" no idioma da pessoa', () => {
    const e = [{ name: 'Flexão', sets: 1, reps: 10, kg: null, fail: true }] as GymExercise[];
    expect([prepare(e, [])[0]!.aim, prepare(e, [], 'en-US')[0]!.aim]).toEqual(['até falhar', 'to failure']);
  });
  it('a caixa de um desenho enorme sai sem quebrar', () => {
    const s = Array.from({ length: 1000 }, () => ({ points: Array.from({ length: 200 }, (_, i) => [i, 2 * i, 0.5]) })) as unknown as Stroke[];
    expect(strokesBounds(s)).toEqual({ x: 0, y: 0, w: 199, h: 398 });
    expect(strokesBounds([])).toBeNull();
  });
  it('calendário de fora: aula cancelada não volta, e o alarme não vira descrição', () => {
    const [e] = parseIcsEvents(ics('SUMMARY:Kumon', 'DTSTART:20270104T150000', 'DTEND:20270104T160000', 'RRULE:FREQ=WEEKLY;BYDAY=MO', 'EXDATE:20270111T150000,20270118T150000', 'EXDATE;VALUE=DATE:20270201', 'BEGIN:VALARM', 'DESCRIPTION:This is an event reminder', 'END:VALARM'));
    expect(e).toMatchObject({ title: 'Kumon', description: '', recurrence: { exceptions: ['2027-01-11', '2027-01-18', '2027-02-01'] } });
  });
  it('compromisso de vários dias remarcado sai no .ics com todos os dias', () => {
    const e = { id: 'e', title: 'Acampamento', description: '', location: '', allDay: true, start: '2027-01-04', endDate: '2027-01-06', startTime: null, durationMin: 60, recurrence: { freq: 'monthly', interval: 1, weekdays: [], until: '2027-03-31', exceptions: [], pauses: [] }, overrides: { '2027-02-04': { date: '2027-02-10' } } } as unknown as CalendarEvent;
    expect(parseIcsEvents(eventsToIcs([e], new Date('2027-01-01T12:00:00'))).map((x) => [x.start, x.endDate])).toEqual([['2027-01-04', '2027-01-06'], ['2027-02-10', '2027-02-12']]);
  });
});
