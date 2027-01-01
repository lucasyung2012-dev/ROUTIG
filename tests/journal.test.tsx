import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createHabit } from '@/data/habitsRepo';
import { loadJournalDay, loadJournalMonth, loadMotto, saveJournalDay, setDayPhoto, toggleHabitOn } from '@/data/journalRepo';
import { completeStop, createQuick, loadRouteDay } from '@/data/routeRepo';
import { saveSettings } from '@/data/settingsRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyHabitInput } from '@/domain/habits';
import { clock, findings, hoursText, monthDays, shiftMonth, sleepHours, stickers, type JournalDay, type JournalSheet } from '@/domain/journal';
import { readMoods } from '@/domain/moods';
import { parseQuick } from '@/domain/quickParse';
import { defaultSettings } from '@/domain/settings';

const T = todayKey();
const M = T.slice(0, 7);
const month = () => loadJournalMonth(M, T);
const sheetOf = async () => (await month()).days.find((d) => d.date === T)!;

beforeEach(() => {
  setDbForTests(new RoutigDB(`test-journal-${Math.random().toString(36).slice(2)}`));
  localStorage.clear();
  sessionStorage.clear();
});
vi.setConfig({ testTimeout: 15000 });

describe('caderno: contas', () => {
  it('meses e horas', () => {
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(sleepHours({ bed: 1380, wake: 450 })).toBe(8.5);
    expect([clock(450), hoursText(8.5), hoursText(8)]).toEqual(['7:30', '8h30', '8h']);
  });

  const mk = (i: number, count: number, e: Partial<JournalDay> | null, titles: string[] = []): JournalSheet => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    entry: e && ({ mood: null, bed: null, wake: null, screen: null, phrase: '', photoId: null, ...e } as JournalDay),
    habits: [],
    things: titles.map((title) => ({ key: title, title, icon: 'music', done: true, time: null, minutes: 0 })),
    count,
  });
  it('descoberta só com dias suficientes dos dois lados e diferença que se nota', () => {
    const good = { bed: 1380, wake: 480 };
    const bad = { bed: 60, wake: 420 };
    const days = [mk(0, 5, good), mk(1, 4, good), mk(2, 6, good), mk(3, 2, bad), mk(4, 3, bad)];
    expect(findings(days)).toEqual([]);
    expect(findings([...days, mk(5, 1, bad)])).toEqual([{ kind: 'sleep', more: 5, less: 2, limit: 8 }]);
    expect(findings(Array.from({ length: 8 }, (_, i) => mk(i, 3, i % 2 ? good : bad)))).toEqual([]);
  });
  it('acha o que combina com o humor e o que anda junto', () => {
    const days = Array.from({ length: 10 }, (_, i) => mk(i, 2, { mood: i % 2 ? 4 : 1 }, i % 2 ? ['Violão', 'Alemão: capítulo ' + i] : ['Treino']));
    expect(findings(days)).toEqual([
      { kind: 'mood', thing: 'Violão' },
      { kind: 'pair', thing: 'Violão', other: 'Alemão' },
    ]);
    expect(stickers(days)).toEqual([{ icon: 'music', count: 15 }]);
  });
});

