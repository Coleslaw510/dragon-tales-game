// Dragon Tales — DOM rendering and touch interaction.

import {
  SPECIES, BUILDINGS, ELEMENTS, ELEMENT_ORDER, ELEMENT_ICON, CONFIG, BUILD_BOUNDS,
} from './data.js';
import {
  collectFrom, collectAll, pendingTotal, addBuilding, moveBuilding, removeBuilding,
  breedPreview, breedUnion, startBreed, hatch, eggReady, eggSecondsLeft, codexCount,
  totalSpecies, placementProblem, randomSpotNear, buyEgg, assignHomes, habitatLoad,
  waitingCount, snapX, snapY,
} from './state.js';
import { camera, screenToWorld, worldToScreen, setPanLocked } from './world.js';

const $ = (sel) => document.querySelector(sel);
const el = {};

let state = null;
let hooks = {};
const nodes = new Map(); // uid -> element
let selectedUid = null;
let selA = null;
let selB = null;
let pickingSlot = null;
let wanderTimer = null;

const fmt = (n) => Math.floor(n).toLocaleString('en-US');

// Dragons without art yet fall back to a silhouette instead of a broken image.
const PLACEHOLDER = 'art/build/dragon-placeholder.png';
const FALLBACK = `onerror="this.onerror=null;this.src='${PLACEHOLDER}';this.classList.add('is-placeholder')"`;

function elIcon(name, cls = '') {
  const stroke = name === 'air' || name === 'light';
  const attrs = stroke
    ? 'fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'
    : 'fill="#fff"';
  return `<svg class="${cls}" viewBox="0 0 24 24" ${attrs}><path d="${ELEMENT_ICON[name]}"/></svg>`;
}

function badge(name) {
  const e = ELEMENTS[name];
  return `<span class="cc-el" style="background:${e.color};border-color:${e.deep}">${elIcon(name)}</span>`;
}

// ------------------------------------------------------------------ setup
export function initUI(theState, theHooks) {
  state = theState;
  hooks = theHooks;
  el.objects = $('#objects');
  el.gold = $('#gold-value');
  el.eggs = $('#egg-value');
  el.goldCounter = $('#gold-counter');
  el.collectAll = $('#btn-collect-all');
  el.trayNote = $('#tray-note');
  el.buildDot = $('#build-dot');
  el.collectAllAmount = $('#collect-all-amount');
  el.tray = $('#tray');
  el.trayRail = $('#tray-rail');
  el.objCard = $('#obj-card');
  el.dock = $('#dock');
  el.sheet = $('#sheet');
  el.sheetList = $('#sheet-list');
  el.modal = $('#modal');
  el.toast = $('#toast');

  bindDock();
  bindTray();
  bindSheet();
  bindObjectGestures();
  bindMisc();
  startWandering();
}

// ------------------------------------------------------------------ HUD
export function renderHud() {
  el.gold.textContent = fmt(state.gold);
  if (el.buildDot) el.buildDot.hidden = !state.dragons.some((d) => !d.home);
  el.eggs.textContent = state.pending.filter((e) => eggReady(e)).length;
  const total = pendingTotal(state);
  // below a handful of coins the button is just noise
  if (total >= 5) {
    el.collectAll.hidden = false;
    el.collectAllAmount.textContent = fmt(total);
  } else {
    el.collectAll.hidden = true;
  }
}

export function pulseCounter() {
  el.goldCounter.classList.remove('pulse');
  void el.goldCounter.offsetWidth;
  el.goldCounter.classList.add('pulse');
}

