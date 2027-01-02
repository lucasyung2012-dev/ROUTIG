import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { App } from '@/App';
import { isStorageError } from '@/app/SaveErrors';
import { SettingsProvider } from '@/app/SettingsProvider';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createNote, emptyNoteInput } from '@/data/notesRepo';
import * as notesRepo from '@/data/notesRepo';
import { loadSettings, saveSettings } from '@/data/settingsRepo';
import { createTask } from '@/data/tasksRepo';
import { createGoal } from '@/data/goalsRepo';
import { loadActiveTimer } from '@/data/focusRepo';
import { emptyGoalInput } from '@/domain/goals';
import { emptyTaskInput } from '@/domain/tasks';
import { addDays, todayKey } from '@/domain/dates';
import { FocusProvider, useFocus } from '@/features/focus/FocusProvider';
import { useAudioRecorder } from '@/features/inbox/useAudioRecorder';
import { DrawingBlock } from '@/features/notes/DrawingBlock';
import { LessonPlayer } from '@/features/study/LessonPlayer';
import { PaperScreen } from '@/features/today/DayPaper';
import type { Stroke } from '@/domain/notes';
import { Input } from '@/ui/Field';
import { forgetPen } from '@/ui/penSeen';
import { ToastProvider, useToast } from '@/ui/toast';

const LONG = 20_000;
type ToastApi = ReturnType<typeof useToast>;
type FocusApi = ReturnType<typeof useFocus>;
beforeEach(async () => {
  localStorage.clear();
  forgetPen();
  setDbForTests(new RoutigDB(`t-fix-${Math.random()}`));
  const s = await loadSettings();
  await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
});
const go = async (hash: string) => {
  await act(async () => {
    location.hash = hash;
    await new Promise((r) => setTimeout(r, 20));
  });
};

describe('números', () => {
  it('aceita 0,5 digitado aos poucos e não troca o que está sendo escrito', () => {
    function Box() {
      const [v, setV] = useState(0);
      return (
        <>
          <Input aria-label="n" type="number" step="any" value={v || ''} onChange={(e) => setV(Number(e.target.value) || 0)} />
          <output>{v}</output>
        </>
      );
    }
    render(<Box />);
    const n = screen.getByLabelText<HTMLInputElement>('n');
    n.focus();
    for (const value of ['0', '0.', '0.5']) fireEvent.change(n, { target: { value } });
    fireEvent.blur(n);
    expect([n.value, screen.getByRole('status').textContent]).toEqual(['0.5', '0.5']);
  });
});

describe('recado na tela', () => {
  it('"Nova versão" continua lá quando chega outro', () => {
    let api!: ToastApi;
    const Take = () => ((api = useToast()), null);
    render(
      <SettingsProvider>
        <ToastProvider closeLabel="Fechar recado">
          <Take />
        </ToastProvider>
      </SettingsProvider>,
    );
    return waitFor(() => expect(api).toBeTruthy()).then(() => {
      act(() => api.show('Nova versão', 'info', { label: 'Atualizar', run: () => undefined }, { persistent: true }));
      act(() => api.show('Tarefa criada.'));
      act(() => api.show('Hábito criado.'));
      expect(screen.getByText('Nova versão')).toBeTruthy();
      expect(screen.getByText('Hábito criado.')).toBeTruthy();
      expect(screen.queryByText('Tarefa criada.')).toBeNull();
      // O mesmo recado não aparece duas vezes.
      act(() => api.show('Nova versão', 'info', undefined, { persistent: true }));
      expect(screen.getAllByText('Nova versão')).toHaveLength(1);
    });
  });

  it('falha do banco é reconhecida; rede, microfone e compartilhar cancelado não', async () => {
    const real = await getDb().tasks.add({ id: 'x' } as never).then(() => getDb().tasks.add({ id: 'x' } as never)).catch((e: unknown) => e);
    expect(isStorageError(real)).toBe(true);
    expect(isStorageError(new DOMException('cheio', 'QuotaExceededError'))).toBe(true);
    for (const e of [new TypeError('fetch'), new DOMException('', 'AbortError'), new DOMException('', 'NotFoundError'), new SyntaxError('x'), undefined, 'x']) expect(isStorageError(e)).toBe(false);
  });

  it('gravação que falha sem ninguém tratar vira um recado só', async () => {
    location.hash = '#/help';
    render(<App />);
    await screen.findAllByRole('navigation', {}, { timeout: 8000 });
    const fail = (reason: unknown) => act(() => void window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason })));
    fail(new TypeError('rede'));
    expect(screen.queryByText(/Não deu para salvar/)).toBeNull();
    for (let i = 0; i < 5; i++) fail(new DOMException('cheio', 'QuotaExceededError'));
    expect(screen.getAllByText(/Não deu para salvar/)).toHaveLength(1);
  }, LONG);
});