describe('caderno: a folha se escreve sozinha', () => {
  it('paradas, compromissos e hábitos aparecem; a pessoa só completa', async () => {
    const h = await createHabit(emptyHabitInput(T, { name: 'Beber água' }));
    await createQuick(parseQuick('tocar violão 7 vezes por semana', T)!);
    await createQuick(parseQuick('dentista hoje 15h', T)!);
    const stops = (await loadRouteDay(T, T, 1)).stops;
    expect((await sheetOf()).things.map((x) => [x.title, x.done, x.time])).toEqual([['Dentista', false, '15:00']]);
    for (const s of stops) await completeStop(s, T);
    await toggleHabitOn(h, T, false);
    const s = await sheetOf();
    // O compromisso que já foi não aparece duas vezes.
    expect(s.things.map((x) => [x.title, x.done]).sort()).toEqual([['Dentista', true], ['Tocar violão', true]]);
    expect(s.habits).toEqual([h.id]);
    expect(s.count).toBe(3);
    // Marcado no caderno, vale no Hoje; e volta.
    expect((await loadRouteDay(T, T, 1)).habits[0]!.done).toBe(true);
    await toggleHabitOn(h, T, true);
    expect((await sheetOf()).habits).toEqual([]);
  });

  it('guarda só o que mudou, com limites, numa folha por dia', async () => {
    await saveJournalDay(T, { mood: 3 });
    await saveJournalDay(T, { phrase: 'x'.repeat(5000), screen: 40 });
    await saveJournalDay(T, { bed: 1380, wake: 420 });
    const d = (await loadJournalDay(T))!;
    expect([d.mood, d.phrase.length, d.screen, sleepHours(d), d.rev]).toEqual([3, 1000, 24, 8, 3]);
    expect(await getDb().journalDays.count()).toBe(1);
  });

  it('trocar ou tirar a foto apaga a antiga, menos se outro dia usa a mesma', async () => {
    const y = addDays(T, -1);
    const a = new Blob(['foto-a'], { type: 'image/jpeg' });
    await setDayPhoto(T, a);
    await setDayPhoto(y, a);
    expect(await getDb().files.count()).toBe(1);
    await setDayPhoto(T, new Blob(['foto-b'], { type: 'image/jpeg' }));
    expect(await getDb().files.count()).toBe(2);
    await setDayPhoto(T, null);
    await setDayPhoto(y, null);
    expect(await getDb().files.count()).toBe(0);
  });
});