// ------------------------------------------------------------------ objects
function bubbleFor(obj) {
  const amount = Math.floor(obj.gold || 0);
  if (amount < 5) return null;
  return `<div class="bubble"><span class="coin-icon"></span>${fmt(amount)}</div>`;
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
      node.innerHTML = `<img alt="" draggable="false">`;
      el.objects.appendChild(node);
      nodes.set(b.uid, node);
    }
    const def = BUILDINGS[b.type];
    const img = node.querySelector('img');
    if (img.getAttribute('src') !== def.sprite) img.src = def.sprite;
    node.style.width = `${def.w}px`;
    node.style.left = `${b.x}px`;
    node.style.top = `${b.y}px`;
    node.style.zIndex = String(Math.round(b.y));
    node.classList.toggle('is-selected', selectedUid === b.uid);
    setBubble(node, bubbleFor(b));
  }

  for (const d of state.dragons) {
    if (!d.home) continue; // waiting inside the hatchery, not on the island
    seen.add(d.uid);
    let node = nodes.get(d.uid);
    if (!node) {
      node = document.createElement('div');
      node.className = 'dragon';
      node.dataset.uid = d.uid;
      node.dataset.kind = 'dragon';
      node.innerHTML = `<img alt="" draggable="false">`;
      el.objects.appendChild(node);
      nodes.set(d.uid, node);
      node.style.left = `${d.x}px`;
      node.style.top = `${d.y}px`;
    }
    const def = SPECIES[d.species];
    const img = node.querySelector('img');
    img.onerror = () => { img.onerror = null; img.src = PLACEHOLDER; img.classList.add('is-placeholder'); };
    if (img.getAttribute('src') !== def.sprite) {
      img.classList.remove('is-placeholder');
      img.src = def.sprite;
    }
    if (node.style.left !== `${d.x}px`) node.style.left = `${d.x}px`;
    if (node.style.top !== `${d.y}px`) node.style.top = `${d.y}px`;
    node.style.zIndex = String(Math.round(d.y));
    setBubble(node, bubbleFor(d));
  }

  for (const [uid, node] of nodes) {
    if (!seen.has(uid)) {
      node.remove();
      nodes.delete(uid);
    }
  }
}

function setBubble(node, html) {
  const existing = node.querySelector('.bubble');
  if (!html) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    if (existing.dataset.amount !== html) {
      existing.outerHTML = html;
      node.querySelector('.bubble').dataset.amount = html;
    }
    return;
  }
  node.insertAdjacentHTML('beforeend', html);
  node.querySelector('.bubble').dataset.amount = html;
}

export function updateBubbles() {
  for (const b of state.buildings) {
    const node = nodes.get(b.uid);
    if (node) setBubble(node, bubbleFor(b));
  }
  for (const d of state.dragons) {
    const node = nodes.get(d.uid);
    if (node) setBubble(node, bubbleFor(d));
  }
  renderHud();
}

