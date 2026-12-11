// Dragon Tales — DOM rendering and touch interaction.

import {
  SPECIES, BUILDINGS, CROPS, ELEMENTS, ELEMENT_ORDER, ELEMENT_ICON, CONFIG,
  ISLANDS, ISLAND_W, BUILD_BOUNDS, TREE, RARITY, GRID, boundsFor,
  PLAYER, BATTLE, gemCost, HATCH_SECONDS, BREED_SECONDS,
} from './data.js';
import {
  collectHabitat, collectAll, pendingTotal, addBuilding, moveBuilding, removeBuilding,
  breedPreview, breedUnion, startBreed, hatch, eggReady, eggSecondsLeft, codexCount,
  totalSpecies, placementProblem, buyEgg, habitatLoad, compatibleHabitats,
  waitingCount, snapX, snapY, isHabitatCollectable, habitatCap, goldRate, feedDragon,
  xpNeed, plantCrop, harvest, cropReady, cropSecondsLeft, moveDragon, habitatOf,
  clearTree, islandAt, islandById, treesOnIsland,
  playerProgress, playerXpNeed, meetsLevel, gateText, breedingCave, breedDone,
  breedSecondsLeft, collectBreeding, speedUp, HATCHERY_SLOTS, hatchSecondsFor,
} from './state.js';
import {
  battleGate, eligibleDragons, makeBattle, useMove, settleBattle, active,
  moveAvailable, effectiveness, dragonHp,
} from './battle.js';
import {
  camera, screenToWorld, setPanLocked, centerOn,
} from './world.js';
import { art } from './art.js';

const $ = (sel) => document.querySelector(sel);
const el = {};

let state = null;
let hooks = {};
const nodes = new Map(); // uid -> element
let selectedUid = null;
let selA = null;
let selB = null;
let codexFilter = 'all';
let codexRarity = 'all';
let codexOwned = 'all';
let battle = null;
let battleTeam = new Set();
let lastKeeperLevel = null;

const BUILD = 'v3.1';
const fmt = (n) => Math.floor(n).toLocaleString('en-US');

// Nothing in a gesture or a timer is allowed to take the whole app down: every
// entry point is wrapped, and anything thrown is reported to main.js, which puts
// a recoverable banner on screen instead of dying silently.
export const errors = [];
export function reportError(where, err) {
  const message = err && err.message ? err.message : String(err);
  errors.push({ where, message, at: Date.now() });
  if (errors.length > 30) errors.shift();
  // eslint-disable-next-line no-console
  console.error(`[dragon-tales] ${where}:`, err);
  window.dispatchEvent(new CustomEvent('dt-error', { detail: { where, message } }));
}
const safe = (where, fn) => (...args) => {
  try {
    return fn(...args);
  } catch (err) {
    reportError(where, err);
    return undefined;
  }
};

