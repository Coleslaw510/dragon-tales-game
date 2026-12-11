// Dragon Tales — state, persistence, economy, breeding. No DOM in here.

import {
  SPECIES, BUILDINGS, CONFIG, BREEDING_RULES, STARTERS, BUILD_BOUNDS,
} from './data.js';

const SAVE_KEY = 'dragontales.save.v2';
let uidCounter = 1;
const nextUid = () => `o${uidCounter++}`;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function randomSpotNear(x, y, radius = 90) {
  return {
    x: clamp(x + rand(-radius, radius), BUILD_BOUNDS.x1, BUILD_BOUNDS.x2),
    y: clamp(y + rand(-radius * 0.6, radius * 0.6), BUILD_BOUNDS.y1 + 40, BUILD_BOUNDS.y2),
  };
}

export function newGame() {
  const nest = {
    uid: nextUid(), type: 'nest', x: 600, y: 900, gold: 0,
  };
  const buildings = [nest];
  const dragons = STARTERS.map((species) => {
    const spot = randomSpotNear(nest.x, nest.y + 120, 110);
    return {
      uid: nextUid(), species, level: 1, gold: 0,
      x: spot.x, y: spot.y, home: nest.uid,
    };
  });
  return {
    v: 2,
    gold: CONFIG.startGold,
    eggs: 0,
    buildings,
    dragons,
    pending: [],
    codex: Object.fromEntries(STARTERS.map((s) => [s, true])),
    pity: 0,
    hatched: STARTERS.length,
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
    const cap = CONFIG.goldCapPerDragon * 1.4;
    b.gold = Math.min(cap, (b.gold || 0) + def.rate * seconds);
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
    const dy = (b.y - y) * 0.72; // squash vertically, the camera looks down
    if (Math.hypot(dx, dy) < (br + r) * 0.82) return true;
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
  const problem = placementProblem(state, type, x, y);
  if (problem) return { error: problem };
  if (state.gold < def.cost) return { error: 'Not enough embers' };
  state.gold -= def.cost;
  const b = { uid: nextUid(), type, x, y, gold: 0 };
  state.buildings.push(b);
  assignHomes(state);
  return { building: b };
}

export function moveBuilding(state, uid, x, y) {
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) return 'Missing';
  const problem = placementProblem(state, b.type, x, y, uid);
  if (problem) return problem;
  b.x = x;
  b.y = y;
  return null;
}

export function removeBuilding(state, uid) {
  const i = state.buildings.findIndex((o) => o.uid === uid);
  if (i === -1) return 0;
  const b = state.buildings[i];
  const def = BUILDINGS[b.type];
  if (def.unique) return -1; // hatchery stays
  const refund = Math.round((def.cost || 0) * CONFIG.refundPct);
  state.gold += refund;
  state.buildings.splice(i, 1);
  for (const d of state.dragons) {
    if (d.home === uid) d.home = null;
  }
  assignHomes(state);
  return refund;
}

// Dragons live in a habitat that matches one of their elements, up to its
// capacity. Everyone else waits by the hatchery.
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
    const target = fit ?? state.buildings.find((b) => b.type === 'nest') ?? state.buildings[0];
    if (!target) continue;
    d.home = target.uid;
    if (fit) {
      counts.set(fit.uid, (counts.get(fit.uid) || 0) + 1);
      const spot = randomSpotNear(fit.x, fit.y + 40, 42);
      d.x = Math.round(spot.x);
      d.y = Math.round(spot.y);
    }
  }
}

export function habitatLoad(state, uid) {
  return state.dragons.filter((d) => d.home === uid).length;
}

// ------------------------------------------------------------------ breeding
export function elementsOf(speciesId) {
  return SPECIES[speciesId]?.elements ?? [];
}

export function breedPreview(aId, bId) {
  if (!aId || !bId) return [];
  const pool = [];
  const push = (species, weight) => {
    const found = pool.find((p) => p.species === species);
    if (found) found.weight += weight;
    else pool.push({ species, weight });
  };
  push(aId, CONFIG.commonWeight);
  if (bId !== aId) push(bId, CONFIG.commonWeight);

  const key = [...new Set([...elementsOf(aId), ...elementsOf(bId)])].sort().join('+');
  for (const r of BREEDING_RULES[key] ?? []) push(r, CONFIG.rareWeight);

  const total = pool.reduce((s, p) => s + p.weight, 0);
  return pool
    .map((p) => ({ species: p.species, chance: p.weight / total }))
    .sort((x, y) => y.chance - x.chance);
}

export function startBreed(state, aId, bId) {
  const preview = breedPreview(aId, bId);
  if (!preview.length) return null;
  if (state.pending.length >= 3) return { error: 'The nest is full' };

  let roll = Math.random();
  let chosen = preview[preview.length - 1].species;
  for (const p of preview) {
    if (roll <= p.chance) { chosen = p.species; break; }
    roll -= p.chance;
  }

  // Nobody should grind the same pair forever without meeting someone new.
  if (state.codex[chosen] && state.pity + 1 >= CONFIG.pityBreeds) {
    const unseen = preview.filter((p) => !state.codex[p.species]);
    if (unseen.length) chosen = unseen[Math.floor(Math.random() * unseen.length)].species;
  }
  state.pity = state.codex[chosen] ? state.pity + 1 : 0;

  const egg = {
    uid: nextUid(),
    species: chosen,
    readyAt: Date.now() + CONFIG.breedSeconds * 1000,
    parents: [aId, bId],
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

  const nest = state.buildings.find((b) => b.type === 'nest') ?? state.buildings[0];
  const spot = randomSpotNear(nest?.x ?? 600, (nest?.y ?? 900) + 130, 100);
  const dragon = {
    uid: nextUid(), species: egg.species, level: 1, gold: 0,
    x: spot.x, y: spot.y, home: nest?.uid ?? null,
  };
  state.dragons.push(dragon);
  assignHomes(state);
  return { dragon, species: egg.species, isNew };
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
