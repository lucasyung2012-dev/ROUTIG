import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveArea } from '@/data/areaRepo';
import { getDb } from '@/data/db';
import { ensureGuitar } from '@/data/guitarRepo';
import { createSong } from '@/data/musicRepo';
import { addSongEntry, lastTip, songLines, songNotes } from '@/data/songNoteRepo';
import { enoughYear, yearNumbers, yearOffer } from '@/data/yearRepo';
import { readArea } from '@/domain/areaTalk';
import type { Done } from '@/domain/history';
import { readKnown } from '@/domain/knownSaid';
import { emptySongInput } from '@/domain/music';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';

const T = '2026-12-27';
const D = '2026-12-28';
beforeEach(async () => {
  await getDb().open();
});
afterEach(async () => {
  await Promise.all(getDb().tables.map((x) => x.clear()));
});

describe('retrospectiva do ano', () => {
  const d = (date: string, title: string, icon: Done['icon'], minutes = 0): Done => ({ date, title, icon, minutes, source: 'task', refId: title });
  const list = [d('2025-12-31', 'Fora', 'task'), d('2026-03-02', 'Tocar violão', 'music', 30), d('2026-03-02', 'Ler', 'book', 20), d('2026-03-03', 'Tocar violão', 'music', 25), d('2026-12-27', 'Estudar', 'study', 40), d('2026-12-28', 'Amanhã', 'task')];
  it('só conta o ano, até hoje', () => {
    const y = yearNumbers(list, 2026, T)!;
    expect(y.film.total).toBe(4);
    expect([y.from, y.to]).toEqual(['2026-03-02', T]);
    expect(y.months[2]).toBe(3);
    expect(y.months[11]).toBe(1);
    expect(y.best).toEqual({ date: '2026-03-02', count: 2, titles: ['Tocar violão', 'Ler'] });
    expect(y.areas[0]).toEqual({ icon: 'music', count: 2, minutes: 55 });
    expect(yearNumbers(list, 2024, T)).toBeNull();
    expect(enoughYear(list, 2026)).toBe(true);
    expect(enoughYear(list, 2025)).toBe(false);
  });
  it('aparece no fim do ano e no começo do outro', () => {
    expect(['2026-12-19', '2026-12-20', '2027-01-15', '2027-01-16'].map(yearOffer)).toEqual([null, 2026, 2026, null]);
  });
});

describe('caderno da música', () => {
  const make = async () => createSong({ ...emptySongInput((await ensureGuitar()).id), name: 'Valsa sem Nome', status: 'learning' });
  it('junta tudo numa nota só, e "travei" vira o próximo treino', async () => {
    const song = await make();
    await addSongEntry(song, 'teacher', 'Tocar mais devagar', T, 'Professor');
    const undo = await addSongEntry(song, 'stuck', 'na troca do refrão', T, 'Travei');
    const notes = await songNotes(song.id);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ title: 'Valsa sem Nome', links: [{ type: 'song', id: song.id }] });
    expect(songLines(notes[0]!)).toEqual(['27/12 · Travei: na troca do refrão', '27/12 · Professor: Tocar mais devagar']);
    expect((await getDb().songs.get(song.id))?.stuck).toEqual({ part: 'na troca do refrão', date: T });
    expect(await lastTip(song.id, 'Professor')).toBe('Tocar mais devagar');
    await undo();
    expect(songLines((await songNotes(song.id))[0]!)).toHaveLength(1);
    expect((await getDb().songs.get(song.id))?.stuck).toBeNull();
  });
  it('o recado dito no "+" vai para a música de agora', async () => {
    const said = readArea('o professor falou pra eu tocar mais devagar', T)!;
    expect(said).toEqual({ k: 'tip', text: 'Tocar mais devagar', date: T });
    const song = await make();
    const undo = await saveArea(said, T, { stuckLine: () => '', learnedLine: () => '', gymLine: '', matchLine: () => '', hardTitle: '', teacher: 'Professor' });
    expect(await lastTip(song.id, 'Professor')).toBe('Tocar mais devagar');
    await undo();
    expect(await songNotes(song.id)).toHaveLength(0);
    expect(readArea('o professor de violão passou uma música nova, Asa Branca', T)).toMatchObject({ k: 'song', is: 'new' });
    expect(readArea('o professor falou que a prova é dia 10', T)).toBeNull();
  });
});

