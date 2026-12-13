// Storage layer. Everything the app saves goes through here, so switching to
// online sync later only means replacing this file's load/save functions.

const DB_NAME = 'liftbook';
const STORE = 'kv';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function get(key) {
  const d = await db();
  return new Promise((res, rej) => {
    const r = d.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function set(key, val) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, 'readwrite');
    t.objectStore(STORE).put(val, key);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

export const KEYS = ['workouts', 'routines', 'folders', 'custom', 'settings', 'active', 'body', 'plan', 'steps', 'journal'];

export const DEFAULTS = {
  workouts: [],
  routines: [],
  folders: [],
  custom: [],
  settings: { unit: 'kg', rest: 90, distUnit: 'km', imagesCached: false, lastExport: 0 },
  active: null,
  body: [],
  plan: null,
  steps: {},
  journal: [],
};

export async function loadAll() {
  const out = {};
  for (const k of KEYS) {
    let v;
    try { v = await get(k); } catch (e) { v = undefined; }
    out[k] = v === undefined ? structuredClone(DEFAULTS[k]) : v;
  }
  out.settings = { ...DEFAULTS.settings, ...out.settings };
  return out;
}

const timers = {};
export function save(key, val, delay = 0) {
  clearTimeout(timers[key]);
  const run = () => set(key, val).catch(e => console.error('save failed', key, e));
  if (delay) timers[key] = setTimeout(run, delay);
  else run();
}

export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (e) {}
  return false;
}

export function exportData(state) {
  const data = {};
  for (const k of KEYS) if (k !== 'active') data[k] = state[k];
  return JSON.stringify({ app: 'liftbook', version: 1, exported: Date.now(), data });
}

export function parseImport(text) {
  const j = JSON.parse(text);
  if (!j || j.app !== 'liftbook' || !j.data) throw new Error('This file is not a Liftbook backup.');
  const out = {};
  for (const k of KEYS) if (k !== 'active' && j.data[k] !== undefined) out[k] = j.data[k];
  return out;
}