// ------------------------------------------------------------------ wandering
// Dragons stay in the habitat they were assigned to. They idle, they do not roam.
function startWandering() {
  if (wanderTimer) clearInterval(wanderTimer);
  wanderTimer = null;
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

export function collectObject(uid) {
  const obj = state.dragons.find((d) => d.uid === uid)
    ?? state.buildings.find((b) => b.uid === uid);
  if (!obj) return;
  const node = nodes.get(uid);
  const amount = collectFrom(state, obj);
  if (amount <= 0) {
    if (node) {
      node.classList.add('is-tapped');
      setTimeout(() => node.classList.remove('is-tapped'), 460);
    }
    return;
  }
  if (node) {
    node.classList.add('is-tapped');
    setTimeout(() => node.classList.remove('is-tapped'), 460);
    const r = node.getBoundingClientRect();
    floatText(r.left + r.width / 2, r.top + r.height * 0.25, `+${fmt(amount)}`);
    flyCoins(node, amount);
  }
  updateBubbles();
  renderHud();
  hooks.save?.();
}

function collectEverything() {
  const total = collectAll(state);
  if (total > 0) {
    const r = el.collectAll.getBoundingClientRect();
    floatText(r.left + r.width / 2, r.top, `+${fmt(total)}`);
    flyCoins(el.collectAll, total);
    pulseCounter();
  }
  updateBubbles();
  renderHud();
  hooks.save?.();
}

// ------------------------------------------------------------------ gestures on objects
function bindObjectGestures() {
  const viewport = $('#viewport');
  let drag = null;

  const onPointerDown = (e) => {
    const buildingEl = e.target.closest('.building');
    const dragonEl = e.target.closest('.dragon');
    const target = buildingEl ?? dragonEl;
    if (!target) return;
    const uid = target.dataset.uid;
    drag = {
      uid,
      node: target,
      kind: buildingEl ? 'building' : 'dragon',
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      origin: null,
    };
    if (buildingEl) {
      const b = state.buildings.find((o) => o.uid === uid);
      drag.origin = { x: b.x, y: b.y };
      target.style.transition = 'none';
      setPanLocked(true);
      target.setPointerCapture?.(e.pointerId);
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
        document.querySelector('#world').classList.add('snapping');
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
    }
  };

  const onPointerUp = () => {
    setPanLocked(false);
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.kind === 'dragon') {
      if (!d.moved) collectObject(d.uid);
      return;
    }
    const b = state.buildings.find((o) => o.uid === d.uid);
    d.node.classList.remove('is-dragging');
    document.querySelector('#world').classList.remove('snapping');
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

// ------------------------------------------------------------------ selection card
export function clearSelection() {
  selectedUid = null;
  el.objCard.hidden = true;
  el.objCard.innerHTML = '';
  renderObjects();
}

function selectBuilding(uid) {
  selectedUid = uid;
  const b = state.buildings.find((o) => o.uid === uid);
  if (!b) return;
  const def = BUILDINGS[b.type];
  if (b.type === 'nest') { renderHatcheryCard(uid); return; }
  const amount = Math.floor(b.gold || 0);
  const canRemove = !def.unique;
  el.objCard.innerHTML = `
    <div class="oc-title">
      ${def.element ? `<span class="cc-el" style="background:${ELEMENTS[def.element].color};border-color:${ELEMENTS[def.element].deep}">${elIcon(def.element)}</span>` : ''}
      ${def.name}
    </div>
    <div class="oc-sub">${def.desc}${def.cap ? ` · ${habitatLoad(state, uid)}/${def.cap} dragons` : ''}</div>
    <div class="oc-actions">
      <button class="btn-small" data-act="collect" ${amount < 1 ? 'disabled' : ''}>
        ${amount >= 1 ? `Collect ${fmt(amount)}` : 'Nothing yet'}
      </button>
      ${canRemove ? '<button class="btn-small danger" data-act="remove">Remove</button>' : '<button class="btn-small" data-act="hint">Drag to move</button>'}
    </div>
  `;
  el.objCard.hidden = false;
  el.objCard.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'collect') collectObject(uid);
    if (act === 'remove') {
      const refund = removeBuilding(state, uid);
      if (refund >= 0) toast(`Removed. +${fmt(refund)} back`);
      clearSelection();
      renderObjects();
      renderHud();
      hooks.save?.();
    }
    if (act === 'hint') toast('Press and drag the hatchery to move it');
  };
  renderObjects();
}

// ------------------------------------------------------------------ hatchery
function renderHatcheryCard(uid) {
  const waiting = waitingCount(state);
  const eggs = state.pending;
  const ready = eggs.filter((e) => eggReady(e));
  el.objCard.innerHTML = `
    <div class="oc-title">Hatchery</div>
    <div class="oc-sub">Eggs hatch here.${waiting ? ` · ${waiting} waiting for a habitat` : ''}</div>
    ${eggs.length ? `<div class="egg-row">${eggs.map((e) => {
    const def = SPECIES[e.species];
    const isReady = eggReady(e);
    return `<div class="egg-chip ${isReady ? 'ready' : ''}" data-hatch="${e.uid}">
        <img src="${def.egg}" alt="" style="filter:${def.tint || 'none'}">
        <span class="ec-time">${isReady ? 'Tap' : `${eggSecondsLeft(e)}s`}</span>
      </div>`;
  }).join('')}</div>` : ''}
    <div class="oc-actions">
      <button class="btn-small" data-act="buy">Buy egg · ${CONFIG.eggCost}</button>
      <button class="btn-small" data-act="hatch" ${ready.length ? '' : 'disabled'}>
        ${ready.length ? 'Hatch' : eggs.length ? `${Math.min(...eggs.map((e) => eggSecondsLeft(e)))}s` : 'No eggs'}
      </button>
    </div>`;
  el.objCard.hidden = false;
  el.objCard.onclick = (e) => {
    const chip = e.target.closest('[data-hatch]');
    if (chip) { doHatch(chip.dataset.hatch); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'buy') openEggShop();
    if (act === 'hatch') {
      const egg = state.pending.find((x) => eggReady(x));
      if (egg) doHatch(egg.uid);
    }
  };
  renderObjects();
}

