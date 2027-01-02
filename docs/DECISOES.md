# Decisões aprovadas

Registro das decisões tomadas com o dono do produto. Não mudar sem nova aprovação (Parte 34, regra 18).

| Data | Decisão |
|---|---|
| 2026-11-02 | **Ambiente:** o código é escrito no Claude Code. Build, testes e publicação rodam no GitHub Actions + GitHub Pages (grátis). O Lovable pode publicar depois, a partir do mesmo repositório. |
| 2026-11-02 | **Repositório público** (exigência do GitHub Pages no plano gratuito). Nenhum dado pessoal entra no código: os dados ficam só no aparelho. |
| 2026-11-02 | **Idioma:** português (pt-BR) principal, inglês secundário, estrutura pronta para outros idiomas. |
| 2026-11-02 | **Logo:** o PNG enviado é a referência oficial (`public/brand/routig-logo-original.png`). O gradiente da imagem (violeta → roxo → rosa, sem ciano) prevalece sobre a descrição da Parte 3.2. A versão vetorial só substitui o PNG depois de aprovada na tela de comparação (Settings → Sobre → Logo). |
| 2026-11-02 | **Recuperação:** nota final = maior(nota original, mínimo(nota da recuperação; 6,0)). Configurável por ano letivo e disciplina, com histórico do cálculo. |
| 2026-11-02 | **Bônus:** valor de 0 a 0,5 informado pelo usuário, só quando a média é maior que 6,0. Nota final = mínimo(10,0; nota + bônus). Configurável. |
| 2026-11-02 | **Notificações:** lembretes locais com o app aberto. Web Push (app fechado) só no futuro, com autorização, porque exige servidor. |
| 2026-11-02 | **Backup:** automático dentro do app + exportação manual para Arquivos (o Safari não permite gravar sozinho numa pasta). |
| 2026-11-02 | **Finanças:** criptografia com chave derivada de PIN; valores ocultos no Dashboard e na busca por padrão. |
| 2026-11-02 | **Logo vetorial aprovado** pelo dono do produto, depois da comparação com o PNG (97,9% de sobreposição). Vale em todos os aparelhos (`VECTOR_APPROVED_AT` em `src/brand/mark.ts`). O ícone do PWA continua sendo o PNG original. |
| 2026-11-03 | **Sincronização entre aparelhos (futuro, depois da Etapa 6):** pelo Google Drive da conta do usuário, mantendo o app local-first. Permissão limitada aos arquivos do próprio app; dados financeiros criptografados antes de sair do aparelho; resolução de conflitos por `rev`/`updatedAt` e histórico. Até lá, cada aparelho tem seus dados e o backup (Etapa 5) leva os dados manualmente. |
| 2026-11-03 | **Backup adiantado:** o backup completo (exportar, importar com prévia, verificação de integridade, histórico e aviso de backup desatualizado), que era da Etapa 5, entra logo depois da Etapa 1. Motivo: proteger os dados assim que o app começar a ser usado de verdade e permitir levar os dados entre aparelhos manualmente. A sincronização automática pelo Google Drive continua para depois da Etapa 6. |
| 2026-11-03 | **Desenho do Notes completo (aprovado):** marca-texto, formas (linha, seta, retângulo, círculo), fundo pautado/quadriculado/pontilhado, zoom e mover a folha, desenhar sobre imagem, laço para selecionar e mover, refazer, mais cores e cor personalizada, tela cheia no iPad, salvar como imagem. |
| 2026-11-02 | **Sem Node local:** o computador de desenvolvimento não tem Node.js. Toda verificação de tipos, testes e build acontece no GitHub Actions. |
| 2026-11-05 | **Criptografia avaliada e não incluída na Versão 1 (Parte 26.3):** o ROUTIG não criptografa o banco. Motivos: sem servidor, a chave teria de vir de um PIN de 4 a 8 números (fácil de adivinhar fora do app); esquecer o PIN perderia tudo; a busca e os índices do banco precisam do texto aberto. A proteção forte é o código do aparelho (o iPadOS/iOS guarda os dados criptografados). O PIN do app e o de Finanças são travas de tela, guardados só como hash com sal, e a tela de Segurança diz isso com todas as letras. Face ID e Touch ID ficam de fora pelo mesmo motivo. |
| 2026-11-05 | **V2 — decisões D1–D11 aprovadas pelo dono do produto (recomendações de `V2-ANALISE-E-PLANO.md`):** D1 recuperação de chave por código de recuperação + aparelho confiável (Google = identidade e transporte, não guarda a chave); D2 criptografia sempre no que sai do aparelho (Drive, backups), local como opção avançada/dados sensíveis; D3 agora só a demonstração padrão estática; Visitante personalizado, compartilhamento com permissões e colaboração depois de decidir servidor; D4 lixeira com 1 toque + Desfazer, excluir de vez com confirmação reforçada; D5 tema global + cor por módulo + presets (editor avançado depois); D6 estrutura para 5 idiomas, alemão/espanhol/mandarim depois de a interface estabilizar; D7 exterior 3D no parque, interiores como cenário 2.5D leve com painéis funcionais (3D interior só onde agrega); D8 Fitbit no fim, decidindo antes sobre dados corporais; D9 Bloqueio de Distrações como guia + estado declarado pelo usuário; D10 `drive.appdata` para sincronização + `drive.file` para backups visíveis, sujeito à prova técnica; D11 o dono cria o projeto no Google Cloud com orientação. Plano em 9 etapas (0 a 8), começando pela Etapa 0 de provas técnicas. |
| 2026-11-05 | **V2 — D7 revista pelo dono do produto:** o parque segue a especificação, com **exterior e interiores 3D** (arquitetura + painéis funcionais), mas otimizado para ficar leve e compacto: kit de peças 3D reaproveitadas e geradas em código (sem arquivos de modelo pesados), carregamento por prédio/interior só ao se aproximar ou entrar, níveis de detalhe por distância, instâncias para vegetação e repetição, qualidade adaptativa por aparelho. A Etapa 0 inclui a prova de um interior (Central de Recepção do Inbox) além do parque. |
| 2026-11-13 | **Sincronização pelo Dropbox (aprovado pelo dono do produto), substituindo o Google Drive previsto em D10:** pasta do app (Aplicativos/ROUTIG), criptografia ponta a ponta e código de recuperação iguais aos de antes, sem servidor. Motivo: o login do Dropbox com PKCE dá um token de renovação de longa duração, então a sincronização automática continua no iPhone e no iPad sem pedir login de novo (o acesso do Google dura ~1 h e a renovação silenciosa costuma ser bloqueada pelo Safari). O Google Drive fica como alternativa em Configurações. Passo a passo em `docs/DROPBOX.md`. |
| 2026-11-13 | **District (aprovado pelo dono do produto):** realismo estilizado (semi-realista) com identidade própria; movimento começa a pé (andar, correr, pular), depois bicicleta, skate mais tarde, veículos motorizados avaliados no futuro; personagem próprio do District (rig e animações próprios, separado do avatar do Campus); mistério e narrativa em aberto até o bloco de narrativa; fases 1 fundação técnica · 2 protótipo jogável · 3 Região Central · 4 mistério e investigação · 5 expansão região a região. Mesmo app, baixado à parte; progresso em banco próprio, sincronizado em arquivo separado. Plano em `docs/DISTRICT-PLANO.md`. |
| 2026-12-22 | **V3 aprovada: o app abre em Hoje (rota do dia).** Uma parada por vez tem botão. O mundo 3D (Campus e District) fica secundário: cartão no fim de Módulos, rota `/world`. Nada foi apagado. Celular com barra de baixo (Hoje, Calendar, +, Goals, Módulos). |
| 2026-12-22 | **Sequência de dias:** qualquer atividade concluída em qualquer módulo conta o dia. Duas folgas automáticas por semana. Dia livre, corrido ou fora muda quantas paradas o app pede. |
| 2026-12-22 | **Google Drive com as mesmas funções do Dropbox, para teste.** O Dropbox só sai depois que o dono do produto confirmar o Drive nos aparelhos. Limite conhecido (o mesmo da decisão de 13/11): o acesso do Google dura cerca de 1 h e pede um toque em "Reconectar". |
| 2026-12-22 | **Avisos com humor:** três frases por tipo, escolhidas por dia. Sem servidor, eles só chegam com o app aberto ou em segundo plano recente; com ele fechado, seria preciso um servidor de Web Push. |
| 2026-12-22 | **Google Drive + robô na Cloudflare (escolha do dono do produto), no lugar do Dropbox.** O robô (`worker/robo.js`) renova o acesso do Google e manda Web Push na hora certa. Firebase descartado: aviso agendado exige cartão, e o robô já resolve as duas coisas. GitHub Actions (como no Onda) descartado para avisos: atrasa cerca de 1 hora. O robô guarda só a hora e um código de cada aviso; o texto fica no aparelho. O Dropbox sai depois do teste nos aparelhos. |
| 2026-12-22 | **Efeitos sonoros (escolha do dono do produto, ouvindo):** mistura de harpa com piano, xilofone e digital próprio; sem violão, sem efeitos prontos da internet. Detalhes e crédito em [SONS.md](SONS.md). |
| 2026-12-22 | **Caneta só em tablet:** toque múltiplo e menor lado da tela com 700 px ou mais. A folha do dia é uma nota comum, para aparecer no Notes e sincronizar sem tabela nova. |
| 2026-12-22 | **Boletim colado:** cada período vira uma "Média do boletim". Período com provas lançadas à mão nunca é alterado; colar de novo atualiza só as médias do boletim. |
| 2026-12-22 | **Sons com três versões por momento e abas em silêncio** (pedido do dono do produto: estava repetitivo). |
| 2026-12-22 | **Abas voltam a ter som, com seis versões** (o dono do produto não queria silêncio, queria variedade). Todo salvamento com sucesso também toca. |
| 2026-12-22 | **Campus e District guardados (pedido do dono do produto):** fora do menu, com entrada só em Configurações → Campus. O código 3D não é mais baixado com o app, só ao abrir. Cópia completa na ramificação `arquivo/campus-3d`. |
| 2026-12-22 | **Menos portas:** Dashboard virou o "Painel" do Insights, a Inbox mora no "+" e Configurações tem seis grupos. Endereços antigos continuam funcionando. |
| 2026-12-22 | **Finanças abre no mês** (entrou, saiu, sobrou); metas, investimentos, mercado, diário e aprender ficam em "Mais de Finanças". Focus começa com um toque; o resto fica em "Personalizar". |
| 2026-12-22 | **Nada de menus que abrem (pedido do dono do produto):** `Select` mostra todas as opções como botões (`src/ui/Choice.tsx`); `<details>` e "Mais" saíram; formulários têm o nome grande em cima e quadradinhos com ícone (`SquareTabs`, `DayPick`). Não usar `<select>` nem `<details>` em telas novas. |
| 2026-12-22 | **Dica no topo:** grande e destacada na primeira visita, uma linha nas próximas, e pode ser escondida (`tips.seen`, `tips.dismissed`). A abertura pode ser revista em Configurações e em Ajuda. |
| 2026-12-22 | **A rota não guarda nada sozinha:** cada parada mora em Goals, Tasks, Calendar, Habits ou Academy. "⋯" ou segurar abre "Hoje não" (só tira do dia, `routeLogs` com `kind: 'skip'`), "Editar" e "Apagar" (Lixeira do módulo, com desfazer). |
| 2026-12-22 | **Sorteio, missões, prova dividida, filme e parque:** usam só o histórico da pessoa e listas do próprio app; sem IA e sem internet. O número no ícone só muda quando o app é aberto. |
| 2026-12-22 | **Parque interativo em 2D (`/my-park`), pedido do dono do produto:** fazer algo faz crescer o lugar daquele assunto (1ª, 5ª, 15ª e 40ª vez), e cada dia com algo feito rende uma muda para plantar. Dá para tocar, plantar e arrumar. Sem moeda, sem loja e nada murcha: o centro continua sendo fazer. Guardado em `kv.myPark`, que sincroniza. |
| 2026-12-22 | **Sequência com chama própria:** cochila quando o dia ainda não conta, muda de cor aos 7, 30 e 100 dias, tem marcos, maior sequência e o mês com os dias acesos. As missões agora aparecem sempre, mesmo sem objetivo. |
| 2026-12-22 | **Lixeira única (Configurações → Lixeira, com atalho em Módulos):** junta todos os módulos, restaura e apaga de vez, um a um ou tudo. Apagar de vez leva o que estava dentro. Cada vez deixa um bilhete em `kv` (`purged:*`) com ids e hora, que viaja na sincronização: antes, o outro aparelho devolvia o que foi apagado. Com PIN em Finanças, os nomes de lá não aparecem. |
| 2026-12-22 | **Tarefa, compromisso ou objetivo:** o editor da tarefa explica os três e troca o tipo com um toque (a tarefa vai para a Lixeira; dá para desfazer). No "+", praticar algo sem dia nem hora vira objetivo, e "até o fim das férias" vira prazo. Horário da tarefa em botões; "Sem dia" tira prazo, horário e repetição. |
| 2026-12-22 | **Missões premiam o parque:** cada missão completa vale uma muda, uma vez só (`kv.myPark.wins`). Em dezembro o parque tem luzes; na virada do ano, fogos. |
| 2026-12-22 | **Finanças e Academy por dentro:** a tela inicial mostra só o principal (o mês; o que vem e as disciplinas). O resto são 6 quadradinhos, e cada um abre sozinho (`?view=…`), sem o cartão do módulo em cima. A disciplina passou de 9 para 5 abas (Notas, Matéria, Revisar, Trabalhos, Materiais), com um período por vez; nada saiu, só mudou de lugar. |
| 2026-12-22 | **Rota sem teto curto:** dia livre traz até 8 objetivos (corrido 3, fora 1); tarefas de hoje e compromissos entram todos. "+ Parada" põe um objetivo a mais só naquele dia (`kv.routeExtra`). |
| 2026-12-22 | **Avisos:** o sino é uma janela com desenho e cor por tipo; Configurações tem 4 partes (O quê, Quando, Silêncio, Aparelho) e hora em − e +. Backup avisa no máximo uma vez por semana. |
| 2026-12-22 | **Hoje e busca:** a rota ganhou título, tempo que falta e "+ Parada"; missões vêm logo depois, e Sorteio e Parque dividem uma linha. A busca vazia mostra só os módulos em quadradinhos. |
| 2026-12-22 | **Hoje com hábitos:** hábitos saem da rota e viram bolinhas em cima dela (segurar marca, segurar de novo desmarca; toque curto só explica). Ligado a um objetivo, o hábito leva a cor dele. |
| 2026-12-22 | **Nada é fixo:** a rota é sugestão. Vem primeiro o que combina com a hora (`GoalRoute.when`, ou o costume da pessoa), e tocar em qualquer parada a puxa para agora. Tocar nunca conclui: só "Já fiz" ou "Terminei". |
| 2026-12-22 | **Caderno (`/journal`):** um por mês, com capa, folha do mês, descobertas e uma folha por dia. Hábitos, paradas e compromissos vêm dos módulos sem cópia; `journalDays` guarda só humor, sono, tela, frase e foto. Humor marca com toque, hábito só segurando, e as fitas só com o dedo deslizando para o lado, para nada mudar sem querer. |
| 2026-12-22 | **Capa e foto:** a capa tem a cor e o desenho do mês e ganha sozinha um adesivo de cada assunto feito 3 vezes ou mais. Uma foto por dia, reduzida para 1280 px antes de guardar; vídeo ficou de fora por pesar demais na sincronização. |
| 2026-12-22 | **Hábito e objetivo são a mesma coisa quando o assunto é o mesmo:** ligação à mão primeiro; sem ela, pelo nome (`habitLink.ts`). Terminar a parada marca o hábito; marcar o hábito faz o objetivo de ritmo do dia. Livro e etapas não avançam pelo hábito, porque ele não diz qual capítulo foi. Desmarcar devolve só o que foi marcado junto, e o histórico conta uma vez só. |
| 2026-12-22 | **Avisos de uma linha com emoji:** sem texto embaixo. Convite na hora que combina (um por parte do dia), aberto no Hoje já com o Começar (`/?go=goal:ID`). Tarefas sem hora viram um aviso só. |
| 2026-12-22 | **Sino por assunto:** Objetivos, Tarefas e provas, Compromissos, Hábitos, Semana e aplicativo, cada um com os avisos na ordem da hora. Os avisos com o app fechado podem ser ligados só com a Cloudflare; o Google fica para o Drive. |
| 2026-12-22 | **Caderno simples:** a folha vira só pelas setas (arrastar brigava com o gesto de voltar do iPhone). Na folha do dia: carinha, frase, o que fiz, hábitos, sono em um toque com ajuste de 30 min, horas de tela de 0 a 6+. O mês é um calendário de carinhas com uma fita por hábito. A capa abre sozinha só na primeira vez do dia. |
| 2026-12-22 | **Registro nos módulos vale para o objetivo e o hábito:** Música, Esportes e Idiomas usam `linkSession`; apagar o registro devolve tudo. O histórico conta uma vez. |
| 2026-12-22 | **Política de privacidade pública** em `public/privacidade.html`: o Google exige para publicar a tela de login. Se mudar o que o app envia ou guarda fora do aparelho, atualizar a página. |
| 2026-12-22 | **O "+" entende o dia contado** (`domain/dayTalk.ts`, `data/dayTalkRepo.ts`): o que já passou vira sono, tela, humor, gasto ou linha do caderno (`JournalDay.lines`) e marca o objetivo ou hábito do mesmo assunto; o que falta entra na rota na ordem dita (`routeExtra.order`), usando o objetivo que já existe em vez de criar tarefa repetida. Capítulos só avançam quando a pessoa diz quantos. Tudo aparece antes de guardar e pode ser desfeito. |
| 2026-12-22 | **Objetivo de leitura cria o livro na Library**, já ligado (`linkBook`); se o livro existe, só liga. |
| 2026-12-22 | **Mais de 300 desenhos pelas palavras** (`domain/glyphs.ts` e `ui/glyphIcons.ts`): cada linha é um desenho e as palavras que o chamam, em português e inglês. É só visual, calculado na hora pelo nome (`lookFor`), então vale para o que já existia e não muda dados; `RouteIcon` continua mandando nas ligações. Parada de livro fica sempre com o livro, porque o título engana. Desenhos Lucide e Lucide Lab (ISC). |
| 2026-12-24 | **Insights numa página só (pedido do dono do produto):** período em cima, o que aconteceu, descobertas, tempo por assunto, objetivos, hábitos, sono/humor/tela, módulos e uma sugestão. Sem abas: o Relatório antigo deu lugar à tela Relatórios, e o Painel voltou a ter página própria, no fim de Módulos. Só compara quando já havia registro antes. |

