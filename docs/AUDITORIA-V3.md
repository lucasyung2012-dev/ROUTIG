# Auditoria do ROUTIG (22/12/2026)

Tudo o que existe hoje, o que está bom, o que está velho e o que eu mudaria. Percorri o app num celular simulado (390 px),
vazio, como quem acabou de recomeçar. Não testei num iPhone ou iPad real, e não consigo ouvir os sons.

## Pedidos feitos nesta rodada

- **Recomeçar do zero:** botão na primeira tela das Configurações. Segurar 3 segundos apaga; soltar antes cancela.
- **Configurações, Perfil e Ajuda** ficam no topo de Módulos, antes dos cartões.
- Textos velhos da introdução e das dicas corrigidos. "Settings" e "Profile" viraram "Configurações" e "Perfil".

## 1. Introdução (7 telas)

Boas-vindas, idioma, aparência, módulos do menu, nome, últimos ajustes, tudo pronto. Tem "Pular" em todas, menos na última.

- **Problema:** são ajustes, não ajuda. Ela não mostra a rota, o "+", nem pergunta seus objetivos.
- **Proposta:** 3 telas. (1) o que é, com a rota se montando; (2) "o que você quer fazer?", já criando os objetivos;
  (3) seu primeiro dia pronto. Idioma, tema e módulos ficam só nas Configurações.

## 2. Dicas "Como funciona"

Existem 18, uma por tela. Ficam fechadas num botão; "Entendi" esconde aquela, e a Ajuda traz todas de volta.

- **Problema:** muitas explicam o jeito antigo (a da Academy manda começar pelo ano letivo e pelas disciplinas).
- **Proposta:** reescrever as que ficarem, com uma frase e um exemplo que dá para tocar.

## 3. Control Room antigo

Ainda existe. O Control Room é o conjunto dos módulos; a tela inicial dele era o **Dashboard**, que continua em Módulos.
O endereço `/control` ainda funciona e volta para o último módulo aberto.

- **Problema:** o Dashboard faz o mesmo papel do Hoje, e vazio é uma lista comprida de "nada ainda".
- **Proposta:** tirar o Dashboard do menu e levar o que ele tem de útil (números da semana) para o Insights.

## 4. Mundo 3D

- **Como abre:** Módulos, cartão "Mundo 3D" no fim da página. Abre a antiga tela inicial, com três cartões:
  Control Room, Campus e District. No Campus, um botão no alto volta para o Control Room.
- **Campus:** funciona, com os mesmos dados dos módulos. Tem sons próprios.
- **District:** não é um jogo ainda. A tela só mostra o plano.
- **Peso (medido):**
  - Só para abrir o Hoje: cerca de 1,5 MB. O Campus não é carregado nessa hora.
  - Ao abrir o Campus: cerca de 1,7 MB a mais, e cerca de 170 MB de memória em uso no teste.
  - Para funcionar sem internet, o app guarda cerca de 4,5 MB no aparelho. O 3D é 1,4 MB disso, mesmo para quem nunca abre.
  - São tamanhos descompactados; o que passa pela internet é bem menor. O 3D cai de 1,4 MB para cerca de 0,45 MB.
  - Fluidez no iPhone: não medida. Há três qualidades: baixa (30 quadros, sem sombra), média e alta.
- **Problema:** a porta repete a tela inicial antiga e oferece o Control Room, onde a pessoa já está. No celular, o mapa cobre
  o "Ir para…" e os botões ao lado.
- **Proposta:** o cartão abre direto no Campus; District fica como uma linha até existir; mapa recolhido no celular.

## 5. Sons

São 7 momentos, com 3 versões cada. Os 21 tocaram no teste, sem repetir em seguida. Trocar de aba não toca nada.

- **Onde tocam:** "+", Hoje, Focus, tarefas, hábitos, temporadas, boletim e os cartões do topo dos módulos.
- **Onde ainda não tocam o som próprio:** nas telas internas de Goals, Projects, Library, Música, Esportes, Inbox, Notes e nos
  formulários completos. Ali só há o toque do botão.

## 6. Módulos

| Módulo | Como está | O que mudaria |
|---|---|---|
| Hoje | rota, sequência, foco, folha no iPad | nada grande; ajustar com o uso |
| Calendar | mês limpo, temporadas | nada grande |
| Academy | cartão novo; por dentro, ainda disciplina, avaliação e plano | matéria aberta mostra média, próxima prova e um botão |
| Idiomas | cartão novo; página do idioma com muitas abas | revisão primeiro, resto em "mais" |
| Tasks | cartão novo; 14 controles na tela | uma lista; quadro e filtros recolhidos |
| Projects | cartão novo; 10 controles | próximo passo de cada projeto |
| Música, Esportes | cartão novo, tela curta | histórico mais visual |
| Focus | **o mais carregado:** 18 controles; já dá para começar em um toque | formulário vira "Personalizar", fechado |
| Finanças | **17 controles, 5 abas;** abre em cursos | abrir em entrou, saiu e sobrou; investimentos e cursos em segunda tela |
| Habits | cartão novo; aba de hoje | mostrar sequência e semana em bolinhas |
| Goals | gera paradas | progresso visual em cada objetivo |
| Notes | cartão novo; cadernos vazios ocupam a tela | mostrar notas primeiro |
| Library | cartão novo; armazenamento ocupa espaço | capa e progresso do livro; armazenamento vai para Configurações |
| Insights | vazio, repete "sem dados" 10 vezes | resumo da semana e uma sugestão |
| Inbox | não mudou | juntar ao "+", que faz quase o mesmo |

## 7. Configurações

São 19 itens numa lista só.

- **Proposta:** cinco grupos. Você (perfil, idioma, região), Aparência e sons (aparência, sons, acessibilidade, Campus),
  Módulos e avisos, Dados (sincronização, dispositivos, backup, importar, armazenamento), Segurança e privacidade.
  Ajuda e Sobre no fim.

## 8. Ajuda

Descreve "Início", "Control Room", "Campus" e "District", a organização antiga. Precisa ser reescrita em torno de Hoje e do "+".

## 9. Sincronização e avisos

- **Dropbox:** funciona como antes. **Google Drive e robô:** prontos no código; faltam as contas Google e Cloudflare.
- **Avisos:** só chegam com o app aberto ou recém-usado até o robô entrar no ar.

## Ordem proposta

1. Introdução nova, dicas e Ajuda.
2. Finanças e Focus por dentro.
3. Configurações em grupos, Dashboard dentro do Insights, Inbox dentro do "+".
4. Porta do mundo 3D direta no Campus e tela do celular sem sobreposição.
5. Restante dos módulos por dentro, com os sons que faltam.

## Situação em 2026-12-22

Feito: 1, 2, 3 e 5. No lugar da etapa 4, o dono do produto pediu para guardar o mundo 3D: ele saiu do menu, não é
baixado com o app e tem cópia na ramificação `arquivo/campus-3d`. A sobreposição do mapa no celular continua lá.
A parte de cima deste documento descreve o app **antes** dessas mudanças.