export function openEggShop() {
  pickingSlot = 'egg';
  const bases = Object.entries(SPECIES).filter(([, d]) => d.elements.length === 1);
  el.sheetList.innerHTML = bases.map(([id, def]) => `
    <div class="sheet-item" data-egg-buy="${id}">
      <img src="${def.egg}" alt="" style="filter:${def.tint || 'none'}">
      <span class="si-name">${def.name}</span>
      <span class="si-lv">${fmt(CONFIG.eggCost)} embers</span>
    </div>`).join('');
  el.sheetList.querySelectorAll('[data-egg-buy]').forEach((node) => {
    node.onclick = () => {
      const res = buyEgg(state, node.dataset.eggBuy);
      closeSheet();
      if (res.error) { toast(res.error); return; }
      toast(`${SPECIES[res.egg.species].name} egg added to the hatchery`);
      renderHud();
      if (selectedUid) selectBuilding(selectedUid);
      hooks.save?.();
    };
  });
  el.sheet.hidden = false;
}

// ------------------------------------------------------------------ tray
function bindTray() {
  el.trayRail.addEventListener('click', (e) => {
    const card = e.target.closest('.build-card');
    if (!card) return;
    const type = card.dataset.type;
    const def = BUILDINGS[type];
    if (state.gold < def.cost) { toast('Not enough embers'); return; }
    // place at the middle of what the player is looking at
    const vp = $('#viewport');
    const rect = vp.getBoundingClientRect();
    const center = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    let spot = { x: Math.round(center.x), y: Math.round(center.y) };
    if (placementProblem(state, type, spot.x, spot.y)) spot = findFreeSpot(type, spot);
    if (!spot) { toast('No room here. Pan the island and try again'); return; }
    const res = addBuilding(state, type, spot.x, spot.y);
    if (res.error) { toast(res.error); return; }
    closeTray();
    renderObjects();
    renderHud();
    selectBuilding(res.building.uid);
    toast('Drag it where you want it');
    state.tutorial.built = true;
    hooks.save?.();
  });
}

// Spiral outward from the middle of the screen until something fits.
function findFreeSpot(type, start) {
  for (let ring = 1; ring <= 7; ring += 1) {
    for (let a = 0; a < 12; a += 1) {
      const angle = (a / 12) * Math.PI * 2;
      const x = Math.round(start.x + Math.cos(angle) * 95 * ring);
      const y = Math.round(start.y + Math.sin(angle) * 75 * ring);
      if (!placementProblem(state, type, x, y)) return { x, y };
    }
  }
  return null;
}

export function openTray() {
  el.trayRail.innerHTML = Object.entries(BUILDINGS)
    .filter(([, def]) => !def.unique)
    .map(([type, def]) => `
      <div class="build-card ${state.gold < def.cost ? 'cant' : ''}" data-type="${type}">
        <img src="${def.sprite}" alt="" ${FALLBACK}>
        <span class="bc-name">${def.name.replace(' Habitat', '')}</span>
        <span class="bc-cost"><span class="coin-icon"></span>${fmt(def.cost)}</span>
      </div>`).join('');
  const waiting = state.dragons.filter((d) => !d.home).length;
  el.trayNote.hidden = waiting === 0;
  el.trayNote.textContent = waiting
    ? `${waiting} dragon${waiting > 1 ? 's are' : ' is'} waiting for a home. Build a habitat matching its element.`
    : '';
  el.tray.hidden = false;
  clearSelection();
}

export function closeTray() {
  el.tray.hidden = true;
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
  for (const t of el.dock.querySelectorAll('.tab')) {
    t.classList.toggle('active', t.dataset.tab === name);
  }
  if (name === 'build') {
    openTray();
    return;
  }
  closeTray();
  $('#screen-nest').hidden = name !== 'nest';
  $('#screen-codex').hidden = name !== 'codex';
  clearSelection();
  if (name === 'nest') renderNest();
  if (name === 'codex') renderCodex();
  if (name === 'island') { renderObjects(); renderHud(); }
}

// ------------------------------------------------------------------ nest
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
  img.style.display = 'block';
  img.onerror = () => { img.onerror = null; img.src = PLACEHOLDER; img.classList.add('is-placeholder'); };
  img.classList.remove('is-placeholder');
  img.src = SPECIES[id].sprite;
  label.textContent = SPECIES[id].name;
  node.classList.add('filled');
}

