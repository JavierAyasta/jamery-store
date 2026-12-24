/* Primero la red (precios al día); la copia guardada solo se usa sin conexión */
const CACHE = 'jamery-v19';
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
      }
      return res;
    }).catch(async () => (await caches.match(req)) || Response.error())
  );
});
