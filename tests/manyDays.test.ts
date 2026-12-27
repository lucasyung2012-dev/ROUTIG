import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoutigDB, setDbForTests } from '@/data/db';
import { loadKnown, saveFact } from '@/data/dayTalkRepo';
import { eraseThing } from '@/data/eraseRepo';
import { createEvent } from '@/data/eventsRepo';
import { createGoal } from '@/data/goalsRepo';
import { createHabit } from '@/data/habitsRepo';
import { fixThing, loadSheets } from '@/data/journalRepo';
import { createTask } from '@/data/tasksRepo';
import { dayRows } from '@/domain/dayRows';
import { addDays } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { emptyEventInput } from '@/domain/events';
import { emptyGoalInput } from '@/domain/goals';
import { emptyHabitInput } from '@/domain/habits';
import { spokenFix } from '@/domain/quickTitle';
import { emptyTaskInput } from '@/domain/tasks';

/* Muitos dias contados, repetidos, corrigidos, apagados e desfeitos: nada some, nada repete. DIAS=2000 faz mais. */
const DAYS = Number(process.env.DIAS ?? 25);
const SEED = Number(process.env.SEMENTE ?? 1);
const FIRST = '2026-03-02';
const NOW = 23 * 60;

let seed = 1;
const rnd = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!;
const DID = ['estudei matemática', 'treinei perna', 'joguei bola', 'toquei violão', 'li um livro', 'almocei', 'fui no mercado', 'fui no dentista', 'arrumei meu quarto', 'vi um filme', 'passeei com o cachorro', 'fiz a lição de casa', 'tomei banho', 'editei um vídeo', 'fui no shopping', 'conversei com meu pai'];
const hour = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** Um dia inventado: coisas diferentes, em ordem, sem uma em cima da outra. */
function told(): string {
  const left = [...DID];
  const out: string[] = [];
  let at = 8 * 60 + Math.floor(rnd() * 12) * 10;
  for (let n = 1 + Math.floor(rnd() * 5); n > 0; n--) {
    const what = left.splice(Math.floor(rnd() * left.length), 1)[0]!;
    const len = pick([10, 20, 30, 45, 60, 90]);
    out.push(pick([`${what} das ${hour(at)} às ${hour(at + len)}`, `${what} às ${hour(at)} por ${len} minutos`, `${what} às ${hour(at)}`]));
    at += len + pick([15, 30, 45]);
  }
  return out.join(pick(['. ', ', depois ', ' e aí ']));
}

describe('muitos dias guardados', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-03-02T23:00:00'), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());

  it(
    'contar, repetir, corrigir, apagar e desfazer',
    async () => {
      seed = SEED * 7919 + 1;
      const bad: string[] = [];
      for (let i = 0; i < DAYS; i++) {
        const D = addDays(FIRST, i % 200);
        // Um banco novo de vez em quando: rápido, e com o peso de vários dias juntos.
        if (i % 10 === 0) {
          vi.setSystemTime(new Date(`${FIRST}T09:00:00`));
          setDbForTests(new RoutigDB(`test-many-${SEED}-${i}-${Math.random().toString(36).slice(2)}`));
          await createHabit(emptyHabitInput(FIRST, { name: 'Tocar violão' }));
          await createHabit(emptyHabitInput(FIRST, { name: 'Tomar banho' }));
          await createGoal(emptyGoalInput({ name: 'Estudar matemática', status: 'active' }));
          await createTask(emptyTaskInput({ title: 'Arrumar meu quarto' }));
        }
        vi.setSystemTime(new Date(`${D}T23:00:00`));
        if (i % 4 === 0) await createEvent(emptyEventInput({ title: 'Dentista', start: D, startTime: '15:00', durationMin: 60 }));
        const said = told();
        const save = async () => {
          const facts = parseAll(spokenFix(said).text, D, D, NOW, await loadKnown([D], D)).facts;
          const undo: Array<() => Promise<unknown>> = [];
          let outer: string | undefined;
          for (const f of facts) {
            const inner = f.type === 'did' && !!f.inner;
            if (!inner) outer = undefined;
            undo.push(await saveFact(f, { sleep: [0, 0], category: '', today: D, ...(inner ? { parent: outer } : { onLine: (id: string) => void (outer = id) }) }));
          }
          return { n: facts.length, undo: async () => { for (const u of undo.reverse()) await u(); } };
        };
        const rows = async () => {
          const r = dayRows((await loadSheets([D], D)).days[0]!.things.filter((x) => x.done));
          return [...r.timed, ...r.loose];
        };
        const shown = async () => (await rows()).map((x) => `${x.title} ${x.time} ${x.minutes}`).sort().join(' | ');
        const same = async (what: string, want: string) => {
          const got = await shown();
          if (got !== want) bad.push(`${D} ${what}\n  dito: ${said}\n  era:  ${want}\n  ficou: ${got}`);
        };

        const empty = await shown();
        const first = await save();
        const full = await shown();
        const count = said.split(/\. |, depois | e aí /).length;
        if ((await rows()).length !== count) bad.push(`${D} faltou ou sobrou (${count})\n  dito: ${said}\n  ficou: ${full}`);
        const again = await save();
        await same('repetiu ao contar de novo', full);
        await again.undo();
        await same('desfazer a repetição mexeu no que já estava', full);
        const row = pick(await rows());
        if (row) {
          const back = await eraseThing(D, row);
          if ((await rows()).some((x) => x.title === row.title)) bad.push(`${D} não apagou ${row.title}\n  dito: ${said}\n  ficou: ${await shown()}`);
          await back();
          await same(`apagar e desfazer (${row.title})`, full);
        }
        await first.undo();
        await same('desfazer tudo', empty);
        await save();
        await same('guardar outra vez', full);
        const fix = pick(await rows());
        if (fix) {
          await fixThing(D, fix, { text: fix.title, at: 7 * 60 + 5, minutes: 25, approx: false });
          const now = await rows();
          if (now.length !== count || !now.some((x) => x.time === '07:05' && x.minutes === 25)) bad.push(`${D} corrigir a hora (${fix.title})\n  dito: ${said}\n  ficou: ${await shown()}`);
        }
      }
      expect(bad.slice(0, 12), `${bad.length} problemas em ${DAYS} dias`).toEqual([]);
    },
    600_000,
  );
});
