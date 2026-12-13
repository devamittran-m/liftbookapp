import { html, useState, useEffect, useMemo } from '../vendor/preact-htm.js';
import { S, mutate, put, exOf } from './state.js';
import { Icon, LargeHeader, Header, BackBtn, push, pop, openSheet, confirmSheet, promptSheet, showToast, goTab } from './ui.js';
import { Rings, StackBars } from './charts.js';
import { MicFab, startVoice } from './voice.js';
import {
  profile, hasProfile, goals, dayStats, keysBack, setSteps, addSteps, addEntry, removeEntry, parseHealth, applyHealth,
  stepsKcal, bmrDay, workoutKcal, workoutMin,
} from './activity.js';
import { FOODS } from './foods.js';
import { ACTS, activityKcal } from './activities.js';
import { nutrition, buildWeek, weekIndex, sessionToWorkout, completedDays } from './planner.js';
import { dayKey, fmtDate, fmtTime, fmtW, uid, KG_PER_LB, unlockAudio } from './util.js';

export const C = { steps: '#22c55e', active: '#ff6a2b', move: '#0a84ff', bmr: '#a1a1aa', work: '#8b5cf6', act: '#f59e0b' };
const nf = n => Math.round(n).toLocaleString();

// ---------- Today ----------
export function TodayTab() {
  const key = dayKey(Date.now());
  const p = profile();
  const d = dayStats(key, p);
  const g = goals();
  const n = S.plan ? nutrition(S.plan.profile, S.plan.kcalAdj || 0) : null;
  const target = n ? n.kcal : p && p.cm ? Math.round(bmrDay(p) * 1.4 / 10) * 10 : 0;
  const week = keysBack(7).map(k => dayStats(k, p));
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60000); return () => clearInterval(t); }, []);

  // Today's planned session
  let planned = null;
  if (S.plan) {
    const wk = weekIndex(S.plan);
    const W = buildWeek(S.plan, wk);
    const wd = (new Date().getDay() + 6) % 7;
    const day = W.days.find(x => x.weekday === wd);
    if (day) planned = { W, day, done: completedDays(S.plan, wk)[day.dayIdx] };
  }
  const startPlanned = () => {
    const go = () => { unlockAudio(); put('active', sessionToWorkout(S.plan, planned.W, planned.day)); };
    if (S.active) confirmSheet('You have a workout in progress. Discard it and start this one?', 'Discard and start', go); else go();
  };

  const timeline = [
    ...d.workouts.map(w => ({ t: w.start, icon: 'dumbbell', color: C.work, title: w.name, sub: `${Math.round(workoutMin(w))} min`, kcal: workoutKcal(w, p), open: () => push({ type: 'workout', id: w.id }) })),
    ...d.acts.map(e => ({ t: e.t, icon: 'heart', color: C.act, title: e.name, sub: `${e.min ? e.min + ' min' : ''}${e.dist ? ` · ${Math.round(e.dist * 10) / 10} km` : ''}`, kcal: e.kcal, del: e.id })),
    ...d.foods.map(e => ({ t: e.t, icon: 'food', color: C.steps, title: e.name, sub: `${e.meal ? e.meal[0].toUpperCase() + e.meal.slice(1) + ' · ' : ''}${e.qty || ''}${e.p ? ` · ${Math.round(e.p)} g protein` : ''}`, kcal: e.kcal, food: true, del: e.id })),
  ].sort((a, b) => b.t - a.t);

  return html`<div class="page today">
    <${LargeHeader} title="Today" sub=${fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}
      right=${html`<button class="iconbtn" aria-label="Settings" onClick=${() => push({ type: 'settings' })}><${Icon} n="gear" /></button>`} />
    <div class="pad">
      ${!hasProfile() && html`<button class="card nudge" onClick=${() => push({ type: 'profile' })}><${Icon} n="info" s=20 />
        <span><b>Add your height, age and weight</b><small>Needed to work out calories burned.</small></span><${Icon} n="chev" s=18 /></button>`}

      <div class="card ringcard">
        <${Rings} rings=${[
          { v: d.steps, goal: g.steps, color: C.steps, label: 'Steps' },
          { v: d.active, goal: g.active, color: C.active, label: 'Active calories' },
          { v: d.moveMin, goal: g.move, color: C.move, label: 'Move minutes' },
        ]} />
        <div class="ring-leg">
          <div><span class="dotc" style=${`background:${C.steps}`}></span><b>${nf(d.steps)}</b><small>/ ${nf(g.steps)} steps</small></div>
          <div><span class="dotc" style=${`background:${C.active}`}></span><b>${nf(d.active)}</b><small>/ ${nf(g.active)} active kcal</small></div>
          <div><span class="dotc" style=${`background:${C.move}`}></span><b>${d.moveMin}</b><small>/ ${g.move} move min</small></div>
        </div>
      </div>

      <div class="tiles">
        <button class="card tile" onClick=${() => push({ type: 'steps' })}>
          <span class="t-ic" style=${`color:${C.steps}`}><${Icon} n="steps" s=20 /></span><small>Steps</small><b>${nf(d.steps)}</b>
          <span class="mut">${(Math.round(d.km * 10) / 10).toFixed(1)} km · ${nf(d.stepKcal)} kcal</span></button>
        <button class="card tile" onClick=${() => goTab('stats')}>
          <span class="t-ic" style=${`color:${C.active}`}><${Icon} n="flame" s=20 /></span><small>Burned so far</small><b>${nf(d.total)}</b>
          <span class="mut">${nf(d.bmr)} resting + ${nf(d.active)} active</span></button>
      </div>

      <div class="card eat">
        <div class="eat-h"><div><small>Eaten</small><b>${nf(d.eaten)}</b><span class="mut"> / ${target ? nf(target) : '—'} kcal</span></div>
          <button class="btn sm" onClick=${() => push({ type: 'food' })}><${Icon} n="plus" s=16 /> Food</button></div>
        ${target > 0 && html`<div class="m-t big"><div class="m-f" style=${`width:${Math.min(100, (d.eaten / target) * 100)}%;background:${d.eaten > target ? 'var(--bad)' : C.steps}`}></div></div>`}
        <div class="macros">
          <span>Protein <b>${d.protein}${n ? ` / ${n.protein}` : ''} g</b></span><span>Carbs <b>${d.carbs} g</b></span><span>Fat <b>${d.fat} g</b></span>
          ${target > 0 && html`<span class="mut">${d.eaten <= target ? `${nf(target - d.eaten)} kcal left` : `${nf(d.eaten - target)} over`}</span>`}
        </div>
      </div>

      ${S.active ? html`<div class="card sess"><div><small>Workout in progress</small><b>${S.active.name}</b></div>
          <span class="mut">Tap the bar below to resume</span></div>`
        : planned && html`<div class="card sess"><div><small>${planned.done ? 'Done today' : "Today's plan"}</small><b>${planned.day.name}</b>
          <span class="mut">${planned.day.items.length} exercises · ~${planned.day.estMin} min</span></div>
          ${planned.done ? html`<button class="btn sm" onClick=${() => push({ type: 'workout', id: planned.done })}>View</button>`
            : html`<button class="btn primary sm" onClick=${startPlanned}>Start</button>`}</div>`}

      <div class="quick">
        <button onClick=${() => push({ type: 'food' })}><span style=${`background:${C.steps}`}><${Icon} n="food" s=20 /></span>Food</button>
        <button onClick=${() => push({ type: 'activityLog' })}><span style=${`background:${C.act}`}><${Icon} n="heart" s=20 /></span>Activity</button>
        <button onClick=${() => push({ type: 'steps' })}><span style=${`background:${C.move}`}><${Icon} n="steps" s=20 /></span>Steps</button>
        <button onClick=${() => logWeight()}><span style="background:#64748b"><${Icon} n="scale" s=20 /></span>Weight</button>
      </div>

      <div class="sec-h"><h3>Last 7 days</h3><button class="txtbtn small" onClick=${() => goTab('stats')}>All stats</button></div>
      <div class="card"><${StackBars} height=${140} goal=${g.steps} colors=${[C.steps]} fmt=${v => (v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v))}
        bars=${week.map(w => ({ label: fmtDate(new Date(w.key + 'T12:00'), { weekday: 'narrow' }), parts: [w.steps], on: w.key === key }))} />
        <p class="mut small">Steps per day · goal ${nf(g.steps)}</p></div>

      <h3>Timeline</h3>
      ${!timeline.length && html`<p class="mut">Nothing logged yet today. Tap the blue mic and say something like “2 eggs and a coffee” or “walked 20 minutes”.</p>`}
      <div class="tl">${timeline.map(it => html`<div class="tl-i">
        <span class="tl-ic" style=${`background:${it.color}`}><${Icon} n=${it.icon} s=16 /></span>
        <button class="tl-b" onClick=${it.open || (() => it.del && confirmSheet(`Delete "${it.title}"?`, 'Delete', () => removeEntry(it.del)))}>
          <b>${it.title}</b><small>${fmtTime(it.t)}${it.sub ? ' · ' + it.sub : ''}</small></button>
        ${it.kcal != null && html`<span class=${'tl-k' + (it.food ? ' in' : '')}>${it.food ? '+' : '−'}${nf(it.kcal)}</span>`}
      </div>`)}</div>
    </div>
    <${MicFab} mode="general" />
  </div>`;
}

