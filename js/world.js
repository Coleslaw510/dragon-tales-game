// Dragon Tales — camera: pan, pinch zoom, double-tap zoom, screen/world conversion.

import { WORLD, ISLAND_W, ISLAND_H, ISLANDS } from './data.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const camera = {
  x: 0,
  y: 0,
  scale: 0.35,
  minScale: 0.2,
  maxScale: 2.4,
  fitScale: 0.2,
};

let viewportEl = null;
let worldEl = null;
let panLocked = false;
let lastVW = 0;
let lastVH = 0;

// While a building is being dragged the camera must stay put.
export function setPanLocked(value) { panLocked = value; }

export function initCamera(viewport, world) {
  viewportEl = viewport;
  worldEl = world;
  worldEl.style.width = `${WORLD.width}px`;
  worldEl.style.height = `${WORLD.height}px`;
  recalcLimits();
  camera.scale = camera.fitScale * 1.12;
  centerOn(ISLANDS[0].x + ISLAND_W / 2, ISLAND_H * 0.42);
  apply();
}

export function recalcLimits() {
  if (!viewportEl) return;
  // iOS reports 0 (or stale) sizes while the browser chrome is moving, so fall
  // back to the window instead of computing a nonsense fit scale.
  const vw = Math.max(1, viewportEl.clientWidth || window.innerWidth || 1);
  const vh = Math.max(1, viewportEl.clientHeight || window.innerHeight || 1);
  lastVW = vw;
  lastVH = vh;
  // The furthest out is one whole island on screen (the other islands are a
  // pan away); the furthest in is deep enough to see single tiles.
  const fit = Math.min(vw / ISLAND_W, vh / ISLAND_H);
  camera.fitScale = Number.isFinite(fit) && fit > 0.02 ? fit : 0.2;
  // Never let the floor climb above a comfortable whole-island view: if it did,
  // the player would be stuck zoomed in with no way back out.
  camera.minScale = Math.min(camera.fitScale, 0.6);
  // Deep enough to place single buildings, not deep enough to lose the island.
  camera.maxScale = Math.max(camera.fitScale * 4.5, 0.75);
  camera.scale = clamp(camera.scale, camera.minScale, camera.maxScale);
}

function clampCamera() {
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;
  const w = WORLD.width * camera.scale;
  const h = WORLD.height * camera.scale;
  camera.x = w <= vw ? (vw - w) / 2 : clamp(camera.x, vw - w, 0);
  camera.y = h <= vh ? (vh - h) / 2 : clamp(camera.y, vh - h, 0);
}

export function apply() {
  if (viewportEl && (viewportEl.clientWidth !== lastVW || viewportEl.clientHeight !== lastVH)) {
    recalcLimits();
  }
  clampCamera();
  worldEl.style.transform = `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`;
}

// Programmatic moves glide; finger gestures do not.
function glide(on) {
  worldEl.style.transition = on ? 'transform 0.26s cubic-bezier(.25,.9,.3,1)' : 'none';
  if (on) setTimeout(() => { if (worldEl) worldEl.style.transition = 'none'; }, 280);
}

export function centerOn(wx, wy, scale = camera.scale, smooth = false) {
  camera.scale = clamp(scale, camera.minScale, camera.maxScale);
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;
  camera.x = vw / 2 - wx * camera.scale;
  camera.y = vh / 2 - wy * camera.scale;
  if (smooth) glide(true);
  apply();
}

export function zoomAt(clientX, clientY, factor, smooth = false) {
  if (viewportEl && (viewportEl.clientWidth !== lastVW || viewportEl.clientHeight !== lastVH)) {
    recalcLimits();
  }
  const rect = viewportEl.getBoundingClientRect();
  const k = viewScale();
  const px = (clientX - rect.left) / k;
  const py = (clientY - rect.top) / k;
  const old = camera.scale;
  const next = clamp(old * factor, camera.minScale, camera.maxScale);
  if (next === old) return;
  camera.x = px - (px - camera.x) * (next / old);
  camera.y = py - (py - camera.y) * (next / old);
  camera.scale = next;
  if (smooth) glide(true);
  apply();
}

// Back to the whole island at a glance — the guaranteed way out of any zoom.
export function resetView(wx, wy, smooth = true) {
  recalcLimits();
  centerOn(wx, wy, camera.fitScale, smooth);
}

// Double tap: in to a comfortable working zoom, or back out to the whole island.
export function toggleZoom(clientX, clientY) {
  const target = camera.scale < camera.fitScale * 1.8 ? camera.fitScale * 2.6 : camera.fitScale * 0.95;
  zoomAt(clientX, clientY, target / camera.scale, true);
}

