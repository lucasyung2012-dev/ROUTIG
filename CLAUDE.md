# ROUTIG

App pessoal de rotina para um estudante, usado no iPhone (principal) e no iPad com caneta. Junta tarefas, compromissos, hábitos, objetivos, escola, foco e caderno numa rota do dia. O objetivo é produtividade: render mais o tempo e melhorar a pessoa. Visual e parque só servem a isso. A peça central é o "+", que entende frases ditadas em português e guarda cada coisa no lugar certo.
Site: https://lucasyung2012-dev.github.io/ROUTIG/ (PWA, GitHub Pages). O repositório é público.

## Comandos (testados)
- `npm install` · `npm run dev`
- `npm run check`: tipos e testes principais, cerca de 1 min. Rode a cada mudança.
- `npx vite build && npm run telas -- <pasta>`: abre no tamanho de celular, usa o "+", passa por 21 telas e tira fotos (precisa de Playwright na máquina).
- `npx vitest run`: todos os testes, cerca de 2 min. Rode antes de publicar; em paralelo com `--shard=1/2` e `--shard=2/2`.
- Publicar = push na `main`. O Actions testa e põe no ar em alguns minutos; confira se terminou. Só com pedido do dono.
- Não envie `package-lock.json`: ele não fica no repositório.

## Estrutura
- `src/domain`: regras puras, sem tela. O "+" está em `dictate*.ts`, `heard.ts`, `talkAct.ts`, `dayTalk.ts` e `quickParse.ts`.
- `src/data`: banco local (Dexie) e o que grava. `routeRepo.ts` monta o dia.
- `src/features/<módulo>`: telas. `src/ui`: peças comuns. `src/i18n`: textos `pt.ts` e `en.ts`.
- `worker/robo.js`: robô da Cloudflare (Drive e avisos). `docs/DECISOES.md`: o que já foi aprovado.

## Convenções
- Todo texto existe em pt e en, com as mesmas chaves. Português simples, frases curtas.
- Use as cores do tema (`bg-surface`, `text-muted`, `bg-accent`). `dark:` não funciona no tema automático.
- Reaproveite `TabGrid`, `BackLink`, `Dialog`, `lookFor`/`paint`. `position: fixed` dentro de página pede `createPortal`.
- Todo erro do "+" corrigido ganha um teste com a frase real.
- Chame de "notificação", nunca de "aviso", o que toca no aparelho ou aparece no sino.
- Teste não pode depender da hora nem do dia em que roda (feriado muda o dia).
- Commits em português.

## Não pode quebrar
- Dados já gravados: mudou o banco, crie versão nova em `src/data/db.ts`. Nunca apague nem recrie dados.
- Sincronização entre aparelhos e backup.
- Frases que o "+" já entende: compare antes e depois.
- Chave secreta do Google, códigos e dados pessoais nunca entram no repositório nem na conversa.

## Gosto do dono
- Poucos botões, nada de menus que abrem e fecham, nada de burocracia. Simplificar não é tirar função.
- Ícones desenhados, sem emoji nas paradas. Cada módulo mantém a sua cor. Sem visual genérico de IA.
- O caderno é uma folha quadriculada de verdade. Sem visitantes no parque. O mundo 3D antigo (`features/park`) fica guardado até o novo ser aprovado.
- O mundo novo é a viagem de ônibus (`features/ride`): uma câmera só entre Hoje, mapa e foco, em blocos e pixel. O centro é produtividade, disciplina e responsabilidade.
- Banho, dente, refeição e dormir são de todo dia, anotados ou não (o banho faz parte de "me preparar pra dormir"): nunca viram descoberta (`everyday.ts`).
- Estar fora de casa (viagem, hotel, praia) é um período só no calendário e deixa os dias como "dia fora". O que se faz por causa da viagem (reservar, pagar, arrumar a mala) continua tarefa.
- O app não muda nada sozinho: ele avisa ou pergunta, com um botão.
- Relatório do dia só fecha quando a pessoa vai dormir. A semana vai de segunda a domingo e fecha no domingo, ao dormir.

## Regras de trabalho
- Priorize o que a pessoa percebe. Sem refatorar, somar bibliotecas ou criar documentos sem necessidade clara.
- Se o pedido agregar pouco ou houver caminho mais simples, diga isso em uma frase antes de começar.
- Decida sozinho os detalhes técnicos. Pergunte só se mudar o resultado, custar dinheiro ou for difícil de desfazer.
- Tarefa grande: definam tudo juntos antes; depois faça o bloco inteiro de uma vez, sem parar a cada pedaço para perguntar. Pequena: faça direto. Junte os ajustes numa lista só, não aos poucos.
- Só diga "pronto" depois de testar. Se tiver tela, confira no tamanho de celular e mande print.
- A mesma correção falhou duas vezes: pare, ache a causa e mude de abordagem.
- Subagentes só para partes independentes que ganhem com isso.
- Economia de uso: antes de peça grande, mostre o rumo barato (uma tela ou três linhas) e espere o sim. Uma frente por vez; no máximo duas rodadas de foto, depois o dono confere no iPhone.
- Frentes que só escrevem código rodam em modelo menor; o maior fica para planejar e julgar.
- Não apague dados, não publique e não acesse e-mail, Drive ou outros conectores sem pedido.
- Correção que vale para o futuro vira regra aqui. Mantenha este arquivo com até 60 linhas.
- Termine com: o que mudou, como testou e o próximo passo. Breve, em português simples.
