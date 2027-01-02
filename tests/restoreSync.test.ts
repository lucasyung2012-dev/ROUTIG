import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { BackupDB, buildBackupText, deleteOldAutoCopies, getBackupDb, listSnapshots, readBackup, recoverFromBackup, restoreBackup, restoreEverywhere, runAutoBackupIfDue, saveSnapshot, setBackupDbForTests } from '@/data/backupRepo';
import { loadPlans, savePlans } from '@/data/gymRepo';
import { captureFile, softDeleteItem } from '@/data/inboxRepo';
import { addLine, loadJournalDay, loadMotto, removeLine, saveJournalDay, saveMotto } from '@/data/journalRepo';
import { createHabit, setHabitLog } from '@/data/habitsRepo';
import { loadHistory } from '@/data/historyRepo';
import { changeMyYear, loadMyYear } from '@/data/myYearRepo';
import type { MyYear } from '@/domain/myYear';
import { uncheckStop } from '@/data/routeRepo';
import { habitStop } from '@/data/journalRepo';
import { hasAppPin, removeAppPin, setAppPin } from '@/data/securityRepo';
import { createTask, deleteList, createList, restoreTask, softDeleteTask, updateTask } from '@/data/tasksRepo';
import { addTopic, loadTopics } from '@/data/topicRepo';
import { loadTrash, purgeForever } from '@/data/trashRepo';
import type { BackupFile } from '@/domain/backup';
import { emptyHabitInput } from '@/domain/habits';
import { mergeRemote } from '@/domain/sync';
import { emptyTaskInput } from '@/domain/tasks';
import { keepData } from '@/services/storage';
import { checkOnReturn } from '@/services/updates';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = async () => new TextEncoder().encode('abc').buffer as ArrayBuffer;
beforeEach(() => {
  const id = Math.random().toString(36).slice(2);
  localStorage.clear();
  setDbForTests(new RoutigDB(`test-rest-${id}`));
  setBackupDbForTests(new BackupDB(`test-rest-b-${id}`));
});
const task = (title: string) => createTask({ ...emptyTaskInput(), title });
const backup = async (): Promise<BackupFile> => {
  const p = await readBackup((await buildBackupText()).text);
  if (!p.ok) throw new Error(p.problem);
  return p.backup;
};
const tables = async () => Object.fromEntries(await Promise.all(getDb().tables.map(async (t) => [t.name, await t.toArray()] as const)));
const DAY = '2026-12-10';
const line = (id: string) => ({ id, text: id, icon: 'star' as const, at: null, approx: false, minutes: 0 });