describe('caderno: telas', () => {
  it('abre na folha de hoje: humor, hábito, sono e frase; os botões levam ao mês e à capa', async () => {
    const user = userEvent.setup();
    const s = defaultSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
    await createHabit(emptyHabitInput(T, { name: 'Beber água' }));
    await saveJournalDay(addDays(T, -40), { mood: 2 });
    window.location.hash = '#/journal';
    render(<App />);
    // Tocar sem querer não guarda nada: só o Confirmar guarda.
    await user.click(await screen.findByRole('button', { name: 'Bem' }));
    expect(await screen.findByText('Guardar Bem?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await loadJournalDay(T)).toBeFalsy();
    await user.click(screen.getByRole('button', { name: 'Bem' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(async () => expect((await loadJournalDay(T))?.mood).toBe(3));
    // As palavras entram na carinha tocada agora; as que o app não conhece, a pessoa mostra uma vez.
    const how = screen.getByRole('textbox', { name: 'Como você está?' });
    await user.type(how, 'cansado, mas feliz{Enter}');
    await waitFor(async () => expect((await loadJournalDay(T))?.feels?.map((f) => [f.text, ...f.moods])).toEqual([['cansado, mas feliz', 'tired', 'happy']]));
    expect(await screen.findByText('cansado, mas feliz')).toBeInTheDocument();
    await user.type(how, 'tô meio blé{Enter}');
    expect(await screen.findByText(/Qual carinha é "tô meio blé"/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Normal' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(async () => expect((await loadJournalDay(T))?.feels?.at(-1)?.moods).toEqual(['ok']));
    await waitFor(() => expect(readMoods('blé')).toEqual(['ok']));
    // Corrigir depois: três carinhas no humor que já estava guardado.
    await user.click(await screen.findByRole('button', { name: 'Mudar "cansado, mas feliz"' }));
    // Muda também as palavras, sem mexer na hora em que foi dito.
    const at = (await loadJournalDay(T))!.feels!.map((f) => f.at);
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    await user.click(sheet.getByRole('button', { name: 'Calmo' }));
    const words = sheet.getByRole('textbox', { name: 'O que você escreveu' });
    await user.clear(words);
    await user.type(words, 'cansado do treino');
    await user.click(sheet.getByRole('button', { name: 'Guardar' }));
    await waitFor(async () => expect((await loadJournalDay(T))?.feels?.map((f) => [f.text, f.moods])).toEqual([['cansado do treino', ['tired', 'happy', 'calm']], ['tô meio blé', ['ok']]]));
    expect((await loadJournalDay(T))!.feels!.map((f) => f.at)).toEqual(at);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Encostar não marca o hábito.
    await user.click(screen.getByRole('button', { name: 'Beber água' }));
    expect(await screen.findByText('Segure para marcar')).toBeInTheDocument();
    expect(await getDb().habitLogs.count()).toBe(0);
    // Um toque põe o sono de costume; os botões acertam.
    await user.click(screen.getByRole('button', { name: 'Marcar o sono' }));
    expect(await screen.findByText('Dormi 8h')).toBeInTheDocument();
    // De 5 em 5: seis toques seguidos somam meia hora, sem perder nenhum.
    for (let i = 0; i < 6; i++) await user.click(screen.getByRole('button', { name: 'Fui dormir: 5 min depois' }));
    expect(await screen.findByText('Dormi 7h30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pronto' }));
    await user.click(screen.getByRole('button', { name: 'Marcar o tempo de tela' }));
    for (let h = 3; h <= 7; h++) {
      await user.click((await screen.findAllByRole('button', { name: /Horas/ })).at(-1)!);
      expect(await screen.findByText(`Fiquei ${h}h na tela`)).toBeInTheDocument();
    }
    await user.click(screen.getAllByRole('button', { name: /Minutos/ }).at(-1)!);
    expect(await screen.findByText('Fiquei 7h10 na tela')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pronto' }));
    await user.type(screen.getByRole('textbox', { name: 'Frase do dia' }), 'Acorde novo{Enter}');
    await waitFor(async () => expect((await loadJournalDay(T))?.phrase).toBe('Acorde novo'));
    await user.click(screen.getByRole('button', { name: 'Ver o mês' }));
    expect(await screen.findByRole('heading', { name: 'Descobertas' })).toBeInTheDocument();
    // No mês, a frase fica na linha do dia, inteira.
    expect(await screen.findByRole('button', { name: /Normal.*Acorde novo/ })).toBeInTheDocument();
    await user.type(await screen.findByRole('textbox', { name: 'Frase do mês' }), 'Um pouco todo dia{Enter}');
    await waitFor(async () => expect(await loadMotto(M)).toBe('Um pouco todo dia'));
    await user.click(screen.getByRole('button', { name: 'Ver o dia' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Frase do dia' })).toHaveValue('Acorde novo'));
    // A frase que chega depois (outro aparelho) aparece na folha já aberta.
    await saveJournalDay(T, { phrase: 'Veio do iPad' });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Frase do dia' })).toHaveValue('Veio do iPad'));
    await saveJournalDay(T, { phrase: 'Acorde novo' });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Frase do dia' })).toHaveValue('Acorde novo'));
    await user.click(screen.getByRole('button', { name: 'Dia anterior' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Frase do dia' })).toHaveValue(''));
    // No dia 1, o dia anterior fica em outro mês: o botão só chega quando esse mês carrega.
    await user.click(await screen.findByRole('button', { name: 'Próximo dia' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Frase do dia' })).toHaveValue('Acorde novo'));
    expect(screen.queryByRole('button', { name: 'Próximo dia' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver o mês' }));
    await user.click(await screen.findByRole('button', { name: 'Capa' }));
    expect(await screen.findByRole('button', { name: /^Abrir o caderno de / })).toBeInTheDocument();
  });
});

describe('caderno: o ano', () => {
  it('pinta o dia com o humor marcado e abre a folha dele', async () => {
    const user = userEvent.setup();
    localStorage.setItem('routig.caderno', T);
    const s = defaultSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
    await saveJournalDay(T, { phrase: 'Dia de praia', feels: [{ id: 'f', at: 600, moods: ['happy'], text: '' }] });
    window.location.hash = '#/journal';
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Ano' }));
    expect(await screen.findByText('Humor do ano')).toBeInTheDocument();
    expect(screen.getByText(/Feliz · Dia de praia/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abrir' }));
    await waitFor(() => expect(screen.queryByText('Humor do ano')).toBeNull());
    expect(screen.getByRole('button', { name: 'Ano' })).toBeInTheDocument();
  });
});
