import { describe, expect, it } from 'vitest';
import { todayKey } from '@/domain/dates';
import { parseAll } from '@/domain/dayTalk';
import { iconFor } from '@/domain/routeIcons';

const T = todayKey();
const now = (s: string) => parseAll(s, T, T, 838).plans.map((p) => [p.kind, p.title, p.time]);

describe('o que está acontecendo agora', () => {
  it.each([
    ['Estou almoçando agora', 'Almoçar'],
    ['almoçando', 'Almoçar'],
    ['Comecei a almoçar agora', 'Almoçar'],
    ['tô lendo Hunger Games', 'Ler Hunger Games'],
    ['tô indo pra academia', 'Ir pra academia'],
    ['Tô na academia', 'Ir na academia'],
    ['estou indo dormir', 'Dormir'],
    ['estou me arrumando pra escola', 'Me arrumar pra escola'],
  ])('%s', (said, title) => expect(now(said)).toEqual([['task', title, '13:58']]));
  it('o que vem depois segue dali', () => expect(now('estou almoçando e depois vou tocar violão')).toEqual([['task', 'Almoçar', '13:58'], ['task', 'Tocar violão', '14:58']]));
  it('o que não é ação não ganha hora', () => {
    expect(now('estou precisando comprar um caderno')).toEqual([['task', 'Comprar um caderno', null]]);
    expect(now('Estou gostando do livro')[0]![2]).toBeNull();
    expect(parseAll('tô me sentindo cansado', T, T, 838).facts[0]).toMatchObject({ type: 'mood', moods: ['tired'] });
  });
  it('almoçar tem o desenho de comida', () => expect(iconFor('Almoçar', 'task')).toBe('food'));
});