## Várias datas, calendário curto e uma cor por assunto (22/12/2026)

- **"+" com várias datas** (`domain/manyDates.ts`): cada data da frase vira uma coisa. Data comemorativa ocupa o dia todo; o que vem junto ("comemoração à noite") vira compromisso, com hora aproximada (manhã 9h, tarde 15h, noite 20h).
- **Calendário no celular** (`PhoneViews.tsx`): Dia, Semana, Mês, Ano e Agenda sempre à vista. A semana cabe numa tela, e tocar num dia abre ele. As temporadas ficam embaixo do mês.
- **Uma cor por assunto** (`domain/tints.ts`): a cor escolhida no hábito vale no objetivo, na parada, no calendário e no caderno. Sem cor no hábito, vale a do objetivo; sem nenhuma, a do assunto.

## Caderno com aba própria, humor nas palavras da pessoa e o mês em linhas (22/12/2026)

- **Aba:** Caderno entra na barra de baixo no lugar de Goals, que continua em Módulos.
- **Humor** (`domain/moods.ts`): a pessoa escreve ou dita como está, ou toca em até duas de dez carinhas. Cada vez fica guardada com a hora (`JournalDay.feels`). `mood` (0 a 4) passa a sair daí e serve só para comparar dias. Palavra desconhecida: o app pergunta a carinha uma vez e aprende (`kv journalMoodWords`).
- **Mês:** uma linha por dia, com os quadradinhos dos hábitos, a carinha e a frase inteira. Com mais de 3 hábitos ou frase comprida, a frase desce uma linha. Em cima, a frase do mês e os gráficos de hábitos e sono, cada um na sua escala.
- **Hoje:** o cartão do caderno mostra a folha do dia e a semana em carinhas.

