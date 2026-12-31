import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { RoutigDB, setDbForTests } from '@/data/db';
import { changeMyYear, loadMyYear } from '@/data/myYearRepo';
import { saveSettings } from '@/data/settingsRepo';
import { todayKey } from '@/domain/dates';
import { ALL, buildFont, glyphsOf, ready, thin, type Letters } from '@/domain/myLetter';
import { bossMonth, fightOf, keepDone, readYearText, unlink, yearFor, type Boss } from '@/domain/myYear';
import { defaultSettings } from '@/domain/settings';

const boss = (over: Partial<Boss> = {}): Boss => ({ name: 'O Rolo', art: 'reel', life: 3, rule: '', hits: [], ...over });

describe('Meu ano: as contas', () => {
  it('no fim de dezembro já é o ano que vem, e o chefão é o de janeiro', () => {
    expect([yearFor('2026-12-25'), yearFor('2026-12-31'), yearFor('2027-01-01')]).toEqual([2026, 2027, 2027]);
    expect([bossMonth(2027, '2026-12-31'), bossMonth(2027, '2027-03-02')]).toEqual(['01', '03']);
    expect(fightOf(boss(), '2027-01', '2026-12-31', []).startsIn).toBe(1);
  });
  it('cada dia tira 1 só, dentro do mês, à mão ou pelo que foi feito', () => {
    const done = [{ date: '2027-01-02', title: 'Violão' }, { date: '2027-01-02', title: 'Violão de novo' }, { date: '2026-12-30', title: 'Violão' }];
    const f = fightOf(boss({ auto: 'violao', hits: ['2027-01-02', '2027-01-03'] }), '2027-01', '2027-01-03', done);
    expect(f).toMatchObject({ left: 1, hitToday: true, autoToday: false, won: false, lastDay: '2027-01-31' });
    expect(fightOf(boss({ life: 1, hits: ['2027-01-03'] }), '2027-01', '2027-01-10', []).won).toBe(true);
    expect(fightOf(boss({ hits: ['2027-01-03'] }), '2027-02', '2027-02-01', []).left).toBe(3);
  });
  it('mudar os passos não perde o que já foi feito', () => {
    expect(keepDone([{ text: 'Ver o prazo', done: '2027-01-02' }], [{ text: 'ver o prazo' }, { text: 'Outro' }])).toEqual([{ text: 'ver o prazo', done: '2027-01-02' }, { text: 'Outro' }]);
  });
  it('o iPhone cola como link, cheio de %20: vira texto de novo', () => {
    const text = 'Vencer: chegar bem\nMontar: Meu semestre\n- Disciplina: começar na hora, mesmo sem vontade\n- Responsabilidade: o que passa a ser só meu';
    expect(unlink(encodeURI(text))).toBe(text);
    expect(readYearText(encodeURI(text), 2027, '2026-12-31')).toEqual(readYearText(text, 2027, '2026-12-31'));
    expect(unlink('ser%20s%C3%B3%20m%C3')).toBe('ser só m');
    expect(unlink('100% de foco')).toBe('100% de foco');
  });
  it('lê o texto colado de uma vez', () => {
    const y = readYearText('Vencer: chegar bem\nChefão: O Rolo\nVida: 8\nGolpe: trocar por outra coisa\nMissão: Decidir\nDecisão: Mudar?\n- Ver o prazo\n• Falar em casa\nMontar: Semestre\n- Inglês: toda semana', 2027, '2026-12-31')!;
    expect(y).toMatchObject({ win: 'chegar bem', mission: 'Decidir', decisions: [{ title: 'Mudar?', steps: [{ text: 'Ver o prazo' }, { text: 'Falar em casa' }] }], build: { title: 'Semestre', items: [{ text: 'Inglês', note: 'toda semana' }] } });
    expect(y.bosses['01']).toMatchObject({ name: 'O Rolo', life: 8, rule: 'trocar por outra coisa' });
    expect(readYearText('oi, tudo bem?', 2027, '2026-12-31')).toBeNull();
  });
});

describe('Minha letra', () => {
  const letters: Letters = Object.fromEntries(ALL.map((c) => [c, [[200, 430, 500, 700], [500, 430, 200, 700]]]));
  it('monta uma fonte de verdade, com os acentos feitos do sinal', () => {
    const f = buildFont(letters);
    const v = new DataView(f.buffer);
    expect(v.getUint32(0)).toBe(0x00010000);
    let sum = 0;
    for (let i = 0; i < f.length; i += 4) sum = (sum + v.getUint32(i)) >>> 0;
    expect(sum).toBe(0xb1b0afba);
    const codes = glyphsOf(letters).map((g) => String.fromCodePoint(g.code));
    for (const c of 'áãôéíúçÁÕ') expect(codes).toContain(c);
  });
  it('só fica pronta com as 26 pequenas, e guarda poucos pontos', () => {
    expect(ready(letters)).toBe(true);
    expect(ready({ ...letters, q: [] })).toBe(false);
    expect(thin([0, 0, 1, 1, 2, 2, 100, 100])).toEqual([0, 0, 100, 100]);
  });
});

describe('Meu ano: a tela', () => {
  beforeEach(async () => {
    // Dia fixo: na virada do ano o chefão ainda não começou.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 2, 10, 15) });
    setDbForTests(new RoutigDB(`test-year-${Math.random().toString(36).slice(2)}`));
    localStorage.clear();
    const s = defaultSettings();
    await saveSettings({ ...s, onboarding: { ...s.onboarding, completed: true } });
  });
  afterEach(() => vi.useRealTimers());
  it('cola o texto, e um passo marcado fica guardado', async () => {
    window.location.hash = '#/my-year';
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Colar um texto pronto' }, { timeout: 8000 }));
    await user.click(screen.getByLabelText('Cole aqui'));
    await user.paste('Chefão: O Rolo\nDecisão: Mudar?\n- Ver o prazo');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await user.click(await screen.findByRole('button', { name: 'Ver o prazo' }));
    const year = yearFor(todayKey());
    await waitFor(async () => expect((await loadMyYear(year)).decisions[0]!.steps[0]!.done).toBe(todayKey()));
  });
  it('no Hoje, a faixa dá o golpe e desfaz', async () => {
    const T = todayKey();
    const year = yearFor(T);
    await changeMyYear(year, (y) => ({ ...y, bosses: { [bossMonth(year, T)]: boss() } }));
    window.location.hash = '#/';
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Hoje eu consegui' }, { timeout: 8000 }));
    await user.click(await screen.findByRole('button', { name: 'Tirar o golpe de hoje' }));
    await waitFor(async () => expect((await loadMyYear(year)).bosses[bossMonth(year, T)]!.hits).toEqual([]));
  });
});
