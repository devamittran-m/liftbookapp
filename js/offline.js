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

export function registerSW() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW failed', e));
  }
}
