import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import {
  S, put, mutate, exOf, startWorkout, newWorkoutExercise, blankSet, updateActive, finishWorkout,
  previousSets, prsIn, newRoutine, saveRoutine, routineFromWorkout,
} from './state.js';
import { Icon, ExImg, Header, BackBtn, push, pop, popAll, openSheet, confirmSheet, promptSheet, showToast, Empty } from './ui.js';
import { PROGRAMS } from './templates.js';
import { MicFab } from './voice.js';
import { setText } from './library.js';
import {
  uid, toDisplay, fromDisplay, fmtClock, parseClock, fmtDur, fmtBig, fmtW, SET_TYPES, workoutVolume, workoutSets,
  unlockAudio, fmtDate,
} from './util.js';

// ---------- Inputs ----------
function NumInput({ value, onChange, placeholder, mode = 'decimal', disabled }) {
  const [txt, setTxt] = useState(value === '' || value == null ? '' : String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(value === '' || value == null ? '' : String(value)); }, [value]);
  return html`<input class="num" inputmode=${mode} enterkeyhint="next" value=${txt} placeholder=${placeholder} disabled=${disabled}
    onFocus=${e => { focused.current = true; e.target.select(); }}
    onBlur=${() => { focused.current = false; setTxt(value === '' || value == null ? '' : String(value)); }}
    onInput=${e => { const v = e.target.value.replace(',', '.'); setTxt(v); onChange(v); }} />`;
}
function TimeInput({ value, onChange, placeholder }) {
  const [txt, setTxt] = useState(value ? fmtClock(value) : '');
  useEffect(() => setTxt(value ? fmtClock(value) : ''), [value]);
  return html`<input class="num" inputmode="numeric" value=${txt} placeholder=${placeholder || '0:00'}
    onFocus=${e => e.target.select()}
    onInput=${e => setTxt(e.target.value)}
    onBlur=${e => { let v = e.target.value.trim(); if (/^\d{3,4}$/.test(v)) v = v.slice(0, -2) + ':' + v.slice(-2); onChange(parseClock(v)); }} />`;
}

// Column layout per tracking type
function cols(t, unit) {
  if (t === 'reps') return [['reps', 'Reps']];
  if (t === 'weighted_bw') return [['weight', '+' + unit], ['reps', 'Reps']];
  if (t === 'duration') return [['dur', 'Time']];
  if (t === 'distance_time') return [['dist', 'km'], ['dur', 'Time']];
  return [['weight', unit], ['reps', 'Reps']];
}

function fieldDisplay(k, v, unit) {
  if (v === '' || v == null) return '';
  if (k === 'weight') return toDisplay(+v, unit);
  return v;
}

function SetField({ k, set, ph, unit, onSet }) {
  if (k === 'dur') return html`<${TimeInput} value=${set.dur} placeholder=${ph ? fmtClock(ph) : ''} onChange=${v => onSet({ dur: v })} />`;
  return html`<${NumInput} value=${fieldDisplay(k, set[k], unit)} placeholder=${ph === '' || ph == null ? '' : fieldDisplay(k, ph, unit)}
    mode=${k === 'reps' ? 'numeric' : 'decimal'}
    onChange=${v => onSet({ [k]: k === 'weight' ? fromDisplay(v, unit) : v === '' ? '' : +v })} />`;
}

function numberSets(sets) {
  let n = 0;
  return sets.map(s => (s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : s.type === 'failure' ? (++n, 'F') : String(++n)));
}

function setTypeSheet(onType, onDelete) {
  openSheet({
    title: 'Set type',
    actions: [
      ...Object.entries(SET_TYPES).map(([k, v]) => ({ label: (v.label ? v.label + ' · ' : '') + v.name, run: () => onType(k) })),
      { label: 'Delete set', icon: 'trash', danger: true, run: onDelete },
    ],
  });
}

