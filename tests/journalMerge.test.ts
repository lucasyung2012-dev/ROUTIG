import { describe, expect, it } from 'vitest';
import type { JournalDay, JournalLine } from '@/domain/journal';
import { mergeDays, stampParts } from '@/domain/journalMerge';
import type { Feel } from '@/domain/moods';

const T = (n: number) => new Date(Date.UTC(2026, 11, 10, 12, 0, n)).toISOString();
const line = (id: string, text = id, at: number | null = null): JournalLine => ({ id, text, icon: 'star', at, approx: false, minutes: 0 });
const feel = (id: string, at: number | null, mood: 'happy' | 'sad' = 'happy'): Feel => ({ id, at, moods: [mood], text: '' });
const day = (p: Partial<JournalDay> = {}): JournalDay => ({ id: 'jday-2026-12-10', date: '2026-12-10', mood: null, bed: null, wake: null, screen: null, phrase: '', photoId: null, createdAt: T(0), updatedAt: T(0), deletedAt: null, rev: 1, ...p });
/** Uma edição feita pelo app: marca as partes e soma a versão. */
const edit = (d: JournalDay, p: Partial<JournalDay>, n: number): JournalDay => stampParts(d, { ...d, ...p, rev: d.rev + 1, updatedAt: T(n) }, T(n));

describe('juntar a mesma folha de dois aparelhos', () => {
  it('linhas dos dois ficam, com hora no lugar certo; vazio nunca apaga cheio', () => {
    const a = day({ lines: [line('a', 'a', 600), line('b')], phrase: 'oi', rev: 5, updatedAt: T(1) });
    const b = day({ lines: [line('c', 'c', 500)], photoId: 'f', rev: 2, updatedAt: T(2) });
    const m = mergeDays(a, b);
    expect(m.lines!.map((l) => l.id)).toEqual(['c', 'a', 'b']);
    expect([m.phrase, m.photoId, m.rev, m.updatedAt]).toEqual(['oi', 'f', 6, T(2)]);
  });

  it('a mesma linha corrigida nos dois: vale a correção mais nova, mesmo que o resto da folha seja mais velho', () => {
    const base = day({ lines: [line('a')] });
    const a = edit(base, { lines: [line('a', 'do iPhone')] }, 10);
    const b = edit(edit(base, { lines: [line('a', 'do iPad')] }, 5), { phrase: 'depois' }, 20);
    for (const m of [mergeDays(a, b), mergeDays(b, a)]) expect([m.lines![0]!.text, m.phrase]).toEqual(['do iPhone', 'depois']);
  });

  it('linha apagada não volta, a não ser que tenha sido corrigida depois; desfazer traz de volta', () => {
    const base = day({ lines: [line('a'), line('b')] });
    const gone = edit(base, { lines: [line('a')] }, 10);
    expect(mergeDays(gone, edit(base, { phrase: 'x' }, 20)).lines!.map((l) => l.id)).toEqual(['a']);
    expect(mergeDays(gone, edit(base, { lines: [line('a'), line('b', 'nova')] }, 20)).lines!.map((l) => l.text)).toEqual(['a', 'nova']);
    expect(mergeDays(gone, edit(gone, { lines: base.lines }, 5)).lines!.map((l) => l.id)).toEqual(['a', 'b']);
  });

  it('o humor do dia acompanha o último humor dito, e some com ele', () => {
    const a = day({ feels: [feel('1', 500, 'sad')], mood: 1, rev: 3 });
    const b = day({ feels: [feel('2', 900)], mood: 4 });
    expect(mergeDays(a, b)).toMatchObject({ feels: [{ id: '1' }, { id: '2' }], mood: 4 });
    const none = edit(a, { feels: [], mood: null }, 9);
    expect(mergeDays(a, none)).toMatchObject({ feels: [], mood: null });
  });

  it('o outro aparelho numa versão antiga: o que ele escreve depois vale, e as linhas novas daqui ficam', () => {
    const base = edit(day(), { phrase: 'um', lines: [line('a')] }, 1);
    const here = edit(base, { lines: [line('a'), line('b')] }, 5);
    const old = { ...base, phrase: 'dois', rev: base.rev + 1, updatedAt: T(9) };
    expect(mergeDays(here, old)).toMatchObject({ phrase: 'dois', lines: [{ id: 'a' }, { id: 'b' }] });
  });

  it('folha apagada: vale a mudança mais nova, sem misturar', () => {
    const del = day({ deletedAt: T(5), rev: 3, updatedAt: T(5) });
    expect(mergeDays(day({ phrase: 'x', rev: 2 }), del)).toBe(del);
  });
});

