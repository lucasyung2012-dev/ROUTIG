/**
 * Endereços do dono do app. Nenhum é segredo: podem ficar no repositório.
 * Vazios = o app funciona sem o robô (acesso do Google de ~1 hora, avisos só com o app aberto).
 */
export const CONFIG = {
  /** Robô na Cloudflare (worker/robo.js), sem barra no fim. */
  robotUrl: 'https://routig-robo.lucasyung2012.workers.dev',
  /** ID do cliente OAuth do Google (docs/GOOGLE-CLOUD.md). */
  googleClientId: '765791341660-utm2vq2hnr8jsvdmmncnogd1o936s7o4.apps.googleusercontent.com',
};
