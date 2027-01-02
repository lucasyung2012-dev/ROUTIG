import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { settle } from '@/data/closeDayRepo';
import { createEvent, inputOf, updateEvent, updateFollowing, updateOccurrence } from '@/data/eventsRepo';
import { completeStop, loadRouteDay, uncheckStop } from '@/data/routeRepo';
import { createTask, skipOccurrence, toggleDone, undoOccurrence, updateTask } from '@/data/tasksRepo';
import { removeThing } from '@/data/talkActRepo';
import { addDays, diffDays, weekday } from '@/domain/dates';
import { emptyEventInput, occurrencesInRange } from '@/domain/events';
import type { Stop } from '@/domain/route';
import { emptyTaskInput, nextOccurrence, recurrenceSchema, upcomingOccurrences, type Recurrence } from '@/domain/tasks';

beforeEach(() => setDbForTests(new RoutigDB(`test-ancora-${Math.random().toString(36).slice(2)}`)));
afterEach(() => vi.useRealTimers());
const rec = (freq: Recurrence['freq'], over: Partial<Recurrence> = {}): Recurrence => ({ freq, interval: 1, weekdays: [], pauses: [], exceptions: [], until: null, ...over });
const make = (title: string, dueDate: string, recurrence: Recurrence) => createTask({ ...emptyTaskInput(), title, dueDate, recurrence });
const due = async (id: string) => (await getDb().tasks.get(id))!.dueDate;
const doneTimes = async (id: string, n: number) => {
  const out: Array<string | null> = [];
  for (let i = 0; i < n; i++) {
    await toggleDone(id);
    out.push(await due(id));
  }
  return out;
};

