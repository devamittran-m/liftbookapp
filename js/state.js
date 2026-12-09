import { loadAll, save } from './store.js';
import { uid, isWorkSet, e1rm } from './util.js';

export const S = { ready: false };
export const EX = new Map();
export let EX_LIST = [];
const subs = new Set();

export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
export function emit() { for (const f of subs) f(); }

export async function init() {
  const [data, lib] = await Promise.all([
    loadAll(),
    fetch('exercises.json').then(r => r.json()),
  ]);
  Object.assign(S, data);
  for (const e of lib) EX.set(e.id, e);
  rebuildCustom();
  S.ready = true;
  emit();
}

export function rebuildCustom() {
  for (const [id, e] of EX) if (e.custom) EX.delete(id);
  for (const c of S.custom) EX.set(c.id, { ...c, custom: true, img: 0, ins: c.ins || [] });
  EX_LIST = [...EX.values()].sort((a, b) => a.n.localeCompare(b.n));
}

// Replace a top-level key, persist, re-render.
export function put(key, val, delay = 0) {
  S[key] = val;
  save(key, val, delay);
  if (key === 'custom') rebuildCustom();
  emit();
}
export function mutate(key, fn, delay = 0) {
  const copy = structuredClone(S[key]);
  const r = fn(copy);
  put(key, r === undefined ? copy : r, delay);
}

export const exName = id => (EX.get(id) || { n: 'Deleted exercise' }).n;
export const exOf = id => {
  const e = EX.get(id) || { id, n: 'Deleted exercise', p: [], s: [], eq: 'none', t: 'weight_reps', img: 0, ins: [] };
  const o = !e.custom && S.settings && S.settings.tracks && S.settings.tracks[id];
  return o ? { ...e, t: o } : e;
};

// ---------- Workouts ----------
const blankSet = (type = 'normal') => ({ type, weight: '', reps: '', dur: '', dist: '', done: false });

export function startWorkout(routine) {
  const w = {
    id: uid(), name: routine ? routine.name : 'Workout', routineId: routine ? routine.id : null,
    start: Date.now(), notes: '',
    exercises: routine ? routine.exercises.map(e => ({
      id: uid(), exId: e.exId, notes: e.notes || '', rest: e.rest ?? S.settings.rest,
      sets: e.sets.map(s => ({ ...blankSet(s.type), target: { weight: s.weight, reps: s.reps, dur: s.dur, dist: s.dist } })),
    })) : [],
  };
  put('active', w);
}

export function newWorkoutExercise(exId) {
  return { id: uid(), exId, notes: '', rest: S.settings.rest, sets: [blankSet(), blankSet(), blankSet()] };
}
export { blankSet };

export function updateActive(fn) { mutate('active', fn, 250); }

export function finishWorkout(extra = {}) {
  const w = structuredClone(S.active);
  Object.assign(w, extra);
  w.end = w.end || Date.now();
  w.exercises = w.exercises
    .map(e => ({ ...e, sets: e.sets.filter(s => s.done).map(({ target, ...s }) => s) }))
    .filter(e => e.sets.length);
  put('workouts', [w, ...S.workouts].sort((a, b) => b.start - a.start));
  put('active', null);
  return w;
}

// All completed sets of one exercise, newest workout first
export function historyFor(exId) {
  const out = [];
  for (const w of S.workouts) {
    const e = w.exercises.filter(x => x.exId === exId);
    if (e.length) out.push({ w, sets: e.flatMap(x => x.sets) });
  }
  return out;
}

export function previousSets(exId) {
  for (const w of S.workouts) {
    const e = w.exercises.find(x => x.exId === exId);
    if (e) return e.sets;
  }
  return null;
}

// Personal records for an exercise, optionally only counting workouts before `before`
export function recordsFor(exId, before = Infinity) {
  const r = { weight: 0, e1rm: 0, volume: 0, reps: 0, dur: 0, dist: 0 };
  for (const w of S.workouts) {
    if (w.start >= before) continue;
    for (const e of w.exercises) {
      if (e.exId !== exId) continue;
      for (const s of e.sets) {
        if (!isWorkSet(s)) continue;
        const wt = +s.weight || 0, rp = +s.reps || 0;
        r.weight = Math.max(r.weight, wt);
        r.e1rm = Math.max(r.e1rm, e1rm(wt, rp));
        r.volume = Math.max(r.volume, wt * rp);
        r.reps = Math.max(r.reps, rp);
        r.dur = Math.max(r.dur, +s.dur || 0);
        r.dist = Math.max(r.dist, +s.dist || 0);
      }
    }
  }
  return r;
}

// PRs set in a given workout: compare each set against records before it
export function prsIn(w) {
  const out = [];
  for (const e of w.exercises) {
    const prev = recordsFor(e.exId, w.start);
    const had = S.workouts.some(x => x.start < w.start && x.exercises.some(y => y.exId === e.exId));
    if (!had) continue; // first time doing an exercise isn't a PR
    const best = { weight: 0, e1rm: 0, volume: 0, reps: 0 };
    for (const s of e.sets) {
      if (!isWorkSet(s)) continue;
      const wt = +s.weight || 0, rp = +s.reps || 0;
      best.weight = Math.max(best.weight, wt);
      best.e1rm = Math.max(best.e1rm, e1rm(wt, rp));
      best.volume = Math.max(best.volume, wt * rp);
      best.reps = Math.max(best.reps, rp);
    }
    const t = exOf(e.exId).t;
    if (t === 'weight_reps' || t === 'weighted_bw') {
      if (best.weight > prev.weight) out.push({ exId: e.exId, kind: 'Heaviest weight', v: best.weight, unit: 'w' });
      if (best.e1rm > prev.e1rm + 0.01) out.push({ exId: e.exId, kind: 'Best est. 1RM', v: best.e1rm, unit: 'w' });
      if (best.volume > prev.volume) out.push({ exId: e.exId, kind: 'Best set volume', v: best.volume, unit: 'w' });
    } else if (t === 'reps' && best.reps > prev.reps) {
      out.push({ exId: e.exId, kind: 'Most reps', v: best.reps, unit: 'reps' });
    }
  }
  return out;
}

// ---------- Routines ----------
export function newRoutine(folderId = null) {
  return { id: uid(), name: '', folderId, exercises: [], notes: '' };
}
export function saveRoutine(r) {
  mutate('routines', list => {
    const i = list.findIndex(x => x.id === r.id);
    if (i >= 0) list[i] = r; else list.push(r);
  });
}
export function routineFromWorkout(w) {
  return {
    id: uid(), name: w.name, folderId: null, notes: '',
    exercises: w.exercises.map(e => ({
      exId: e.exId, rest: e.rest ?? S.settings.rest, notes: e.notes || '',
      sets: e.sets.map(s => ({ type: s.type, weight: s.weight, reps: s.reps, dur: s.dur, dist: s.dist })),
    })),
  };
}