// ---------- Exercise card (shared by live workout, editor and routine editor) ----------
function ExerciseCard({ e, idx, count, mode, unit, onChange, onMenu, onCheck }) {
  const ex = exOf(e.exId);
  const C = cols(ex.t, unit);
  const prev = mode !== 'routine' ? previousSets(e.exId) : null;
  const labels = numberSets(e.sets);
  const live = mode !== 'routine';
  const setS = (i, patch) => onChange(x => { Object.assign(x.sets[i], patch); });
  return html`<section class="excard">
    <div class="exc-h">
      <button class="exc-name" onClick=${() => push({ type: 'exercise', id: e.exId })}>
        <${ExImg} ex=${ex} size=${40} /><b>${ex.n}</b>
      </button>
      <button class="iconbtn" aria-label="Exercise options" onClick=${onMenu}><${Icon} n="more" /></button>
    </div>
    ${e.notes ? html`<button class="exc-note" onClick=${onMenu}>${e.notes}</button>` : ''}
    <button class="rest-chip" onClick=${() => restSheet(e.rest, v => onChange(x => { x.rest = v; }))}>
      <${Icon} n="timer" s=16 /> Rest timer: ${e.rest ? fmtDur(e.rest) : 'Off'}</button>
    <div class=${'sets c' + C.length + (live ? ' live' : '')}>
      <div class="srow head"><span>Set</span>${live && html`<span>Previous</span>`}${C.map(([, l]) => html`<span>${l.toUpperCase()}</span>`)}${live && html`<span><${Icon} n="check" s=16 /></span>`}</div>
      ${e.sets.map((s, i) => {
        const p = prev && prev[i];
        const tg = s.target || {};
        const ph = k => (tg[k] !== '' && tg[k] != null ? tg[k] : p && p[k] !== '' && p[k] != null ? p[k] : '');
        return html`<div class=${'srow' + (s.done ? ' done' : '') + (s.type !== 'normal' ? ' t-' + s.type : '')} key=${i}>
          <button class="sno" onClick=${() => setTypeSheet(
            k => onChange(x => { x.sets[i].type = k; }),
            () => onChange(x => { x.sets.splice(i, 1); }))}>${labels[i]}</button>
          ${live && html`<button class="prev" onClick=${() => p && setS(i, { weight: p.weight, reps: p.reps, dur: p.dur, dist: p.dist })}>${p ? setText(p, ex.t, unit) : '—'}</button>`}
          ${C.map(([k]) => html`<${SetField} k=${k} set=${s} ph=${ph(k)} unit=${unit} onSet=${patch => setS(i, patch)} />`)}
          ${live && html`<button class=${'chk' + (s.done ? ' on' : '')} aria-label="Complete set" onClick=${() => {
            unlockAudio();
            const fill = {};
            if (!s.done) for (const [k] of C) if (s[k] === '' || s[k] == null) { const v = ph(k); if (v !== '') fill[k] = v; }
            onChange(x => { Object.assign(x.sets[i], fill, { done: !s.done }); });
            if (!s.done && onCheck) onCheck(e.rest);
          }}><${Icon} n="check" s=18 w=3 /></button>`}
        </div>`;
      })}
    </div>
    <button class="btn ghost wide addset" onClick=${() => onChange(x => {
      const last = x.sets[x.sets.length - 1];
      x.sets.push(last ? { ...blankSet(), ...(mode === 'routine' ? { weight: last.weight, reps: last.reps, dur: last.dur, dist: last.dist } : {}) } : blankSet());
    })}><${Icon} n="plus" s=18 /> Add set</button>
  </section>`;
}

function restSheet(cur, set) {
  const opts = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
  openSheet({ title: 'Rest timer', actions: opts.map(v => ({ label: v ? fmtDur(v) : 'Off', on: v === cur, run: () => set(v) })) });
}

