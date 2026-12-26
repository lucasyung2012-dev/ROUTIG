import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';

const T = '2026-12-23';
const plan = (s: string) => parseAll(spokenFix(s).text, T, T, 980).plans[0]!;

describe('hora falada sem o "às"', () => {
  it.each([
    ['ver o jogo hoje nove e meia', 'Ver o jogo', '21:30', 120],
    ['filme hoje nove', 'Filme', '21:00', 60],
    ['treino hoje seis e meia até sete e meia', 'Treino', '18:30', 60],
    ['reunião amanhã às dez pras oito', 'Reunião', '07:50', 60],
    ['dentista sexta três horas', 'Dentista', '15:00', 60],
  ])('%s', (said, title, time, minutes) => {
    expect(plan(said)).toMatchObject({ title, time, durationMin: minutes });
  });
  it('quanto tempo não é a hora', () => {
    expect(plan('estudar duas horas e meia hoje')).toMatchObject({ title: 'Estudar', time: null, durationMin: 150 });
    expect(plan('ler capítulo três até cinco').time).toBeNull();
  });
});
