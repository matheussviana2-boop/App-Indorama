/* Service worker — Roteiros Indorama (Univale)
   Ao publicar uma nova versão do index.html, troque o número abaixo (v2, v3...) */
const CACHE = 'roteiros-indorama-v15';
const ARQUIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'roteiros-avisos').map((k) => caches.delete(k))))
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

/* ---------- Avisos de autorização de transporte ---------- */
// Com o app instalado, o Android pode acordar o app de tempos em tempos (sincronização periódica)
// para checar novas autorizações e avisar o motorista mesmo com o app fechado.
const TURNO_NOME = { M: 'Manhã', T: 'Tarde', N: 'Noite' };
function hojeSW() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function checarAutorizacoes() {
  const c = await caches.open('roteiros-avisos');
  const rs = await c.match('./__sessao'); if (!rs) return;
  const ses = await rs.json(); if (!ses || !ses.token || !ses.api) return;
  const ra = await c.match('./__avisados');
  const ja = new Set(ra ? await ra.json() : []);
  const r = await fetch(ses.api + '?api=dados&token=' + encodeURIComponent(ses.token) + '&_=' + Date.now());
  const j = await r.json(); if (!j.ok || !j.data) return;
  const hoje = hojeSW();
  const chave = (a) => a.id + '|' + a.grupo + a.roteiro + a.turno + '|' + a.ini;
  const novas = (j.data.aut || []).filter((a) => a.fim >= hoje && !ja.has(chave(a)));
  if (!novas.length) return;
  const dia = (a) => { const d = a.ini < hoje ? hoje : a.ini; return d === hoje ? 'hoje' : d.slice(8, 10) + '/' + d.slice(5, 7); };
  const corpo = (a) => `${a.nome} · ${a.grupo} R${a.roteiro} · ${TURNO_NOME[a.turno] || ''} · ${dia(a)}`;
  if (novas.length <= 3) await Promise.all(novas.map((a) => self.registration.showNotification('Nova autorização de transporte', { body: corpo(a), icon: 'icon-192.png', badge: 'icon-192.png', tag: chave(a), data: { url: './' } })));
  else await self.registration.showNotification(novas.length + ' novas autorizações de transporte', { body: novas.slice(0, 3).map(corpo).join('\n') + '\n…', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'autorizacoes', data: { url: './' } });
  await c.put('./__avisados', new Response(JSON.stringify(Array.from(ja).concat(novas.map(chave)).slice(-300))));
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'autorizacoes') e.waitUntil(checarAutorizacoes().catch(() => {})); });

// Tocar no aviso abre o app
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => 'focus' in x);
    return c ? c.focus() : self.clients.openWindow('./');
  }));
});
