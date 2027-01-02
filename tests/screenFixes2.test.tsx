import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import Dexie from 'dexie';
import { App } from '@/App';
import { isStorageError } from '@/app/SaveErrors';
import { SettingsProvider } from '@/app/SettingsProvider';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import * as dayTalkRepo from '@/data/dayTalkRepo';
import { createAsset, saveTransaction } from '@/data/financeRepo';
import * as knownDayRepo from '@/data/knownDayRepo';
import { changeMyYear, loadMyYear } from '@/data/myYearRepo';
import * as notesRepo from '@/data/notesRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import * as eventsRepo from '@/data/eventsRepo';
import * as routeRepo from '@/data/routeRepo';
import * as tasksRepo from '@/data/tasksRepo';
import { createTask } from '@/data/tasksRepo';
import { addDays, todayKey } from '@/domain/dates';
import { emptyAssetInput } from '@/domain/finance';
import type { Boss } from '@/domain/myYear';
import type { Stroke } from '@/domain/notes';
import { emptyTaskInput } from '@/domain/tasks';
import { DayBudgetCard } from '@/features/finance/MonthPace';
import { QuoteDialog, TxDialog } from '@/features/finance/financeUi';
import { readActive } from '@/features/focus/activeStop';
import { pieceBefore } from '@/features/insights/InsightsPage';
import { useAudioRecorder } from '@/features/inbox/useAudioRecorder';
import { DrawingBlock } from '@/features/notes/DrawingBlock';
import { PaperScreen } from '@/features/today/DayPaper';
import { forgetPen } from '@/ui/penSeen';
import { ToastProvider } from '@/ui/toast';

