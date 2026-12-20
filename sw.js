// Service worker: permite instalar o app e abrir a interface mesmo sem internet.
// Estratégia "rede primeiro": sempre busca a versão mais nova e usa o cache só se estiver offline.
const CACHE = 'seubarriga-v8';
const ARQUIVOS = [
  './', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css',
  'vendor/supabase.js', 'vendor/jspdf.umd.min.js',
  'js/app.js', 'js/calc.js', 'js/db.js', 'js/ui.js', 'js/icones.js', 'js/pdf.js', 'js/extenso.js',
  'js/contrato-modelo.js', 'js/recibo.js', 'js/mensagens.js', 'js/assinatura.js', 'js/documentos.js', 'js/grafico.js', 'js/demo.js',
  'js/views/painel.js', 'js/views/alugueis.js', 'js/views/imoveis.js', 'js/views/inquilinos.js',
  'js/views/contratos.js', 'js/views/documentos.js', 'js/views/relatorios.js', 'js/views/config.js', 'js/views/mais.js',
  'icons/logo.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // Supabase vai direto para a rede
  e.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return resp;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
