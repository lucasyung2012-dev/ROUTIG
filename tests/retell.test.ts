import { describe, expect, it } from 'vitest';
import { parseAll } from '@/domain/dayTalk';
import { toPast } from '@/domain/retell';

const T = '2026-12-23';
const say = (s: string, now = 556) => {
  const d = parseAll(s, T, T, now);
  return { did: d.facts.flatMap((f) => (f.type === 'did' ? [[f.title, f.minutes]] : [])), plan: d.plans.map((p) => [p.title, p.time, p.durationMin]) };
};

describe('contar o dia do jeito que se fala', () => {
  it('a frase ditada inteira: o que já foi vira feito, o resto vira rota', () => {
    const r = say('Depois de ficar com meu pai 30 minutos eu tomei café com ele depois ele saiu do trabalho eu fiquei assistindo TV até agora 9h00 da manhã aí agora 9h15 eu quero fazer kumon logo Vai demorar tipo sete minutos depois disso eu vou me Arrumar e depois arrumar meu quarto Após isso Irei já tocar violão');
    expect(r.did).toEqual([['Fiquei com meu pai', 30], ['Café da manhã com meu pai', 0], ['Fiquei assistindo TV', 0]]);
    expect(r.plan.map((p) => p.slice(0, 2))).toEqual([['Fazer kumon', '09:15'], ['Me arrumar', '09:22'], ['Arrumar meu quarto', null], ['Tocar violão', null]]);
    expect(r.plan[0]![2]).toBe(7);
  });
  it('"depois de" e "vai demorar" em outras frases', () => {
    expect(say('depois de almoçar eu fui jogar videogame até agora').did.map((x) => x[0])).toEqual(['Almoço', 'Fui jogar videogame']);
    expect(say('depois de fazer kumon eu vou tocar violão').plan.map((x) => x[0])).toEqual(['Fazer kumon', 'Tocar violão']);
    expect(say('depois da academia vou estudar').plan.map((x) => x[0])).toEqual(['Estudar depois da academia']);
    expect(say('quero tocar violão vai demorar meia hora depois quero ler').plan.map((x) => [x[0], x[2]])[0]).toEqual(['Tocar violão', 30]);
  });
  it('o que outra pessoa fez não entra, e o "me" fica com o verbo dele', () => {
    expect(say('tomei café com minha mãe e depois ela foi trabalhar e eu fiquei vendo TV uma hora').did).toEqual([['Café da manhã com minha mãe', 0], ['Fiquei vendo TV', 60]]);
    expect(say('acordei tomei banho me arrumei e fui pra escola').did.map((x) => x[0])).toEqual(['Tomei banho', 'Me arrumei', 'Fui pra escola']);
  });
  it('verbos no passado', () => {
    expect(['ficar', 'brincar', 'jogar', 'almoçar', 'comer', 'sair', 'fazer', 'ir'].map(toPast)).toEqual(['fiquei', 'brinquei', 'joguei', 'almocei', 'comi', 'sai', 'fiz', 'fui']);
    expect(say('quero jantar às 19h').plan[0]![0]).toBe('Jantar');
  });
});
