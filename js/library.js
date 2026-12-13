import { html, useState, useMemo } from '../vendor/preact-htm.js';
import { S, EX_LIST, exOf, historyFor, recordsFor, mutate, put } from './state.js';
import { Icon, ExImg, Header, BackBtn, push, pop, openSheet, confirmSheet, Empty, showToast } from './ui.js';
import { LineChart } from './charts.js';
import { cap, MUSCLES, EQUIPMENT, MUSCLE_GROUPS, fmtW, fmtDate, fmtClock, e1rm, isWorkSet, TRACK, uid } from './util.js';

function useFilter() {
  const [q, setQ] = useState('');
  const [mg, setMg] = useState('');
  const [eq, setEq] = useState('');
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const ms = mg ? MUSCLE_GROUPS[mg] || [mg] : null;
    return EX_LIST.filter(e =>
      (!words.length || words.every(w => e.n.toLowerCase().includes(w))) &&
      (!ms || e.p.some(m => ms.includes(m))) &&
      (!eq || e.eq === eq));
  }, [q, mg, eq, S.custom]);
  return { q, setQ, mg, setMg, eq, setEq, list };
}

function Filters({ f }) {
  const pickMuscle = () => openSheet({
    title: 'Muscle',
    actions: [{ label: 'All muscles', on: !f.mg, run: () => f.setMg('') },
      ...Object.keys(MUSCLE_GROUPS).map(g => ({ label: g, on: f.mg === g, run: () => f.setMg(g) })),
      ...MUSCLES.map(m => ({ label: '· ' + cap(m), on: f.mg === m, run: () => f.setMg(m) }))],
  });
  const pickEq = () => openSheet({
    title: 'Equipment',
    actions: [{ label: 'All equipment', on: !f.eq, run: () => f.setEq('') },
      ...EQUIPMENT.map(m => ({ label: cap(m), on: f.eq === m, run: () => f.setEq(m) }))],
  });
  return html`<div class="filters">
    <label class="search"><${Icon} n="search" s=18 />
      <input type="search" placeholder="Search exercise" value=${f.q} onInput=${e => f.setQ(e.target.value)} /></label>
    <div class="chips">
      <button class=${'chip' + (f.mg ? ' on' : '')} onClick=${pickMuscle}>${f.mg ? cap(f.mg) : 'All muscles'}<${Icon} n="chevd" s=16 /></button>
      <button class=${'chip' + (f.eq ? ' on' : '')} onClick=${pickEq}>${f.eq ? cap(f.eq) : 'All equipment'}<${Icon} n="chevd" s=16 /></button>
    </div>
  </div>`;
}

function ExRow({ e, onClick, selected, idx }) {
  return html`<button class=${'exrow' + (selected ? ' sel' : '')} onClick=${onClick}>
    <${ExImg} ex=${e} size=${48} />
    <div class="exrow-t"><b>${e.n}</b><small>${cap(e.p[0] || '')}${e.custom ? ' · Custom' : ''}</small></div>
    ${selected ? html`<span class="selno">${idx}</span>` : ''}
  </button>`;
}

const PAGE = 60;
function ExList({ list, onPick, selected }) {
  const [n, setN] = useState(PAGE);
  if (!list.length) return html`<${Empty} icon="search" title="No exercises found" text="Try another search, or create a custom exercise." />`;
  return html`<div class="exlist">
    ${list.slice(0, n).map(e => html`<${ExRow} key=${e.id} e=${e} onClick=${() => onPick(e)}
      selected=${selected && selected.includes(e.id)} idx=${selected ? selected.indexOf(e.id) + 1 : 0} />`)}
    ${n < list.length && html`<button class="btn ghost more" onClick=${() => setN(n + PAGE * 3)}>Show more (${list.length - n})</button>`}
  </div>`;
}

export function LibraryTab({ bare } = {}) {
  const f = useFilter();
  return html`<div class="page">
    ${!bare && html`<${Header} title="Exercises" right=${html`<button class="iconbtn" aria-label="New custom exercise" onClick=${() => push({ type: 'customEx' })}><${Icon} n="plus" /></button>`} />`}
    <${Filters} f=${f} />
    <${ExList} list=${f.list} onPick=${e => push({ type: 'exercise', id: e.id })} />
  </div>`;
}