describe('o que já sei de amanhã, do jeito que se fala', () => {
  const k = (s: string) => readKnown(s, D, T, 1290).map((q) => [q.kind, q.title, q.date, q.time, q.durationMin]);
  it.each([
    ['eu vou no cinema com meu pai umas 7 da noite', [['event', 'Ir no cinema com meu pai', D, '19:00', 120]]],
    ['acho que vou almoçar com a minha avó', [['event', 'Almoçar com a minha avó', D, '12:30', 90]]],
    ['vou na casa do meu primo depois do almoço', [['event', 'Ir na casa do meu primo', D, '14:00', 60]]],
    ['café da manhã com meu avô às 9', [['event', 'Café da manhã com meu avô', D, '09:00', 60]]],
    ['tenho escola até o meio-dia', [['event', 'Escola', D, '07:00', 300]]],
    ['missa às 10 e almoço em família', [['event', 'Missa', D, '10:00', 60], ['event', 'Almoço em família', D, '12:30', 90]]],
    ['de manhã eu vou na academia, à tarde cinema e à noite jantar em família', [['event', 'Ir na academia', D, '09:00', 60], ['event', 'Cinema', D, '15:00', 120], ['event', 'Jantar em família', D, '20:00', 90]]],
    ['prova de história na segunda às 8 e na terça de geografia', [['event', 'Prova de história', D, '08:00', 60], ['task', 'Prova de geografia', '2026-12-29', null, 60]]],
    ['barbeiro umas 11 e pouco', [['event', 'Barbeiro', D, '11:00', 60]]],
    ['churrasco no domingo a partir do meio-dia', [['event', 'Churrasco', '2027-01-03', '12:00', 120]]],
  ])('%s', (s, want) => expect(k(s)).toEqual(want));
  it.each(['amanhã não tenho nada', 'acho que nada', 'nada não', 'terça nada'])('%s: nada', (s) => expect(k(s)).toEqual([]));
  it('dúvida e "só" não entram no nome', () => {
    expect(k('eu acho que eu tenho jantar às 8 mas não sei')[0]!.slice(0, 4)).toEqual(['event', 'Jantar', D, '20:00']);
    expect(k('só tenho escola')[0]!.slice(1, 4)).toEqual(['Escola', D, '07:00']);
    expect(k('é aniversário da minha mãe')[0]![1]).toBe('Aniversário da minha mãe');
  });
  const p = (s: string) => parseAll(spokenFix(s).text, T, T, 1290);
  it('viagem de sexta a domingo vira os três dias', () => {
    for (const s of ['viagem para a praia sexta a domingo', 'vou viajar de sexta até domingo']) expect(p(s).plans[0]).toMatchObject({ kind: 'span', date: '2027-01-01', endDate: '2027-01-03' });
    expect(p('viagem para a praia sexta a domingo').plans[0]!.title).toBe('Viagem para a praia');
  });
  it('"e pouco", "depois do jantar" e filme', () => {
    expect(p('fui no mercado com a minha mãe às 10 e pouco').facts[0]).toMatchObject({ title: 'Fui no mercado com a minha mãe', at: 600 });
    expect(p('lavar a louça depois do jantar').plans.map((q) => q.title)).toEqual(['Lavar a louça depois do jantar']);
    expect(p('vou assistir La La Land hoje às 9 da noite').plans[0]).toMatchObject({ time: '21:00', durationMin: 120 });
  });
});