describe('o que a pessoa fez continua lá', () => {
  it('notas: a busca fica depois de abrir uma nota e voltar, e some ao sair das notas', async () => {
    const a = await createNote({ ...emptyNoteInput(), title: 'Receita de bolo' });
    await createNote({ ...emptyNoteInput(), title: 'Prova de história' });
    location.hash = '#/notes';
    render(<App />);
    const box = () => screen.findByLabelText<HTMLInputElement>('Buscar nas notas', {}, { timeout: 8000 });
    fireEvent.change(await box(), { target: { value: 'bolo' } });
    await go(`#/notes/${a.id}`);
    await screen.findByDisplayValue('Receita de bolo');
    await go('#/notes');
    expect((await box()).value).toBe('bolo');
    await go('#/tasks');
    await waitFor(() => expect(screen.queryByLabelText('Buscar nas notas')).toBeNull());
    await go('#/notes');
    expect((await box()).value).toBe('');
  }, LONG);

  it('nota antiga esvaziada fica; nota nova sem nada some', async () => {
    const old = await createNote({ ...emptyNoteInput(), title: 'Ideias' });
    await getDb().notes.update(old.id, { createdAt: '2026-01-01T10:00:00.000Z' });
    location.hash = `#/notes/${old.id}`;
    render(<App />);
    fireEvent.change(await screen.findByDisplayValue('Ideias', {}, { timeout: 8000 }), { target: { value: '' } });
    const fresh = await createNote(emptyNoteInput());
    await go(`#/notes/${fresh.id}`);
    await waitFor(async () => expect((await getDb().notes.get(old.id))?.title).toBe(''));
    await waitFor(() => expect(screen.queryByDisplayValue('Ideias')).toBeNull());
    await act(() => new Promise((r) => setTimeout(r, 300)));
    await go('#/notes');
    await waitFor(async () => expect((await getDb().notes.get(fresh.id))?.deletedAt).toBeTruthy());
    expect((await getDb().notes.get(old.id))?.deletedAt).toBeNull();
  }, LONG);

  it('tarefa com o nome apagado guarda o resto com o nome de antes', async () => {
    const task = await createTask({ ...emptyTaskInput(), title: 'Comprar caderno', dueDate: todayKey() });
    location.hash = '#/tasks';
    render(<App />);
    fireEvent.click((await screen.findAllByText('Comprar caderno', {}, { timeout: 8000 }))[0]!);
    const dialog = await screen.findByRole('dialog');
    const title = await waitFor(() => screen.getAllByDisplayValue('Comprar caderno').find((x) => dialog.contains(x))!);
    fireEvent.change(title, { target: { value: '' } });
    fireEvent.change(dialog.querySelector('input[type="date"]')!, { target: { value: addDays(todayKey(), 3) } });
    await waitFor(async () => expect(await getDb().tasks.get(task.id)).toMatchObject({ title: 'Comprar caderno', dueDate: addDays(todayKey(), 3) }), { timeout: 4000 });
  }, LONG);

  it('fechamento da semana: sair no meio e voltar não perde a resposta', async () => {
    location.hash = '#/week';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }, { timeout: 8000 }));
    fireEvent.change(await screen.findByLabelText('Quer contar algo?'), { target: { value: 'Semana de provas' } });
    await go('#/tasks');
    await waitFor(() => expect(screen.queryByLabelText('Quer contar algo?')).toBeNull());
    await go('#/week');
    expect(await screen.findByLabelText<HTMLTextAreaElement>('Quer contar algo?')).toHaveValue('Semana de provas');
  }, LONG);

  it('voltar pelo botão de voltar mantém o lugar da lista; abrir começa do topo', async () => {
    const g = await createGoal({ ...emptyGoalInput(), name: 'Tocar violão' });
    location.hash = '#/goals';
    render(<App />);
    await screen.findAllByText('Tocar violão', {}, { timeout: 8000 });
    const main = document.getElementById('main')!;
    main.scrollTo = ((o: { top: number }) => void (main.scrollTop = o.top)) as never;
    main.scrollTop = 640;
    fireEvent.scroll(main);
    fireEvent.click(document.querySelector(`main a[href="#/goals/${g.id}"]`)!);
    const back = await waitFor(() => {
      const a = [...document.querySelectorAll('main a[href="#/goals"]')][0];
      if (!a) throw new Error('sem voltar');
      return a;
    });
    expect(main.scrollTop).toBe(0);
    fireEvent.click(back);
    await waitFor(() => expect(location.hash).toBe('#/goals'));
    await waitFor(() => expect(main.scrollTop).toBe(640));
  }, LONG);

  it('foco: "Sair sem contar" pode ser desfeito', async () => {
    let api!: FocusApi;
    const Take = () => ((api = useFocus()), null);
    render(
      <SettingsProvider>
        <ToastProvider closeLabel="Fechar recado">
          <FocusProvider>
            <Take />
          </FocusProvider>
        </ToastProvider>
      </SettingsProvider>,
    );
    await waitFor(() => expect(api?.ready).toBe(true));
    act(() => void api.start({ mode: '25-5', kind: 'work', taskId: null, ref: null, environment: 'none', sound: 'none' } as never));
    await waitFor(() => expect(api.timer).toBeTruthy());
    const was = api.timer!;
    act(() => api.discard());
    await waitFor(async () => expect(await loadActiveTimer()).toBeNull());
    act(() => void expect(api.restore(was)).toBe(true));
    // Com um foco no lugar, o antigo não entra.
    act(() => void expect(api.restore({ ...was, startedAt: '2020-01-01T10:00:00.000Z' })).toBe(false));
    await waitFor(async () => expect(await loadActiveTimer()).toMatchObject({ startedAt: was.startedAt }));
  });

  it('o "+" devolve o que foi escrito quando fecha sem guardar', async () => {
    location.hash = '#/tasks';
    render(<App />);
    const open = async () => fireEvent.click((await screen.findAllByRole('button', { name: 'Adicionar' }, { timeout: 8000 }))[0]!);
    await open();
    const dialog = await screen.findByRole('dialog');
    const box = () => screen.findByRole('dialog').then((d) => d.querySelector('textarea')!);
    fireEvent.change(await box(), { target: { value: 'comprar pão amanhã às 8' } });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open();
    expect((await box()).value).toBe('comprar pão amanhã às 8');
  }, LONG);
});

