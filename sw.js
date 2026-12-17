// Service worker – deixa o app funcionando offline.
// Ao publicar uma versão nova, aumente o número abaixo (v1 -> v2...).
const CACHE = 'visitas-v2';
const ARQUIVOS = [
  './', './index.html', './styles.css', './db.js', './pdf.js', './app.js',
  './manifest.webmanifest', './logo.jpg', './icon-180.png', './icon-192.png', './icon-512.png',
  './talhoes.js', './geo.js', './jspdf.umd.min.js', './jspdf.plugin.autotable.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(r => {
      if (r) return r;
      return fetch(e.request).catch(() =>
        e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    })
  );
});
