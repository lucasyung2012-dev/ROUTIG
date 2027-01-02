import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { createQuick, loadRouteDay } from '@/data/routeRepo';
import { parseAll } from '@/domain/dayTalk';
import { spokenFix } from '@/domain/quickTitle';
import { takeActs } from '@/domain/talkAct';
import { lerTudo } from './corpus/lerTudo';

/*
 * Ficar fora de casa é UM período no calendário, e os dias viram "dia fora" na rota.
 * A frase real do dono, escrita no sábado, 2 de janeiro de 2027, às 8:58: o "+" fazia duas tarefas para hoje.
 * As regras estão em `sayDay.ts` (intervalo de dias do mês), `daySaid.ts`, `manyDates.ts`, `quickParse.ts` e `routeIcons.ts`.
 */
const SAB = '2027-01-02 08:58';
const QUA = '2027-03-10 14:00';

/** Do jeito que a tela faz: conserta a fala, tira os pedidos e lê o resto. */
function planos(frase: string, agora: string) {
  vi.useFakeTimers({ now: new Date(`${agora.replace(' ', 'T')}:00`), toFake: ['Date'] });
  try {
    const hoje = agora.slice(0, 10);
    return parseAll(takeActs(spokenFix(frase).text, hoje).rest, hoje, hoje, undefined, []).plans;
  } finally {
    vi.useRealTimers();
  }
}

