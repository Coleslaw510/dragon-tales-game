// Dragon Tales — state, persistence, economy, breeding. No DOM in here.

import {
  SPECIES, BUILDINGS, CONFIG, GRID, STARTERS, BUILD_BOUNDS,
} from './data.js';

const SAVE_KEY = 'dragontales.save.v3';
let uidCounter = 1;
const nextUid = () => `o${uidCounter++}`;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const snapX = (x) => Math.round(x / GRID.x) * GRID.x;
export const snapY = (y) => Math.round(y / GRID.y) * GRID.y;
export const snap = (x, y) => ({ x: snapX(x), y: snapY(y) });

export function randomSpotNear(x, y, radius = 90) {
  return {
    x: clamp(x + rand(-radius, radius), BUILD_BOUNDS.x1, BUILD_BOUNDS.x2),
    y: clamp(y + rand(-radius * 0.6, radius * 0.6), BUILD_BOUNDS.y1 + 40, BUILD_BOUNDS.y2),
  };
}

export function newGame() {
  const nest = { uid: nextUid(), type: 'nest', x: 640, y: 910, gold: 0 };
  return {
    v: 3,
    gold: CONFIG.startGold,
    buildings: [nest],
    dragons: [],          // you start with none. Buy an egg, hatch it, house it.
    pending: [],
    codex: {},
    pity: 0,
    hatched: 0,
    lastTick: Date.now(),
    tutorial: { collected: false, built: false, bred: false },
  };
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return newGame();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.dragons) || !Array.isArray(s.buildings)) return newGame();
    for (const o of [...s.dragons, ...s.buildings, ...(s.pending || [])]) {
      const n = Number(String(o.uid).replace('o', ''));
      if (Number.isFinite(n) && n >= uidCounter) uidCounter = n + 1;
    }
    return { ...newGame(), ...s, tutorial: { ...newGame().tutorial, ...(s.tutorial || {}) } };
  } catch {
    return newGame();
  }
}

export function saveGame(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch { /* private mode */ }
}

export function wipeSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

// ------------------------------------------------------------------ economy
export function tick(state, now = Date.now()) {
  const seconds = Math.min((now - (state.lastTick || now)) / 1000, 8 * 3600);
  state.lastTick = now;
  for (const d of state.dragons) {
    const rate = (SPECIES[d.species]?.rate ?? 1) * CONFIG.goldPerSecondPerRate;
    d.gold = Math.min(CONFIG.goldCapPerDragon, d.gold + rate * seconds);
  }
  for (const b of state.buildings) {
    const def = BUILDINGS[b.type];
    if (!def || !def.rate) continue;
    b.gold = Math.min(CONFIG.goldCapPerDragon * 1.4, (b.gold || 0) + def.rate * seconds);
  }
}

export function collectFrom(state, obj) {
  const amount = Math.floor(obj.gold || 0);
  if (amount <= 0) return 0;
  obj.gold -= amount;
  state.gold += amount;
  return amount;
}

export function collectAll(state) {
  let total = 0;
  for (const d of state.dragons) total += collectFrom(state, d);
  for (const b of state.buildings) total += collectFrom(state, b);
  return total;
}

export function pendingTotal(state) {
  let t = 0;
  for (const d of state.dragons) t += Math.floor(d.gold);
  for (const b of state.buildings) t += Math.floor(b.gold);
  return t;
}

// ------------------------------------------------------------------ building
function tooClose(state, x, y, r, ignoreUid) {
  for (const b of state.buildings) {
    if (b.uid === ignoreUid) continue;
    const br = BUILDINGS[b.type]?.r ?? 70;
    const dx = b.x - x;
    const dy = (b.y - y) * 0.72;
    if (Math.hypot(dx, dy) < (br + r) * 0.8) return true;
  }
  return false;
}

export function inBounds(x, y) {
  return x >= BUILD_BOUNDS.x1 && x <= BUILD_BOUNDS.x2
    && y >= BUILD_BOUNDS.y1 && y <= BUILD_BOUNDS.y2;
}

export function placementProblem(state, type, x, y, ignoreUid = null) {
  const def = BUILDINGS[type];
  if (!def) return 'Unknown building';
  if (!inBounds(x, y)) return 'Build on the grass';
  if (tooClose(state, x, y, def.r, ignoreUid)) return 'Too close to another building';
  if (def.unique && state.buildings.some((b) => b.type === type && b.uid !== ignoreUid)) {
    return `Only one ${def.name} allowed`;
  }
  return null;
}

export function addBuilding(state, type, x, y) {
  const def = BUILDINGS[type];
  if (!def) return null;
  const p = snap(x, y);
  const problem = placementProblem(state, type, p.x, p.y);
  if (problem) return { error: problem };
  if (state.gold < def.cost) return { error: 'Not enough embers' };
  state.gold -= def.cost;
  const b = { uid: nextUid(), type, x: p.x, y: p.y, gold: 0 };
  state.buildings.push(b);
  assignHomes(state);
  return { building: b };
}

export function moveBuilding(state, uid, x, y) {
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) return 'Missing';
  const p = snap(x, y);
  const problem = placementProblem(state, b.type, p.x, p.y, uid);
  if (problem) return problem;
  b.x = p.x;
  b.y = p.y;
  assignHomes(state);
  return null;
}

