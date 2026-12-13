// Planner engine: nutrition targets, weekly sessions, 3-week blocks with
// exercise rotation, deloads and calorie auto-adjustment. Pure functions plus a
// few helpers that read workout history.
import { POOLS, PATTERN_GROUP, PRIORITY_EXTRA, SESSIONS, SPLITS, PHASES, CARDIO } from './planner-data.js';
import { S, EX, historyFor, blankSet } from './state.js';
import { uid, weekStart, e1rm, isWorkSet, KG_PER_LB } from './util.js';

const DAY = 864e5, WEEK = 7 * DAY;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ---------- Random numbers that repeat for the same seed ----------
function hash(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const rngFor = key => hash(key);

// ---------- Nutrition ----------
export const ACTIVITY = {
  sedentary: { label: 'Mostly sitting (desk job, <5k steps)', f: 1.2 },
  light: { label: 'Lightly active (5–8k steps)', f: 1.35 },
  moderate: { label: 'Active (8–12k steps or on feet at work)', f: 1.5 },
  very: { label: 'Very active (physical job, 12k+ steps)', f: 1.65 },
};
export const GOALS = {
  lose: 'Lose fat',
  gain: 'Build muscle',
  recomp: 'Recomp (lose fat & build muscle)',
  strength: 'Get stronger',
  fitness: 'General fitness & health',
};
export const LEVELS = {
  beginner: 'Beginner (under 6 months of regular lifting)',
  intermediate: 'Intermediate (6 months – 2 years)',
  advanced: 'Advanced (2+ years, progress is slow)',
};
export const EQUIP = {
  gym: 'Full gym',
  db: 'Dumbbells & a bench',
  home: 'Bodyweight & resistance bands',
};

export function suggestGoal(p) {
  const d = (+p.goalKg || +p.kg) - +p.kg;
  return d < -1 ? 'lose' : d > 1 ? 'gain' : 'recomp';
}

export function nutrition(p, kcalAdj = 0) {
  const kg = +p.kg, cm = +p.cm, age = +p.age, goalKg = +p.goalKg || kg;
  const bmr = 10 * kg + 6.25 * cm - 5 * age + (p.sex === 'female' ? -161 : 5);
  const trainF = 0.025 * (+p.days || 3) * ((+p.minutes || 60) / 60);
  const tdee = bmr * ((ACTIVITY[p.activity] || ACTIVITY.light).f + trainF);
  const m = cm / 100, bmi = kg / (m * m);
  const goalBmi = goalKg / (m * m);
  const warn = [];
  let dir = 0, ratePct = 0;
  const diff = goalKg - kg;
  if (p.goal === 'lose' || ((p.goal === 'strength' || p.goal === 'fitness' || p.goal === 'recomp') && diff < -1)) {
    dir = -1;
    ratePct = p.goal === 'lose' ? (bmi >= 30 ? 1.0 : bmi >= 25 ? 0.75 : 0.5) : 0.5;
  } else if (p.goal === 'gain' || ((p.goal === 'strength' || p.goal === 'fitness') && diff > 1)) {
    dir = 1;
    ratePct = p.goal === 'gain' ? ({ beginner: 0.5, intermediate: 0.3, advanced: 0.15 }[p.level] || 0.3) : 0.25;
  }
  const autoPct = ratePct;
  // Your own pace: kg per week, or a number of weeks to reach the goal weight
  const custom = Math.abs(diff) > 0.5 && (p.pace === 'rate' && +p.paceKg > 0 ? +p.paceKg
    : p.pace === 'weeks' && +p.paceWeeks > 0 ? Math.abs(diff) / +p.paceWeeks : 0);
  if (custom) dir = Math.sign(diff);
  // Healthy upper limits: lose ≤1% of body weight a week (Helms 2014); gain ≤0.5% (≤0.25% if advanced; Iraki 2019)
  const loseDir = dir < 0 || (dir === 0 && diff < -0.5);
  const maxPct = loseDir ? 1.0 : p.level === 'advanced' ? 0.25 : 0.5;
  const maxKg = kg * maxPct / 100;
  const recPct = loseDir ? (bmi >= 30 ? 1.0 : bmi >= 25 ? 0.75 : 0.5) : ({ beginner: 0.5, intermediate: 0.3, advanced: 0.15 }[p.level] || 0.3);
  const recKg = kg * (autoPct || recPct) / 100;
  const simWeeks = pct => { let w = kg, n = 0; while (loseDir ? w > goalKg : w < goalKg) { w += (loseDir ? -1 : 1) * w * pct / 100; n++; if (n > 520) break; } return n; };
  const minWeeks = Math.abs(diff) > 0.5 ? simWeeks(maxPct) : null;
  if (dir < 0 && bmi < 18.5) { warn.push('Your BMI is already under 18.5, so the plan keeps you at maintenance instead of a deficit. Talk to a doctor before trying to lose weight.'); dir = 0; ratePct = 0; }
  if (dir < 0 && goalBmi < 18.5) warn.push(`Your goal weight is a BMI of ${goalBmi.toFixed(1)}, which is classed as underweight. Consider a higher goal.`);
  if (+age < 18) warn.push('This planner is designed for adults. Under 18, skip the calorie deficit and get guidance from a coach or doctor.');

  let rateKg = dir ? (custom || kg * ratePct / 100) : 0;
  const fast = !!custom && custom > maxKg + 0.005;
  let kcal = tdee;
  if (dir < 0) kcal = tdee - (custom ? rateKg * 7700 / 7 : Math.min(rateKg * 7700 / 7, tdee * 0.25));
  else if (dir > 0) kcal = tdee + (custom ? rateKg * 7700 / 7 * 0.6 : Math.min(500, Math.max(150, rateKg * 7700 / 7 * 0.6)));
  else if (p.goal === 'recomp' && bmi > 25) kcal = tdee - 250;
  kcal += kcalAdj;
  const floor = p.sex === 'female' ? 1200 : 1500;
  let floored = false;
  if (kcal < floor) {
    kcal = floor; floored = true;
    if (dir < 0) {
      rateKg = Math.max(0, (tdee + kcalAdj - floor) * 7 / 7700);
      warn.push(`Calories can't safely go below ${Math.round(floor).toLocaleString()} kcal a day for you, so you'd lose about ${rateKg.toFixed(2)} kg a week. The timeline uses that.`);
    }
  }
  ratePct = kg ? rateKg / kg * 100 : 0;

  // Protein: higher in a deficit; with a high BMI use a reference weight (BMI 25) so the target stays sensible
  const refKg = bmi > 30 ? 25 * m * m : kg;
  const gkg = dir < 0 ? 2.2 : p.goal === 'recomp' ? 2.0 : p.goal === 'fitness' ? 1.6 : 1.8;
  const protein = Math.round(refKg * gkg / 5) * 5;
  const fat = Math.round(Math.max(0.8 * refKg, kcal * 0.25 / 9) / 5) * 5;
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4 / 5) * 5);

  // Weeks to goal: a fixed kg/week if you chose one, otherwise a % of current weight each week
  let weeks = null;
  if (dir && rateKg > 0 && Math.abs(diff) > 0.5 && Math.sign(diff) === dir) {
    if (custom && !floored) weeks = Math.ceil(Math.abs(diff) / rateKg - 1e-9);
    else { let w = kg; weeks = 0; while (dir < 0 ? w > goalKg : w < goalKg) { w += dir * w * ratePct / 100; weeks++; if (weeks > 520) break; } }
  }
  const steps = dir < 0 ? '8,000–10,000' : p.goal === 'fitness' ? '8,000–10,000' : '7,000–9,000';
  return {
    bmr: Math.round(bmr), tdee: Math.round(tdee), kcal: Math.round(kcal / 10) * 10, protein, fat, carbs,
    dir, ratePct, rateKg, weeks, bmi, steps, warn, gkg, maxKg, recKg, minWeeks, fast, custom: !!custom, floored, loseDir,
  };
}