describe('dias fora de casa ditos no "+"', () => {
  it('a frase real: os dias 2, 3 e 4 no hotel são um período só, de viagem', () => {
    const p = planos('Nos dias 2,3 e 4 eu vou passar em no hotel', SAB);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kind: 'span', title: 'Passar no hotel', date: '2027-01-02', endDate: '2027-01-04', icon: 'trip', time: null });
  });

  it.each([
    ['Nos dias 2, 3 e 4 eu vou passar no hotel', ['span|Passar no hotel|2027-01-02|fim 2027-01-04']],
    ['nos dias 3 e 4 vou ficar no hotel', ['span|Ficar no hotel|2027-01-03|fim 2027-01-04']],
    ['hotel dias 2, 3 e 4', ['span|Hotel|2027-01-02|fim 2027-01-04']],
    ['vou viajar dias 5, 6 e 7', ['span|Viajar|2027-01-05|fim 2027-01-07']],
    ['nos dias 5 e 6 de janeiro vou viajar', ['span|Viajar|2027-01-05|fim 2027-01-06']],
    ['hotel sexta, sábado e domingo', ['span|Hotel|2027-01-08|fim 2027-01-10']],
  ])('dias seguidos fora de casa viram um período: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));

  it.each([
    ['do dia 5 ao dia 9 vou ficar no hotel', ['span|Ficar no hotel|2027-01-05|fim 2027-01-09']],
    ['do dia 5 ao dia 9 vou viajar', ['span|Viajar|2027-01-05|fim 2027-01-09']],
    ['viagem do dia 5 ao dia 9', ['span|Viagem|2027-01-05|fim 2027-01-09']],
    ['dia 2 ao 4 hotel', ['span|Hotel|2027-01-02|fim 2027-01-04']],
    ['dias 2 a 4 no hotel', ['span|Hotel|2027-01-02|fim 2027-01-04']],
    ['de 2 a 4 de janeiro vou ficar no hotel', ['span|Ficar no hotel|2027-01-02|fim 2027-01-04']],
    ['vou estar no hotel de 5 a 9 de janeiro', ['span|Estar no hotel|2027-01-05|fim 2027-01-09']],
    ['a viagem pra praia é do dia 2 ao dia 9 de janeiro', ['span|Viagem pra praia|2027-01-02|fim 2027-01-09']],
    ['a viagem é nos dias 5, 6 e 7', ['span|Viagem|2027-01-05|fim 2027-01-07']],
    ['as férias são do dia 5 ao dia 20', ['span|Férias|2027-01-05|fim 2027-01-20']],
    ['vou ao dentista amanhã e do dia 5 ao dia 9 vou viajar', ['event|Ir ao dentista|2027-01-03|09:00~', 'span|Viajar|2027-01-05|fim 2027-01-09']],
  ])('o intervalo pode vir no começo da frase: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));

  it.each([
    ['do dia 2 ao dia 4 vou estar no hotel', ['span|Estar no hotel|2027-04-02|fim 2027-04-04']],
    ['nos dias 2, 3 e 4 vou ficar no hotel', ['span|Ficar no hotel|2027-04-02|fim 2027-04-04']],
    ['nos dias 30, 31 e 1 vou ficar no hotel', ['span|Ficar no hotel|2027-03-30|fim 2027-04-01']],
  ])('dia que já passou neste mês é o do mês que vem, e o período pode virar o mês: %s', (frase, certo) => expect(lerTudo(frase, QUA)).toEqual(certo));

  it.each([
    ['vou passar o fim de semana na praia', ['span|Passar na praia|2027-01-02|fim 2027-01-03']],
    ['fim de semana no hotel', ['span|Hotel|2027-01-02|fim 2027-01-03']],
    ['vou viajar no fim de semana', ['span|Viajar|2027-01-02|fim 2027-01-03']],
  ])('fim de semana fora é sábado e domingo: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));

  it.each([
    ['nos dias 2, 3 e 4 vou ficar no hotel e dia 5 volto pra casa', ['span|Ficar no hotel|2027-01-02|fim 2027-01-04', 'task|Volto pra casa|2027-01-05']],
    ['de 2/1 a 4/1 vou viajar e dia 5 tenho dentista', ['span|Viajar|2027-01-02|fim 2027-01-04', 'event|Dentista|2027-01-05|09:00~']],
    ['viagem de 5/1 a 9/1 e dia 12 tenho prova', ['span|Viagem|2027-01-05|fim 2027-01-09', 'span|Prova|2027-01-12']],
  ])('o período e outra coisa com o seu dia, na mesma frase: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));

  it.each([
    ['vou reservar o hotel amanhã', ['task|Reservar o hotel|2027-01-03']],
    ['amanhã vou reservar o hotel', ['task|Reservar o hotel|2027-01-03']],
    ['dia 5 vou reservar o hotel', ['task|Reservar o hotel|2027-01-05']],
    ['amanhã preciso ligar pro hotel', ['task|Ligar pro hotel|2027-01-03']],
    ['pagar o hotel dia 4', ['task|Pagar o hotel|2027-01-04']],
    ['vou passar no hotel amanhã', ['task|Passar no hotel|2027-01-03']],
    ['vou arrumar a mala da viagem amanhã', ['task|Arrumar a mala da viagem|2027-01-03']],
    ['no fim de semana vou arrumar a mala da viagem', ['task|Arrumar a mala da viagem|2027-01-02']],
    ['check-in no hotel dia 2 às 14h', ['event|Check-in no hotel|2027-01-02|14:00']],
    ['jantar no hotel hoje às 20h', ['event|Jantar no hotel|2027-01-02|20:00']],
    ['arrumar a mala da viagem dias 5 e 6', ['task|Arrumar a mala da viagem|2027-01-05', 'task|Arrumar a mala da viagem|2027-01-06']],
    ['redação sobre a viagem dia 5', ['task|Redação sobre a viagem|2027-01-05']],
  ])('o que se faz por causa da viagem continua tarefa ou compromisso: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));

  it.each([
    ['nos dias 10, 11 e 12 tenho prova', ['task|Prova|2027-01-10', 'task|Prova|2027-01-11', 'task|Prova|2027-01-12']],
    ['nos dias 2, 3 e 4 tenho treino às 18h', ['event|Treino|2027-01-02|18:00', 'event|Treino|2027-01-03|18:00', 'event|Treino|2027-01-04|18:00']],
    ['estudar dias 2 e 4', ['task|Estudar|2027-01-02', 'task|Estudar|2027-01-04']],
    ['dia 5 às 9 tenho dentista', ['event|Dentista|2027-01-05|09:00']],
    ['dia 25 às 15h tenho inglês e às 17h vou correr', ['event|Inglês|2027-01-25|15:00', 'event|Correr|2027-01-25|17:00']],
  ])('o que não é ficar fora continua uma coisa em cada dia: %s', (frase, certo) => expect(lerTudo(frase, SAB)).toEqual(certo));
});

describe('o período do hotel guardado', () => {
  beforeEach(() => {
    setDbForTests(new RoutigDB(`test-hotel-${Math.random().toString(36).slice(2)}`));
    localStorage.clear();
  });

  it('entra no calendário como viagem e deixa os três dias fora de casa na rota', async () => {
    const [q] = planos('Nos dias 2,3 e 4 eu vou passar em no hotel', SAB);
    await createQuick(q!);
    const ev = (await getDb().events.toArray()).filter((e) => !e.deletedAt);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ title: 'Passar no hotel', allDay: true, categoryId: 'travel' });
    for (const d of ['2027-01-02', '2027-01-03', '2027-01-04'] as const) expect((await loadRouteDay(d, '2027-01-02', 1)).mode).toBe('away');
    expect((await loadRouteDay('2027-01-05', '2027-01-02', 1)).mode).not.toBe('away');
  });
});