## Perfil e conta juntos, Library simples, gráficos e missões (22/12/2026)

- **Perfil e conta:** uma tela só (`/settings/account`; `/settings/profile` leva para lá). O nome vem do Google quando está vazio e pode ser mudado.
- **Library:** "Livro ou link" (um link colado vira link sozinho) e "Arquivos". Referência, pasta e categoria saíram dos formulários; o que já existia continua guardado e aparece nos filtros. `LibraryItem.coverId` é a foto da capa. O app liga ao objetivo de mesmo nome e sugere tags (`domain/libraryTags.ts`).
- **Gráficos do caderno** (`journal/Charts.tsx`): hábitos empilhados nas cores de cada um, sono com a faixa de 8 a 9 h e tela, com média e um toque por dia. Embaixo, quantos dias cada hábito teve.
- **Missões:** a mais perto do fim vem destacada, com o ritmo por dia; dá para trocar por outro objetivo; completar todas vale uma muda a mais.

## Sincronização do Google sem código (22/12/2026, pedido do dono)

- Entrar com o Google já liga o aparelho (`autoJoin`). A chave dos dados fica em `routig-open-key.json`, na pasta oculta do app no Drive. Em troca da facilidade, o conteúdo deixa de ser de ponta a ponta: quem tem acesso à conta Google consegue abrir os dados. O Dropbox continua com o código até sair.
- Conta com chave antiga: um aparelho já ligado guarda a chave na pasta ao sincronizar; até lá, o outro ainda aceita o código.

