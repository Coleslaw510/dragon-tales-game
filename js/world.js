// Dragon Tales — camera: pan, pinch zoom, and screen/world conversion.

import { WORLD } from './data.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const camera = {
  x: 0,
  y: 0,
  scale: 0.35,
  minScale: 0.3,
  maxScale: 1.15,
};

let viewportEl = null;
let worldEl = null;
let panLocked = false;

// While a building is being dragged the camera must stay put.
export function setPanLocked(value) { panLocked = value; }

export function initCamera(viewport, world) {
  viewportEl = viewport;
  worldEl = world;
  recalcLimits();
  camera.scale = camera.minScale * 1.12;
  centerOn(600, 780);
  apply();
}

export function recalcLimits() {
  if (!viewportEl) return;
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;
  // contain-fit: you can pull back far enough to see the whole island
  camera.minScale = Math.min(vw / WORLD.width, vh / WORLD.height) * 0.94;
  camera.maxScale = Math.max(camera.minScale * 4.2, 1.25);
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

export function centerOn(wx, wy, scale = camera.scale) {
  camera.scale = clamp(scale, camera.minScale, camera.maxScale);
  const vw = viewportEl.clientWidth;
  const vh = viewportEl.clientHeight;
  camera.x = vw / 2 - wx * camera.scale;
  camera.y = vh / 2 - wy * camera.scale;
  apply();
}

export function zoomAt(clientX, clientY, factor) {
  const rect = viewportEl.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  const old = camera.scale;
  const next = clamp(old * factor, camera.minScale, camera.maxScale);
  if (next === old) return;
  camera.x = px - (px - camera.x) * (next / old);
  camera.y = py - (py - camera.y) * (next / old);
  camera.scale = next;
  apply();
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
  };

  const onWheel = (e) => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
  };

  viewportEl.addEventListener('pointerdown', onDown);
  viewportEl.addEventListener('pointermove', onMove);
  viewportEl.addEventListener('pointerup', onUp);
  viewportEl.addEventListener('pointercancel', onUp);
  viewportEl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', () => { recalcLimits(); apply(); });
}