describe('tarefa que se repete guarda o dia escolhido', () => {
  it('todo dia 31 passa por fevereiro e volta para o 31; 29/02 volta no próximo ano bissexto', async () => {
    const m = await make('Pagar', '2027-01-31', rec('monthly'));
    expect(await doneTimes(m.id, 4)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    const y = await make('Aniversário', '2028-02-29', rec('yearly'));
    expect(await doneTimes(y.id, 4)).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
    const s = await make('Conta', '2027-01-31', rec('monthly'));
    await skipOccurrence(s.id);
    await skipOccurrence(s.id);
    expect(await due(s.id)).toBe('2027-03-31');
  });

  it('fechar o dia passa só esta vez para amanhã, no mês, no ano e na semana', async () => {
    const close = (id: string, from: string, to: string) => settle({ source: 'task', refId: id } as Stop, 'next', from, to);
    const m = await make('Mesada', '2027-03-10', rec('monthly'));
    await close(m.id, '2027-03-10', '2027-03-11');
    expect(await due(m.id)).toBe('2027-03-11');
    expect(await doneTimes(m.id, 2)).toEqual(['2027-04-10', '2027-05-10']);
    const w = await make('Lixo', '2027-03-08', rec('weekly', { interval: 2 }));
    await close(w.id, '2027-03-08', '2027-03-09');
    expect(await doneTimes(w.id, 2)).toEqual(['2027-03-22', '2027-04-05']);
    const last = await make('Aluguel', '2027-01-31', rec('monthly'));
    await close(last.id, '2027-01-31', '2027-02-01');
    expect(await doneTimes(last.id, 2)).toEqual(['2027-02-28', '2027-03-31']);
  });

  it('a tarefa antiga, sem o dia guardado, também é adiada só desta vez', async () => {
    const t = await make('Mesada', '2027-03-10', rec('monthly'));
    await getDb().tasks.update(t.id, { recurrence: rec('monthly') });
    await updateTask(t.id, { dueDate: '2027-03-12' });
    expect(await doneTimes(t.id, 1)).toEqual(['2027-04-10']);
  });

  it.each(['pular', 'concluir'])('%s: a tarefa antiga, sem o dia guardado, continua no dia 31 e no 29/02', async (how) => {
    const old = async (due0: string, freq: Recurrence['freq']) => {
      const t = await make(`Antiga ${freq}`, due0, rec(freq));
      await getDb().tasks.update(t.id, { recurrence: rec(freq) });
      const out: Array<string | null> = [];
      for (let i = 0; i < 4; i++) {
        await (how === 'pular' ? skipOccurrence(t.id) : toggleDone(t.id));
        out.push(await due(t.id));
      }
      return out;
    };
    expect(await old('2027-01-31', 'monthly')).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    expect(await old('2028-02-29', 'yearly')).toEqual(['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  });

  it('mudar o dia ou a repetição no formulário recomeça a série; mudar o nome não', async () => {
    const t = await make('Mesada', '2027-01-31', rec('monthly'));
    await toggleDone(t.id);
    const now = (await getDb().tasks.get(t.id))!;
    await updateTask(t.id, { title: 'Aluguel', dueDate: now.dueDate, recurrence: now.recurrence });
    expect(await doneTimes(t.id, 1)).toEqual(['2027-03-31']);
    await updateTask(t.id, { dueDate: '2027-04-15', recurrence: now.recurrence });
    expect(await doneTimes(t.id, 1)).toEqual(['2027-05-15']);
    await updateTask(t.id, { dueDate: '2027-05-15', recurrence: rec('weekly', { anchor: '2027-01-31' }) });
    expect(await doneTimes(t.id, 1)).toEqual(['2027-05-22']);
  });

  it('a versão antiga do app, que não conhece o dia guardado, continua valendo; o exemplo na tela usa o dia novo', () => {
    expect(recurrenceSchema.parse(rec('monthly'))).toEqual(rec('monthly'));
    expect(nextOccurrence('2027-03-11', rec('monthly'))).toBe('2027-04-11');
    expect(upcomingOccurrences({ dueDate: '2027-02-28', recurrence: rec('monthly', { anchor: '2027-01-31' }) }, 3)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
    expect(upcomingOccurrences({ dueDate: '2027-02-15', recurrence: rec('monthly', { anchor: '2027-01-31' }) }, 2)).toEqual(['2027-02-15', '2027-03-15']);
  });
});

describe('a cada duas semanas', () => {
  const run = (start: string, weekdays: number[], interval = 2, over: Partial<Recurrence> = { monday: true }) => {
    const out = [start];
    for (let i = 0; i < 4; i++) out.push(nextOccurrence(out.at(-1)!, rec('weekly', { weekdays, interval, ...over }), start)!);
    return out;
  };
  it('na série nova, sábado e domingo ficam no mesmo fim de semana', () => {
    expect(run('2027-01-02', [6, 0])).toEqual(['2027-01-02', '2027-01-03', '2027-01-16', '2027-01-17', '2027-01-30']);
  });
  it('sem domingo no meio, nada muda', () => {
    expect(run('2027-01-04', [1, 3])).toEqual(['2027-01-04', '2027-01-06', '2027-01-18', '2027-01-20', '2027-02-01']);
    expect(run('2027-01-03', [0])).toEqual(['2027-01-03', '2027-01-17', '2027-01-31', '2027-02-14', '2027-02-28']);
    expect(run('2027-01-02', [6, 0], 1)).toEqual(['2027-01-02', '2027-01-03', '2027-01-09', '2027-01-10', '2027-01-16']);
  });
});

describe('série "a cada duas semanas" que já existia', () => {
  it('compromisso: mesmas datas de antes, com o que foi anotado e o que foi pulado', () => {
    const e = { ...emptyEventInput({ title: 'Aula', start: '2026-11-01', endDate: '2026-11-01', recurrence: rec('weekly', { interval: 2, weekdays: [2], exceptions: ['2026-12-01'] }), overrides: { '2026-11-17': { title: 'PROVA', notes: 'levar caneta' } } }), id: 'e', createdAt: '', updatedAt: '', deletedAt: null, rev: 1 };
    const seen = (x: typeof e) => occurrencesInRange(x, '2026-11-01', '2026-12-31').map((o) => `${o.date} ${o.title}`);
    expect(seen(e)).toEqual(['2026-11-01 Aula', '2026-11-03 Aula', '2026-11-17 PROVA', '2026-12-15 Aula', '2026-12-29 Aula']);
  });
  it('tarefa e compromisso: a conta é a mesma de antes, e editar o título não troca a série', async () => {
    // A conta do app antes desta mudança: semana de domingo a sábado, a partir do início.
    const old = (from: string, days: number[], n: number, start: string) => {
      const sunday = (d: string) => addDays(d, -weekday(d));
      for (let d = addDays(from, 1); ; d = addDays(d, 1)) if (days.includes(weekday(d)) && (diffDays(sunday(d), sunday(start)) / 7) % n === 0) return d;
    };
    for (let i = 0; i < 300; i++) {
      const [start, n] = [addDays('2026-01-01', i), 2 + (i % 4)];
      const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => (i * 37 + 11) >> d & 1);
      if (!days.length) continue;
      let [a, b] = [start, start];
      for (let k = 0; k < 6; k++) {
        a = old(a, days, n, a);
        b = nextOccurrence(b, rec('weekly', { weekdays: days, interval: n }), start)!;
        expect(b).toBe(a);
      }
    }
    const t = await make('Aula', '2026-11-01', rec('weekly', { interval: 2, weekdays: [2] }));
    await getDb().tasks.update(t.id, { recurrence: rec('weekly', { interval: 2, weekdays: [2] }) });
    await updateTask(t.id, { title: 'Aula de canto' });
    expect(await doneTimes(t.id, 3)).toEqual(['2026-11-03', '2026-11-17', '2026-12-01']);
    const e = await createEvent(emptyEventInput({ title: 'Aula', start: '2026-11-01', endDate: '2026-11-01', recurrence: rec('weekly', { interval: 2, weekdays: [2] }) }));
    expect(e.recurrence!.monday).toBe(true);
    await getDb().events.update(e.id, { recurrence: rec('weekly', { interval: 2, weekdays: [2] }) });
    const back = await updateEvent(e.id, { ...inputOf((await getDb().events.get(e.id))!), title: 'Canto' });
    const next = await updateFollowing(e.id, '2026-11-17', inputOf(back));
    expect([back.recurrence!.monday, next.recurrence!.monday]).toEqual([undefined, undefined]);
    expect(occurrencesInRange(next, '2026-11-01', '2026-12-31').map((o) => o.date)).toEqual(['2026-11-17', '2026-12-01', '2026-12-15', '2026-12-29']);
  });
});

describe('feita antes do dia', () => {
  const early = async (from: string, on: string, r: Recurrence) => {
    const t = await make(`Cedo ${r.freq} ${r.weekdays}`, from, r);
    await updateTask(t.id, { dueDate: on });
    return t.id;
  };
  it('não volta para a mesma vez: mês, ano e semana, ao concluir e ao pular', async () => {
    for (const end of [toggleDone, skipOccurrence]) {
      for (const [due0, r, next] of [
        ['2027-01-20', rec('monthly'), '2027-02-20'],
        ['2027-01-20', rec('yearly'), '2028-01-20'],
        ['2027-01-08', rec('weekly'), '2027-01-15'],
        ['2027-01-08', rec('weekly', { weekdays: [5] }), '2027-01-15'],
      ] as const) {
        const id = await early(due0, '2027-01-05', r);
        await updateTask(id, { dueDate: '2027-01-06' });
        await end(id);
        expect([r.freq, await due(id)]).toEqual([r.freq, next]);
        expect((await getDb().tasks.get(id))!.recurrence!.turn).toBeUndefined();
      }
    }
  });
  it('a de todo dia continua contando do prazo, e desistir de adiantar não deixa rastro', async () => {
    const d = await early('2027-01-20', '2027-01-05', rec('daily', { interval: 3 }));
    await toggleDone(d);
    expect(await due(d)).toBe('2027-01-08');
    const m = await early('2027-01-20', '2027-01-05', rec('monthly'));
    await updateTask(m, { dueDate: '2027-01-20' });
    expect((await getDb().tasks.get(m))!.recurrence).toEqual(rec('monthly', { anchor: '2027-01-20', monday: true }));
  });
  it('o formulário mostra a próxima certa; salvar sem mexer no dia não muda nada, e dia novo recomeça', async () => {
    const id = await early('2027-01-20', '2027-01-05', rec('monthly'));
    const t = (await getDb().tasks.get(id))!;
    expect(upcomingOccurrences(t, 3)).toEqual(['2027-01-05', '2027-02-20', '2027-03-20']);
    await updateTask(id, { title: 'Outro', dueDate: t.dueDate, recurrence: t.recurrence });
    expect((await getDb().tasks.get(id))!.recurrence).toEqual(t.recurrence);
    expect(upcomingOccurrences({ dueDate: '2027-01-07', recurrence: t.recurrence }, 2)).toEqual(['2027-01-07', '2027-02-07']);
    await updateTask(id, { dueDate: '2027-01-07', recurrence: t.recurrence });
    expect(await doneTimes(id, 1)).toEqual(['2027-02-07']);
  });
  it('desmarcar e fazer de novo também não volta para a mesma vez', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5, 12) });
    const id = await early('2027-01-20', '2027-01-05', rec('monthly'));
    await toggleDone(id);
    await undoOccurrence(id, '2027-01-05');
    expect(await due(id)).toBe('2027-01-05');
    expect(await doneTimes(id, 1)).toEqual(['2027-02-20']);
  });
});

it('adiar, pular pelo "+" e desfazer deixa a tarefa exatamente como era', async () => {
  for (const [from, to, next] of [['2027-01-31', '2027-02-02', '2027-02-28'], ['2027-01-31', '2027-01-15', '2027-02-28']] as const) {
    const t = await make('Conta', from, rec('monthly'));
    await updateTask(t.id, { dueDate: to, dueTime: '09:00', once: { time: '08:00' } });
    const before = (await getDb().tasks.get(t.id))!;
    const undo = await removeThing({ key: '', kind: 'task', id: t.id, title: 'Conta', date: to, time: null, minutes: 0, series: to });
    expect(await due(t.id)).toBe(next);
    await undo();
    const { rev: _r, updatedAt: _u, ...back } = (await getDb().tasks.get(t.id))!;
    expect(before).toMatchObject(back);
    expect(await doneTimes(t.id, 1)).toEqual([next]);
  }
});

it.each([1, 2, 3])('compromisso a cada %i dias, mudado para longe, aparece uma vez', async (interval) => {
  const e = await createEvent(emptyEventInput({ title: 'Remédio', start: '2026-01-05', endDate: '2026-01-05', recurrence: rec('daily', { interval, until: '2026-03-01' }) }));
  const day = addDays('2026-01-05', interval * 3);
  const m = await updateOccurrence(e.id, day, { date: '2026-05-01' });
  expect(occurrencesInRange(m, '2026-05-01', '2026-05-01').map((o) => o.seriesDate)).toEqual([day]);
  // O dia que não é da série não inventa compromisso.
  const off = { ...m, overrides: { [addDays('2026-01-05', interval * 3 + 1)]: { date: '2026-05-01' } } };
  expect(occurrencesInRange(off, '2026-05-01', '2026-05-01')).toHaveLength(interval === 1 ? 1 : 0);
});

it('compromisso mudado para mais de um mês depois aparece no dia novo, uma vez', async () => {
  const e = await createEvent(emptyEventInput({ title: 'Dentista', start: '2027-01-05', endDate: '2027-01-05', startTime: '10:00', recurrence: rec('monthly') }));
  const m = await updateOccurrence(e.id, '2027-02-05', { date: '2027-03-20' });
  const on = (from: string, to = from) => occurrencesInRange(m, from, to).map((o) => o.date);
  expect(on('2027-03-20')).toEqual(['2027-03-20']);
  expect(on('2027-02-05')).toEqual([]);
  expect(on('2027-01-01', '2027-04-30').sort()).toEqual(['2027-01-05', '2027-03-05', '2027-03-20', '2027-04-05']);
  const far = await updateOccurrence(e.id, '2027-06-05', { date: '2027-01-20' });
  expect(occurrencesInRange(far, '2027-01-20', '2027-01-20')).toHaveLength(1);
  // Um dia que não é da série, ou que saiu dela, não inventa compromisso.
  expect(occurrencesInRange({ ...m, recurrence: { ...m.recurrence!, until: '2027-01-31' } }, '2027-03-20', '2027-03-20')).toEqual([]);
  expect(occurrencesInRange({ ...m, recurrence: { ...m.recurrence!, exceptions: ['2027-02-05'] } }, '2027-03-20', '2027-03-20')).toEqual([]);
});

describe('desmarcar uma tarefa que se repete', () => {
  const D = '2027-03-08';
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 2, 8, 12) }));

  it('volta para o dia e sai do que foi feito', async () => {
    const t = await make('Levar o lixo', D, rec('weekly', { weekdays: [weekday(D)] }));
    await completeStop((await loadRouteDay(D, D, 1)).stops.find((s) => s.refId === t.id)!, D);
    expect(await due(t.id)).toBe(addDays(D, 7));
    await uncheckStop((await loadRouteDay(D, D, 1)).stops.find((s) => s.refId === t.id)!, D);
    expect(await getDb().tasks.get(t.id)).toMatchObject({ dueDate: D, occurrences: [], completedAt: null });
    expect((await loadRouteDay(D, D, 1)).stops.find((s) => s.refId === t.id)?.done).toBe(false);
  });

  it('a última da série reabre; uma vez antiga sai sem mexer no dia de agora', async () => {
    const end = await make('Curso', D, rec('weekly', { until: D }));
    await toggleDone(end.id);
    await undoOccurrence(end.id, D);
    expect(await getDb().tasks.get(end.id)).toMatchObject({ dueDate: D, occurrences: [], completedAt: null, statusId: 'todo' });
    const t = await make('Regar', D, rec('daily'));
    await toggleDone(t.id);
    vi.setSystemTime(new Date(2027, 2, 9, 12));
    await toggleDone(t.id);
    await undoOccurrence(t.id, D);
    const now = (await getDb().tasks.get(t.id))!;
    expect([now.dueDate, now.occurrences.map((o) => o.date)]).toEqual(['2027-03-10', ['2027-03-09']]);
  });
});

