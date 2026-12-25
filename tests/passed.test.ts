import { beforeEach, describe, expect, it } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { loadJournalMonth } from '@/data/journalRepo';
import { completeStop, createQuick, loadRouteDay, skipStop } from '@/data/routeRepo';
import { parseQuick } from '@/domain/quickParse';
import type { Stop } from '@/domain/route';
import { parseAll } from '@/domain/dayTalk';
import { passed, pastFirst } from '@/domain/shift';

const D = '2026-03-11';
const stop = (title: string, source: Stop['source'], at: number | null, minutes = 30, done = false): Stop => ({ key: title, source, refId: title, title, from: '', icon: 'star', minutes, at, approx: false, done, short: false });

describe('compromisso que já passou', () => {
  it('às 17:56, o almoço das 11:30 sai do fim da rota; a tarefa vencida continua por fazer', () => {
    const list = [stop('Acordar', 'task', 675, 0, true), stop('Tocar violão', 'goal', null, 5), stop('Kumon', 'goal', null, 5), stop('Almoçar em família', 'event', 690, 120), stop('Entregar redação', 'task', 600), stop('Cinema', 'event', 1200, 120)];
    expect(pastFirst(list, 1076).map((s) => s.title)).toEqual(['Acordar', 'Almoçar em família', 'Tocar violão', 'Kumon', 'Entregar redação', 'Cinema']);
    expect(pastFirst(list, 700)).toEqual(list);
    expect(passed(stop('Dormir', 'event', 60, 0), 1076)).toBe(false);
  });

  it('dito às 17:56, almoço das 11:30 não vira 23:30; jantar às 8 continua 20:00', () => {
    const time = (x: string) => parseAll(x, D, D, 1076).plans[0]?.time;
    expect([time('almoçar em família hoje 11:30 até 13:30'), time('tomar café da manhã às 9'), time('jantar com a família às 8')]).toEqual(['11:30', '09:00', '20:00']);
  });

  describe('no caderno', () => {
    beforeEach(() => setDbForTests(new RoutigDB(`test-passed-${Math.random().toString(36).slice(2)}`)));
    const things = async () => (await loadJournalMonth('2026-03', '2026-03-20')).days.find((x) => x.date === D)!.things.map((x) => [x.title, x.done, x.time]);
    const lunch = async () => (await loadRouteDay(D, D, 1)).stops.find((s) => s.source === 'event')!;

    it('"Já fiz" põe na lista do dia com a hora; "Não deu" tira, e desfazer volta', async () => {
      await createQuick(parseQuick('almoçar em família hoje 11:30 até 13:30', D)!);
      const [[title]] = (await things()) as [[string, boolean, string]];
      expect(await things()).toEqual([[title, false, '11:30']]);
      const back = await skipStop(await lunch(), D);
      expect(await things()).toEqual([]);
      await back();
      expect(await things()).toEqual([[title, false, '11:30']]);
      await completeStop(await lunch(), D);
      expect(await things()).toEqual([[title, true, '11:30']]);
    });
  });
});
