import { parseAll } from '@/domain/dayTalk';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { focusMinutes, saveFocusSession, softDeleteFocusSession } from '@/data/focusRepo';
import { createGoal } from '@/data/goalsRepo';
import { loadHistory } from '@/data/historyRepo';
import { createInstrument, createSong, editParts, patchSong, savePractice, updateSong } from '@/data/musicRepo';
import { chordShape, parseSong, partsProgress, songForToday, songStats } from '@/domain/songs';
import { newSrsState } from '@/domain/srs';
import { parseQuick } from '@/domain/quickParse';
import { completeStop, createQuick, loadRouteDay, setDayMode, setGoalRoute, uncheckStop } from '@/data/routeRepo';
import { createSport, saveActivity } from '@/data/sportsRepo';
import { createTask, toggleDone } from '@/data/tasksRepo';
import { defaultGradingModel, neededGrade, periodGrade, rescale } from '@/domain/academy';
import { addDays, todayKey } from '@/domain/dates';
import { bookState, readingOf } from '@/domain/books';
import { readTo, setChapters } from '@/data/bookRepo';
import { saveFact } from '@/data/dayTalkRepo';
import { createSubject, createYear } from '@/data/academyRepo';
import { createItem } from '@/data/libraryRepo';
import { emptyGoalInput } from '@/domain/goals';
import { deckHasVocab, hardWords, quickWord, type VocabEntry } from '@/domain/languages';
import { emptyPracticeInput, emptySongInput, GUITAR_PRESET, songInputOf } from '@/domain/music';
import { emptyActivityInput } from '@/domain/sports';
import { emptyTaskInput } from '@/domain/tasks';

const T = todayKey();
beforeEach(() => setDbForTests(new RoutigDB(`test-cross-${Math.random().toString(36).slice(2)}`)));
const rhythm = async (name: string, icon: 'music' | 'sport') => {
  const g = await createGoal(emptyGoalInput({ name, status: 'active' }));
  await setGoalRoute(g.id, { icon, kind: 'rhythm', minutes: 30, perWeek: 7, books: [] });
  return g;
};

describe('um módulo conta para o outro', () => {
  it('25 minutos de Foco no violão contam em Música e no objetivo, uma vez só', async () => {
    const g = await rhythm('Tocar violão', 'music');
    const i = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    const at = new Date().toISOString();
    const s = await saveFocusSession({ date: T, startedAt: at, endedAt: at, kind: 'music', mode: 'custom', plannedMin: 25, actualMin: 25, breakMin: 0, cycles: 1, completed: true, taskId: null, ref: { type: 'instrument', id: i.id }, environment: 'nature', notes: '', manual: false });
    expect(await focusMinutes('instrument', null, T)).toBe(25);
    expect((await loadRouteDay(T, T, 1)).stops.filter((x) => x.done).map((x) => x.refId)).toEqual([g.id]);
    expect((await loadHistory()).map((d) => d.minutes)).toEqual([25]);
    await softDeleteFocusSession(s.id);
    expect(await loadHistory()).toEqual([]);
  });
  it('"Já fiz" e depois os detalhes em Esportes: um treino só', async () => {
    const g = await rhythm('Academia', 'sport');
    await completeStop({ key: `goal:${g.id}`, source: 'goal', refId: g.id, title: 'Academia', from: '', icon: 'sport', minutes: 30, at: null, approx: false, done: false, short: false }, T);
    const sp = await createSport({ name: 'Academia', kind: 'other', color: '#30A46C', notes: '' });
    await saveActivity(null, { ...emptyActivityInput(sp.id, 'training', T), durationMin: 60 }, T);
    expect(await loadHistory()).toHaveLength(1);
  });
  it('concluída em Tarefas, continua no Hoje como feita, e dá para desmarcar', async () => {
    const task = await createTask(emptyTaskInput({ title: 'Lavar a louça', dueDate: T }));
    await toggleDone(task.id);
    const [s] = (await loadRouteDay(T, T, 1)).stops;
    expect(s).toMatchObject({ title: 'Lavar a louça', done: true });
    await uncheckStop(s!, T);
    expect((await getDb().tasks.get(task.id))!.completedAt).toBeNull();
    expect((await loadRouteDay(T, T, 1)).stops.map((x) => x.done)).toEqual([false]);
  });
});

it('livro com capítulos adicionado sem "ler" também vai para a estante', async () => {
  const q = parseQuick('Mockingjay 27 capítulos', T)!;
  await createQuick({ ...q, kind: 'goal', icon: 'book' });
  expect((await getDb().libraryItems.toArray()).map((i) => i.title)).toEqual(['Mockingjay']);
});

