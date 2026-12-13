import { html, useState } from '../vendor/preact-htm.js';
import { Icon, LargeHeader, push } from './ui.js';
import { WorkoutTab } from './workout.js';
import { LibraryTab } from './library.js';
import { HistoryTab } from './history.js';

export function TrainTab() {
  const [seg, setSeg] = useState('workout');
  return html`<div class="page">
    <${LargeHeader} title="Train" right=${seg === 'library' && html`<button class="iconbtn" aria-label="New custom exercise" onClick=${() => push({ type: 'customEx' })}><${Icon} n="plus" /></button>`} />
    <div class="seg">${[['workout', 'Workouts'], ['library', 'Exercises'], ['history', 'History']].map(([v, l]) =>
      html`<button class=${seg === v ? 'on' : ''} onClick=${() => setSeg(v)}>${l}</button>`)}</div>
    ${seg === 'workout' && html`<${WorkoutTab} bare />`}
    ${seg === 'library' && html`<${LibraryTab} bare />`}
    ${seg === 'history' && html`<${HistoryTab} bare />`}
  </div>`;
}