describe('restaurar com a sincronização ligada', () => {
  it('em todos os aparelhos: o backup ganha do outro aparelho, e o que foi criado depois continua', async () => {
    const t = await task('certo');
    const same = await task('igual');
    const list = await createList('Casa', '#112233');
    await saveJournalDay(DAY, { phrase: 'certa' });
    await addLine(DAY, line('a'));
    const b = await backup();
    for (let i = 0; i < 3; i++) await updateTask(t.id, { title: 'estragado' });
    await deleteList(list.id);
    await saveJournalDay(DAY, { phrase: 'errada' });
    await removeLine(DAY, 'a');
    await task('depois');
    const other = await tables();

    await restoreEverywhere(b);
    const merged = mergeRemote(await tables(), [other]);
    expect([merged.incoming, merged.purged]).toEqual([{}, {}]);
    const there = mergeRemote(other, [await tables()]).incoming;
    expect(there.tasks).toMatchObject([{ id: t.id, title: 'certo' }]);
    expect((await getDb().tasks.toArray()).map((x) => x.title).sort()).toEqual(['certo', 'depois', 'igual']);
    expect(await getDb().tasks.get(same.id)).toEqual(same);
    expect(await getDb().taskLists.get(list.id)).toMatchObject({ name: 'Casa' });
    expect(await loadJournalDay(DAY)).toMatchObject({ phrase: 'certa', lines: [{ id: 'a' }] });
    expect((await listSnapshots()).map((s) => s.kind)).toEqual(['beforeRestore']);
  });

  it('em todos os aparelhos: o que foi criado depois continua também dentro da folha e das listas', async () => {
    const plan = (id: string, name = id) => ({ id, name, exercises: [] }) as never;
    await saveJournalDay(DAY, { phrase: '', photoId: 'velha', feels: [{ id: 'f1', at: 480, moods: ['calm'], text: '' }] as never });
    await addLine(DAY, { ...line('cedo'), at: 480 });
    await addLine(DAY, { ...line('saiu'), at: 500 });
    await savePlans([plan('A')]);
    const back = await createTask({ ...emptyTaskInput(), title: 'voltou' });
    await softDeleteTask(back.id);
    const b = await backup();
    await removeLine(DAY, 'saiu');
    await addLine(DAY, { ...line('tarde'), at: 900 });
    await saveJournalDay(DAY, { phrase: 'da tarde', photoId: 'nova' });
    await savePlans([plan('A', 'mudou'), plan('B')]);
    await restoreTask(back.id);
    const other = await tables();

    await restoreEverywhere(b);
    const day = (await loadJournalDay(DAY))!;
    expect(day.lines!.map((l) => l.id)).toEqual(['cedo', 'saiu', 'tarde']);
    expect(day).toMatchObject({ phrase: 'da tarde', photoId: 'velha' });
    expect(Object.keys(day.when ?? {})).not.toContain('lines:tarde');
    expect((await loadPlans()).map((p) => p.name)).toEqual(['A', 'B']);
    expect((await getDb().tasks.get(back.id))!.deletedAt).toBeNull();
    // No outro aparelho fica igual, e nada volta a mudar aqui.
    expect(mergeRemote(await tables(), [other]).incoming).toEqual({});
    const there = mergeRemote(other, [await tables()]).incoming.journalDays![0] as { lines: Array<{ id: string }> };
    expect(there.lines.map((l) => l.id)).toEqual(['cedo', 'saiu', 'tarde']);
  });

  it('em todos os aparelhos: as decisões e os passos do ano criados depois continuam', async () => {
    const year = async () => (await loadMyYear(2027)) as MyYear;
    await changeMyYear(2027, (y) => ({ ...y, mission: 'a de antes', decisions: [{ title: 'Dormir cedo', steps: [{ text: 'celular fora' }, { text: 'ler' }] }, { title: 'saiu', steps: [] }], build: { title: '', items: [{ text: 'mesa' }] }, bosses: { '03': { name: 'Sono', art: 'pillow', life: 5, rule: 'x', hits: ['2027-03-01'] } } }));
    const b = await backup();
    await changeMyYear(2027, (y) => ({
      ...y,
      win: 'escrito depois',
      mission: 'mudou',
      decisions: [{ title: ' dormir  CEDO', steps: [{ text: 'celular fora', done: '2027-01-02' }, { text: 'ler' }, { text: 'ler' }, { text: 'banho antes' }] }, { title: 'nova', steps: [{ text: 'um' }] }],
      build: { title: 'Quarto', items: [{ text: 'mesa', note: 'x' }, { text: 'luz' }] },
      bosses: { '03': { ...y.bosses['03']!, name: 'outro', hits: ['2027-03-01', '2027-03-02'] }, '04': { name: 'Tela', art: 'reel', life: 5, rule: 'y', hits: [] } },
    }));
    const other = await tables();
    await restoreEverywhere(b);
    const y = await year();
    expect(y.decisions).toEqual([{ title: 'Dormir cedo', steps: [{ text: 'celular fora' }, { text: 'ler' }, { text: 'ler' }, { text: 'banho antes' }] }, { title: 'saiu', steps: [] }, { title: 'nova', steps: [{ text: 'um' }] }]);
    expect(y).toMatchObject({ win: 'escrito depois', mission: 'a de antes', build: { title: 'Quarto', items: [{ text: 'mesa' }, { text: 'luz' }] } });
    expect([y.bosses['03']!.name, y.bosses['03']!.hits, y.bosses['04']!.name]).toEqual(['Sono', ['2027-03-01', '2027-03-02'], 'Tela']);
    // O outro aparelho recebe o mesmo, e restaurar de novo não muda nada.
    const there = mergeRemote(other, [await tables()]).incoming.kv as Array<{ key: string; value: unknown }>;
    expect(there.find((r) => r.key === 'year.2027')!.value).toEqual(y);
    await restoreEverywhere(b);
    expect(await year()).toEqual(y);
  });

  it('em todos os aparelhos: nas outras chaves, o que foi criado depois continua e o que já existia volta', async () => {
    const put = (o: Record<string, unknown>) => getDb().kv.bulkPut(Object.entries(o).map(([key, value]) => ({ key, value, updatedAt: '2027-03-01T00:00:00.000Z' })));
    const plan = (at: Record<string, number>) => ({ at, treat: null });
    const before = {
      dayPlans: { '2027-03-10': plan({ a: 600 }) },
      journalMoodWords: { zureta: 'sad' },
      quickKinds: { prova: 'event' },
      theory: { ear: { level: 1 } },
      'calendar.config': { categories: [{ id: 'c1', name: 'Casa' }] },
      'dashboard.config': { activeId: 'p1', profiles: [{ id: 'p1', name: 'Um' }] },
      myPark: { spots: { g1: 12 }, looks: {}, built: { g1: 1 }, decor: [{ cell: 3, kind: 'tree' }], wins: ['s|a'], gifts: [] },
      weekPlan: { week: '2027-03-01', goalIds: ['g1'], closed: '2027-02-28', moods: { '2027-02-28': 3 } },
      routeExtra: { date: '2027-03-09', ids: ['g1'] },
      routeNext: { date: '2027-03-11', ids: ['g1'] },
      routineSteps: { date: '2027-03-10', done: { h: ['s1'] } },
      'journalMotto:2027-03': '',
      'miss:1': { id: '1', deletedAt: '2027-03-01' },
      'gym.live': { planId: 'velho', items: [] },
      planPrefs: { until: 1200, treat: 0 },
    };
    await put(before);
    const b = await backup();
    await put({
      dayPlans: { '2027-03-10': plan({ a: 700 }), '2027-03-11': plan({ b: 480 }) },
      journalMoodWords: { zureta: 'calm', pilhado: 'great' },
      quickKinds: { prova: 'task', kumon: 'habit' },
      theory: { ear: { level: 4 }, notes: { level: 2 } },
      'calendar.config': { categories: [{ id: 'c1', name: 'mudou' }, { id: 'c2', name: 'Time' }] },
      'dashboard.config': { activeId: 'p2', profiles: [{ id: 'p1', name: 'mudou' }, { id: 'p2', name: 'Dois' }] },
      myPark: { spots: { g1: 20, g2: 24 }, looks: { g2: 'x' }, built: { g1: 2 }, decor: [{ cell: 7, kind: 'tree' }, { cell: 8, kind: 'bench' }], wins: ['s|a', 's|b'], gifts: [] },
      weekPlan: { week: '2027-03-08', goalIds: ['g2'], closed: '2027-03-07', moods: { '2027-02-28': 1, '2027-03-07': 4 } },
      routeExtra: { date: '2027-03-10', ids: ['g2'] },
      routeNext: { date: '2027-03-11', ids: ['g1', 'g2'] },
      routineSteps: { date: '2027-03-10', done: { h: ['s1', 's2'] } },
      'journalMotto:2027-03': 'devagar',
      'miss:1': { id: '1', deletedAt: null },
      'gym.live': null,
      planPrefs: { until: 1300, treat: 30 },
    });
    await restoreEverywhere(b);
    const now = Object.fromEntries((await getDb().kv.toArray()).filter((r) => r.key in before).map((r) => [r.key, r.value]));
    expect(now).toEqual({
      dayPlans: { '2027-03-10': plan({ a: 600 }), '2027-03-11': plan({ b: 480 }) },
      journalMoodWords: { zureta: 'sad', pilhado: 'great' },
      quickKinds: { prova: 'event', kumon: 'habit' },
      theory: { ear: { level: 1 }, notes: { level: 2 } },
      'calendar.config': { categories: [{ id: 'c1', name: 'Casa' }, { id: 'c2', name: 'Time' }] },
      'dashboard.config': { activeId: 'p1', profiles: [{ id: 'p1', name: 'Um' }, { id: 'p2', name: 'Dois' }] },
      myPark: { spots: { g1: 12, g2: 24 }, looks: { g2: 'x' }, built: { g1: 1 }, decor: [{ cell: 3, kind: 'tree' }, { cell: 8, kind: 'bench' }], wins: ['s|a', 's|b'], gifts: [] },
      weekPlan: { week: '2027-03-08', goalIds: ['g2'], closed: '2027-03-07', moods: { '2027-02-28': 3, '2027-03-07': 4 } },
      routeExtra: { date: '2027-03-10', ids: ['g2'] },
      routeNext: { date: '2027-03-11', ids: ['g1', 'g2'] },
      routineSteps: { date: '2027-03-10', done: { h: ['s1', 's2'] } },
      'journalMotto:2027-03': 'devagar',
      'miss:1': { id: '1', deletedAt: null },
      'gym.live': null,
      planPrefs: { until: 1200, treat: 0 },
    });
  });

  describe('o outro aparelho escreveu sem internet, antes de saber da restauração', () => {
    type Kv = { key: string; value: unknown; updatedAt: string; restored?: string };
    type Side = Record<string, Kv>;
    const KEY = 'year.2027';
    const at = (min: number) => new Date(Date.UTC(2026, 11, 10, 12, min)).toISOString();
    const dec = (...t: string[]) => ({ win: '', mission: '', decisions: t.map((title) => ({ title, steps: [] })), build: { title: '', items: [] }, bosses: {} });
    const kv = (value: unknown, min: number, key = KEY): Side => ({ [key]: { key, value, updatedAt: at(min) } });
    const take = (me: Side, ...them: Side[]): boolean => {
      const got = (mergeRemote({ kv: Object.values(me) }, them.map((x) => ({ kv: Object.values(structuredClone(x)) }))).incoming.kv ?? []) as Kv[];
      for (const r of got) me[r.key] = r;
      return got.length > 0;
    };
    const names = (s: Side) => (s[KEY]!.value as { decisions: Array<{ title: string }> }).decisions.map((d) => d.title);
    /** Restaura de verdade neste aparelho e devolve como ele ficou. */
    const restored = async (back: Side, cur: Side): Promise<Side> => {
      const put = async (s: Side) => (await getDb().kv.clear(), await getDb().kv.bulkPut(Object.values(s)));
      await put(back);
      const b = await backup();
      await put(cur);
      await restoreEverywhere(b);
      return Object.fromEntries((await getDb().kv.toArray()).filter((r) => r.key in back).map((r) => [r.key, r])) as Side;
    };

    it('o que ele criou se junta, nos dois, e depois ninguém envia mais nada', async () => {
      const plan = (at: number) => ({ at: { a: at }, treat: null });
      const A = await restored(
        { ...kv(dec('base'), 1), ...kv({ '2026-12-11': plan(1) }, 1, 'dayPlans') },
        { ...kv(dec('mudou', 'daqui'), 5), ...kv({ '2026-12-11': plan(9) }, 5, 'dayPlans') },
      );
      const B = { ...kv(dec('mudou', 'daqui', 'do iPad'), 7), ...kv({ '2026-12-11': plan(9), '2026-12-20': plan(3) }, 7, 'dayPlans') };
      const [a, b] = [structuredClone(A), structuredClone(B)];
      expect(take(A, b)).toBe(true);
      expect(take(B, a)).toBe(true);
      expect(A).toEqual(B);
      expect(names(A)).toEqual(['base', 'mudou', 'daqui', 'do iPad']);
      expect(A.dayPlans!.value).toEqual({ '2026-12-11': plan(1), '2026-12-20': plan(3) });
      expect([take(A, B), take(B, A), take(A, a, b), take(B, b, a)]).toEqual([false, false, false, false]);
    });

    it('cópia só atrasada não traz de volta o que já tinha sido apagado aqui', async () => {
      // "apagada" foi criada depois do backup, chegou nos dois e saiu deste aparelho antes de restaurar.
      const A = await restored(kv(dec('base'), 1), kv(dec('base', 'fica'), 6));
      take(A, kv(dec('base', 'fica', 'apagada'), 4));
      expect(names(A)).toEqual(['base', 'fica']);
    });

    it('restaurar duas vezes antes de o outro aparelho aparecer também não perde o que ele criou', async () => {
      const first = await restored(kv(dec('base'), 1), kv(dec('base', 'daqui'), 5));
      const A = await restored(kv(dec('outra'), 2), first);
      take(A, kv(dec('base', 'do iPad'), 7));
      expect(names(A)).toEqual(['outra', 'base', 'daqui', 'do iPad']);
    });

    it('três aparelhos, em qualquer ordem: ficam iguais, com tudo, e param', async () => {
      const A = await restored(kv(dec('base'), 1), kv(dec('base', 'daqui'), 5));
      const start = [A, kv(dec('base', 'daqui', 'do iPad'), 7), kv(dec('base', 'daqui', 'do Mac'), 8)];
      let seed = 7;
      const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
      for (let k = 0; k < 60; k++) {
        const all = structuredClone(start);
        for (let i = 0; i < 6; i++) {
          const me = rnd(3);
          const them = [0, 1, 2].filter((x) => x !== me && rnd(4) > 0);
          if (them.length) take(all[me]!, ...(rnd(2) ? them : them.reverse()).map((x) => all[x]!));
        }
        for (let i = 0; i < 4; i++) for (const me of [0, 1, 2]) take(all[me]!, ...[0, 1, 2].filter((x) => x !== me).map((x) => all[x]!));
        expect(all[1]).toEqual(all[0]);
        expect(all[2]).toEqual(all[0]);
        // O do iPad pode perder para o do Mac: os dois mexeram no mesmo ano sem se ver, como sem restaurar.
        expect(names(all[0]!)).toEqual(expect.arrayContaining(['base', 'daqui', 'do Mac']));
        for (const me of [0, 1, 2]) expect(take(all[me]!, ...[0, 1, 2].filter((x) => x !== me).map((x) => all[x]!))).toBe(false);
      }
    });
  });

  it('os PINs e as preferências de cópia ficam como estão agora, nos dois jeitos de restaurar', async () => {
    await task('x');
    await setAppPin('1234');
    const b = await backup();
    await removeAppPin('1234');
    await restoreBackup(b);
    expect(await hasAppPin()).toBe(false);
    await restoreEverywhere(b);
    expect(await hasAppPin()).toBe(false);
    const clean = await backup();
    await setAppPin('9999');
    await restoreBackup(clean);
    expect(await hasAppPin()).toBe(true);
  });
});