describe('a ordem de juntar não muda nada (histórias sorteadas)', () => {
  const random = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  /** Edições quaisquer: escrever, corrigir, apagar, humor, frase e foto. Metade sem hora, como as folhas antigas. */
  function history(d: JournalDay, r: () => number, who: string): JournalDay {
    for (let i = 0, n = Math.floor(r() * 5); i < n; i++) {
      const at = 1 + Math.floor(r() * 50);
      const lines = d.lines ?? [];
      const some = lines[Math.floor(r() * lines.length)];
      const p: Partial<JournalDay> = [
        { lines: [...lines, line(`${who}${i}`, who, r() < 0.5 ? null : Math.floor(r() * 1000))] },
        some ? { lines: lines.map((l) => (l === some ? { ...l, text: `${who}-${at}` } : l)) } : {},
        some ? { lines: lines.filter((l) => l !== some) } : {},
        { phrase: r() < 0.3 ? '' : `${who}-${at}` },
        { feels: [...(d.feels ?? []), feel(`f${who}${i}`, 600 + at)], mood: 4 },
        { photoId: r() < 0.5 ? null : `p${who}${at}`, bed: Math.floor(r() * 1400) },
      ][Math.floor(r() * 6)]!;
      d = r() < 0.5 ? edit(d, p, at) : { ...d, ...p, rev: d.rev + 1, updatedAt: T(at) };
    }
    return d;
  }

  it('A com B é igual a B com A, e juntar de novo não muda', () => {
    for (let s = 1; s <= 400; s++) {
      const r = random(s);
      const base = history(day(), r, 'z');
      const [a, b] = [history(base, r, 'a'), history(base, r, 'b')];
      const ab = mergeDays(a, b);
      expect(mergeDays(b, a), `semente ${s}`).toEqual(ab);
      expect(mergeDays(ab, b), `semente ${s}`).toEqual(ab);
      expect(mergeDays(ab, a), `semente ${s}`).toEqual(ab);
      expect(mergeDays(a, a)).toBe(a);
    }
  });

  it('três aparelhos, em qualquer ordem, chegam na mesma folha e param de mudar', () => {
    for (let s = 1; s <= 300; s++) {
      const r = random(s * 7);
      const base = history(day(), r, 'z');
      const dev = ['a', 'b', 'c'].map((w) => history(base, r, w));
      for (let i = 0; i < 12; i++) {
        const [x, y] = [Math.floor(r() * 3), Math.floor(r() * 3)];
        dev[x] = mergeDays(dev[x]!, dev[y]!);
      }
      // Todos recebem de todos, como no aplicativo aberto.
      for (let round = 0; round < 3; round++) for (const x of [0, 1, 2]) for (const y of [0, 1, 2]) dev[x] = mergeDays(dev[x]!, dev[y]!);
      expect(dev[1], `semente ${s}`).toEqual(dev[0]);
      expect(dev[2], `semente ${s}`).toEqual(dev[0]);
      for (const y of [1, 2]) expect(mergeDays(dev[0]!, dev[y]!)).toBe(dev[0]);
    }
  });

  it('com hora em todas as partes, a folha final é a mesma por qualquer caminho', () => {
    for (let s = 1; s <= 200; s++) {
      const r = random(s * 13);
      const parts = (who: string) => {
        let d = day();
        for (let i = 0; i < 3; i++) d = edit(d, r() < 0.5 ? { phrase: `${who}${i}` } : { lines: [...(d.lines ?? []), line(`${who}${i}`)] }, 1 + Math.floor(r() * 1000));
        return d;
      };
      const [a, b, c] = [parts('a'), parts('b'), parts('c')];
      const view = (d: JournalDay) => [d.phrase, (d.lines ?? []).map((l) => l.id).sort()];
      expect(view(mergeDays(mergeDays(a, b), c))).toEqual(view(mergeDays(a, mergeDays(c, b))));
    }
  });
});
