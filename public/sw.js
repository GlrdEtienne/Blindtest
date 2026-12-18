// Service worker minimal : rend l'appli installable et la charge hors ligne.
// Réseau d'abord (pour toujours avoir la dernière version), cache en secours.
const CACHE = 'blindtest-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Pages HTML : on contourne le cache HTTP du navigateur (10 min sur GitHub Pages)
  // pour toujours charger la dernière version du jeu.
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  e.respondWith(
    fetch(e.request, isPage ? { cache: 'no-store' } : undefined)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