function exerciseMenu({ list, i, update, mode }) {
  const e = list[i];
  openSheet({
    title: exOf(e.exId).n,
    actions: [
      { label: e.notes ? 'Edit note' : 'Add note', icon: 'note', run: () => promptSheet('Note', e.notes, v => update(w => { w.exercises[i].notes = v; }), 'e.g. seat height 4') },
      ...(i > 0 ? [{ label: 'Move up', icon: 'up', run: () => update(w => { const [x] = w.exercises.splice(i, 1); w.exercises.splice(i - 1, 0, x); }) }] : []),
      ...(i < list.length - 1 ? [{ label: 'Move down', icon: 'down', run: () => update(w => { const [x] = w.exercises.splice(i, 1); w.exercises.splice(i + 1, 0, x); }) }] : []),
      { label: 'Replace exercise', icon: 'swap', run: () => push({ type: 'picker', title: 'Replace exercise', multi: false, onDone: ids => update(w => { w.exercises[i].exId = ids[0]; }) }) },
      { label: 'Remove exercise', icon: 'trash', danger: true, run: () => update(w => { w.exercises.splice(i, 1); }) },
    ],
  });
}

// ---------- Workout tab (home) ----------
export function WorkoutTab({ bare } = {}) {
  const routines = S.routines;
  const folders = S.folders;
  const [closed, setClosed] = useState({});
  const groups = [{ id: null, name: 'My Routines' }, ...folders];

  const start = r => {
    if (S.active) {
      confirmSheet('You already have a workout in progress. Discard it and start a new one?', 'Discard and start', () => { startWorkout(r); popAll(); });
      return;
    }
    unlockAudio();
    startWorkout(r);
  };

  const routineMenu = r => openSheet({
    title: r.name,
    actions: [
      { label: 'Edit routine', icon: 'edit', run: () => push({ type: 'routine', id: r.id }) },
      { label: 'Duplicate', icon: 'copy', run: () => saveRoutine({ ...structuredClone(r), id: uid(), name: r.name + ' (copy)' }) },
      { label: 'Move to folder', icon: 'folder', run: () => openSheet({
        title: 'Move to', actions: groups.map(g => ({ label: g.name, on: r.folderId === g.id, run: () => saveRoutine({ ...r, folderId: g.id }) })),
      }) },
      { label: 'Delete routine', icon: 'trash', danger: true, run: () => confirmSheet(`Delete "${r.name}"?`, 'Delete', () => mutate('routines', l => l.filter(x => x.id !== r.id))) },
    ],
  });
  const folderMenu = f => openSheet({
    title: f.name,
    actions: [
      { label: 'Rename folder', icon: 'edit', run: () => promptSheet('Folder name', f.name, v => mutate('folders', l => { l.find(x => x.id === f.id).name = v; })) },
      { label: 'Delete folder', icon: 'trash', danger: true, run: () => confirmSheet('Delete this folder? Its routines move to My Routines.', 'Delete folder', () => {
        mutate('routines', l => { l.forEach(r => { if (r.folderId === f.id) r.folderId = null; }); });
        mutate('folders', l => l.filter(x => x.id !== f.id));
      }) },
    ],
  });

  return html`<div class="page">
    ${!bare && html`<${Header} title="Workout" />`}
    <div class="pad">
      <button class="btn primary wide big" onClick=${() => start(null)}><${Icon} n="plus" /> Start empty workout</button>
      <div class="sec-h"><h3>Routines</h3>
        <div class="row-btns">
          <button class="btn ghost sm" onClick=${() => promptSheet('New folder', '', v => mutate('folders', l => { l.push({ id: uid(), name: v }); }), 'e.g. Summer cut')}><${Icon} n="folder" s=18 /> Folder</button>
          <button class="btn ghost sm" onClick=${() => push({ type: 'routine' })}><${Icon} n="plus" s=18 /> Routine</button>
        </div>
      </div>
      ${!routines.length && html`<div class="card hint">Build a routine once (e.g. Push day), then start it with one tap each time. Or copy a ready-made program below.</div>`}
      ${groups.map(g => {
        const rs = routines.filter(r => (r.folderId || null) === g.id);
        if (g.id === null && !rs.length) return null;
        const isClosed = closed[g.id];
        return html`<div class="folder">
          <div class="folder-h">
            <button class="folder-t" onClick=${() => setClosed({ ...closed, [g.id]: !isClosed })}>
              <span class=${'rot' + (isClosed ? '' : ' open')}><${Icon} n="chev" s=18 /></span>${g.name} <small>(${rs.length})</small></button>
            ${g.id && html`<button class="iconbtn" aria-label="Folder options" onClick=${() => folderMenu(g)}><${Icon} n="more" /></button>`}
          </div>
          ${!isClosed && rs.map(r => html`<div class="card routine">
            <div class="rt-h"><button class="rt-name" onClick=${() => push({ type: 'routine', id: r.id })}>${r.name}</button>
              <button class="iconbtn" aria-label="Routine options" onClick=${() => routineMenu(r)}><${Icon} n="more" /></button></div>
            <p class="mut clamp">${r.exercises.map(e => exOf(e.exId).n).join(', ') || 'No exercises yet'}</p>
            <button class="btn primary wide" onClick=${() => start(r)}>Start routine</button>
          </div>`)}
          ${!isClosed && !rs.length && html`<p class="mut small-pad">Empty folder. Use a routine's ⋯ menu to move it here.</p>`}
        </div>`;
      })}
      <div class="sec-h"><h3>Explore programs</h3></div>
      <div class="progs">${PROGRAMS.map((p, i) => html`<button class="card prog" onClick=${() => push({ type: 'program', i })}>
        <b>${p.name}</b><span class="mut">${p.blurb}</span><small>${p.routines.length} routine${p.routines.length > 1 ? 's' : ''}</small></button>`)}</div>
    </div>
  </div>`;
}

