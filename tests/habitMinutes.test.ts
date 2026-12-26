import { beforeEach, expect, it } from 'vitest';
import { saveFact } from '@/data/dayTalkRepo';
import { RoutigDB, setDbForTests } from '@/data/db';
import { createHabit } from '@/data/habitsRepo';
import { completeStop, createQuick, loadRouteDay } from '@/data/routeRepo';
import { todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { defaultFrequency, emptyHabitInput } from '@/domain/habits';
import { parseQuick } from '@/domain/quickParse';

const T = todayKey();
const tell = async (s: string) => {
  for (const f of parseAll(s, T, T, 1380).facts) await saveFact(f, { sleep: [0, 0], category: 'other', today: T });
};
const day = () => loadRouteDay(T, T, 1);
beforeEach(async () => {
  setDbForTests(new RoutigDB(`test-min-${Math.random().toString(36).slice(2)}`));
  await createHabit(emptyHabitInput(T, { name: 'Tocar violão', method: 'duration', frequency: { ...defaultFrequency(), target: 30 } }));
  await createQuick({ ...parseQuick('tocar violão', T)!, kind: 'goal' });
});

// Feito na rota, e a bolinha do hábito em minutos continuava vazia.
it('contado sem dizer quanto tempo, o hábito em minutos fica feito', async () => {
  await tell('toquei violão');
  const d = await day();
  expect(d.stops.filter((s) => s.done)).toHaveLength(1);
  expect(d.habits[0]).toMatchObject({ done: true });
});
it('com o tempo dito, vale o que foi dito, e a bolinha mostra quanto falta', async () => {
  await tell('toquei violão das 15:00 às 15:15');
  const d = await day();
  expect(d.habits[0]).toMatchObject({ done: false, part: 0.5 });
  expect(d.stops.find((s) => s.done)!.when).toEqual({ at: 900, minutes: 15, approx: false });
});
it('o compromisso feito mostra a hora marcada, até a pessoa contar outra', async () => {
  await createQuick({ ...parseQuick('almoçar em família às 11:30', T)!, date: T, endDate: T });
  const s = (await day()).stops.find((x) => x.source === 'event')!;
  await completeStop(s, T);
  expect((await day()).stops.find((x) => x.done)!.when).toMatchObject({ at: 690 });
});