// When the browser page-zooms, #app is counter-scaled to cancel it (see main.js).
// Everything inside is then laid out normally but rendered at this ratio, so
// pointer coordinates have to be converted back into app pixels.
function viewScale() {
  if (!viewportEl) return 1;
  const rect = viewportEl.getBoundingClientRect();
  const base = viewportEl.offsetWidth || 0;
  const k = base ? rect.width / base : 1;
  return Number.isFinite(k) && k > 0.2 ? k : 1;
}

export function screenToWorld(clientX, clientY) {
  const rect = viewportEl.getBoundingClientRect();
  const k = viewScale();
  return {
    x: ((clientX - rect.left) / k - camera.x) / camera.scale,
    y: ((clientY - rect.top) / k - camera.y) / camera.scale,
  };
}

export function worldToScreen(wx, wy) {
  const rect = viewportEl.getBoundingClientRect();
  const k = viewScale();
  return {
    x: rect.left + (camera.x + wx * camera.scale) * k,
    y: rect.top + (camera.y + wy * camera.scale) * k,
  };
}

// ------------------------------------------------------------------ gestures
// `shouldPan` lets the object layer claim a gesture (dragging a building).
export function attachGestures(shouldPan) {
  const pointers = new Map();
  let panning = false;
  let last = null;
  let pinchStart = 0;
  let pinchScale = 1;
  let lastTap = { t: 0, x: 0, y: 0 };

  // The pinch baseline has to be rebuilt every time the set of fingers changes,
  // otherwise a dropped touch (iOS sometimes skips pointerup) leaves a stale
  // distance behind and the zoom sticks.
  const rebaseline = () => {
    pinchStart = 0;
    if (pointers.size < 2) return;
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 12) { pinchStart = d; pinchScale = camera.scale; }
  };

  const forget = (id) => {
    pointers.delete(id);
    if (pointers.size >= 2) rebaseline();
    else if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      last = { x: p.x, y: p.y };
      panning = !panLocked;
      pinchStart = 0;
    } else { panning = false; last = null; pinchStart = 0; }
  };

  const onDown = (e) => {
    // A fresh primary touch means anything still in the map is dead.
    if (e.isPrimary) pointers.clear();
    recalcLimits();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Three fingers is noise; keep the two newest.
    while (pointers.size > 2) pointers.delete(pointers.keys().next().value);
    if (pointers.size === 1) {
      panning = !panLocked && shouldPan(e);
      last = { x: e.clientX, y: e.clientY };
      pinchStart = 0;
    } else {
      panning = false;
      rebaseline();
    }
  };

  const onMove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (!(pinchStart > 12)) { rebaseline(); return; }
      const target = clamp(pinchScale * (dist / pinchStart), camera.minScale, camera.maxScale);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      zoomAt(mid.x, mid.y, target / camera.scale);
      return;
    }

    if (!panning || !last) return;
    camera.x += e.clientX - last.x;
    camera.y += e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    apply();
  };

  const onUp = (e) => {
    forget(e.pointerId);

    // double tap on empty island zooms in / back out
    if (e.type === 'pointerup' && !e.target.closest('.building, .dragon, .tree')) {
      const now = Date.now();
      const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
      if (now - lastTap.t < 300 && near) {
        toggleZoom(e.clientX, e.clientY);
        lastTap = { t: 0, x: 0, y: 0 };
      } else {
        lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const step = Math.min(Math.abs(e.deltaY) / 120, 3);
    const factor = e.deltaY < 0 ? 1 + 0.09 * step : 1 / (1 + 0.09 * step);
    zoomAt(e.clientX, e.clientY, factor);
  };

  viewportEl.addEventListener('pointerdown', onDown);
  viewportEl.addEventListener('pointermove', onMove);
  viewportEl.addEventListener('pointerup', onUp);
  viewportEl.addEventListener('pointercancel', onUp);
  viewportEl.addEventListener('lostpointercapture', onUp);
  viewportEl.addEventListener('pointerleave', onUp);
  viewportEl.addEventListener('wheel', onWheel, { passive: false });
  // Anything that can change the usable screen size re-syncs the zoom limits.
  const resync = () => { recalcLimits(); apply(); };
  window.addEventListener('resize', resync);
  window.addEventListener('orientationchange', resync);
  window.addEventListener('pageshow', resync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });
  window.visualViewport?.addEventListener('resize', resync);
  // Stop iOS from page-zooming under the game's own pinch.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