// ---------- Block calendar ----------
// Beginners: three 3-week blocks then a deload week. Others: two blocks then a deload.
export function blockAt(plan, week) {
  const lvl = plan.profile.level;
  const cycle = lvl === 'beginner' ? [3, 3, 3, 'D'] : [3, 3, 'D'];
  let w = 0, block = 0, i = 0;
  while (true) {
    const c = cycle[i % cycle.length];
    const len = c === 'D' ? 1 : c;
    if (week < w + len) {
      return c === 'D'
        ? { block: block - 1, weekInBlock: 3, deload: true, start: w, len, phaseIdx: (block - 1) % 3 }
        : { block, weekInBlock: week - w, deload: false, start: w, len, phaseIdx: block % 3 };
    }
    w += len;
    if (c !== 'D') block++;
    i++;
  }
}

export const weekIndex = (plan, t = Date.now()) => Math.max(0, Math.round((weekStart(t) - plan.start) / WEEK));

// ---------- Exercise choice ----------
const FALLBACK = { legext: 'lunge', fly: 'hpush', lat: 'vpush', rear: 'hrow', vpull: 'hrow', legcurl: 'hinge', glute: 'hinge', bi: null, calf: null };

function candidates(pattern, p) {
  const tierOk = e => p.equip === 'gym' ? !e.noGym : p.equip === 'db' ? e.tier !== 'g' && !e.homeOnly : e.tier === 'h';
  const areas = p.areas || [];
  return POOLS[pattern].filter(e => tierOk(e) && (!e.bar || p.equip === 'gym' || p.bar)
    && !(areas.includes('knees') && e.k) && !(areas.includes('back') && e.b) && !(areas.includes('shoulders') && e.s)
    && EX.has(e.id) && !(p.level === 'beginner' && EX.get(e.id).l === 'expert'));
}

