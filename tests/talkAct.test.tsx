import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick } from '@/data/routeRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { loadThings, moveThing, removeThing } from '@/data/talkActRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { parseQuick } from '@/domain/quickParse';
import { findThings, takeActs, type Act } from '@/domain/talkAct';

// Quarta-feira.
const T = '2026-12-23';
const act = (s: string) => takeActs(s, T).acts[0];
beforeEach(() => setDbForTests(new RoutigDB(`t-act-${Math.random()}`)));

describe('ordens e perguntas no "+"', () => {
  it('muda, apaga e pergunta', () => {
    expect(act('muda o dentista para quinta às 15h')).toMatchObject({ type: 'move', q: 'Dentista', date: '2026-12-24', time: '15:00' });
    expect(act('passa o jantar para as 20h')).toMatchObject({ type: 'move', q: 'Jantar', date: null, time: '20:00' });
    expect(act('desmarca a academia hoje')).toMatchObject({ type: 'remove', q: 'Academia', date: T });
    expect(act('o que eu tenho amanhã?')).toMatchObject({ type: 'day', date: '2026-12-24' });
    expect(act('quando é o dentista?')).toMatchObject({ type: 'when', q: 'dentista' });
    expect(act('quanto eu gastei esse mês?')).toMatchObject({ type: 'spent', from: '2026-12-01', to: T });
  });
  it('anota, lista, foca e cria hábito', () => {
    expect(act('anota que o armário é o 12')).toMatchObject({ type: 'note', text: 'O armário é o 12' });
    expect(act('comprar leite, ovos e pão amanhã')).toMatchObject({ type: 'list', items: ['Leite', 'Ovos', 'Pão'], date: '2026-12-24' });
    expect(act('foco de 40 minutos no violão')).toMatchObject({ type: 'focus', minutes: 40, about: 'Violão' });
    expect(act('criar hábito correr 4 vezes por semana')).toMatchObject({ type: 'habit', title: 'Correr', times: 4 });
    expect(act('quero meditar todo dia às 7 da manhã')).toMatchObject({ type: 'habit', title: 'Meditar', time: '07:00', weekdays: [] });
  });
  it('frase comum não vira ordem', () => {
    for (const s of ['passar roupa para a mãe', 'tirar o lixo', 'dentista amanhã 15h', 'acordei às 9, almocei às 13h, agora quero ler', 'comprar pão, estudar alemão e correr', 'correr 4 vezes por semana', 'quando eu era criança joguei bola', 'fazer Kumon todo dia']) expect([s, takeActs(s, T)]).toEqual([s, { acts: [], rest: s }]);
  });
  it('ordem e coisa nova na mesma frase', () => {
    const r = takeActs('apaga o dentista de sexta e marca cinema sábado às 20h', T);
    expect(r.acts).toMatchObject([{ type: 'remove', q: 'Dentista', date: '2026-12-25' }]);
    expect(parseAll(r.rest, T).plans).toMatchObject([{ title: 'Cinema', date: '2026-12-26', time: '20:00' }]);
  });
  it('"não fui" não conta como feito', () => {
    expect(act('não fui na academia hoje')).toMatchObject({ type: 'not' });
    expect(parseAll('acordei às 9, não fui na academia, toquei violão', T).facts.map((f) => (f.type === 'did' ? f.title : f.type))).toEqual(['sleep', 'Toquei violão']);
  });
  it('três dias da semana repetem; "daqui a" vira hora; "me lembra de" sai do nome', () => {
    const p = (s: string) => parseAll(s, T, T, 14 * 60).plans.map((x) => [x.title, x.date, x.time, x.repeat]);
    expect(p('academia segunda, quarta e sexta às 18h')).toEqual([['Academia', T, '18:00', [1, 3, 5]]]);
    expect(p('daqui a 2 horas tenho que sair')).toEqual([['Sair', T, '16:00', []]]);
    expect(p('daqui a 3 dias dentista às 10h')).toEqual([['Dentista', '2026-12-26', '10:00', []]]);
    expect(p('me lembra de ligar para o vô às 18h')).toEqual([['Ligar para o vô', T, '18:00', []]]);
    expect(p('comprar pão, estudar alemão e correr').map((x) => x[0])).toEqual(['Comprar pão', 'Estudar alemão', 'Correr']);
  });
});

describe('mexer no que já existe', () => {
  const today = todayKey();
  const list = async (q: string) => findThings(await loadThings(today), q, null);
  it('muda e desfaz; na série, só aquele dia', async () => {
    await createQuick(parseQuick('dentista amanhã 15h', today)!);
    const [d] = await list('Dentista');
    const undo = await moveThing(d!, { raw: '', type: 'move', q: '', from: null, date: addDays(today, 3), time: '10:00', minutes: null } as Extract<Act, { type: 'move' }>);
    expect(await list('dentista')).toMatchObject([{ date: addDays(today, 3), time: '10:00' }]);
    await undo();
    expect(await list('dentista')).toMatchObject([{ date: addDays(today, 1), time: '15:00' }]);

    await createQuick(parseQuick('academia todo dia às 18h', today)!);
    const all = await list('academia');
    const back = await removeThing(all[1]!);
    expect((await list('academia'))[1]!.date).toBe(all[2]!.date);
    expect((await list('academia'))[0]!.date).toBe(all[0]!.date);
    await back();
    expect((await list('academia'))[1]!.date).toBe(all[1]!.date);
  });
  it('apaga e desfaz uma tarefa e um compromisso', async () => {
    await createQuick(parseQuick('dentista amanhã 15h', today)!);
    await createQuick(parseQuick('lavar o tênis', today)!);
    for (const q of ['dentista', 'tênis']) {
      const undo = await removeThing((await list(q))[0]!);
      expect(await list(q)).toEqual([]);
      await undo();
      expect(await list(q)).toHaveLength(1);
    }
  });

  it('na tela: mostra antes e depois, muda e responde', async () => {
    localStorage.clear();
    const s = await loadSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
    await createQuick(parseQuick('dentista amanhã 15h', today)!);
    location.hash = '#/';
    render(<App />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 6000 }))[0]!);
    const box = await screen.findByRole('textbox', { name: 'O que vem aí?' });
    fireEvent.change(box, { target: { value: 'quando é o dentista?' } });
    await screen.findByText('Amanhã, 15:00');
    fireEvent.change(box, { target: { value: 'cancelar a netflix' } });
    // Não existe nada com esse nome: é uma tarefa.
    await screen.findByDisplayValue('Cancelar a netflix');
    fireEvent.change(box, { target: { value: 'muda o dentista para as 17h' } });
    await screen.findByText('De amanhã, 15:00 para amanhã, 17:00');
    fireEvent.click(screen.getByRole('button', { name: 'Mudar' }));
    await waitFor(async () => expect((await getDb().events.toArray())[0]).toMatchObject({ startTime: '17:00' }));
  }, 20000);
});
