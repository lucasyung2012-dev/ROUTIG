import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick } from '@/data/routeRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { loadThings, moveThing, remindThing, removeThing, saveAct } from '@/data/talkActRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { parseQuick } from '@/domain/quickParse';
import { findThings, takeActs, type Act } from '@/domain/talkAct';

// Quarta-feira.
const T = '2026-12-23';
const act = (s: string) => takeActs(s, T).acts[0];
beforeEach(() => setDbForTests(new RoutigDB(`t-act-${Math.random()}`)));

describe('ordens e perguntas no "+"', () => {
  it('arrumar um horário muda o que existe; sem nada parecido, vira compromisso', () => {
    expect(act('Arrumar o objetivo ler Hunger Games para horário 10h15 da noite')).toMatchObject({ type: 'move', q: 'Ler Hunger Games', time: '22:15', soft: true, alt: 'ler Hunger Games às 10h15 da noite' });
    expect(act('ajusta o jantar para as 21h')).toMatchObject({ type: 'move', q: 'Jantar', time: '21:00' });
    expect(act('coloca o violão para o horário das 18h')).toMatchObject({ type: 'move', q: 'Violão', time: '18:00' });
    for (const x of ['Me arrumar para dormir às 22:20', 'arrumar para ir na academia às 19h', 'colocar roupa para lavar', 'colocar dentista para amanhã às 15h']) expect([x, act(x)]).toEqual([x, undefined]);
  });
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

describe('ditado do dia a dia', () => {
  const plans = (s: string) => parseAll(takeActs(s, T).rest, T, T, 14 * 60).plans.map((p) => [p.title, p.date === T ? '' : p.date, p.time]);
  const cash = (s: string) => parseAll(s, T).facts.map((f) => (f.type === 'money' ? [f.money.title, f.money.amount, f.money.kind] : f.type));
  it('dinheiro: dois gastos, por extenso, com centavos e o que entrou', () => {
    expect(cash('gastei 20 no lanche e 15 no uber')).toEqual([['Lanche', 20, 'expense'], ['Uber', 15, 'expense']]);
    expect(cash('gastei vinte e cinco reais no lanche')).toEqual([['Lanche', 25, 'expense']]);
    expect(cash('paguei 12 e 50 no açaí')).toEqual([['Açaí', 12.5, 'expense']]);
    expect(cash('meu pai me deu 50 reais')).toMatchObject([[expect.any(String), 50, 'income']]);
    expect(cash('o lanche custou 18 reais')).toEqual([['Lanche', 18, 'expense']]);
  });
  it('"até as 4" termina às 4, e o resto segue', () => {
    expect(plans('acordei meio-dia e agora vou programar até as 4 depois ler um pouco e às 19h jantar com meus pais')).toEqual([['Programar', '', '14:00'], ['Ler um pouco', '', '16:00'], ['Jantar com meus pais', '', '19:00']]);
  });
  it('sem vírgula: separa pelo verbo e pela hora', () => {
    expect(plans('eu tenho que fazer kumon estudar alemão e tocar violão hoje').map((p) => p[0])).toEqual(['Fazer kumon', 'Estudar alemão', 'Tocar violão']);
    expect(plans('almoço 13h kumon 14h academia 18h')).toEqual([['Almoço', '', '13:00'], ['Kumon', '', '14:00'], ['Academia', '', '18:00']]);
    expect(plans('às 3 da tarde kumon às 4 violão às 5 academia').map((p) => p[2])).toEqual(['15:00', '16:00', '17:00']);
    expect(plans('amanhã tenho dentista às 15h depois kumon e à noite cinema')).toMatchObject([['Dentista', '2026-12-24', '15:00'], ['Kumon', '2026-12-24', '16:00'], ['Cinema', '2026-12-24', '20:00']]);
    for (const s of ['festa sábado das 19h às 23h', 'aula das 14h até as 16h', 'fazer jantar para ler depois do banho', 'mandar mensagem para o João comprar pão']) expect([s, plans(s).length]).toEqual([s, 1]);
  });
  it('datas faladas e repetições', () => {
    expect(plans('semana que vem estudar chinês')).toEqual([['Estudar chinês', '2026-12-28', null]]);
    expect(parseAll('kumon às 14h todo dia menos domingo', T).plans[0]!.repeat).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parseAll('de segunda a sexta acordar às 7h', T).plans[0]).toMatchObject({ title: 'Acordar', repeat: [1, 2, 3, 4, 5] });
    expect(parseAll('treino segunda e quarta 18h', T).plans[0]).toMatchObject({ title: 'Treino', time: '18:00', repeat: [1, 3] });
    expect(parseAll('vou viajar dia 26 e volto dia 30', T).plans).toMatchObject([{ date: '2026-12-26', endDate: '2026-12-30' }]);
    expect(parseAll('aniversário da vó 12 de abril', T).plans).toMatchObject([{ kind: 'span', date: '2027-04-12', yearly: true }]);
  });
  it('adiar, corrigir, desistir, perguntar e calcular', () => {
    expect(act('adia o jantar em 1 hora')).toMatchObject({ type: 'move', q: 'Jantar', shift: 60 });
    expect(act('na verdade o cinema é às 21h')).toMatchObject({ type: 'move', q: 'Cinema', time: '21:00' });
    expect(act('não vou mais no cinema sábado')).toMatchObject({ type: 'remove', q: 'Cinema', date: '2026-12-26', not: true });
    expect(act('me avisa 1 hora antes do dentista')).toMatchObject({ type: 'remind', q: 'dentista', before: 60 });
    expect(act('quantos dias faltam para o Natal')).toMatchObject({ type: 'until', date: '2026-12-25' });
    expect(act('15% de 80')).toMatchObject({ type: 'say', text: '12' });
    expect(act('quanto é 10 mais 2 vezes 3')).toMatchObject({ type: 'say', text: '16' });
    expect(takeActs('apaga o dentista e a academia', T).acts).toMatchObject([{ q: 'Dentista' }, { q: 'Academia' }]);
    for (const s of ['oi', 'obrigado']) expect(act(s)).toMatchObject({ type: 'hello' });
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

  it('adia em horas, avisa antes, soma na lista e o aniversário volta todo ano', async () => {
    await createQuick(parseQuick('jantar amanhã 23:30', today)!);
    const [j] = await list('jantar');
    await moveThing(j!, { raw: '', type: 'move', q: '', from: null, date: null, time: null, minutes: null, shift: 60 });
    expect(await list('jantar')).toMatchObject([{ date: addDays(today, 2), time: '00:30' }]);
    await remindThing((await list('jantar'))[0]!, 60);
    expect((await getDb().events.toArray())[0]!.reminders).toContain(60);
    await saveAct({ raw: '', type: 'list', title: 'Compras', items: ['Leite', 'Pão'], date: null }, today);
    const undo = await saveAct({ raw: '', type: 'list', title: 'Lista de compras', items: ['Ovo', 'Leite'], date: null }, today);
    const items = async () => (await getDb().tasks.filter((t) => !t.deletedAt).toArray()).map((t) => t.checklist.map((c) => c.text));
    expect(await items()).toEqual([['Leite', 'Pão', 'Ovo']]);
    await undo();
    expect(await items()).toEqual([['Leite', 'Pão']]);
    const day = addDays(today, 5);
    await createQuick(parseQuick(`aniversário da vó dia ${+day.slice(8)}/${+day.slice(5, 7)}`, today)!);
    expect((await getDb().events.toArray()).at(-1)!.title && (await getDb().events.toArray()).find((e) => /vó/.test(e.title))).toMatchObject({ allDay: true, recurrence: { freq: 'yearly' } });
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