function choose(list, rng, preferEarly) {
  if (!list.length) return null;
  if (preferEarly) {
    // weight earlier (more standard) options higher
    const ws = list.map((_, i) => 1 / (i + 1) ** (preferEarly === 2 ? 1.6 : 0.8));
    let r = rng() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
  }
  return list[Math.floor(rng() * list.length)];
}

// ---------- Build a week ----------
export function buildWeek(plan, week) {
  const p = plan.profile;
  const bi = blockAt(plan, week);
  const kind = p.goal === 'strength' ? 'strength' : p.goal === 'fitness' ? 'fitness' : 'physique';
  const phase = PHASES[kind][bi.phaseIdx];
  const split = SPLITS[p.days] || SPLITS[3];
  const salt = (plan.salts && plan.salts[bi.block]) || 0;
  // Main lifts stay for two blocks (so strength can be tracked); the rest rotate every block
  const mainPeriod = Math.floor(bi.block / 2);
  const mainChoice = {};
  const weekUsed = {};
  const lvl = p.level;
  const volF = ({ beginner: 1, intermediate: 1.2, advanced: 1.4 }[lvl] || 1) * (p.goal === 'lose' ? 0.9 : 1);
  const rirM = lvl === 'beginner' ? [3, 3, 2] : [3, 2, 1];
  const rirI = lvl === 'beginner' ? [2, 2, 1] : [2, 1, 1];
  const prio = p.priority || [];
  const prioAdded = {};

  // Decide this period's main lift for each pattern first, so no session uses it as an accessory
  for (const [sessKey] of split.days) for (const [pattern, role] of SESSIONS[sessKey].slots) {
    if (role !== 'M' || mainChoice[pattern]) continue;
    const list = candidates(pattern, p);
    if (!list.length) continue;
    const best = p.equip === 'gym' ? 'g' : p.equip === 'db' ? 'd' : 'h';
    let mains = list.filter(e => e.main && e.tier === best);
    if (!mains.length) mains = list.filter(e => e.main);
    mainChoice[pattern] = choose(mains.length ? mains : list, rngFor(`${plan.seed}|main|${mainPeriod}|${pattern}|${salt}`), 2).id;
  }

  const days = split.days.map(([sessKey, weekday], dayIdx) => {
    const tpl = SESSIONS[sessKey];
    const used = new Set();
    let slots = tpl.slots.map(s => [...s]);
    // Priority muscles: one extra isolation slot in up to two sessions that already train the group
    for (const g of prio) {
      const extra = PRIORITY_EXTRA[g];
      if (!extra || (prioAdded[g] || 0) >= 2) continue;
      if (slots.some(([pt]) => PATTERN_GROUP[pt] === g || (g === 'Glutes' && (pt === 'hinge' || pt === 'squat')))) {
        slots.push([extra, 'I', 2]);
        prioAdded[g] = (prioAdded[g] || 0) + 1;
      }
    }
    const items = [];
    slots.forEach(([pattern, role, baseSets], slotIdx) => {
      let pat = pattern;
      let list = candidates(pat, p);
      while (!list.length && FALLBACK[pat] !== undefined) { pat = FALLBACK[pat]; if (!pat) break; list = candidates(pat, p); }
      if (!pat || !list.length) return;
      const okey = `${bi.block}|${dayIdx}|${slotIdx}`;
      let id = plan.overrides && plan.overrides[okey];
      if (!id || !EX.has(id)) {
        weekUsed[pat] = weekUsed[pat] || new Set();
        if (role === 'M') {
          if (!mainChoice[pat]) {
            // Main lifts: prefer the heaviest-loadable kit you have (barbell/machine in a gym, dumbbells at home)
            const best = p.equip === 'gym' ? 'g' : p.equip === 'db' ? 'd' : 'h';
            let mains = list.filter(e => e.main && e.tier === best);
            if (!mains.length) mains = list.filter(e => e.main);
            const c = choose(mains.length ? mains : list, rngFor(`${plan.seed}|main|${mainPeriod}|${pat}|${salt}`), 2);
            mainChoice[pat] = c.id;
          }
          id = mainChoice[pat];
        } else {
          const rng = rngFor(`${plan.seed}|acc|${bi.block}|${dayIdx}|${slotIdx}|${salt}`);
          const fresh = list.filter(e => !used.has(e.id) && !weekUsed[pat].has(e.id) && e.id !== mainChoice[pat]);
          const notToday = list.filter(e => !used.has(e.id));
          const pick = choose(fresh.length ? fresh : notToday.length ? notToday : list, rng, role === 'S');
          id = pick.id;
        }
      }
      if (used.has(id)) return;
      used.add(id);
      (weekUsed[pat] = weekUsed[pat] || new Set()).add(id);

      const ex = EX.get(id);
      const ri = role === 'M' ? 0 : role === 'S' ? 1 : 2;
      let [lo, hi] = phase.reps[ri];
      if (lvl === 'beginner' && role === 'M') { lo = Math.max(lo, 5); hi = Math.max(hi, 8); }
      let sets = Math.max(1, Math.round(baseSets * volF));
      if (prio.includes(PATTERN_GROUP[pat])) sets += 1;
      if (p.goal === 'strength' && role === 'M') sets += 1;
      if (!bi.deload && bi.weekInBlock === 2 && lvl !== 'beginner' && role === 'M') sets += 1;
      let rir = bi.deload ? 4 : (role === 'I' ? rirI : rirM)[bi.weekInBlock];
      if (bi.deload) sets = Math.max(1, Math.ceil(sets / 2));
      // Short sessions use shorter (still >60 s) rests; long rests matter most for heavy main lifts
      const short = (+p.minutes || 60) <= 45;
      let rest = role === 'M' ? (p.goal === 'strength' ? (short ? 150 : 180) : (short ? 120 : 150)) : role === 'S' ? (short ? 90 : 120) : (kind === 'fitness' && bi.phaseIdx === 2 ? 60 : short ? 60 : 75);
      const track = (S.settings.tracks && S.settings.tracks[id]) || ex.t;
      let unit = 'reps';
      if (track === 'duration') { unit = 'sec'; lo = lvl === 'beginner' ? 20 : 30; hi = lvl === 'beginner' ? 40 : 60; }
      items.push({ exId: id, pattern: pat, role, sets, lo, hi, rir, rest, unit, track, slotIdx, okey });
    });

    // Fit the time you have: ~40 s per set plus rest, 6 min warm-up, 4 min extra warm-up sets for main lifts
    const limit = +p.minutes || 60;
    const est = () => 6 + items.reduce((a, it) => a + it.sets * (40 + it.rest) / 60 + (it.role === 'M' ? 4 : 0), 0);
    // Trim order: isolation sets → isolation exercises (keep one) → compound sets (to 2) → extra
    // isolation → second compounds → main-lift sets (to 2)
    let guard = 0;
    const lastIdx = (f) => { for (let i = items.length - 1; i >= 0; i--) if (f(items[i])) return i; return -1; };
    while (est() > limit && guard++ < 60) {
      let i = lastIdx(it => it.role === 'I' && it.sets > 2);
      if (i >= 0) { items[i].sets--; continue; }
      if (items.filter(it => it.role === 'I').length > 1) { items.splice(lastIdx(it => it.role === 'I'), 1); continue; }
      i = lastIdx(it => it.role === 'S' && it.sets > 2);
      if (i >= 0) { items[i].sets--; continue; }
      if (items.filter(it => it.role === 'I').length) { items.splice(lastIdx(it => it.role === 'I'), 1); continue; }
      if (items.filter(it => it.role === 'S').length > 1) { items.splice(lastIdx(it => it.role === 'S'), 1); continue; }
      i = lastIdx(it => it.role === 'M' && it.sets > 2);
      if (i >= 0) { items[i].sets--; continue; }
      break;
    }
    return { dayIdx, weekday, sessKey, name: tpl.name, items, estMin: Math.round(est()) };
  });

  return { week, bi, phase, split, days, cardio: cardioPlan(p, days), deload: bi.deload };
}

