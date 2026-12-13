import { html, useState, useRef } from '../vendor/preact-htm.js';
import { S, put, mutate, exOf, recordsFor } from './state.js';
import { Icon, Header, BackBtn, push, openSheet, confirmSheet, promptSheet, showToast, Empty } from './ui.js';
import { Bars, Meters, LineChart } from './charts.js';
import { exportData, parseImport, requestPersist } from './store.js';
import {
  weekStart, workoutVolume, fmtBig, fmtW, groupOf, MUSCLE_GROUPS, isWorkSet, download, fromDisplay, toDisplay, fmtDate, uid,
} from './util.js';
import { cacheAllImages, imageCacheState, APP_VERSION, checkForUpdate } from './offline.js';

export function ProgressTab({ bare } = {}) {
  const unit = S.settings.unit;
  const ws = S.workouts;
  const [range, setRange] = useState(8);
  const thisWeek = weekStart(Date.now());
  const weeks = Array.from({ length: range }, (_, i) => thisWeek - (range - 1 - i) * 7 * 864e5);
  const byWeek = new Map(weeks.map(w => [w, { n: 0, vol: 0, dur: 0 }]));
  for (const w of ws) {
    const k = weekStart(w.start);
    const b = byWeek.get(k);
    if (b) { b.n++; b.vol += workoutVolume(w); b.dur += ((w.end || w.start) - w.start) / 1000; }
  }
  const wl = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' });

  // Sets per muscle group, last 30 days (secondary muscles count half)
  const since = Date.now() - 30 * 864e5;
  const mg = Object.fromEntries(Object.keys(MUSCLE_GROUPS).map(k => [k, 0]));
  for (const w of ws) {
    if (w.start < since) continue;
    for (const e of w.exercises) {
      const ex = exOf(e.exId);
      const n = e.sets.filter(isWorkSet).length;
      const gs = new Set(ex.p.map(groupOf));
      gs.forEach(g => { mg[g] += n; });
      new Set(ex.s.map(groupOf)).forEach(g => { if (!gs.has(g)) mg[g] += n / 2; });
    }
  }

  // Streak in weeks
  let streak = 0;
  for (let k = thisWeek; ; k -= 7 * 864e5) {
    if (ws.some(w => weekStart(w.start) === k)) streak++;
    else if (k !== thisWeek) break;
    if (streak > 520) break;
  }

  // Top lifts: most-logged weighted exercises
  const freq = new Map();
  for (const w of ws) for (const e of w.exercises) freq.set(e.exId, (freq.get(e.exId) || 0) + 1);
  const top = [...freq.entries()].filter(([id]) => ['weight_reps', 'weighted_bw'].includes(exOf(id).t)).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const total = ws.reduce((a, w) => a + workoutVolume(w), 0);

  return html`<div class="page">
    ${!bare && html`<${Header} title="Progress" right=${html`<button class="iconbtn" aria-label="Settings" onClick=${() => push({ type: 'settings' })}><${Icon} n="gear" /></button>`} />`}
    <div class="pad">
      <${BackupNag} />
      <div class="stats3 card"><div><small>Workouts</small><b>${ws.length}</b></div><div><small>Week streak</small><b>${streak}</b></div><div><small>Total volume</small><b>${fmtBig(total, unit)}</b></div></div>
      ${!ws.length && html`<${Empty} icon="chart" title="Your charts live here" text="Finish a workout and you'll see weekly volume, muscles trained and records." />`}
      ${ws.length > 0 && html`
        <div class="sec-h"><h3>Workouts per week</h3>
          <div class="seg small inline">${[8, 12, 26].map(n => html`<button class=${range === n ? 'on' : ''} onClick=${() => setRange(n)}>${n}w</button>`)}</div></div>
        <div class="card"><${Bars} bars=${weeks.map(k => ({ label: range > 12 ? '' : wl(k), v: byWeek.get(k).n }))} /></div>
        <h3>Volume per week</h3>
        <div class="card"><${Bars} bars=${weeks.map(k => ({ label: range > 12 ? '' : wl(k), v: byWeek.get(k).vol }))} fmt=${v => fmtW(v / 1000, unit, 1) + 'k'} /></div>
        <h3>Sets per muscle · last 30 days</h3>
        <div class="card"><${Meters} rows=${Object.entries(mg).filter(([, v]) => v > 0 || true).map(([k, v]) => ({ label: k, v }))} fmt=${v => Math.round(v)} /></div>
        <h3>Top lifts · best est. 1RM</h3>
        <div class="card list">${top.map(([id]) => { const r = recordsFor(id); return html`<button class="li" onClick=${() => push({ type: 'exercise', id })}>
          <span>${exOf(id).n}</span><b>${fmtW(r.e1rm, unit)} ${unit}</b><${Icon} n="chev" s=16 /></button>`; })}
          ${!top.length && html`<p class="mut">Log weighted exercises to see them here.</p>`}</div>
      `}
      <h3>Body weight</h3>
      <${BodyWeight} />
    </div>
  </div>`;
}

