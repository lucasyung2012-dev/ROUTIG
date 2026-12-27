import { describe, expect, it } from 'vitest';
import { canFinish, type Mission } from '@/domain/missions';

const m = (o: Partial<Mission>): Mission => ({ id: 'x', kind: 'times', icon: 'star', name: '', done: 0, target: 4, ...o });

describe('missões no fim da semana', () => {
  it('uma vez por dia não cabe duas vezes no último dia', () => {
    expect(canFinish(m({ done: 2 }), 1)).toBe(false);
    expect(canFinish(m({ done: 3 }), 1)).toBe(true);
    expect(canFinish(m({ kind: 'days', done: 2, target: 6 }), 1)).toBe(false);
  });
  it('o que já contou hoje só conta de novo amanhã', () => {
    expect(canFinish(m({ done: 3, today: true }), 1)).toBe(false);
    expect(canFinish(m({ done: 3, today: true }), 2)).toBe(true);
  });
  it('capítulos e tarefas podem ir todos num dia só', () => {
    expect(canFinish(m({ kind: 'chapters', done: 1 }), 1)).toBe(true);
    expect(canFinish(m({ kind: 'tasks', done: 0 }), 1)).toBe(true);
  });
});
