// Dragon Tales — state, persistence, economy, farms, islands, breeding. No DOM.

import {
  SPECIES, BUILDINGS, CROPS, CONFIG, GRID, STARTERS, BUILD_BOUNDS, ISLANDS,
  ISLAND_W, TREE, RARITY, boundsFor,
  PLAYER, BREED_SECONDS, HATCH_SECONDS, gemCost,
} from './data.js';

export const HATCHERY_SLOTS = 4;

const SAVE_KEY = 'dragontales.save.v5';
const ART_VERSION = 3;
// Islands used to sit 600px of sky apart; they now overlap slightly.
const LEGACY_ISLAND_STRIDE = ISLAND_W + 600;
let uidCounter = 1;
const nextUid = () => `o${uidCounter++}`;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (a, b) => a + Math.random() * (b - a);

export const snapX = (x) => Math.round(x / GRID.x) * GRID.x;
export const snapY = (y) => Math.round(y / GRID.y) * GRID.y;
export const snap = (x, y) => ({ x: snapX(x), y: snapY(y) });

// ------------------------------------------------------------------ islands
export function islandAt(x) {
  // The plates overlap by a small cross-fade, so each island owns the band up
  // to the next island rather than the full plate width.
  for (let i = 0; i < ISLANDS.length; i += 1) {
    const is = ISLANDS[i];
    const end = i < ISLANDS.length - 1 ? ISLANDS[i + 1].x : is.x + ISLAND_W;
    if (x >= is.x && x < end) return is;
  }
  return null;
}

export function islandById(id) {
  return ISLANDS.find((i) => i.id === id) || null;
}

export function treesOnIsland(state, islandId) {
  return state.trees.filter((t) => t.island === islandId);
}

// Trees grow on the grassy part of a wild island, loosely gridded so a cleared
// patch actually opens something up.
function makeTrees(island) {
  const islandId = island.id;
  const out = [];
  const cols = 5;
  const rows = Math.ceil(CONFIG.treesPerWildIsland / cols);
  const b = boundsFor(island);
  const top = b.y1 + 30;
  const bottom = b.y2 - 60;
  const spanX = b.x2 - b.x1;
  const spanY = bottom - top;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (out.length >= CONFIG.treesPerWildIsland) break;
      const x = island.x + b.x1 + 60 + (spanX - 120) * ((c + 0.5) / cols) + rand(-45, 45);
      const y = top + spanY * ((r + 0.5) / rows) + rand(-40, 40);
      out.push({
        uid: nextUid(), island: islandId, x: Math.round(x), y: Math.round(y),
        s: +(0.82 + Math.random() * 0.36).toFixed(2),
      });
    }
  }
  return out;
}

export function newGame() {
  const home = ISLANDS[0];
  const nest = { uid: nextUid(), type: 'nest', x: home.x + 800, y: 1190 };
  const trees = ISLANDS.filter((i) => i.wild).flatMap((i) => makeTrees(i));
  return {
    v: 5,
    gold: CONFIG.startGold,
    food: 0,
    gems: PLAYER.startGems,
    player: { level: 1, xp: 0 },
    battles: { wins: 0, losses: 0 },
    buildings: [nest],
    trees,
    dragons: [],
    pending: [],
    codex: {},
    pity: 0,
    hatched: 0,
    cleared: 0,
    lastTick: Date.now(),
    artV: ART_VERSION,
    tutorial: { collected: false, built: false, bred: false },
  };
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return newGame();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.dragons) || !Array.isArray(s.buildings)) return newGame();
    for (const o of [...s.dragons, ...s.buildings, ...(s.pending || []), ...(s.trees || [])]) {
      const n = Number(String(o.uid).replace('o', ''));
      if (Number.isFinite(n) && n >= uidCounter) uidCounter = n + 1;
    }
    const base = newGame();
    const merged = { ...base, ...s, tutorial: { ...base.tutorial, ...(s.tutorial || {}) } };
    // v3 added player levels and gems. Older saves get the testing pile too.
    if (!merged.player || typeof merged.player.level !== 'number') merged.player = { level: 1, xp: 0 };
    if (typeof merged.gems !== 'number') merged.gems = PLAYER.startGems;
    if (!merged.battles) merged.battles = { wins: 0, losses: 0 };
    if (!Array.isArray(merged.pending)) merged.pending = [];
    for (const b of merged.buildings) {
      if (BUILDINGS[b.type]?.breed && b.breed === undefined) b.breed = null;
    }
    if (!Array.isArray(merged.trees)) merged.trees = newGame().trees;
    for (const d of merged.dragons) {
      d.level = d.level || 1;
      d.xp = d.xp || 0;
      d.slot = Number.isInteger(d.slot) ? d.slot : null;
      delete d.x;
      delete d.y;
    }
    for (const b of merged.buildings) {
      if (BUILDINGS[b.type]?.element && typeof b.gold !== 'number') b.gold = 0;
      if (BUILDINGS[b.type]?.farm && b.crop === undefined) b.crop = null;
    }
    // v2.1 moved the wild islands onto their own jungle plate. Regrow the trees
    // on any wild island nobody has built on yet; leave built ones alone.
    if (merged.artV !== ART_VERSION) {
      if (!(merged.artV >= 2)) {
        const built = new Set(merged.buildings
          .map((b) => islandAt(b.x))
          .filter((is) => is && is.wild)
          .map((is) => is.id));
        merged.trees = merged.trees.filter((t) => built.has(t.island));
        for (const is of ISLANDS) {
          if (is.wild && !built.has(is.id)) merged.trees.push(...makeTrees(is));
        }
      }
      // v2.2 closed the sky gaps between islands, so everything saved against
      // the old spacing slides over to its island's new home.
      if (!(merged.artV >= 3)) {
        const shift = (x) => {
          const i = Math.min(ISLANDS.length - 1, Math.max(0, Math.floor(x / LEGACY_ISLAND_STRIDE)));
          return x + ISLANDS[i].x - i * LEGACY_ISLAND_STRIDE;
        };
        for (const b of merged.buildings) b.x = shift(b.x);
        for (const t of merged.trees) t.x = shift(t.x);
      }
      merged.artV = ART_VERSION;
    }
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