// ---------- Cardio ----------
function cardioPlan(p, days) {
  const pref = p.cardio || 'walking';
  const maxHr = 220 - (+p.age || 30);
  const z2 = `${Math.round(maxHr * 0.6)}–${Math.round(maxHr * 0.7)} bpm`;
  if (pref === 'none') return { sessions: [], z2, note: 'No cardio sessions planned. Daily steps still count toward the 150 min/week health guideline.' };
  const c = CARDIO[pref] || CARDIO.walking;
  const easy = (min) => ({ kind: 'Zone 2', min, text: `${min} min ${c.name.toLowerCase()} at a pace where you can still talk in full sentences (about ${z2}).`, exId: c.id });
  let list;
  if (p.goal === 'lose') list = [easy('30–40'), easy('30–40'), ...(days.length <= 4 ? [easy('30–40')] : [])];
  else if (p.goal === 'fitness') list = [easy('30–40'), { kind: 'Intervals', min: '25', exId: c.id, text: `Warm up 5 min, then 8 rounds of 1 min hard / 1.5 min easy ${c.name.toLowerCase()}, then 5 min easy.` }, easy('30')];
  else if (p.goal === 'recomp') list = [easy('30'), easy('30')];
  else list = [easy('20–30'), easy('20–30')];
  // Put cardio on rest days first, then after upper-body days (keeps it away from leg training)
  const train = new Set(days.map(d => d.weekday));
  const slots = [0, 1, 2, 3, 4, 5, 6].filter(d => !train.has(d) && d !== 6);
  const upper = days.filter(d => !['loA', 'loB', 'legs'].includes(d.sessKey)).map(d => d.weekday);
  const where = [...slots, ...upper, ...days.map(d => d.weekday)];
  return { sessions: list.map((s, i) => ({ ...s, weekday: where[i % where.length], after: train.has(where[i % where.length]) })), z2 };
}

