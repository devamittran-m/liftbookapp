// Voice logging. Uses the browser's speech recognition when the iPhone allows it,
// otherwise opens a text box so you can tap the mic on the keyboard and dictate.
import { html, useRef, useEffect, useState } from '../vendor/preact-htm.js';
import { S, emit, mutate, exOf, updateActive, newWorkoutExercise, blankSet, previousSets } from './state.js';
import { Icon, push, showToast } from './ui.js';
import { parseSet, parseGeneral } from './parse.js';
import { addEntry, addSteps, profile } from './activity.js';
import { dayKey, uid, fmtW, fmtClock, unlockAudio } from './util.js';

export const voice = { open: false, mode: 'general', listening: false, text: '', interim: '', err: '', actions: null, result: '', typed: false };
let inputEl = null, rec = null, broken = false, snapshot = null, lastIdx = -1, closeT = 0;
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

export const voiceSupported = () => !!SR && !broken;

// Must be called straight from a tap so iOS allows the mic / keyboard
export function startVoice(mode = 'general') {
  unlockAudio();
  clearTimeout(closeT);
  Object.assign(voice, { open: true, mode, text: '', interim: '', err: '', actions: null, result: '' });
  if (SR && !broken && !S.settings.voiceTyped) {
    try {
      rec = new SR();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      let finalText = '';
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
          else interim += e.results[i][0].transcript;
        }
        voice.interim = interim; voice.text = finalText.trim(); emit();
      };
      rec.onerror = e => {
        if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) {
          broken = true;
          voice.err = 'Voice recognition isn\'t available here. Tap the box below, then the mic on your keyboard.';
          voice.typed = true;
        } else if (e.error === 'no-speech') voice.err = 'Didn\'t hear anything. Tap the mic to try again.';
        voice.listening = false; emit();
      };
      rec.onend = () => {
        voice.listening = false;
        const said = (voice.text || voice.interim).trim();
        voice.interim = '';
        if (said) handle(said);
        emit();
      };
      rec.start();
      voice.listening = true; voice.typed = false;
      emit();
      return;
    } catch (e) { broken = true; }
  }
  voice.typed = true; voice.listening = false;
  if (inputEl) { inputEl.value = ''; inputEl.focus(); }
  emit();
}

export function stopVoice() { try { rec && rec.stop(); } catch (e) {} }
export function closeVoice() { try { rec && rec.abort(); } catch (e) {} voice.open = false; voice.listening = false; if (inputEl) inputEl.blur(); emit(); }

function handle(text) {
  voice.text = text;
  if (voice.mode === 'live' || (S.active && looksLikeSet(text))) { voice.mode = 'live'; applyLive(text); return; }
  const p = profile();
  voice.actions = parseGeneral(text, { kg: (p && p.kg) || 70, unit: S.settings.unit }).map(a => ({ ...a, on: a.type !== 'unknown' }));
  if (!voice.actions.length) voice.err = `Couldn't turn "${text}" into a log. Try "2 eggs and a coffee", "walked 30 minutes" or "8000 steps".`;
}
const looksLikeSet = t => /\b(reps?|kilos?|kg|pounds|lbs?|for \d+|x \d+|same again)\b/i.test(t) && !/\b(ate|had|steps|walked|ran|cycled|minutes)\b/i.test(t);

