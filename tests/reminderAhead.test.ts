import { beforeEach, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createEvent } from '@/data/eventsRepo';
import { gatherAlertInput } from '@/data/notificationsRepo';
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
  expect(await shown(at(10, 9))).toEqual(['2027-03-10:2880', '2027-03-10:60']);
});

it('vale na série, e quem só tem lembrete do dia não muda', async () => {
  const e = await createEvent(emptyEventInput({ title: 'Inglês', start: '2027-03-03', endDate: '2027-03-03', startTime: '10:00', reminders: [2880], recurrence: { freq: 'weekly', interval: 1, weekdays: [3], pauses: [], exceptions: [], until: null } }));
  expect(await shown(at(8, 11))).toEqual(['2027-03-10:2880']);
  await getDb().events.update(e.id, { reminders: [60] });
  expect((await gatherAlertInput(1, at(8, 11))).events).toEqual([]);
});
