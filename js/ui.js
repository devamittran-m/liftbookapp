import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { emit } from './state.js';

const P = {
  dumbbell: 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  plus: 'M12 5v14M5 12h14',
  back: 'M15 18l-6-6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  play: 'M7 5v14l12-7Z',
  timer: 'M12 8v5l2 2M9 2h6M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16ZM13.5 6.5l4 4',
  up: 'M12 19V5M5 12l7-7 7 7',
  down: 'M12 5v14M19 12l-7 7-7-7',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  chev: 'M9 6l6 6-6 6',
  chevd: 'M6 9l6 6 6-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  upload: 'M12 20V8M7 13l5-5 5 5M5 4h14',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  note: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  minimize: 'M6 9l6 6 6-6',
  body: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 9h14M12 9v6M9 22l3-7 3 7',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  steps: 'M8 3c1.7 0 2.8 2 2.8 4.6S9.6 12.5 8 12.5 5.2 10.2 5.2 7.6 6.3 3 8 3ZM6 14.5h4v1.8a2 2 0 0 1-4 0ZM16 7c1.7 0 2.8 2 2.8 4.6s-1.2 4.9-2.8 4.9-2.8-2.3-2.8-4.9S14.3 7 16 7ZM14 18.5h4v.4a2 2 0 0 1-4 0Z',
  flame: 'M12 3c.8 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2.6 1.4-4.2 2.6-5.3.4 2 1.5 3.1 2.6 3.1 0-3.1-1.1-5 -.2-7.8Z',
  food: 'M7 3v7M5 3v5a2 2 0 0 0 4 0V3M7 10v11M17 21V3c-2.2 1-3.5 3.3-3.5 6.5V13H17',
  today: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  scale: 'M5 4h14l-1 16H6ZM9 9a3 3 0 0 1 6 0M12 9l1.5-2',
  sync: 'M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 3v4h-4M6 21v-4h4',
};

export function Icon({ n, s = 22, w = 2 }) {
  return html`<svg class="ic" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${P[n]} /></svg>`;
}

// Exercise picture. Animates between the two photos like a demo when `anim` is set.
export function ExImg({ ex, size = 44, anim = false, big = false }) {
  const [f, setF] = useState(0);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!anim || ex.img < 2) return;
    const t = setInterval(() => setF(x => (x + 1) % ex.img), 900);
    return () => clearInterval(t);
  }, [anim, ex.id]);
  if (!ex.img || err) {
    const ini = ex.n.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return html`<div class=${'exph' + (big ? ' big' : '')} style=${big ? '' : `width:${size}px;height:${size}px`}>${ini}</div>`;
  }
  if (big) {
    return html`<div class="exbig">${Array.from({ length: ex.img }, (_, k) => html`
      <img src=${`img/${ex.id}_${k}.webp`} alt="" class=${k === f ? 'on' : ''} onError=${() => setErr(true)} />`)}</div>`;
  }
  return html`<img class="exth" src=${`img/${ex.id}_0.webp`} alt="" loading="lazy" width=${size} height=${size} style=${`width:${size}px;height:${size}px`} onError=${() => setErr(true)} />`;
}

// ---------- Overlay stack (pushed screens) ----------
export const nav = { stack: [] };
export function push(screen) { nav.stack = [...nav.stack, { ...screen, key: Math.random() }]; emit(); }
export function pop() { nav.stack = nav.stack.slice(0, -1); emit(); }
export function popAll() { nav.stack = []; emit(); }
export const tabs = { set: null };
export function goTab(t) { nav.stack = []; if (tabs.set) tabs.set(t); emit(); }

export function Header({ title, left, right, sub }) {
  return html`<header class="hdr">
    <div class="hl">${left}</div>
    <div class="ht"><div>${title}</div>${sub && html`<small>${sub}</small>`}</div>
    <div class="hr">${right}</div>
  </header>`;
}
export const BackBtn = ({ onClick = pop, label = '' }) =>
  html`<button class="iconbtn" onClick=${onClick} aria-label="Back"><${Icon} n="back" />${label && html`<span>${label}</span>`}</button>`;