const LONG = 60_000;
beforeEach(async () => {
  localStorage.clear();
  forgetPen();
  // O jsdom não rola a tela.
  Element.prototype.scrollIntoView = () => undefined;
  setDbForTests(new RoutigDB(`t-fix2-${Math.random()}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const go = (hash: string) =>
  act(async () => {
    location.hash = hash;
    await new Promise((r) => setTimeout(r, 20));
  });
const within1 = (el: ReactElement) =>
  render(
    <SettingsProvider>
      <ToastProvider closeLabel="Fechar recado">{el}</ToastProvider>
    </SettingsProvider>,
  );
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

describe('caneta e dedo', () => {
  const rect = { left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) };
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect as DOMRect);
    (SVGElement.prototype as unknown as { getScreenCTM: () => null }).getScreenCTM = () => null;
  });
  const on = (el: Element, type: string, pointerType: string, pointerId: number, x: number) => fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: x, button: 0 }), { pointerType, pointerId, pressure: 0.5 }));
  const line = (el: Element, pointerType: string, id: number, x: number) => {
    on(el, 'pointerdown', pointerType, id, x);
    on(el, 'pointermove', pointerType, id, x + 40);
    on(el, 'pointerup', pointerType, id, x + 40);
  };
  let strokes: Stroke[] = [];
  function Board() {
    const [list, setList] = useState<Stroke[]>([]);
    strokes = list;
    return <DrawingBlock strokes={list} height={600} background="blank" imageFileId={null} onPatch={(p) => p.strokes && setList(p.strokes)} />;
  }
  const board = () => (within1(<Board />), screen.findByRole('img', { name: /./ }));
  const sheet = () =>
    waitFor(() => {
      const el = document.querySelector('svg[viewBox^="0 0 1000"]');
      if (!el) throw new Error('sem folha');
      return el;
    });
  const inks = (el: Element) => el.querySelectorAll(':scope > path').length;
  const free = () => screen.queryByRole('button', { name: /Só a caneta.*Usar o dedo/ });

  it('a trava guardada por versões de antes não vale mais', async () => {
    localStorage.setItem('routig.penSeen', '1');
    forgetPen();
    expect(localStorage.getItem('routig.penSeen')).toBeNull();
    const svg = await board();
    expect(free()).toBeNull();
    line(svg, 'touch', 1, 100);
    expect(strokes).toHaveLength(1);
  });

  it('folha do dia: a caneta trava o dedo, o botão diz e libera, e a caneta trava de novo', async () => {
    within1(<PaperScreen date={todayKey()} onClose={() => undefined} />);
    const svg = await sheet();
    expect(free()).toBeNull();
    on(svg, 'pointerdown', 'pen', 1, 100);
    on(svg, 'pointermove', 'pen', 1, 140);
    // Nada aparece embaixo da caneta no meio do traço.
    expect(free()).toBeNull();
    on(svg, 'pointerup', 'pen', 1, 140);
    const n = inks(svg);
    line(svg, 'touch', 2, 300);
    expect(inks(svg)).toBe(n);
    fireEvent.click(free()!);
    expect(free()).toBeNull();
    line(svg, 'touch', 3, 300);
    expect(inks(svg)).toBe(n + 1);
    line(svg, 'pen', 4, 500);
    line(svg, 'touch', 5, 200);
    expect(inks(svg)).toBe(n + 2);
    expect(free()).toBeTruthy();
  });

  it('uma regra só: liberar na nota libera "Minha letra", e a caneta de lá trava a nota', async () => {
    const svg = await board();
    line(svg, 'pen', 1, 100);
    line(svg, 'touch', 2, 200);
    expect(strokes).toHaveLength(1);
    fireEvent.click(free()!);
    line(svg, 'touch', 3, 200);
    expect(strokes).toHaveLength(2);
    document.body.innerHTML = '';
    location.hash = '#/my-letter';
    render(<App />);
    const a = await screen.findByRole('img', { name: 'Escreva: a' }, { timeout: 15_000 });
    line(a, 'touch', 4, 100);
    await screen.findByRole('img', { name: 'a, escrita' });
    const b = screen.getByRole('img', { name: 'Escreva: b' });
    line(b, 'pen', 5, 100);
    await screen.findByRole('img', { name: 'b, escrita' });
    const c = screen.getByRole('img', { name: 'Escreva: c' });
    line(c, 'touch', 6, 100);
    await wait(50);
    expect(screen.getByRole('img', { name: 'Escreva: c' })).toBeTruthy();
    expect(c.getAttribute('class')).toContain('touch-pan-y');
    fireEvent.click(free()!);
    line(c, 'touch', 7, 100);
    await screen.findByRole('img', { name: 'c, escrita' });
  }, LONG);

  it('com "Só a caneta", o dedo rola a página por cima do desenho e a caneta não', async () => {
    const svg = (await board()) as unknown as SVGSVGElement;
    const touch = (touchType: string) => {
      const e = Object.assign(new Event('touchstart', { bubbles: true, cancelable: true }), { touches: [{ touchType }], changedTouches: [] });
      svg.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect([svg.style.touchAction, touch('direct')]).toEqual(['none', true]);
    line(svg, 'pen', 1, 100);
    expect([svg.style.touchAction, touch('direct'), touch('stylus')]).toEqual(['pan-y', false, true]);
  });

  describe('fechar a folha quando não dá para guardar', () => {
    const open = async () => {
      const close = vi.fn();
      within1(<PaperScreen date={todayKey()} onClose={close} />);
      const svg = await sheet();
      line(svg, 'pen', 1, 100);
      return { close, svg, x: screen.getByRole('button', { name: 'Fechar' }) };
    };
    const full = () => Promise.reject(new Error('cheio'));

    it('pergunta com dois botões, e só fecha quando a pessoa escolhe', async () => {
      const save = vi.spyOn(notesRepo, 'saveDaySheet').mockImplementation(full);
      const { close, x } = await open();
      fireEvent.click(x);
      expect(await screen.findByText('Fechar assim perde o desenho de agora.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      fireEvent.click(await screen.findByRole('button', { name: 'Fechar sem salvar' }));
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('falhou, depois guardou: a próxima falha pergunta de novo', async () => {
      const real = notesRepo.saveDaySheet;
      const save = vi.spyOn(notesRepo, 'saveDaySheet').mockImplementationOnce(full);
      const { close, svg, x } = await open();
      fireEvent.click(x);
      const ask = await screen.findByRole('dialog', { name: 'Não deu para salvar' });
      fireEvent.click(within(ask).getByRole('button', { name: 'Fechar' }));
      // Continua desenhando, e agora guarda.
      save.mockImplementation(real);
      line(svg, 'pen', 2, 300);
      await waitFor(async () => expect(await real(todayKey(), '', []).then(() => 1)).toBe(1));
      await wait(1100);
      save.mockImplementation(full);
      line(svg, 'pen', 3, 500);
      fireEvent.click(x);
      await screen.findByRole('dialog', { name: 'Não deu para salvar' });
      expect(close).not.toHaveBeenCalled();
    });

    it('dois toques rápidos, e Esc, esperam o resultado', async () => {
      vi.spyOn(notesRepo, 'saveDaySheet').mockImplementation(() => new Promise((_, no) => setTimeout(() => no(new Error('cheio')), 150)));
      const { close, x } = await open();
      fireEvent.click(x);
      fireEvent.click(x);
      fireEvent.keyDown(document, { key: 'Escape' });
      await screen.findByRole('dialog', { name: 'Não deu para salvar' });
      expect(close).not.toHaveBeenCalled();
    });
  });
});

describe('Hoje e a semana', () => {
  it('"Desfazer" do foco largado não toma o lugar do foco novo', async () => {
    const book = await createTask({ ...emptyTaskInput(), title: 'Ler o livro', dueDate: todayKey() });
    const desk = await createTask({ ...emptyTaskInput(), title: 'Arrumar a mesa', dueDate: todayKey() });
    location.hash = '#/';
    render(<App />);
    const begin = async (id: string) => {
      await go(`#/?go=task:${id}`);
      const card = await waitFor(() => {
        const el = document.querySelector<HTMLElement>(`[data-stop="task:${id}"]`);
        if (!el) throw new Error('sem parada');
        return el;
      }, { timeout: 15_000 });
      fireEvent.click(await within(card).findByRole('button', { name: /^Começar/ }));
      await screen.findByText('Sair sem contar');
    };
    await begin(book.id);
    await waitFor(() => expect(readActive()?.stop.title).toBe('Ler o livro'));
    fireEvent.click(screen.getByText('Sair sem contar'));
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    await begin(desk.id);
    await waitFor(() => expect(readActive()?.stop.title).toBe('Arrumar a mesa'));
    fireEvent.click(undo);
    expect(await screen.findByText('Já tem outro foco correndo.')).toBeTruthy();
    expect(readActive()?.stop.title).toBe('Arrumar a mesa');
  }, LONG);

  it('chegar com uma parada abre o dia, mesmo depois de olhar a semana', async () => {
    const task = await createTask({ ...emptyTaskInput(), title: 'Ler o livro', dueDate: todayKey() });
    location.hash = '#/';
    render(<App />);
    const tabs = () => screen.findAllByRole('tab', {}, { timeout: 15_000 });
    const picked = async () => (await tabs()).findIndex((x) => x.getAttribute('aria-selected') === 'true');
    fireEvent.click((await tabs())[1]!);
    expect(await picked()).toBe(1);
    await go('#/tasks');
    await go(`#/?go=task:${task.id}`);
    await waitFor(async () => expect(await picked()).toBe(0));
  }, LONG);

  it('"Semana fechada!": a seta volta um passo', async () => {
    location.hash = '#/week';
    render(<App />);
    const next = async () => fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }, { timeout: 15_000 }));
    await next();
    await screen.findByLabelText('Quer contar algo?');
    await next();
    await screen.findByRole('progressbar', { name: /3/ });
    await next();
    const bar = () => Number(screen.getByRole('progressbar', { name: /de 5/ }).getAttribute('aria-valuenow'));
    await waitFor(() => expect(bar()).toBe(4));
    fireEvent.click(screen.getAllByRole('button').find((b) => /Fechar a semana|Fechar semana|Terminar|Pronto/i.test(b.textContent ?? ''))!);
    await waitFor(() => expect(bar()).toBe(5));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await waitFor(() => expect(bar()).toBe(4));
  }, LONG);
});