## Goals sem termos confusos (22/12/2026, tabela aprovada pelo dono)

- Uma pergunta só: "Como você avança?" (toda semana, tem fim, é um livro, até um número), adivinhada pelo nome (`domain/goalWay.ts`). Dela saem o tipo guardado e o jeito na rota. Qualitativo, habilidade, área, horizonte e prioridade saíram da tela; os dados antigos continuam guardados (inclusive nível de habilidade).
- Marcos viraram **etapas** em Goals. A tela do objetivo não tem abas: progresso, etapas, como está indo, ligado a (hábito e livro de mesmo nome entram sozinhos), na rota e o que mudou.

## "+" entende ditado sem vírgula (22/12/2026)

- O ditador não põe vírgula: quem separa as coisas é o verbo e a hora (`byVerb` em `domain/dayTalk.ts`). Preposições repetidas pela hesitação são limpas.
- Uma coisa começa quando a outra acaba (`flowPast`, `flowNext`): o app completa as horas que dá para saber e marca com "≈".
- No "+", cada cartão deixa corrigir nome e hora ali mesmo e tem um X. A escolha de tipo só aparece com até duas coisas.

## Compromisso que já é o objetivo (22/12/2026)

- "Ler às 21h" ou "Kumon" no calendário valem pelo objetivo do mesmo assunto (`goalFor`): ocupam o lugar da parada dele, uma vez por dia. Prova não conta como estudo.
- Feito, o registro é do objetivo e guarda de onde veio (`of`) e os capítulos que avançou (`read`). Desmarcar devolve tudo.
- No "+", o que já aconteceu também deixa corrigir nome e hora.

