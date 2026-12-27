import { beforeEach, describe, expect, it } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { loadKnown, saveFact } from '@/data/dayTalkRepo';
import { eraseThing } from '@/data/eraseRepo';
import { fixThing, loadJournalDay, loadSheets } from '@/data/journalRepo';
import { dayRows } from '@/domain/dayRows';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';

const D = '2026-03-11';
const NOW = 19 * 60 + 3;
const SAID =
  'Eu fui no shopping Cidade São Paulo às 14h. Dentro do shopping eu fui no Monopoly Experience das 14:40 até 15:50, depois fiquei mais um pouco no shopping até 16:20 e voltei. Fiquei em casa e fiquei mexendo na minha conta do YouTube e nos meus vídeos desde que cheguei até agora';
const facts = (s: string, known: Parameters<typeof parseAll>[4] = []) => parseAll(spokenFix(s).text, D, D, NOW, known).facts;
const tree = (s: string) => facts(s).map((f) => f.type === 'did' && `${f.inner ? '> ' : ''}${f.title}`);
const DAY = ['Fui no shopping Cidade São Paulo 840 140', '> Fui no Monopoly Experience 880 70', 'Voltei 980 0', 'Fiquei em casa 980 163', '> Fiquei mexendo na minha conta do YouTube e nos meus vídeos 980 163'];

describe('uma coisa dentro da outra', () => {
  it('o shopping é uma coisa só, com o Monopoly dentro; a casa, com o YouTube', () => {
    expect(facts(SAID).map((f) => f.type === 'did' && `${f.inner ? '> ' : ''}${f.title} ${f.at} ${f.minutes}`)).toEqual(DAY);
  });
  it('outros jeitos de falar', () => {
    expect(tree('fui no clube das 14 às 18, nadei das 15 às 16 e joguei tênis das 16 às 17')).toEqual(['Fui no clube', '> Nadei', '> Joguei tênis']);
    expect(tree('fui no parque, lá eu comi um sorvete e depois fiquei mais um pouco no parque até as 5')).toEqual(['Fui no parque', '> Comi um sorvete']);
    expect(tree('fui na escola das 7 às 12, almocei e fui no shopping')).toEqual(['Fui na escola', 'Almocei', 'Fui no shopping']);
    expect(tree('fiquei em casa, joguei minecraft e depois fui na padaria')).toEqual(['Fiquei em casa', '> Joguei minecraft', 'Fui na padaria']);
  });

  describe('no caderno', () => {
    beforeEach(() => setDbForTests(new RoutigDB(`test-inside-${Math.random().toString(36).slice(2)}`)));
    const save = async (s: string) => {
      let outer: string | undefined;
      const undo: Array<() => Promise<unknown>> = [];
      for (const f of facts(s, await loadKnown([D], D))) {
        const inner = f.type === 'did' && !!f.inner;
        if (!inner) outer = undefined;
        undo.push(await saveFact(f, { sleep: [0, 0], category: '', today: D, ...(inner ? { parent: outer } : { onLine: (id: string) => (outer = id) }) }));
      }
      return async () => {
        for (const u of undo.reverse()) await u();
      };
    };
    const rows = async () => dayRows((await loadSheets([D], D)).days[0]!.things.filter((x) => x.done)).timed;
    const shown = async () => (await rows()).map((x) => `${x.inner ? '> ' : ''}${x.title} ${x.time}`);

    it('guarda junto, não repete ao contar de novo e desfaz', async () => {
      const undo = await save(SAID);
      expect((await rows()).map((x) => [x.inner ?? false, x.time, x.minutes])).toEqual([[false, '14:00', 140], [true, '14:40', 70], [false, '16:20', 0], [false, '16:20', 163], [true, '16:20', 163]]);
      await save(SAID);
      expect(await rows()).toHaveLength(5);
      await undo();
      expect((await loadJournalDay(D))!.lines).toEqual([]);
    });
    it('contar de novo não repete quando a hora foi ajustada pela ordem', async () => {
      const said = 'vi um filme às 9:10, depois li um livro às 10:40, depois joguei bola às 11:40 por 90 minutos';
      await save(said);
      const once = await shown();
      expect(once).toHaveLength(3);
      await save(said);
      expect(await shown()).toEqual(once);
    });
    it('o que já estava solto entra na coisa certa ao contar de novo', async () => {
      await save('fui no Monopoly Experience das 14:40 até 15:50');
      expect(await shown()).toEqual(['Fui no Monopoly Experience 14:40']);
      await save(SAID);
      expect((await shown()).slice(0, 2)).toEqual(['Fui no shopping Cidade São Paulo 14:00', '> Fui no Monopoly Experience 14:40']);
    });
    it('corrigir a hora mantém dentro, dá para tirar, e apagar a de fora não some com a de dentro', async () => {
      await save(SAID);
      const mono = async () => (await rows()).find((x) => x.title.includes('Monopoly'))!;
      const fix = { text: 'Fui no Monopoly Experience', at: 890, minutes: 60, approx: false };
      await fixThing(D, await mono(), fix);
      expect(await mono()).toMatchObject({ inner: true, time: '14:50' });
      const of = (await mono()).line!.of!;
      await fixThing(D, await mono(), { ...fix, of: null });
      expect((await mono()).inner).toBeUndefined();
      await fixThing(D, await mono(), { ...fix, of });
      expect((await mono()).inner).toBe(true);
      const undo = await eraseThing(D, (await rows())[0]!);
      expect((await shown())[0]).toBe('Fui no Monopoly Experience 14:50');
      await undo();
      expect((await shown())[1]).toBe('> Fui no Monopoly Experience 14:50');
    });
  });
});
