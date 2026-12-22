// Service worker: l'app funziona anche senza internet.
// Con la rete chiede sempre prima i file nuovi; la copia salvata serve solo offline.
// A ogni pubblicazione cambia VERSION.
const VERSION = 'majiang-2026-12-22-2';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/gioco.css', 'css/benvenuto.css',
  'js/config.js', 'js/util.js', 'js/tessere.js', 'js/mano.js', 'js/tavolo.js', 'js/disegni-tessere.js', 'js/ui-tessere.js',
  'js/store.js', 'js/chiave.js', 'js/sync.js',
  'js/punti-riichi.js', 'js/partita-riichi.js', 'js/punti-hongkong.js', 'js/partita-hongkong.js', 'js/punti-mcr.js', 'js/partita-mcr.js',
  'js/avversari.js', 'js/lezioni-dati.js', 'js/lezioni-riichi.js', 'js/lezioni-hongkong.js', 'js/lezioni-mcr.js', 'js/esercizi-dati.js',
  'js/catalogo-motore.js', 'js/catalogo-gen.js', 'js/catalogo-riichi.js', 'js/catalogo-hongkong.js', 'js/catalogo-mcr.js',
  'js/calcolo-ui.js', 'js/prove-ui.js', 'js/viste.js', 'js/benvenuto.js', 'js/lezioni-ui.js', 'js/oggi-ui.js', 'js/home-ui.js', 'js/catalogo-ui.js', 'js/gioca.js', 'js/contapunti.js',
  'js/prontuario-dati.js', 'js/prontuario-riichi.js', 'js/prontuario-hk.js', 'js/prontuario-mcr.js', 'js/prontuario-ui.js', 'js/app.js',
  'img/icon-192.png', 'img/icon-512.png', 'img/apple-touch-icon.png',
];
// (mai nella cache: bozze/, ricerca/, prove/, tools/, collaudo/ e i font .ttf)
// cache: 'reload' scavalca la cache del browser (GitHub Pages la tiene 10 minuti): si salvano i file appena pubblicati
const fresh = u => new Request(u, { cache: 'reload' });
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE.map(fresh));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const key = req.mode === 'navigate' ? 'index.html' : req;
    // le immagini non cambiano: prima la copia salvata
    if (url.pathname.includes('/img/')) {
      const hit = await c.match(key);
      if (hit) return hit;
      const r = await fetch(req).catch(() => null);
      if (r && r.ok) c.put(key, r.clone());
      return r || new Response('', { status: 504 });
    }
    // pagina e codice: prima la rete (chiedendo al server se il file è cambiato), la copia salvata se offline o lenta
    try {
      // una richiesta di pagina intera non accetta opzioni: per quella si usa l'indirizzo
      const r = await Promise.race([fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(() => no(new Error('lento')), 5000))]);
      if (r && r.ok) c.put(key, r.clone());
      return r;
    } catch (err) {
      return (await c.match(key, { ignoreSearch: req.mode === 'navigate' })) || new Response('Offline', { status: 503 });
    }
  })());
});
