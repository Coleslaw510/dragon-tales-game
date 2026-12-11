// Dragon Tales — state, persistence, economy, farms, breeding. No DOM in here.

import {
  SPECIES, BUILDINGS, CROPS, CONFIG, GRID, STARTERS, BUILD_BOUNDS,
} from './data.js';

const SAVE_KEY = 'dragontales.save.v4';
let uidCounter = 1;
const nextUid = () => `o${uidCounter++}`;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const snapX = (x) => Math.round(x / GRID.x) * GRID.x;
export const snapY = (y) => Math.round(y / GRID.y) * GRID.y;
export const snap = (x, y) => ({ x: snapX(x), y: snapY(y) });

export function newGame() {
  const nest = { uid: nextUid(), type: 'nest', x: 800, y: 1190 };
  return {
    v: 4,
    gold: CONFIG.startGold,
    food: 0,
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
    const merged = { ...newGame(), ...s, tutorial: { ...newGame().tutorial, ...(s.tutorial || {}) } };
    for (const d of merged.dragons) {
      d.level = d.level || 1;
      d.xp = d.xp || 0;
      d.slot = Number.isInteger(d.slot) ? d.slot : null;
      delete d.x;
      delete d.y;
    }
    for (const b of merged.buildings) delete b.gold;
    return merged;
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

// ------------------------------------------------------------------ dragons
export const levelRate = (d) => 1 + CONFIG.levelRateStep * ((d.level || 1) - 1);
export const levelCap = (d) => 1 + CONFIG.levelCapStep * ((d.level || 1) - 1);

export function goldRate(d) {
  return (SPECIES[d.species]?.rate ?? 1) * CONFIG.goldPerSecondPerRate * levelRate(d);
}

export function goldCap(d) {
  return CONFIG.goldCapPerDragon * levelCap(d);
}

// The coin bubble only shows once a dragon is at least half full.
export const isCollectable = (d) => (d.gold || 0) >= goldCap(d) * 0.5;

export function xpNeed(level) {
  return CONFIG.xpBase + (level - 1) * CONFIG.xpStep;
}

// Dragons only earn while they are actually living somewhere.
export function tick(state, now = Date.now()) {
  const seconds = Math.min((now - (state.lastTick || now)) / 1000, 8 * 3600);
  state.lastTick = now;
  for (const d of state.dragons) {
    if (!d.home) continue;
    d.gold = Math.min(goldCap(d), (d.gold || 0) + goldRate(d) * seconds);
  }
}

export function collectFrom(state, d) {
  const amount = Math.floor(d.gold || 0);
  if (amount <= 0) return 0;
  d.gold -= amount;
  state.gold += amount;
  return amount;
}

export function collectAll(state) {
  let total = 0;
  for (const d of state.dragons) if (isCollectable(d)) total += collectFrom(state, d);
  return total;
}

export function pendingTotal(state) {
  let t = 0;
  for (const d of state.dragons) if (isCollectable(d)) t += Math.floor(d.gold);
  return t;
}

// ------------------------------------------------------------------ feeding
export function feedDragon(state, uid) {
  const d = state.dragons.find((x) => x.uid === uid);
  if (!d) return { error: 'No such dragon' };
  if (d.level >= CONFIG.maxLevel) return { error: 'Already at the top level' };
  if (state.food < CONFIG.feedFood) return { error: `Need ${CONFIG.feedFood} food` };
  state.food -= CONFIG.feedFood;
  d.xp = (d.xp || 0) + CONFIG.feedXp;
  let leveled = 0;
  while (d.level < CONFIG.maxLevel && d.xp >= xpNeed(d.level)) {
    d.xp -= xpNeed(d.level);
    d.level += 1;
    leveled += 1;
  }
  if (d.level >= CONFIG.maxLevel) d.xp = 0;
  return { dragon: d, leveled };
}

// ------------------------------------------------------------------ farms
export function plantCrop(state, farmUid, cropId) {
  const b = state.buildings.find((o) => o.uid === farmUid);
  const crop = CROPS[cropId];
  if (!b || !BUILDINGS[b.type]?.farm) return { error: 'No farm here' };
  if (!crop) return { error: 'Unknown crop' };
  if (b.crop) return { error: 'Something is already growing' };
  if (state.gold < crop.cost) return { error: 'Not enough gold' };
  state.gold -= crop.cost;
  b.crop = { id: cropId, readyAt: Date.now() + crop.seconds * 1000 };
  return { farm: b };
}

export const cropReady = (b, now = Date.now()) => !!b.crop && now >= b.crop.readyAt;
export const cropSecondsLeft = (b, now = Date.now()) => (b.crop
  ? Math.max(0, Math.ceil((b.crop.readyAt - now) / 1000)) : 0);

export function harvest(state, farmUid) {
  const b = state.buildings.find((o) => o.uid === farmUid);
  if (!b || !b.crop) return { error: 'Nothing growing' };
  if (!cropReady(b)) return { error: 'Not ripe yet' };
  const crop = CROPS[b.crop.id];
  state.food += crop.food;
  b.crop = null;
  return { food: crop.food, crop };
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
  if (state.gold < def.cost) return { error: 'Not enough gold' };
  state.gold -= def.cost;
  const b = { uid: nextUid(), type, x: p.x, y: p.y };
  if (def.farm) b.crop = null;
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
  for (const d of state.dragons) if (d.home === uid) { d.home = null; d.slot = null; }
  assignHomes(state);
  return refund;
}

// ------------------------------------------------------------------ homes
const isHabitat = (b) => !!b && !!BUILDINGS[b.type]?.element;

export function habitatOf(state, uid) {
  return state.buildings.find((b) => b.uid === uid && isHabitat(b)) || null;
}

export function habitatLoad(state, uid) {
  return state.dragons.filter((d) => d.home === uid).length;
}

export function habitatFits(b, speciesId) {
  const def = BUILDINGS[b.type];
  if (!def?.element) return false;
  return (SPECIES[speciesId]?.elements ?? []).includes(def.element);
}

// Every habitat this species could live in, with its free slots.
export function compatibleHabitats(state, speciesId) {
  return state.buildings
    .filter((b) => habitatFits(b, speciesId))
    .map((b) => {
      const cap = BUILDINGS[b.type].cap || 0;
      const used = habitatLoad(state, b.uid);
      return { building: b, cap, used, free: cap - used, def: BUILDINGS[b.type] };
    });
}

function freeSlot(state, habitatUid, cap) {
  const taken = new Set(state.dragons.filter((d) => d.home === habitatUid).map((d) => d.slot));
  for (let i = 0; i < cap; i += 1) if (!taken.has(i)) return i;
  return null;
}

// Dragons live in a habitat or nowhere. They never roam the island.
export function assignHomes(state) {
  for (const d of state.dragons) {
    const cur = habitatOf(state, d.home);
    if (cur) {
      const cap = BUILDINGS[cur.type].cap || 0;
      if (d.slot == null || d.slot >= cap
        || state.dragons.some((o) => o !== d && o.home === d.home && o.slot === d.slot)) {
        d.slot = freeSlot(state, d.home, cap);
      }
      if (d.slot != null) continue;
    }
    d.home = null;
    d.slot = null;
    const fit = state.buildings.find((b) => isHabitat(b)
      && habitatFits(b, d.species)
      && habitatLoad(state, b.uid) < (BUILDINGS[b.type].cap || 0));
    if (!fit) continue;
    d.home = fit.uid;
    d.slot = freeSlot(state, fit.uid, BUILDINGS[fit.type].cap || 0);
  }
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
  if (state.pending.length >= 3) return { error: 'The hatchery is full' };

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
  if (state.gold < CONFIG.eggCost) return { error: 'Not enough gold' };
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

// `homeUid` is the habitat the player picked. Without one the dragon waits in
// the hatchery until a fitting habitat has room.
export function hatch(state, eggUid, homeUid = null) {
  const i = state.pending.findIndex((e) => e.uid === eggUid);
  if (i === -1) return null;
  const egg = state.pending[i];
  if (!eggReady(egg)) return null;
  state.pending.splice(i, 1);

  const isNew = !state.codex[egg.species];
  state.codex[egg.species] = true;
  state.hatched += 1;
  if (isNew) state.pity = 0;

  const dragon = {
    uid: nextUid(), species: egg.species, level: 1, xp: 0, gold: 0, home: null, slot: null,
  };
  state.dragons.push(dragon);

  if (homeUid) {
    const hab = habitatOf(state, homeUid);
    const cap = hab ? (BUILDINGS[hab.type].cap || 0) : 0;
    if (hab && habitatFits(hab, egg.species) && habitatLoad(state, hab.uid) < cap) {
      dragon.home = hab.uid;
      dragon.slot = freeSlot(state, hab.uid, cap);
    }
  }
  assignHomes(state);
  return { dragon, species: egg.species, isNew, housed: !!dragon.home };
}

export function moveDragon(state, dragonUid, homeUid) {
  const d = state.dragons.find((x) => x.uid === dragonUid);
  const hab = habitatOf(state, homeUid);
  if (!d || !hab) return { error: 'No such habitat' };
  if (!habitatFits(hab, d.species)) return { error: 'That habitat does not match' };
  const cap = BUILDINGS[hab.type].cap || 0;
  if (habitatLoad(state, hab.uid) >= cap) return { error: 'That habitat is full' };
  d.home = hab.uid;
  d.slot = freeSlot(state, hab.uid, cap);
  return { dragon: d };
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
