// Turns spoken phrases into log entries. Works offline with plain rules.
import { EX_LIST, exOf } from './state.js';
import { POOLS } from './planner-data.js';
import { FOODS } from './foods.js';
import { ACTS, activityKcal } from './activities.js';
import { KG_PER_LB } from './util.js';

// ---------- Numbers spoken as words ----------
const ONES = { zero: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUMWORD = new Set([...Object.keys(ONES), ...Object.keys(TENS), 'hundred', 'thousand', 'point', 'and', 'half', 'dozen', 'couple']);

export function wordsToNumbers(text) {
  const toks = text.split(/\s+/);
  const out = [];
  let i = 0;
  while (i < toks.length) {
    const w = toks[i];
    if ((w in ONES || w in TENS) && !((w === 'a' || w === 'an') && !NUMWORD.has(toks[i + 1] || '') && !/^(half|dozen|couple)$/.test(toks[i + 1] || ''))) {
      let total = 0, cur = 0, dec = '', j = i, seen = false;
      while (j < toks.length) {
        const t = toks[j];
        if (t in ONES && !(seen && (t === 'a' || t === 'an'))) { cur += ONES[t]; seen = true; j++; }
        else if (t in TENS) { cur += TENS[t]; seen = true; j++; }
        else if (t === 'hundred' && seen) { cur *= 100; j++; }
        else if (t === 'thousand' && seen) { total += cur * 1000; cur = 0; j++; }
        else if (t === 'point' && seen && toks[j + 1] in ONES) { dec = String(ONES[toks[j + 1]]); j += 2; break; }
        else if (t === 'and' && toks[j + 1] === 'a' && toks[j + 2] === 'half') { dec = '5'; j += 3; break; }
        else if (t === 'half' && seen) { cur = cur === 1 ? 0.5 : cur * 0.5; j++; }
        else if (t === 'dozen' && seen) { cur *= 12; j++; }
        else break;
      }
      const n = total + cur;
      out.push(dec ? `${n}.${dec}` : String(n));
      i = j;
    } else if (w === 'half') { out.push('0.5'); i++; }
    else if (w === 'couple' || (w === 'a' && toks[i + 1] === 'couple')) { out.push('2'); i += w === 'a' ? 2 : 1; if (toks[i] === 'of') i++; }
    else { out.push(w); i++; }
  }
  return out.join(' ');
}

function norm(text) {
  let t = ' ' + String(text).toLowerCase().replace(/[’']/g, '').replace(/[,!?]/g, ' ').replace(/(\d),(\d{3})/g, '$1$2') + ' ';
  t = wordsToNumbers(t.trim());
  t = ' ' + t + ' ';
  t = t.replace(/(\d+(?:\.\d+)?) ?(?:k|thousand) (steps?)\b/g, (_, n, w) => `${Math.round(+n * 1000)} ${w}`)
    .replace(/(\d+(?:\.\d+)?) thousand\b/g, (_, n) => String(Math.round(+n * 1000)));
  t = t.replace(/(\d)\s*(kgs?|kilos?|kilograms?|kilo grams?)\b/g, '$1 kg')
    .replace(/(\d)\s*(lbs?|pounds?)\b/g, '$1 lb')
    .replace(/(\d)\s*(reps?|repetitions?|times)\b/g, '$1 reps')
    .replace(/(\d)\s*(seconds?|secs?|s)\b/g, '$1 sec')
    .replace(/(\d)\s*(minutes?|mins?)\b/g, '$1 min')
    .replace(/(\d)\s*(hours?|hrs?)\b/g, '$1 hr')
    .replace(/(\d)\s*(kilometers?|kilometres?|kms?|k)\b/g, '$1 km')
    .replace(/(\d)\s*(miles?)\b/g, '$1 mi')
    .replace(/(\d)\s*(grams?|gms?|g)\b/g, '$1 g')
    .replace(/(\d)\s*(calories?|kcals?|cals?)\b/g, '$1 kcal')
    .replace(/(\d)x(\d)/g, '$1 x $2')
    .replace(/\s+/g, ' ');
  return t;
}

// ---------- Exercise name matching ----------
const SYN = {
  'overhead press': 'shoulder press', bench: 'bench press', ohp: 'shoulder press', rdl: 'romanian deadlift', rdls: 'romanian deadlift',
  'pull ups': 'pullups', 'pull up': 'pullups', pullup: 'pullups', 'chin ups': 'chin-up', 'chin up': 'chin-up', chinups: 'chin-up',
  'push ups': 'pushups', 'push up': 'pushups', pushup: 'pushups', db: 'dumbbell', dbs: 'dumbbell', bb: 'barbell',
  lat: 'lat pulldown', lats: 'lat pulldown', pulldowns: 'pulldown', curls: 'curl', squats: 'squat', deadlifts: 'deadlift',
  'skull crushers': 'skullcrusher', 'skull crusher': 'skullcrusher', 'leg raises': 'leg raise', 'calf raises': 'calf raise',
  'lateral raises': 'lateral raise', 'side raises': 'side lateral raise', flyes: 'fly', flies: 'fly', flys: 'fly',
  'military press': 'military press', 'shoulder press': 'shoulder press', 'hip thrusts': 'hip thrust', lunges: 'lunge',
  rows: 'row', dips: 'dips', 'face pulls': 'face pull', 'tricep': 'triceps', 'pushdowns': 'pushdown',
};
const tokenize = s => s.toLowerCase().replace(/[_\-()/]/g, ' ').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean)
  .map(w => w.length > 4 && w.endsWith('es') && !w.endsWith('ses') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const STOP = new Set(['set', 'sets', 'did', 'do', 'i', 'just', 'of', 'the', 'with', 'at', 'for', 'by', 'x', 'and', 'a', 'kg', 'lb', 'reps', 'log',
  'logged', 'then', 'on', 'my', 'please', 'add', 'done', 'completed', 'complete', 'rep', 'sec', 'min', 'hr', 'km', 'warm', 'up', 'warmup',
  'drop', 'failure', 'to', 'it', 'that', 'was', 'is', 'another', 'next', 'more', 'one', 'got', 'made', 'bodyweight', 'body', 'weight', 'me', 'now', 'this',
  'exercise', 'okay', 'ok', 'so', 'um', 'uh', 'like', 'heavy', 'light', 'same', 'again', 'repeat', 'as', 'before', 'last', 'time']);
const COMMON = new Set(Object.values(POOLS).flat().filter(e => !e.homeOnly).map(e => e.id));
const MAIN = new Set(Object.values(POOLS).flat().filter(e => e.main && !e.homeOnly).map(e => e.id));
let cache = null;
function index() {
  if (cache && cache.n === EX_LIST.length) return cache.list;
  cache = { n: EX_LIST.length, list: EX_LIST.map(e => ({ id: e.id, toks: tokenize(e.n), common: COMMON.has(e.id), main: MAIN.has(e.id) })) };
  return cache.list;
}

const EQUIP_WORDS = ['barbell', 'dumbbell', 'cable', 'machine', 'band', 'kettlebell', 'smith', 'ez', 'lever', 'leverage'];
export function matchExercise(phrase, preferIds = [], equipPref = 'barbell') {
  let p = ' ' + phrase.toLowerCase() + ' ';
  for (const [k, v] of Object.entries(SYN)) p = p.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
  const q = tokenize(p).filter(t => !STOP.has(t) && !/^\d/.test(t));
  if (!q.length) return null;
  const saidEquip = q.some(t => EQUIP_WORDS.includes(t));
  let best = null;
  for (const e of index()) {
    let hit = 0;
    for (const t of q) if (e.toks.some(n => n === t || (t.length >= 5 && n.startsWith(t)) || (n.length >= 5 && t.startsWith(n)))) hit++;
    if (!hit) continue;
    const cover = hit / q.length;
    const prec = hit / e.toks.length;
    const score = cover * 2 + prec * 0.5 + (preferIds.includes(e.id) && cover > 0.99 ? 1.5 : 0) + (e.common ? 0.4 : 0) + (e.main ? 0.3 : 0) + (!saidEquip && e.toks.includes(equipPref) ? 0.35 : 0);
    if (cover >= 0.5 && (!best || score > best.score)) best = { id: e.id, score, cover };
  }
  return best && best.cover >= 0.5 ? best.id : null;
}

// ---------- Workout phrases ----------
// Returns { cmd } or { exId?, weight?, reps?, dur?, dist?, type? }
export function parseSet(text, unit, preferIds = [], equipPref = 'barbell') {
  const t = norm(String(text).toLowerCase().replace(/\b(one more|another one|another|one set|1 set|a set)\b/g, ' '));
  if (/\b(undo|delete( the)? last|remove( the)? last|scratch that|cancel that)\b/.test(t)) return { cmd: 'undo' };
  if (/\b(skip|stop|cancel|end) (the )?rest\b/.test(t)) return { cmd: 'skipRest' };
  const rm = t.match(/\brest (?:for )?(\d+(?:\.\d+)?) (sec|min)\b/);
  if (rm && !/\breps\b|\bkg\b|\blb\b/.test(t)) return { cmd: 'rest', sec: Math.round(+rm[1] * (rm[2] === 'min' ? 60 : 1)) };
  if (/\b(finish|end|complete) (the |my )?workout\b/.test(t)) return { cmd: 'finish' };
  const out = {};
  if (/\b(same again|same as before|repeat( that)?|again|same)\b/.test(t) && !/\d/.test(t)) out.repeat = true;
  if (/\bwarm ?up\b/.test(t)) out.type = 'warmup';
  else if (/\bdrop ?set\b/.test(t)) out.type = 'drop';
  else if (/\b(to failure|failure set)\b/.test(t)) out.type = 'failure';
  const toKg = (v, u) => (u ? (u === 'lb' ? v * KG_PER_LB : v) : unit === 'lbs' ? v * KG_PER_LB : v);
  let m;
  if ((m = t.match(/(\d+(?:\.\d+)?)(?: (kg|lb))? (?:for|by|x) (\d+)(?: reps)?\b/))) { out.weight = toKg(+m[1], m[2]); out.reps = +m[3]; }
  else if ((m = t.match(/(\d+)(?: reps)? (?:at|with|of) (\d+(?:\.\d+)?)(?: (kg|lb))?/))) { out.reps = +m[1]; out.weight = toKg(+m[2], m[3]); }
  else {
    if ((m = t.match(/(\d+(?:\.\d+)?) (kg|lb)\b/))) out.weight = toKg(+m[1], m[2]);
    if ((m = t.match(/(\d+) reps\b/))) out.reps = +m[1];
  }
  if ((m = t.match(/(\d+(?:\.\d+)?) (sec|min)\b/))) out.dur = Math.round(+m[1] * (m[2] === 'min' ? 60 : 1));
  if ((m = t.match(/(\d+(?:\.\d+)?) (km|mi)\b/))) out.dist = m[2] === 'mi' ? +m[1] * 1.609 : +m[1];
  if (/\bbody ?weight\b/.test(t) && out.weight === undefined) out.weight = 0;
  // A lone number is reps
  if (out.reps === undefined && out.weight === undefined && out.dur === undefined && out.dist === undefined) {
    const nums = t.match(/\b\d+(?:\.\d+)?\b/g);
    if (nums && nums.length === 1) out.reps = Math.round(+nums[0]);
    else if (nums && nums.length === 2) { out.weight = toKg(+nums[0]); out.reps = Math.round(+nums[1]); }
  }
  const words = t.replace(/\d+(?:\.\d+)?/g, ' ');
  const exId = matchExercise(words, preferIds, equipPref);
  if (exId) out.exId = exId;
  if (!out.repeat && out.reps === undefined && out.weight === undefined && out.dur === undefined && out.dist === undefined && !out.exId) return null;
  return out;
}

// ---------- General phrases (food, activities, steps, weight) ----------
function findFood(phrase) {
  let best = null;
  for (const f of FOODS) for (const a of f.alias) {
    if (new RegExp(`\\b${a}\\b`).test(phrase) && (!best || a.length > best.a.length)) best = { f, a };
  }
  return best;
}

function findAct(t) {
  let best = null;
  for (const a of ACTS) for (const w of a.w) if (new RegExp(`\\b${w}\\b`).test(t) && (!best || w.length > best.w.length)) best = { a, w };
  return best && best.a;
}

export function parseGeneral(text, ctx) {
  const t = norm(text);
  const kg = ctx.kg || 70;
  const actions = [];
  let m;
  // Body weight
  if ((m = t.match(/\b(?:i weigh|my weight is|weight is|weighed|weigh in|weigh-in|body weight|weight)\b(?: is| was| of| at)? (\d+(?:\.\d+)?)(?: (kg|lb))?/))) {
    const v = +m[1];
    const u = m[2] || (ctx.unit === 'lbs' ? 'lb' : 'kg');
    const kgv = u === 'lb' ? v * KG_PER_LB : v;
    if (kgv > 30 && kgv < 300) return [{ type: 'weight', kg: kgv, label: `Body weight ${m[1]} ${u}` }];
  }
  // Steps
  if ((m = t.match(/(\d+(?:\.\d+)?)(?: thousand| k)? steps\b/))) {
    let n = +m[1];
    if (/thousand|\bk steps/.test(m[0]) || n < 100 && /\d k/.test(m[0])) n *= 1000;
    actions.push({ type: 'steps', n: Math.round(n), label: `${Math.round(n).toLocaleString()} steps` });
  }
  // Activity
  const act = findAct(t);
  const isFood = /\b(ate|eat|eating|had|have|drank|drink|breakfast|lunch|dinner|snack|meal)\b/.test(t) || (/\bkcal\b/.test(t) && !act);
  if (act && !(isFood && !/\b(min|hr|km|mi)\b/.test(t))) {
    let min = 0;
    if ((m = t.match(/(\d+(?:\.\d+)?) hr\b/))) min += +m[1] * 60;
    if ((m = t.match(/(\d+(?:\.\d+)?) min\b/))) min += +m[1];
    if (/\b(an|one) hour\b/.test(t) && !min) min = 60;
    if (/\bhalf (an )?hour\b/.test(t) && !min) min = 30;
    let dist = 0;
    if ((m = t.match(/(\d+(?:\.\d+)?) (km|mi)\b/))) dist = m[2] === 'mi' ? +m[1] * 1.609 : +m[1];
    if (!min && dist) min = Math.round(dist / ({ run: 10, jog: 8.5, cycle: 18, spin: 20, walk: 5, brisk: 6, hike: 4, swim: 2.5, row: 12, skate: 12 }[act.k] || 6) * 60);
    let kcal = (m = t.match(/(\d+) kcal\b/)) ? +m[1] : 0;
    if (min || kcal) {
      if (!kcal) kcal = activityKcal(act.met, kg, min);
      actions.push({ type: 'activity', name: act.n, met: act.met, min: Math.round(min), dist, kcal, label: `${act.n}${min ? ` · ${Math.round(min)} min` : ''}${dist ? ` · ${Math.round(dist * 10) / 10} km` : ''} · ~${kcal} kcal` });
    }
    if (actions.length) return actions;
  }
  if (actions.length && !isFood) return actions;
  // Food: split into items
  const body = t.replace(/\b(i |just |for )?(ate|eat|eating|had|have|drank|drink)\b/g, ' ').replace(/\b(for )?(breakfast|lunch|dinner|snack|a meal|meal)\b/g, ' ');
  const meal = (t.match(/\b(breakfast|lunch|dinner|snack)\b/) || [])[1];
  const parts = body.split(/\band\b|\bwith\b|\bplus\b|,|\+/).map(s => s.trim()).filter(Boolean);
  const kcalAll = (m = t.match(/(\d+) kcal\b/)) ? +m[1] : 0;
  const protAll = ((m = t.match(/(\d+(?:\.\d+)?) g(?: of)? protein\b/)) || (m = t.match(/protein (\d+(?:\.\d+)?)( g)?\b/))) ? +m[1] : 0;
  if (kcalAll) {
    const name = body.replace(/\d+(?:\.\d+)? (kcal|g)\b/g, ' ').replace(/\b(of )?protein\b/g, ' ').replace(/\b(about|around|roughly|approximately|calories|worth)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const nice = name ? name[0].toUpperCase() + name.slice(1) : (meal ? meal[0].toUpperCase() + meal.slice(1) : 'Food');
    return [...actions, { type: 'food', name: nice, kcal: kcalAll, p: protAll, c: 0, f: 0, meal, label: `${nice} · ${kcalAll} kcal${protAll ? ` · ${protAll} g protein` : ''}` }];
  }
  for (const part of parts) {
    const hit = findFood(part);
    if (!hit) { if (/[a-z]{3,}/.test(part.replace(/\b(a|an|the|some|of|bowl|plate|cup|glass|piece|slice|scoop)\b/g, ''))) actions.push({ type: 'unknown', text: part, label: `Couldn't find "${part}"` }); continue; }
    const f = hit.f;
    let qty = 1, grams = 0;
    if ((m = part.match(/(\d+(?:\.\d+)?) g\b/))) grams = +m[1];
    else if ((m = part.match(/(\d+(?:\.\d+)?)/))) qty = +m[1];
    if (/\bhalf\b/.test(part) && qty === 1) qty = 0.5;
    const mult = grams ? grams / f.g : qty;
    const r = v => Math.round(v * mult * 10) / 10;
    actions.push({
      type: 'food', name: f.n, kcal: Math.round(f.kcal * mult), p: r(f.p), c: r(f.c), f: r(f.f), meal,
      qty: grams ? `${grams} g` : `${qty} ${f.serving}`,
      label: `${f.n} · ${grams ? `${grams} g` : `${qty} × ${f.serving}`} · ${Math.round(f.kcal * mult)} kcal · ${r(f.p)} g protein`,
    });
  }
  return actions;
}

export { norm, exOf };
