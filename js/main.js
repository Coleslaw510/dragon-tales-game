// Dragon Tales — boot and loop.

import { SPECIES, BUILDINGS, CONFIG, WORLD, ISLANDS, ISLAND_W } from './data.js';
import { loadGame, saveGame, wipeSave, tick, newGame, assignHomes } from './state.js';
import { initCamera, attachGestures, camera, recalcLimits, centerOn } from './world.js';
import { art } from './art.js';
import * as ui from './ui.js';
import * as battle from './battle.js';

const viewport = document.querySelector('#viewport');

// ---------------------------------------------------------------- error surface
// One bad frame must never leave a dead island: anything thrown is shown in a
// small bar with a reload button, and the game keeps running underneath.
const fatalEl = document.querySelector('#fatal');
function showFatal(message) {
  if (!fatalEl) return;
  fatalEl.querySelector('.fatal-msg').textContent = String(message || 'Something went wrong');
  fatalEl.hidden = false;
}
window.addEventListener('error', (e) => showFatal(e.message || 'Script error'));
window.addEventListener('unhandledrejection', (e) => showFatal(e.reason?.message || e.reason || 'Promise rejected'));
window.addEventListener('dt-error', (e) => showFatal(e.detail.message));
document.querySelector('#fatal-reload')?.addEventListener('click', () => location.reload());
document.querySelector('#fatal-close')?.addEventListener('click', () => { fatalEl.hidden = true; });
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

// ---------------------------------------------------------------- page zoom
// iOS ignores user-scalable=no, so a two-finger pinch can zoom the whole page
// instead of the island. Block the page gesture outright...
document.addEventListener('touchstart', (e) => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// ...and if a zoom still lands (in-app browsers often ignore all of the above),
// cancel it exactly: the app keeps its real layout size and is scaled by 1/zoom
// and moved onto the visible area, so the browser's magnification lands back on
// natural size. Resizing the app instead would leave every button twice as big.
const appEl = document.querySelector('#app');
function pinToVisibleArea() {
  const vv = window.visualViewport;
  if (!vv || !appEl) return;
  const z = vv.scale || 1;
  if (z <= 1.01) {
    appEl.style.transform = '';
    appEl.style.transformOrigin = '';
    return;
  }
  appEl.style.transformOrigin = '0 0';
  appEl.style.transform = `translate(${vv.offsetLeft}px, ${vv.offsetTop}px) scale(${1 / z})`;
}
if (window.visualViewport) {
  visualViewport.addEventListener('resize', pinToVisibleArea);
  visualViewport.addEventListener('scroll', pinToVisibleArea);
  pinToVisibleArea();
}
// iOS can leave a stale zoom offset behind after a gesture; once the viewport is
// back to natural size, make sure the app really is back to natural size.
setInterval(() => {
  const vv = window.visualViewport;
  if (!vv) return;
  if ((vv.scale || 1) <= 1.01 && appEl.style.transform) pinToVisibleArea();
}, 700);

// economy tick
setInterval(() => {
  if (document.hidden) return;
  try {
    tick(state);
    ui.updateBubbles();
  } catch (err) {
    ui.reportError('economy-tick', err);
  }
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
window.DT = { get state() { return state; }, ui, camera, battle, save: saveGame, get errors() { return ui.errors; } };
