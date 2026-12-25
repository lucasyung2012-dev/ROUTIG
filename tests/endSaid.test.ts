import { beforeEach, describe, expect, it } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { loadKnown, saveFact } from '@/data/dayTalkRepo';
import { loadJournalMonth } from '@/data/journalRepo';
import { completeStop, createQuick, loadRouteDay } from '@/data/routeRepo';
import { parseAll } from '@/domain/dayTalk';
import { dayRows } from '@/domain/dayRows';
import { parseQuick } from '@/domain/quickParse';
import { spokenFix } from '@/domain/quickTitle';

const D = '2026-03-11';
const SAID = 'Depois de almoçar em familia que acabou por volta das 14:50 eu voltei pra casa e das 15:00 até 15:50 fiquei no celular e das 16:00 as 17:00 fui na psicina em família, das 17:00 até 17:20 tomei banho e das 17:25 até agora fiquei no celular';
const facts = (s: string, known: Parameters<typeof parseAll>[4] = []) => parseAll(spokenFix(s).text, D, D, 1123, known).facts;
const REST = [['Voltei pra casa', 890, 10], ['Fiquei no celular', 900, 50], ['Fui na piscina em família', 960, 60], ['Tomei banho', 1020, 20], ['Fiquei no celular', 1045, 78]];

describe('o dia contado com "e das X até Y" e "que acabou às"', () => {
  it('cada hora fica com a coisa certa', () => {
    expect(facts(SAID).map((f) => f.type === 'did' && [f.title, f.at, f.minutes])).toEqual([['Almocei em familia', null, 0], ...REST]);
    expect(facts(SAID)[0]).toMatchObject({ until: 890 });
    expect(facts('almocei em família e acabou às 14:50')).toMatchObject([{ title: 'Almocei em família', at: null, until: 890 }]);
    for (const x of ['o almoço em família acabou às 14:50', 'o almoço foi até 14:50', 'o almoço acabou por volta das 14:50']) expect([x, facts(x)]).toMatchObject([x, [{ icon: 'food', at: null, until: 890 }]]);
    expect(facts('o almoço em família acabou às 14:50')).toMatchObject([{ title: 'Almocei em família' }]);
    expect(facts('joguei bola das 15h às 16h e tomei banho das 16h às 17h')).toMatchObject([{ title: 'Joguei bola', at: 900 }, { title: 'Tomei banho', at: 960 }]);
  });

  describe('com o almoço já marcado das 11:30 às 13:30', () => {
    beforeEach(() => setDbForTests(new RoutigDB(`test-end-${Math.random().toString(36).slice(2)}`)));
    const lunch = async () => (await loadRouteDay(D, D, 1)).stops.find((s) => s.source === 'event')!;
    const rows = async () => dayRows((await loadJournalMonth('2026-03', D)).days.find((x) => x.date === D)!.things.filter((x) => x.done)).timed.map((x) => [x.title, x.time, x.minutes]);
    const open = async () => (await loadJournalMonth('2026-03', D)).days.find((x) => x.date === D)!.things.filter((x) => !x.done).length;
    const o = { sleep: [1380, 420] as [number, number], category: 'other', today: D };

    it.each([true, false])('já feito: %s. Muda o fim para 14:50, sem repetir, e desfazer volta', async (done) => {
      await createQuick(parseQuick('almoçar em família hoje 11:30 até 13:30', D)!);
      if (done) await completeStop(await lunch(), D);
      const was = await rows();
      const list = facts(SAID, await loadKnown([D], D));
      expect(list[0]).toMatchObject({ at: 690, minutes: 200, moved: true });
      const undo = await saveFact(list[0]!, o);
      expect(await rows()).toEqual([['Almocei em familia', '11:30', 200]]);
      expect(await open()).toBe(0);
      // Contar outro fim de novo mexe na mesma linha.
      const again = facts('almocei em família até 15h', await loadKnown([D], D));
      const undo2 = await saveFact(again[0]!, o);
      expect(await rows()).toEqual([['Almocei em familia', '11:30', 210]]);
      await undo2();
      await undo();
      expect(await rows()).toEqual(was);
      expect(await open()).toBe(done ? 0 : 1);
    });
  });
});