describe('recuperar o que falta', () => {
  it('traz os assuntos de estudo, os treinos e a frase do mês que sumiram, sem mexer no que existe', async () => {
    await addTopic({ subject: 'Física', title: 'Ondas', date: DAY });
    await savePlans([{ id: 'p', name: 'A', exercises: [] } as never]);
    await saveMotto('2026-12', 'foco');
    await getDb().kv.put({ key: 'settings', value: { theme: 'x' }, updatedAt: '' });
    const b = await backup();
    await getDb().kv.clear();
    await saveMotto('2026-12', 'outra');
    const { plan } = await recoverFromBackup(b, ['academy', 'sports', 'goals']);
    expect(plan.perGroup).toMatchObject({ academy: 1, sports: 1, goals: 0 });
    expect((await loadTopics()).map((t) => t.title)).toEqual(['Ondas']);
    expect(await loadPlans()).toHaveLength(1);
    expect(await loadMotto('2026-12')).toBe('outra');
    expect(await getDb().kv.get('settings')).toBeUndefined();
  });
});

describe('cópias internas', () => {
  it('achar a última automática e listar não abre o texto das cópias', async () => {
    await task('x');
    for (let d = 0; d < 6; d++) await runAutoBackupIfDue(new Date(Date.now() + d * 86_400_000));
    for (const k of ['manual', 'auto', 'auto'] as const) await saveSnapshot(k);
    const before = await listSnapshots();
    let read = 0;
    getBackupDb().snapshots.hook('reading', (s) => {
      if (s?.text) read++;
      return s;
    });
    expect(await runAutoBackupIfDue(new Date())).toBeNull();
    expect(await listSnapshots()).toEqual(before);
    expect(read).toBe(0);
    // Cópias antigas, sem resumo: são lidas uma vez e nunca mais.
    localStorage.clear();
    expect(await listSnapshots()).toEqual(before);
    await listSnapshots();
    expect(read).toBe(before.length);
    expect(before.map((s) => s.createdAt)).toEqual([...before.map((s) => s.createdAt)].sort().reverse());
    expect(before[0]!.counts.tasks).toBe(1);
    expect(await getBackupDb().snapshots.count()).toBe(before.length);
    const autos = before.filter((s) => s.kind === 'auto').length;
    expect(await deleteOldAutoCopies(1)).toBe(autos - 1);
    expect((await listSnapshots()).map((s) => s.kind).sort()).toEqual(['auto', 'manual']);
  });
});