// ---------- Logging a set during a workout ----------
function applyLive(text) {
  const w = S.active;
  if (!w) { voice.err = 'Start a workout first, then log sets by voice.'; return; }
  const unit = S.settings.unit;
  const eq = S.plan && S.plan.profile.equip;
  const r = parseSet(text, unit, w.exercises.map(e => e.exId), eq === 'db' ? 'dumbbell' : eq === 'home' ? 'band' : 'barbell');
  if (!r) { voice.err = `Didn't catch a set in "${text}". Try "8 reps at 60 kilos" or "bench press 80 for 5".`; return; }
  if (r.cmd === 'undo') {
    if (snapshot) { const s = snapshot; snapshot = null; updateActive(() => s); voice.result = 'Undone.'; } else voice.err = 'Nothing to undo.';
    return;
  }
  if (r.cmd === 'skipRest') { updateActive(x => { x.restEnd = 0; }); voice.result = 'Rest skipped.'; return; }
  if (r.cmd === 'rest') { updateActive(x => { x.restEnd = Date.now() + r.sec * 1000; x.restTotal = r.sec; x.restBeeped = false; }); voice.result = `Rest ${fmtClock(r.sec)}.`; return; }
  if (r.cmd === 'finish') { voice.open = false; push({ type: 'finish' }); return; }

  snapshot = structuredClone(w);
  let idx = -1, added = false;
  if (r.exId) {
    idx = w.exercises.findIndex(e => e.exId === r.exId);
    if (idx < 0) { idx = w.exercises.length; added = true; }
  } else if (lastIdx >= 0 && lastIdx < w.exercises.length && w.exercises[lastIdx]) idx = lastIdx;
  else {
    idx = w.exercises.findIndex(e => e.sets.some(s => !s.done));
    if (idx < 0) idx = w.exercises.length - 1;
  }
  if (idx < 0) { voice.err = 'Say the exercise too, e.g. "squat 100 kilos for 5".'; snapshot = null; return; }
  const onlyExercise = r.exId && r.reps === undefined && r.weight === undefined && r.dur === undefined && r.dist === undefined && !r.repeat;
  let msg = '';
  updateActive(x => {
    if (added) { const ne = newWorkoutExercise(r.exId); ne.sets = onlyExercise ? ne.sets : []; x.exercises.push(ne); }
    const e = x.exercises[idx];
    if (onlyExercise) { msg = `${exOf(e.exId).n} ${added ? 'added' : 'selected'}. Now say your reps and weight.`; return; }
    let si = e.sets.findIndex(s => !s.done && (!r.type || s.type === r.type));
    if (si < 0) si = e.sets.findIndex(s => !s.done);
    if (si < 0) { e.sets.push(blankSet(r.type || 'normal')); si = e.sets.length - 1; }
    const s = e.sets[si];
    const lastDone = [...e.sets].reverse().find(z => z.done);
    const prev = (previousSets(e.exId) || [])[si];
    const pick = k => (r[k] !== undefined ? r[k] : r.repeat && lastDone && lastDone[k] !== '' ? lastDone[k]
      : s[k] !== '' && s[k] != null ? s[k] : s.target && s.target[k] !== '' && s.target[k] != null ? s.target[k]
      : lastDone && lastDone[k] !== '' ? lastDone[k] : prev && prev[k] !== '' ? prev[k] : '');
    const t = exOf(e.exId).t;
    if (t === 'duration') s.dur = pick('dur');
    else if (t === 'distance_time') { s.dist = pick('dist'); s.dur = pick('dur'); }
    else { s.reps = pick('reps'); if (t !== 'reps') s.weight = pick('weight'); }
    if (r.type) s.type = r.type;
    s.done = true;
    const name = exOf(e.exId).n;
    msg = t === 'duration' ? `${name}: ${fmtClock(+s.dur || 0)} ✓`
      : t === 'reps' ? `${name}: ${s.reps || 0} reps ✓`
      : `${name}: ${s.weight === '' ? '—' : fmtW(+s.weight, unit)} ${unit} × ${s.reps || 0} ✓`;
    if (e.rest) { x.restEnd = Date.now() + e.rest * 1000; x.restTotal = e.rest; x.restBeeped = false; }
  });
  lastIdx = idx;
  voice.result = msg;
  if (/✓/.test(msg)) closeT = setTimeout(() => { if (voice.result === msg && !voice.listening) { voice.open = false; emit(); } }, 2500);
}

function saveActions() {
  const today = dayKey(Date.now());
  let n = 0;
  for (const a of voice.actions || []) {
    if (!a.on) continue;
    if (a.type === 'food') addEntry({ kind: 'food', name: a.name, kcal: +a.kcal || 0, p: a.p || 0, c: a.c || 0, f: a.f || 0, qty: a.qty, meal: a.meal, said: voice.text });
    else if (a.type === 'activity') addEntry({ kind: 'activity', name: a.name, min: a.min, kcal: +a.kcal || 0, met: a.met, dist: a.dist, said: voice.text });
    else if (a.type === 'steps') addSteps(today, a.n, 'voice');
    else if (a.type === 'weight') mutate('body', l => { l.push({ id: uid(), t: Date.now(), kg: a.kg }); });
    else continue;
    n++;
  }
  voice.open = false; emit();
  if (n) showToast(`Logged ${n} item${n > 1 ? 's' : ''}`);
}

// ---------- UI ----------
export function MicFab({ mode = 'general', label }) {
  return html`<button class="micfab" aria-label="Log by voice" onClick=${() => startVoice(mode)}>
    <${Icon} n="mic" s=26 />${label && html`<span>${label}</span>`}</button>`;
}