## Conserto do caderno (22/12/2026)

- Linhas que o "+" guardou com restos da hora no nome se consertam sozinhas ao abrir o app (`domain/mendLines.ts`), junto com o tempo do objetivo e do hábito. Só olha de 20/12/2026 em diante. Dá para tirar esse código depois.
- Corrigir uma linha do caderno agora tem começo e fim.

## Hora por extenso e o que ainda falta (22/12/2026)

- O ditador escreve "das nove às nove e quarenta": `domain/spoken.ts` troca por algarismos só quando é mesmo hora. Depois das 19h, "às oito" é da noite.
- No caderno, o que ainda não foi feito sai de "O que eu fiz" e vai para "Ainda vem hoje".
- O prazo escrito no nome do objetivo não atrapalha mais a ligação, e o objetivo não aparece duas vezes na rota.

## Campos de número (22/12/2026)

- `Input type="number"` mostra o que a pessoa digita enquanto ela digita. Antes, apagar tudo voltava na hora para 1, e digitar 5 virava 15.
- Hábito por semana: sete botões, de 1 a 7, no lugar do teclado.

## O "+" obedece e responde (23/12/2026)

- `domain/talkAct.ts` separa ordens e perguntas do que é para adicionar; `data/talkActRepo.ts` executa, sempre com desfazer.
- Mudar e apagar mostram o que foi achado antes de fazer. Numa série, mexem só naquele dia. "Cancelar a Netflix", sem nada com esse nome, continua sendo tarefa.
- "Não fui na academia" não conta como feito. Dinheiro, dia e "quando é" respondem na hora, sem guardar nada.