// ---------- Suggested loads ----------
const roundTo = (kg, isDb, unit) => {
  if (unit === 'lbs') { const lb = kg / KG_PER_LB; const st = isDb ? 5 : 5; return Math.max(st, Math.round(lb / st) * st) * KG_PER_LB; }
  const st = isDb ? 2 : 2.5;
  return Math.max(st, Math.round(kg / st) * st);
};

export function suggestLoad(it) {
  if (it.track !== 'weight_reps' && it.track !== 'weighted_bw') return null;
  const h = historyFor(it.exId).slice(0, 3);
  if (!h.length) return null;
  let best = 0;
  for (const { sets } of h) for (const s of sets) if (isWorkSet(s)) best = Math.max(best, e1rm(+s.weight || 0, +s.reps || 0));
  if (!best) return null;
  const mid = Math.round((it.lo + it.hi) / 2);
  const ex = EX.get(it.exId);
  const isDb = ex && (ex.eq === 'dumbbell' || ex.eq === 'kettlebells');
  let w = best / (1 + (mid + it.rir) / 30);
  if (it.rir >= 4) w *= 0.9;
  return roundTo(w, isDb, S.settings.unit);
}

// ---------- Turn a planned day into a live workout ----------
export function sessionToWorkout(plan, wk, day) {
  return {
    id: uid(), name: `${day.name} · Week ${wk.week + 1}`, routineId: null, start: Date.now(), notes: '',
    plan: { week: wk.week, day: day.dayIdx, planId: plan.id },
    exercises: day.items.map(it => {
      const load = suggestLoad(it);
      const sets = [];
      if (it.role === 'M' && load && !wk.deload && it.track === 'weight_reps') {
        sets.push({ ...blankSet('warmup'), target: { weight: roundTo(load * 0.5, false, S.settings.unit), reps: 8 } });
        sets.push({ ...blankSet('warmup'), target: { weight: roundTo(load * 0.75, false, S.settings.unit), reps: 4 } });
      }
      for (let i = 0; i < it.sets; i++) {
        sets.push({ ...blankSet(), target: it.unit === 'sec' ? { dur: it.hi } : { weight: load || '', reps: it.hi } });
      }
      return {
        id: uid(), exId: it.exId, rest: it.rest, sets,
        notes: `Target: ${it.lo}–${it.hi} ${it.unit === 'sec' ? 'seconds' : 'reps'}, stop ${it.rir} rep${it.rir === 1 ? '' : 's'} before failure${wk.deload ? ' (deload: go lighter)' : ''}`,
      };
    }),
  };
}

