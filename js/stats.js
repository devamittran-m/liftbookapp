import { html, useState } from '../vendor/preact-htm.js';
import { S } from './state.js';
import { Icon, LargeHeader, push } from './ui.js';
import { StackBars } from './charts.js';
import { profile, goals, dayStats, monthKeys } from './activity.js';
import { ProgressTab } from './progress.js';
import { C } from './today.js';
import { dayKey, weekStart, fmtDate } from './util.js';

const nf = n => Math.round(n).toLocaleString();
const k = v => (v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(Math.round(v)));

function sum(days, f) { return days.reduce((a, d) => a + f(d), 0); }

export function StatsTab() {
  const [range, setRange] = useState('week');
  const [off, setOff] = useState(0);
  const [section, setSection] = useState('activity');
  const p = profile();
  const g = goals();
  const now = new Date();
  const todayKey = dayKey(Date.now());

  let title, days, bars, rows = null;
  if (range === 'week') {
    const start = weekStart(Date.now()) - off * 7 * 864e5;
    days = Array.from({ length: 7 }, (_, i) => dayStats(dayKey(start + i * 864e5 + 3600e3 * 12), p));
    title = `${fmtDate(start, { day: 'numeric', month: 'short' })} – ${fmtDate(start + 6 * 864e5, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    bars = days.map(d => ({ d, label: fmtDate(new Date(d.key + 'T12:00'), { weekday: 'short' }) }));
  } else if (range === 'month') {
    const dt = new Date(now.getFullYear(), now.getMonth() - off, 1);
    days = monthKeys(dt.getFullYear(), dt.getMonth()).map(key => dayStats(key, p));
    title = dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    bars = days.map((d, i) => ({ d, label: (i + 1) % 5 === 0 || i === 0 ? String(i + 1) : '' }));
    rows = days.filter(d => d.key <= todayKey).reverse().map(d => ({ label: fmtDate(new Date(d.key + 'T12:00'), { weekday: 'short', day: 'numeric' }), days: [d] }));
  } else {
    const y = now.getFullYear() - off;
    const months = Array.from({ length: 12 }, (_, m) => monthKeys(y, m).filter(key => key <= todayKey).map(key => dayStats(key, p)));
    days = months.flat();
    title = String(y);
    bars = months.map((ds, m) => ({ ds, label: new Date(y, m, 1).toLocaleDateString(undefined, { month: 'narrow' }) }));
    rows = months.map((ds, m) => ({ label: new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long' }), days: ds })).filter(r => r.days.length).reverse();
  }
  const past = days.filter(d => d.key <= todayKey);
  const withSteps = past.filter(d => d.steps > 0);
  const withFood = past.filter(d => d.eaten > 0);
  const tot = {
    steps: sum(past, d => d.steps), km: sum(past, d => d.km), active: sum(past, d => d.active), total: sum(past, d => d.total),
    workouts: sum(past, d => d.workouts.length), move: sum(past, d => d.moveMin), eaten: sum(withFood, d => d.eaten),
    wk: sum(past, d => d.workoutKcal), st: sum(past, d => d.stepKcal), ac: sum(past, d => d.actKcal),
  };
  const avgSteps = withSteps.length ? tot.steps / withSteps.length : 0;
  const goalDays = past.filter(d => d.steps >= g.steps).length;

  // Year view bars show the daily average for each month
  const stepBars = range === 'year'
    ? bars.map(b => ({ label: b.label, parts: [b.ds.length ? sum(b.ds, d => d.steps) / Math.max(1, b.ds.filter(d => d.steps).length || 1) : 0] }))
    : bars.map(b => ({ label: b.label, parts: [b.d.steps], on: b.d.key === todayKey }));
  const kcalBars = range === 'year'
    ? bars.map(b => ({ label: b.label, parts: [sum(b.ds, d => d.stepKcal), sum(b.ds, d => d.workoutKcal), sum(b.ds, d => d.actKcal)] }))
    : bars.map(b => ({ label: b.label, parts: [b.d.stepKcal, b.d.workoutKcal, b.d.actKcal + Math.max(0, b.d.active - b.d.stepKcal - b.d.workoutKcal - b.d.actKcal)], on: b.d.key === todayKey }));

  return html`<div class="page">
    <${LargeHeader} title="Stats" right=${html`<button class="iconbtn" aria-label="Settings" onClick=${() => push({ type: 'settings' })}><${Icon} n="gear" /></button>`} />
    <div class="seg">${[['activity', 'Activity'], ['training', 'Training']].map(([v, l]) => html`<button class=${section === v ? 'on' : ''} onClick=${() => setSection(v)}>${l}</button>`)}</div>
    ${section === 'training' ? html`<${ProgressTab} bare />` : html`<div class="pad">
      <div class="seg small">${[['week', 'Week'], ['month', 'Month'], ['year', 'Year']].map(([v, l]) => html`<button class=${range === v ? 'on' : ''} onClick=${() => { setRange(v); setOff(0); }}>${l}</button>`)}</div>
      <div class="period"><button class="iconbtn" aria-label="Previous" onClick=${() => setOff(off + 1)}><${Icon} n="back" /></button>
        <b>${title}</b><button class="iconbtn flip" aria-label="Next" disabled=${off === 0} onClick=${() => setOff(Math.max(0, off - 1))}><${Icon} n="back" /></button></div>

      <div class="kpis">
        <div class="card kpi"><span style=${`color:${C.steps}`}><${Icon} n="steps" s=18 /></span><small>Steps</small><b>${nf(tot.steps)}</b><span class="mut">avg ${nf(avgSteps)}/day · goal hit ${goalDays}×</span></div>
        <div class="card kpi"><span style=${`color:${C.active}`}><${Icon} n="flame" s=18 /></span><small>Active kcal</small><b>${nf(tot.active)}</b><span class="mut">${nf(tot.st)} steps · ${nf(tot.wk)} lifting · ${nf(tot.ac)} other</span></div>
        <div class="card kpi"><span style=${`color:${C.bmr}`}><${Icon} n="heart" s=18 /></span><small>Total burned</small><b>${nf(tot.total)}</b><span class="mut">incl. resting · ${nf(past.length ? tot.total / past.length : 0)}/day</span></div>
        <div class="card kpi"><span style=${`color:${C.move}`}><${Icon} n="dumbbell" s=18 /></span><small>Workouts</small><b>${tot.workouts}</b><span class="mut">${nf(tot.move)} move min · ${(Math.round(tot.km * 10) / 10).toLocaleString()} km walked</span></div>
      </div>
      ${withFood.length > 0 && html`<div class="card balance"><small>Calories in vs out (days with food logged)</small>
        <div><b>${nf(tot.eaten / withFood.length)}</b><span class="mut"> eaten/day</span> · <b>${nf(sum(withFood, d => d.total) / withFood.length)}</b><span class="mut"> burned/day</span></div>
        <span class=${sum(withFood, d => d.eaten - d.total) < 0 ? 'good' : 'warn'}>${sum(withFood, d => d.eaten - d.total) < 0 ? 'Deficit' : 'Surplus'} of ${nf(Math.abs(sum(withFood, d => d.eaten - d.total) / withFood.length))} kcal/day</span></div>`}

      <h3>${range === 'year' ? 'Average steps per day' : 'Steps'}</h3>
      <div class="card"><${StackBars} goal=${g.steps} colors=${[C.steps]} fmt=${k} showVals=${range !== 'month'} bars=${stepBars} /></div>

      <h3>Active calories</h3>
      <div class="card"><${StackBars} colors=${[C.steps, C.work, C.act]} fmt=${k} showVals=${range !== 'month'} goal=${range === 'year' ? 0 : g.active} bars=${kcalBars} />
        <div class="legend"><span><i style=${`background:${C.steps}`}></i>Steps</span><span><i style=${`background:${C.work}`}></i>Workouts</span><span><i style=${`background:${C.act}`}></i>Other activities</span></div></div>

      ${rows && html`<h3>${range === 'year' ? 'Monthly totals' : 'Daily totals'}</h3>
        <div class="card tbl scroll"><table>
          <thead><tr><th>${range === 'year' ? 'Month' : 'Day'}</th><th>Steps</th><th>Active</th><th>Total kcal</th><th>Eaten</th><th>Workouts</th></tr></thead>
          <tbody>${rows.map(r => html`<tr>
            <td>${r.label}</td><td>${nf(sum(r.days, d => d.steps))}</td><td>${nf(sum(r.days, d => d.active))}</td>
            <td>${nf(sum(r.days, d => d.total))}</td><td>${sum(r.days, d => d.eaten) ? nf(sum(r.days, d => d.eaten)) : '—'}</td><td>${sum(r.days, d => d.workouts.length) || '—'}</td></tr>`)}</tbody>
        </table></div>`}
      <p class="mut small">Total burned = resting energy (Mifflin-St Jeor) + active calories. If you sync Apple Health active energy, the higher of Health's figure and Liftbook's own estimate is used for that day.</p>
    </div>`}
  </div>`;
}