## Parque: uma construção por objetivo e prêmio por voltar (23/12/2026)

- Os cinco lugares genéricos saíram. Cada objetivo vira uma construção do assunto dele (`domain/town.ts`), que dá para trocar. Livro: um andar por capítulo. Objetivo concluído: monumento dourado com data e filme.
- O que não é de objetivo vira flor no campo. Nada custa, nada murcha.
- Voltar rende: um enfeite exclusivo nos marcos 3, 7, 14, 30, 50, 100, 200 e 365; duas mudas por dia a partir do 7º seguido; duas a mais na volta depois de 4 dias fora. Prêmio ganho não se perde.
- "Arrumar o objetivo X para o horário Y" muda o que existe; sem nada parecido, vira compromisso.

## Dormir não é timer (23/12/2026)

- A parada "Dormir" tem um botão só, "Boa noite": guarda a hora na folha do dia em que a pessoa acorda (`domain/night.ts`). De manhã, "Acordei agora" fecha o sono no caderno. Entre 6h e 18h é cochilo e não conta.
- Hábito apagado sai da conta do caderno. A frase do dia que fala de um capítulo novo oferece marcá-lo no objetivo.

## "+" com título curto, quatro tipos, apagar feitos e sorteio em cartas
- **Título curto** (`quickTitle.ts`): o prazo, o motivo e as voltas ("começar a", "sei lá") saem do nome. O prazo vira `deadline` do objetivo ou o dia da tarefa; "fim das férias" vem das férias marcadas no Calendar. Nomes antigos se encurtam sozinhos (`mendGoalNames`), só quando há uma data para guardar.
- **Quatro tipos** (`KindPick`): o app sempre diz o que acha e pergunta. A escolha troca o cartão na hora e fica em `kv.quickKinds` por nome; "não, é um hábito" no fim da frase faz o mesmo.
- **Apagar o que foi feito** (`eraseRepo.ts`): cada coisa do caderno sabe de que tabela veio (`from`). Desfazer devolve as linhas mudadas, em vez de refazer a conta de cada módulo.
- **Sorteio**: três cartas (rápida, objetivo, surpresa) que cabem na hora, no tempo livre e no humor. Jogar fora ou começar muda o peso em `kv.drawTaste`.