function BodyWeight() {
  const unit = S.settings.unit;
  const [v, setV] = useState('');
  const pts = S.body.slice().sort((a, b) => a.t - b.t).map(b => ({ x: b.t, y: b.kg }));
  const add = e => {
    e.preventDefault();
    const kg = fromDisplay(v, unit);
    if (!kg) return;
    mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg }); });
    setV('');
    showToast('Body weight logged');
  };
  return html`<div class="card">
    <${LineChart} points=${pts} fmt=${y => `${fmtW(y, unit)} ${unit}`} height=${150} />
    <form class="inline-form" onSubmit=${add}>
      <input inputmode="decimal" placeholder=${`Today's weight (${unit})`} value=${v} onInput=${e => setV(e.target.value.replace(',', '.'))} />
      <button class="btn primary sm" type="submit">Log</button>
    </form>
    ${S.body.length > 0 && html`<button class="txtbtn small" onClick=${() => openSheet({
      title: 'Body weight entries',
      actions: S.body.slice().sort((a, b) => b.t - a.t).slice(0, 15).map(b => ({ label: `${fmtDate(b.t)} · ${fmtW(b.kg, unit)} ${unit} (delete)`, danger: true, run: () => mutate('body', l => l.filter(x => x.id !== b.id)) })),
    })}>Manage entries</button>`}
  </div>`;
}

function BackupNag() {
  const last = S.settings.lastExport || 0;
  if (S.workouts.length < 3 || Date.now() - last < 14 * 864e5) return null;
  return html`<button class="card nag" onClick=${() => push({ type: 'settings' })}><${Icon} n="download" s=20 />
    <span><b>Back up your workouts</b><small>${last ? `Last backup ${fmtDate(last)}` : 'You have never exported a backup'}. Tap to export.</small></span></button>`;
}

export function doExport() {
  const name = `liftbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
  download(name, exportData(S));
  mutate('settings', s => { s.lastExport = Date.now(); });
}