function logWeight() {
  const u = S.settings.unit;
  promptSheet(`Body weight (${u})`, '', v => {
    const n = parseFloat(v.replace(',', '.'));
    if (!n) return;
    mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg: u === 'lbs' ? n * KG_PER_LB : n }); });
    showToast('Weight logged');
  }, 'e.g. 78.4');
}

// ---------- Profile (when there's no plan) ----------
export function ProfileSetup() {
  const p0 = { sex: 'male', age: '', cm: '', ...(S.settings.profile || {}), ...((S.plan && S.plan.profile) || {}) };
  const latest = S.body.slice().sort((a, b) => b.t - a.t)[0];
  const lbs = S.settings.unit === 'lbs';
  const [p, setP] = useState(p0);
  const [kg, setKg] = useState(latest ? latest.kg : p0.kg || '');
  const save = () => {
    if (!(p.age > 10 && p.cm > 100 && kg > 30)) { showToast('Fill in age, height and weight'); return; }
    mutate('settings', s => { s.profile = { sex: p.sex, age: +p.age, cm: +p.cm }; });
    if (S.plan) mutate('plan', pl => { Object.assign(pl.profile, { sex: p.sex, age: +p.age, cm: +p.cm }); });
    if (!latest || Math.abs(latest.kg - kg) > 0.05) mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg: +kg }); });
    pop(); showToast('Saved');
  };
  return html`<div class="page">
    <${Header} title="Your details" left=${html`<${BackBtn} />`} right=${html`<button class="txtbtn" onClick=${save}>Save</button>`} />
    <div class="pad form">
      <div class="lbl">Sex<div class="seg small inline wrap">${[['male', 'Male'], ['female', 'Female']].map(([v, l]) => html`<button class=${p.sex === v ? 'on' : ''} onClick=${() => setP({ ...p, sex: v })}>${l}</button>`)}</div></div>
      <label>Age<input inputmode="numeric" value=${p.age} onInput=${e => setP({ ...p, age: e.target.value.replace(/\D/g, '') })} /></label>
      <label>Height (cm)<input inputmode="numeric" value=${p.cm} onInput=${e => setP({ ...p, cm: e.target.value.replace(/\D/g, '') })} /></label>
      <label>Weight (${S.settings.unit})<input inputmode="decimal" value=${kg === '' ? '' : Math.round((lbs ? kg / KG_PER_LB : kg) * 10) / 10}
        onInput=${e => { const v = parseFloat(e.target.value.replace(',', '.')); setKg(isNaN(v) ? '' : lbs ? v * KG_PER_LB : v); }} /></label>
      <p class="mut small">Used for resting calories (Mifflin-St Jeor), step length and activity calories. Stays on this phone.</p>
      <button class="btn primary wide big" onClick=${save}>Save</button>
    </div>
  </div>`;
}

