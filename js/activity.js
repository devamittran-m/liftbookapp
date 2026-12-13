// Daily activity data: steps, logged food and activities, and the calorie maths
// behind the dashboards.
import { S, mutate } from './state.js';
import { dayKey, uid, workoutSets } from './util.js';

const DAY = 864e5;

// Body details come from the plan, or from the small profile in Settings
export function profile() {
  const pp = (S.plan && S.plan.profile) || S.settings.profile || null;
  const latest = S.body.slice().sort((a, b) => b.t - a.t)[0];
  if (!pp) return latest ? { kg: latest.kg } : null;
  return { ...pp, kg: latest ? latest.kg : pp.kg };
}
export function hasProfile() { const p = profile(); return !!(p && p.cm && p.age && p.sex && p.kg); }

export function goals() {
  return { steps: 8000, active: 400, move: 30, ...(S.settings.goals || {}) };
}

// Mifflin-St Jeor resting energy for a whole day
export function bmrDay(p) {
  if (!p || !p.cm || !p.age || !p.kg) return 0;
  return Math.round(10 * p.kg + 6.25 * p.cm - 5 * p.age + (p.sex === 'female' ? -161 : 5));
}
// Step length ≈ 41.4% of height
export function strideKm(p) { return p && p.cm ? p.cm * 0.414 / 100000 : 0.00072; }
// Walking costs ~0.52 kcal per kg per km above resting (≈3.5 MET at 4.8 km/h)
export function stepsKcal(steps, p) { return Math.round((steps || 0) * strideKm(p) * ((p && p.kg) || 70) * 0.52); }
export function stepsKm(steps, p) { return (steps || 0) * strideKm(p); }

// Lifting: MET 3.5–6 from the Compendium, picked by how dense the session was
export function workoutMin(w) { return Math.min(180, Math.max(1, ((w.end || w.start) - w.start) / 60000)); }
export function workoutKcal(w, p) {
  const min = workoutMin(w);
  const density = workoutSets(w) / min;
  const met = density >= 0.4 ? 6 : density >= 0.2 ? 5 : 3.5;
  return Math.round((met - 1) * ((p && p.kg) || 70) * min / 60);
}

export function dayStats(key, p = profile()) {
  const today = dayKey(Date.now());
  const st = (S.steps || {})[key] || {};
  const steps = st.steps || 0;
  const workouts = S.workouts.filter(w => dayKey(w.start) === key);
  const entries = (S.journal || []).filter(e => dayKey(e.t) === key);
  const acts = entries.filter(e => e.kind === 'activity');
  const foods = entries.filter(e => e.kind === 'food');
  const stepKcal = stepsKcal(steps, p);
  const wKcal = workouts.reduce((a, w) => a + workoutKcal(w, p), 0);
  const aKcal = acts.reduce((a, e) => a + (e.kcal || 0), 0);
  const ours = stepKcal + wKcal + aKcal;
  const active = Math.max(st.kcal || 0, ours);
  let bmr = bmrDay(p);
  if (key === today) { const d = new Date(); bmr = Math.round(bmr * (d.getHours() * 60 + d.getMinutes()) / 1440); }
  else if (key > today) bmr = 0;
  const sum = k => foods.reduce((a, e) => a + (+e[k] || 0), 0);
  return {
    key, steps, km: st.km || stepsKm(steps, p), stepSrc: st.src, stepKcal, healthKcal: st.kcal || 0,
    workouts, workoutKcal: wKcal, workoutMin: Math.round(workouts.reduce((a, w) => a + workoutMin(w), 0)),
    acts, actKcal: aKcal, actMin: acts.reduce((a, e) => a + (e.min || 0), 0),
    moveMin: Math.round(workouts.reduce((a, w) => a + workoutMin(w), 0) + acts.reduce((a, e) => a + (e.min || 0), 0)),
    active, bmr, total: bmr + active, foods, eaten: Math.round(sum('kcal')), protein: Math.round(sum('p')),
    carbs: Math.round(sum('c')), fat: Math.round(sum('f')),
  };
}

export function keysBack(n, end = Date.now()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(end - i * DAY));
  return out;
}
export function monthKeys(y, m) {
  const n = new Date(y, m + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${y}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
}

// ---------- Writes ----------
export function setSteps(key, patch) {
  mutate('steps', m => { m[key] = { ...(m[key] || {}), ...patch, t: Date.now() }; });
}
export function addSteps(key, n, src = 'manual') {
  const cur = ((S.steps || {})[key] || {}).steps || 0;
  setSteps(key, { steps: cur + n, src });
}
export function addEntry(e) {
  const entry = { id: uid(), t: Date.now(), ...e };
  mutate('journal', l => { l.push(entry); });
  return entry;
}
export function removeEntry(id) { mutate('journal', l => l.filter(x => x.id !== id)); }

// ---------- Apple Health import (text copied by an iPhone Shortcut) ----------
// Accepts lines like "steps 8432", "active 410", "distance 6.1",
// or "2026-12-13, 8432, 410, 6.1" (date, steps, active kcal, km) for several days.
export function parseHealth(text) {
  const today = dayKey(Date.now());
  const out = {};
  const num = s => {
    s = String(s).trim();
    if (/^\d{1,3}([,.\s ]\d{3})+$/.test(s)) s = s.replace(/[,.\s ]/g, '');
    return parseFloat(s.replace(',', '.'));
  };
  const put = (k, f, v) => { if (!isNaN(v)) { out[k] = out[k] || {}; out[k][f] = v; } };
  for (const raw of String(text).split(/[\n;]+/)) {
    const line = raw.trim().toLowerCase();
    if (!line) continue;
    const dm = line.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (dm) {
      const key = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
      const rest = line.replace(dm[0], ' ');
      const nums = rest.match(/\d[\d,. ]*\d|\d/g) || [];
      if (/step/.test(rest) || nums.length >= 1) put(key, 'steps', Math.round(num(nums[0])));
      if (nums[1]) put(key, 'kcal', Math.round(num(nums[1])));
      if (nums[2]) put(key, 'km', num(nums[2]));
      continue;
    }
    const m = line.match(/(steps?|active(?: energy)?|kcal|calories|distance|km)\s*[:=]?\s*(\d[\d,. ]*)/);
    if (m) {
      const v = num(m[2]);
      if (/step/.test(m[1])) put(today, 'steps', Math.round(v));
      else if (/dist|km/.test(m[1])) put(today, 'km', v > 100 ? v / 1000 : v);
      else put(today, 'kcal', Math.round(v));
    } else if (/^\d[\d,. ]*$/.test(line)) {
      put(today, 'steps', Math.round(num(line)));
    }
  }
  return out;
}

export function applyHealth(parsed) {
  const keys = Object.keys(parsed);
  mutate('steps', m => {
    for (const k of keys) m[k] = { ...(m[k] || {}), ...parsed[k], src: 'health', t: Date.now() };
  });
  return keys.length;
}
