import { describe, expect, it } from 'vitest';
import { ler } from './corpus/ler';

/*
 * Dia, hora, duração e repetição ditos como gente fala. Cada grupo é um erro que o "+" cometia (rodada de caça de erros).
 * As regras estão em `sayTime.ts`, `sayDay.ts` e `sayWhen.ts`. Quarta, 10 de março de 2027, às 14h.
 */
const AGORA = '2027-03-10 14:00';

describe('dias e horas ditados', () => {
  it.each([
    ['dentista amanhã às quinze e trinta', ['event|Dentista|2027-03-11|15:30']],
    ['amanhã às dezoito horas tenho dentista', ['event|Dentista|2027-03-11|18:00']],
    ['fui no cinema das dezesseis às dezoito', ['fato did|Fui no cinema|2027-03-10|960|120']],
    ['ler as vinte páginas de história até sexta', ['task|Ler 20 páginas de história|2027-03-12']],
  ])('hora por extenso de 13 a 23: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['dentista amanhã às 3 e quinze', ['event|Dentista|2027-03-11|15:15']],
    ['médico sexta às 4 e quarenta', ['event|Médico|2027-03-12|16:40']],
    ['dentista amanhã às 10 em ponto', ['event|Dentista|2027-03-11|10:00']],
    ['dentista amanhã lá pras 4', ['event|Dentista|2027-03-11|16:00~']],
    ['reunião amanhã 10 pras 3', ['event|Reunião|2027-03-11|14:50']],
  ])('hora dita de outro jeito: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã três e meia tenho dentista', ['event|Dentista|2027-03-11|15:30']],
    ['dentista amanhã 15 e 30', ['event|Dentista|2027-03-11|15:30']],
    ['dentista amanhã umas 4', ['event|Dentista|2027-03-11|16:00~']],
  ])('hora sem o "às": %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['filme hoje à meia-noite', ['event|Filme|2027-03-11|00:00']],
    ['festa sábado das 20h à meia-noite', ['event|Festa|2027-03-13|20:00|240min']],
    ['hoje à meia-noite sai o resultado', ['event|Vai sair o resultado|2027-03-11|00:00']],
  ])('meia-noite é a virada do dia: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã de manhã às 9 tenho dentista', ['event|Dentista|2027-03-11|09:00']],
    ['hoje à noite às 8 tem jogo', ['event|Jogo|2027-03-10|20:00']],
    ['dentista amanhã na parte da tarde', ['event|Dentista|2027-03-11|15:00~']],
    ['dentista amanhã bem cedo', ['event|Dentista|2027-03-11|09:00~']],
    ['fui na academia no começo da tarde', ['fato did|Fui na academia|2027-03-10|840|0']],
  ])('parte do dia junto com a hora: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['estudar história à noite', ['event|Estudar história|2027-03-10|20:00~']],
    ['arrumar o quarto à tarde', ['event|Arrumar o quarto|2027-03-10|15:00~']],
    ['futebol todo sábado de manhã', ['event|Futebol|2027-03-13|09:00~|rep6']],
  ])('parte do dia sem dizer o dia é hoje: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['festa na casa do Pedro sábado às 9', ['event|Festa na casa do Pedro|2027-03-13|21:00']],
    ['show amanhã às 9', ['event|Show|2027-03-11|21:00']],
    ['pizza com o Pedro amanhã às 7', ['event|Pizza com o Pedro|2027-03-11|19:00']],
    ['festa junina da escola sábado às 9', ['event|Festa junina da escola|2027-03-13|09:00']],
  ])('festa e show "às 9" são de noite: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã 14h às 16h tenho curso de desenho', ['event|Curso de desenho|2027-03-11|14:00|120min']],
    ['amanhã da uma às três tenho curso de desenho', ['event|Curso de desenho|2027-03-11|13:00|120min']],
    ['curso de desenho amanhã entre as duas e as quatro', ['event|Curso de desenho|2027-03-11|14:00|120min']],
    ['curso de desenho amanhã começa às 2 e termina às 4', ['event|Curso de desenho|2027-03-11|14:00|120min']],
    ['amanhã às 3 vou estudar história e parar às 5', ['event|Estudar história|2027-03-11|15:00|120min']],
    ['amanhã trabalho até as 6', ['event|Trabalho|2027-03-11|17:00|60min']],
  ])('começo e fim: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['estudar história amanhã às 3 uma hora', ['event|Estudar história|2027-03-11|15:00|60min']],
    ['amanhã vou estudar história durante uma hora', ['task|Estudar história|2027-03-11|60min']],
    ['reunião amanhã às 3 que vai durar uma hora', ['event|Reunião|2027-03-11|15:00|60min']],
    ['reunião de duas horas amanhã às 4', ['event|Reunião|2027-03-11|16:00|120min']],
    ['terminar a redação em duas horas', ['task|Terminar a redação|2027-03-10|120min']],
  ])('quanto dura: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['tenho dentista em 20 minutos', ['event|Dentista|2027-03-10|14:20']],
    ['ligar pra Ana em 20 minutos', ['event|Ligar pra Ana|2027-03-10|14:20']],
    ['ler 20 páginas em 30 minutos', ['task|Ler 20 páginas|2027-03-10|30min']],
    ['logo mais vou sair com a Ana', ['task|Sair com a Ana|2027-03-10']],
  ])('daqui a pouco: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã às 6 acordar', ['event|Acordar|2027-03-11|06:00']],
    ['sábado acordar 6 horas', ['event|Acordar|2027-03-13|06:00']],
    ['acordar amanhã às seis e quarenta', ['event|Acordar|2027-03-11|06:40']],
    ['amanhã às 9 e meia dormir', ['event|Dormir|2027-03-11|21:30']],
  ])('acordar é de manhã: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['prova de matemática vinte de março', ['span|Prova de matemática|2027-03-20']],
    ['prova de matemática 20 do 3', ['span|Prova de matemática|2027-03-20']],
    ['dentista 1º de abril às 9 da manhã', ['event|Dentista|2027-04-01|09:00']],
    ['exame de sangue dia 25 desse mês', ['event|Exame de sangue|2027-03-25|09:00~']],
  ])('dia e mês por extenso: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['dentista sábado dia 20 às 9 da manhã', ['event|Dentista|2027-03-20|09:00']],
    ['sexta dia 12 tem prova de física', ['task|Prova de física|2027-03-12']],
    ['na próxima sexta dia 12 tenho simulado', ['task|Simulado|2027-03-12']],
    ['sexta agora às 3 tenho dentista', ['event|Dentista|2027-03-12|15:00']],
  ])('dia da semana com a data: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['pagar o curso dia 10 do mês que vem', ['task|Pagar o curso|2027-04-10']],
    ['pagar o curso no começo do mês que vem', ['task|Pagar o curso|2027-04-01']],
    ['dentista no fim da semana que vem', ['event|Dentista|2027-03-19|09:00~']],
    ['entregar o trabalho no fim do mês', ['task|Entregar o trabalho|2027-03-31']],
    ['prova em meados de maio', ['span|Prova|2027-05-15']],
    ['viagem em julho do ano que vem', ['span|Viagem|2028-07-01']],
    ['prova 20 de março de 2028', ['span|Prova|2028-03-20']],
  ])('mês, ano e semana que vem: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['almoço na casa da vó na páscoa', ['event|Almoço na casa da vó|2027-03-28|12:30~']],
    ['na sexta-feira santa vou viajar', ['span|Viajar|2027-03-26']],
    ['comprar flores no dia das mães', ['task|Comprar flores|2027-05-09']],
    ['no carnaval do ano que vem vou pra praia', ['span|Ir pra praia|2028-02-29']],
    ['comprar ovo de páscoa pra Ana', ['task|Comprar ovo de páscoa pra Ana|2027-03-10']],
  ])('feriado e data comemorativa pelo nome: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['viagem de amanhã até domingo', ['span|Viagem|2027-03-11|fim 2027-03-14']],
    ['ficar na casa do Pedro do dia 20 de abril ao dia 2 de maio', ['span|Ficar na casa do Pedro|2027-04-20|fim 2027-05-02']],
    ['campeonato de futebol de quinta a sábado', ['span|Campeonato de futebol|2027-03-11|fim 2027-03-13']],
    ['jogos da escola sexta sábado e domingo', ['span|Jogos da escola|2027-03-12|fim 2027-03-14']],
    ['viajar sexta por três dias', ['span|Viajar|2027-03-12|fim 2027-03-14']],
    ['aula de violão de terça a sábado às 15h', ['event|Aula de violão|2027-03-10|15:00|rep23456']],
  ])('de um dia até outro: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['ensaio hoje amanhã e sexta às 19h', ['event|Ensaio|2027-03-10|19:00', 'event|Ensaio|2027-03-11|19:00', 'event|Ensaio|2027-03-12|19:00']],
    ['prova dia 20 21 e 22', ['span|Prova|2027-03-20', 'span|Prova|2027-03-21', 'span|Prova|2027-03-22']],
    ['ensaio nos dias 20 e 21 de abril às 15h', ['event|Ensaio|2027-04-20|15:00', 'event|Ensaio|2027-04-21|15:00']],
  ])('vários dias soltos: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['aula de violão terças às 15h', ['event|Aula de violão|2027-03-16|15:00|rep2']],
    ['cada terça tenho aula de violão às 15h', ['event|Aula de violão|2027-03-16|15:00|rep2']],
    ['aula de violão nos dias de semana às 15h', ['event|Aula de violão|2027-03-10|15:00|rep12345']],
    ['terapia semana sim semana não na terça às 15h', ['event|Terapia|2027-03-16|15:00|rep2|2sem']],
    ['aula de violão toda terça às 15h por um mês', ['event|Aula de violão|2027-03-16|15:00|rep2|ate 2027-04-10']],
    ['a partir de abril aula de violão toda terça às 15h', ['event|Aula de violão|2027-04-06|15:00|rep2']],
  ])('toda semana: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['todo dia cinco tenho que pagar o curso', ['task|Pagar o curso|2027-04-05|mes']],
    ['todo mês eu tenho que pagar a internet', ['task|Pagar a internet|2027-03-10|mes']],
    ['pagar o curso todo mês no último dia', ['task|Pagar o curso|2027-03-31|mes']],
    ['todo dia 5 de junho meu aniversário', ['span|Meu aniversário|2027-06-05|ano']],
    ['comprar presente de aniversário da Ana amanhã', ['task|Comprar presente de aniversário da Ana|2027-03-11']],
  ])('todo mês e todo ano: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['dentista sexta às 3 não espera sábado às 4', ['event|Dentista|2027-03-13|16:00']],
    ['reunião dia 20 não 21', ['event|Reunião|2027-03-21|15:00~']],
    ['dentista dia 20 quer dizer 21 às 3', ['event|Dentista|2027-03-21|15:00']],
    ['dentista amanhã às 15h ops 16h', ['event|Dentista|2027-03-11|16:00']],
  ])('mudou de ideia no meio da frase: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['hoje é aniversário da Ana', ['span|Aniversário da Ana|2027-03-10|ano']],
    ['sábado o dia inteiro vai ter campeonato', ['span|Campeonato|2027-03-13']],
    ['o dentista ficou pra sexta às 3', ['event|Dentista|2027-03-12|15:00']],
    ['a prova de física vai ser na sexta', ['span|Prova de física|2027-03-12']],
    ['me lembra do dentista amanhã às 3', ['event|Dentista|2027-03-11|15:00']],
    ['coloca na agenda dentista amanhã às 3', ['event|Dentista|2027-03-11|15:00']],
  ])('palavras de pedido não entram no nome: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['combinei de ir no cinema sexta às 19h', ['event|Ir no cinema|2027-03-12|19:00']],
    ['combinei com o Pedro de jogar bola sábado às 10h', ['event|Jogar bola com o Pedro|2027-03-13|10:00']],
    ['agendei o dentista pra sexta às 4', ['event|Dentista|2027-03-12|16:00']],
    ['a Ana me chamou pra ir no cinema sexta às 19h', ['event|Ir no cinema com a Ana|2027-03-12|19:00']],
  ])('combinado é o que vai acontecer: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['entregar o trabalho de história ainda hoje', ['task|Entregar o trabalho de história|2027-03-10']],
    ['entregar o trabalho de história até amanhã de manhã', ['task|Entregar o trabalho de história|2027-03-11']],
    ['entregar a redação no máximo sexta', ['task|Entregar a redação|2027-03-12']],
    ['entregar a redação antes de sexta', ['task|Entregar a redação|2027-03-11']],
  ])('prazo não entra no nome: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã escola das 7 às 12 almoço às 12 e meia e kumon das 2 às 3', ['event|Escola|2027-03-11|07:00|300min', 'event|Almoço|2027-03-11|12:30', 'event|Kumon|2027-03-11|14:00|60min']],
    ['quinta 9h às 11h30 aula de desenho e 14h dentista', ['event|Aula de desenho|2027-03-11|09:00|150min', 'event|Dentista|2027-03-11|14:00']],
  ])('dia cheio dito de uma vez: %s', (frase, certo) => expect(ler(frase, AGORA)).toEqual(certo));

  // Virada de mês e de ano, domingo e sexta à noite.
  it.each([
    ['2027-01-31 20:00', 'entregar o trabalho no fim do mês', ['task|Entregar o trabalho|2027-01-31']],
    ['2027-01-31 20:00', 'dentista mês que vem dia 15 às 15h', ['event|Dentista|2027-02-15|15:00']],
    ['2027-01-31 20:00', 'em vinte minutos ligar pra Ana', ['event|Ligar pra Ana|2027-01-31|20:20']],
    ['2027-12-31 23:10', 'almoço na casa da vó dia primeiro', ['event|Almoço na casa da vó|2028-01-01|12:30~']],
    ['2027-12-31 23:10', 'hoje à meia-noite ver os fogos', ['event|Ver os fogos|2028-01-01|00:00']],
    ['2027-12-31 23:10', 'prova dia 20 de janeiro', ['span|Prova|2028-01-20']],
    ['2027-02-28 09:00', 'ensaio amanhã e sexta às 15h', ['event|Ensaio|2027-03-01|15:00', 'event|Ensaio|2027-03-05|15:00']],
    ['2027-02-28 09:00', 'dentista dia 1º às 9 da manhã', ['event|Dentista|2027-03-01|09:00']],
    ['2027-02-28 09:00', 'viagem de amanhã até quarta', ['span|Viagem|2027-03-01|fim 2027-03-03']],
    ['2027-03-12 22:00', 'sexta que vem tenho dentista às 15h', ['event|Dentista|2027-03-19|15:00']],
    ['2027-03-12 22:00', 'sábado agora tem festa da Ana às 8', ['event|Festa da Ana|2027-03-13|20:00']],
    ['2027-03-12 22:00', 'ficar na casa do Pedro de amanhã até domingo', ['span|Ficar na casa do Pedro|2027-03-13|fim 2027-03-14']],
  ])('dito em %s: %s', (agora, frase, certo) => expect(ler(frase, agora)).toEqual(certo));
});