describe('fechar no meio de guardar', () => {
  const plus = async () => {
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 15_000 }))[0]!);
    return (await screen.findByRole('dialog')).querySelector('textarea')!;
  };
  const shut = async () => {
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };
  const slow = (result: () => Promise<never> | undefined) => {
    const real = dayTalkRepo.savePlan;
    let free!: () => void;
    const gate = new Promise<void>((ok) => (free = ok));
    const spy = vi.spyOn(dayTalkRepo, 'savePlan').mockImplementation(async (...a) => {
      await gate;
      await result();
      return real(...a);
    });
    return { free, spy };
  };

  it('o "+" não devolve o que já entrou', async () => {
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.change(await plus(), { target: { value: 'comprar pão amanhã às 8' } });
    const { free, spy } = slow(() => undefined);
    fireEvent.click(await screen.findByRole('button', { name: 'Colocar na rota' }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await shut();
    free();
    await waitFor(async () => expect((await getDb().tasks.count()) + (await getDb().events.count())).toBe(1));
    await wait(50);
    expect((await plus()).value).toBe('');
  }, LONG);

  it('o "+" devolve o que não entrou', async () => {
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.change(await plus(), { target: { value: 'comprar pão amanhã às 8' } });
    const { free, spy } = slow(() => Promise.reject(new Error('cheio')));
    fireEvent.click(await screen.findByRole('button', { name: 'Colocar na rota' }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    await shut();
    free();
    await wait(100);
    expect((await plus()).value).toMatch(/comprar pão/i);
  }, LONG);

  it('"Montar o dia" também não', async () => {
    await createTask({ ...emptyTaskInput(), title: 'Ler o livro', dueDate: todayKey() });
    const real = knownDayRepo.saveKnown;
    let free!: () => void;
    const gate = new Promise<void>((ok) => (free = ok));
    const spy = vi.spyOn(knownDayRepo, 'saveKnown').mockImplementation(async (...a) => (await gate, real(...a)));
    const { PlanSheet } = await import('@/features/today/PlanSheet');
    const sheet = () => <PlanSheet date={addDays(todayKey(), 1)} today={todayKey()} titleOf={(s) => s.title} onClose={() => undefined} />;
    const first = within1(sheet());
    const box = async () => within(await screen.findByRole('dialog', { name: 'O que você já sabe?' })).findByRole<HTMLTextAreaElement>('textbox');
    fireEvent.change(await box(), { target: { value: 'dentista às 15h' } });
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Montar o dia' }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    fireEvent.keyDown(dialog, { key: 'Escape' });
    first.unmount();
    free();
    await waitFor(async () => expect(await getDb().events.count()).toBe(1));
    within1(sheet());
    expect((await box()).value).toBe('');
  }, LONG);
});

it('falha de gravação em lote também é do banco', async () => {
  await getDb().tasks.add({ id: 'x' } as never);
  const bulk = await getDb().tasks.bulkAdd([{ id: 'x' }] as never).catch((e: unknown) => e);
  const modify = new Dexie.ModifyError('q', [], 0, []);
  expect([bulk, modify].map(isStorageError)).toEqual([true, true]);
});

it.each(['abrir', 'começar'])('microfone: se o gravador falhar ao %s, ele desliga', async (when) => {
  const stop = vi.fn();
  vi.stubGlobal('MediaRecorder', class {
    constructor() {
      if (when === 'abrir') throw new DOMException('', 'NotSupportedError');
    }
    start() {
      throw new DOMException('', 'NotSupportedError');
    }
  });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) } });
  const h = renderHook(() => useAudioRecorder(async () => undefined));
  await act(() => h.result.current.start().catch(() => undefined));
  expect(stop).toHaveBeenCalled();
  expect(h.result.current.recording).toBeFalsy();
  vi.unstubAllGlobals();
});