describe('apagar de vez', () => {
  it('foto da Caixa de entrada sai, e a lixeira esvazia inteira', async () => {
    const t = await task('velha');
    await softDeleteTask(t.id);
    const { item } = await captureFile(new Blob(['abc'], { type: 'image/png' }), 'foto.png');
    await softDeleteItem(item.id);
    await purgeForever(await loadTrash());
    expect(await loadTrash()).toEqual([]);
    expect(await getDb().files.count()).toBe(0);
  });

  it('o que veio de um aparelho com o relógio adiantado não volta; recuperado de um backup, fica', async () => {
    const t = await task('some');
    await softDeleteTask(t.id);
    const ahead = { ...(await getDb().tasks.get(t.id))!, updatedAt: new Date(Date.now() + 300_000).toISOString() };
    await getDb().tasks.put(ahead);
    const b = await backup();
    await purgeForever([{ table: 'tasks', id: t.id }]);
    expect(mergeRemote(await tables(), [{ tasks: [ahead] }]).incoming.tasks).toBeUndefined();
    await recoverFromBackup(b, ['tasks']);
    expect(mergeRemote(await tables(), []).purged).toEqual({});
  });
});

describe('o mesmo hábito marcado nos dois aparelhos', () => {
  it('é um registro só, com o mesmo id', async () => {
    const h = await createHabit(emptyHabitInput(DAY, { name: 'Alongar' }));
    const l = await setHabitLog(h.id, DAY, 1, '');
    expect(l.id).toBe(`hlg-${h.id}-${DAY}`);
    await setHabitLog(h.id, DAY, 1, 'de novo');
    expect(await getDb().habitLogs.count()).toBe(1);
  });

  it('dois registros antigos do mesmo dia contam uma vez, e desmarcar tira os dois', async () => {
    const h = await createHabit(emptyHabitInput(DAY, { name: 'Alongar' }));
    const l = await setHabitLog(h.id, DAY, 1, '');
    await getDb().habitLogs.bulkAdd([{ ...l, id: 'hlg_velho1' }, { ...l, id: 'hlg_velho2' }]);
    expect((await loadHistory(true)).filter((d) => d.refId === h.id)).toHaveLength(1);
    await uncheckStop(habitStop(h, true), DAY);
    expect(await getDb().habitLogs.filter((x) => !x.deletedAt).count()).toBe(0);
    expect((await setHabitLog(h.id, DAY, 1, '')).id).toBe(l.id);
    expect(await getDb().habitLogs.filter((x) => !x.deletedAt).count()).toBe(1);
  });
});

