// Dragon Tales — boot and loop.

import { SPECIES, BUILDINGS, CONFIG, WORLD, ISLANDS, ISLAND_W } from './data.js';
import { loadGame, saveGame, wipeSave, tick, newGame, assignHomes } from './state.js';
import { initCamera, attachGestures, camera, recalcLimits, centerOn } from './world.js';
import { art } from './art.js';
import * as ui from './ui.js';

const viewport = document.querySelector('#viewport');
const worldEl = document.querySelector('#world');

let state = loadGame();
assignHomes(state);
tick(state);

// keep the DOM in sync with the data sizes
worldEl.style.width = `${WORLD.width}px`;
worldEl.style.height = `${WORLD.height}px`;

initCamera(viewport, worldEl);
recalcLimits();
// start on the home island, not the middle of the sky
centerOn(ISLANDS[0].x + ISLAND_W / 2, 1120, camera.fitScale * 1.35);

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

// Preload only what can appear on screen right now: buildings, the plates and
// the dragons you own. The codex lazy-loads the other ninety-odd sprites.
(function preload() {
  const urls = new Set();
  for (const b of Object.values(BUILDINGS)) urls.add(b.sprite);
  urls.add(art('terrain'));
  urls.add(art('island-plate-wild'));
  for (const d of [...state.dragons, ...state.pending]) {
    const def = SPECIES[d.species];
    if (!def) continue;
    urls.add(def.sprite);
    urls.add(def.egg);
  }
  for (const url of urls) {
    if (!url) continue;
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
    ui.toast('Gold pools in the habitat. Tap it to collect');
  }
}, 1400);

// expose for debugging from the console
window.DT = { get state() { return state; }, ui, camera };