// Picker: multi=true returns array of ids
export function Picker({ title = 'Add exercises', multi = true, onDone }) {
  const f = useFilter();
  const [sel, setSel] = useState([]);
  const pick = e => {
    if (!multi) { pop(); onDone([e.id]); return; }
    setSel(s => (s.includes(e.id) ? s.filter(x => x !== e.id) : [...s, e.id]));
  };
  return html`<div class="page">
    <${Header} title=${title} left=${html`<${BackBtn} />`}
      right=${html`<button class="iconbtn" aria-label="New custom exercise" onClick=${() => push({ type: 'customEx' })}><${Icon} n="plus" /></button>`} />
    <${Filters} f=${f} />
    <${ExList} list=${f.list} onPick=${pick} selected=${multi ? sel : null} />
    ${multi && sel.length > 0 && html`<div class="fab-bar"><button class="btn primary wide" onClick=${() => { pop(); onDone(sel); }}>
      Add ${sel.length} exercise${sel.length > 1 ? 's' : ''}</button></div>`}
  </div>`;
}

// ---------- Exercise detail ----------
const METRICS = {
  weight_reps: [['e1rm', 'Best est. 1RM'], ['weight', 'Heaviest weight'], ['volume', 'Session volume'], ['reps', 'Most reps']],
  weighted_bw: [['weight', 'Heaviest added weight'], ['reps', 'Most reps'], ['volume', 'Session volume']],
  reps: [['reps', 'Most reps'], ['totalReps', 'Session reps']],
  duration: [['dur', 'Longest time'], ['totalDur', 'Session time']],
  distance_time: [['dist', 'Longest distance'], ['dur', 'Longest time']],
};

export function ExerciseDetail({ id }) {
  const ex = exOf(id);
  const [tab, setTab] = useState('summary');
  const unit = S.settings.unit;
  const hist = historyFor(id);
  const metrics = METRICS[ex.t] || METRICS.weight_reps;
  const [metric, setMetric] = useState(metrics[0][0]);
  const rec = recordsFor(id);

  const points = hist.slice().reverse().map(({ w, sets }) => {
    const ws = sets.filter(isWorkSet);
    const val = {
      e1rm: Math.max(0, ...ws.map(s => e1rm(+s.weight, +s.reps))),
      weight: Math.max(0, ...ws.map(s => +s.weight || 0)),
      volume: ws.reduce((a, s) => a + (+s.weight || 0) * (+s.reps || 0), 0),
      reps: Math.max(0, ...ws.map(s => +s.reps || 0)),
      totalReps: ws.reduce((a, s) => a + (+s.reps || 0), 0),
      dur: Math.max(0, ...ws.map(s => +s.dur || 0)),
      totalDur: ws.reduce((a, s) => a + (+s.dur || 0), 0),
      dist: Math.max(0, ...ws.map(s => +s.dist || 0)),
    }[metric];
    return { x: w.start, y: val };
  }).filter(p => p.y > 0);
  const isW = ['e1rm', 'weight', 'volume'].includes(metric);
  const isT = ['dur', 'totalDur'].includes(metric);
  const fmt = v => isW ? `${fmtW(v, unit)} ${unit}` : isT ? fmtClock(v) : metric === 'dist' ? `${Math.round(v * 100) / 100} km` : `${Math.round(v)} reps`;

  const menu = () => openSheet({
    title: ex.n,
    actions: [
      { label: 'Change tracking type', icon: 'edit', run: () => openSheet({
        title: 'Track this exercise by',
        actions: Object.entries(TRACK).map(([k, v]) => ({ label: v, on: ex.t === k, run: () => setTrack(id, k) })),
      }) },
      ...(ex.custom ? [
        { label: 'Edit exercise', icon: 'edit', run: () => push({ type: 'customEx', id }) },
        { label: 'Delete exercise', icon: 'trash', danger: true, run: () => confirmSheet('Delete this custom exercise? Past workouts keep their sets.', 'Delete', () => {
          pop(); mutate('custom', l => l.filter(x => x.id !== id));
        }) },
      ] : []),
    ],
  });

  return html`<div class="page">
    <${Header} title=${ex.n} left=${html`<${BackBtn} />`} right=${html`<button class="iconbtn" aria-label="More" onClick=${menu}><${Icon} n="more" /></button>`} />
    <div class="seg">${[['summary', 'Summary'], ['history', 'History'], ['how', 'How to']].map(([k, l]) =>
      html`<button class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${l}</button>`)}</div>

    ${tab === 'summary' && html`<div class="pad">
      <${ExImg} ex=${ex} big anim />
      <h2 class="ex-h">${ex.n}</h2>
      <p class="mut">Primary: <b>${ex.p.map(cap).join(', ') || '—'}</b>${ex.s.length ? html`<br />Secondary: ${ex.s.map(cap).join(', ')}` : ''}<br />
        Equipment: ${cap(ex.eq)} · ${TRACK[ex.t]}</p>
      <div class="seg small">${metrics.map(([k, l]) => html`<button class=${metric === k ? 'on' : ''} onClick=${() => setMetric(k)}>${l}</button>`)}</div>
      <div class="card"><${LineChart} points=${points} fmt=${fmt} /></div>
      <h3>Personal records</h3>
      <div class="card recs">
        ${(ex.t === 'weight_reps' || ex.t === 'weighted_bw') && html`
          <div><span>Heaviest weight</span><b>${rec.weight ? `${fmtW(rec.weight, unit)} ${unit}` : '—'}</b></div>
          <div><span>Best est. 1RM</span><b>${rec.e1rm ? `${fmtW(rec.e1rm, unit)} ${unit}` : '—'}</b></div>
          <div><span>Best set volume</span><b>${rec.volume ? `${fmtW(rec.volume, unit, 0)} ${unit}` : '—'}</b></div>`}
        ${(ex.t === 'reps' || ex.t === 'weighted_bw') && html`<div><span>Most reps</span><b>${rec.reps || '—'}</b></div>`}
        ${(ex.t === 'duration' || ex.t === 'distance_time') && html`<div><span>Longest time</span><b>${rec.dur ? fmtClock(rec.dur) : '—'}</b></div>`}
        ${ex.t === 'distance_time' && html`<div><span>Longest distance</span><b>${rec.dist ? rec.dist + ' km' : '—'}</b></div>`}
      </div>
    </div>`}

    ${tab === 'history' && html`<div class="pad">
      ${!hist.length && html`<${Empty} icon="clock" title="No history yet" text="Sets you log for this exercise will show up here." />`}
      ${hist.map(({ w, sets }) => html`<div class="card hist">
        <div class="hist-h"><b>${w.name}</b><span>${fmtDate(w.start)}</span></div>
        ${sets.map((s, i) => html`<div class="hist-s"><span class="sn">${s.type === 'normal' ? i + 1 - sets.slice(0, i).filter(x => x.type === 'warmup').length : s.type[0].toUpperCase()}</span>${setText(s, ex.t, unit)}</div>`)}
      </div>`)}
    </div>`}

    ${tab === 'how' && html`<div class="pad">
      <${ExImg} ex=${ex} big anim />
      ${ex.ins.length ? html`<ol class="steps">${ex.ins.map(s => html`<li>${s}</li>`)}</ol>` : html`<p class="mut">No instructions for this exercise.</p>`}
    </div>`}
  </div>`;
}