export function ProgramDetail({ i }) {
  const p = PROGRAMS[i];
  const add = () => {
    const fid = uid();
    mutate('folders', l => { l.push({ id: fid, name: p.name }); });
    mutate('routines', l => { for (const r of p.routines) l.push({ ...structuredClone(r), id: uid(), folderId: fid, notes: '' }); });
    pop();
    showToast(`Added ${p.name} to your routines`);
  };
  return html`<div class="page">
    <${Header} title=${p.name} left=${html`<${BackBtn} />`} />
    <div class="pad">
      <p class="mut">${p.blurb}</p>
      ${p.routines.map(r => html`<div class="card">
        <b>${r.name}</b>
        ${r.exercises.map(e => { const ex = exOf(e.exId); return html`<button class="mini-ex" onClick=${() => push({ type: 'exercise', id: e.exId })}>
          <${ExImg} ex=${ex} size=${36} /><span>${e.sets.length} × ${ex.n}</span></button>`; })}
      </div>`)}
      <div class="fab-bar"><button class="btn primary wide" onClick=${add}>Save program to my routines</button></div>
    </div>
  </div>`;
}

// ---------- Routine editor ----------
export function RoutineEditor({ id }) {
  const [r, setR] = useState(() => structuredClone(S.routines.find(x => x.id === id) || newRoutine()));
  const unit = S.settings.unit;
  const update = fn => setR(old => { const c = structuredClone(old); fn(c); return c; });
  const save = () => {
    if (!r.name.trim()) { showToast('Give the routine a name'); return; }
    saveRoutine({ ...r, name: r.name.trim() });
    pop();
    showToast('Routine saved');
  };
  const addEx = () => push({ type: 'picker', onDone: ids => update(x => {
    for (const exId of ids) x.exercises.push({ exId, rest: S.settings.rest, notes: '', sets: [0, 1, 2].map(() => ({ type: 'normal', weight: '', reps: '', dur: '', dist: '' })) });
  }) });
  return html`<div class="page">
    <${Header} title=${id ? 'Edit routine' : 'New routine'} left=${html`<${BackBtn} />`}
      right=${html`<button class="txtbtn" onClick=${save}>Save</button>`} />
    <div class="pad">
      <input class="title-in" placeholder="Routine name (e.g. Push day)" value=${r.name} onInput=${e => update(x => { x.name = e.target.value; })} />
      ${!r.exercises.length && html`<${Empty} icon="dumbbell" title="No exercises yet" text="Add exercises, then set target weight and reps for each set." />`}
      ${r.exercises.map((e, i) => html`<${ExerciseCard} key=${i + e.exId} e=${e} idx=${i} mode="routine" unit=${unit}
        onChange=${fn => update(x => fn(x.exercises[i]))}
        onMenu=${() => exerciseMenu({ list: r.exercises, i, update, mode: 'routine' })} />`)}
      <button class="btn primary wide" onClick=${addEx}><${Icon} n="plus" /> Add exercise</button>
    </div>
  </div>`;
}