export function Settings() {
  const st = S.settings;
  const file = useRef();
  const [img, setImg] = useState(imageCacheState());
  const set = patch => mutate('settings', s => { Object.assign(s, patch); });
  const onImport = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const data = parseImport(await f.text());
      const n = (data.workouts || []).length;
      confirmSheet(`Replace everything in the app with this backup (${n} workouts)?`, 'Replace with backup', () => {
        for (const [k, v] of Object.entries(data)) put(k, v);
        showToast('Backup restored');
      });
    } catch (err) { showToast(err.message || 'Could not read that file'); }
  };
  const dl = () => cacheAllImages(p => setImg({ ...p }));
  return html`<div class="page">
    <${Header} title="Settings" left=${html`<${BackBtn} />`} />
    <div class="pad">
      <h3>Units</h3>
      <div class="card list">
        <div class="li"><span>Weight</span><div class="seg small inline">${['kg', 'lbs'].map(u => html`<button class=${st.unit === u ? 'on' : ''} onClick=${() => set({ unit: u })}>${u}</button>`)}</div></div>
      </div>
      <h3>You</h3>
      <div class="card list">
        <button class="li" onClick=${() => push({ type: 'profile' })}><span>Height, age & weight</span><small class="mut">${(st.profile || (S.plan && S.plan.profile)) ? 'Set' : 'Not set'}</small><${Icon} n="chev" s=16 /></button>
        <button class="li" onClick=${() => push({ type: 'health' })}><span>Apple Health steps sync</span><small class="mut">${st.healthSynced ? 'Last ' + fmtDate(st.healthSynced, { day: 'numeric', month: 'short' }) : 'Set up'}</small><${Icon} n="chev" s=16 /></button>
      </div>
      <h3>Daily goals</h3>
      <div class="card list">
        ${[['steps', 'Steps', 8000], ['active', 'Active calories', 400], ['move', 'Move minutes', 30]].map(([gk, gl, def]) => html`<button class="li" onClick=${() => promptSheet(gl + ' goal', String((st.goals || {})[gk] || def), v => { const n = parseInt(v.replace(/\D/g, ''), 10); if (n > 0) mutate('settings', s => { s.goals = { ...(s.goals || {}), [gk]: n }; }); })}>
          <span>${gl}</span><b>${((st.goals || {})[gk] || def).toLocaleString()}</b><${Icon} n="chev" s=16 /></button>`)}
      </div>
      <h3>Voice</h3>
      <div class="card list">
        <div class="li"><span>Voice input</span><div class="seg small inline">${[[false, 'Live listening'], [true, 'Keyboard dictation']].map(([v, l]) => html`<button class=${!!st.voiceTyped === v ? 'on' : ''} onClick=${() => set({ voiceTyped: v })}>${l}</button>`)}</div></div>
      </div>
      <h3>Workout</h3>
      <div class="card list">
        <button class="li" onClick=${() => openSheet({ title: 'Default rest timer', actions: [0, 30, 45, 60, 90, 120, 150, 180, 240].map(v => ({ label: v ? `${v}s` : 'Off', on: st.rest === v, run: () => set({ rest: v }) })) })}>
          <span>Default rest timer</span><b>${st.rest ? st.rest + 's' : 'Off'}</b><${Icon} n="chev" s=16 /></button>
      </div>
      <h3>Offline exercise images</h3>
      <div class="card">
        <p class="mut">${img.done ? `All ${img.total} images are saved on this phone.` : img.running ? `Downloading… ${img.n} of ${img.total}` : 'Save all 1,746 exercise photos (about 18 MB) so they show with no internet.'}</p>
        ${img.running && html`<div class="m-t"><div class="m-f" style=${`width:${(img.n / img.total) * 100}%`}></div></div>`}
        ${!img.done && !img.running && html`<button class="btn primary wide" onClick=${dl}><${Icon} n="download" s=18 /> Download images</button>`}
      </div>
      <h3>Your data</h3>
      <div class="card list">
        <button class="li" onClick=${doExport}><${Icon} n="download" s=18 /><span>Export backup</span><small class="mut">${st.lastExport ? 'Last: ' + fmtDate(st.lastExport, { day: 'numeric', month: 'short' }) : 'Never'}</small></button>
        <button class="li" onClick=${() => file.current.click()}><${Icon} n="upload" s=18 /><span>Import backup</span></button>
        <input type="file" accept="application/json,.json" ref=${file} hidden onChange=${onImport} />
        <button class="li danger" onClick=${() => confirmSheet('Delete ALL workouts, routines and settings from this phone? Export a backup first if you might want them.', 'Delete everything', () => {
          for (const k of ['workouts', 'routines', 'folders', 'custom', 'body', 'journal']) put(k, []);
          put('steps', {});
          put('active', null);
          put('plan', null);
          showToast('All data deleted');
        })}><${Icon} n="trash" s=18 /><span>Delete all data</span></button>
      </div>
      <p class="mut small">Your workouts are stored only on this phone. Export a backup now and then and save it to iCloud Drive or Files.</p>
      <p class="mut small">Exercise photos and instructions: free-exercise-db (public domain).</p>
      <h3>App</h3>
      <div class="card list">
        <div class="li"><span>Version</span><b>${APP_VERSION}</b></div>
        <button class="li" onClick=${async () => { showToast('Checking…'); const r = await checkForUpdate(); showToast(r === 'latest' ? 'You have the latest version' : r === 'offline' ? 'No connection, try again later' : 'Updating…'); }}><${Icon} n="sync" s=18 /><span>Check for updates</span></button>
      </div>
    </div>
  </div>`;
}
