import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { S, put, mutate, exOf } from './state.js';
import { Icon, ExImg, Header, LargeHeader, BackBtn, push, pop, openSheet, confirmSheet, showToast, Empty } from './ui.js';
import {
  nutrition, buildWeek, blockAt, weekIndex, suggestGoal, newPlan, sessionToWorkout, completedDays, weightTrend,
  autoAdjust, suggestLoad, alternativesFor, WEEKDAYS, ACTIVITY, GOALS, LEVELS, EQUIP,
} from './planner.js';
import { SOURCES, SPLITS } from './planner-data.js';
import { fmtW, fmtDate, fmtDur, uid, KG_PER_LB, cap, weekStart } from './util.js';
import { unlockAudio } from './util.js';

const AREAS = [['knees', 'Knees'], ['back', 'Lower back'], ['shoulders', 'Shoulders']];
const PRIOS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core'];
const CARDIO_OPTS = { walking: 'Walking', cycling: 'Cycling', rowing: 'Rowing', elliptical: 'Elliptical', running: 'Running', none: 'No cardio (steps only)' };

const lbs = () => S.settings.unit === 'lbs';
const showKg = kg => `${fmtW(kg, S.settings.unit)} ${S.settings.unit}`;
const showPace = kg => `${fmtW(kg, S.settings.unit, 2)} ${S.settings.unit}`;