describe('notas e palavras', () => {
  it('nota máxima nova leva junto a recuperação, o bônus e as partes', () => {
    const m = { ...defaultGradingModel(), scale: 10 };
    const r = rescale(m, 100);
    expect([r.scale, r.passing, r.recovery.cap, r.bonus.max]).toEqual([100, m.passing * 10, m.recovery.cap * 10, m.bonus.max * 10]);
    expect(rescale(r, 10).components).toEqual(m.components);
  });
  it('diz quanto falta tirar', () => {
    const m = defaultGradingModel();
    const [a] = m.components;
    const g = periodGrade(m, [{ name: a!.code, componentId: a!.id, maxScore: a!.max, score: a!.max, weight: 1 }]);
    const n = neededGrade(m, g)!;
    expect(n.points).toBeCloseTo(m.passing - a!.max);
    expect(n.max).toBeCloseTo(m.scale - a!.max);
  });
  it('artigo alemão e caracteres chineses vão para o lugar certo', () => {
    expect(quickWord('l', 'german', 'der Tisch', 'mesa')).toMatchObject({ term: 'Tisch', partOfSpeech: 'noun', german: { article: 'der' } });
    expect(quickWord('l', 'mandarin', '你好', 'olá').mandarin!.characters).toBe('你好');
  });
});

describe('livros', () => {
  const put = (title: string, chapters: number) => createItem({ kind: 'book', title, author: '', url: '', folder: '', category: '', tags: [], collectionIds: [], favorite: false, readStatus: 'reading', notes: '' }).then(async (i) => (await setChapters(i.id, chapters), i.id));
  const name = (b: string, n: number) => `${b}: capítulo ${n}`;
  const item = async (id: string) => (await getDb().libraryItems.get(id))!;
  it('sem objetivo: marca, conta no histórico, termina e desfaz', async () => {
    const id = await put('O Hobbit', 3);
    const undo = await readTo(id, 2, name);
    expect(await item(id)).toMatchObject({ read: 2, readLog: { [T]: 2 }, readStatus: 'reading' });
    expect((await loadHistory()).map((d) => d.title)).toEqual(['O Hobbit']);
    const last = await readTo(id, 3, name);
    expect((await item(id)).readStatus).toBe('read');
    await last();
    expect(await item(id)).toMatchObject({ read: 2, readStatus: 'reading' });
    await undo();
    expect(await item(id)).toMatchObject({ read: 0, readLog: {} });
    expect(await loadHistory()).toEqual([]);
  });
  it('com objetivo: os capítulos são um só, na estante, no objetivo e na rota', async () => {
    const g = await createGoal(emptyGoalInput({ name: 'Ler O Hobbit', status: 'active', deadline: addDays(T, 4) }));
    await setGoalRoute(g.id, { icon: 'book', kind: 'rhythm', minutes: 20, perWeek: 7, books: [] });
    const id = await put('O Hobbit', 10);
    // Em véspera de feriado o dia fica mais leve, e a parada não traz o capítulo.
    await setDayMode(T, 'free');
    const state = async () => bookState(await item(id), await getDb().goals.toArray());
    expect(await state()).toMatchObject({ chapters: 10, read: 0 });
    const undo = await readTo(id, 3, name);
    expect(await state()).toMatchObject({ read: 3, log: { [T]: 3 } });
    expect((await loadRouteDay(T, T, 1)).stops.filter((x) => x.done).map((x) => x.title)).toEqual(['O Hobbit: capítulo 1']);
    expect((await loadHistory()).length).toBe(1);
    expect(readingOf(await state(), T)).toMatchObject({ left: 7, pace: 1, need: expect.closeTo(1.4, 1), onTime: false, ends: addDays(T, 7) });
    await undo();
    expect(await state()).toMatchObject({ read: 0, log: {} });
    // Concluir pelo Hoje também entra no diário do livro.
    const stop = (await loadRouteDay(T, T, 1)).stops.find((x) => x.refId === g.id)!;
    const back = await completeStop(stop, T);
    expect(await state()).toMatchObject({ read: 1, log: { [T]: 1 } });
    await back();
    expect(await state()).toMatchObject({ read: 0, log: {} });
  });
  it('"li até o capítulo 5 de O Hobbit" anda no livro da estante', async () => {
    const id = await put('O Hobbit', 19);
    await saveFact({ type: 'did', date: T, title: 'Li até o capítulo 5 de O Hobbit', icon: 'book', at: null, approx: false, minutes: 0, chapters: null, upTo: 5 }, { sleep: [0, 0], category: 'other', today: T });
    expect((await item(id)).read).toBe(5);
  });
  it('páginas andam só em livro contado em páginas, e edições nos quadrinhos', async () => {
    const say = async (text: string) => {
      for (const f of parseAll(text, T, T).facts) await saveFact(f, { sleep: [0, 0], category: 'other', today: T });
    };
    const hobbit = await put('O Hobbit', 19);
    await setChapters(hobbit, 300, 'pages');
    const wars = await put('Secret Wars', 9);
    await setChapters(wars, 9, 'issues');
    await say('li 20 páginas do Hobbit');
    await say('li da página 21 até a 50 de O Hobbit');
    await say('li duas edições de Secret Wars');
    await say('li 15 páginas de Duna');
    await say('li 3 capítulos de O Hobbit');
    expect([(await item(hobbit)).read, (await item(wars)).read]).toEqual([50, 2]);
    await say('li a edição 4 de Secret Wars');
    expect((await item(wars)).read).toBe(4);
  });
});

