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

// Concentric activity rings. rings: [{v, goal, color, label}] outer → inner
export function Rings({ rings, size = 150, stroke = 15 }) {
  const c = size / 2;
  return html`<svg class="rings" width=${size} height=${size} viewBox=${`0 0 ${size} ${size}`} role="img"
    aria-label=${rings.map(r => `${r.label} ${Math.round((r.v / (r.goal || 1)) * 100)}%`).join(', ')}>
    ${rings.map((r, i) => {
      const rad = c - stroke / 2 - i * (stroke + 4);
      const len = 2 * Math.PI * rad;
      const pct = Math.min(r.v / (r.goal || 1), 1);
      const over = r.v > r.goal;
      return html`<g>
        <circle cx=${c} cy=${c} r=${rad} fill="none" stroke=${r.color} stroke-opacity=".18" stroke-width=${stroke} />
        <circle cx=${c} cy=${c} r=${rad} fill="none" stroke=${r.color} stroke-width=${stroke} stroke-linecap="round"
          stroke-dasharray=${`${Math.max(0.001, pct * len)} ${len}`} transform=${`rotate(-90 ${c} ${c})`} class="ring-arc" />
        ${over && html`<circle cx=${c} cy=${c - rad} r=${stroke / 2 - 2} fill="#fff" fill-opacity=".5" />`}
      </g>`;
    })}
  </svg>`;
}

// Stacked bars with an optional goal line. bars: [{label, parts: [n...], title}]
export function StackBars({ bars, colors, goal, fmt = v => v, height = 170, showVals = true }) {
  const totals = bars.map(b => b.parts.reduce((a, x) => a + x, 0));
  const max = Math.max(1, goal || 0, ...totals) * 1.08;
  return html`<div class="sbars" style=${`height:${height}px`}>
    ${goal ? html`<div class="sb-goal" style=${`bottom:calc(18px + ${(goal / max).toFixed(4)} * (${height}px - 35px))`}><span>${fmt(goal)}</span></div>` : ''}
    ${bars.map((b, i) => html`<div class=${'sb' + (b.on ? ' on' : '')} title=${b.title || ''}>
      <span class="sb-v">${showVals && totals[i] ? fmt(totals[i]) : ''}</span>
      <div class="sb-c">${b.parts.map((v, j) => v > 0 && html`<div class="sb-p" style=${`height:${(v / max) * 100}%;background:${colors[j]}`}></div>`).reverse()}</div>
      <span class="sb-l">${b.label}</span>
    </div>`)}
  </div>`;
}
