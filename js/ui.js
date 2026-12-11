// Dragon Tales — DOM rendering and touch interaction.

import {
  SPECIES, BUILDINGS, CROPS, ELEMENTS, ELEMENT_ORDER, ELEMENT_ICON, CONFIG,
  ISLANDS, ISLAND_W, BUILD_BOUNDS, TREE, RARITY, GRID, boundsFor,
} from './data.js';
import {
  collectHabitat, collectAll, pendingTotal, addBuilding, moveBuilding, removeBuilding,
  breedPreview, breedUnion, startBreed, hatch, eggReady, eggSecondsLeft, codexCount,
  totalSpecies, placementProblem, buyEgg, habitatLoad, compatibleHabitats,
  waitingCount, snapX, snapY, isHabitatCollectable, habitatCap, goldRate, feedDragon,
  xpNeed, plantCrop, harvest, cropReady, cropSecondsLeft, moveDragon, habitatOf,
  clearTree, islandAt, islandById, treesOnIsland,
} from './state.js';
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

const fmt = (n) => Math.floor(n).toLocaleString('en-US');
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

export function pulseCounter() {
  el.goldCounter.classList.remove('pulse');
  void el.goldCounter.offsetWidth;
  el.goldCounter.classList.add('pulse');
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
    setBubble(node, def.farm ? farmBubble(b) : def.element ? habitatBubble(b) : null);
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
  for (const b of state.buildings) {
    const node = nodes.get(b.uid);
    if (!node) continue;
    const def = BUILDINGS[b.type];
    if (def.element) setBubble(node, habitatBubble(b));
    else if (def.farm) setBubble(node, farmBubble(b));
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
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      origin: null,
    };
    if (kind === 'building') {
      const b = state.buildings.find((o) => o.uid === uid);
      drag.origin = { x: b.x, y: b.y };
      node.style.transition = 'none';
      setPanLocked(true);
      node.setPointerCapture?.(e.pointerId);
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
    d.node.classList.remove('is-dragging');
    $('#world').classList.remove('snapping');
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
    } else if (BUILDINGS[b.type].element) {
      collectFromHabitat(d.uid);
    } else {
      selectBuilding(d.uid);
    }
  };

  viewport.addEventListener('pointerdown', onPointerDown, true);
  viewport.addEventListener('lostpointercapture', () => setPanLocked(false), true);
  viewport.addEventListener('pointermove', onPointerMove, true);
  viewport.addEventListener('pointerup', onPointerUp, true);
  viewport.addEventListener('pointercancel', onPointerUp, true);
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
  selectedUid = uid;
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) return;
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
  const cave = state.buildings.find((b) => b.type === 'cave');
  const dragons = state.dragons.length;
  showCard(`
    <div class="oc-title">Breeding Cave</div>
    <div class="oc-sub">${dragons >= 2
    ? 'Pair two dragons and wait for an egg.'
    : 'You need two dragons before anything happens in here.'}</div>
    <div class="oc-actions">
      <button class="btn-small good" data-act="open" ${cave && dragons >= 2 ? '' : 'disabled'}>
        ${cave ? 'Open the cave' : 'Not built'}
      </button>
    </div>`);
  cardActions.open = () => setTab('breed');
}

