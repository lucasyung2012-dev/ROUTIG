# Robô do ROUTIG: como colocar no ar

O robô é um programa pequeno na Cloudflare. Ele faz quatro coisas: **renova o acesso do Google Drive** sozinho, **manda os avisos na hora certa com o ROUTIG fechado**, **transforma a sua fala em texto** (ditado) e **monta lições** nos Estudos.

- É gratuito e não precisa de cartão. Se o site pedir cartão, pare.
- Os seus dados não passam por ele. Ele guarda só a hora de cada aviso e um código. O texto fica no aparelho.
- **Nunca mande a chave secreta do Google no chat.** Ela vai direto na Cloudflare (parte 3).

**Só quer os avisos com o app fechado?** Faça as partes 1, 2, 4, 5 e 6. A parte 3 (Google) é só para o Drive e pode ficar para depois.

É mais fácil num computador ou no iPad.

## 1. Criar o robô

1. Abra **dash.cloudflare.com** e crie uma conta (ou entre na sua).
2. Menu **Compute (Workers) → Workers & Pages → Create → Create Worker**.
3. Nome: `routig-robo`. Toque em **Deploy**.
4. Toque em **Edit code**, apague tudo, cole o conteúdo de [`robo.js`](robo.js) e toque em **Deploy**.

## 2. Criar o banco

1. Menu **Storage & Databases → D1 → Create**. Nome: `routig`.
2. Volte ao robô: **Settings → Bindings → Add → D1 database**. Em *Variable name*, escreva `DB`. Escolha `routig`. **Deploy**.

As tabelas e as chaves dos avisos nascem sozinhas.

## 3. Chaves do Google

Antes, crie o ID do cliente: [GOOGLE-CLOUD.md](../docs/GOOGLE-CLOUD.md).

No robô, **Settings → Variables and Secrets → Add**:

| Type | Name | Value |
|---|---|---|
| Text | `GOOGLE_CLIENT_ID` | o ID do cliente (termina em `.apps.googleusercontent.com`) |
| Secret | `GOOGLE_CLIENT_SECRET` | a chave secreta do cliente |

Toque em **Deploy**.

## 4. Ligar o relógio

**Settings → Triggers → Add → Cron Triggers**. Escreva `* * * * *` (a cada minuto) e salve.

## Ditado (opcional)

1. **Settings → Bindings → Add → Workers AI**. Em *Variable name*, escreva `AI`. **Deploy**.
2. Se o robô já existia, toque em **Edit code**, apague tudo, cole o [`robo.js`](robo.js) novo e toque em **Deploy**.

No endereço do robô tem que aparecer `"ditado":true`. O áudio não é guardado.

## 4c. Lições com IA (Estudos)

É grátis e não pede cartão. Sem isso, o ROUTIG ainda faz perguntas com o que você contou da aula.

1. Abra **console.groq.com**, entre com a sua conta e toque em **API Keys → Create API Key**. Nome: `routig`. Copie a chave.
2. Na Cloudflare, abra o robô: **Settings → Variables and Secrets → Add**. Tipo **Secret**, nome `GROQ_API_KEY`, valor: a chave. **Deploy**.
3. **Edit code**, apague tudo, cole o [`robo.js`](robo.js) novo e toque em **Deploy**.

No endereço do robô tem que aparecer `"aula":true`. **Nunca mande essa chave no chat.** Só vão para a IA a matéria, o assunto e o que você contou da aula.

## 5. Conferir

Abra o endereço do robô no navegador (parecido com `https://routig-robo.SEU-NOME.workers.dev`). Tem que aparecer `"banco":true`. O `"google":true` só aparece depois da parte 3.

Mande no chat **o endereço do robô** e, se já fez a parte 3, **o ID do cliente**. Os dois não são segredo. Eles entram em `src/config.ts`.

## 6. No iPhone e no iPad

1. O ROUTIG precisa estar na **Tela de Início** (Compartilhar → Adicionar à Tela de Início), no iOS 16.4 ou mais novo.
2. Abra por ali e toque em **Ativar avisos**.
3. Em **Configurações → Notificações**, toque em **Enviar um teste**.