describe('músicas e palavras difíceis', () => {
  it('a música guarda as partes, o tempo tocado e sugere a que está parada', async () => {
    const i = await createInstrument({ ...GUITAR_PRESET, startedOn: null, notes: '' });
    expect(parseSong('Wonderwall - Oasis')).toEqual({ name: 'Wonderwall', artist: 'Oasis' });
    expect(parseSong('Hey Jude')).toEqual({ name: 'Hey Jude', artist: '' });
    const a = await createSong({ ...emptySongInput(i.id), name: 'Wonderwall', status: 'learning' });
    const b = await createSong({ ...emptySongInput(i.id), name: 'Hey Jude', status: 'learning' });
    await savePractice(null, { ...emptyPracticeInput(i.id, T), durationMin: 30, songIds: [a.id, b.id] });
    await savePractice(null, { ...emptyPracticeInput(i.id, addDays(T, -3)), durationMin: 10, songIds: [a.id] });
    const all = await getDb().practiceSessions.toArray();
    expect(songStats(a.id, all)).toMatchObject({ times: 2, minutes: 25, last: T });
    expect(songForToday([a, b], all.filter((p) => p.songIds.length === 1), T)?.song.name).toBe('Hey Jude');
    expect(songForToday([a, b], all, T)).toBeNull();
    const parts = [{ id: '1', name: 'Verso', level: 2 as const }, { id: '2', name: 'Solo', level: 0 as const }];
    await patchSong(a.id, { parts, progress: partsProgress(parts) });
    await Promise.all(['1', '2'].map((id) => editParts(b.id, (l) => [...l, { id, name: id, level: 1 }])));
    expect((await getDb().songs.get(b.id))?.parts).toHaveLength(2);
    // Editar pelo formulário não apaga as partes.
    await updateSong(a.id, { ...songInputOf((await getDb().songs.get(a.id))!), artist: 'Oasis' });
    expect(await getDb().songs.get(a.id)).toMatchObject({ artist: 'Oasis', progress: 50, parts });
  });
  it('acorde: o seu desenho vem antes do comum, e só no violão de 6 cordas', () => {
    const g = { strings: 6, tuning: 'E A D G B E' };
    expect(chordShape('Am', [], g)).toBe('x02210');
    expect(chordShape('Am', [{ category: 'chord', name: 'Am', frets: '577555' }], g)).toBe('577555');
    expect(chordShape('Am', [], { strings: 4, tuning: 'G C E A' })).toBeNull();
    expect(chordShape('Am', [], { strings: 6, tuning: 'D A D G B E' })).toBeNull();
  });
  it('as mais erradas entram na lista e saem com três acertos seguidos', () => {
    const w = (term: string, lapses: number, streak: number) => ({ id: term, term, deletedAt: null, category: '', srs: { ...newSrsState(), reps: 5, lapses, streak } }) as unknown as VocabEntry;
    const list = [w('Tisch', 1, 0), w('Fenster', 4, 1), w('Haus', 5, 3), w('Hund', 0, 2)];
    expect(hardWords(list).map((v) => v.term)).toEqual(['Fenster', 'Tisch']);
    expect(deckHasVocab({ kind: 'words', ids: ['Tisch'] }, list[0]!)).toBe(true);
    expect(deckHasVocab({ kind: 'words', ids: ['Tisch'] }, list[1]!)).toBe(false);
  });
});

it('prova dita no "+": com a matéria na Academy, entra lá; sem ela, fica no Calendário', async () => {
  const y = await createYear({ label: T.slice(0, 4), institution: 'Escola', grade: '' });
  const s = await createSubject({ yearId: y.id, name: 'Química', kind: 'subject', color: '#438BEA', teacherId: null });
  const day = addDays(T, 5);
  const exam = (title: string) => ({ ...parseQuick('prova de química amanhã', T)!, title, date: day, endDate: day });
  const r = await createQuick(exam('Prova de química'));
  expect(await getDb().assessments.toArray()).toMatchObject([{ subjectId: s.id, date: day }]);
  await r.undo();
  expect((await getDb().assessments.toArray())[0]!.deletedAt).toBeTruthy();
  await createQuick(exam('Prova de latim'));
  expect(await getDb().events.toArray()).toMatchObject([{ title: 'Prova de latim', categoryId: 'exam', allDay: true }]);
});
