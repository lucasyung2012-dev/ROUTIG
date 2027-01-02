import { describe, expect, it } from 'vitest';
import { lerTudo } from './corpus/lerTudo';

/*
 * Tarefa, hábito, objetivo, nota e dinheiro ditos como gente fala. Cada grupo é um erro que o "+" cometia (rodada de caça de erros).
 * As regras estão em `sayWhat.ts`, `sayMoney.ts`, `quickMoney.ts`, `talkAct.ts` e `quickParse.ts`. Quarta, 10 de março de 2027, às 16h.
 */
const AGORA = '2027-03-10 16:00';

describe('tarefas ditadas', () => {
  it.each([
    ['lembrete arrumar o quarto', ['task|Arrumar o quarto']],
    ['cria uma tarefa pra arrumar o quarto', ['task|Arrumar o quarto']],
    ['tarefa lavar a louça', ['task|Lavar a louça']],
    ['adicionar tarefa: lavar a louça', ['task|Lavar a louça']],
    ['tarefa comprar pão', ['task|Comprar pão']],
    ['cria um lembrete de comprar pão amanhã', ['task|Comprar pão|2027-03-11']],
  ])('o rótulo ("tarefa", "lembrete", "não esquecer") não entra no nome: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['ainda falta arrumar o quarto', ['task|Arrumar o quarto']],
    ['é pra arrumar o quarto', ['task|Arrumar o quarto']],
    ['ficou faltando entregar a redação', ['task|Entregar a redação']],
    ['eu queria lavar o tênis amanhã', ['task|Lavar o tênis|2027-03-11']],
    ['preciso mesmo lavar o tênis', ['task|Lavar o tênis']],
    ['era pra eu lavar o tênis', ['task|Lavar o tênis']],
  ])('outro jeito de dizer "preciso": %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['é urgente entregar o trabalho', ['task|Entregar o trabalho|urgent']],
    ['muito importante entregar o trabalho', ['task|Entregar o trabalho|high']],
    ['entregar o trabalho sem falta', ['task|Entregar o trabalho']],
    ['é urgente comprar remédio', ['task|Comprar remédio|urgent']],
    ['comprar remédio é super importante', ['task|Comprar remédio|high']],
    ['comprar remédio com prioridade', ['task|Comprar remédio|high']],
  ])('urgente e importante viram prioridade: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['tenho que lavar a louça e também tirar o lixo', ['task|Lavar a louça', 'task|Tirar o lixo']],
    ['hoje preciso passar o uniforme e separar o material', ['task|Passar o uniforme|2027-03-10', 'task|Separar o material|2027-03-10']],
    ['preciso terminar o resumo e começar a redação', ['task|Terminar o resumo', 'task|Começar a redação']],
    ['lavar a louça e tirar o lixo', ['task|Lavar a louça', 'task|Tirar o lixo']],
    ['terminar a redação e corrigir a lição', ['task|Terminar a redação', 'task|Corrigir a lição']],
    ['minhas tarefas lavar a louça e estudar', ['task|Lavar a louça', 'task|Estudar']],
  ])('cada verbo com a sua coisa é uma tarefa: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['coloca na lista de tarefas arrumar o quarto', ['task|Arrumar o quarto']],
    ['põe na minha lista arrumar o quarto', ['task|Arrumar o quarto']],
    ['coloca na lista de tarefas lavar a louça', ['task|Lavar a louça']],
    ['adiciona lavar a louça na lista de tarefas', ['task|Lavar a louça']],
    ['coloca lavar a louça na minha lista', ['task|Lavar a louça']],
    ['adiciona lavar a louça nas minhas tarefas', ['task|Lavar a louça']],
  ])('"coloca na lista de tarefas" cria a tarefa: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['amanhã tenho prova e preciso comprar cartolina', ['task|Prova|2027-03-11', 'task|Comprar cartolina']],
    ['preciso arrumar o quarto e amanhã entregar o trabalho', ['task|Arrumar o quarto', 'task|Entregar o trabalho|2027-03-11']],
    ['preciso lavar a louça e amanhã tirar o lixo', ['task|Lavar a louça', 'task|Tirar o lixo|2027-03-11']],
    ['preciso comprar pão e amanhã lavar o tênis', ['task|Comprar pão', 'task|Lavar o tênis|2027-03-11']],
    ['amanhã tenho prova e preciso estudar', ['task|Prova|2027-03-11', 'task|Estudar']],
    ['amanhã tenho prova e tenho que levar o caderno', ['task|Prova|2027-03-11', 'task|Levar o caderno|2027-03-11']],
  ])('o dia vale para a parte certa da frase: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['preciso comprar pão leite e ovos amanhã', ['list {"title":"Compras","items":["Pão","Leite","Ovos"],"date":"2027-03-11"}']],
    ['comprar pão leite e queijo amanhã', ['list {"title":"Compras","items":["Pão","Leite","Queijo"],"date":"2027-03-11"}']],
    ['comprar lápis borracha e régua', ['list {"title":"Compras","items":["Lápis","Borracha","Régua"],"date":null}']],
    ['mercado: pão, leite e ovos', ['list {"title":"Compras","items":["Pão","Leite","Ovos"],"date":null}']],
    ['lista de compras. Leite e pão', ['list {"title":"Lista de compras","items":["Leite","Pão"],"date":null}']],
    ['coloca leite na lista do mercado', ['list {"title":"Lista do mercado","items":["Leite"],"date":null}']],
  ])('lista de compras sem vírgula: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['trabalho de ciências com pesquisa cartaz e apresentação', ['list {"title":"Trabalho de ciências","items":["Pesquisa","Cartaz","Apresentação"],"date":null}']],
    ['trabalho de ciências: pesquisa, cartaz e apresentação', ['list {"title":"Trabalho de ciências","items":["Pesquisa","Cartaz","Apresentação"],"date":null}']],
    ['arrumar o quarto com os passos dobrar roupa, limpar mesa e varrer', ['list {"title":"Arrumar o quarto","items":["Dobrar roupa","Limpar mesa","Varrer"],"date":null}']],
    ['arrumar o armário: tirar tudo, limpar e dobrar', ['list {"title":"Arrumar o armário","items":["Tirar tudo","Limpar","Dobrar"],"date":null}']],
    ['trabalho de história, capa, texto e mapa', ['list {"title":"Trabalho de história","items":["Capa","Texto","Mapa"],"date":null}']],
    ['trabalho de história com capa, texto e mapa pra sexta', ['list {"title":"Trabalho de história","items":["Capa","Texto","Mapa"],"date":"2027-03-12"}']],
  ])('tarefa com passos: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['o trabalho é pra sexta', ['task|O trabalho|2027-03-12']],
    ['na sexta eu entrego o trabalho', ['task|Entregar o trabalho|2027-03-12']],
    ['pra segunda eu tenho que ler o capítulo 2', ['task|Ler o capítulo 2|2027-03-15']],
    ['a redação é pra amanhã', ['task|A redação|2027-03-11']],
    ['o trabalho de história é pra dia 20', ['task|O trabalho de história|2027-03-20']],
    ['depois eu arrumo o quarto', ['task|Arrumar o quarto']],
  ])('o dia dito no começo: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['entregar o trabalho até depois de amanhã', ['task|Entregar o trabalho|2027-03-12|até']],
    ['tenho 3 dias pra entregar a redação', ['task|Entregar a redação|2027-03-13']],
    ['entregar a redação em 3 dias', ['task|Entregar a redação|2027-03-13']],
    ['tenho uma semana pra entregar a redação', ['task|Entregar a redação|2027-03-17']],
    ['entregar a redação antes do fim do mês', ['task|Entregar a redação|2027-03-31|até']],
    ['entregar a redação no fim da semana', ['task|Entregar a redação|2027-03-14|até']],
  ])('prazo dito de outro jeito: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['fazer exercícios da página 42', ['task|Fazer exercícios da página 42']],
    ['escrever a redação até dia 25', ['task|Escrever a redação|2027-03-25|até']],
    ['terminar a redação até dia 25', ['task|Terminar a redação|2027-03-25|até']],
    ['ler o capítulo 3 até dia 25', ['task|Ler o capítulo 3|2027-03-25|até']],
    ['fazer exercícios de física', ['task|Fazer exercícios de física']],
    ['exercícios de matemática', ['task|Exercícios de matemática']],
  ])('lição e redação com prazo são tarefas, e não objetivos: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['ler 3 capítulos', ['task|Ler 3 capítulos']],
    ['ler 3 capítulos amanhã', ['task|Ler 3 capítulos|2027-03-11']],
    ['ler 2 capítulos hoje', ['task|Ler 2 capítulos|2027-03-10']],
    ['ler 5 capítulos até sexta', ['task|Ler 5 capítulos|2027-03-12|até']],
    ['ler 2 capítulos às 8 da noite', ['event|Ler 2 capítulos|20:00']],
    ['ler 2 capítulos por dia', ['goal|Ler 2 capítulos|2027-03-10|rep0123456|7x por semana']],
  ])('"3 capítulos" fica no nome: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['marcar o dentista', ['task|Marcar o dentista']],
    ['passar protetor solar todo dia', ['task|Passar protetor solar|2027-03-10|rep0123456']],
    ['colocar o lixo pra fora', ['task|Colocar o lixo pra fora']],
    ['passar protetor todo dia', ['task|Passar protetor|2027-03-10|rep0123456']],
    ['passar aspirador amanhã', ['task|Passar aspirador|2027-03-11']],
    ['passar protetor solar', ['task|Passar protetor solar']],
  ])('o verbo que é da tarefa fica: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['arrumar a mochila pra amanhã', ['task|Arrumar a mochila|2027-03-11']],
    ['arrumar mochila pra amanhã', ['task|Arrumar mochila|2027-03-11']],
    ['arrumar o uniforme pra amanhã', ['task|Arrumar o uniforme|2027-03-11']],
    ['arrumar o quarto pra sexta', ['task|Arrumar o quarto|2027-03-12']],
    ['passar a camisa pra amanhã', ['task|Passar a camisa|2027-03-11']],
    ['passar o uniforme pra segunda', ['task|Passar o uniforme|2027-03-15']],
  ])('"arrumar a mochila pra amanhã" é tarefa, e não mudança de dia: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['a professora pediu pra gente levar cartolina na sexta', ['task|Levar cartolina|2027-03-12']],
    ['o professor mandou ler o capítulo 3 até quinta', ['task|Ler o capítulo 3|2027-03-11|até']],
    ['quase esqueci preciso levar o caderno amanhã', ['task|Levar o caderno|2027-03-11']],
    ['preciso ver se o Pedro terminou a parte dele', ['task|Ver se o Pedro terminou a parte dele']],
    ['arrumar o quarto não quer dizer lavar a louça', ['task|Lavar a louça']],
    ['entregar o trabalho até sexta não quer dizer até quinta', ['task|Entregar o trabalho|2027-03-11|até']],
  ])('o que a professora pediu, sem a professora: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['me lembra de tirar o lixo em 20 minutos', ['event|Tirar o lixo|16:20']],
    ['me avisa quando for 6 horas', ['event|Me avisa|18:00']],
  ])('"em 20 minutos" é daqui a 20 minutos: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});

describe('hábitos ditados', () => {
  it.each([
    ['quero ter o hábito de arrumar a cama', ['habit {"title":"Arrumar a cama","times":null,"weekdays":[],"time":null}']],
    ['hoje em diante arrumar a cama todo dia', ['habit {"title":"Arrumar a cama","times":null,"weekdays":[],"time":null}']],
    ['hábito beber água e hábito arrumar a cama', ['habit {"title":"Beber água","times":null,"weekdays":[],"time":null}', 'habit {"title":"Arrumar a cama","times":null,"weekdays":[],"time":null}']],
    ['quero começar o hábito de ler', ['habit {"title":"Ler","times":null,"weekdays":[],"time":null}']],
    ['meu hábito é ler', ['habit {"title":"Ler","times":null,"weekdays":[],"time":null}']],
    ['hábito novo ler', ['habit {"title":"Ler","times":null,"weekdays":[],"time":null}']],
  ])('criar hábito com outras palavras: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['arrumar a cama sempre', ['habit {"title":"Arrumar a cama","times":null,"weekdays":[],"time":null}']],
    ['limpar o quarto toda semana', ['habit {"title":"Limpar o quarto","times":1,"weekdays":[],"time":null}']],
    ['ligar pra Ana toda semana', ['habit {"title":"Ligar pra Ana","times":1,"weekdays":[],"time":null}']],
    ['hábito lavar o tênis toda semana', ['habit {"title":"Lavar o tênis","times":1,"weekdays":[],"time":null}']],
    ['correr dois dias na semana', ['goal|Correr|2x por semana']],
    // Dois dias sem "toda" nem hora: um em cada dia, só nesta semana.
    ['correr terça e sexta', ['task|Correr|2027-03-16', 'task|Correr|2027-03-12']],
  ])('toda semana, fim de semana, três dias na semana: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['vou parar de roer unha', ['habit {"title":"Parar de roer unha","times":null,"weekdays":[],"time":null}']],
    ['comer menos doce', ['habit {"title":"Comer menos doce","times":null,"weekdays":[],"time":null}']],
    ['vou parar de comer doce', ['habit {"title":"Parar de comer doce","times":null,"weekdays":[],"time":null}']],
    ['comer mais fruta', ['habit {"title":"Comer mais fruta","times":null,"weekdays":[],"time":null}']],
    ['quero jogar menos videogame', ['habit {"title":"Jogar menos videogame","times":null,"weekdays":[],"time":null}']],
    ['não procrastinar', ['habit {"title":"Não procrastinar","times":null,"weekdays":[],"time":null}']],
  ])('parar, evitar e comer menos são hábitos: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['dormir 8 horas por dia', ['habit {"title":"Dormir 8 horas","times":null,"weekdays":[],"time":null}']],
    ['dormir oito horas por noite', ['habit {"title":"Dormir oito horas","times":null,"weekdays":[],"time":null}']],
    ['no máximo 1 hora de celular por dia', ['habit {"title":"No máximo 1 hora de celular","times":null,"weekdays":[],"time":null}']],
    ['dormir 9 horas por noite', ['habit {"title":"Dormir 9 horas","times":null,"weekdays":[],"time":null}']],
    ['dormir 8 horas todo dia', ['habit {"title":"Dormir 8 horas","times":null,"weekdays":[],"time":null}']],
    ['dormir pelo menos 8 horas por noite', ['habit {"title":"Dormir pelo menos 8 horas","times":null,"weekdays":[],"time":null}']],
  ])('8 horas de sono é quanto, e não a que horas: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['hoje não roí unha', ['not {"title":"Hoje não roí unha"}']],
    ['marca que tomei banho', ['fiz|Tomei banho|2027-03-10||0']],
    ['hoje eu não roí unha', ['not {"title":"Hoje eu não roí unha"}']],
    ['marca que bebi água', ['fiz|Bebi água|2027-03-10||0']],
    ['marca aí que tomei banho', ['fiz|Tomei banho|2027-03-10||0']],
    ['registra que tomei banho', ['fiz|Tomei banho|2027-03-10||0']],
  ])('marcar como feito e dizer que não fez: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['tomei 2 copos de água', ['fiz|Tomei 2 copos de água|2027-03-10||0']],
  ])('contar o que bebeu não é gasto: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});

describe('objetivos ditados', () => {
  it.each([
    ['cria um objetivo de ler 12 livros', ['goal|Ler 12 livros']],
    ['meta da semana ler 50 páginas', ['goal|Ler 50 páginas|prazo 2027-03-14']],
    ['minha meta é juntar 300 reais', ['goal|Juntar 300 reais']],
    ['meta do mês ler 2 livros', ['goal|Ler 2 livros|prazo 2027-03-31']],
    ['cria objetivo: ler 5 livros', ['goal|Ler 5 livros']],
    ['coloca como objetivo ler 5 livros', ['goal|Ler 5 livros']],
  ])('"minha meta é", "objetivo de" não entram no nome: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['quero ler 12 livros este ano', ['goal|Ler 12 livros|prazo 2027-12-31']],
    ['ler 12 livros este ano', ['goal|Ler 12 livros|prazo 2027-12-31']],
    ['minha meta é ler 12 livros este ano', ['goal|Ler 12 livros|prazo 2027-12-31']],
    ['quero ler 5 livros neste ano', ['goal|Ler 5 livros|prazo 2027-12-31']],
    ['quero ler 2 livros esse semestre', ['goal|Ler 2 livros|prazo 2027-06-30']],
    ['em 2027 quero ler 5 livros', ['goal|Ler 5 livros|prazo 2027-12-31']],
  ])('"este ano" e "este mês" são o prazo do objetivo: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['conseguir fazer 10 flexões até abril', ['goal|Fazer 10 flexões|prazo 2027-04-30']],
    ['guardar 500 reais até dezembro', ['goal|Guardar 500 reais|prazo 2027-12-31']],
    ['chegar no nível A1 de alemão até dezembro', ['goal|Chegar no nível A1 de alemão|prazo 2027-12-31']],
    ['economizar 200 reais até junho', ['goal|Economizar 200 reais|prazo 2027-06-30']],
    ['tirar 9 em matemática até junho', ['goal|Tirar 9 em matemática|prazo 2027-06-30']],
    ['fazer 20 flexões até junho', ['goal|Fazer 20 flexões|prazo 2027-06-30']],
  ])('juntar, perder e conseguir com prazo longe são objetivos: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});

describe('notas ditadas', () => {
  it.each([
    ['anota isso a senha do wifi mudou', ['note {"title":"A senha do wifi mudou","text":"A senha do wifi mudou"}']],
    ['guarda aí que a senha do wifi mudou', ['note {"title":"A senha do wifi mudou","text":"A senha do wifi mudou"}']],
    ['preciso anotar que a senha do wifi mudou', ['note {"title":"A senha do wifi mudou","text":"A senha do wifi mudou"}']],
    ['adiciona uma nota a prova mudou', ['note {"title":"A prova mudou","text":"A prova mudou"}']],
    ['anota por favor a prova mudou de sala', ['note {"title":"A prova mudou de sala","text":"A prova mudou de sala"}']],
    ['anota, a prova mudou de sala', ['note {"title":"A prova mudou de sala","text":"A prova mudou de sala"}']],
  ])('guardar como nota: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['ideia um jogo de plataforma com gatos', ['note {"title":"Ideia","text":"Um jogo de plataforma com gatos"}']],
    ['tive uma ideia de um jogo com gatos', ['note {"title":"Ideia","text":"Um jogo com gatos"}']],
    ['ideia de presente pra Ana um livro', ['note {"title":"Ideia de presente pra Ana","text":"Um livro"}']],
    ['ideia pra redação o futuro das cidades', ['note {"title":"Ideia pra redação","text":"O futuro das cidades"}']],
    ['tive a ideia de colocar um chefe gigante', ['note {"title":"Ideia","text":"Colocar um chefe gigante"}']],
    ['outra ideia fazer um chefe gigante', ['note {"title":"Ideia","text":"Fazer um chefe gigante"}']],
  ])('ideia vira nota: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['frase do dia, a vida é bela', ['phrase {"text":"A vida é bela"}']],
    ['minha frase do dia é a vida é bela', ['phrase {"text":"A vida é bela"}']],
    ['bota a frase do dia: a vida é bela', ['phrase {"text":"A vida é bela"}']],
    ['a frase do dia hoje foi bom', ['phrase {"text":"Hoje foi bom"}']],
    ['frase de hoje, nunca desista', ['phrase {"text":"Nunca desista"}']],
    ['bota na frase do dia nunca desista', ['phrase {"text":"Nunca desista"}']],
  ])('frase do dia: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});

describe('dinheiro ditado', () => {
  it.each([
    ['lanche 20', ['gasto|Lanche|20|2027-03-10']],
    ['lanche 12,50', ['gasto|Lanche|12.5|2027-03-10']],
    ['adiciona gasto de 20 no lanche', ['gasto|Lanche|20|2027-03-10']],
    ['30 reais de pizza', ['gasto|Pizza|30|2027-03-10']],
    ['mais 50 da mesada', ['entrou|Mesada|50|2027-03-10']],
    ['custou 30 reais a pizza', ['gasto|Pizza|30|2027-03-10']],
  ])('gasto sem dizer "gastei": %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['gastei 20 contos no lanche', ['gasto|Lanche|20|2027-03-10']],
    ['gastei mais ou menos 20 reais no lanche', ['gasto|Lanche|20|2027-03-10']],
    ['comprei um caderno e paguei 20 reais', ['gasto|Caderno|20|2027-03-10']],
    ['gastei 30 só na pizza', ['gasto|Pizza|30|2027-03-10']],
    ['gastei hoje 30 na pizza', ['gasto|Pizza|30|2027-03-10']],
    ['paguei 30 reais pela pizza', ['gasto|Pizza|30|2027-03-10']],
  ])('sobra de fala não entra no nome do gasto: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['tomei 3 copos de água', ['fiz|Tomei 3 copos de água|2027-03-10||0']],
    ['gastei 20 minutos no banho', ['fiz|Gastei no banho|2027-03-10||20']],
    ['tomei 2 banhos hoje', ['fiz|Tomei 2 banhos|2027-03-10||0']],
    ['ganhei 3 partidas', ['fiz|Ganhei 3 partidas|2027-03-10||0']],
    ['vendi 5 brigadeiros', ['fiz|Vendi 5 brigadeiros|2027-03-10||0']],
    ['comprei 2 cadernos por 10 reais', ['gasto|2 cadernos|10|2027-03-10']],
  ])('quantidade não é preço: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['gastei 20 reais e 50 centavos no lanche', ['gasto|Lanche|20.5|2027-03-10']],
    ['gastei 50 centavos na bala', ['gasto|Bala|0.5|2027-03-10']],
    ['gastei 5 reais e 50 centavos na coxinha', ['gasto|Coxinha|5.5|2027-03-10']],
    ['gastei doze reais e noventa centavos na coxinha', ['gasto|Coxinha|12.9|2027-03-10']],
    ['gastei trinta e cinquenta no jogo', ['gasto|Jogo|30.5|2027-03-10']],
    ['paguei 90 centavos', ['gasto|Paguei|0.9|2027-03-10']],
  ])('centavos e valores por extenso: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['gastei 20 no lanche 15 no uber', ['gasto|Lanche|20|2027-03-10', 'gasto|Uber|15|2027-03-10']],
    ['gastei 20 no lanche e ganhei 50 de mesada', ['gasto|Lanche|20|2027-03-10', 'entrou|Mesada|50|2027-03-10']],
    ['gastei 30 na pizza e tenho que estudar', ['task|Estudar', 'gasto|Pizza|30|2027-03-10']],
    ['gastei 30 na pizza. Preciso estudar', ['task|Estudar', 'gasto|Pizza|30|2027-03-10']],
    ['ganhei 50 reais de mesada e gastei 30 na pizza', ['entrou|Mesada|50|2027-03-10', 'gasto|Pizza|30|2027-03-10']],
    ['gastei 30 na pizza gastei 15 no uber', ['gasto|Pizza|30|2027-03-10', 'gasto|Uber|15|2027-03-10']],
  ])('dois valores ou duas coisas na frase: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));

  it.each([
    ['acabei gastando 20 no lanche', ['gasto|Lanche|20|2027-03-10']],
    ['entrou 50 reais', ['entrou|Ganhei|50|2027-03-10']],
    ['caiu 30 reais na conta', ['entrou|Ganhei|30|2027-03-10']],
    ['me deram 30 reais', ['entrou|Ganhei|30|2027-03-10']],
    ['minha mãe mandou 30 reais', ['entrou|Mãe|30|2027-03-10']],
    ['entrada de 30 reais', ['entrou|Ganhei|30|2027-03-10']],
  ])('dinheiro que entrou e que saiu: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});

describe('o que não é pedido', () => {
  it.each(['ok', 'beleza', 'tchau', 'bom dia', 'Bom dia!', 'tá bom', 'sim', 'muito obrigado', 'até mais', 'oi tudo bem'])('cumprimento ou resposta não vira tarefa: %s', (frase) => expect(lerTudo(frase, AGORA)).toEqual(['hello {}']));

  it.each([
    ['ok amanhã tenho dentista às 3', ['event|Dentista|2027-03-11|15:00']],
    ['bom dia, hoje eu tenho dentista às 5', ['event|Dentista|2027-03-10|17:00']],
    ['beleza cancela o cinema', ['remove {"q":"Cinema","date":null,"soft":false}']],
    ['banho tomado', ['fiz|Tomei banho|2027-03-10||0']],
    ['quarto arrumado', ['fiz|Arrumei o quarto|2027-03-10||0']],
    ['lição de matemática feita', ['fiz|Fiz a lição de matemática|2027-03-10||0']],
    ['dentes escovados', ['fiz|Escovei os dentes|2027-03-10||0']],
    ['excursão 50 reais', ['task|Excursão 50 reais']],
    ['ganhamos de 3 a 1', ['fiz|Ganhamos 3×1|2027-03-10||0']],
    ['ler 20 páginas', ['task|Ler 20 páginas']],
    ['comprar 2 cadernos', ['task|Comprar 2 cadernos']],
  ])('e não atrapalha o resto: %s', (frase, certo) => expect(lerTudo(frase, AGORA)).toEqual(certo));
});
