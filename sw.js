// Modo sin internet: guarda todos los archivos de la app la primera vez y los sirve desde el teléfono.
// Al cambiar cualquier archivo de la app, sube VERSION para que el teléfono descargue la nueva versión.
const VERSION = 'mi-dinero-2.7.0';
const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/archivos.js',
  './js/calc.js',
  './js/cuentas.js',
  './js/fijos.js',
  './js/db.js',
  './js/dinero.js',
  './js/divisas.js',
  './js/estado.js',
  './js/formularios.js',
  './js/foto.js',
  './js/graficas.js',
  './js/inversiones.js',
  './js/modulos.js',
  './js/monedas.js',
  './js/pantallas.js',
  './js/pin.js',
  './js/ui.js',
  './js/viajes.js',
  './js/xlsx.js',
  './js/zip.js',
  './icons/icono-192.png',
  './icons/icono-512.png',
  './icons/icono-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))));
  // Primera instalación: activa de inmediato. Actualizaciones: esperan a que el usuario toque «Actualizar».
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (req.mode === 'navigate') {
      return (await cache.match('./index.html')) || fetch(req);
    }
    const guardado = await cache.match(req, { ignoreSearch: true });
    if (guardado) return guardado;
    try {
      return await fetch(req);
    } catch {
      return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