// ---------- Setup form ----------
export function PlanSetup() {
  const editing = !!S.plan;
  const lastBody = S.body.slice().sort((a, b) => b.t - a.t)[0];
  const p0 = editing ? S.plan.profile : {
    sex: 'male', age: '', cm: '', kg: lastBody ? lastBody.kg : '', goalKg: '', goal: '', level: 'beginner', days: 3,
    minutes: 60, equip: 'gym', bar: true, activity: 'light', cardio: 'walking', areas: [], priority: [],
    pace: 'auto', paceKg: '', paceWeeks: '',
  };
  const [p, setP] = useState(() => ({ pace: 'auto', paceKg: '', paceWeeks: '', ...p0 }));
  const [goalTouched, setGoalTouched] = useState(editing);
  const set = patch => setP(o => {
    const n = { ...o, ...patch };
    if (!goalTouched && (patch.kg !== undefined || patch.goalKg !== undefined) && n.kg && n.goalKg) n.goal = suggestGoal(n);
    return n;
  });
  // unit-aware fields
  const wIn = kg => (kg === '' || kg == null ? '' : lbs() ? String(Math.round(kg / KG_PER_LB * 10) / 10) : String(Math.round(kg * 10) / 10));
  const wOut = v => (v === '' ? '' : lbs() ? +v * KG_PER_LB : +v);
  const ft = p.cm ? Math.floor(p.cm / 2.54 / 12) : '';
  const inch = p.cm ? Math.round(p.cm / 2.54 - ft * 12) : '';
  const setFtIn = (f, i) => set({ cm: ((+f || 0) * 12 + (+i || 0)) * 2.54 || '' });
  const toggle = (k, v, max) => set({ [k]: p[k].includes(v) ? p[k].filter(x => x !== v) : max && p[k].length >= max ? [...p[k].slice(1), v] : [...p[k], v] });

  const ok = p.age >= 14 && p.age <= 90 && p.cm >= 120 && p.cm <= 230 && p.kg >= 35 && p.kg <= 300 && p.goal;
  const save = () => {
    if (!ok) { showToast('Fill in age, height, weight and goal'); return; }
    const prof = { ...p, age: +p.age, cm: Math.round(+p.cm), kg: +p.kg, goalKg: +p.goalKg || +p.kg, days: +p.days, minutes: +p.minutes,
      paceKg: +p.paceKg || '', paceWeeks: +p.paceWeeks || '' };
    if ((prof.pace === 'rate' && !prof.paceKg) || (prof.pace === 'weeks' && !prof.paceWeeks)) prof.pace = 'auto';
    if (editing) mutate('plan', pl => { pl.profile = prof; });
    else put('plan', newPlan(prof));
    if (!lastBody || Math.abs(lastBody.kg - prof.kg) > 0.05 || Date.now() - lastBody.t > 864e5) mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg: prof.kg }); });
    pop();
    showToast(editing ? 'Plan updated' : 'Your plan is ready');
  };
  const n = ok ? nutrition({ ...p, goalKg: +p.goalKg || +p.kg }) : null;

  const Seg = ({ k, opts }) => html`<div class="seg small inline wrap">${opts.map(([v, l]) => html`<button type="button" class=${String(p[k]) === String(v) ? 'on' : ''} onClick=${() => set({ [k]: v })}>${l}</button>`)}</div>`;

  return html`<div class="page">
    <${Header} title=${editing ? 'Edit plan' : 'Create your plan'} left=${html`<${BackBtn} />`} right=${html`<button class="txtbtn" disabled=${!ok} onClick=${save}>Save</button>`} />
    <div class="pad form">
      <h3>About you</h3>
      <div class="lbl">Sex (for the calorie formula)<${Seg} k="sex" opts=${[['male', 'Male'], ['female', 'Female']]} /></div>
      <div class="two">
        <label>Age<input inputmode="numeric" value=${p.age} onInput=${e => set({ age: e.target.value.replace(/\D/g, '') })} /></label>
        ${lbs() ? html`<label>Height (ft / in)<div class="pair">
            <input inputmode="numeric" placeholder="ft" value=${ft} onInput=${e => setFtIn(e.target.value, inch)} />
            <input inputmode="numeric" placeholder="in" value=${inch} onInput=${e => setFtIn(ft, e.target.value)} /></div></label>`
          : html`<label>Height (cm)<input inputmode="numeric" value=${p.cm ? Math.round(p.cm) : ''} onInput=${e => set({ cm: e.target.value.replace(/\D/g, '') })} /></label>`}
      </div>
      <div class="two">
        <label>Weight now (${S.settings.unit})<input inputmode="decimal" value=${wIn(p.kg)} onInput=${e => set({ kg: wOut(e.target.value.replace(',', '.')) })} /></label>
        <label>Goal weight (${S.settings.unit})<input inputmode="decimal" value=${wIn(p.goalKg)} onInput=${e => set({ goalKg: wOut(e.target.value.replace(',', '.')) })} /></label>
      </div>
      <label>Main goal<select value=${p.goal} onChange=${e => { setGoalTouched(true); set({ goal: e.target.value }); }}>
        <option value="" disabled>Choose…</option>${Object.entries(GOALS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
      ${n && Math.abs((+p.goalKg || +p.kg) - +p.kg) > 0.5 && html`
        <div class="lbl">How fast?<${Seg} k="pace" opts=${[['auto', 'Recommended'], ['rate', `${S.settings.unit} per week`], ['weeks', 'Weeks to goal']]} /></div>
        ${p.pace === 'auto' && html`<p class="mut small">Recommended for you: ${showPace(n.recKg)} a week${n.weeks ? ` (about ${n.weeks} weeks)` : ''}. The healthy maximum is ${showPace(n.maxKg)} a week.</p>`}
        ${p.pace === 'rate' && html`<label>${n.loseDir ? 'Lose' : 'Gain'} per week (${S.settings.unit})
          <input inputmode="decimal" placeholder=${`e.g. ${wIn(n.recKg)}`} value=${p.paceKg === '' ? '' : wIn(p.paceKg)} onInput=${e => { const v = e.target.value.replace(',', '.'); set({ paceKg: v === '' ? '' : wOut(v) }); }} /></label>
          ${+p.paceKg > 0 && n.weeks && html`<p class="mut small">About ${n.weeks} weeks · around ${fmtDate(Date.now() + n.weeks * 7 * 864e5, { day: 'numeric', month: 'short', year: 'numeric' })}</p>`}`}
        ${p.pace === 'weeks' && html`<label>Reach ${showKg(+p.goalKg)} in how many weeks?
          <input inputmode="numeric" placeholder=${n.minWeeks ? `at least ${n.minWeeks}` : ''} value=${p.paceWeeks} onInput=${e => set({ paceWeeks: e.target.value.replace(/\D/g, '') })} /></label>
          ${+p.paceWeeks > 0 && html`<p class="mut small">That's ${showPace(Math.abs((+p.goalKg || +p.kg) - +p.kg) / +p.paceWeeks)} a week · by ${fmtDate(Date.now() + +p.paceWeeks * 7 * 864e5, { day: 'numeric', month: 'short', year: 'numeric' })}</p>`}`}
        ${n.fast && html`<div class="card pacewarn">
          <b>That's faster than is healthy</b>
          <p>${showPace(n.custom ? (p.pace === 'weeks' ? Math.abs((+p.goalKg || +p.kg) - +p.kg) / +p.paceWeeks : +p.paceKg) : n.rateKg)} a week is above the safe limit for you of about <b>${showPace(n.maxKg)} a week</b> (${n.loseDir ? '1% of your body weight' : `${p.level === 'advanced' ? '0.25' : '0.5'}% of your body weight`}).
            ${n.loseDir ? ' Losing faster mostly costs muscle, makes training harder and is more likely to come back.' : ' Gaining faster mostly adds fat, not muscle.'}
            ${n.minWeeks ? ` A healthy timeline is at least ${n.minWeeks} weeks.` : ''}</p>
          <div class="row-btns">
            <button type="button" class="btn primary sm" onClick=${() => set({ pace: 'rate', paceKg: Math.round(n.maxKg * 100) / 100 })}>Use ${showPace(n.maxKg)}/week</button>
            ${n.minWeeks && html`<button type="button" class="btn sm" onClick=${() => set({ pace: 'weeks', paceWeeks: String(n.minWeeks) })}>Use ${n.minWeeks} weeks</button>`}
          </div>
          <p class="mut small">You can keep your pace anyway. The plan will follow it, but calories never go below ${p.sex === "female" ? "1,200" : "1,500"} kcal a day.</p>
        </div>`}
      `}
      <label>Daily activity outside workouts<select value=${p.activity} onChange=${e => set({ activity: e.target.value })}>${Object.entries(ACTIVITY).map(([k, v]) => html`<option value=${k}>${v.label}</option>`)}</select></label>

      <h3>Training</h3>
      <label>Lifting experience<select value=${p.level} onChange=${e => set({ level: e.target.value })}>${Object.entries(LEVELS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
      <div class="lbl">Days per week<${Seg} k="days" opts=${[2, 3, 4, 5, 6].map(d => [d, String(d)])} /></div>
      <p class="mut small">${(SPLITS[p.days] || SPLITS[3]).name}</p>
      <div class="lbl">Time per session<${Seg} k="minutes" opts=${[30, 45, 60, 75, 90].map(d => [d, d + ' min'])} /></div>
      <label>Equipment<select value=${p.equip} onChange=${e => set({ equip: e.target.value })}>${Object.entries(EQUIP).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
      ${p.equip !== 'gym' && html`<label class="check"><input type="checkbox" checked=${p.bar} onChange=${e => set({ bar: e.target.checked })} /> I have a pull-up bar</label>`}
      <label>Cardio you like<select value=${p.cardio} onChange=${e => set({ cardio: e.target.value })}>${Object.entries(CARDIO_OPTS).map(([k, v]) => html`<option value=${k}>${v}</option>`)}</select></label>
      <div class="lbl">Go easy on (optional)</div>
      <div class="chips wrap">${AREAS.map(([k, l]) => html`<button type="button" class=${'chip' + (p.areas.includes(k) ? ' on' : '')} onClick=${() => toggle('areas', k)}>${l}</button>`)}</div>
      <div class="lbl">Extra focus (optional, up to 2)</div>
      <div class="chips wrap">${PRIOS.map(k => html`<button type="button" class=${'chip' + (p.priority.includes(k) ? ' on' : '')} onClick=${() => toggle('priority', k, 2)}>${k}</button>`)}</div>

      ${n && html`<div class="card preview">
        <b>${n.kcal.toLocaleString()} kcal · ${n.protein} g protein a day</b>
        <span class="mut">${n.dir < 0 ? `Lose about ${showPace(n.rateKg)} a week` : n.dir > 0 ? `Gain about ${showPace(n.rateKg)} a week` : 'Hold your weight steady'}${n.weeks ? ` · about ${n.weeks} weeks to goal` : ''}</span>
        ${n.warn.map(w => html`<span class="warn">${w}</span>`)}
      </div>`}
      <button class="btn primary wide big" disabled=${!ok} onClick=${save}>${editing ? 'Update plan' : 'Build my plan'}</button>
      <p class="mut small">This is general guidance, not medical advice. If you have a health condition, injury or are pregnant, check with a doctor first.</p>
    </div>
  </div>`;
}

