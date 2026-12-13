import { html, useState } from '../vendor/preact-htm.js';
import { S, exOf } from './state.js';
import { Icon, Header, push, Empty } from './ui.js';
import { fmtDur, fmtBig, workoutVolume, dayKey, fmtDate } from './util.js';
import { prsIn } from './state.js';

function Calendar({ month, setMonth }) {
  const days = new Set(S.workouts.map(w => dayKey(w.start)));
  const first = new Date(month.y, month.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(month.y, month.m + 1, 0).getDate();
  const today = dayKey(Date.now());
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)];
  const mv = d => { const t = new Date(month.y, month.m + d, 1); setMonth({ y: t.getFullYear(), m: t.getMonth() }); };
  const count = [...days].filter(k => k.startsWith(`${month.y}-${String(month.m + 1).padStart(2, '0')}`)).length;
  return html`<div class="card cal">
    <div class="cal-h"><button class="iconbtn" aria-label="Previous month" onClick=${() => mv(-1)}><${Icon} n="back" /></button>
      <div><b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><small>${count} workout${count === 1 ? '' : 's'}</small></div>
      <button class="iconbtn flip" aria-label="Next month" onClick=${() => mv(1)}><${Icon} n="back" /></button></div>
    <div class="cal-g">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => html`<span class="cal-w">${d}</span>`)}
      ${cells.map(d => { if (!d) return html`<span></span>`;
        const k = `${month.y}-${String(month.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        return html`<span class=${'cal-d' + (days.has(k) ? ' on' : '') + (k === today ? ' today' : '')}>${d}</span>`; })}
    </div>
  </div>`;
}

export function WorkoutCard({ w }) {
  const unit = S.settings.unit;
  const prs = prsIn(w).length;
  return html`<button class="card wcard" onClick=${() => push({ type: 'workout', id: w.id })}>
    <div class="wc-h"><b>${w.name}</b><span class="mut">${fmtDate(w.start, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>
    <div class="wc-s"><span><small>Time</small>${fmtDur(((w.end || w.start) - w.start) / 1000)}</span><span><small>Volume</small>${fmtBig(workoutVolume(w), unit)}</span>
      ${prs > 0 && html`<span class="gold"><small>Records</small><${Icon} n="trophy" s=15 /> ${prs}</span>`}</div>
    <div class="wc-ex">${w.exercises.slice(0, 4).map(e => html`<div>${e.sets.length} × ${exOf(e.exId).n}</div>`)}
      ${w.exercises.length > 4 && html`<div class="mut">+${w.exercises.length - 4} more</div>`}</div>
  </button>`;
}

export function HistoryTab({ bare } = {}) {
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const groups = [];
  for (const w of S.workouts) {
    const label = new Date(w.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (!groups.length || groups.at(-1).label !== label) groups.push({ label, items: [] });
    groups.at(-1).items.push(w);
  }
  return html`<div class="page">
    ${!bare && html`<${Header} title="History" />`}
    <div class="pad">
      <${Calendar} month=${month} setMonth=${setMonth} />
      ${!S.workouts.length && html`<${Empty} icon="clock" title="No workouts yet" text="Finished workouts appear here with their sets, volume and records." />`}
      ${groups.map(g => html`<h3>${g.label}</h3>${g.items.map(w => html`<${WorkoutCard} key=${w.id} w=${w} />`)}`)}
    </div>
  </div>`;
}
