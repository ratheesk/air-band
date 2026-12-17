// Offline support. App code is network-first (so updates show up immediately when
// the server is running) and falls back to the cache when offline. The large
// model + WASM files are cache-first since they never change.
const CACHE = 'airband-v8';
const ASSETS = [
  './', 'index.html', 'style.css', 'app.js', 'audio.js', 'piano-audio.js', 'svg.js', 'drums-view.js', 'piano-view.js', 'manifest.webmanifest', 'icon.svg',
  'vendor/vision_bundle.mjs',
  'vendor/wasm/vision_wasm_internal.js', 'vendor/wasm/vision_wasm_internal.wasm',
  'vendor/wasm/vision_wasm_nosimd_internal.js', 'vendor/wasm/vision_wasm_nosimd_internal.wasm',
  'models/hand_landmarker.task',
];
const isStatic = url => url.pathname.includes('/vendor/') || url.pathname.includes('/models/');

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fromCache = () => caches.match(e.request, { ignoreSearch: true });
  const fromNet = () => fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  });
  e.respondWith(
    isStatic(url)
      ? fromCache().then(hit => hit || fromNet())
      : fromNet().catch(() => fromCache())
  );
});
