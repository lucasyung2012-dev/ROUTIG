/** No iPhone o app fica dias na memória sem recarregar: ao voltar para a tela, procura versão nova. */
const CHECK_EVERY_MS = 60 * 60 * 1000;
export function checkOnReturn(r: Pick<ServiceWorkerRegistration, 'update'>, now: () => number = Date.now): () => void {
  let last = now();
  const look = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || now() - last < CHECK_EVERY_MS) return;
    last = now();
    void Promise.resolve(r.update()).catch(() => undefined);
  };
  document.addEventListener('visibilitychange', look);
  return () => document.removeEventListener('visibilitychange', look);
}