## Consertos do uso à noite
- **Uma vez por dia:** objetivo de ritmo conta uma vez por dia nas missões, na meta da semana e no parque. Capítulos e passos contam todos.
- **Meia-noite:** "Dormir" entre 0h e 5h pertence ao fim do dia escolhido, e não ao começo; o aviso toca na virada.
- **Foco por frase:** "até 23h35" é a hora de acabar. Se o assunto é um objetivo, o foco é a parada dele, para já ficar feita no fim.
- **Foto do dia:** o X virou um lápis com Trocar e Tirar, e tirar dá para desfazer.
- **Cores das categorias:** uma lista limpa; tocar abre só aquela, com uma paleta só (os tons do tema repetiam cores da paleta).

## Consertos por módulo (dezembro de 2026)

- Notas comparadas por período e por ano, sempre na escala do ano aberto; a matéria de um ano liga na do outro pelo nome.
- Sono anda de 5 em 5 minutos (segurar corre) e o número abre o relógio do aparelho.
- Presentes atrasados do parque abrem juntos. Lugar vazio ganha mato, que sai quando algo é plantado.
- Desfazer o boletim só mexe no que ele criou ou mudou, e no que ninguém alterou depois.

## Foco, Tarefas e Projetos (dezembro de 2026)

- A sessão de foco usa a cor do módulo e três botões; "Pausar" para o relógio e "Descansar" vai para o descanso.
- Foco num projeto pergunta, no fim, se o passo da vez terminou. O primeiro passo feito põe o projeto em andamento.
- Prazo em palavras ("Amanhã", "Atrasada há 2 dias"); atrasadas passam para hoje de uma vez, com desfazer.
- Criar projeto pede nome, primeiros passos, prazo e cor. Categoria e status ficam em Sobre.

## Leitura e fotos (dezembro de 2026)

