// Offline support: app files are cached on install; exercise images are cached
// as they're viewed (or all at once from Settings).
const VERSION = 'v6';
const APP_CACHE = 'liftbook-app-' + VERSION;
const IMG_CACHE = 'liftbook-img-v1';
const APP_FILES = [
  './', 'index.html', 'styles.css', 'manifest.json', 'exercises.json', 'images.json',
  'vendor/preact-htm.js', 'js/app.js', 'js/state.js', 'js/store.js', 'js/util.js', 'js/ui.js',
  'js/charts.js', 'js/library.js', 'js/workout.js', 'js/history.js', 'js/progress.js',
  'js/offline.js', 'js/templates.js', 'js/plan.js', 'js/planner.js', 'js/planner-data.js', 'js/activity.js', 'js/activities.js', 'js/foods.js', 'js/parse.js', 'js/voice.js', 'js/today.js', 'js/stats.js', 'js/train.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('liftbook-app-') && k !== APP_CACHE).map(k => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/img/')) {
    e.respondWith(caches.open(IMG_CACHE).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  // App files: cache first, refresh in the background so updates arrive on next launch
  e.respondWith(caches.open(APP_CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || (e.request.mode === 'navigate' ? c.match('index.html') : Response.error());
  }));
});