// ---------- Live workout ----------
export function LiveWorkout({ onMinimize }) {
  const w = S.active;
  const unit = S.settings.unit;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!w) return null;
  const elapsed = (Date.now() - w.start) / 1000;
  const vol = w.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.done && s.type !== 'warmup' ? (+s.weight || 0) * (+s.reps || 0) : 0), 0), 0);
  const sets = w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).length, 0);

  const startRest = sec => { if (sec) updateActive(x => { x.restEnd = Date.now() + sec * 1000; x.restTotal = sec; x.restBeeped = false; }); };
  const addEx = () => push({ type: 'picker', onDone: ids => updateActive(x => { for (const id of ids) x.exercises.push(newWorkoutExercise(id)); }) });
  const finish = () => {
    if (!sets) { confirmSheet('No completed sets. Discard this workout?', 'Discard workout', () => put('active', null)); return; }
    push({ type: 'finish' });
  };
  const menu = () => openSheet({
    title: 'Workout',
    actions: [
      { label: 'Rename workout', icon: 'edit', run: () => promptSheet('Workout name', w.name, v => updateActive(x => { x.name = v; })) },
      { label: 'Discard workout', icon: 'trash', danger: true, run: () => confirmSheet('Discard this workout? Logged sets will be lost.', 'Discard', () => put('active', null)) },
    ],
  });

  return html`<div class="live">
    <${Header} title=${w.name} sub=${fmtClock(elapsed)}
      left=${html`<button class="iconbtn" aria-label="Minimise" onClick=${onMinimize}><${Icon} n="minimize" /></button>`}
      right=${html`<button class="iconbtn" aria-label="Workout options" onClick=${menu}><${Icon} n="more" /></button><button class="btn primary sm" onClick=${finish}>Finish</button>`} />
    <div class="stats3"><div><small>Duration</small><b>${fmtClock(elapsed)}</b></div><div><small>Volume</small><b>${fmtBig(vol, unit)}</b></div><div><small>Sets</small><b>${sets}</b></div></div>
    <div class="pad live-body">
      ${!w.exercises.length && html`<${Empty} icon="dumbbell" title="Get started" text="Add an exercise to start your workout." />`}
      ${w.exercises.map((e, i) => html`<${ExerciseCard} key=${e.id} e=${e} idx=${i} mode="live" unit=${unit}
        onChange=${fn => updateActive(x => fn(x.exercises[i]))}
        onCheck=${startRest}
        onMenu=${() => exerciseMenu({ list: w.exercises, i, update: updateActive, mode: 'live' })} />`)}
      <button class="btn primary wide" onClick=${addEx}><${Icon} n="plus" /> Add exercise</button>
      <button class="btn ghost wide danger" onClick=${() => confirmSheet('Discard this workout? Logged sets will be lost.', 'Discard', () => put('active', null))}>Discard workout</button>
    </div>
    <${MicFab} mode="live" />
    <${RestBar} />
  </div>`;
}

export function RestBar() {
  const w = S.active;
  if (!w || !w.restEnd) return null;
  const left = Math.ceil((w.restEnd - Date.now()) / 1000);
  if (left <= 0) return null;
  const pct = Math.min(100, (left / (w.restTotal || left)) * 100);
  const adj = d => updateActive(x => { x.restEnd += d * 1000; x.restTotal = Math.max(x.restTotal + d, 1); });
  return html`<div class="restbar">
    <div class="rb-fill" style=${`width:${pct}%`}></div>
    <button class="btn sm" onClick=${() => adj(-15)}>−15</button>
    <div class="rb-t"><small>Rest</small><b>${fmtClock(left)}</b></div>
    <button class="btn sm" onClick=${() => adj(15)}>+15</button>
    <button class="btn primary sm" onClick=${() => updateActive(x => { x.restEnd = 0; })}>Skip</button>
  </div>`;
}

