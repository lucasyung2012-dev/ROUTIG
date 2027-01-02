import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createHabit } from '@/data/habitsRepo';
import { completeStop, createQuick, loadRouteDay, loadStreak, setDayMode, uncheckStop } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { createTask } from '@/data/tasksRepo';
import { computeAlerts, DEFAULT_NOTIF_CONFIG, FUN_VARIANTS } from '@/domain/notifications';
import { gatherAlertInput, saveNotifConfig } from '@/data/notificationsRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import type { Stop } from '@/domain/route';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';
import { emptyTaskInput } from '@/domain/tasks';
import { en } from '@/i18n/en';
import { pt } from '@/i18n/pt';

const T = todayKey();
const add = (s: string) => createQuick(parseQuick(s, T)!);
const day = () => loadRouteDay(T, T, 1);
const open = async () => (await day()).stops.filter((s) => !s.done);

beforeEach(async () => {
  setDbForTests(new RoutigDB(`test-today-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '#/';
});

// Telas inteiras com várias ações: em máquina ocupada passam dos 5 s padrão.
vi.setConfig({ testTimeout: 15000 });

describe('rota: os módulos viram paradas e concluir volta para eles', () => {
  it('tarefa, hábito, compromisso e objetivo aparecem; concluir vale no módulo e desfazer volta', async () => {
    await setDayMode(T, 'free');
    const task = await createTask(emptyTaskInput({ title: 'Entregar redação', dueDate: T }));
    const habit = await createHabit(emptyHabitInput(T, { name: 'Beber água' }));
    await add('almoço de família hoje 12:10 até 14h');
    await add('ler um livro de 27 capítulos');
    expect((await open()).map((s) => s.source).sort()).toEqual(['event', 'goal', 'task']);
    // O hábito fica na fileira de bolinhas, não na rota.
    expect((await day()).habits).toMatchObject([{ name: 'Beber água', done: false }]);
    expect((await loadStreak(T, 1)).todayCounts).toBe(false);

    const by = async (src: string) => (await open()).find((s) => s.source === src)!;
    const undoTask = await completeStop(await by('task'), T);
    expect((await getDb().tasks.get(task.id))?.completedAt).toBeTruthy();
    const bubble: Stop = { key: `habit:${habit.id}`, source: 'habit', refId: habit.id, title: 'Beber água', from: '', icon: 'habit', minutes: 0, at: null, approx: false, done: false, short: false };
    await completeStop(bubble, T);
    expect((await day()).habits[0]!.done).toBe(true);
    expect((await day()).stops.some((s) => s.source === 'habit')).toBe(false);
    await uncheckStop(bubble, T);
    expect((await day()).habits[0]!.done).toBe(false);
    expect(await getDb().routeLogs.filter((l) => l.refId === habit.id && !l.deletedAt).count()).toBe(0);
    await completeStop(bubble, T);
    await completeStop(await by('event'), T);
    const undoGoal = await completeStop(await by('goal'), T);
    expect((await getDb().goals.toArray())[0]!.route!.books[0]!.read).toBe(1);
    expect(await open()).toEqual([]);
    expect((await loadStreak(T, 1)).days).toBe(1);

    await undoGoal();
    await undoTask();
    expect((await getDb().goals.toArray())[0]!.route!.books[0]!.read).toBe(0);
    expect((await getDb().tasks.get(task.id))?.completedAt).toBeNull();
    expect((await open()).map((s) => s.source).sort()).toEqual(['goal', 'task']);
  });

  it('a hora muda a ordem das sugestões, mas nada some', async () => {
    await setDayMode(T, 'free');
    await add('ler de manhã 7 vezes por semana');
    await add('tocar violão 7 vezes por semana');
    await add('estudar alemão à noite');
    const goals = await getDb().goals.toArray();
    expect(goals.map((g) => [g.name, g.route?.when]).sort()).toEqual([['Estudar alemão', 'evening'], ['Ler', 'morning'], ['Tocar violão', undefined]]);
    const at = async (h: number) => (await loadRouteDay(T, T, 1, undefined, h)).stops.map((s) => s.title);
    expect(await at(8)).toEqual(['Ler', 'Tocar violão', 'Estudar alemão']);
    expect(await at(15)).toEqual(['Tocar violão', 'Estudar alemão', 'Ler']);
    expect(await at(21)).toEqual(['Estudar alemão', 'Tocar violão', 'Ler']);
  });

  it('hábito ligado a um objetivo leva a cor e o nome dele', async () => {
    const habit = await createHabit(emptyHabitInput(T, { name: 'Dormir cedo' }));
    await add('academia 3x por semana');
    const g = (await getDb().goals.toArray())[0]!;
    await getDb().goals.put({ ...g, refs: [{ type: 'habit', id: habit.id }] });
    expect((await day()).habits[0]).toMatchObject({ goalName: 'Academia', goalIcon: 'sport' });
  });

  it('versão curta não avança o capítulo; viagem deixa o dia fora', async () => {
    await add('ler um livro de 27 capítulos');
    await createQuick({ ...parseQuick('viagem de 3 a 8 de janeiro', T)!, date: addDays(T, -1), endDate: addDays(T, 2) });
    const d = await day();
    expect(d.mode).toBe('away');
    expect(d.tags[0]).toMatchObject({ categoryId: 'travel' });
    await completeStop(d.stops[0]!, T);
    expect((await getDb().goals.toArray())[0]!.route!.books[0]!.read).toBe(0);
  });

  it('compromisso por frase entra no Calendar como aproximado, com lembrete e frase divertida', async () => {
    await add('almoço de família hoje, aproximadamente meio-dia e 10 até 2');
    const [e] = await getDb().events.toArray();
    expect(e).toMatchObject({ title: 'Almoço de família', startTime: '12:10', durationMin: 110, approx: true, reminders: [30, 0] });
    const alerts = computeAlerts(await gatherAlertInput(1, new Date(`${T}T08:00:00`)), DEFAULT_NOTIF_CONFIG).filter((a) => a.category === 'events');
    expect(alerts.map((a) => a.at.slice(11, 16))).toEqual(['11:40', '12:10']);
    expect(alerts[0]!.title.key).toMatch(/^notif\.fun\.soon\.v\d$/);
    expect(alerts[1]!.title.key).toMatch(/^notif\.fun\.food\.v\d$/);
    expect(alerts[1]!.title.vars!.time).toBe('≈ 12:10');
  });

  it('lembrete da rota só enquanto o dia não conta; todas as frases existem nos dois idiomas', async () => {
    await add('tocar violão 7 vezes por semana');
    const route = async () => computeAlerts(await gatherAlertInput(1), DEFAULT_NOTIF_CONFIG).filter((a) => a.key.startsWith('route:'));
    expect(await route()).toHaveLength(1);
    await completeStop((await open())[0]!, T);
    expect(await route()).toHaveLength(0);
    for (const kind of Object.values({ ...pt.notif.fun, ...en.notif.fun })) expect(Object.keys(kind).filter((k) => !k.endsWith('_one'))).toHaveLength(FUN_VARIANTS);
  });
});

describe('tela Hoje', () => {
  const start = async () => {
    const s = defaultSettings();
    s.onboarding.completed = true;
    await saveSettings(s);
    render(<App />);
  };

  it('sino: os avisos ficam separados por assunto', async () => {
    await add('tocar violão 7 vezes por semana');
    await createTask(emptyTaskInput({ title: 'Lição de casa', dueDate: addDays(T, -1) }));
    await saveNotifConfig({ ...DEFAULT_NOTIF_CONFIG, dailyTime: '00:00', habitTime: '00:00' });
    await start();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Notificações: / }));
    const box = within(await screen.findByRole('dialog'));
    expect(within(box.getByRole('region', { name: 'Tarefas e provas' })).getByText('1 tarefa te esperando')).toBeInTheDocument();
    expect(within(box.getByRole('region', { name: 'Objetivos' })).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('tocar no aviso abre o Hoje com a parada dele pronta para começar', async () => {
    await add('tocar violão 7 vezes por semana');
    await add('estudar alemão 7 vezes por semana');
    const last = (await open()).at(-1)!;
    window.location.hash = `#/?go=goal:${last.refId}`;
    await start();
    await waitFor(() => expect(window.location.hash).not.toContain('go='));
    const li = await waitFor(() => document.querySelector(`[data-stop="${last.key}"]`)!);
    expect(within(li as HTMLElement).getByRole('button', { name: /^Começar/ })).toBeInTheDocument();
  });

  it('vazia, convida a contar objetivos; as linhas escritas viram paradas', async () => {
    const user = userEvent.setup();
    await setDayMode(T, 'free');
    await start();
    await user.click(await screen.findByRole('button', { name: 'Contar meus objetivos' }));
    await user.type(await screen.findByRole('textbox', { name: 'O que vem aí?' }), 'tocar violão{Enter}estudar alemão');
    expect(within(screen.getByRole('list', { name: 'Entendi assim' })).getAllByRole('listitem')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Colocar na rota' }));
    await user.click(await screen.findByRole('button', { name: 'Pronto' }));
    const first = await screen.findByRole('button', { name: /^Concluir: / });
    if (/alemão/.test(first.getAttribute('aria-label')!)) await user.click(screen.getByRole('button', { name: 'Fazer agora: Tocar violão' }));
    expect(screen.getByRole('button', { name: 'Fazer agora: Estudar alemão' })).toBeInTheDocument();
    // Tocar em outra parada só a puxa para agora; não conclui nada.
    await user.click(screen.getByRole('button', { name: 'Fazer agora: Estudar alemão' }));
    expect(await screen.findByRole('button', { name: 'Concluir: Estudar alemão' })).toBeInTheDocument();
    expect(await getDb().routeLogs.filter((l) => l.kind === 'done').count()).toBe(0);
  });

  it('começar, pausar, continuar e terminar: conta a parada, a sessão e comemora o dia', async () => {
    const user = userEvent.setup();
    await setDayMode(T, 'free');
    await add('tocar violão 7 vezes por semana');
    await start();
    await user.click(await screen.findByRole('button', { name: 'Começar' }));
    const box = await screen.findByRole('dialog', { name: 'Tocar violão' });
    expect(within(box).getByRole('timer')).toHaveTextContent(/^2[45]:\d\d$/);
    await user.click(within(box).getByRole('button', { name: 'Pausar' }));
    expect(await within(box).findByText('Pausado. Respire.')).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: 'Continuar' }));
    await user.click(within(box).getByRole('button', { name: 'Terminei' }));
    const party = await screen.findByRole('dialog', { name: 'Primeiro dia na rota!' });
    await user.click(within(party).getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Você chegou!')).toBeInTheDocument();
    expect(await getDb().focusSessions.count()).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Concluir: Tocar violão' })).toBeInTheDocument());
  });

  it('hábito: a ideia entra com um toque; toque curto não marca, segurar marca e segurar de novo desmarca', async () => {
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Beber água' }));
    const b = await screen.findByRole('button', { name: 'Beber água', pressed: false });
    await user.click(b);
    expect(await screen.findByText('Segure para marcar')).toBeInTheDocument();
    expect(await getDb().habitLogs.count()).toBe(0);
    const hold = async () => {
      const el = screen.getByRole('button', { name: 'Beber água' });
      await user.pointer({ keys: '[MouseLeft>]', target: el });
      await new Promise((r) => setTimeout(r, 650));
      await user.pointer({ keys: '[/MouseLeft]', target: el });
    };
    await hold();
    const party = await screen.findByRole('dialog', { name: 'Primeiro dia na rota!' });
    await user.click(within(party).getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('button', { name: 'Beber água', pressed: true })).toBeInTheDocument();
    await hold();
    expect(await screen.findByRole('button', { name: 'Beber água', pressed: false })).toBeInTheDocument();
  });

  it('Áreas reúne tudo, sem o mundo 3D', async () => {
    window.location.hash = '#/modules';
    await start();
    expect(await screen.findByRole('heading', { level: 1, name: 'Áreas' })).toBeInTheDocument();
    const main = screen.getByRole('main');
    const links = within(main).getAllByRole('link');
    expect(links).toHaveLength(17);
    // O Caderno tem aba própria: fica no menu, e não aqui.
    expect(links.some((l) => l.getAttribute('href') === '#/journal')).toBe(false);
    expect(screen.getAllByRole('link', { name: 'Caderno' })[0]).toHaveAttribute('href', '#/journal');
    expect(links.some((l) => l.getAttribute('href') === '#/world')).toBe(false);
  });
});