describe('dinheiro digitado', () => {
  it('limite do mês: entende mil, centavos e recomeço', async () => {
    const saved = vi.fn();
    within1(<DayBudgetCard cats={[]} entries={[]} today={todayKey()} limit={1234.5} currency="BRL" onLimit={saved} />);
    const open = async () => {
      fireEvent.click((await screen.findAllByRole('button'))[0]!);
      return (await screen.findByRole('dialog')).querySelector('input')!;
    };
    const keep = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect((await open()).value).toBe('1234,5');
    keep();
    for (const typed of ['1.500', '1.500,50', '0,5', '1500']) {
      const box = await open();
      fireEvent.change(box, { target: { value: '' } });
      fireEvent.change(box, { target: { value: typed } });
      keep();
    }
    expect(saved.mock.calls.map((c) => c[0])).toEqual([1234.5, 1500, 1500.5, 0.5, 1500]);
  });

  it('abrir uma compra e salvar sem mexer não muda os números; valor atual com mil entra certo', async () => {
    const asset = await createAsset({ ...emptyAssetInput(), name: 'Tesouro' });
    const tx = await saveTransaction(null, { assetId: asset.id, date: todayKey(), type: 'buy', quantity: 1.234, price: 1234.5, fees: 0, amount: 0, source: 'manual', note: '' }, todayKey());
    const done = vi.fn();
    const a = within1(<TxDialog asset={asset} tx={tx} onClose={done} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(await getDb().finTransactions.get(tx.id)).toMatchObject({ quantity: 1.234, price: 1234.5 });
    a.unmount();
    within1(<QuoteDialog asset={asset} onClose={done} />);
    const box = (await screen.findByRole('dialog')).querySelector('input[inputmode="decimal"]')!;
    for (const b of screen.getByRole('dialog').querySelectorAll('input:not([type=date])')) fireEvent.change(b, { target: { value: b === box ? '1.500' : 'extrato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(async () => expect((await getDb().finQuotes.toArray()).map((q) => q.price)).toEqual([1500]));
  }, LONG);
});

it('chefão de dezembro: no dia 29 o golpe ainda é nele, no ano dele', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 29, 12) });
  const boss: Boss = { name: 'O Rolo', art: 'reel', life: 9, rule: '', hits: ['2026-12-28'] };
  await changeMyYear(2026, (y) => ({ ...y, bosses: { '12': boss } }));
  await changeMyYear(2027, (y) => ({ ...y, bosses: { '01': { ...boss, name: 'A Preguiça', hits: [] } } }));
  const hits = async () => [(await loadMyYear(2026)).bosses['12']!.hits, (await loadMyYear(2027)).bosses['01']!.hits];
  location.hash = '#/my-year';
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Hoje eu consegui' }, { timeout: 15_000 }));
  await waitFor(async () => expect(await hits()).toEqual([['2026-12-28', '2026-12-29'], []]));
  await go('#/');
  fireEvent.click(await screen.findByRole('button', { name: 'Tirar o golpe de hoje' }, { timeout: 15_000 }));
  await waitFor(async () => expect(await hits()).toEqual([['2026-12-28'], []]));
}, LONG);