// "45s", "3m 20s", "1h 5m"
function timeText(sec) {
  const s2 = Math.max(0, Math.ceil(sec));
  if (s2 < 60) return `${s2}s`;
  const m = Math.floor(s2 / 60);
  if (m < 60) return `${m}m${s2 % 60 ? ` ${s2 % 60}s` : ''}`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60 ? ` ${m % 60}m` : ''}`;
}

const gemPill = (kind, uid, seconds) => `<button class="gem-skip" data-speed="${kind}" data-uid="${uid}"
  ${seconds > 0 ? '' : 'disabled'}><span class="gem-icon"></span>${seconds > 0 ? gemCost(seconds) : 0}</button>`;

const lockTag = (level) => `<span class="lock-tag">Level ${level}</span>`;
const PLACEHOLDER = 'art/build/dragon-placeholder.png';

// ------------------------------------------------------------------ helpers
function elIcon(name) {
  const stroke = name === 'air' || name === 'light' || name === 'ice';
  const attrs = stroke
    ? 'fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'
    : 'fill="#fff"';
  return `<svg viewBox="0 0 24 24" ${attrs}><path d="${ELEMENT_ICON[name]}"/></svg>`;
}

function badge(name) {
  const e = ELEMENTS[name];
  return `<span class="cc-el" style="background:${e.color};border-color:${e.deep}">${elIcon(name)}</span>`;
}

function rarityTag(rarity) {
  const r = RARITY[rarity];
  return `<span class="rarity-tag" style="background:${r.color};border-color:${r.deep}">${r.label}</span>`;
}

// Art-less species get a tinted placeholder instead of a 404.
function dragonImg(def, cls = '', lazy = false) {
  const extra = lazy ? ' loading="lazy" decoding="async"' : '';
  if (def.sprite) return `<img class="${cls}" src="${def.sprite}" alt=""${extra}>`;
  const hue = ELEMENTS[def.elements[0]].hue;
  return `<img class="${cls} is-tinted" src="${PLACEHOLDER}"${extra}
    style="filter:sepia(1) saturate(2.4) hue-rotate(${hue}deg) brightness(1.04)" alt="">`;
}

function eggImg(def) {
  return `<img src="${def.egg}" alt="" style="filter:${def.eggTint || 'none'}">`;
}

// ------------------------------------------------------------------ setup
export function initUI(theState, theHooks) {
  state = theState;
  hooks = theHooks;
  el.objects = $('#objects');
  el.islands = $('#islands');
  el.gold = $('#gold-value');
  el.food = $('#food-value');
  el.eggs = $('#egg-value');
  el.gems = $('#gem-value');
  el.lvlBadge = $('#lvl-badge');
  el.lvlNum = $('#lvl-num');
  el.lvlRing = $('#lvl-ring');
  el.infoPop = $('#info-pop');
  el.caveStatus = $('#cave-status');
  el.codexFilter2 = $('#codex-filter2');
  el.codexFilter3 = $('#codex-filter3');
  el.battlePick = $('#battle-pick');
  el.battleHint = $('#battle-hint');
  el.battleRecord = $('#battle-record');
  el.battleFoes = $('#battle-foes');
  el.battleTeamEl = $('#battle-team');
  el.battleLog = $('#battle-log');
  el.battleMoves = $('#battle-moves');
  el.battleDot = $('#battle-dot');
  el.goldCounter = $('#gold-counter');
  el.collectAll = $('#btn-collect-all');
  el.collectAllAmount = $('#collect-all-amount');
  el.buildDot = $('#build-dot');
  el.objCard = $('#obj-card');
  el.dock = $('#dock');
  el.islandBar = $('#island-bar');
  el.sheet = $('#sheet');
  el.sheetTitle = $('#sheet-title');
  el.sheetList = $('#sheet-list');
  el.sheetFoot = $('#sheet-foot');
  el.modal = $('#modal');
  el.toast = $('#toast');
  el.buildGrid = $('#build-grid');
  el.buildGold = $('#build-gold');
  el.buildNote = $('#build-note');

  renderIslands();
  bindDock();
  bindIslandBar();
  bindBuildScreen();
  bindBreedScreen();
  bindSheet();
  bindObjectGestures();
  bindInfo();
  bindBattle();
  bindMisc();
}

function renderIslands() {
  const home = art('terrain', 'art/build/terrain.jpg');
  const wild = art('island-plate-wild', home);
  el.islands.innerHTML = ISLANDS.map((is, i) => {
    const b = boundsFor(is);
    // Plates overlap; their facing edges cross-fade so the world reads as one
    // continuous sky. The outer edges of the world are never faded.
    const fade = `${i > 0 ? ' fade-l' : ''}${i < ISLANDS.length - 1 ? ' fade-r' : ''}`;
    return `
    <div class="island-plate${is.wild ? ' wild' : ''}${fade}" style="left:${is.x}px">
      <img src="${is.wild ? wild : home}" alt="" draggable="false">
      <div class="island-grid" style="left:${b.x1}px;top:${b.y1}px;
        width:${b.x2 - b.x1}px;height:${b.y2 - b.y1}px"></div>
    </div>`;
  }).join('');
}

// ------------------------------------------------------------------ HUD
export function renderHud() {
  el.gold.textContent = fmt(state.gold);
  if (el.food) el.food.textContent = fmt(state.food);
  if (el.gems) el.gems.textContent = fmt(state.gems || 0);
  const prog = playerProgress(state);
  if (lastKeeperLevel != null && prog.level > lastKeeperLevel) celebrateLevel(prog.level);
  lastKeeperLevel = prog.level;
  if (el.lvlNum) el.lvlNum.textContent = String(prog.level);
  if (el.lvlRing) el.lvlRing.style.setProperty('--p', String(prog.maxed ? 100 : Math.round((prog.xp / prog.need) * 100)));
  if (el.battleDot) {
    const gate = battleGate(state);
    el.battleDot.hidden = gate.ok;
    el.battleDot.classList.add('lock');
    const text = `Lv ${BATTLE.unlockLevel}`;
    if (el.battleDot.textContent !== text) el.battleDot.textContent = text;
  }
  if (el.buildGold) el.buildGold.textContent = fmt(state.gold);
  if (el.buildDot) el.buildDot.hidden = !state.dragons.some((d) => !d.home);
  el.eggs.textContent = state.pending.filter((e) => eggReady(e)).length;
  const total = pendingTotal(state);
  if (total >= 1) {
    el.collectAll.hidden = false;
    el.collectAllAmount.textContent = fmt(total);
  } else {
    el.collectAll.hidden = true;
  }
  renderIslandBar();
}

// What just opened at this level, if anything.
function celebrateLevel(level) {
  const bits = [];
  const dragons = Object.values(SPECIES).filter((d) => d.unlock === level);
  if (dragons.length) bits.push(`${dragons.length} new dragons`);
  for (const b of Object.values(BUILDINGS)) if (b.unlock === level && b.element) bits.push(b.name);
  for (const c of Object.values(CROPS)) if (c.unlock === level) bits.push(c.name);
  el.lvlBadge.classList.remove('pop');
  void el.lvlBadge.offsetWidth;
  el.lvlBadge.classList.add('pop');
  toast(`Keeper level ${level}${bits.length ? ` · ${bits.join(', ')}` : ''}`);
}

export function pulseCounter() {
  el.goldCounter.classList.remove('pulse');
  void el.goldCounter.offsetWidth;
  el.goldCounter.classList.add('pulse');
}

// ------------------------------------------------------------------ info
// Every counter in the HUD answers "what is this?" when tapped.
function infoFor(kind) {
  const prog = playerProgress(state);
  if (kind === 'gold') {
    return {
      title: 'Gold', icon: '<span class="coin-icon"></span>',
      body: 'Dragons living in a habitat fill its gold pool. Tap a habitat when a coin bubble pops up to collect it. Gold builds habitats, buys eggs and plants crops.',
      rows: [`You have ${fmt(state.gold)} gold`],
    };
  }
  if (kind === 'food') {
    return {
      title: 'Food', icon: '<span class="food-icon"></span>',
      body: 'Grown on farms. Feed it to dragons to level them up — a level 10 dragon earns gold far faster than a level 1.',
      rows: [`You have ${fmt(state.food)} food`, `A feed costs ${CONFIG.feedFood} food`],
    };
  }
  if (kind === 'gems') {
    return {
      title: 'Gems', icon: '<span class="gem-icon"></span>',
      body: 'Gems skip timers. One gem buys a minute off any egg, breeding or crop. Won from battles.',
      rows: [`You have ${fmt(state.gems || 0)} gems`],
    };
  }
  if (kind === 'eggs') {
    const ready = state.pending.filter((e) => eggReady(e)).length;
    return {
      title: 'Eggs', icon: '<span class="egg-icon"></span>',
      body: 'Eggs waiting in the hatchery. The number shows how many are ready. Tap a hatched egg to choose its habitat.',
      rows: [`${state.pending.length} of ${HATCHERY_SLOTS} spaces used`, `${ready} ready to hatch`],
    };
  }
  // level
  const nextLevel = prog.level + 1;
  const dragons = Object.values(SPECIES).filter((d) => d.unlock === nextLevel).length;
  const habs = Object.values(BUILDINGS).filter((b) => b.unlock === nextLevel && b.element).map((b) => b.name);
  const crops = Object.values(CROPS).filter((c) => c.unlock === nextLevel).map((c) => c.name);
  const next = [
    dragons ? `${dragons} new dragon${dragons > 1 ? 's' : ''}` : '',
    habs.length ? habs.join(', ') : '',
    crops.length ? crops.join(', ') : '',
  ].filter(Boolean);
  return {
    title: `Keeper level ${prog.level}`, icon: '',
    body: 'You earn keeper XP by collecting gold (1 per 10), hatching eggs, breeding, harvesting, clearing trees and winning battles. Levels unlock dragons, habitats and crops.',
    rows: [
      prog.maxed ? 'Top level reached' : `${fmt(prog.xp)} / ${fmt(prog.need)} xp to level ${nextLevel}`,
      next.length ? `Next level: ${next.join(' · ')}` : '',
    ].filter(Boolean),
  };
}

function showInfo(kind) {
  const info = infoFor(kind);
  el.infoPop.innerHTML = `
    <h3>${info.icon}${info.title}</h3>
    <p>${info.body}</p>
    ${info.rows.map((r) => `<div class="ip-row">${r}</div>`).join('')}
    <button class="ip-close">Got it</button>`;
  el.infoPop.hidden = false;
  el.toast.hidden = true;
  el.infoPop.querySelector('.ip-close').onclick = () => { el.infoPop.hidden = true; };
}

function bindInfo() {
  document.querySelectorAll('[data-info]').forEach((node) => {
    node.onclick = (e) => {
      e.stopPropagation();
      const kind = node.dataset.info;
      if (!el.infoPop.hidden && el.infoPop.dataset.kind === kind) { el.infoPop.hidden = true; return; }
      el.infoPop.dataset.kind = kind;
      showInfo(kind);
    };
  });
  document.addEventListener('pointerdown', (e) => {
    if (el.infoPop.hidden) return;
    if (e.target.closest('#info-pop') || e.target.closest('[data-info]')) return;
    el.infoPop.hidden = true;
  }, true);
}

function bindIslandBar() {
  el.islandBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-island]');
    if (!btn) return;
    const is = islandById(btn.dataset.island);
    if (!is) return;
    closeSheet();
    clearSelection();
    const b = boundsFor(is);
    // Tapping a chip always shows that whole island, so it doubles as the way
    // out of a deep zoom.
    centerOn(is.x + ISLAND_W / 2, (b.y1 + b.y2) / 2 - 40, camera.fitScale, true);
  });
}

export function renderIslandBar() {
  const center = (-camera.x + $('#viewport').clientWidth / 2) / camera.scale;
  const here = islandAt(center)?.id || 'home';
  el.islandBar.innerHTML = ISLANDS.map((is) => {
    const trees = is.wild ? treesOnIsland(state, is.id).length : 0;
    return `<button class="island-chip${is.id === here ? ' here' : ''}${is.wild ? ' wild' : ''}"
      data-island="${is.id}">
      <span>${is.name}</span>${is.wild ? `<i class="tree-count">${trees}</i>` : ''}
    </button>`;
  }).join('');
}

// ------------------------------------------------------------------ objects
// A dragon lives inside its habitat: its spot comes from the habitat and the
// slot, and the little wander animation stays within arm's reach.
function dragonSpot(d) {
  const b = state.buildings.find((o) => o.uid === d.home);
  if (!b) return null;
  const left = (d.slot ?? 0) % 2 === 0;
  return { x: b.x + (left ? -44 : 44), y: b.y - (left ? 34 : 50) };
}

function habitatBubble(b) {
  if (!isHabitatCollectable(state, b)) return null;
  return `<div class="bubble"><span class="coin-icon"></span><span class="bub-amount">${fmt(b.gold)}</span></div>`;
}

function caveBubble(b) {
  if (!b.breed) return null;
  const done = breedDone(b);
  const def = SPECIES[b.breed.species];
  return `<div class="bubble ${done ? 'ripe' : ''}">
    <img class="cs-egg" src="${def.egg}" alt="" style="filter:${def.eggTint || 'none'}">
    <span class="bub-amount">${done ? 'Egg!' : timeText(breedSecondsLeft(b))}</span></div>`;
}

function farmBubble(b) {
  if (!b.crop || !cropReady(b)) return null;
  return `<div class="bubble ripe"><span class="food-icon"></span><span class="bub-amount">+${CROPS[b.crop.id].food}</span></div>`;
}

export function renderObjects() {
  const seen = new Set();

  for (const b of state.buildings) {
    seen.add(b.uid);
    let node = nodes.get(b.uid);
    if (!node) {
      node = document.createElement('div');
      node.className = 'building';
      node.dataset.uid = b.uid;
      node.innerHTML = '<img alt="" draggable="false">';
      el.objects.appendChild(node);
      nodes.set(b.uid, node);
    }
    const def = BUILDINGS[b.type];
    if (!def) continue;             // a building type that no longer exists
    const img = node.querySelector('img');
    const src = def.sprite;
    if (img.getAttribute('src') !== src) img.src = src;
    const tint = def.tint || 'none';
    if (img.style.filter !== tint) img.style.filter = tint;
    node.style.width = `${def.w}px`;
    node.style.left = `${b.x}px`;
    node.style.top = `${b.y}px`;
    node.style.zIndex = String(Math.round(b.y));
    node.classList.toggle('is-selected', selectedUid === b.uid);
    node.classList.toggle('is-farm', !!def.farm);
    setBubble(node, def.farm ? farmBubble(b) : def.element ? habitatBubble(b) : (def.breed ? caveBubble(b) : null));
  }

  for (const t of state.trees) {
    seen.add(t.uid);
    let node = nodes.get(t.uid);
    if (!node) {
      node = document.createElement('div');
      node.className = 'tree';
      node.dataset.uid = t.uid;
      node.innerHTML = `<img src="${TREE.sprite}" alt="" draggable="false">`;
      el.objects.appendChild(node);
      nodes.set(t.uid, node);
    }
    node.style.left = `${t.x}px`;
    node.style.top = `${t.y}px`;
    node.style.width = `${Math.round(150 * (t.s || 1))}px`;
    node.style.zIndex = String(Math.round(t.y));
    node.classList.toggle('is-selected', selectedUid === t.uid);
  }

  for (const d of state.dragons) {
    const spot = dragonSpot(d);
    if (!spot) continue; // waiting for a home
    seen.add(d.uid);
    let node = nodes.get(d.uid);
    if (!node) {
      node = document.createElement('div');
      node.className = 'dragon';
      node.dataset.uid = d.uid;
      node.innerHTML = '<div class="dwander"><img alt="" draggable="false"></div>';
      const seed = Math.random();
      node.style.setProperty('--wax', `${8 + seed * 10}px`);
      node.style.setProperty('--way', `${2 + seed * 4}px`);
      node.style.setProperty('--wdur', `${6 + seed * 5}s`);
      node.style.setProperty('--wdelay', `${-seed * 6}s`);
      el.objects.appendChild(node);
      nodes.set(d.uid, node);
    }
    const def = SPECIES[d.species];
    const img = node.querySelector('img');
    const src = def.sprite || PLACEHOLDER;
    if (img.getAttribute('src') !== src) img.src = src;
    const tint = def.sprite ? 'none'
      : `sepia(1) saturate(2.4) hue-rotate(${ELEMENTS[def.elements[0]].hue}deg) brightness(1.04)`;
    if (img.style.filter !== tint) img.style.filter = tint;
    node.style.left = `${Math.round(spot.x)}px`;
    node.style.top = `${Math.round(spot.y)}px`;
    // a resident always draws in front of its own habitat
    node.style.zIndex = String(Math.round(spot.y) + 60);
    node.classList.toggle('is-selected', selectedUid === d.uid);
  }

  for (const [uid, node] of nodes) {
    if (!seen.has(uid)) {
      node.remove();
      nodes.delete(uid);
    }
  }
}

// Update coin counts in place: never rebuild the node under a finger.
function setBubble(node, html) {
  const existing = node.querySelector('.bubble');
  if (!html) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    const amount = html.match(/bub-amount">([^<]*)</)?.[1];
    const label = existing.querySelector('.bub-amount');
    if (label && amount != null && label.textContent !== amount) label.textContent = amount;
    return;
  }
  node.insertAdjacentHTML('beforeend', html);
}

export function updateBubbles() {
  if (!state) return;
  for (const b of state.buildings) {
    const node = nodes.get(b.uid);
    if (!node) continue;
    const def = BUILDINGS[b.type];
    if (!def) continue;
    if (def.element) setBubble(node, habitatBubble(b));
    else if (def.farm) setBubble(node, farmBubble(b));
    else if (def.breed) setBubble(node, caveBubble(b));
  }
  renderHud();
  tickCard();
}

// ------------------------------------------------------------------ collect
export function flyCoins(fromEl, amount) {
  if (!fromEl) return;
  const target = el.goldCounter.getBoundingClientRect();
  const src = fromEl.getBoundingClientRect();
  const count = Math.min(6, Math.max(2, Math.round(Math.log10(amount + 1) * 2)));
  for (let i = 0; i < count; i += 1) {
    const coin = document.createElement('div');
    coin.className = 'fly-coin';
    const sx = src.left + src.width / 2 + (Math.random() - 0.5) * src.width * 0.5;
    const sy = src.top + src.height * 0.4 + (Math.random() - 0.5) * 20;
    coin.style.left = `${sx - 9}px`;
    coin.style.top = `${sy - 9}px`;
    document.body.appendChild(coin);
    const dx = target.left + target.width / 2 - sx;
    const dy = target.top + target.height / 2 - sy;
    coin.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(1.25)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.2 },
    ], { duration: 620 + i * 40, easing: 'cubic-bezier(.4,0,.6,1)', delay: i * 35 })
      .onfinish = () => coin.remove();
  }
}

function floatText(screenX, screenY, text) {
  const node = document.createElement('div');
  node.textContent = text;
  node.style.cssText = `position:fixed;left:${screenX}px;top:${screenY}px;transform:translate(-50%,-50%);
    font-weight:700;font-size:19px;color:#fff;text-shadow:0 2px 0 #7a4a10,0 0 8px rgba(0,0,0,.4);
    pointer-events:none;z-index:9000;`;
  document.body.appendChild(node);
  node.animate([
    { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
    { transform: 'translate(-50%,-120%) scale(1.1)', opacity: 1, offset: 0.35 },
    { transform: 'translate(-50%,-220%) scale(1)', opacity: 0 },
  ], { duration: 900, easing: 'ease-out' }).onfinish = () => node.remove();
}

// Gold belongs to the habitat now: tapping one empties its pool.
export function collectFromHabitat(uid, openCardAfter = true) {
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) return 0;
  const node = nodes.get(uid);
  const amount = collectHabitat(state, uid);
  if (amount <= 0) {
    if (openCardAfter) selectBuilding(uid);
    return 0;
  }
  if (node) {
    node.classList.add('is-tapped');
    setTimeout(() => node.classList.remove('is-tapped'), 460);
    const r = node.getBoundingClientRect();
    floatText(r.left + r.width / 2, r.top + r.height * 0.35, `+${fmt(amount)}`);
    flyCoins(node, amount);
  }
  state.tutorial.collected = true;
  updateBubbles();
  hooks.save?.();
  if (openCardAfter) selectBuilding(uid);
  return amount;
}

function collectEverything() {
  const total = collectAll(state);
  if (total > 0) {
    const r = el.collectAll.getBoundingClientRect();
    floatText(r.left + r.width / 2, r.top, `+${fmt(total)}`);
    flyCoins(el.collectAll, total);
    pulseCounter();
    state.tutorial.collected = true;
  }
  updateBubbles();
  hooks.save?.();
}

// ------------------------------------------------------------------ gestures
function bindObjectGestures() {
  const viewport = $('#viewport');
  let drag = null;

  const onPointerDown = (e) => {
    const buildingEl = e.target.closest('.building');
    const dragonEl = e.target.closest('.dragon');
    const treeEl = e.target.closest('.tree');
    if (!buildingEl && !dragonEl && !treeEl) {
      // tapping bare ground dismisses whatever is open
      closeSheet();
      clearSelection();
      return;
    }
    // Pressing a resident is pressing its habitat: the building drags, and a
    // tap without movement opens the dragon's card.
    let kind = 'tree';
    let uid = (buildingEl ?? dragonEl ?? treeEl).dataset.uid;
    let node = buildingEl ?? dragonEl ?? treeEl;
    let tapDragon = null;
    if (buildingEl) {
      kind = 'building';
    } else if (dragonEl) {
      const dragon = state.dragons.find((x) => x.uid === uid);
      const homeEl = dragon?.home
        ? el.objects.querySelector(`.building[data-uid="${dragon.home}"]`) : null;
      if (homeEl) {
        kind = 'building';
        uid = dragon.home;
        node = homeEl;
        tapDragon = dragon.uid;
      } else {
        kind = 'dragon';
      }
    }

    drag = {
      uid,
      node,
      kind,
      tapDragon,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      origin: null,
    };
    if (kind === 'building') {
      const b = state.buildings.find((o) => o.uid === uid);
      if (!b) { drag = null; return; }
      drag.origin = { x: b.x, y: b.y };
      node.style.transition = 'none';
      setPanLocked(true);
      // WebKit throws here when the pointer is already gone; the drag still
      // works without capture, so never let it break the gesture.
      try {
        node.setPointerCapture?.(e.pointerId);
      } catch { /* no capture, fine */ }
    }
  };

  const onPointerMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 9) {
      drag.moved = true;
      if (drag.kind === 'building') {
        drag.node.classList.add('is-dragging');
        $('#world').classList.add('snapping');
        closeSheet();
        clearSelection();
      }
    }
    if (drag.moved && drag.kind === 'building') {
      const start = screenToWorld(drag.startX, drag.startY);
      const now = screenToWorld(e.clientX, e.clientY);
      const b = state.buildings.find((o) => o.uid === drag.uid);
      if (!b) { drag = null; setPanLocked(false); return; }
      b.x = snapX(drag.origin.x + (now.x - start.x));
      b.y = snapY(drag.origin.y + (now.y - start.y));
      drag.node.style.left = `${b.x}px`;
      drag.node.style.top = `${b.y}px`;
      drag.node.style.zIndex = '99999';
      // residents ride along with their home
      for (const d of state.dragons) {
        if (d.home !== b.uid) continue;
        const node = nodes.get(d.uid);
        const spot = dragonSpot(d);
        if (node && spot) {
          node.style.left = `${Math.round(spot.x)}px`;
          node.style.top = `${Math.round(spot.y)}px`;
          node.style.zIndex = '99998';
        }
      }
    }
  };

  const onPointerUp = () => {
    setPanLocked(false);
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.kind === 'tree') {
      if (!d.moved) selectTree(d.uid);
      return;
    }
    if (d.kind === 'dragon') {
      if (!d.moved) selectDragon(d.uid);
      return;
    }
    const b = state.buildings.find((o) => o.uid === d.uid);
    d.node?.classList.remove('is-dragging');
    $('#world')?.classList.remove('snapping');
    if (!b) return;
    if (d.moved) {
      const problem = moveBuilding(state, d.uid, b.x, b.y);
      if (problem) {
        b.x = d.origin.x;
        b.y = d.origin.y;
        toast(problem);
      }
      d.node.style.transition = '';
      renderObjects();
      hooks.save?.();
    } else if (d.tapDragon) {
      // tapped a resident: empty the pool it stands in, then show the dragon
      if ((b.gold || 0) >= 1) collectFromHabitat(d.uid, false);
      selectDragon(d.tapDragon);
    } else if (BUILDINGS[b.type]?.element) {
      collectFromHabitat(d.uid);
    } else {
      selectBuilding(d.uid);
    }
  };

  const down = safe('drag-start', onPointerDown);
  const move = safe('drag-move', onPointerMove);
  const up = safe('drag-end', onPointerUp);

  viewport.addEventListener('pointerdown', down, true);
  // Window level: a finger that slides over the HUD, the dock or an open card
  // must keep moving the building, and pointer capture is not reliable on iOS.
  window.addEventListener('pointermove', move, true);
  // A release that lands outside the island (or gets cancelled by iOS) still has
  // to end the drag, or the camera stays locked and the island looks frozen.
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('blur', () => {
    drag = null;
    setPanLocked(false);
  });
  viewport.addEventListener('lostpointercapture', safe('drag-lost', () => {
    drag = null;
    setPanLocked(false);
  }), true);
}

// ------------------------------------------------------------------ cards
export function clearSelection() {
  if (!selectedUid) return;
  selectedUid = null;
  el.objCard.hidden = true;
  el.objCard.innerHTML = '';
  renderObjects();
}

function showCard(html) {
  el.objCard.innerHTML = `<button class="oc-close" data-act="close" aria-label="Close">✕</button>${html}`;
  el.objCard.hidden = false;
  el.objCard.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') clearSelection();
    else handleCardAction(act, e);
  };
}

let cardActions = {};

function handleCardAction(act, e) {
  const fn = cardActions[act];
  if (fn) fn(e);
}

function selectBuilding(uid) {
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) { clearSelection(); return; }
  selectedUid = uid;
  cardActions = {};
  if (b.type === 'nest') renderHatcheryCard(uid);
  else if (b.type === 'cave') renderCaveCard(uid);
  else if (BUILDINGS[b.type].farm) renderFarmCard(uid);
  else if (BUILDINGS[b.type].element) renderHabitatCard(uid);
  else renderDecorCard(uid);
  renderObjects();
}

export function selectDragon(uid) {
  const d = state.dragons.find((x) => x.uid === uid);
  if (!d) return;
  selectedUid = uid;
  cardActions = {};
  renderDragonCard(uid);
  renderObjects();
}

function selectTree(uid) {
  selectedUid = uid;
  cardActions = {};
  renderObjects();
  showCard(`
    <div class="oc-title">Palm Thicket</div>
    <div class="oc-sub">These islands are overgrown. Clear a patch to make room.</div>
    <div class="oc-actions">
      <button class="btn-small ${state.gold >= TREE.cost ? 'good' : ''}" data-act="clear"
        ${state.gold >= TREE.cost ? '' : 'disabled'}>Clear · ${fmt(TREE.cost)} gold</button>
    </div>`);
  cardActions.clear = () => {
    const res = clearTree(state, uid);
    if (res.error) { toast(res.error); return; }
    clearSelection();
    renderObjects();
    renderHud();
    hooks.save?.();
    toast(`Cleared. ${treesOnIsland(state, res.tree.island).length} trees left here`);
  };
}

function renderHabitatCard(uid) {
  const b = state.buildings.find((o) => o.uid === uid);
  const def = BUILDINGS[b.type];
  const elDef = ELEMENTS[def.element];
  const residents = state.dragons.filter((d) => d.home === uid);
  const cap = habitatCap(state, b);
  const gold = Math.floor(b.gold || 0);
  const chips = residents.map((d) => `
    <div class="resident" data-dragon="${d.uid}">
      ${dragonImg(SPECIES[d.species])}
      <span>Lv ${d.level}</span>
    </div>`).join('');

  showCard(`
    <div class="oc-title">
      <span class="cc-el" style="background:${elDef.color};border-color:${elDef.deep}">${elIcon(def.element)}</span>
      ${def.name}
    </div>
    <div class="oc-sub">${def.desc} · ${residents.length}/${def.cap} living here</div>
    ${chips ? `<div class="resident-row">${chips}</div>` : '<div class="oc-empty">Empty. Hatch a dragon into it.</div>'}
    <div class="dc-gold"><span class="coin-icon"></span><span id="hb-gold">${fmt(gold)}</span>
      <span class="dc-cap">/ ${fmt(cap)}</span>
      <span class="dc-rate">${residents.length ? `${residents.reduce((s, d) => s + goldRate(d), 0).toFixed(1)}/s` : 'no income'}</span></div>
    <div class="oc-actions">
      <button class="btn-small" data-act="collect" ${gold < 1 ? 'disabled' : ''} id="hb-collect">
        Collect ${fmt(gold)}
      </button>
      <button class="btn-small danger" data-act="remove">Remove</button>
    </div>`);

  el.objCard.querySelectorAll('[data-dragon]').forEach((n) => {
    n.onclick = (ev) => { ev.stopPropagation(); selectDragon(n.dataset.dragon); };
  });
  cardActions.collect = () => collectFromHabitat(uid, false);
  cardActions.remove = () => {
    const refund = removeBuilding(state, uid);
    if (refund >= 0) toast(`Removed. +${fmt(refund)} gold back`);
    clearSelection();
    renderObjects();
    renderHud();
    hooks.save?.();
  };
}

function renderDecorCard(uid) {
  const b = state.buildings.find((o) => o.uid === uid);
  const def = BUILDINGS[b.type];
  showCard(`
    <div class="oc-title">${def.name}</div>
    <div class="oc-sub">${def.desc}</div>
    <div class="oc-actions">
      <button class="btn-small" data-act="move">Drag to move</button>
      <button class="btn-small danger" data-act="remove">Remove</button>
    </div>`);
  cardActions.move = () => toast('Press and hold the building to drag it');
  cardActions.remove = () => {
    const refund = removeBuilding(state, uid);
    if (refund >= 0) toast(`Removed. +${fmt(refund)} gold back`);
    clearSelection();
    renderObjects();
    renderHud();
    hooks.save?.();
  };
}

// ---- cave
function renderCaveCard() {
  const cave = breedingCave(state);
  const dragons = state.dragons.length;
  const breed = cave?.breed;
  const done = breedDone(cave);
  const left = breedSecondsLeft(cave);
  const eggDef = breed ? SPECIES[breed.species] : null;
  showCard(`
    <div class="oc-title">Breeding Cave</div>
    ${breed ? `
      <div class="dc-head">
        <img class="cs-egg" src="${eggDef.egg}" alt="" style="width:46px;height:52px;filter:${eggDef.eggTint || 'none'}">
        <div class="dc-info">
          <div class="oc-sub" style="margin:0">${done ? 'The egg is ready' : 'Brewing an egg'}</div>
          <div class="xp-bar"><i style="width:${Math.round((1 - left / (BREED_SECONDS[breed.rarity] || 60)) * 100)}%"></i></div>
          <div class="dc-xp">${done ? 'Collect it into the hatchery' : `${timeText(left)} left`}</div>
        </div>
      </div>`
    : `<div class="oc-sub">${dragons >= 2
      ? 'Pair two dragons and wait for an egg.'
      : 'You need two dragons before anything happens in here.'}</div>`}
    <div class="oc-actions">
      ${breed && !done ? gemPill('breed', cave.uid, left) : ''}
      <button class="btn-small ${done ? 'good' : ''}" data-act="${breed ? 'collect' : 'open'}"
        ${!breed && (!cave || dragons < 2) ? 'disabled' : ''}>
        ${breed ? (done ? 'Collect egg' : 'Breeding…') : (cave ? 'Open the cave' : 'Not built')}
      </button>
    </div>`);
  cardActions.open = () => setTab('breed');
  cardActions.collect = () => {
    const res = collectBreeding(state, cave.uid);
    if (res.error) { toast(res.error); return; }
    toast(`${SPECIES[res.egg.species].name} egg in the hatchery · ${timeText(hatchSecondsFor(res.egg.species))}`);
    renderObjects();
    renderHud();
    renderCaveCard();
    hooks.save?.();
  };
}

// ---- hatchery
function renderHatcheryCard(uid) {
  const waiting = waitingCount(state);
  const eggs = state.pending;
  const ready = eggs.filter((e) => eggReady(e));
  showCard(`
    <div class="oc-title">Hatchery</div>
    <div class="oc-sub">Eggs hatch here. ${eggs.length}/${HATCHERY_SLOTS} spaces · tap a hatched egg to pick its habitat${
  waiting ? ` · ${waiting} waiting for a home` : ''}</div>
    ${eggs.length ? `<div class="egg-row">${eggs.map((e) => {
    const def = SPECIES[e.species];
    const isReady = eggReady(e);
    const left = eggSecondsLeft(e);
    return `<div class="egg-chip ${isReady ? 'ready' : ''}" data-hatch="${e.uid}">
        ${eggImg(def)}
        <span class="ec-time">${isReady ? 'Hatch' : timeText(left)}</span>
        ${isReady ? '' : gemPill('egg', e.uid, left)}
      </div>`;
  }).join('')}</div>` : '<div class="oc-empty">Empty. Buy an egg, or breed one in the cave.</div>'}
    <div class="oc-actions">
      <button class="btn-small" data-act="buy">Buy egg</button>
      <button class="btn-small" data-act="hatch" ${ready.length ? '' : 'disabled'}>
        ${ready.length ? 'Hatch' : eggs.length ? timeText(Math.min(...eggs.map((e) => eggSecondsLeft(e)))) : 'No eggs'}
      </button>
    </div>`);

  el.objCard.querySelectorAll('[data-hatch]').forEach((chip) => {
    chip.onclick = (ev) => {
      if (ev.target.closest('[data-speed]')) return;
      ev.stopPropagation();
      startHatch(chip.dataset.hatch);
    };
  });
  cardActions.buy = () => openEggShop(uid);
  cardActions.hatch = () => {
    const egg = state.pending.find((x) => eggReady(x));
    if (egg) startHatch(egg.uid);
  };
}

// ---- farm
function renderFarmCard(uid) {
  const b = state.buildings.find((o) => o.uid === uid);
  const crop = b.crop ? CROPS[b.crop.id] : null;
  const ripe = cropReady(b);
  showCard(`
    <div class="oc-title">Food Farm</div>
    <div class="oc-sub">${crop
    ? `${crop.name} · ${ripe ? 'ripe' : `${timeText(cropSecondsLeft(b))} left`}`
    : 'Nothing planted. Grow food, then feed your dragons.'}</div>
    ${crop ? `<div class="crop-bar"><i id="crop-fill" style="width:${cropPercent(b)}%"></i></div>` : ''}
    <div class="oc-actions">
      ${crop
    ? `<button class="btn-small ${ripe ? 'good' : ''}" data-act="harvest" ${ripe ? '' : 'disabled'} id="harvest-btn">
           ${ripe ? `Harvest +${crop.food}` : `${timeText(cropSecondsLeft(b))}`}
         </button>${ripe ? '' : gemPill('crop', uid, cropSecondsLeft(b))}`
    : '<button class="btn-small" data-act="plant">Grow food</button>'}
      <button class="btn-small danger" data-act="remove">Remove</button>
    </div>`);
  cardActions.plant = () => openCropPicker(uid);
  cardActions.harvest = () => {
    const res = harvest(state, uid);
    if (res.error) { toast(res.error); return; }
    toast(`+${res.food} food`);
    renderHud();
    renderFarmCard(uid);
    renderObjects();
    hooks.save?.();
  };
  cardActions.remove = () => {
    const refund = removeBuilding(state, uid);
    if (refund >= 0) toast(`Removed. +${fmt(refund)} gold back`);
    clearSelection();
    renderObjects();
    renderHud();
    hooks.save?.();
  };
}

function cropPercent(b) {
  if (!b.crop) return 0;
  const total = CROPS[b.crop.id].seconds * 1000;
  const left = Math.max(0, b.crop.readyAt - Date.now());
  return Math.round((1 - left / total) * 100);
}

// ---- dragon
function renderDragonCard(uid) {
  const d = state.dragons.find((x) => x.uid === uid);
  const def = SPECIES[d.species];
  const need = xpNeed(d.level);
  const pct = d.level >= CONFIG.maxLevel ? 100 : Math.round((d.xp / need) * 100);
  const canFeed = state.food >= CONFIG.feedFood && d.level < CONFIG.maxLevel;
  const home = habitatOf(state, d.home);
  showCard(`
    <div class="dc-head">
      ${dragonImg(def, 'dc-img')}
      <div class="dc-info">
        <div class="oc-title">${def.name}</div>
        <div class="dc-els">${def.elements.map((e) => badge(e)).join('')}${rarityTag(def.rarity)}</div>
        <div class="dc-level">Level ${d.level}${d.level >= CONFIG.maxLevel ? ' (max)' : ''}</div>
        <div class="xp-bar"><i style="width:${pct}%"></i></div>
        <div class="dc-xp">${d.level >= CONFIG.maxLevel ? 'Fully grown' : `${fmt(d.xp)} / ${need} xp`}</div>
      </div>
    </div>
    <div class="oc-sub">${home ? `Lives in the ${BUILDINGS[home.type].name}` : 'No habitat yet'} ·
      ${goldRate(d).toFixed(1)} gold/s for its habitat</div>
    <div class="oc-actions">
      <button class="btn-small ${canFeed ? 'good' : ''}" data-act="feed" ${canFeed ? '' : 'disabled'}>
        Feed · ${CONFIG.feedFood} food
      </button>
      <button class="btn-small" data-act="move">Move</button>
    </div>`);
  cardActions.feed = () => {
    const res = feedDragon(state, uid);
    if (res.error) { toast(res.error); return; }
    if (res.leveled) toast(`Level ${res.dragon.level}! Earns gold faster now`);
    else toast(`+${CONFIG.feedXp} xp`);
    renderHud();
    renderDragonCard(uid);
    renderObjects();
    hooks.save?.();
  };
  cardActions.move = () => openHabitatPicker({
    species: d.species,
    title: 'Move to which habitat?',
    current: d.home,
    onPick: (habUid) => {
      const res = moveDragon(state, uid, habUid);
      if (res.error) { toast(res.error); return; }
      renderObjects();
      renderDragonCard(uid);
      hooks.save?.();
      toast('Moved');
    },
  });
}

// ------------------------------------------------------------------ sheets
function openSheet(title, itemsHtml, onPick, footHtml = '') {
  el.sheetTitle.textContent = title;
  el.sheetList.innerHTML = itemsHtml;
  el.sheetFoot.hidden = !footHtml;
  el.sheetFoot.innerHTML = footHtml;
  el.sheetList.querySelectorAll('[data-pick]').forEach((node) => {
    node.onclick = () => onPick(node.dataset.pick);
  });
  el.objCard.classList.add('is-behind');
  el.sheet.hidden = false;
}

export function closeSheet() {
  if (el.sheet.hidden) return;
  el.sheet.hidden = true;
  el.objCard.classList.remove('is-behind');
  el.sheetList.innerHTML = '';
  el.sheetFoot.innerHTML = '';
}

function openEggShop(nestUid) {
  const bases = Object.entries(SPECIES).filter(([, d]) => d.elements.length === 1);
  const items = bases.map(([id, def]) => {
    const owned = !!state.codex[id];
    const locked = !meetsLevel(state, def.unlock);
    const cant = locked || state.gold < def.eggCost;
    return `<div class="sheet-item ${cant ? 'cant' : ''} ${locked ? 'locked' : ''}" data-pick="${id}">
      ${eggImg(def)}
      <span class="si-name">${def.name}</span>
      <span class="si-lv">${locked ? lockTag(def.unlock)
    : `${owned ? 'Owned · ' : ''}${fmt(def.eggCost)} gold · ${timeText(hatchSecondsFor(id))}`}</span>
    </div>`;
  }).join('');
  openSheet('Buy an egg', items, (id) => {
    const res = buyEgg(state, id);
    closeSheet();
    if (res.error) { toast(res.error); return; }
    toast(`${SPECIES[res.egg.species].name} egg in the hatchery`);
    renderHud();
    if (selectedUid === nestUid) renderHatcheryCard(nestUid);
    hooks.save?.();
  });
}

// Pick the habitat a hatchling or an existing dragon moves into.
function openHabitatPicker({ species, title, onPick, current = null }) {
  const fits = compatibleHabitats(state, species);
  const items = fits.map(({ building, cap, used, free, def }) => {
    const elDef = ELEMENTS[def.element];
    const isCurrent = building.uid === current;
    return `<div class="sheet-item ${free ? '' : 'cant'}" data-pick="${building.uid}">
      <img src="${def.sprite}" alt="" style="filter:${def.tint || 'none'}">
      <span class="si-name">${def.name}${isCurrent ? ' · here' : ''}</span>
      <span class="si-lv" style="color:${elDef.deep}">${free ? `${free} of ${cap} free` : 'Full'}</span>
    </div>`;
  }).join('');
  const foot = fits.some((f) => f.free)
    ? ''
    : '<button class="btn-primary wide" id="pick-build">Build a habitat</button>';
  openSheet(title, items || '<p class="sheet-empty">No habitat matches this dragon yet.</p>', (uid) => {
    const target = fits.find((f) => f.building.uid === uid);
    if (!target || !target.free) { toast('That habitat is full'); return; }
    closeSheet();
    onPick(uid);
  }, foot);
  if (!fits.some((f) => f.free)) {
    $('#pick-build').onclick = () => { closeSheet(); setTab('build'); };
  }
}

function openCropPicker(farmUid) {
  const items = Object.entries(CROPS).map(([id, crop]) => {
    const locked = !meetsLevel(state, crop.unlock);
    const cant = locked || state.gold < crop.cost;
    return `<div class="sheet-item ${cant ? 'cant' : ''} ${locked ? 'locked' : ''}" data-pick="${id}">
      <span class="crop-dot" style="background:${crop.color}"></span>
      <span class="si-name">${crop.name}</span>
      <span class="si-lv">${locked ? lockTag(crop.unlock)
    : `${fmt(crop.cost)} gold · ${timeText(crop.seconds)} · +${crop.food} food`}</span>
    </div>`;
  }).join('');
  openSheet('Grow food', items, (id) => {
    const res = plantCrop(state, farmUid, id);
    if (res.error) { toast(res.error); return; }
    closeSheet();
    renderHud();
    renderFarmCard(farmUid);
    hooks.save?.();
  });
}

// Hatch an egg: pick a habitat first, then the dragon appears there.
function startHatch(eggUid) {
  const egg = state.pending.find((e) => e.uid === eggUid);
  if (!egg) return;
  if (!eggReady(egg)) { toast('Not ready yet'); return; }
  const species = egg.species;
  openHabitatPicker({
    species,
    title: `${SPECIES[species].name}: pick a habitat`,
    onPick: (habUid) => {
      const res = hatch(state, eggUid, habUid);
      if (!res) { toast('Not ready yet'); return; }
      renderBreed();
      renderObjects();
      renderHud();
      if (selectedUid) {
        const b = state.buildings.find((o) => o.uid === selectedUid);
        if (b && b.type === 'nest') renderHatcheryCard(selectedUid);
        else if (b && b.type === 'cave') renderCaveCard(selectedUid);
        else if (b && BUILDINGS[b.type].element) renderHabitatCard(selectedUid);
      }
      hooks.save?.();
      showReveal(res);
    },
  });
}

// ------------------------------------------------------------------ build screen
function bindBuildScreen() {
  el.buildGrid.addEventListener('click', (e) => {
    const tile = e.target.closest('.build-tile');
    if (!tile) return;
    buyAndPlace(tile.dataset.type);
  });

  // Tapping empty space in the menu closes it, like tapping off any other menu.
  const screen = $('#screen-build');
  let down = null;
  screen.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  screen.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12;
    down = null;
    if (moved) return;                                  // that was a scroll
    if (e.target.closest('.build-tile, .screen-head')) return;
    setTab('island');
  });
}

// The spot under the middle of the screen, or the nearest island to it.
function viewCenterSpot() {
  const rect = $('#viewport').getBoundingClientRect();
  const center = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
  const island = islandAt(center.x) || ISLANDS
    .map((is) => ({ is, d: Math.abs(is.x + ISLAND_W / 2 - center.x) }))
    .sort((a, b) => a.d - b.d)[0].is;
  const mid = boundsFor(island);
  return {
    x: snapX(Math.min(Math.max(center.x, island.x + mid.x1), island.x + mid.x2)),
    y: snapY(Math.min(Math.max(center.y, mid.y1), mid.y2)),
  };
}

function buyAndPlace(type) {
  const def = BUILDINGS[type];
  if (!meetsLevel(state, def.unlock)) { toast(gateText(def.unlock)); return; }
  if (state.gold < def.cost) { toast('Not enough gold'); return; }
  const start = viewCenterSpot();
  const spot = placementProblem(state, type, start.x, start.y) ? findFreeSpot(type, start) : start;
  if (!spot) { toast('No room here. Clear some trees or move the view'); return; }
  const res = addBuilding(state, type, spot.x, spot.y);
  if (res.error) { toast(res.error); return; }
  setTab('island');
  renderObjects();
  renderHud();
  selectBuilding(res.building.uid);
  const readyEgg = state.pending.some((e) => eggReady(e));
  toast(readyEgg && def.element
    ? 'Egg ready. Tap the hatchery to hatch it in here'
    : 'Drag it where you want it');
  state.tutorial.built = true;
  hooks.save?.();
}

function findFreeSpot(type, start) {
  for (let ring = 1; ring <= 10; ring += 1) {
    for (let a = 0; a < 12; a += 1) {
      const angle = (a / 12) * Math.PI * 2;
      const x = snapX(start.x + Math.cos(angle) * GRID.x * 1.3 * ring);
      const y = snapY(start.y + Math.sin(angle) * GRID.y * 1.3 * ring);
      if (!placementProblem(state, type, x, y)) return { x, y };
    }
  }
  return null;
}

export function renderBuildScreen() {
  const waiting = state.dragons.filter((d) => !d.home);
  const needed = [...new Set(waiting.flatMap((d) => SPECIES[d.species].elements))];
  el.buildNote.hidden = waiting.length === 0;
  el.buildNote.textContent = waiting.length
    ? `${waiting.length} dragon${waiting.length > 1 ? 's' : ''} waiting for a home: needs ${
      needed.map((e) => `${ELEMENTS[e].name} habitat`).join(' or ')}.`
    : '';

  const groups = [
    { label: 'Habitats', types: Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].element) },
    { label: 'Work', types: ['farm', 'cave'] },
    { label: 'Decor', types: ['tree'] },
  ];

  el.buildGrid.innerHTML = groups.map((g) => `
    <div class="build-group-label">${g.label}</div>
    ${g.types.map((type) => {
    const def = BUILDINGS[type];
    const locked = !meetsLevel(state, def.unlock);
    const cant = locked || state.gold < def.cost;
    const owned = def.unique && state.buildings.some((b) => b.type === type);
    return `<button class="build-tile ${cant ? 'cant' : ''}${owned ? ' owned' : ''}${locked ? ' locked' : ''}" data-type="${type}">
        <img class="bt-img" src="${def.sprite}" alt="" style="filter:${def.tint || 'none'}">
        <span class="bt-name">${def.name}</span>
        <span class="bt-desc">${owned ? 'Already built' : locked ? `Unlocks at keeper level ${def.unlock}` : def.desc}</span>
        <span class="bt-cost">${locked ? lockTag(def.unlock) : `<span class="coin-icon"></span>${fmt(def.cost)}`}</span>
      </button>`;
  }).join('')}`).join('');

  el.buildGold.textContent = fmt(state.gold);
}

// ------------------------------------------------------------------ dock
function bindDock() {
  el.dock.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    setTab(tab.dataset.tab);
  });
}

export function setTab(name) {
  // the breeding screen is reached through a building, so Island stays lit
  const lit = name === 'breed' ? 'island' : name;
  el.infoPop.hidden = true;
  for (const t of el.dock.querySelectorAll('.tab')) {
    t.classList.toggle('active', t.dataset.tab === lit);
  }
  $('#screen-build').hidden = name !== 'build';
  $('#screen-battle').hidden = name !== 'battle';
  $('#screen-breed').hidden = name !== 'breed';
  $('#screen-codex').hidden = name !== 'codex';
  closeSheet();
  clearSelection();
  if (name === 'build') renderBuildScreen();
  if (name === 'breed') renderBreed();
  if (name === 'codex') renderCodex();
  if (name === 'battle') renderBattle();
  if (name === 'island') { renderObjects(); renderHud(); }
}

// ------------------------------------------------------------------ breeding
function parentSlot(slot, id) {
  const node = slot === 'a' ? $('#slot-a') : $('#slot-b');
  const img = node.querySelector('img');
  const label = node.querySelector('.slot-name');
  if (!id) {
    img.removeAttribute('src');
    img.style.display = 'none';
    label.textContent = 'Pick a dragon';
    node.classList.remove('filled');
    return;
  }
  const def = SPECIES[id];
  img.style.display = 'block';
  img.src = def.sprite || PLACEHOLDER;
  img.style.filter = def.sprite ? 'none'
    : `sepia(1) saturate(2.4) hue-rotate(${ELEMENTS[def.elements[0]].hue}deg) brightness(1.04)`;
  label.textContent = def.name;
  node.classList.add('filled');
}

export function renderBreed() {
  // a parent that is no longer in the collection is dropped
  const owned = new Set(state.dragons.map((d) => d.species));
  if (selA && !owned.has(selA)) selA = null;
  if (selB && !owned.has(selB)) selB = null;
  parentSlot('a', selA);
  parentSlot('b', selB);

  const active = new Set([...(SPECIES[selA]?.elements ?? []), ...(SPECIES[selB]?.elements ?? [])]);
  const ring = $('#element-ring');
  ring.innerHTML = ELEMENT_ORDER.map((name, i) => {
    const angle = (i / ELEMENT_ORDER.length) * Math.PI * 2 - Math.PI / 2;
    const x = 48 + Math.cos(angle) * 36 - 15;
    const y = 48 + Math.sin(angle) * 36 - 15;
    const e = ELEMENTS[name];
    return `<div class="el-badge ${active.has(name) ? 'lit' : ''}"
      style="left:${x}px;top:${y}px;background:${e.color};border-color:${e.deep}">${elIcon(name)}</div>`;
  }).join('');

  const preview = selA && selB ? breedPreview(selA, selB) : [];
  const row = $('#possible-row');
  row.innerHTML = preview.length
    ? preview.map((p) => {
      const known = !!state.codex[p.species];
      const def = SPECIES[p.species];
      return `<div class="possible-card ${known ? '' : 'locked'}">
        ${dragonImg(def, '', true)}
        <span class="pc-name">${known ? def.name : '???'}</span>
        <span class="pc-chance">${Math.round(p.chance * 100)}%</span>
        ${rarityTag(def.rarity)}
      </div>`;
    }).join('')
    : `<span style="font-size:12.5px;color:#8a6338;text-align:center;padding:0 10px">${
      selA && selB
        ? `No dragon combines ${breedUnion(selA, selB).map((e) => ELEMENTS[e].name).join(' + ')} yet`
        : 'Pick two dragons to see what they can make'}</span>`;

  const hasUnseen = preview.some((p) => !state.codex[p.species]);
  $('#pity-note').textContent = state.pity > 0 && hasUnseen
    ? `A new species is guaranteed within ${Math.max(1, CONFIG.pityBreeds - state.pity)} more breeds`
    : '';

  const eggs = $('#breed-eggs');
  eggs.innerHTML = state.pending.map((e) => {
    const ready = eggReady(e);
    const def = SPECIES[e.species];
    return `<div class="egg-card ${ready ? 'ready' : ''}" data-egg="${e.uid}">
      ${eggImg(def)}
      <span class="egg-time">${ready ? 'Hatch' : timeText(eggSecondsLeft(e))}</span>
    </div>`;
  }).join('') || '<span style="font-size:12px;color:#8a6338">No eggs in the hatchery</span>';

  renderCaveStatus();
  const cave = breedingCave(state);
  $('#btn-breed').disabled = !(selA && selB && preview.length) || !!cave?.breed;
}

function renderCaveStatus() {
  const cave = breedingCave(state);
  const breed = cave?.breed;
  if (!breed) { el.caveStatus.hidden = true; el.caveStatus.innerHTML = ''; return; }
  const def = SPECIES[breed.species];
  const done = breedDone(cave);
  const left = breedSecondsLeft(cave);
  const total = BREED_SECONDS[breed.rarity] || 60;
  el.caveStatus.hidden = false;
  el.caveStatus.innerHTML = `
    <div class="cs-head">
      <img class="cs-egg" src="${def.egg}" alt="" style="filter:${def.eggTint || 'none'}">
      <span>${done ? 'Egg ready' : 'Brewing an egg'}</span>
      <span class="spacer"></span>
      <span style="font-size:12px;color:#8a6338">${done ? '' : timeText(left)}</span>
      ${done ? '<button class="gem-skip" data-collect="1" style="border-color:#2d7015;background:linear-gradient(#e8ffd4,#b8e88a);color:#2d6015">Collect</button>'
    : gemPill('breed', cave.uid, left)}
    </div>
    <div class="cs-bar"><i style="width:${Math.min(100, Math.round((1 - left / total) * 100))}%"></i></div>`;
  el.caveStatus.querySelector('[data-collect]')?.addEventListener('click', () => {
    const res = collectBreeding(state, cave.uid);
    if (res.error) { toast(res.error); return; }
    toast(`${SPECIES[res.egg.species].name} egg in the hatchery`);
    renderBreed();
    renderHud();
    renderObjects();
    hooks.save?.();
  });
}

function bindBreedScreen() {
  $('#slot-a').onclick = () => openParentSheet('a');
  $('#slot-b').onclick = () => openParentSheet('b');
  $('#btn-breed').onclick = doBreed;
  $('#breed-eggs').addEventListener('click', (e) => {
    const card = e.target.closest('[data-egg]');
    if (card) startHatch(card.dataset.egg);
  });
}

function openParentSheet(slot) {
  const species = [...new Set(state.dragons.map((d) => d.species))];
  if (!species.length) { toast('You need dragons first'); return; }
  const items = species.map((id) => {
    const def = SPECIES[id];
    const picked = (slot === 'a' ? selA : selB) === id;
    const count = state.dragons.filter((d) => d.species === id).length;
    return `<div class="sheet-item ${picked ? 'picked' : ''}" data-pick="${id}">
      ${dragonImg(def, '', true)}
      <span class="si-name">${def.name}${count > 1 ? ` ×${count}` : ''}</span>
      <span class="si-lv">${def.elements.map((e) => ELEMENTS[e].name).join(' · ')}</span>
    </div>`;
  }).join('');
  openSheet(slot === 'a' ? 'First parent' : 'Second parent', items, (id) => {
    if (slot === 'a') selA = id; else selB = id;
    closeSheet();
    renderBreed();
  });
}

function doBreed() {
  const res = startBreed(state, selA, selB);
  if (!res) return;
  if (res.error) { toast(res.error); return; }
  state.tutorial.bred = true;
  renderBreed();
  renderHud();
  hooks.save?.();
  const rarity = res.breed.rarity;
  toast(`Breeding started · ${timeText(BREED_SECONDS[rarity] || 60)} (${rarity})`);
}

export function showReveal(res) {
  const def = SPECIES[res.species];
  el.modal.hidden = false;
  el.modal.innerHTML = `
    <div class="modal-card">
      ${res.isNew ? '<div class="modal-badge">New species</div>' : ''}
      <div class="reveal-wrap">${dragonImg(def, 'big')}</div>
      <h2>${def.name}</h2>
      <div class="modal-els">${def.elements.map((e) => badge(e)).join('')}${rarityTag(def.rarity)}</div>
      <p>${def.blurb}</p>
      ${res.housed
    ? '<p class="modal-ok">Moved into its new habitat.</p>'
    : '<p class="modal-warn">Waiting in the hatchery. Build a habitat for it.</p>'}
      <button class="btn-primary wide" id="reveal-ok">Lovely</button>
    </div>`;
  $('#reveal-ok').onclick = () => { el.modal.hidden = true; el.modal.innerHTML = ''; };
}

// ------------------------------------------------------------------ codex
function bindSheet() {
  $('#sheet-close').onclick = closeSheet;
  el.sheet.addEventListener('click', (e) => { if (e.target === el.sheet) closeSheet(); });
}

export function renderCodex() {
  const owned = Object.values(state.codex).filter(Boolean).length;
  $('#codex-count').textContent = `${owned} / ${totalSpecies()}`;

  const elements = [
    { id: 'all', label: 'All' },
    ...ELEMENT_ORDER.map((e) => ({ id: e, label: ELEMENTS[e].name })),
  ];
  $('#codex-filter').innerHTML = elements.map((f) => `
    <button class="filter-chip${codexFilter === f.id ? ' on' : ''}" data-filter="${f.id}">${f.label}</button>`)
    .join('');
  $('#codex-filter').querySelectorAll('[data-filter]').forEach((b) => {
    b.onclick = () => { codexFilter = b.dataset.filter; renderCodex(); };
  });

  const rarities = [
    { id: 'all', label: 'Any rarity' },
    { id: 'Common', label: 'Common' },
    { id: 'Rare', label: 'Rare' },
    { id: 'Epic', label: 'Epic' },
    { id: 'Legendary', label: 'Legendary' },
  ];
  const ownOpts = [
    { id: 'all', label: 'Everything' },
    { id: 'owned', label: 'Found' },
    { id: 'missing', label: 'Missing' },
    { id: 'unlocked', label: 'Unlocked' },
  ];
  el.codexFilter2.innerHTML = rarities.map((f) => `
    <button class="filter-chip${codexRarity === f.id ? ' on' : ''}" data-rarity="${f.id}">${f.label}</button>`).join('');
  el.codexFilter3.innerHTML = ownOpts.map((f) => `
    <button class="filter-chip${codexOwned === f.id ? ' on' : ''}" data-owned="${f.id}">${f.label}</button>`).join('');
  el.codexFilter3.querySelectorAll('[data-owned]').forEach((b) => {
    b.onclick = () => { codexOwned = b.dataset.owned; renderCodex(); };
  });
  el.codexFilter2.querySelectorAll('[data-rarity]').forEach((b) => {
    b.onclick = () => { codexRarity = b.dataset.rarity; renderCodex(); };
  });

  let list = Object.entries(SPECIES);
  if (codexFilter !== 'all') list = list.filter(([, d]) => d.elements.includes(codexFilter));
  if (codexRarity !== 'all') list = list.filter(([, d]) => d.rarity === codexRarity);
  if (codexOwned === 'owned') list = list.filter(([id]) => state.codex[id]);
  if (codexOwned === 'missing') list = list.filter(([id]) => !state.codex[id]);
  if (codexOwned === 'unlocked') list = list.filter(([, d]) => meetsLevel(state, d.unlock));
  list.sort((a, b) => a[1].tier - b[1].tier || a[1].name.localeCompare(b[1].name));

  $('#codex-grid').innerHTML = list.map(([id, def]) => {
    const known = !!state.codex[id];
    const locked = !meetsLevel(state, def.unlock);
    return `<div class="codex-card ${known ? '' : 'locked'}${locked ? ' gate' : ''}">
      ${dragonImg(def, '', true)}
      <span class="cc-name">${known ? def.name : '???'}</span>
      <span class="cc-els">${def.elements.map((e) => badge(e)).join('')}</span>
      <span class="cc-rar" style="color:${RARITY[def.rarity].deep}">${def.rarity}</span>
      ${locked && !known ? `<span class="lock-tag cc-lock">Lv ${def.unlock}</span>` : ''}
    </div>`;
  }).join('') || '<p class="sheet-empty">Nothing matches those filters.</p>';
}

// ------------------------------------------------------------------ battle
function renderBattle() {
  const gate = battleGate(state);
  el.battleRecord.textContent = `${state.battles.wins}W · ${state.battles.losses}L`;
  $('#battle-setup').hidden = false;
  $('#battle-field').hidden = true;
  if (!gate.ok) {
    el.battleHint.textContent = gate.reason;
    el.battlePick.innerHTML = '';
    $('#btn-fight').disabled = true;
    return;
  }
  const pool = eligibleDragons(state);
  el.battleHint.textContent = `Pick up to ${BATTLE.teamSize}. Dragons need level ${BATTLE.minDragonLevel}.`;
  el.battlePick.innerHTML = pool.map((d) => {
    const def = SPECIES[d.species];
    const on = battleTeam.has(d.uid);
    return `<button class="pick-card ${on ? 'on' : ''}" data-pickdragon="${d.uid}">
      ${dragonImg(def, '', true)}
      <span class="pc-info"><b>${def.name}</b><span>Lv ${d.level} · ${dragonHp(d)} hp</span></span>
    </button>`;
  }).join('');
  el.battlePick.querySelectorAll('[data-pickdragon]').forEach((b) => {
    b.onclick = () => {
      const uid = b.dataset.pickdragon;
      if (battleTeam.has(uid)) battleTeam.delete(uid);
      else if (battleTeam.size < BATTLE.teamSize) battleTeam.add(uid);
      else { toast(`Only ${BATTLE.teamSize} dragons per fight`); return; }
      renderBattle();
    };
  });
  $('#btn-fight').disabled = battleTeam.size === 0;
}

function fighterCard(u, isActive) {
  const def = SPECIES[u.species];
  const pct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
  return `<div class="fighter${u.hp <= 0 ? ' down' : ''}${isActive ? ' active' : ''}${pct <= 35 ? ' low' : ''}" data-unit="${u.uid}">
    ${dragonImg(def, '', true)}
    <div class="f-name">${u.name}</div>
    <div class="f-lv">Lv ${u.level} · ${u.hp}/${u.maxHp}</div>
    <div class="hp-bar"><i style="width:${pct}%"></i></div>
  </div>`;
}

function renderField() {
  if (!battle) return;
  $('#battle-setup').hidden = true;
  $('#battle-field').hidden = false;
  el.battleFoes.innerHTML = battle.foes.map((u, i) => fighterCard(u, i === battle.foeIdx && u.hp > 0)).join('');
  el.battleTeamEl.innerHTML = battle.team.map((u, i) => fighterCard(u, i === battle.teamIdx && u.hp > 0)).join('');
  $('#btn-flee').hidden = battle.over;
  el.battleLog.innerHTML = battle.log.slice(-6).map((l) => `<p>${l}</p>`).join('');
  el.battleLog.scrollTop = el.battleLog.scrollHeight;

  const me = active(battle, 'team');
  if (battle.over || !me) {
    el.battleMoves.innerHTML = battle.over
      ? `<button class="move-btn" id="btn-done" style="grid-column:1/-1">${battle.won ? 'Claim the win' : 'Back to the island'}</button>`
      : '';
    $('#btn-done')?.addEventListener('click', () => {
      if (battle.over) settleBattle(state, battle);
      battle = null;
      battleTeam.clear();
      renderHud();
      renderObjects();
      hooks.save?.();
      renderBattle();
    });
    return;
  }
  el.battleMoves.innerHTML = me.moves.map((m, i) => {
    const ok = moveAvailable(m);
    const eff = m.kind === 'heal' ? '' : effectivenessLabelFor(m, battle.foes[battle.foeIdx]);
    const dot = m.element
      ? `<i class="mv-dot" style="background:${ELEMENTS[m.element].color}"></i>` : '';
    return `<button class="move-btn" data-move="${i}" ${ok && battle.turn === 'player' ? '' : 'disabled'}>
      ${dot}${m.name}<small>${m.kind === 'heal' ? 'heal once' : `pow ${m.power}${eff ? ` · ${eff}` : ''}`}</small>
    </button>`;
  }).join('');
  el.battleMoves.querySelectorAll('[data-move]').forEach((b) => {
    b.onclick = () => {
      useMove(battle, Number(b.dataset.move));
      renderField();
      if (battle.over) {
        const res = settleBattle(state, battle);
        if (res?.won) toast(`Won · +${fmt(res.gold)} gold · +${res.gems} gems`);
        renderHud();
        renderObjects();
        hooks.save?.();
      }
    };
  });
}

function effectivenessLabelFor(move, defender) {
  if (!defender || !move.element) return '';
  const eff = effectiveness(move.element, defender.elements);
  return eff > 1 ? 'strong' : (eff < 1 ? 'weak' : '');
}

function startFight() {
  battle = makeBattle(state, [...battleTeam]);
  if (!battle) { toast('Pick a dragon first'); return; }
  renderField();
}

function bindBattle() {
  $('#btn-fight').onclick = startFight;
  $('#btn-flee').onclick = () => {
    if (!battle || battle.over) { battle = null; renderBattle(); return; }
    battle.over = true;
    battle.won = false;
    settleBattle(state, battle);
    battle = null;
    battleTeam.clear();
    toast('Retreated');
    renderBattle();
    renderHud();
  };
}

// ------------------------------------------------------------------ live refresh
export function tickCard() {
  if (!selectedUid || el.objCard.hidden) return;
  const b = state.buildings.find((o) => o.uid === selectedUid);
  if (b) {
    if (b.type === 'nest') tickHatcheryCard();
    else if (b.type === 'cave') tickCaveCard();
    else if (BUILDINGS[b.type].farm && b.crop) tickFarmCard(b);
    else if (BUILDINGS[b.type].element) tickHabitatCard(b);
    return;
  }
}

function tickHabitatCard(b) {
  const goldEl = el.objCard.querySelector('#hb-gold');
  if (goldEl) goldEl.textContent = fmt(b.gold || 0);
  const btn = el.objCard.querySelector('#hb-collect');
  if (!btn) return;
  const n = Math.floor(b.gold || 0);
  btn.disabled = n < 1;
  const text = `Collect ${fmt(n)}`;
  if (btn.textContent.trim() !== text) btn.textContent = text;
}

function tickCaveCard() {
  const cave = breedingCave(state);
  if (!cave?.breed) return;
  const done = breedDone(cave);
  const fill = el.objCard.querySelector('.xp-bar i');
  const left = breedSecondsLeft(cave);
  if (fill) fill.style.width = `${Math.round((1 - left / (BREED_SECONDS[cave.breed.rarity] || 60)) * 100)}%`;
  const label = el.objCard.querySelector('.dc-xp');
  const text = done ? 'Collect it into the hatchery' : `${timeText(left)} left`;
  if (label && label.textContent !== text) label.textContent = text;
  if (done) renderCaveCard();
}

function tickHatcheryCard() {
  for (const chip of el.objCard.querySelectorAll('[data-hatch]')) {
    const egg = state.pending.find((e) => e.uid === chip.dataset.hatch);
    if (!egg) continue;
    const ready = eggReady(egg);
    chip.classList.toggle('ready', ready);
    const label = chip.querySelector('.ec-time');
    const text = ready ? 'Hatch' : timeText(eggSecondsLeft(egg));
    if (label.textContent !== text) label.textContent = text;
    if (ready && chip.querySelector('[data-speed]')) renderHatcheryCard(state.buildings.find((b) => b.type === 'nest')?.uid);
  }
  const btn = el.objCard.querySelector('[data-act="hatch"]');
  if (!btn) return;
  const ready = state.pending.filter((e) => eggReady(e));
  btn.disabled = ready.length === 0;
  const text = ready.length ? 'Hatch'
    : state.pending.length ? timeText(Math.min(...state.pending.map((e) => eggSecondsLeft(e)))) : 'No eggs';
  if (btn.textContent.trim() !== text) btn.textContent = text;
}

function tickFarmCard(b) {
  const fill = el.objCard.querySelector('#crop-fill');
  if (fill) fill.style.width = `${cropPercent(b)}%`;
  const btn = el.objCard.querySelector('#harvest-btn');
  if (!btn) return;
  const ripe = cropReady(b);
  const crop = CROPS[b.crop.id];
  btn.disabled = !ripe;
  btn.classList.toggle('good', ripe);
  const text = ripe ? `Harvest +${crop.food}` : timeText(cropSecondsLeft(b));
  if (btn.textContent.trim() !== text) btn.textContent = text;
  const sub = el.objCard.querySelector('.oc-sub');
  const subText = `${crop.name} · ${ripe ? 'ripe' : `${timeText(cropSecondsLeft(b))} left`}`;
  if (sub && sub.textContent !== subText) sub.textContent = subText;
}

export function tickBreedTimers() {
  const eggs = $('#breed-eggs');
  if (!eggs || $('#screen-breed').hidden) return;
  for (const card of eggs.querySelectorAll('[data-egg]')) {
    const egg = state.pending.find((e) => e.uid === card.dataset.egg);
    if (!egg) continue;
    const ready = eggReady(egg);
    card.classList.toggle('ready', ready);
    const label = card.querySelector('.egg-time');
    const text = ready ? 'Hatch' : timeText(eggSecondsLeft(egg));
    if (label.textContent !== text) label.textContent = text;
  }
  if (!el.caveStatus.hidden) renderCaveStatus();
}

// ------------------------------------------------------------------ misc
function bindMisc() {
  el.collectAll.onclick = collectEverything;

  // One handler for every gem speed-up pill in the game.
  document.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-speed]');
    if (!pill) return;
    e.stopPropagation();
    e.preventDefault();
    const res = speedUp(state, pill.dataset.speed, pill.dataset.uid);
    if (res.error) { toast(res.error); return; }
    toast(`Done · −${res.cost} gems`);
    renderHud();
    renderObjects();
    if (!$('#screen-breed').hidden) renderBreed();
    if (selectedUid && !el.objCard.hidden) selectBuilding(selectedUid);
    hooks.save?.();
  }, true);
  document.querySelectorAll('[data-close]').forEach((b) => {
    b.onclick = () => setTab('island');
  });
  $('#btn-settings').onclick = () => {
    const cleared = state.cleared || 0;
    el.modal.hidden = false;
    el.modal.innerHTML = `
      <div class="modal-card">
        <h2>Dragon Tales</h2>
        <p>Your islands save automatically on this device.</p>
        <p style="font-size:12px;color:#a07840">
          Keeper level ${playerProgress(state).level} · ${state.dragons.length} dragons ·
          ${codexCount(state)} of ${totalSpecies()} species · ${state.buildings.length} buildings<br>
          ${fmt(state.gold)} gold · ${fmt(state.food)} food · ${fmt(state.gems || 0)} gems ·
          ${state.battles.wins} battle wins · ${cleared} trees cleared
        </p>
        <p style="font-size:11px;color:#b08a4c">Build ${BUILD}${errors.length ? ` · ${errors.length} recent error${errors.length > 1 ? 's' : ''}` : ''}</p>
        <button class="btn-primary wide" id="set-close" style="margin-bottom:8px">Keep playing</button>
        <button class="btn-small danger" id="set-reset" style="width:100%">Start a new island</button>
      </div>`;
    $('#set-close').onclick = () => { el.modal.hidden = true; el.modal.innerHTML = ''; };
    $('#set-reset').onclick = () => {
      if (!confirm('Wipe everything and start over?')) return;
      hooks.reset?.();
    };
  };
  setInterval(safe('ui-tick', () => {
    updateBubbles();
    tickBreedTimers();
  }), 1000);
}

let toastTimer = null;
export function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 1900);
}

export function refreshBattle() {
  if (!$('#screen-battle').hidden) renderBattle();
}

export function currentBattle() {
  return battle;
}

export function refreshAll() {
  renderObjects();
  renderHud();
}

export function focusOn(uid) {
  const obj = state.buildings.find((b) => b.uid === uid);
  if (!obj) return;
  centerOn(obj.x, obj.y - 60, Math.max(camera.fitScale * 2.2, camera.scale), true);
}
