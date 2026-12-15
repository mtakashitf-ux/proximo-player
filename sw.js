// Guarda o app no aparelho para abrir sem internet.
// Ao alterar qualquer arquivo do app, aumente o número da versão.
const VERSAO = 'proximo-player-1';
const ARQUIVOS = [
  './', 'index.html', 'estilo.css', 'logica.js', 'app.js', 'manifest.webmanifest',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-mascara-512.png',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((nomes) => Promise.all(
    nomes.filter((n) => n.startsWith('proximo-player-') && n !== VERSAO).map((n) => caches.delete(n)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (ev) => {
  if (ev.request.method !== 'GET' || !ev.request.url.startsWith(self.location.origin)) return;
  ev.respondWith(caches.open(VERSAO).then(async (c) => {
    const salvo = await c.match(ev.request, { ignoreSearch: true });
    return salvo ?? fetch(ev.request); // só usa a rede se o aparelho tiver limpado o cache
  }));
});
