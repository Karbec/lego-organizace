// Service worker: aplikace funguje i bez internetu.
// Základ stránky se uloží při instalaci; online se vždy bere aktuální verze ze sítě,
// 3D modely a obrázky dílků se ukládají postupně, jak je prohlížíš (nebo všechny tlačítkem v aplikaci).
const SHELL = 'shell-v2', MODELS = 'ldraw-v1', IMAGES = 'images-v1';
const SHELL_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'config.js', 'data/parts.js', 'manifest.webmanifest', 'icon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'ldraw/LDConfig.ldr',
  'vendor/three.module.js', 'vendor/OrbitControls.js', 'vendor/LDrawLoader.js',
  'vendor/LDrawConditionalLineMaterial.js', 'vendor/RoomEnvironment.js', 'vendor/qrcode.js',
];
const IMAGE_HOSTS = ['cdn.rebrickable.com', 'storage.googleapis.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  const keep = [SHELL, MODELS, IMAGES];
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    await cache.put(req, res.clone());
    if (cacheName === IMAGES) trim(cache, 600);
  }
  return res;
}
// obrázky z cizích webů zabírají v kvótě hodně místa – drží se jen posledních N
async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}

// stránka: nejdřív síť (vždy aktuální verze), bez sítě uložená kopie
async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw new Error('offline');
  }
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) {
    if (url.pathname.includes('/api/')) return; // evidence ze server.py vždy živě
    if (url.pathname.includes('/ldraw/parts/')) return e.respondWith(cacheFirst(MODELS, req));
    if (req.mode === 'navigate') {
      return e.respondWith(networkFirst(new Request(new URL('./', location.href))).catch(() => caches.match('index.html')));
    }
    return e.respondWith(networkFirst(req));
  }
  if (IMAGE_HOSTS.includes(url.hostname) && req.destination === 'image') {
    e.respondWith(cacheFirst(IMAGES, req).catch(() => Response.error()));
  }
});