// ---------- Steps ----------
export function StepsScreen() {
  const key = dayKey(Date.now());
  const p = profile();
  const g = goals();
  const d = dayStats(key, p);
  const [v, setV] = useState('');
  const days = keysBack(30).map(k => dayStats(k, p));
  const avg = Math.round(days.reduce((a, x) => a + x.steps, 0) / Math.max(1, days.filter(x => x.steps).length));
  const save = mode => {
    const n = parseInt(v.replace(/\D/g, ''), 10);
    if (!n && n !== 0) return;
    if (mode === 'set') setSteps(key, { steps: n, src: 'manual' }); else addSteps(key, n);
    setV(''); showToast(mode === 'set' ? 'Steps updated' : `Added ${n.toLocaleString()} steps`);
  };
  return html`<div class="page">
    <${Header} title="Steps" left=${html`<${BackBtn} />`} />
    <div class="pad">
      <div class="card stephero">
        <${Rings} size=${120} stroke=${14} rings=${[{ v: d.steps, goal: g.steps, color: C.steps, label: 'Steps' }]} />
        <div><b>${nf(d.steps)}</b><small>of ${nf(g.steps)} steps</small>
          <span class="mut">${(Math.round(d.km * 10) / 10).toFixed(1)} km · ${nf(d.stepKcal)} kcal${d.healthKcal ? ` · Health active ${nf(d.healthKcal)} kcal` : ''}</span>
          ${d.stepSrc && html`<span class="mut small">Source: ${d.stepSrc === 'health' ? 'Apple Health' : d.stepSrc === 'voice' ? 'voice' : 'entered by you'}</span>`}</div>
      </div>
      <button class="btn primary wide big" onClick=${() => push({ type: 'health' })}><${Icon} n="sync" s=20 /> Sync from Apple Health</button>
      <form class="inline-form" onSubmit=${e => { e.preventDefault(); save('add'); }}>
        <input inputmode="numeric" placeholder="Steps" value=${v} onInput=${e => setV(e.target.value)} />
        <button class="btn sm" type="button" onClick=${() => save('set')}>Set total</button>
        <button class="btn primary sm" type="submit">Add</button>
      </form>
      <h3>Last 30 days</h3>
      <div class="card"><${StackBars} height=${160} goal=${g.steps} colors=${[C.steps]} showVals=${false} fmt=${v => (v / 1000).toFixed(0) + 'k'}
        bars=${days.map((x, i) => ({ label: i % 5 === 4 ? String(+x.key.slice(8)) : '', parts: [x.steps], on: x.key === key }))} />
        <p class="mut small">Average ${nf(avg || 0)} steps on days with data · goal line ${nf(g.steps)}</p></div>
      <p class="mut small">Calories from steps use your height for step length and about 0.52 kcal per kg per km above resting (≈3.5 MET walking, 2024 Compendium of Physical Activities).</p>
    </div>
  </div>`;
}