export function setText(s, t, unit) {
  if (t === 'duration') return fmtClock(+s.dur || 0);
  if (t === 'distance_time') return `${s.dist || 0} km · ${fmtClock(+s.dur || 0)}`;
  if (t === 'reps') return `${s.reps || 0} reps`;
  if (t === 'weighted_bw') return `+${fmtW(+s.weight || 0, unit)} ${unit} × ${s.reps || 0}`;
  return `${fmtW(+s.weight || 0, unit)} ${unit} × ${s.reps || 0}`;
}

function setTrack(id, t) {
  const ex = exOf(id);
  if (ex.custom) { mutate('custom', l => { const c = l.find(x => x.id === id); if (c) c.t = t; }); return; }
  mutate('settings', s => { s.tracks = { ...(s.tracks || {}), [id]: t }; });
  showToast('Tracking type updated');
}

// ---------- Custom exercise editor ----------
export function CustomEx({ id }) {
  const existing = id ? S.custom.find(x => x.id === id) : null;
  const [n, setN] = useState(existing ? existing.n : '');
  const [p, setP] = useState(existing ? existing.p[0] : 'chest');
  const [eq, setEq] = useState(existing ? existing.eq : 'barbell');
  const [t, setT] = useState(existing ? existing.t : 'weight_reps');
  const save = () => {
    if (!n.trim()) return;
    const obj = { id: existing ? existing.id : 'custom_' + uid(), n: n.trim(), p: [p], s: [], eq, c: 'strength', t, ins: [] };
    mutate('custom', l => { const i = l.findIndex(x => x.id === obj.id); if (i >= 0) l[i] = obj; else l.push(obj); });
    pop();
    showToast(existing ? 'Exercise updated' : 'Exercise created');
  };
  return html`<div class="page">
    <${Header} title=${existing ? 'Edit exercise' : 'New exercise'} left=${html`<${BackBtn} />`}
      right=${html`<button class="txtbtn" disabled=${!n.trim()} onClick=${save}>Save</button>`} />
    <div class="pad form">
      <label>Name<input value=${n} placeholder="e.g. Hack squat (my gym)" onInput=${e => setN(e.target.value)} /></label>
      <label>Primary muscle<select value=${p} onChange=${e => setP(e.target.value)}>${MUSCLES.map(m => html`<option value=${m}>${cap(m)}</option>`)}</select></label>
      <label>Equipment<select value=${eq} onChange=${e => setEq(e.target.value)}>${EQUIPMENT.map(m => html`<option value=${m}>${cap(m)}</option>`)}</select></label>
      <label>Track by<select value=${t} onChange=${e => setT(e.target.value)}>${Object.entries(TRACK).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
    </div>
  </div>`;
}