it('Insights: no fim do mês, o pedaço do mês passado não entra neste', () => {
  const march = { from: '2026-03-01', to: '2026-03-31' };
  expect(pieceBefore(march, '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  expect(pieceBefore(march, '2026-03-10')).toEqual({ from: '2026-02-01', to: '2026-02-10' });
  expect(pieceBefore(march, '2026-04-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
});

describe('o que estava escolhido sumiu', () => {
  it('tarefas: a lista apagada em outro aparelho não deixa a tela vazia', async () => {
    const list = await tasksRepo.createList('Casa', '#2457A8');
    await createTask({ ...emptyTaskInput(), title: 'Lavar a louça', listId: list.id, dueDate: todayKey() });
    await createTask({ ...emptyTaskInput(), title: 'Comprar caderno', dueDate: todayKey() });
    location.hash = '#/tasks';
    render(<App />);
    await screen.findByText('Comprar caderno', {}, { timeout: 15_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Organizar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Casa' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Comprar caderno')).toBeNull());
    await act(async () => void (await getDb().taskLists.delete(list.id)));
    expect(await screen.findByText('Comprar caderno')).toBeTruthy();
    expect(screen.getByText('Lavar a louça')).toBeTruthy();
  }, LONG);

  it('notas: o caderno apagado também, mesmo com a escolha lembrada entre visitas', async () => {
    const book = await notesRepo.createNotebook('Química', '#2457A8');
    await notesRepo.createNote({ ...notesRepo.emptyNoteInput(), title: 'Ligações', notebookId: book.id });
    const loose = await notesRepo.createNote({ ...notesRepo.emptyNoteInput(), title: 'Receita' });
    location.hash = '#/notes';
    render(<App />);
    await screen.findByText('Receita', {}, { timeout: 15_000 });
    fireEvent.click(screen.getAllByRole('button', { name: /Química/ })[0]!);
    await waitFor(() => expect(screen.queryByText('Receita')).toBeNull());
    await go(`#/notes/${loose.id}`);
    await act(async () => void (await getDb().notebooks.delete(book.id)));
    await go('#/notes');
    expect(await screen.findByText('Receita')).toBeTruthy();
    expect(screen.getByText('Ligações')).toBeTruthy();
  }, LONG);
});

describe('dois toques enquanto guarda valem um', () => {
  /** A gravação espera a fila do banco, como durante uma sincronização. */
  const queue = () => {
    let free!: () => void;
    const gate = new Promise<void>((ok) => (free = ok));
    return { free: () => act(async () => (free(), void (await new Promise((r) => setTimeout(r, 250))))), slow: <A extends unknown[], R>(real: (...a: A) => Promise<R>) => async (...a: A) => (await gate, real(...a)) };
  };

  it('tarefa pelo formulário', async () => {
    const { free, slow } = queue();
    const real = tasksRepo.createTask;
    const spy = vi.spyOn(tasksRepo, 'createTask').mockImplementation(slow(real));
    const { TaskEditorProvider, useTaskEditor } = await import('@/features/tasks/TaskEditor');
    const Open = () => {
      const e = useTaskEditor();
      return <button onClick={() => e.newTask()}>abrir</button>;
    };
    const { MemoryRouter } = await import('react-router-dom');
    const { FocusProvider } = await import('@/features/focus/FocusProvider');
    within1(<MemoryRouter><FocusProvider><TaskEditorProvider><Open /></TaskEditorProvider></FocusProvider></MemoryRouter>);
    fireEvent.click(await screen.findByText('abrir'));
    const d = await screen.findByRole('dialog');
    const title = d.querySelector('#task-title')!;
    fireEvent.change(title, { target: { value: 'Comprar caderno' } });
    const save = () => within(d).getByRole<HTMLButtonElement>('button', { name: /Criar/ });
    fireEvent.click(save());
    fireEvent.keyDown(title, { key: 'Enter' });
    fireEvent.click(save());
    expect([spy.mock.calls.length, save().disabled, save().getAttribute('aria-busy')]).toEqual([1, true, 'true']);
    await free();
    expect(await getDb().tasks.count()).toBe(1);
  }, LONG);

  it('tarefa mensal: "Feito" duas vezes não pula um mês', async () => {
    const task = await createTask({ ...emptyTaskInput(), title: 'Pagar a conta', dueDate: todayKey(), recurrence: { freq: 'monthly', interval: 1, weekdays: [], pauses: [], exceptions: [], until: null } as never });
    const { free, slow } = queue();
    const real = tasksRepo.toggleDone;
    const spy = vi.spyOn(tasksRepo, 'toggleDone').mockImplementation(slow(real));
    location.hash = '#/tasks';
    render(<App />);
    const mark = () => screen.getByRole('button', { name: 'Concluir: Pagar a conta' });
    await screen.findByText('Pagar a conta', {}, { timeout: 15_000 });
    fireEvent.click(mark());
    fireEvent.click(mark());
    expect([spy.mock.calls.length, mark().getAttribute('aria-busy')]).toEqual([1, 'true']);
    await free();
    const days = (Date.parse((await getDb().tasks.get(task.id))!.dueDate!) - Date.parse(todayKey())) / 86_400_000;
    expect(days).toBeGreaterThan(27);
    expect(days).toBeLessThan(33);
    expect(mark().getAttribute('aria-busy')).toBeNull();
  }, LONG);

  it('compromisso pelo formulário', async () => {
    const { free, slow } = queue();
    const real = eventsRepo.createEvent;
    const spy = vi.spyOn(eventsRepo, 'createEvent').mockImplementation(slow(real));
    location.hash = '#/calendar';
    render(<App />);
    fireEvent.click((await screen.findAllByRole('button', { name: /Novo compromisso|Novo evento|Criar evento/ }, { timeout: 15_000 }))[0]!);
    const d = await screen.findByRole('dialog');
    fireEvent.change(d.querySelector('input')!, { target: { value: 'Dentista' } });
    const save = () => within(d).getByRole<HTMLButtonElement>('button', { name: /^Criar/ });
    fireEvent.click(save());
    fireEvent.click(save());
    expect([spy.mock.calls.length, save().disabled]).toEqual([1, true]);
    await free();
    expect(await getDb().events.count()).toBe(1);
  }, LONG);

  it('no Hoje, "Já fiz" na parada', async () => {
    const task = await createTask({ ...emptyTaskInput(), title: 'Ler o livro', dueDate: todayKey() });
    const { free, slow } = queue();
    const real = routeRepo.completeStop;
    const spy = vi.spyOn(routeRepo, 'completeStop').mockImplementation(slow(real));
    location.hash = '#/';
    render(<App />);
    await go(`#/?go=task:${task.id}`);
    const done = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Concluir: Ler o livro' });
    await waitFor(done, { timeout: 15_000 });
    fireEvent.click(done());
    fireEvent.click(done());
    expect([spy.mock.calls.length, done().disabled]).toEqual([1, true]);
    await free();
    expect((await getDb().tasks.get(task.id))!.completedAt).toBeTruthy();
  }, LONG);

  it('"Colocar na rota" no "+"', async () => {
    const { free, slow } = queue();
    const real = dayTalkRepo.savePlan;
    const spy = vi.spyOn(dayTalkRepo, 'savePlan').mockImplementation(slow(real));
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 15_000 }))[0]!);
    fireEvent.change((await screen.findByRole('dialog')).querySelector('textarea')!, { target: { value: 'comprar pão amanhã' } });
    const put = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Colocar na rota' });
    await waitFor(put);
    fireEvent.click(put());
    fireEvent.click(put());
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(put().disabled).toBe(true);
    await free();
    expect(await getDb().tasks.count()).toBe(1);
  }, LONG);
});
