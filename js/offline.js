import { S, mutate, emit } from './state.js';

export const IMG_CACHE = 'liftbook-img-v1';
const st = { running: false, n: 0, total: 1746, done: false };

export function imageCacheState() {
  return { ...st, done: st.done || !!S.settings.imagesCached };
}

export async function cacheAllImages(onProgress) {
  if (st.running || !('caches' in window)) return;
  st.running = true;
  try {
    const names = await fetch('images.json').then(r => r.json());
    st.total = names.length; st.n = 0;
    const cache = await caches.open(IMG_CACHE);
    const queue = names.slice();
    const worker = async () => {
      while (queue.length) {
        const url = 'img/' + queue.shift();
        try {
          if (!(await cache.match(url))) {
            const r = await fetch(url);
            if (r.ok) await cache.put(url, r);
          }
        } catch (e) {}
        st.n++;
        if (st.n % 20 === 0 || st.n === st.total) onProgress && onProgress(imageCacheState());
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    st.done = true;
    mutate('settings', s => { s.imagesCached = true; });
  } finally {
    st.running = false;
    onProgress && onProgress(imageCacheState());
    emit();
  }
}

export const APP_VERSION = 7;
let reg = null;
export function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let reloading = false;
  // A new version took over: reload once so you're running it
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    reg = r;
    r.update().catch(() => {});
  }).catch(e => console.warn('SW failed', e));
  // iPhone resumes home-screen apps without reloading, so check again whenever the app comes back
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && reg) reg.update().catch(() => {});
  });
}

export async function checkForUpdate() {
  try {
    if (reg) await reg.update();
    const fresh = await fetch('sw.js', { cache: 'no-store' }).then(r => r.text());
    const m = fresh.match(/VERSION = 'v(\d+)'/);
    const latest = m ? +m[1] : APP_VERSION;
    if (latest > APP_VERSION) { location.reload(); return 'updating'; }
    return 'latest';
  } catch (e) { return 'offline'; }
}
