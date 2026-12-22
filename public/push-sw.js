/* Avisos que chegam com o app fechado. O robô manda só um código; a frase está neste aparelho. */
const abrirTextos = () =>
  new Promise((ok, falhou) => {
    const r = indexedDB.open('routig-push', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('texts');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falhou(r.error);
  });

async function textoDe(id) {
  const db = await abrirTextos();
  try {
    return await new Promise((ok, falhou) => {
      const r = db.transaction('texts').objectStore('texts').get(id);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falhou(r.error);
    });
  } finally {
    db.close();
  }
}

self.addEventListener('push', (e) => {
  e.waitUntil(
    (async () => {
      let id = '';
      try {
        id = e.data.json().id;
      } catch {
        /* sem código: mostra o aviso geral */
      }
      const t = await textoDe(id).catch(() => undefined);
      await self.registration.showNotification(t?.title ?? 'ROUTIG', {
        body: t?.body ?? (/^pt/i.test(self.navigator.language) ? 'Tem algo na sua rota agora.' : 'Something is on your route now.'),
        tag: t?.tag ?? (id || 'routig'),
        icon: 'brand/icon-192.png',
        badge: 'brand/icon-192.png',
        data: { path: t?.path ?? '/' },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = `${self.registration.scope}#${e.notification.data?.path ?? '/'}`;
  e.waitUntil(
    (async () => {
      const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const app = abertas.find((c) => c.url.startsWith(self.registration.scope));
      if (!app) return self.clients.openWindow(url);
      await app.focus();
      return app.navigate(url).catch(() => undefined);
    })(),
  );
});
