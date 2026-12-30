import { describe, expect, it } from 'vitest';
import { discoveries } from '@/domain/discoveries';
import { episodes } from '@/domain/episodes';
import { everyday } from '@/domain/everyday';
import { findings, type JournalDay, type JournalSheet } from '@/domain/journal';

const sheet = (i: number, mood: number, titles: string[]): JournalSheet => ({
  date: `2026-12-${String(i + 1).padStart(2, '0')}`,
  entry: { mood, bed: null, wake: null, screen: null, phrase: '', photoId: null } as unknown as JournalDay,
  habits: [],
  things: titles.map((title) => ({ key: title, title, icon: 'star', done: true, time: '20:00', minutes: 0 })),
  count: 2,
});

describe('o que é de todo dia não vira descoberta', () => {
  it('reconhece o básico, do jeito que a pessoa fala', () => {
    for (const s of ['Tomei banho', 'tomar banho', 'Jantei', 'Almocei em casa', 'Escovei os dentes', 'Tomei banho e jantei', 'Tomei banho, escovei os dentes e me preparei pra dormir', 'Me preparei para dormir', 'Me preparar para dormir', 'Tomei café da manhã', 'Acordei', 'Fui dormir', 'Cheguei em casa', 'Beber água', 'Took a shower'])
      expect([s, everyday(s)]).toEqual([s, true]);
  });
  it('deixa o que conta uma história', () => {
    for (const s of ['Toquei violão', 'Jantei com a minha avó', 'Almocei no shopping', 'Jantar em família', 'Tomei açaí', 'Fui ao cinema e jantei', 'Arrumei o quarto', 'Arrumei a mochila', 'Fiquei no shopping', 'Treino', 'Li Hunger Games', 'Lavei a louça'])
      expect([s, everyday(s)]).toEqual([s, false]);
  });
  it('"Meu humor fica melhor nos dias com Tomei banho" não aparece mais, e o violão sim', () => {
    const days = Array.from({ length: 10 }, (_, i) => sheet(i, i % 2 ? 4 : 1, i % 2 ? ['Tomei banho', 'Jantei', 'Toquei violão'] : ['Treino']));
    expect(findings(days)).toEqual([{ kind: 'mood', thing: 'Toquei violão' }]);
    const only = days.map((d) => ({ ...d, things: d.things.filter((x) => x.title !== 'Toquei violão') }));
    expect(findings(only)).toEqual([]);
    expect(discoveries(only, (x) => x.title).filter((f) => 'thing' in f && f.thing !== 'Treino')).toEqual([]);
  });
  it('nem dá nome ao episódio da semana', () => {
    const h = ['2026-12-07', '2026-12-08', '2026-12-09'].map((date) => ({ date, title: 'Tomei banho' }));
    expect(episodes([...h, { date: '2026-12-08', title: 'Toquei violão' }], '2026-12-10', 1)[0]!.star).toBe('Toquei violão');
  });
});
