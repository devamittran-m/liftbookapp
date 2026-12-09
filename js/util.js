export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const KG_PER_LB = 0.45359237;

export function toDisplay(kg, unit) {
  if (kg === '' || kg == null || isNaN(kg)) return '';
  const v = unit === 'lbs' ? kg / KG_PER_LB : kg;
  return String(Math.round(v * 100) / 100);
}
export function fromDisplay(v, unit) {
  if (v === '' || v == null) return '';
  const n = parseFloat(String(v).replace(',', '.'));
  if (isNaN(n)) return '';
  return unit === 'lbs' ? n * KG_PER_LB : n;
}
export function fmtW(kg, unit, digits = 1) {
  const v = unit === 'lbs' ? kg / KG_PER_LB : kg;
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  return r.toLocaleString(undefined, { maximumFractionDigits: digits });
}
export function fmtBig(kg, unit) {
  const v = unit === 'lbs' ? kg / KG_PER_LB : kg;
  return Math.round(v).toLocaleString() + ' ' + unit;
}

export function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h}h ${m}min`;
  if (m) return s && m < 10 ? `${m}min ${s}s` : `${m}min`;
  return `${s}s`;
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
export function parseClock(str) {
  if (str === '' || str == null) return '';
  const p = String(str).split(':').map(x => parseFloat(x) || 0);
  if (p.length === 1) return p[0];
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] * 3600 + p[1] * 60 + p[2];
}

export function fmtDate(ts, opts) {
  return new Date(ts).toLocaleDateString(undefined, opts || { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function weekStart(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const wd = (d.getDay() + 6) % 7; // Monday start
  d.setDate(d.getDate() - wd);
  return d.getTime();
}

// Epley estimated one-rep max
export const e1rm = (w, r) => (!w || !r ? 0 : r === 1 ? w : w * (1 + r / 30));

export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');

export function isWorkSet(s) { return s.done && s.type !== 'warmup'; }

export function setVolume(s) {
  return isWorkSet(s) && s.weight && s.reps ? s.weight * s.reps : 0;
}
export function workoutVolume(w) {
  let v = 0;
  for (const e of w.exercises) for (const s of e.sets) v += setVolume(s);
  return v;
}
export function workoutSets(w) {
  let n = 0;
  for (const e of w.exercises) for (const s of e.sets) if (isWorkSet(s)) n++;
  return n;
}

export const MUSCLES = ['chest', 'shoulders', 'triceps', 'biceps', 'forearms', 'lats', 'middle back', 'lower back', 'traps', 'abdominals', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'neck'];
export const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'body only', 'kettlebells', 'bands', 'e-z curl bar', 'medicine ball', 'exercise ball', 'foam roll', 'other', 'none'];
export const MUSCLE_GROUPS = {
  Chest: ['chest'], Back: ['lats', 'middle back', 'lower back', 'traps'], Shoulders: ['shoulders'],
  Arms: ['biceps', 'triceps', 'forearms'], Legs: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
  Core: ['abdominals'], Other: ['neck'],
};
export function groupOf(muscle) {
  for (const [g, ms] of Object.entries(MUSCLE_GROUPS)) if (ms.includes(muscle)) return g;
  return 'Other';
}

export const SET_TYPES = {
  normal: { label: '', name: 'Normal set' },
  warmup: { label: 'W', name: 'Warm-up' },
  drop: { label: 'D', name: 'Drop set' },
  failure: { label: 'F', name: 'Failure' },
};

export const TRACK = {
  weight_reps: 'Weight & reps',
  reps: 'Bodyweight reps',
  weighted_bw: 'Weighted bodyweight',
  duration: 'Duration',
  distance_time: 'Distance & time',
};

export function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    return navigator.share({ files: [file], title: name }).catch(() => {});
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

let actx;
export function beep() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    [0, 0.18, 0.36].forEach((d, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.3, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.15);
      o.connect(g).connect(actx.destination);
      o.start(t + d); o.stop(t + d + 0.16);
    });
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
}
// iOS needs audio unlocked from a tap before the timer can beep
export function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) {}
}
