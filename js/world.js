// Dragon Tales — camera: pan, pinch zoom, double-tap zoom, screen/world conversion.

import { WORLD, ISLAND_W, ISLAND_H } from './data.js';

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

// While a building is being dragged the camera must stay put.
export function setPanLocked(value) { panLocked = value; }

export function initCamera(viewport, world) {
  viewportEl = viewport;
  worldEl = world;
  worldEl.style.width = `${WORLD.width}px`;
  worldEl.style.height = `${WORLD.height}px`;
  recalcLimits();
  camera.scale = camera.fitScale * 1.12;
  centerOn(WORLD.width / 2, WORLD.height * 0.42);
  apply();
}

export function recalcLimits() {
  if (!viewportEl) return;
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;
  // The furthest out is one whole island on screen (the other islands are a
  // pan away); the furthest in is deep enough to see single tiles.
  camera.fitScale = Math.min(vw / ISLAND_W, vh / ISLAND_H);
  camera.minScale = camera.fitScale;
  camera.maxScale = Math.max(camera.fitScale * 9, 2.4);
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
  const rect = viewportEl.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  const old = camera.scale;
  const next = clamp(old * factor, camera.minScale, camera.maxScale);
  if (next === old) return;
  camera.x = px - (px - camera.x) * (next / old);
  camera.y = py - (py - camera.y) * (next / old);
  camera.scale = next;
  if (smooth) glide(true);
  apply();
}

// Double tap: in to a comfortable working zoom, or back out to the whole island.
export function toggleZoom(clientX, clientY) {
  const target = camera.scale < camera.fitScale * 1.8 ? camera.fitScale * 2.6 : camera.fitScale * 0.95;
  zoomAt(clientX, clientY, target / camera.scale, true);
}

export function screenToWorld(clientX, clientY) {
  const rect = viewportEl.getBoundingClientRect();
  return {
    x: (clientX - rect.left - camera.x) / camera.scale,
    y: (clientY - rect.top - camera.y) / camera.scale,
  };
}

export function worldToScreen(wx, wy) {
  const rect = viewportEl.getBoundingClientRect();
  return {
    x: rect.left + camera.x + wx * camera.scale,
    y: rect.top + camera.y + wy * camera.scale,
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

  const onDown = (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      panning = !panLocked && shouldPan(e);
      last = { x: e.clientX, y: e.clientY };
    } else if (pointers.size === 2) {
      panning = false;
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      pinchScale = camera.scale;
    }
  };

  const onMove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0) {
        const target = clamp(pinchScale * (dist / pinchStart), camera.minScale, camera.maxScale);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        zoomAt(mid.x, mid.y, target / camera.scale);
      }
      return;
    }

    if (!panning || !last) return;
    camera.x += e.clientX - last.x;
    camera.y += e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    apply();
  };

  const onUp = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (pointers.size === 0) { panning = false; last = null; }
    else if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      last = { x: p.x, y: p.y };
      panning = true;
    }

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
  viewportEl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', () => { recalcLimits(); apply(); });
}