// ---------- Finish ----------
export function FinishWorkout() {
  const w = S.active;
  const unit = S.settings.unit;
  const [name, setName] = useState(w ? w.name : '');
  const [notes, setNotes] = useState(w ? w.notes : '');
  const toLocal = ts => { const d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [start, setStart] = useState(w ? toLocal(w.start) : '');
  const [mins, setMins] = useState(w ? Math.max(1, Math.round((Date.now() - w.start) / 60000)) : 1);
  if (!w) return null;
  const done = { ...w, exercises: w.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length) };
  const save = () => {
    const st = start === toLocal(w.start) ? w.start : new Date(start).getTime() || w.start;
    const saved = finishWorkout({ name: name.trim() || 'Workout', notes, start: st, end: st + Math.max(1, +mins || 1) * 60000 });
    popAll();
    push({ type: 'workoutDone', id: saved.id });
  };
  return html`<div class="page">
    <${Header} title="Save workout" left=${html`<${BackBtn} />`} right=${html`<button class="txtbtn" onClick=${save}>Save</button>`} />
    <div class="pad form">
      <label>Workout name<input value=${name} onInput=${e => setName(e.target.value)} /></label>
      <div class="two">
        <label>Started<input type="datetime-local" value=${start} onInput=${e => setStart(e.target.value)} /></label>
        <label>Duration (min)<input inputmode="numeric" value=${mins} onInput=${e => setMins(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <div class="stats3 card"><div><small>Volume</small><b>${fmtBig(workoutVolume(done), unit)}</b></div><div><small>Sets</small><b>${workoutSets(done)}</b></div><div><small>Exercises</small><b>${done.exercises.length}</b></div></div>
      <label>Notes<textarea rows="3" placeholder="How did it go?" value=${notes} onInput=${e => setNotes(e.target.value)}></textarea></label>
      <p class="mut">Sets you didn't tick off won't be saved.</p>
      <button class="btn primary wide big" onClick=${save}>Save workout</button>
    </div>
  </div>`;
}

