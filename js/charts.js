import { html, useRef, useEffect, useState } from '../vendor/preact-htm.js';

// points: [{x: timestamp, y: number}], fmt: y -> label
export function LineChart({ points, fmt = v => v, height = 180, xfmt }) {
  const ref = useRef();
  const [w, setW] = useState(320);
  const [sel, setSel] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!points.length) return html`<div class="chart-empty" ref=${ref}>No data yet. Log this to see the chart.</div>`;
  const H = height, padL = 8, padR = 8, padT = 22, padB = 22;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5; x1 += 864e5; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.15 || Math.max(1, y1 * 0.1);
  y0 = Math.max(0, y0 - pad); y1 += pad;
  const X = x => padL + ((x - x0) / (x1 - x0)) * (w - padL - padR);
  const Y = y => padT + (1 - (y - y0) / (y1 - y0)) * (H - padT - padB);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const area = `${d}L${X(points.at(-1).x).toFixed(1)},${H - padB}L${X(points[0].x).toFixed(1)},${H - padB}Z`;
  const s = sel ?? points.length - 1;
  const sp = points[s];
  const xf = xfmt || (t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
  const onTouch = e => {
    const r = ref.current.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const dd = Math.abs(X(p.x) - cx); if (dd < bd) { bd = dd; best = i; } });
    setSel(best);
  };
  return html`<div class="chart" ref=${ref}>
    <div class="chart-val"><b>${fmt(sp.y)}</b><span>${xf(sp.x)}</span></div>
    <svg width=${w} height=${H} onTouchStart=${onTouch} onTouchMove=${onTouch} onMouseMove=${onTouch}>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--acc)" stop-opacity=".28" /><stop offset="1" stop-color="var(--acc)" stop-opacity="0" />
      </linearGradient></defs>
      <path d=${area} fill="url(#lg)" />
      <path d=${d} fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      ${points.length < 40 && points.map(p => html`<circle cx=${X(p.x)} cy=${Y(p.y)} r="3" fill="var(--acc)" />`)}
      <line x1=${X(sp.x)} x2=${X(sp.x)} y1=${padT - 6} y2=${H - padB} stroke="var(--mut)" stroke-dasharray="3 3" />
      <circle cx=${X(sp.x)} cy=${Y(sp.y)} r="6" fill="var(--bg)" stroke="var(--acc)" stroke-width="3" />
      <text x=${padL} y=${H - 5} class="ax">${xf(x0 + (xs.length === 1 ? 864e5 : 0))}</text>
      <text x=${w - padR} y=${H - 5} class="ax" text-anchor="end">${xf(x1 - (xs.length === 1 ? 864e5 : 0))}</text>
    </svg>
  </div>`;
}

// bars: [{label, v, sub?}]
export function Bars({ bars, fmt = v => v, height = 150 }) {
  const max = Math.max(1, ...bars.map(b => b.v));
  return html`<div class="bars" style=${`height:${height}px`}>
    ${bars.map(b => html`<div class="bar">
      <span class="bar-v">${b.v ? fmt(b.v) : ''}</span>
      <div class="bar-c"><div class="bar-f" style=${`height:${(b.v / max) * 100}%`}></div></div>
      <span class="bar-l">${b.label}</span>
    </div>`)}
  </div>`;
}

// rows: [{label, v}] horizontal meters
export function Meters({ rows, fmt = v => v }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return html`<div class="meters">${rows.map(r => html`<div class="meter">
    <span class="m-l">${r.label}</span>
    <div class="m-t"><div class="m-f" style=${`width:${(r.v / max) * 100}%`}></div></div>
    <span class="m-v">${fmt(r.v)}</span>
  </div>`)}</div>`;
}
