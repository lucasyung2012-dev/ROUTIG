import { beforeEach, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createEvent, updateOccurrence } from '@/data/eventsRepo';
import { gatherAlertInput } from '@/data/notificationsRepo';
import { upcomingAlerts } from '@/data/pushRepo';
import { emptyEventInput } from '@/domain/events';
import { computeAlerts, DEFAULT_NOTIF_CONFIG } from '@/domain/notifications';

beforeEach(() => setDbForTests(new RoutigDB(`test-antes-${Math.random().toString(36).slice(2)}`)));
const at = (day: number, hour: number) => new Date(2027, 2, day, hour);
/** As notificações de compromisso que já valem nesta hora. */
const shown = async (now: Date) =>
  computeAlerts(await gatherAlertInput(1, now), DEFAULT_NOTIF_CONFIG)
    .filter((a) => a.category === 'events' && new Date(a.at) <= now)
    .map((a) => a.key.split(':').slice(2).join(':'));

it('a notificação de "2 dias antes" chega dois dias antes, na hora, e uma vez só', async () => {
  await createEvent(emptyEventInput({ title: 'Dentista', start: '2027-03-10', endDate: '2027-03-10', startTime: '10:00', reminders: [60, 2880] }));
  expect(await shown(at(7, 23))).toEqual([]);
  expect(await shown(at(8, 9))).toEqual([]);
  expect(await shown(at(8, 11))).toEqual(['2027-03-10:2880']);
  expect(await shown(at(9, 11))).toEqual(['2027-03-10:2880']);
  expect(await shown(at(10, 9))).toEqual(['2027-03-10:60']);
});

it('vale na série, e quem só tem lembrete do dia não muda', async () => {
  const e = await createEvent(emptyEventInput({ title: 'Inglês', start: '2027-03-03', endDate: '2027-03-03', startTime: '10:00', reminders: [2880], recurrence: { freq: 'weekly', interval: 1, weekdays: [3], pauses: [], exceptions: [], until: null } }));
  expect(await shown(at(8, 11))).toEqual(['2027-03-10:2880']);
  await getDb().events.update(e.id, { reminders: [60] });
  expect((await gatherAlertInput(1, at(8, 11))).events).toEqual([]);
});

it('lembrete visto tarde diz quanto falta de verdade; depois que começou, não aparece', async () => {
  const lead = async (now: Date) => computeAlerts(await gatherAlertInput(1, now), DEFAULT_NOTIF_CONFIG).filter((a) => a.category === 'events' && new Date(a.at) <= now).map((a) => a.title.vars!.lead);
  await createEvent(emptyEventInput({ title: 'Dentista', start: '2027-03-10', endDate: '2027-03-10', startTime: '10:00', reminders: [2880] }));
  expect(await lead(at(8, 10))).toEqual(['48h']);
  expect(await lead(new Date(2027, 2, 8, 10, 7))).toEqual(['48h']);
  expect(await lead(at(9, 20))).toEqual(['14h']);
  expect(await lead(new Date(2027, 2, 10, 9, 20))).toEqual(['40 min']);
  for (const late of [at(10, 10), at(10, 18), at(11, 9)]) expect(await lead(late)).toEqual([]);
  // O que o aparelho agenda para tocar na hora certa leva a antecedência certa.
  const planned = (await upcomingAlerts({ ...DEFAULT_NOTIF_CONFIG, quiet: { ...DEFAULT_NOTIF_CONFIG.quiet, on: false } }, 1, at(7, 12))).filter((a) => a.category === 'events');
  expect(planned.map((a) => [a.at, a.title.vars!.lead])).toEqual([['2027-03-08T10:00:00', '48h']]);
});

it('o "é agora" vale no dia, e não no seguinte', async () => {
  await createEvent(emptyEventInput({ title: 'Dentista', start: '2027-03-10', endDate: '2027-03-10', startTime: '10:00', reminders: [0] }));
  expect(await shown(at(10, 11))).toEqual(['2027-03-10:0']);
  expect(await shown(at(11, 9))).toEqual([]);
});

it('duas vezes da mesma série no mesmo dia têm cada uma a sua notificação', async () => {
  const e = await createEvent(emptyEventInput({ title: 'Inglês', start: '2027-03-09', endDate: '2027-03-09', startTime: '10:00', reminders: [0], recurrence: { freq: 'daily', interval: 1, weekdays: [], pauses: [], exceptions: [], until: null } }));
  await updateOccurrence(e.id, '2027-03-11', { date: '2027-03-10', startTime: '15:00' });
  // A vez normal guarda a chave de sempre: o que já foi visto não volta.
  expect(await shown(at(10, 16))).toEqual(['2027-03-10:0', '2027-03-10:0:2027-03-11']);
});
