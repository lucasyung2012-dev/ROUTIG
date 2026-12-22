# Google Cloud: criar o ID do cliente (para login e sincronização)

**Atualizado: 2026-12-22.** Feito uma vez, pelo dono do app, na conta Google dele (decisão D11). Leva uns 10 minutos.

O ROUTIG usa só a **pasta oculta do próprio app** no Google Drive (escopo `drive.appdata`): não enxerga nenhum outro arquivo do Drive. Os dados vão criptografados; o Google não tem a chave.

## Passo a passo

1. Abra https://console.cloud.google.com/ e entre com a sua conta Google.
2. No topo, **Selecionar projeto → Novo projeto**. Nome: `ROUTIG`. Criar.
3. Menu **APIs e serviços → Biblioteca**. Procure **Google Drive API** e clique em **Ativar**.
4. Menu **APIs e serviços → Tela de consentimento OAuth** (ou "Google Auth Platform → Branding"):
   - Tipo de usuário: **Externo**.
   - Nome do app: `ROUTIG`; e-mail de suporte: o seu.
   - Em **Público-alvo / Usuários de teste**, adicione o seu e-mail (e de quem mais for usar).
   - Em **Escopos / Acesso a dados**, adicione: `.../auth/drive.appdata`, `openid`, `email`, `profile`.
5. Menu **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - Nome: `ROUTIG web`.
   - **Origens JavaScript autorizadas**: `https://lucasyung2012-dev.github.io`
     (se for testar no computador com o servidor local, adicione também `http://localhost:5173`).
   - **URIs de redirecionamento autorizados**: `https://lucasyung2012-dev.github.io/ROUTIG/` (com a barra no fim).
     É por ele que o iPhone e o iPad voltam para o app depois do login. O ROUTIG mostra o endereço certo no passo 1 da tela.
     (Servidor local: adicione também `http://localhost:5173/ROUTIG/`.)
   - Criar. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`) e a **chave secreta do cliente**.
     O ID não é segredo. A chave secreta vai só para a Cloudflare, nunca para o chat nem para o repositório.
6. Em **Público-alvo**, toque em **Publicar app** (sair de "Em teste"). Sem isso, o Google encerra o login a cada 7 dias.
7. Siga [o guia do robô](../worker/LEIA-ME.md). Ele usa o ID e a chave secreta.

## Ligar os aparelhos

1. No **primeiro aparelho**: Entrar com o Google → **Criar a chave** → guarde o **código de recuperação** (papel ou gerenciador de senhas). Depois, **Sincronizar agora**.
2. Em **cada outro aparelho**: Entrar com o Google (mesma conta) → digite o código de recuperação → **Ligar este aparelho** → **Sincronizar agora**.
3. A partir daí, "Sincronizar sozinho" junta os dados ao abrir o app, a cada minuto com ele na tela e ao sair dele.

## Quanto tempo dura o login

- **Com o robô:** o acesso se renova sozinho. O Google pede login de novo se você tirar o acesso na sua conta ou ficar uns 6 meses sem usar.
- **Sem o robô:** cerca de 1 hora. Quando vence, o app mostra **Reconectar**, e um toque renova.
- **Com o app "Em teste" no Google:** só entram os e-mails listados em **Usuários de teste**, e o login acaba em 7 dias.

## O que ainda não sincroniza

- Travas de PIN (são de cada aparelho).
- Registros apagados de vez sem passar pela lixeira.