describe('o app no aparelho', () => {
  const withStorage = async (storage: unknown, ua?: string) => {
    vi.stubGlobal('navigator', { storage, userAgent: ua ?? 'Safari' });
    await keepData();
    vi.unstubAllGlobals();
  };
  it('pede para guardar os dados só se ainda não foi concedido, e nunca trava', async () => {
    const persist = vi.fn(async () => true);
    await withStorage({ persist, persisted: async () => true });
    await withStorage({ persist, persisted: async () => false }, 'Mozilla/5.0 Gecko/20100101 Firefox/130.0');
    await withStorage(undefined);
    await withStorage({ persist });
    expect(persist).not.toHaveBeenCalled();
    await withStorage({ persist, persisted: async () => false });
    expect(persist).toHaveBeenCalledTimes(1);
    await withStorage({ persist: async () => Promise.reject(new Error('x')), persisted: async () => false });
  });

  it('ao voltar para a tela procura versão nova, no máximo uma vez por hora', () => {
    let now = 0;
    const update = vi.fn(async () => Promise.reject(new Error('sem internet')));
    const stop = checkOnReturn({ update } as never, () => now);
    const back = () => document.dispatchEvent(new Event('visibilitychange'));
    back();
    expect(update).toHaveBeenCalledTimes(0);
    now = 3_600_000;
    back();
    back();
    expect(update).toHaveBeenCalledTimes(1);
    now = 7_200_000;
    back();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
    now = 99_000_000;
    back();
    expect(update).toHaveBeenCalledTimes(2);
  });
});