export function renderNest() {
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
        <img src="${def.sprite}" alt="" ${FALLBACK}>
        <span class="pc-name">${known ? def.name : '???'}</span>
        <span class="pc-chance">${Math.round(p.chance * 100)}%</span>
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

  const eggs = $('#nest-eggs');
  eggs.innerHTML = state.pending.map((e) => {
    const ready = eggReady(e);
    const def = SPECIES[e.species];
    return `<div class="egg-card ${ready ? 'ready' : ''}" data-egg="${e.uid}">
      <img src="${def.egg}" alt="" style="filter:${def.tint || 'none'}">
      <span class="egg-time">${ready ? 'Tap!' : `${eggSecondsLeft(e)}s`}</span>
    </div>`;
  }).join('') || '<span style="font-size:12px;color:#8a6338">No eggs in the nest yet</span>';

  $('#btn-breed').disabled = !(selA && selB && preview.length);
}

// Same idea for the hatchery card: update numbers, never rebuild the node.
export function tickHatchery() {
  if (!selectedUid) return;
  const b = state.buildings.find((o) => o.uid === selectedUid);
  if (!b || b.type !== 'nest') return;
  const card = el.objCard;
  if (card.hidden) return;
  for (const chip of card.querySelectorAll('[data-hatch]')) {
    const egg = state.pending.find((e) => e.uid === chip.dataset.hatch);
    if (!egg) continue;
    const ready = eggReady(egg);
    chip.classList.toggle('ready', ready);
    const label = chip.querySelector('.ec-time');
    const text = ready ? 'Tap' : `${eggSecondsLeft(egg)}s`;
    if (label.textContent !== text) label.textContent = text;
  }
  const btn = card.querySelector('[data-act="hatch"]');
  if (!btn) return;
  const ready = state.pending.filter((e) => eggReady(e));
  btn.disabled = ready.length === 0;
  const text = ready.length ? 'Hatch'
    : state.pending.length ? `${Math.min(...state.pending.map((e) => eggSecondsLeft(e)))}s` : 'No eggs';
  if (btn.textContent.trim() !== text) btn.textContent = text;
}

// Timers tick in place so the list never rebuilds under a finger.
export function tickNestTimers() {
  const eggs = $('#nest-eggs');
  if (!eggs || $('#screen-nest').hidden) return;
  for (const card of eggs.querySelectorAll('[data-egg]')) {
    const egg = state.pending.find((e) => e.uid === card.dataset.egg);
    if (!egg) continue;
    const ready = eggReady(egg);
    card.classList.toggle('ready', ready);
    const label = card.querySelector('.egg-time');
    const text = ready ? 'Tap!' : `${eggSecondsLeft(egg)}s`;
    if (label.textContent !== text) label.textContent = text;
  }
}

function bindSheet() {
  $('#sheet-close').onclick = closeSheet;
  el.sheet.addEventListener('click', (e) => { if (e.target === el.sheet) closeSheet(); });
  $('#slot-a').onclick = () => openSheet('a');
  $('#slot-b').onclick = () => openSheet('b');
  $('#btn-breed').onclick = doBreed;
  $('#nest-eggs').addEventListener('click', (e) => {
    const card = e.target.closest('[data-egg]');
    if (card) doHatch(card.dataset.egg);
  });
}

function openSheet(slot) {
  pickingSlot = slot;
  const species = [...new Set(state.dragons.map((d) => d.species))];
  el.sheetList.innerHTML = species.map((id) => {
    const def = SPECIES[id];
    const picked = (slot === 'a' ? selA : selB) === id;
    return `<div class="sheet-item ${picked ? 'picked' : ''}" data-species="${id}">
      <img src="${def.sprite}" alt="" ${FALLBACK}>
      <span class="si-name">${def.name}</span>
      <span class="si-lv">${def.elements.map((e) => ELEMENTS[e].name).join(' · ')}</span>
    </div>`;
  }).join('');
  el.sheetList.querySelectorAll('[data-species]').forEach((node) => {
    node.onclick = () => {
      const id = node.dataset.species;
      if (pickingSlot === 'a') selA = id; else selB = id;
      closeSheet();
      renderNest();
    };
  });
  el.sheet.hidden = false;
}