- O livro pode ser dividido em capítulos, partes, edições, páginas ou nada. Trocar a divisão recomeça a contagem, com desfazer.
- Tocar num capítulo lido abre o dia dele: mudar o dia ou desmarcar. A parada da rota acompanha. Voltar tira do dia em que foi lido.
- Toda foto passa por `usePhoto` (recortar, aproximar, girar): capa do livro, caderno, notas, desenho, perfil e capas.

## Objetivo dentro de outro (23/12/2026)

- `Goal.parentId`, um nível só. O de dentro é uma peça do maior: **dividem os mesmos dias**. Só um dos dois entra na rota por dia (`waiting`), e a vez é de quem está mais longe da própria parte da semana.
- O que se faz no de dentro conta no maior na leitura (`familyLogs`), sem gravar duas vezes; desfazer não precisa de nada a mais.
- "Toquei violão" é do maior. O de dentro só é marcado quando a frase tem uma palavra que é só dele ("slap").
- Hábito ligado pelo nome pode ser recusado (`Goal.unlinked`).

## Caderno: uma linha para cada coisa

`domain/dayRows.ts` junta, só na leitura, o que a rota, o calendário e a pessoa anotaram da mesma coisa; escreve no passado e separa o que não tem hora. Tocar em qualquer linha corrige nome e horário (`fixThing`): o que veio de outro módulo vira uma linha contada que guarda de onde veio (`ref`, `also`), então apagar continua levando junto. Nada guardado muda até a pessoa salvar.
- **Dropbox retirado (pedido do dono, 23/12/2026).** Só Google Drive + robô. Aparelho que estava no Dropbox recomeça no Google (`loadSyncState`): os dados locais ficam e só falta entrar na conta. O que está no Dropbox da pessoa não é apagado.
- **Foco pelo "+":** "tô estudando alemão" oferece "Colocar e focar". Só para música, idioma, estudo, leitura e código.

## Meu ano e minha letra (31/12/2026)
- O jogo é a vida: chefão do mês com vida, missão do ano em decisões, lista para montar. Sem moedas, loja, nível nem personagem. Não vencer não tem castigo: o chefão volta com a vida que sobrou.
- Visual de cartaz só nesta tela e na faixa do Hoje: roxo, vermelho e amarelo, letra grossa com letra de mão, a estrada de 12 meses.
- A letra da pessoa vira fonte montada no aparelho e só passa pela sincronização dela. Nunca entra no repositório.

## A viagem: Travel in Wheels (31/12/2026, em teste, ainda não publicada)
- Uma imagem só (`ride/stage.ts`) que muda de lugar na tela: dentro do ônibus no Hoje, por cima no mapa, na janela no foco. Nunca três telas nem três mundos carregados.
- O ônibus anda com cada parada e cada dia vivido, nunca volta, e para no fim da Vila do Começo até a pessoa decidir a regra da serra. A posição é calculada do que foi feito: nada novo é gravado.
- Referências do gosto da pessoa, sempre desenhadas por nós: trem de prata, blocos, guarda-chuva amarelo, trompa azul, dois sóis, holograma, salto das estrelas, trilhas de fogo. Frases da série em inglês.
- Desenho em baixa resolução, 12 quadros por segundo parado e 24 andando; para fora da tela, com a tela apagada ou com "reduzir movimento". Sem 3D no aparelho, volta a paisagem de antes.

## Dias fora de casa (02/01/2027, ainda não publicado)
- Dizer no "+" que vai estar fora ("nos dias 2, 3 e 4 vou passar no hotel", "do dia 5 ao dia 9 vou viajar", "vou passar o fim de semana na praia") vira um período só no calendário, como viagem, e a rota desses dias fica como "dia fora".
- O que se faz por causa da viagem continua tarefa: reservar, pagar, ligar, arrumar a mala.
- A ida e a volta ditas juntas são um período só: "vou viajar amanhã e volto na quarta", "viajo dia 5 e volto dia 9", "hoje e amanhã vou passar no hotel". Sítio e chácara contam como viagem. Com hora marcada ("às 6") continua compromisso.
- Em aberto, para o dono decidir: ficar ou dormir na casa de alguém conta como dia fora? "Sábado e domingo" dito no sábado é este fim de semana ou o próximo?