// ------------------------------------------------------------------ player level
export const playerXpNeed = (level) => PLAYER.xpNeed(level);
export const playerLevel = (state) => state.player?.level || 1;
export const playerProgress = (state) => {
  const level = playerLevel(state);
  const need = playerXpNeed(level);
  return { level, xp: state.player?.xp || 0, need, maxed: level >= PLAYER.maxLevel };
};

export const meetsLevel = (state, level) => playerLevel(state) >= (level || 1);
export const gateText = (level) => `Reach level ${level}`;

// Returns how many levels were gained so the UI can celebrate.
export function addPlayerXp(state, amount) {
  if (!state.player) state.player = { level: 1, xp: 0 };
  if (!amount || amount < 0) return 0;
  state.player.xp += amount;
  let gained = 0;
  while (state.player.level < PLAYER.maxLevel && state.player.xp >= playerXpNeed(state.player.level)) {
    state.player.xp -= playerXpNeed(state.player.level);
    state.player.level += 1;
    gained += 1;
  }
  if (state.player.level >= PLAYER.maxLevel) state.player.xp = 0;
  return gained;
}

// ------------------------------------------------------------------ dragons
export const levelRate = (d) => 1 + CONFIG.levelRateStep * ((d.level || 1) - 1);

export function goldRate(d) {
  return (SPECIES[d.species]?.rate ?? 1) * CONFIG.goldPerSecondPerRate * levelRate(d);
}

// Gold lives in the habitat, so the cap scales with who is inside.
export function habitatCap(state, hab) {
  if (!hab) return 0;
  const residents = state.dragons.filter((d) => d.home === hab.uid);
  const levels = residents.reduce((n, d) => n + (d.level || 1), 0);
  return CONFIG.habitatGoldCap + levels * CONFIG.habitatGoldCapPerLevel;
}

export const isHabitatCollectable = (state, hab) => !!hab
  && (hab.gold || 0) >= habitatCap(state, hab) * 0.5;

export function xpNeed(level) {
  return CONFIG.xpBase + (level - 1) * CONFIG.xpStep;
}

// Dragons earn only while housed, and their gold pools in the habitat.
export function tick(state, now = Date.now()) {
  collectFinishedBreeds(state, now);
  const seconds = Math.min((now - (state.lastTick || now)) / 1000, 8 * 3600);
  state.lastTick = now;
  for (const b of state.buildings) {
    if (!BUILDINGS[b.type]?.element) continue;
    const residents = state.dragons.filter((d) => d.home === b.uid);
    if (!residents.length) continue;
    const rate = residents.reduce((sum, d) => sum + goldRate(d), 0);
    b.gold = Math.min(habitatCap(state, b), (b.gold || 0) + rate * seconds);
  }
}

export function collectHabitat(state, uid) {
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b || !BUILDINGS[b.type]?.element) return 0;
  const amount = Math.floor(b.gold || 0);
  if (amount <= 0) return 0;
  b.gold -= amount;
  state.gold += amount;
  addPlayerXp(state, Math.max(1, Math.round(amount / PLAYER.xp.perGold)));
  return amount;
}