function closeSheet() {
  el.sheet.hidden = true;
}

function doBreed() {
  const res = startBreed(state, selA, selB);
  if (!res) return;
  if (res.error) { toast(res.error); return; }
  state.tutorial.bred = true;
  renderNest();
  renderHud();
  hooks.save?.();
  toast(`${SPECIES[res.egg.species].name} egg laid. ${CONFIG.breedSeconds}s to hatch`);
}

function doHatch(eggUid) {
  const res = hatch(state, eggUid);
  if (!res) { toast('Not ready yet'); return; }
  renderNest();
  renderObjects();
  renderHud();
  if (selectedUid) selectBuilding(selectedUid);
  hooks.save?.();
  showReveal(res);
}

export function showReveal(res) {
  const def = SPECIES[res.species];
  el.modal.hidden = false;
  el.modal.innerHTML = `
    <div class="modal-card">
      ${res.isNew ? '<div class="modal-badge">New species</div>' : ''}
      <img class="big" src="${def.sprite}" alt="" ${FALLBACK}>
      <h2>${def.name}</h2>
      <div class="modal-els">${def.elements.map((e) => badge(e)).join('')}</div>
      <p>${def.blurb}</p>
      ${res.housed === false ? '<p style="color:#b3341c;font-weight:600">Needs a habitat. Build one that matches its element and it will move in.</p>' : ''}
      <button class="btn-primary wide" id="reveal-ok">Lovely</button>
    </div>`;
  $('#reveal-ok').onclick = () => { el.modal.hidden = true; el.modal.innerHTML = ''; };
}

// ------------------------------------------------------------------ codex
export function renderCodex() {
  $('#codex-count').textContent = `${codexCount(state)} / ${totalSpecies()}`;
  const list = Object.entries(SPECIES)
    .sort((a, b) => a[1].tier - b[1].tier || a[1].name.localeCompare(b[1].name));
  $('#codex-grid').innerHTML = list.map(([id, def]) => {
    const known = !!state.codex[id];
    return `<div class="codex-card ${known ? '' : 'locked'}">
      <img src="${def.sprite}" alt="" ${FALLBACK}>
      <span class="cc-name">${known ? def.name : '???'}</span>
      <span class="cc-els">${known ? def.elements.map((e) => badge(e)).join('') : ''}</span>
    </div>`;
  }).join('');
}

// ------------------------------------------------------------------ misc
function bindMisc() {
  el.collectAll.onclick = collectEverything;
  document.querySelectorAll('[data-close]').forEach((b) => {
    b.onclick = () => setTab('island');
  });
  $('#btn-settings').onclick = () => {
    el.modal.hidden = false;
    el.modal.innerHTML = `
      <div class="modal-card">
        <h2>Dragon Tales</h2>
        <p>Proof of concept. Your island saves automatically on this device.</p>
        <p style="font-size:12px;color:#a07840">
          ${state.dragons.length} dragons · ${state.buildings.length} buildings · ${fmt(state.gold)} embers
        </p>
        <button class="btn-primary wide" id="set-close" style="margin-bottom:8px">Keep playing</button>
        <button class="btn-small danger" id="set-reset" style="width:100%">Start a new island</button>
      </div>`;
    $('#set-close').onclick = () => { el.modal.hidden = true; el.modal.innerHTML = ''; };
    $('#set-reset').onclick = () => {
      if (!confirm('Wipe this island and start over?')) return;
      hooks.reset?.();
    };
  };
  // keep egg timers alive while the nest is open
  setInterval(() => {
    tickNestTimers();
    tickHatchery();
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

export function centerOnObject(uid) {
  const obj = state.buildings.find((b) => b.uid === uid) ?? state.dragons.find((d) => d.uid === uid);
  if (!obj) return;
  const s = worldToScreen(obj.x, obj.y);
  const rect = $('#viewport').getBoundingClientRect();
  camera.x += rect.left + rect.width / 2 - s.x;
  camera.y += rect.top + rect.height / 2 - s.y;
  import('./world.js').then((m) => m.apply());
}
