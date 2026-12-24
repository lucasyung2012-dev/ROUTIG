import { seeDayReport } from '@/data/dayReportSeen';
import { beforeEach, expect, it } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { createEvent } from '@/data/eventsRepo';
import { createHabit } from '@/data/habitsRepo';
import { gatherAlertInput } from '@/data/notificationsRepo';
import { completeStop, loadRouteDay, setDayMode, skipStop } from '@/data/routeRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyEventInput } from '@/domain/events';
import { dictate } from '@/domain/dictate';
import { emptyHabitInput } from '@/domain/habits';
import { computeAlerts, DEFAULT_NOTIF_CONFIG } from '@/domain/notifications';
import { emptyTaskInput } from '@/domain/tasks';

const T = todayKey();
beforeEach(async () => {
  setDbForTests(new RoutigDB(`test-skip-${Math.random().toString(36).slice(2)}`));
  await setDayMode(T, 'free');
});
const keys = async (now = new Date()) => computeAlerts(await gatherAlertInput(1, now), DEFAULT_NOTIF_CONFIG).map((a) => a.key);
const stop = async (title: string) => (await loadRouteDay(T, T, 1)).stops.find((s) => s.title === title)!;

it('"Hoje não" também cala a notificação da tarefa, do compromisso e do hábito; desfazer traz de volta', async () => {
  const task = await createTask({ ...emptyTaskInput(), title: 'Arrumar a mochila', dueDate: T, dueTime: '23:30' });
  const ev = await createEvent({ ...emptyEventInput({ start: T, endDate: T }), title: 'Dentista', allDay: false, startTime: '23:00', durationMin: 20, reminders: [30] });
  const h = await createHabit({ ...emptyHabitInput(T), name: 'Beber água' });
  const mine = async () => (await keys()).filter((k) => k.startsWith(`task:${task.id}`) || k.startsWith(`event:${ev.id}`) || k.startsWith('habits:')).length;
  expect(await mine()).toBe(3);
  const undo = await skipStop(await stop('Arrumar a mochila'), T);
  await skipStop(await stop('Dentista'), T);
  await skipStop({ ...(await stop('Dentista')), key: `habit:${h.id}`, source: 'habit', refId: h.id, title: h.name } as never, T);
  expect(await mine()).toBe(0);
  await undo();
  expect(await mine()).toBe(1);
});

it('atrasada que ficou para outro dia não cobra hoje, mas volta amanhã', async () => {
  await createTask({ ...emptyTaskInput(), title: 'Ligar para o Pedro', dueDate: addDays(T, -2) });
  expect(await keys()).toContain(`tasks-overdue:${T}`);
  await skipStop({ key: '', source: 'task', refId: (await loadRouteDay(T, T, 1)).stops.find((s) => s.title === 'Ligar para o Pedro')!.refId, title: 'x', from: '', icon: 'task', minutes: 0, at: null, approx: false, done: false, short: false }, T);
  expect(await keys()).not.toContain(`tasks-overdue:${T}`);
  const next = new Date();
  next.setDate(next.getDate() + 1);
  expect(await keys(next)).toContain(`tasks-overdue:${addDays(T, 1)}`);
});

it('relatório do dia não toca antes de dormir: chega na manhã seguinte, se não foi visto e se o dia teve alguma coisa', async () => {
  localStorage.removeItem('routig.dayReport.seen');
  const next = addDays(T, 1);
  const due = async (day: string) => (await gatherAlertInput(1, new Date(`${day}T06:00:00`))).dayReportDue;
  await createTask({ ...emptyTaskInput(), title: 'Estudar', dueDate: T });
  expect(await due(next)).toBe(false);
  await completeStop(await stop('Estudar'), T);
  expect(await due(T)).toBe(false);
  expect(await due(next)).toBe(true);
  seeDayReport(T, addDays(T, -1));
  expect(await due(next)).toBe(true);
  seeDayReport(T, T);
  expect(await due(next)).toBe(false);
  localStorage.removeItem('routig.dayReport.seen');
});

it('capítulo não vira hora, nem de madrugada', () => {
  expect(dictate('ler capítulo três até cinco', new Date(2026, 11, 24, 0, 5))).not.toMatch(/\d:\d/);
  expect(dictate('jogar até as 6', new Date(2026, 11, 23, 16, 0))).toMatch(/18:00/);
});