// ---------- Workout detail (history) ----------
export function WorkoutDetail({ id, fresh }) {
  const w = S.workouts.find(x => x.id === id);
  const unit = S.settings.unit;
  if (!w) return html`<div class="page"><${Header} title="Workout" left=${html`<${BackBtn} />`} /><${Empty} icon="clock" title="Workout not found" text="It may have been deleted." /></div>`;
  const prs = prsIn(w);
  const routine = w.routineId && S.routines.find(r => r.id === w.routineId);
  const menu = () => openSheet({
    title: w.name,
    actions: [
      { label: 'Edit workout', icon: 'edit', run: () => push({ type: 'editWorkout', id }) },
      { label: 'Save as new routine', icon: 'copy', run: () => { saveRoutine(routineFromWorkout(w)); showToast('Saved as routine'); } },
      ...(routine ? [{ label: `Update "${routine.name}" with these sets`, icon: 'upload', run: () => { saveRoutine({ ...routineFromWorkout(w), id: routine.id, name: routine.name, folderId: routine.folderId }); showToast('Routine updated'); } }] : []),
      { label: 'Delete workout', icon: 'trash', danger: true, run: () => confirmSheet('Delete this workout from your history?', 'Delete', () => { pop(); mutate('workouts', l => l.filter(x => x.id !== id)); }) },
    ],
  });
  return html`<div class="page">
    <${Header} title=${fresh ? 'Workout saved' : w.name} left=${html`<${BackBtn} />`} right=${html`<button class="iconbtn" aria-label="Workout options" onClick=${menu}><${Icon} n="more" /></button>`} />
    <div class="pad">
      ${fresh && html`<div class="done-banner"><${Icon} n="trophy" s=28 /><div><b>Nice work!</b><span>${w.name} · ${fmtDate(w.start)}</span></div></div>`}
      ${!fresh && html`<p class="mut">${fmtDate(w.start)} · ${new Date(w.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p>`}
      <div class="stats3 card"><div><small>Duration</small><b>${fmtDur(((w.end || w.start) - w.start) / 1000)}</b></div><div><small>Volume</small><b>${fmtBig(workoutVolume(w), unit)}</b></div><div><small>Sets</small><b>${workoutSets(w)}</b></div></div>
      ${prs.length > 0 && html`<div class="card prs"><b><${Icon} n="trophy" s=18 /> ${prs.length} personal record${prs.length > 1 ? 's' : ''}</b>
        ${prs.map(p => html`<div class="pr"><span>${exOf(p.exId).n}</span><span class="mut">${p.kind}: <b>${p.unit === 'w' ? `${fmtW(p.v, unit)} ${unit}` : p.v + ' reps'}</b></span></div>`)}</div>`}
      ${w.notes && html`<p class="card">${w.notes}</p>`}
      ${w.exercises.map(e => { const ex = exOf(e.exId); const labels = numberSets(e.sets); return html`<div class="card hist">
        <button class="exc-name" onClick=${() => push({ type: 'exercise', id: e.exId })}><${ExImg} ex=${ex} size=${36} /><b>${ex.n}</b></button>
        ${e.notes && html`<p class="mut">${e.notes}</p>`}
        ${e.sets.map((s, i) => html`<div class="hist-s"><span class=${'sn t-' + s.type}>${labels[i]}</span>${setText(s, ex.t, unit)}</div>`)}
      </div>`; })}
      ${fresh && !routine && html`<button class="btn ghost wide" onClick=${() => { saveRoutine(routineFromWorkout(w)); showToast('Saved as routine'); }}>Save as routine</button>`}
      ${fresh && routine && html`<button class="btn ghost wide" onClick=${() => { saveRoutine({ ...routineFromWorkout(w), id: routine.id, name: routine.name, folderId: routine.folderId }); showToast('Routine updated'); }}>Update "${routine.name}" with today's weights</button>`}
    </div>
  </div>`;
}

// Edit a saved workout: same cards, but every set stays ticked
export function EditWorkout({ id }) {
  const orig = S.workouts.find(x => x.id === id);
  const [w, setW] = useState(() => structuredClone(orig));
  const unit = S.settings.unit;
  if (!orig) return null;
  const update = fn => setW(old => { const c = structuredClone(old); fn(c); return c; });
  const save = () => {
    const clean = { ...w, exercises: w.exercises.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length) };
    mutate('workouts', l => l.map(x => (x.id === id ? clean : x)));
    pop();
    showToast('Workout updated');
  };
  return html`<div class="page">
    <${Header} title="Edit workout" left=${html`<${BackBtn} />`} right=${html`<button class="txtbtn" onClick=${save}>Save</button>`} />
    <div class="pad">
      <input class="title-in" value=${w.name} onInput=${e => update(x => { x.name = e.target.value; })} />
      <p class="mut">Untick a set to remove it when you save.</p>
      ${w.exercises.map((e, i) => html`<${ExerciseCard} key=${e.id || i} e=${e} idx=${i} mode="edit" unit=${unit}
        onChange=${fn => update(x => fn(x.exercises[i]))}
        onMenu=${() => exerciseMenu({ list: w.exercises, i, update, mode: 'edit' })} />`)}
      <button class="btn primary wide" onClick=${() => push({ type: 'picker', onDone: ids => update(x => { for (const exId of ids) x.exercises.push({ ...newWorkoutExercise(exId), sets: [{ ...blankSet(), done: true }] }); }) })}><${Icon} n="plus" /> Add exercise</button>
    </div>
  </div>`;
}

export function MiniBar({ onOpen }) {
  const w = S.active;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!w) return null;
  const rest = w.restEnd ? Math.ceil((w.restEnd - Date.now()) / 1000) : 0;
  return html`<button class="minibar" onClick=${onOpen}>
    <span class="dot"></span><div><b>${w.name}</b><small>${fmtClock((Date.now() - w.start) / 1000)}${rest > 0 ? ` · Rest ${fmtClock(rest)}` : ''}</small></div>
    <span class="mb-go">Resume</span>
  </button>`;
}