describe('a mesma vez pedida duas vezes', () => {
  const stopOf = (id: string): Stop => ({ key: `task:${id}`, source: 'task', refId: id, title: 'Conta', from: '', icon: 'star', minutes: 0, at: null, approx: false, done: false, short: false }) as Stop;
  const ways: Array<[string, (id: string) => Promise<unknown>, 'done' | 'skipped']> = [
    ['concluir', (id) => toggleDone(id), 'done'],
    ['concluir pelo estado', (id) => updateTask(id, { statusId: 'done' }), 'done'],
    ['concluir a parada', (id) => completeStop(stopOf(id), '2027-01-20'), 'done'],
    ['pular', (id) => skipOccurrence(id), 'skipped'],
  ];

  it.each(ways)('%s: dois toques com o banco ocupado andam um mês só', async (_, act, kind) => {
    const t = await make('Conta', '2027-01-20', rec('monthly'));
    const db = getDb();
    const long = db.transaction('rw', db.tables, async () => {
      for (let i = 0; i < 60; i++) await db.tasks.count();
    });
    await Promise.all([act(t.id), act(t.id)]);
    await long;
    const now = (await db.tasks.get(t.id))!;
    expect([now.dueDate, now.occurrences.map((o) => [o.date, o.kind])]).toEqual(['2027-02-20', [['2027-01-20', kind]]]);
    // Terminou: a vez seguinte continua valendo.
    await act(t.id);
    expect(await due(t.id)).toBe('2027-03-20');
  });

  it('com o dia da vez, o segundo pedido não faz nada, mesmo depois de o primeiro terminar', async () => {
    for (const act of [toggleDone, skipOccurrence]) {
      const t = await make('Conta', '2027-01-20', rec('monthly'));
      const first = await act(t.id, '2027-01-20');
      const before = await getDb().tasks.get(t.id);
      const again = await act(t.id, '2027-01-20');
      expect(again.completedOccurrence).toEqual(first.completedOccurrence);
      expect(await getDb().tasks.get(t.id)).toEqual(before);
      await act(t.id, '2027-02-20');
      expect(await due(t.id)).toBe('2027-03-20');
    }
  });

  it('o outro aparelho adiou: com o dia da tela velha, faz ou pula a vez de agora, e a resposta diz a verdade', async () => {
    for (const [act, kind] of [[toggleDone, 'done'], [skipOccurrence, 'skipped']] as const) {
      const t = await make('Conta', '2027-01-20', rec('monthly'));
      await updateTask(t.id, { dueDate: '2027-01-22' });
      const r = await act(t.id, '2027-01-20');
      const now = (await getDb().tasks.get(t.id))!;
      expect(r.completedOccurrence).toEqual({ date: '2027-01-22', next: '2027-02-20' });
      expect([now.dueDate, now.occurrences.map((o) => [o.date, o.kind])]).toEqual(['2027-02-20', [['2027-01-22', kind]]]);
    }
  });

  it('marcar e desmarcar com o banco ocupado: vale o último pedido', async () => {
    const t = await createTask({ ...emptyTaskInput(), title: 'x' });
    const db = getDb();
    const status = async () => (await db.tasks.get(t.id))!.statusId;
    const long = () =>
      db.transaction('rw', db.tables, async () => {
        for (let i = 0; i < 60; i++) await db.tasks.count();
      });
    const open = await status();
    await Promise.all([long(), updateTask(t.id, { statusId: 'done' }), updateTask(t.id, { statusId: open })]);
    expect(await status()).toBe(open);
    // Sem dizer qual estado, a tela ainda mostra "por fazer": o segundo toque repete o primeiro. Gravado, o próximo desmarca.
    await Promise.all([long(), toggleDone(t.id), toggleDone(t.id)]);
    expect(await status()).toBe('done');
    await Promise.all([long(), toggleDone(t.id)]);
    expect(await status()).toBe(open);
  });

  it('a tarefa comum: dois toques ao mesmo tempo concluem, e o toque seguinte reabre', async () => {
    const t = await createTask({ ...emptyTaskInput(), title: 'x' });
    await Promise.all([toggleDone(t.id), toggleDone(t.id)]);
    expect((await getDb().tasks.get(t.id))!.completedAt).not.toBeNull();
    await toggleDone(t.id);
    expect((await getDb().tasks.get(t.id))!.completedAt).toBeNull();
  });
});
