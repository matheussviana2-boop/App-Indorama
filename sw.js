/* Service worker — Roteiros Indorama (Univale)
   Ao publicar uma nova versão do index.html, troque o número abaixo (v2, v3...) */
const CACHE = 'roteiros-indorama-v12';
const ARQUIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Planilha (Apps Script): sempre direto na internet — o app já guarda a última cópia
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;

  // Outras páginas do repositório (ex.: dashboard.html) não passam pelo app
  if (url.origin === location.origin && /\.html$/.test(url.pathname) && !/\/index\.html$/.test(url.pathname)) return;

  // Tela do app: tenta a versão mais nova; sem internet, usa a guardada
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copia)); return r; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Ícones, manifesto e fontes: usa o guardado e atualiza em segundo plano
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.open(CACHE).then((c) => c.match(req).then((guardado) => {
        const rede = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => guardado);
        return guardado || rede;
      }))
    );
  }
});