const EXAMPLES = {
  live: ['8 reps at 60 kilos', 'Bench press 80 for 5', 'Same again', 'Warm up 40 for 10', 'Squat 100 kg 5 reps', 'Rest 2 minutes', 'Undo'],
  general: ['2 eggs and a coffee', 'Lunch chicken biryani', 'Dinner 650 calories 40 grams protein', 'Walked 30 minutes', 'Played football for an hour', '8000 steps', 'I weigh 82 kilos'],
};

export function VoiceHost() {
  const ref = useRef();
  const [, force] = useState(0);
  useEffect(() => { inputEl = ref.current; }, []);
  const v = voice;
  const submit = e => {
    e && e.preventDefault();
    const t = ref.current.value.trim();
    if (!t) return;
    ref.current.blur();
    ref.current.value = '';
    voice.err = ''; voice.result = ''; voice.actions = null;
    handle(t); emit();
  };
  const setA = (i, patch) => { Object.assign(v.actions[i], patch); force(x => x + 1); };
  return html`<div class=${'vhost' + (v.open ? ' open' : '')} aria-hidden=${!v.open}>
    <div class="scrim" onClick=${closeVoice}></div>
    <div class="vsheet" role="dialog" aria-label="Voice log">
      <div class="vs-h"><b>${v.mode === 'live' ? 'Log a set by voice' : 'Log by voice'}</b>
        <button class="iconbtn" aria-label="Close" onClick=${closeVoice}><${Icon} n="close" /></button></div>
      ${!v.typed && html`<button class=${'vmic' + (v.listening ? ' on' : '')} aria-label=${v.listening ? 'Stop listening' : 'Start listening'}
        onClick=${() => (v.listening ? stopVoice() : startVoice(v.mode))}><${Icon} n="mic" s=34 /></button>
        <p class="vs-said">${v.listening ? (v.text || v.interim || 'Listening…') : v.text ? `“${v.text}”` : 'Tap the mic and speak'}</p>`}
      <form class="vtype" style=${v.typed ? '' : 'position:absolute;left:-9999px;opacity:0'} onSubmit=${submit}>
        <input ref=${ref} enterkeyhint="done" autocomplete="off" autocorrect="off" placeholder=${v.mode === 'live' ? 'e.g. 8 reps at 60 kilos' : 'e.g. 2 eggs and a coffee'} />
        <button class="btn primary sm" type="submit">Log</button>
      </form>
      ${v.typed && html`<p class="mut small">Tap the box, then the <b>microphone on your keyboard</b> and speak. Tap Log when done.</p>`}
      ${v.err && html`<p class="warn">${v.err}</p>`}
      ${v.result && html`<div class="vres"><span>${v.result}</span>${v.mode === 'live' && /✓/.test(v.result) && html`<button class="txtbtn small" onClick=${() => { voice.text = 'undo'; applyLive('undo'); emit(); }}>Undo</button>`}</div>`}
      ${v.actions && v.actions.length > 0 && html`<div class="vacts">
        ${v.actions.map((a, i) => html`<div class=${'vact' + (a.type === 'unknown' ? ' unk' : '')}>
          ${a.type !== 'unknown' && html`<input type="checkbox" checked=${a.on} onChange=${e => setA(i, { on: e.target.checked })} />`}
          <div class="va-t"><b>${a.type === 'food' ? a.name : a.type === 'activity' ? a.name : a.type === 'steps' ? 'Steps' : a.type === 'weight' ? 'Body weight' : 'Not recognised'}</b>
            <small>${a.label}</small></div>
          ${(a.type === 'food' || a.type === 'activity') && html`<label class="va-k"><input inputmode="numeric" value=${a.kcal} onInput=${e => setA(i, { kcal: e.target.value.replace(/\D/g, '') })} /><span>kcal</span></label>`}
        </div>`)}
        <button class="btn primary wide" onClick=${saveActions}>Save</button>
      </div>`}
      ${!v.result && !v.actions && html`<div class="vex"><small class="mut">Try saying</small>${EXAMPLES[v.mode].map(x => html`<span>“${x}”</span>`)}</div>`}
      ${(v.result || v.actions || v.err) && !v.listening && !v.typed && html`<button class="btn ghost wide" onClick=${() => startVoice(v.mode)}><${Icon} n="mic" s=18 /> Speak again</button>`}
      ${!v.typed && html`<button class="txtbtn small center" onClick=${() => { mutate('settings', s => { s.voiceTyped = true; }); startVoice(v.mode); }}>Use keyboard dictation instead</button>`}
      ${v.typed && SR && !broken && S.settings.voiceTyped && html`<button class="txtbtn small center" onClick=${() => { mutate('settings', s => { s.voiceTyped = false; }); startVoice(v.mode); }}>Use live listening instead</button>`}
    </div>
  </div>`;
}