export function completedDays(plan, week) {
  const done = {};
  for (const w of S.workouts) if (w.plan && w.plan.planId === plan.id && w.plan.week === week) done[w.plan.day] = w.id;
  return done;
}

// ---------- Body-weight trend and calorie auto-adjust ----------
export function weightTrend(days = 28) {
  const since = Date.now() - days * DAY;
  const pts = S.body.filter(b => b.t >= since).sort((a, b) => a.t - b.t);
  if (pts.length < 4 || pts.at(-1).t - pts[0].t < 10 * DAY) return null;
  const xs = pts.map(b => (b.t - pts[0].t) / WEEK), ys = pts.map(b => b.kg);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return { perWeek: den ? num / den : 0, n: pts.length, latest: pts.at(-1).kg };
}

// Called when a new block starts: compares actual vs planned rate and nudges calories by 150 kcal
export function autoAdjust(plan) {
  const week = weekIndex(plan);
  const bi = blockAt(plan, week);
  if (bi.deload || bi.block <= (plan.lastAdjBlock ?? 0)) return null;
  const n = nutrition(plan.profile, plan.kcalAdj || 0);
  const tr = weightTrend();
  const out = { lastAdjBlock: bi.block, entry: null };
  if (!tr || !n.dir) return out;
  const target = n.dir * n.rateKg;
  const actual = tr.perWeek;
  let delta = 0, why = '';
  if (n.dir < 0) {
    if (actual > target * 0.5) { delta = -150; why = `losing ${Math.abs(actual).toFixed(2)} kg/week vs ${Math.abs(target).toFixed(2)} planned`; }
    else if (actual < target * 1.6) { delta = 150; why = `losing ${Math.abs(actual).toFixed(2)} kg/week, faster than planned`; }
  } else {
    if (actual < target * 0.5) { delta = 150; why = `gaining ${actual.toFixed(2)} kg/week vs ${target.toFixed(2)} planned`; }
    else if (actual > target * 1.8) { delta = -150; why = `gaining ${actual.toFixed(2)} kg/week, faster than planned`; }
  }
  const cur = plan.kcalAdj || 0;
  const next = Math.max(-500, Math.min(500, cur + delta));
  if (next !== cur) out.entry = { t: Date.now(), delta: next - cur, why };
  out.kcalAdj = next;
  return out;
}

export function newPlan(profile) {
  return { id: uid(), profile, start: weekStart(Date.now()), seed: uid(), salts: {}, overrides: {}, kcalAdj: 0, adjLog: [], lastAdjBlock: 0, created: Date.now() };
}

export function alternativesFor(plan, it) {
  return candidates(it.pattern, plan.profile).map(e => e.id).filter(id => id !== it.exId);
}