// ---------- Action sheet / dialogs ----------
export const sheet = { cur: null };
export function openSheet(cfg) { sheet.cur = cfg; emit(); }
export function closeSheet() { sheet.cur = null; emit(); }

export function SheetHost() {
  const c = sheet.cur;
  if (!c) return null;
  return html`<div class="scrim" onClick=${closeSheet}>
    <div class="sheet" onClick=${e => e.stopPropagation()} role="dialog">
      ${c.title && html`<div class="sh-t">${c.title}</div>`}
      ${c.body}
      ${(c.actions || []).map(a => html`<button class=${'sh-a' + (a.danger ? ' danger' : '') + (a.on ? ' on' : '')}
        onClick=${() => { closeSheet(); a.run(); }}>${a.icon && html`<${Icon} n=${a.icon} s=20 />`}<span>${a.label}</span>${a.on && html`<${Icon} n="check" s=18 />`}</button>`)}
      <button class="sh-a cancel" onClick=${closeSheet}>Cancel</button>
    </div>
  </div>`;
}

export function confirmSheet(title, label, run, danger = true) {
  openSheet({ title, actions: [{ label, danger, run }] });
}

export function promptSheet(title, initial, run, placeholder = '') {
  openSheet({ title, body: html`<${PromptBody} initial=${initial} run=${run} placeholder=${placeholder} />` });
}
function PromptBody({ initial, run, placeholder }) {
  const [v, setV] = useState(initial || '');
  const ref = useRef();
  useEffect(() => { setTimeout(() => ref.current && ref.current.focus(), 50); }, []);
  const ok = e => { e && e.preventDefault(); if (v.trim()) { closeSheet(); run(v.trim()); } };
  return html`<form class="prompt" onSubmit=${ok}>
    <input ref=${ref} value=${v} placeholder=${placeholder} onInput=${e => setV(e.target.value)} />
    <button class="btn primary" type="submit" disabled=${!v.trim()}>Save</button>
  </form>`;
}

// ---------- Toast ----------
export const toast = { msg: '', t: 0, action: null };
export function showToast(msg, action = null) {
  toast.msg = msg; toast.action = action; emit();
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { toast.msg = ''; toast.action = null; emit(); }, action ? 4500 : 2600);
}
export const ToastHost = () => toast.msg ? html`<div class="toast">${toast.msg}${toast.action && html`<button onClick=${() => { const a = toast.action; toast.msg = ''; toast.action = null; emit(); a.run(); }}>${toast.action.label}</button>`}</div>` : null;

// Decimal number field that keeps what you type ("82." stays "82.") and
// passes a number (or '') up. `show` formats the stored value for display.
export function DecInput({ value, onValue, show = v => String(v), placeholder = '' }) {
  const fmt = v => (v === '' || v == null || isNaN(v) ? '' : show(v));
  const [txt, setTxt] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(fmt(value)); }, [value]);
  return html`<input inputmode="decimal" placeholder=${placeholder} value=${txt}
    onFocus=${() => { focused.current = true; }}
    onBlur=${() => { focused.current = false; setTxt(fmt(value)); }}
    onInput=${e => {
      const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
      setTxt(t);
      const n = parseFloat(t);
      onValue(t === '' || isNaN(n) ? '' : n);
    }} />`;
}

// Big iOS-style title for the root of each tab
export function LargeHeader({ title, sub, right }) {
  return html`<header class="lhdr"><div><small>${sub || ''}</small><h1>${title}</h1></div><div class="hr">${right}</div></header>`;
}

export function Empty({ icon, title, text, children }) {
  return html`<div class="empty"><div class="empty-ic"><${Icon} n=${icon} s=30 /></div><b>${title}</b><p>${text}</p>${children}</div>`;
}
