import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick } from '@/data/routeRepo';
import { learnKinds, loadLearned, mendGoalNames } from '@/data/quickKindsRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { addDays, todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { parseQuick } from '@/domain/quickParse';
import { spokenFix } from '@/domain/quickTitle';

const T = '2026-12-23';
beforeEach(() => setDbForTests(new RoutigDB(`t-title-${Math.random()}`)));

describe('título curto, com o prazo embaixo', () => {
  const p = (s: string) => parseQuick(s, T)!;
  it('tira o prazo e o motivo do nome', () => {
    expect(p('quero aprender a tocar a música Riptide até o final das férias')).toMatchObject({ kind: 'goal', title: 'Aprender música Riptide', untilSeason: true });
    expect(p('aprender a tocar violão até dia 27')).toMatchObject({ kind: 'goal', title: 'Aprender violão', deadline: '2026-12-27' });
    expect(p('aprender a falar chinês até março')).toMatchObject({ kind: 'goal', title: 'Aprender chinês', deadline: '2027-03-31' });
    expect(p('quero conseguir correr 5 km em dois meses')).toMatchObject({ kind: 'goal', title: 'Correr 5 km', deadline: '2027-02-23' });
    expect(p('entregar redação até sexta')).toMatchObject({ kind: 'task', title: 'Entregar redação', date: '2026-12-25', due: true });
    expect(p('comprar pão porque acabou')).toMatchObject({ kind: 'task', title: 'Comprar pão', note: 'Acabou' });
  });
  it('hora não vira prazo', () => {
    expect(p('almoço de 12h até 14h')).toMatchObject({ kind: 'event', title: 'Almoço', time: '12:00', durationMin: 120 });
    expect(p('academia das 18h até as 19h')).toMatchObject({ title: 'Academia', time: '18:00', durationMin: 60 });
    expect(p('viajar dia 3 até dia 5')).toMatchObject({ kind: 'span', date: '2027-01-03', endDate: '2027-01-05' });
  });
  it('lista com vírgulas em que cada coisa tem o seu dia', () => {
    const l = parseAll('dentista amanhã 15h, entregar redação até sexta, beber água todo dia, aprender a falar francês até março', T).plans.map((x) => x.title);
    expect(l).toEqual(['Dentista', 'Entregar redação', 'Beber água', 'Aprender francês']);
    expect(parseAll('almoço de família sábado, meio-dia', T).plans).toHaveLength(1);
    expect(parseAll('academia segunda, quarta e sexta às 18h', T).plans).toHaveLength(1);
  });
  it('"não, é um hábito" corrige o tipo e sai do texto', () => {
    expect(spokenFix('correr de manhã, não, é um hábito')).toEqual({ text: 'correr de manhã', kind: 'habit' });
    expect(spokenFix('arrumar o quarto não é compromisso, é tarefa')).toEqual({ text: 'arrumar o quarto', kind: 'task' });
    expect(spokenFix('qual é a meta').kind).toBeNull();
  });
});

describe('guardar e lembrar', () => {
  it('o prazo vai para o objetivo e o hábito nasce no lugar certo', async () => {
    const g = await createQuick(parseQuick('aprender a tocar violão em 3 semanas', todayKey())!);
    expect(await getDb().goals.get(g.id)).toMatchObject({ name: 'Aprender violão', deadline: addDays(todayKey(), 21) });
    const h = await createQuick({ ...parseQuick('alongar', todayKey())!, kind: 'habit' });
    expect((await getDb().habits.get(h.id))?.name).toBe('Alongar');
  });
  it('objetivo antigo com o prazo no nome fica curto quando há férias marcadas', async () => {
    const g = await createQuick({ ...parseQuick('ler um livro de 27 capítulos', todayKey())!, title: 'Ler Tal até o final das férias' });
    await mendGoalNames();
    expect((await getDb().goals.get(g.id))?.name).toBe('Ler Tal até o final das férias');
    const end = addDays(todayKey(), 20);
    await createQuick({ ...parseQuick('viajar', todayKey())!, title: 'Férias', kind: 'span', icon: 'trip', endDate: end });
    await getDb().events.toCollection().modify({ categoryId: 'vacation' });
    await mendGoalNames();
    expect(await getDb().goals.get(g.id)).toMatchObject({ name: 'Ler Tal', deadline: end });
  });
  it('a escolha no cartão troca na hora e vale da próxima vez', async () => {
    localStorage.clear();
    const set = await loadSettings();
    await saveSettings({ ...set, onboarding: { ...set.onboarding, completed: true } });
    location.hash = '#/';
    await learnKinds({ alongar: 'habit' });
    render(<App />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 8000 }))[0]!);
    const box = await screen.findByRole('textbox', { name: 'O que vem aí?' });
    fireEvent.change(box, { target: { value: 'alongar' } });
    await screen.findByText('Acho que é um hábito. É isso?');
    fireEvent.change(box, { target: { value: 'regar as plantas' } });
    await screen.findByText('Acho que é uma tarefa. É isso?');
    fireEvent.click(screen.getByRole('radio', { name: 'Hábito' }));
    await screen.findByText('Acho que é um hábito. É isso?');
    fireEvent.click(screen.getByRole('button', { name: 'Colocar na rota' }));
    await waitFor(async () => expect((await getDb().habits.toArray()).map((h) => h.name)).toEqual(['Regar as plantas']));
    await waitFor(async () => expect(await loadLearned()).toMatchObject({ 'regar as plantas': 'habit' }));
  }, 20000);
});