export function removeBuilding(state, uid) {
  const i = state.buildings.findIndex((o) => o.uid === uid);
  if (i === -1) return 0;
  const b = state.buildings[i];
  const def = BUILDINGS[b.type];
  if (def.unique) return -1;
  const refund = Math.round((def.cost || 0) * CONFIG.refundPct);
  state.gold += refund;
  state.buildings.splice(i, 1);
  for (const d of state.dragons) if (d.home === uid) d.home = null;
  assignHomes(state);
  return refund;
}

// Dragons only ever live in a habitat that matches one of their elements.
// Anyone who cannot fit waits inside the hatchery, off the island.
export function assignHomes(state) {
  const counts = new Map();
  const isHab = (b) => b && b.type.startsWith('habitat');
  for (const d of state.dragons) {
    const b = state.buildings.find((x) => x.uid === d.home);
    if (isHab(b)) counts.set(b.uid, (counts.get(b.uid) || 0) + 1);
  }

  for (const d of state.dragons) {
    const cur = state.buildings.find((x) => x.uid === d.home);
    if (isHab(cur)) continue;
    const els = SPECIES[d.species]?.elements ?? [];
    const fit = state.buildings.find((b) => isHab(b)
      && els.includes(BUILDINGS[b.type].element)
      && (counts.get(b.uid) || 0) < (BUILDINGS[b.type].cap || 0));
    if (!fit) { d.home = null; continue; }
    d.home = fit.uid;
    counts.set(fit.uid, (counts.get(fit.uid) || 0) + 1);
    const spot = randomSpotNear(fit.x, fit.y + 34, 26);
    d.x = Math.round(spot.x);
    d.y = Math.round(spot.y);
  }
}

export function habitatLoad(state, uid) {
  return state.dragons.filter((d) => d.home === uid).length;
}

export function waitingCount(state) {
  return state.dragons.filter((d) => !d.home).length;
}

// ------------------------------------------------------------------ breeding
export function elementsOf(speciesId) {
  return SPECIES[speciesId]?.elements ?? [];
}

const keyOf = (els) => [...new Set(els)].sort().join('+');

export function speciesForElements(els) {
  const key = keyOf(els);
  return Object.entries(SPECIES)
    .filter(([, def]) => keyOf(def.elements) === key)
    .map(([id]) => id);
}

// A baby is always the combination of its parents' elements. It is only a base
// element when both parents carry that single element (fire + fire).
export function breedPreview(aId, bId) {
  if (!aId || !bId) return [];
  const union = [...elementsOf(aId), ...elementsOf(bId)];
  const ids = speciesForElements(union);
  if (!ids.length) return [];
  return ids.map((species) => ({ species, chance: 1 / ids.length }));
}

export function breedUnion(aId, bId) {
  return [...new Set([...elementsOf(aId), ...elementsOf(bId)])];
}

export function startBreed(state, aId, bId) {
  const preview = breedPreview(aId, bId);
  if (!preview.length) return { error: 'No dragon combines those elements yet' };
  if (state.pending.length >= 3) return { error: 'The nest is full' };

  let roll = Math.random();
  let chosen = preview[preview.length - 1].species;
  for (const p of preview) {
    if (roll <= p.chance) { chosen = p.species; break; }
    roll -= p.chance;
  }

  if (state.codex[chosen] && state.pity + 1 >= CONFIG.pityBreeds) {
    const unseen = preview.filter((p) => !state.codex[p.species]);
    if (unseen.length) chosen = unseen[Math.floor(Math.random() * unseen.length)].species;
  }
  state.pity = state.codex[chosen] ? state.pity + 1 : 0;

  const egg = {
    uid: nextUid(), species: chosen, readyAt: Date.now() + CONFIG.breedSeconds * 1000,
    parents: [aId, bId],
  };
  state.pending.push(egg);
  return { egg };
}

// ------------------------------------------------------------------ eggs
export function buyEgg(state, speciesId) {
  const def = SPECIES[speciesId];
  if (!def) return { error: 'Unknown egg' };
  if (def.elements.length !== 1) return { error: 'Only base eggs are for sale' };
  if (state.pending.length >= 3) return { error: 'The hatchery is full' };
  if (state.gold < CONFIG.eggCost) return { error: 'Not enough embers' };
  state.gold -= CONFIG.eggCost;
  const egg = {
    uid: nextUid(), species: speciesId,
    readyAt: Date.now() + CONFIG.eggSeconds * 1000, bought: true,
  };
  state.pending.push(egg);
  return { egg };
}

export const eggReady = (egg, now = Date.now()) => now >= egg.readyAt;
export const eggSecondsLeft = (egg, now = Date.now()) => Math.max(0, Math.ceil((egg.readyAt - now) / 1000));

export function hatch(state, eggUid) {
  const i = state.pending.findIndex((e) => e.uid === eggUid);
  if (i === -1) return null;
  const egg = state.pending[i];
  if (!eggReady(egg)) return null;
  state.pending.splice(i, 1);

  const isNew = !state.codex[egg.species];
  state.codex[egg.species] = true;
  state.hatched += 1;
  if (isNew) state.pity = 0;

  const dragon = { uid: nextUid(), species: egg.species, level: 1, gold: 0, x: 640, y: 910, home: null };
  state.dragons.push(dragon);
  assignHomes(state);
  return { dragon, species: egg.species, isNew, housed: !!dragon.home };
}

export function codexCount(state) {
  return Object.values(state.codex).filter(Boolean).length;
}

export function totalSpecies() {
  return Object.keys(SPECIES).length;
}

export function ownedSpecies(state) {
  return [...new Set(state.dragons.map((d) => d.species))];
}

export { STARTERS };
