import { html, render, useState, useEffect } from '../vendor/preact-htm.js';
import { S, init, subscribe, updateActive } from './state.js';
import { nav, SheetHost, ToastHost, Icon } from './ui.js';
import { LibraryTab, Picker, ExerciseDetail, CustomEx } from './library.js';
import { WorkoutTab, ProgramDetail, RoutineEditor, LiveWorkout, FinishWorkout, WorkoutDetail, EditWorkout, MiniBar } from './workout.js';
import { HistoryTab } from './history.js';
import { PlanTab, PlanSetup, PlanDay, PlanScience } from './plan.js';
import { ProgressTab, Settings } from './progress.js';
import { registerSW } from './offline.js';
import { requestPersist } from './store.js';
import { beep } from './util.js';

const TABS = [
  ['workout', 'Workout', 'dumbbell', WorkoutTab],
  ['plan', 'Plan', 'calendar', PlanTab],
  ['library', 'Exercises', 'list', LibraryTab],
  ['history', 'History', 'clock', HistoryTab],
  ['progress', 'Progress', 'chart', ProgressTab],
];

function Screen({ s }) {
  switch (s.type) {
    case 'exercise': return html`<${ExerciseDetail} id=${s.id} />`;
    case 'picker': return html`<${Picker} title=${s.title} multi=${s.multi !== false} onDone=${s.onDone} />`;
    case 'customEx': return html`<${CustomEx} id=${s.id} />`;
    case 'routine': return html`<${RoutineEditor} id=${s.id} />`;
    case 'program': return html`<${ProgramDetail} i=${s.i} />`;
    case 'finish': return html`<${FinishWorkout} />`;
    case 'workout': return html`<${WorkoutDetail} id=${s.id} />`;
    case 'workoutDone': return html`<${WorkoutDetail} id=${s.id} fresh />`;
    case 'editWorkout': return html`<${EditWorkout} id=${s.id} />`;
    case 'settings': return html`<${Settings} />`;
    case 'planSetup': return html`<${PlanSetup} />`;
    case 'planDay': return html`<${PlanDay} week=${s.week} day=${s.day} />`;
    case 'planScience': return html`<${PlanScience} />`;
    default: return null;
  }
}

function App() {
  const [, force] = useState(0);
  const [tab, setTab] = useState('workout');
  const [liveOpen, setLiveOpen] = useState(true);
  useEffect(() => subscribe(() => force(x => x + 1)), []);

  // Rest timer alarm
  useEffect(() => {
    const t = setInterval(() => {
      const w = S.active;
      if (w && w.restEnd && !w.restBeeped && Date.now() >= w.restEnd) {
        beep();
        updateActive(x => { x.restBeeped = true; x.restEnd = 0; });
      }
    }, 500);
    return () => clearInterval(t);
  }, []);

  // A new workout opens full screen
  const activeId = S.active && S.active.id;
  useEffect(() => { if (activeId) setLiveOpen(true); }, [activeId]);

  if (!S.ready) return html`<div class="splash"><${Icon} n="dumbbell" s=48 /></div>`;
  const Tab = TABS.find(t => t[0] === tab)[3];
  // Screens pushed while the workout is open (picker, exercise info, finish) sit above it
  const showLive = S.active && liveOpen;

  return html`<div class="app">
    <main class="tabview">${html`<${Tab} key=${tab} />`}</main>
    ${S.active && !liveOpen && html`<${MiniBar} onOpen=${() => setLiveOpen(true)} />`}
    <nav class="tabbar">${TABS.map(([k, l, ic]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => { setTab(k); nav.stack = []; force(x => x + 1); }}>
      <${Icon} n=${ic} s=24 /><span>${l}</span></button>`)}</nav>
    ${showLive && html`<div class="layer live-layer"><${LiveWorkout} onMinimize=${() => setLiveOpen(false)} /></div>`}
    ${nav.stack.map((s, i) => html`<div class="layer" key=${s.key} style=${`z-index:${20 + i}`}><${Screen} s=${s} /></div>`)}
    <${SheetHost} />
    <${ToastHost} />
  </div>`;
}

render(html`<${App} />`, document.getElementById('root'));
init().catch(e => {
  document.getElementById('root').innerHTML = '<p style="padding:24px">Could not load the app. Close it and open it again.</p>';
  console.error(e);
});
requestPersist();
registerSW();
