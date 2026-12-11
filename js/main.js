// Dragon Tales — boot and loop.

import { SPECIES, BUILDINGS, CONFIG, GRID, WORLD } from './data.js';
import { loadGame, saveGame, wipeSave, tick, newGame, assignHomes } from './state.js';
import { initCamera, attachGestures, camera, recalcLimits } from './world.js';
import * as ui from './ui.js';

const viewport = document.querySelector('#viewport');
const worldEl = document.querySelector('#world');

let state = loadGame();
assignHomes(state);

// keep the DOM in sync with the data sizes
worldEl.style.width = `${WORLD.width}px`;
worldEl.style.height = `${WORLD.height}px`;
document.querySelector('#grid').style.backgroundSize = `${GRID.x}px ${GRID.y}px`;

initCamera(viewport, worldEl);
recalcLimits();

ui.initUI(state, {
  save: () => saveGame(state),
  reset: () => {
    wipeSave();
    state = newGame();
    saveGame(state);
    location.reload();
  },
});

ui.refreshAll();

// Dragging a building is its own gesture; everywhere else drags the camera.
attachGestures((e) => !e.target.closest('.building'));

// economy tick
setInterval(() => {
  if (document.hidden) return;
  tick(state);
  ui.updateBubbles();
}, CONFIG.tickMs);

// autosave
setInterval(() => saveGame(state), 5000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame(state);
});
window.addEventListener('pagehide', () => saveGame(state));

// preload art so nothing pops in mid-session
(function preload() {
  const urls = new Set();
  for (const d of Object.values(SPECIES)) { urls.add(d.sprite); urls.add(d.egg); }
  for (const b of Object.values(BUILDINGS)) urls.add(b.sprite);
  for (const url of urls) {
    const img = new Image();
    img.src = url;
  }
}());

// first-run hint, kept to one line and shown once
setTimeout(() => {
  if (state.tutorial.collected) return;
  if (!state.dragons.length) {
    ui.toast('Tap the hatchery to buy your first egg');
  } else if (state.dragons.some((d) => !d.home)) {
    ui.toast('A dragon needs a habitat. Open Build');
  } else {
    ui.toast('Tap a full coin bubble to collect');
  }
}, 1400);

// expose for debugging from the console
window.DT = { get state() { return state; }, ui, camera };