export function collectAll(state) {
  let total = 0;
  for (const b of state.buildings) {
    if (BUILDINGS[b.type]?.element && isHabitatCollectable(state, b)) {
      total += collectHabitat(state, b.uid);
    }
  }
  return total;
}

export function pendingTotal(state) {
  let t = 0;
  for (const b of state.buildings) {
    if (BUILDINGS[b.type]?.element && isHabitatCollectable(state, b)) t += Math.floor(b.gold || 0);
  }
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
  const playerLevels = addPlayerXp(state, PLAYER.xp.feed);
  return { dragon: d, leveled, playerLevels };
}

// ------------------------------------------------------------------ farms
export function plantCrop(state, farmUid, cropId) {
  const b = state.buildings.find((o) => o.uid === farmUid);
  const crop = CROPS[cropId];
  if (!b || !BUILDINGS[b.type]?.farm) return { error: 'No farm here' };
  if (!crop) return { error: 'Unknown crop' };
  if (!meetsLevel(state, crop.unlock)) return { error: gateText(crop.unlock), locked: crop.unlock };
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
  const playerLevels = addPlayerXp(state, PLAYER.xp.harvest);
  return { food: crop.food, crop, playerLevels };
}

// ------------------------------------------------------------------ trees
export function clearTree(state, treeUid) {
  const i = state.trees.findIndex((t) => t.uid === treeUid);
  if (i === -1) return { error: 'No such tree' };
  if (state.gold < TREE.cost) return { error: `Need ${TREE.cost} gold` };
  state.gold -= TREE.cost;
  const [tree] = state.trees.splice(i, 1);
  state.cleared = (state.cleared || 0) + 1;
  const playerLevels = addPlayerXp(state, PLAYER.xp.clear);
  return { tree, playerLevels };
}

function treeBlocking(state, x, y, r) {
  return state.trees.some((t) => {
    if (Math.abs(t.x - x) > 260) return false;
    const dx = t.x - x;
    const dy = (t.y - y) * 0.72;
    return Math.hypot(dx, dy) < (TREE.r + r) * 0.78;
  });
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
  const island = islandAt(x);
  if (!island) return false;
  const b = boundsFor(island);
  const lx = x - island.x;
  return lx >= b.x1 && lx <= b.x2 && y >= b.y1 && y <= b.y2;
}