// ---- hatchery
function renderHatcheryCard(uid) {
  const waiting = waitingCount(state);
  const eggs = state.pending;
  const ready = eggs.filter((e) => eggReady(e));
  showCard(`
    <div class="oc-title">Hatchery</div>
    <div class="oc-sub">Buy eggs here. Tap a finished egg to pick its habitat.${
  waiting ? ` · ${waiting} waiting for a home` : ''}</div>
    ${eggs.length ? `<div class="egg-row">${eggs.map((e) => {
    const def = SPECIES[e.species];
    const isReady = eggReady(e);
    return `<div class="egg-chip ${isReady ? 'ready' : ''}" data-hatch="${e.uid}">
        ${eggImg(def)}
        <span class="ec-time">${isReady ? 'Hatch' : `${eggSecondsLeft(e)}s`}</span>
      </div>`;
  }).join('')}</div>` : ''}
    <div class="oc-actions">
      <button class="btn-small" data-act="buy">Buy egg</button>
      <button class="btn-small" data-act="hatch" ${ready.length ? '' : 'disabled'}>
        ${ready.length ? 'Hatch' : eggs.length ? `${Math.min(...eggs.map((e) => eggSecondsLeft(e)))}s` : 'No eggs'}
      </button>
    </div>`);

  el.objCard.querySelectorAll('[data-hatch]').forEach((chip) => {
    chip.onclick = (ev) => { ev.stopPropagation(); startHatch(chip.dataset.hatch); };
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
    ? `${crop.name} · ${ripe ? 'ripe' : `${cropSecondsLeft(b)}s left`}`
    : 'Nothing planted. Grow food, then feed your dragons.'}</div>
    ${crop ? `<div class="crop-bar"><i id="crop-fill" style="width:${cropPercent(b)}%"></i></div>` : ''}
    <div class="oc-actions">
      ${crop
    ? `<button class="btn-small ${ripe ? 'good' : ''}" data-act="harvest" ${ripe ? '' : 'disabled'} id="harvest-btn">
           ${ripe ? `Harvest +${crop.food}` : `${cropSecondsLeft(b)}s`}
         </button>`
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
    const cant = state.gold < def.eggCost;
    return `<div class="sheet-item ${cant ? 'cant' : ''}" data-pick="${id}">
      ${eggImg(def)}
      <span class="si-name">${def.name}</span>
      <span class="si-lv">${owned ? 'Owned · ' : ''}${fmt(def.eggCost)} gold</span>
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
    const cant = state.gold < crop.cost;
    return `<div class="sheet-item ${cant ? 'cant' : ''}" data-pick="${id}">
      <span class="crop-dot" style="background:${crop.color}"></span>
      <span class="si-name">${crop.name}</span>
      <span class="si-lv">${crop.cost} gold · ${crop.seconds}s</span>
      <span class="si-lv">+${crop.food} food</span>
    </div>`;
  }).join('');
  openSheet('Grow food', items, (id) => {
    const res = plantCrop(state, farmUid, id);
    closeSheet();
    if (res.error) { toast(res.error); return; }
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
    const cant = state.gold < def.cost;
    const owned = def.unique && state.buildings.some((b) => b.type === type);
    return `<button class="build-tile ${cant ? 'cant' : ''}${owned ? ' owned' : ''}" data-type="${type}">
        <img class="bt-img" src="${def.sprite}" alt="" style="filter:${def.tint || 'none'}">
        <span class="bt-name">${def.name}</span>
        <span class="bt-desc">${owned ? 'Already built' : def.desc}</span>
        <span class="bt-cost"><span class="coin-icon"></span>${fmt(def.cost)}</span>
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
  for (const t of el.dock.querySelectorAll('.tab')) {
    t.classList.toggle('active', t.dataset.tab === lit);
  }
  $('#screen-build').hidden = name !== 'build';
  $('#screen-breed').hidden = name !== 'breed';
  $('#screen-codex').hidden = name !== 'codex';
  closeSheet();
  clearSelection();
  if (name === 'build') renderBuildScreen();
  if (name === 'breed') renderBreed();
  if (name === 'codex') renderCodex();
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
      <span class="egg-time">${ready ? 'Hatch' : `${eggSecondsLeft(e)}s`}</span>
    </div>`;
  }).join('') || '<span style="font-size:12px;color:#8a6338">No eggs waiting</span>';

  $('#btn-breed').disabled = !(selA && selB && preview.length);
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
  toast(`${SPECIES[res.egg.species].name} egg laid. ${CONFIG.breedSeconds}s to hatch`);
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
  $('#codex-count').textContent = `${codexCount(state)} / ${totalSpecies()}`;
  const filters = [
    { id: 'all', label: 'All' },
    ...ELEMENT_ORDER.map((e) => ({ id: e, label: ELEMENTS[e].name })),
    { id: 'rare', label: 'Rare+' },
  ];
  $('#codex-filter').innerHTML = filters.map((f) => `
    <button class="filter-chip${codexFilter === f.id ? ' on' : ''}" data-filter="${f.id}">${f.label}</button>`)
    .join('');
  $('#codex-filter').querySelectorAll('[data-filter]').forEach((b) => {
    b.onclick = () => { codexFilter = b.dataset.filter; renderCodex(); };
  });

  let list = Object.entries(SPECIES);
  if (codexFilter === 'rare') list = list.filter(([, d]) => d.rarity !== 'Common');
  else if (codexFilter !== 'all') list = list.filter(([, d]) => d.elements.includes(codexFilter));
  list.sort((a, b) => a[1].tier - b[1].tier || a[1].name.localeCompare(b[1].name));

  $('#codex-grid').innerHTML = list.map(([id, def]) => {
    const known = !!state.codex[id];
    return `<div class="codex-card ${known ? '' : 'locked'}">
      ${dragonImg(def, '', true)}
      <span class="cc-name">${known ? def.name : '???'}</span>
      <span class="cc-els">${def.elements.map((e) => badge(e)).join('')}</span>
      <span class="cc-rar" style="color:${RARITY[def.rarity].deep}">${def.rarity}</span>
    </div>`;
  }).join('') || '<p class="sheet-empty">Nothing here yet.</p>';
}

// ------------------------------------------------------------------ live refresh
export function tickCard() {
  if (!selectedUid || el.objCard.hidden) return;
  const b = state.buildings.find((o) => o.uid === selectedUid);
  if (b) {
    if (b.type === 'nest') tickHatcheryCard();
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

function tickHatcheryCard() {
  for (const chip of el.objCard.querySelectorAll('[data-hatch]')) {
    const egg = state.pending.find((e) => e.uid === chip.dataset.hatch);
    if (!egg) continue;
    const ready = eggReady(egg);
    chip.classList.toggle('ready', ready);
    const label = chip.querySelector('.ec-time');
    const text = ready ? 'Hatch' : `${eggSecondsLeft(egg)}s`;
    if (label.textContent !== text) label.textContent = text;
  }
  const btn = el.objCard.querySelector('[data-act="hatch"]');
  if (!btn) return;
  const ready = state.pending.filter((e) => eggReady(e));
  btn.disabled = ready.length === 0;
  const text = ready.length ? 'Hatch'
    : state.pending.length ? `${Math.min(...state.pending.map((e) => eggSecondsLeft(e)))}s` : 'No eggs';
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
  const text = ripe ? `Harvest +${crop.food}` : `${cropSecondsLeft(b)}s`;
  if (btn.textContent.trim() !== text) btn.textContent = text;
  const sub = el.objCard.querySelector('.oc-sub');
  const subText = `${crop.name} · ${ripe ? 'ripe' : `${cropSecondsLeft(b)}s left`}`;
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
    const text = ready ? 'Hatch' : `${eggSecondsLeft(egg)}s`;
    if (label.textContent !== text) label.textContent = text;
  }
}

// ------------------------------------------------------------------ misc
function bindMisc() {
  el.collectAll.onclick = collectEverything;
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
          ${state.dragons.length} dragons · ${codexCount(state)} of ${totalSpecies()} species ·
          ${state.buildings.length} buildings<br>
          ${fmt(state.gold)} gold · ${fmt(state.food)} food · ${cleared} trees cleared
        </p>
        <button class="btn-primary wide" id="set-close" style="margin-bottom:8px">Keep playing</button>
        <button class="btn-small danger" id="set-reset" style="width:100%">Start a new island</button>
      </div>`;
    $('#set-close').onclick = () => { el.modal.hidden = true; el.modal.innerHTML = ''; };
    $('#set-reset').onclick = () => {
      if (!confirm('Wipe everything and start over?')) return;
      hooks.reset?.();
    };
  };
  setInterval(() => {
    updateBubbles();
    tickBreedTimers();
  }, 1000);
}

let toastTimer = null;
export function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 1900);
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
