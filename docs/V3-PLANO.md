# V3: reformulação do Control Room (aprovada em 22/12/2026)

**Data:** 2026-12-22. **Situação:** aprovada. Etapas 1, 2, 4, 5 e 6 construídas (a primeira versão de cada módulo); a etapa 3 espera as contas Google e Cloudflare. O Inbox não mudou.

## Problema

O app pede cadastro antes de ajudar. Quase todo módulo abre com um texto de ajuda, uma tela vazia e um
formulário. O 3D tomou o lugar da produtividade. O Control Room volta a ser o centro; o Campus fica como está.

## Princípios

1. **O app monta o dia.** O usuário diz os objetivos; o ROUTIG escolhe as paradas.
2. **Uma coisa por vez.** Cada tela tem uma ação principal; o resto só aparece quando pedido.
3. **Escrever uma frase no lugar de preencher formulário.** Campos detalhados ficam em "Mais detalhes".
4. **Imprevisto não é falha.** O dia encolhe, e a sequência continua.
5. **Cara do ROUTIG:** o dia é uma rota, como no logo. Referências inspiram; nenhuma é copiada.
6. **Nada é apagado.** Os dados e as telas atuais continuam acessíveis.

## Navegação

Hoje · Plano · **+** · Objetivos · Módulos. A tela de ajuda no topo de cada módulo sai.

- **Hoje:** rota com as paradas do dia. Só a próxima tem botão. Paradas não têm horário, só compromissos têm.
- **Plano:** semanas com compromissos e temporadas.
- **+:** uma frase vira compromisso, viagem ou tarefa ("dentista amanhã 15h", "viagem 3/1 a 8/1").
- **Objetivos:** livro (capítulos), projeto (passos) ou ritmo (vezes por semana).

## Tipos de dia

| Tipo | Paradas | Quando |
|---|---|---|
| Livre | até 4 completas | padrão |
| Corrido | 2 de 10 min | 2 h ou mais de compromissos, ou escolha manual |
| Fora | 1 de 5 min | feriado, viagem, ou escolha manual |

Uma parada já conta o dia na sequência. Duas folgas por semana não quebram a sequência.
Isto muda a regra atual do Habits ("sem pressão de sequência").

## Temporadas

Férias, aulas, provas e viagens são períodos do Calendar (o evento de vários dias já existe).
A temporada ativa aparece em Hoje e muda a carga dos dias. Férias podem se repetir todo ano, com confirmação das datas.

## Módulos

| Módulo | Abre em | O que muda |
|---|---|---|
| Tasks | o que falta | lista única; quadro, filtros e listas ficam escondidos |
| Calendar | Plano | compromissos e temporadas ajustam os dias |
| Academy | próxima prova | colar boletim ou calendário cria matérias; professor opcional |
| Idiomas | revisão do dia | lição curta em alemão ou chinês |
| Habits | hábitos de hoje | um toque marca; sequência com folga |
| Goals | Objetivos | passa a gerar as paradas do dia |
| Projects | próximo passo | um passo por projeto |
| Focus | timer rodando | abre pelo "Começar", sem formulário |
| Música | tocar agora | tempo registrado no fim |
| Esportes | treino de hoje | um toque registra |
| Finanças | entrou e saiu | "lanche 25" registra; investimentos em segunda tela; PIN continua |
| Notes | papel em branco | caneta no iPad |
| Library | continuar lendo | livro atual e capítulo; vira objetivo |
| Insights | sua semana | resumo aos domingos com uma sugestão |
| Inbox | o que sobrou | só o que o + não entendeu |

## iPhone e iPad

- iPhone: sem caneta e sem ferramentas de desenho no dia.
- iPad: a rota de um lado e uma folha para a caneta do outro. O iPad se apresenta como Mac no Safari, então a
  detecção usa toque múltiplo e tamanho da tela.

## Sincronização

Google Drive e Dropbox já existem no código, com criptografia. Para o Drive, falta criar o ID do cliente (GOOGLE-CLOUD.md).
Limite conhecido: o acesso do Google dura cerca de 1 hora, e o Safari pode pedir para entrar de novo. O Dropbox não tem esse limite.
Os arquivos da Library ainda não sincronizam. Firebase fica fora por enquanto: criaria um servidor para manter e refaria algo pronto.

## Etapas

1. **Hoje, + e Objetivos**, com sequência, tipos de dia e Focus pelo "Começar".
2. **Plano e temporadas**, com viagens, feriados e férias.
3. **Sincronização** testada entre iPhone e iPad.
4. **iPad com caneta.**
5. **Academy** antes da volta às aulas; depois Idiomas, Library, Projects, Música e Esportes.
6. **Finanças, Habits, Tasks, Notes, Insights e Inbox.**

Cada etapa é publicada e usada de verdade antes da próxima.

## Limite conhecido

Com o app fechado, ele não consegue enviar avisos: isso exige um servidor (decisão de 2026-11-02).

## Situação em 2026-12-22

Etapas 1, 2, 4, 5 e 6 no app. Falta a etapa 3 (contas Google e Cloudflare do dono do produto) e o teste em iPhone e iPad reais.