export function placementProblem(state, type, x, y, ignoreUid = null) {
  const def = BUILDINGS[type];
  if (!def) return 'Unknown building';
  if (!inBounds(x, y)) return 'Build on the grass';
  if (treeBlocking(state, x, y, def.r)) return 'Clear the trees first';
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
  if (!meetsLevel(state, def.unlock)) return { error: gateText(def.unlock), locked: def.unlock };
  const problem = placementProblem(state, type, p.x, p.y);
  if (problem) return { error: problem };
  if (state.gold < def.cost) return { error: 'Not enough gold' };
  state.gold -= def.cost;
  const b = { uid: nextUid(), type, x: p.x, y: p.y };
  if (def.farm) b.crop = null;
  if (def.breed) b.breed = null;
  if (def.element) b.gold = 0;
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

// Odds come from rarity, so a pair usually gives its Rare dragon and only
// occasionally the Epic or Legendary one.
export function breedPreview(aId, bId) {
  if (!aId || !bId) return [];
  const union = [...elementsOf(aId), ...elementsOf(bId)];
  const ids = speciesForElements(union);
  if (!ids.length) return [];
  const weights = ids.map((id) => RARITY[SPECIES[id].rarity]?.weight ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  return ids.map((species, i) => ({ species, chance: weights[i] / total }));
}

export function breedUnion(aId, bId) {
  return [...new Set([...elementsOf(aId), ...elementsOf(bId)])];
}

export const breedRarity = (species) => SPECIES[species]?.rarity || 'Common';

export function breedingCave(state) {
  return state.buildings.find((b) => BUILDINGS[b.type]?.breed) || null;
}

export const breedDone = (cave, now = Date.now()) => !!cave?.breed && now >= cave.breed.readyAt;
export const breedSecondsLeft = (cave, now = Date.now()) => (cave?.breed
  ? Math.max(0, Math.ceil((cave.breed.readyAt - now) / 1000)) : 0);

export function startBreed(state, aId, bId) {
  const cave = breedingCave(state);
  if (!cave) return { error: 'Build a Breeding Cave first' };
  if (cave.breed) return { error: 'The cave is already busy' };
  const preview = breedPreview(aId, bId);
  if (!preview.length) return { error: 'No dragon combines those elements yet' };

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

  const rarity = breedRarity(chosen);
  cave.breed = {
    a: aId, b: bId, species: chosen, rarity,
    startedAt: Date.now(), readyAt: Date.now() + (BREED_SECONDS[rarity] ?? 60) * 1000,
  };
  const playerLevels = addPlayerXp(state, PLAYER.xp.breed);
  return { breed: cave.breed, playerLevels };
}

// The egg lands in the hatchery queue and then spends its own time hatching.
export function collectBreeding(state, caveUid = null) {
  const cave = caveUid
    ? state.buildings.find((b) => b.uid === caveUid)
    : breedingCave(state);
  if (!cave || !cave.breed) return { error: 'Nothing breeding' };
  if (!breedDone(cave)) return { error: 'Not ready yet' };
  if (state.pending.length >= HATCHERY_SLOTS) return { error: 'The hatchery is full' };
  const { species, a, b, rarity } = cave.breed;
  cave.breed = null;
  const egg = {
    uid: nextUid(), species, parents: [a, b], rarity, bred: true,
    readyAt: Date.now() + (HATCH_SECONDS[rarity] ?? 45) * 1000,
  };
  state.pending.push(egg);
  return { egg };
}

// Called every tick so a finished egg slides into the hatchery on its own.
export function collectFinishedBreeds(state, now = Date.now()) {
  const cave = breedingCave(state);
  if (!cave || !breedDone(cave, now)) return null;
  if (state.pending.length >= HATCHERY_SLOTS) return null;
  const r = collectBreeding(state, cave.uid);
  return r.egg || null;
}

export function hatchSecondsFor(species) {
  return HATCH_SECONDS[breedRarity(species)] ?? 45;
}

// ------------------------------------------------------------------ gems
// One gem per remaining minute, minimum one. Covers eggs, breeding and crops.
export function speedUp(state, kind, uid) {
  const now = Date.now();
  let seconds = 0;
  let apply = null;
  if (kind === 'egg') {
    const egg = state.pending.find((e) => e.uid === uid);
    if (!egg) return { error: 'No such egg' };
    seconds = eggSecondsLeft(egg, now);
    apply = () => { egg.readyAt = now; };
  } else if (kind === 'breed') {
    const cave = state.buildings.find((b) => b.uid === uid);
    if (!cave?.breed) return { error: 'Nothing breeding' };
    seconds = breedSecondsLeft(cave, now);
    apply = () => { cave.breed.readyAt = now; };
  } else if (kind === 'crop') {
    const farm = state.buildings.find((b) => b.uid === uid);
    if (!farm?.crop) return { error: 'Nothing growing' };
    seconds = cropSecondsLeft(farm, now);
    apply = () => { farm.crop.readyAt = now; };
  } else {
    return { error: 'Nothing to speed up' };
  }
  if (seconds <= 0) return { error: 'Already finished' };
  const cost = gemCost(seconds);
  if (state.gems < cost) return { error: `Need ${cost} gems` };
  state.gems -= cost;
  apply();
  return { cost, seconds };
}

// ------------------------------------------------------------------ eggs
export function buyEgg(state, speciesId) {
  const def = SPECIES[speciesId];
  if (!def) return { error: 'Unknown egg' };
  if (def.elements.length !== 1) return { error: 'Only base eggs are for sale' };
  if (!meetsLevel(state, def.unlock)) return { error: gateText(def.unlock), locked: def.unlock };
  if (state.pending.length >= HATCHERY_SLOTS) return { error: 'The hatchery is full' };
  if (state.gold < def.eggCost) return { error: 'Not enough gold' };
  state.gold -= def.eggCost;
  const egg = {
    uid: nextUid(), species: speciesId, rarity: def.rarity, bought: true,
    readyAt: Date.now() + hatchSecondsFor(speciesId) * 1000,
  };
  state.pending.push(egg);
  return { egg };
}

export const eggReady = (egg, now = Date.now()) => now >= egg.readyAt;
export const eggSecondsLeft = (egg, now = Date.now()) => Math.max(0, Math.ceil((egg.readyAt - now) / 1000));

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
    uid: nextUid(), species: egg.species, level: 1, xp: 0, home: null, slot: null,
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
  const playerLevels = addPlayerXp(state, PLAYER.xp.hatch);
  return { dragon, species: egg.species, isNew, housed: !!dragon.home, playerLevels };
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

export { STARTERS, ISLANDS, TREE };