describe('caneta', () => {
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
  const open = async () => {
    render(
      <SettingsProvider>
        <ToastProvider closeLabel="Fechar recado">
          <Board />
        </ToastProvider>
      </SettingsProvider>,
    );
    return screen.findByRole('img', { name: /./ });
  };

  it('sem caneta o dedo risca; a caneta cancela a mão apoiada e daí em diante só ela risca', async () => {
    const svg = await open();
    line(svg, 'touch', 1, 100);
    expect(strokes).toHaveLength(1);
    on(svg, 'pointerdown', 'touch', 2, 300);
    on(svg, 'pointermove', 'touch', 2, 320);
    line(svg, 'pen', 3, 500);
    on(svg, 'pointerup', 'touch', 2, 320);
    expect(strokes).toHaveLength(2);
    expect(strokes[1]!.points[0]![0]).toBe(500);
    line(svg, 'touch', 4, 200);
    expect(strokes).toHaveLength(2);
  });

  it('o desfazer da nota vale também na tela cheia', async () => {
    const svg = await open();
    line(svg, 'mouse', 1, 100);
    expect(strokes).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Desenhar em tela cheia' }));
    const undo = (await screen.findAllByRole('button', { name: 'Desfazer' })).find((b) => !(b as HTMLButtonElement).disabled)!;
    fireEvent.click(undo);
    expect(strokes).toHaveLength(0);
  });

  it('folha do dia: se não guardar, o desenho continua por guardar e a próxima vez guarda', async () => {
    const close = vi.fn();
    const save = vi.spyOn(notesRepo, 'saveDaySheet').mockRejectedValueOnce(new Error('cheio'));
    render(
      <SettingsProvider>
        <ToastProvider closeLabel="Fechar recado">
          <PaperScreen date={todayKey()} onClose={close} />
        </ToastProvider>
      </SettingsProvider>,
    );
    const svg = await waitFor(() => {
      const el = document.querySelector('svg[viewBox^="0 0 1000"]');
      if (!el) throw new Error('sem folha');
      return el;
    });
    line(svg, 'pen', 1, 100);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(await screen.findByText(/Não deu para salvar/)).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(save).toHaveBeenCalledTimes(2);
    expect(await notesRepo.loadDaySheet(todayKey())).toHaveLength(1);
  });
});

it('microfone: sair enquanto o aparelho pede a permissão não deixa ele ligado', async () => {
  const stop = vi.fn();
  let allow!: () => void;
  vi.stubGlobal('MediaRecorder', class {});
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise((ok) => (allow = () => ok({ getTracks: () => [{ stop }] }))) } });
  const h = renderHook(() => useAudioRecorder(async () => undefined));
  const asked = h.result.current.start();
  h.unmount();
  allow();
  await asked;
  expect(stop).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

it('lição: se não guardar no fim, diz e deixa tentar de novo', async () => {
  const done = vi.fn().mockRejectedValueOnce(new Error('cheio')).mockResolvedValue(undefined);
  render(
    <SettingsProvider>
      <ToastProvider closeLabel="Fechar recado">
        <LessonPlayer title="Frações" color="#123456" asks={[{ id: 'a', kind: 'choice', q: 'Metade de 4?', options: ['2', '3'], answer: 0, why: 'É 2.' } as never]} after={() => 'Boa!'} onDone={done} onClose={() => undefined} />
      </ToastProvider>
    </SettingsProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /2/ }));
  const next = await screen.findByRole('button', { name: 'Continuar' });
  fireEvent.click(next);
  expect(await screen.findByText(/Não deu para salvar/)).toBeTruthy();
  fireEvent.click(next);
  expect(await screen.findByText('Boa!')).toBeTruthy();
  expect(done).toHaveBeenCalledTimes(2);
});