// ---------- Plan tab ----------
export function PlanTab() {
  const plan = S.plan;
  const [viewWeek, setViewWeek] = useState(null);
  useEffect(() => {
    if (!plan) return;
    const r = autoAdjust(plan);
    if (r && r.lastAdjBlock !== plan.lastAdjBlock) {
      mutate('plan', pl => {
        pl.lastAdjBlock = r.lastAdjBlock;
        if (r.kcalAdj !== undefined) pl.kcalAdj = r.kcalAdj;
        if (r.entry) pl.adjLog = [...(pl.adjLog || []), r.entry];
      });
      if (r.entry) showToast(`New block: calories ${r.entry.delta > 0 ? '+' : ''}${r.entry.delta} kcal`);
    }
  }, [plan && plan.id]);

  if (!plan) {
    return html`<div class="page">
      <${LargeHeader} title="Plan" />
      <div class="pad">
        <div class="card intro">
          <div class="intro-ic"><${Icon} n="calendar" s=30 /></div>
          <b>A weekly plan built around your goal</b>
          <p class="mut">Tell it your height, weight, goal weight, experience and schedule. You get:</p>
          <ul class="ticks">
            <li>Workouts for each day of the week, with sets, reps, effort and rest</li>
            <li>Daily calories and protein for your goal weight, with a timeline</li>
            <li>New exercise combinations every 3 weeks, plus regular lighter weeks</li>
            <li>Suggested weights from what you've logged, and calories that adjust to your weigh-ins</li>
          </ul>
          <button class="btn primary wide big" onClick=${() => push({ type: 'planSetup' })}>Create my plan</button>
        </div>
      </div>
    </div>`;
  }

  const p = plan.profile;
  const cur = weekIndex(plan);
  const wk = viewWeek ?? cur;
  const W = buildWeek(plan, wk);
  const bi = W.bi;
  const n = nutrition(p, plan.kcalAdj || 0);
  const done = completedDays(plan, wk);
  const today = (new Date().getDay() + 6) % 7;
  const trend = weightTrend();
  const latestKg = (S.body.slice().sort((a, b) => b.t - a.t)[0] || {}).kg || p.kg;
  const daysLeftBlock = (bi.start + bi.len - cur) * 7 - today;
  const eta = n.weeks ? new Date(Date.now() + n.weeks * 7 * 864e5) : null;
  const toGo = (p.goalKg || p.kg) - latestKg;

  const startDay = d => {
    const go = () => { unlockAudio(); put('active', sessionToWorkout(plan, W, d)); };
    if (S.active) confirmSheet('You have a workout in progress. Discard it and start this one?', 'Discard and start', go);
    else go();
  };
  const menu = () => openSheet({
    title: 'Plan',
    actions: [
      { label: 'Edit my details & goal', icon: 'edit', run: () => push({ type: 'planSetup' }) },
      { label: 'Shuffle exercises for this block', icon: 'swap', run: () => { mutate('plan', pl => { pl.salts = { ...(pl.salts || {}), [bi.block]: ((pl.salts || {})[bi.block] || 0) + 1 }; Object.keys(pl.overrides || {}).forEach(k => { if (k.startsWith(bi.block + '|')) delete pl.overrides[k]; }); }); showToast('New exercise combination'); } },
      { label: 'Save this week as routines', icon: 'copy', run: () => saveAsRoutines(plan, W) },
      { label: 'How this plan works', icon: 'info', run: () => push({ type: 'planScience' }) },
      { label: 'Restart plan from this week', icon: 'calendar', run: () => confirmSheet('Restart at week 1, block 1? Your workout history stays.', 'Restart', () => mutate('plan', pl => { pl.start = weekStart(Date.now()); pl.lastAdjBlock = 0; })) },
      { label: 'Delete plan', icon: 'trash', danger: true, run: () => confirmSheet('Delete your plan? Workouts you logged stay in History.', 'Delete plan', () => put('plan', null)) },
    ],
  });

  const trainDays = new Map(W.days.map(d => [d.weekday, d]));
  const cardioBy = {};
  W.cardio.sessions.forEach(c => { (cardioBy[c.weekday] = cardioBy[c.weekday] || []).push(c); });
  const weekStartTs = plan.start + wk * 7 * 864e5;

  return html`<div class="page">
    <${LargeHeader} title="Plan" sub=${`Week ${wk + 1}`} right=${html`<button class="iconbtn" aria-label="Plan options" onClick=${menu}><${Icon} n="more" /></button>`} />
    <div class="pad">
      <div class="card goal">
        <div class="goal-h"><span class="mut">${GOALS[p.goal]}</span><button class="txtbtn small" onClick=${() => push({ type: 'planSetup' })}>Edit</button></div>
        <div class="goal-w"><b>${showKg(latestKg)}</b>${Math.abs(toGo) > 0.4 && html`<span class="arrow">→</span><b>${showKg(p.goalKg)}</b>`}</div>
        <p class="mut">${n.weeks ? `About ${n.weeks} weeks at ${showPace(n.rateKg)}/week${eta ? ` · around ${fmtDate(eta, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}` : n.dir === 0 ? 'Keep weight steady while you get stronger and leaner.' : 'Goal weight reached. Edit your goal to set a new one.'}</p>
        ${n.fast && html`<p class="warn">Your chosen pace is faster than the healthy limit of ${showPace(n.maxKg)}/week. Edit to change it.</p>`}
        ${trend && html`<p class="trend">Last 4 weeks: <b>${trend.perWeek >= 0 ? '+' : '−'}${showKg(Math.abs(trend.perWeek))}/week</b>${n.dir ? ` (plan: ${n.dir > 0 ? '+' : '−'}${showKg(n.rateKg)})` : ''}</p>`}
        ${!trend && html`<p class="mut small">Log your weight 3–4 times a week (Progress tab or below) so calories can adjust at each new block.</p>`}
        <${QuickWeigh} />
      </div>

      <div class="card nut">
        <div class="nut-k"><small>Daily target</small><b>${n.kcal.toLocaleString()}</b><span>kcal</span></div>
        <div class="nut-m">
          <div><b>${n.protein} g</b><small>Protein</small></div>
          <div><b>${n.carbs} g</b><small>Carbs</small></div>
          <div><b>${n.fat} g</b><small>Fat</small></div>
        </div>
        <p class="mut small">Steps: ${n.steps} a day · Maintenance ≈ ${n.tdee.toLocaleString()} kcal${plan.kcalAdj ? ` · adjusted ${plan.kcalAdj > 0 ? '+' : ''}${plan.kcalAdj} kcal from your weigh-ins` : ''}</p>
        ${n.warn.map(w => html`<p class="warn">${w}</p>`)}
      </div>

      <div class=${'card block' + (bi.deload ? ' deload' : '')}>
        <div class="blk-h">
          <div><small>${bi.deload ? 'Lighter week' : `Block ${bi.block + 1} · week ${bi.weekInBlock + 1} of 3`}</small>
            <b>${bi.deload ? 'Deload: half the sets, easier effort' : W.phase.name}</b></div>
          <div class="dots">${Array.from({ length: bi.deload ? 1 : 3 }, (_, i) => html`<span class=${i <= (bi.deload ? 0 : bi.weekInBlock) ? 'on' : ''}></span>`)}</div>
        </div>
        <p class="mut small">${bi.deload ? 'Recover so you come back stronger. Exercises change next week.' : W.phase.blurb}
          ${wk === cur && !bi.deload ? ` New exercise mix in ${Math.max(1, daysLeftBlock)} day${daysLeftBlock === 1 ? '' : 's'}.` : ''}</p>
      </div>

      <div class="sec-h"><h3>${wk === cur ? 'This week' : `Week ${wk + 1}`}</h3>
        <div class="row-btns">
          <button class="iconbtn" aria-label="Previous week" disabled=${wk <= 0} onClick=${() => setViewWeek(Math.max(0, wk - 1))}><${Icon} n="back" /></button>
          ${wk !== cur && html`<button class="txtbtn small" onClick=${() => setViewWeek(null)}>Now</button>`}
          <button class="iconbtn flip" aria-label="Next week" onClick=${() => setViewWeek(wk + 1)}><${Icon} n="back" /></button>
        </div>
      </div>
      <p class="mut small">${fmtDate(weekStartTs, { day: 'numeric', month: 'short' })} – ${fmtDate(weekStartTs + 6 * 864e5, { day: 'numeric', month: 'short' })} · ${W.split.name}</p>

      <div class="week">${WEEKDAYS.map((dn, wd) => {
        const d = trainDays.get(wd);
        const cs = cardioBy[wd] || [];
        const isToday = wk === cur && wd === today;
        const isDone = d && done[d.dayIdx];
        return html`<div class=${'wday' + (isToday ? ' today' : '') + (d ? '' : ' rest')}>
          <div class="wd-l"><span>${dn}</span><small>${new Date(weekStartTs + wd * 864e5).getDate()}</small></div>
          <div class="wd-b">
            ${d ? html`<button class="wd-s" onClick=${() => push({ type: 'planDay', week: wk, day: d.dayIdx })}>
                <b>${d.name}${isDone ? html` <span class="okc"><${Icon} n="check" s=14 w=3 /></span>` : ''}</b>
                <small>${d.items.length} exercises · ~${d.estMin} min</small></button>`
              : html`<div class="wd-s"><b class="mut">Rest${cs.length ? ' + cardio' : ''}</b></div>`}
            ${cs.map(c => html`<div class="wd-c"><${Icon} n="timer" s=14 /> ${c.kind} · ${c.min} min${c.after ? ' (after lifting)' : ''}</div>`)}
          </div>
          ${d && !isDone && wk === cur && html`<button class="btn primary sm" onClick=${() => startDay(d)}>Start</button>`}
          ${d && isDone && html`<button class="btn sm" onClick=${() => push({ type: 'workout', id: isDone })}>View</button>`}
        </div>`;
      })}</div>
      ${W.cardio.sessions[0] && html`<p class="mut small">Cardio: ${W.cardio.sessions[0].text}</p>`}
      ${W.cardio.note && html`<p class="mut small">${W.cardio.note}</p>`}
      <button class="btn ghost wide" onClick=${() => push({ type: 'planScience' })}><${Icon} n="info" s=18 /> How this plan works</button>
    </div>
  </div>`;
}

function QuickWeigh() {
  const [v, setV] = useState('');
  const add = e => {
    e.preventDefault();
    const n = parseFloat(v.replace(',', '.'));
    if (!n) return;
    const kg = lbs() ? n * KG_PER_LB : n;
    mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg }); });
    setV(''); showToast('Weight logged');
  };
  return html`<form class="inline-form" onSubmit=${add}>
    <input inputmode="decimal" placeholder=${`Log today's weight (${S.settings.unit})`} value=${v} onInput=${e => setV(e.target.value)} />
    <button class="btn primary sm" type="submit">Log</button></form>`;
}

function saveAsRoutines(plan, W) {
  const fid = uid();
  const name = `Plan · Block ${W.bi.block + 1}${W.deload ? ' deload' : ''}`;
  mutate('folders', l => { l.push({ id: fid, name }); });
  mutate('routines', l => {
    for (const d of W.days) {
      l.push({
        id: uid(), name: d.name, folderId: fid, notes: '',
        exercises: d.items.map(it => {
          const load = suggestLoad(it);
          return {
            exId: it.exId, rest: it.rest, notes: `${it.lo}–${it.hi} ${it.unit === 'sec' ? 's' : 'reps'}, ${it.rir} in reserve`,
            sets: Array.from({ length: it.sets }, () => ({ type: 'normal', weight: load || '', reps: it.unit === 'sec' ? '' : it.hi, dur: it.unit === 'sec' ? it.hi : '', dist: '' })),
          };
        }),
      });
    }
  });
  showToast(`Saved to "${name}" in Workout`);
}

// ---------- One planned session ----------
export function PlanDay({ week, day }) {
  const plan = S.plan;
  if (!plan) return null;
  const W = buildWeek(plan, week);
  const d = W.days.find(x => x.dayIdx === day);
  if (!d) return null;
  const done = completedDays(plan, week)[day];
  const cur = weekIndex(plan);
  const unit = S.settings.unit;

  const swap = it => {
    const alts = alternativesFor(plan, it).slice(0, 14);
    openSheet({
      title: `Swap ${exOf(it.exId).n}`,
      actions: alts.map(id => ({ label: exOf(id).n, run: () => mutate('plan', pl => { pl.overrides = { ...(pl.overrides || {}), [it.okey]: id }; }) })),
    });
  };
  const start = () => {
    const go = () => { unlockAudio(); put('active', sessionToWorkout(plan, W, d)); pop(); };
    if (S.active) confirmSheet('You have a workout in progress. Discard it and start this one?', 'Discard and start', go);
    else go();
  };

  return html`<div class="page">
    <${Header} title=${d.name} sub=${`Week ${week + 1} · ${WEEKDAYS[d.weekday]}`} left=${html`<${BackBtn} />`} />
    <div class="pad">
      <div class="stats3 card"><div><small>Exercises</small><b>${d.items.length}</b></div><div><small>Sets</small><b>${d.items.reduce((a, b) => a + b.sets, 0)}</b></div><div><small>Time</small><b>~${d.estMin} min</b></div></div>
      ${W.deload && html`<p class="warn">Deload week: use about 10% less weight and stop well short of failure.</p>`}
      <p class="mut small">RIR = reps in reserve, how many more reps you could still do when you stop. When you hit the top of the rep range on every set, add weight next time.</p>
      ${d.items.map(it => {
        const ex = exOf(it.exId);
        const load = suggestLoad(it);
        return html`<div class="card pitem">
          <button class="exc-name" onClick=${() => push({ type: 'exercise', id: it.exId })}><${ExImg} ex=${ex} size=${44} /><b>${ex.n}</b></button>
          <div class="pi-m">
            <span class=${'role r' + it.role}>${it.role === 'M' ? 'Main lift' : it.role === 'S' ? 'Compound' : 'Isolation'}</span>
            <span><b>${it.sets} × ${it.lo}–${it.hi}</b>${it.unit === 'sec' ? ' s' : ''}</span>
            <span>RIR ${it.rir}</span>
            <span>Rest ${fmtDur(it.rest)}</span>
          </div>
          ${load ? html`<p class="sugg">Suggested: <b>${fmtW(load, unit)} ${unit}</b> (from your recent sets)</p>`
            : it.track === 'weight_reps' && html`<p class="mut small">No history yet: pick a weight you could lift ${it.hi + it.rir} times, then do ${it.hi}.</p>`}
          <button class="txtbtn small" onClick=${() => swap(it)}><${Icon} n="swap" s=16 /> Swap exercise</button>
        </div>`;
      })}
      ${week === cur && !done && html`<div class="fab-bar"><button class="btn primary wide big" onClick=${start}><${Icon} n="play" s=18 /> Start ${d.name}</button></div>`}
      ${done && html`<button class="btn ghost wide" onClick=${() => push({ type: 'workout', id: done })}>View logged workout</button>`}
    </div>
  </div>`;
}

// ---------- Science page ----------
export function PlanScience() {
  const p = S.plan && S.plan.profile;
  const n = p ? nutrition(p, S.plan.kcalAdj || 0) : null;
  return html`<div class="page">
    <${Header} title="How this plan works" left=${html`<${BackBtn} />`} />
    <div class="pad prose">
      <h3>Your numbers</h3>
      ${n ? html`<ul>
        <li>Resting burn (Mifflin-St Jeor): <b>${n.bmr.toLocaleString()} kcal</b>. With activity and training, maintenance ≈ <b>${n.tdee.toLocaleString()} kcal</b>.</li>
        <li>${n.dir < 0 ? `Target loss ${n.ratePct}% of body weight a week (${showKg(n.rateKg)}). Slower when you're leaner, which helps keep muscle.` : n.dir > 0 ? `Target gain ${n.ratePct}% of body weight a week (${showKg(n.rateKg)}). Smaller as you get more experienced, because extra calories mostly add fat.` : 'Calories near maintenance: steady weight while training builds muscle.'}</li>
        <li>Protein ${n.gkg} g per kg${n.bmi > 30 ? ' of a reference weight (BMI 25)' : ''} = <b>${n.protein} g</b> a day. Fat at least 0.8 g/kg; carbs fill the rest to fuel training.</li>
        <li>Estimates can be off by ±10%. That's why each new block compares your weigh-in trend with the plan and moves calories by 150 kcal if needed.</li>
      </ul>` : html`<p class="mut">Create a plan to see your numbers.</p>`}
      <h3>How the training is built</h3>
      <ul>
        <li><b>Split:</b> 2–3 days = full body; 4 = upper/lower; 5 = upper/lower + push/pull/legs; 6 = push/pull/legs twice. Every muscle gets trained at least twice a week.</li>
        <li><b>Volume:</b> about 10 hard sets per muscle a week for beginners, rising to 14–16 for advanced. A small cut during fat loss helps recovery.</li>
        <li><b>3-week blocks:</b> effort builds each week (3 → 2 → 1 reps in reserve), and experienced lifters add a set in week 3.</li>
        <li><b>Rotation:</b> each block changes the rep focus (hypertrophy → strength → high-rep) and swaps the accessory exercises. Main lifts stay for 2 blocks (6 weeks) so you can see strength go up.</li>
        <li><b>Deloads:</b> a lighter week every 7 weeks (every 10 for beginners).</li>
        <li><b>Time:</b> sets get trimmed (isolation work first) so a session fits your available time.</li>
        <li><b>Loads:</b> estimated from your best recent set (Epley 1RM) for the target reps plus reps in reserve.</li>
        <li><b>Safety:</b> exercises tagged as hard on your knees, back or shoulders are left out if you flag that area.</li>
      </ul>
      <h3>The research behind it</h3>
      <div class="sources">${SOURCES.map(([claim, who, url]) => html`<div class="src"><p>${claim}</p><a href=${url} target="_blank" rel="noopener">${who}</a></div>`)}</div>
      <p class="mut small">General guidance, not medical advice.</p>
    </div>
  </div>`;
}