// ---------- Apple Health sync via Shortcuts ----------
const SC_NAME = 'Liftbook Health';
export function HealthSync() {
  const [txt, setTxt] = useState('');
  const [msg, setMsg] = useState('');
  const doImport = text => {
    const parsed = parseHealth(text);
    const n = Object.keys(parsed).length;
    if (!n) { setMsg('Couldn\'t find step numbers in that text. It should look like "steps 8432".'); return; }
    applyHealth(parsed);
    const today = parsed[dayKey(Date.now())];
    showToast(today && today.steps != null ? `Synced ${today.steps.toLocaleString()} steps` : `Synced ${n} day${n > 1 ? 's' : ''}`);
    mutate('settings', s => { s.healthSynced = Date.now(); });
    pop();
  };
  const paste = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) doImport(t); else setMsg('Clipboard is empty. Run the shortcut first.'); }
    catch (e) { setMsg('Paste was blocked. Long-press the box below and choose Paste.'); }
  };
  const run = () => { mutate('settings', s => { s.healthAwait = Date.now(); }); location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SC_NAME)}`; };
  return html`<div class="page">
    <${Header} title="Apple Health" left=${html`<${BackBtn} />`} />
    <div class="pad prose">
      <p>iPhone doesn't let web apps read Health directly, so a small Shortcut copies today's numbers for Liftbook to paste in.</p>
      <div class="row-btns stack">
        <button class="btn primary wide" onClick=${run}><${Icon} n="play" s=18 /> 1. Run “${SC_NAME}”</button>
        <button class="btn primary wide" onClick=${paste}><${Icon} n="download" s=18 /> 2. Paste & import</button>
      </div>
      ${msg && html`<p class="warn">${msg}</p>`}
      <textarea class="pastebox" rows="3" placeholder="…or paste here, e.g. steps 8432" value=${txt} onInput=${e => setTxt(e.target.value)}></textarea>
      ${txt && html`<button class="btn wide" onClick=${() => doImport(txt)}>Import pasted text</button>`}
      <h3>One-time setup (2 minutes)</h3>
      <ol class="steps">
        <li>Open the <b>Shortcuts</b> app, tap <b>+</b>, and name the shortcut <b>${SC_NAME}</b> exactly.</li>
        <li>Add <b>Find Health Samples</b>. Set: Type <b>is Steps</b>, Start Date <b>is Today</b>.</li>
        <li>Add <b>Calculate Statistics</b> → <b>Sum</b> of the Health Samples.</li>
        <li>Optional: add another <b>Find Health Samples</b> with Type <b>is Active Energy</b>, Start Date <b>is Today</b>, then <b>Calculate Statistics</b> → <b>Sum</b>.</li>
        <li>Add a <b>Text</b> action and type <code>steps </code> then insert the first Statistics result. If you did step 4, add a new line <code>active </code> and the second result.</li>
        <li>Add <b>Copy to Clipboard</b>. Run it once and allow Health access.</li>
      </ol>
      <p class="mut small">Then each time: tap 1 (runs the shortcut), tap “◀ Liftbook” at the top left to come back, and tap 2. You can also put the shortcut on your Home Screen or run it with Siri.</p>
      <p class="mut small">Several days at once: lines like <code>2026-12-12 9120 420</code> (date, steps, active kcal) are understood too.</p>
    </div>
  </div>`;
}

// ---------- Food log ----------
export function FoodLog() {
  const [q, setQ] = useState('');
  const [pick, setPick] = useState(null);
  const [qty, setQty] = useState('1');
  const [custom, setCustom] = useState({ name: '', kcal: '', p: '' });
  const hour = new Date().getHours();
  const [meal, setMeal] = useState(hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snack');
  const list = useMemo(() => {
    const w = q.toLowerCase().trim();
    return (w ? FOODS.filter(f => f.n.toLowerCase().includes(w) || f.alias.some(a => a.includes(w))) : FOODS).slice(0, 40);
  }, [q]);
  const recent = [...new Map((S.journal || []).filter(e => e.kind === 'food').slice(-30).reverse().map(e => [e.name, e])).values()].slice(0, 6);
  const add = (e, close = true) => { addEntry({ kind: 'food', meal, ...e }); showToast(`Logged ${e.name}`); if (close) pop(); };
  const m = +qty || 1;
  return html`<div class="page">
    <${Header} title="Log food" left=${html`<${BackBtn} />`} right=${html`<button class="iconbtn" aria-label="Voice" onClick=${() => startVoice('general')}><${Icon} n="mic" /></button>`} />
    <div class="pad">
      <div class="seg small">${['breakfast', 'lunch', 'dinner', 'snack'].map(x => html`<button class=${meal === x ? 'on' : ''} onClick=${() => setMeal(x)}>${x[0].toUpperCase() + x.slice(1)}</button>`)}</div>
      ${pick ? html`<div class="card pickf">
          <b>${pick.n}</b><span class="mut">${pick.kcal} kcal · ${pick.p} g protein per ${pick.serving}</span>
          <div class="inline-form"><input inputmode="decimal" value=${qty} onInput=${e => setQty(e.target.value.replace(',', '.'))} /><span class="mut">× ${pick.serving}</span></div>
          <p><b>${Math.round(pick.kcal * m)} kcal</b> · ${Math.round(pick.p * m)} g protein · ${Math.round(pick.c * m)} g carbs · ${Math.round(pick.f * m)} g fat</p>
          <div class="row-btns"><button class="btn sm" onClick=${() => setPick(null)}>Back</button>
            <button class="btn primary sm" onClick=${() => add({ name: pick.n, kcal: Math.round(pick.kcal * m), p: +(pick.p * m).toFixed(1), c: +(pick.c * m).toFixed(1), f: +(pick.f * m).toFixed(1), qty: `${m} ${pick.serving}` })}>Add</button></div>
        </div>` : html`
        <label class="search"><${Icon} n="search" s=18 /><input type="search" placeholder="Search foods" value=${q} onInput=${e => setQ(e.target.value)} /></label>
        ${!q && recent.length > 0 && html`<h3>Recent</h3><div class="card list">${recent.map(e => html`<button class="li" onClick=${() => add({ name: e.name, kcal: e.kcal, p: e.p, c: e.c, f: e.f, qty: e.qty })}>
          <span>${e.name}</span><small class="mut">${e.kcal} kcal</small><${Icon} n="plus" s=16 /></button>`)}</div>`}
        <h3>${q ? 'Results' : 'Common foods'}</h3>
        <div class="card list">${list.map(f => html`<button class="li" onClick=${() => { setPick(f); setQty('1'); }}>
          <span>${f.n}</span><small class="mut">${f.kcal} kcal / ${f.serving}</small><${Icon} n="chev" s=16 /></button>`)}</div>
        <h3>Something else</h3>
        <div class="card form">
          <label>Name<input value=${custom.name} placeholder="e.g. Office canteen thali" onInput=${e => setCustom({ ...custom, name: e.target.value })} /></label>
          <div class="two"><label>Calories<input inputmode="numeric" value=${custom.kcal} onInput=${e => setCustom({ ...custom, kcal: e.target.value.replace(/\D/g, '') })} /></label>
            <label>Protein (g)<input inputmode="numeric" value=${custom.p} onInput=${e => setCustom({ ...custom, p: e.target.value.replace(/\D/g, '') })} /></label></div>
          <button class="btn primary wide" disabled=${!custom.name || !custom.kcal} onClick=${() => add({ name: custom.name, kcal: +custom.kcal, p: +custom.p || 0, c: 0, f: 0 })}>Add</button>
        </div>
        <p class="mut small">Values are typical averages (USDA FoodData Central, Indian Food Composition Tables). Portions vary, so treat them as estimates.</p>`}
    </div>
  </div>`;
}

// ---------- Activity log ----------
export function ActivityLog() {
  const p = profile();
  const kg = (p && p.kg) || 70;
  const [act, setAct] = useState(ACTS[0]);
  const [min, setMin] = useState('30');
  const [kcal, setKcal] = useState('');
  const est = activityKcal(act.met, kg, +min || 0);
  const save = () => {
    addEntry({ kind: 'activity', name: act.n, min: +min || 0, kcal: kcal ? +kcal : est, met: act.met });
    showToast(`Logged ${act.n}`); pop();
  };
  return html`<div class="page">
    <${Header} title="Log activity" left=${html`<${BackBtn} />`} right=${html`<button class="txtbtn" onClick=${save}>Save</button>`} />
    <div class="pad form">
      <label>Activity<select value=${act.k} onChange=${e => { setAct(ACTS.find(a => a.k === e.target.value)); setKcal(''); }}>${ACTS.map(a => html`<option value=${a.k}>${a.n}</option>`)}</select></label>
      <label>Minutes<input inputmode="numeric" value=${min} onInput=${e => setMin(e.target.value.replace(/\D/g, ''))} /></label>
      <label>Calories (optional, from your watch)<input inputmode="numeric" placeholder=${`about ${est}`} value=${kcal} onInput=${e => setKcal(e.target.value.replace(/\D/g, ''))} /></label>
      <p class="mut small">Estimate: ${act.met} MET × ${Math.round(kg)} kg × ${min || 0} min, counting only calories above resting (2024 Compendium of Physical Activities).</p>
      <button class="btn primary wide big" onClick=${save}>Save · ${kcal || est} kcal</button>
    </div>
  </div>`;
}
