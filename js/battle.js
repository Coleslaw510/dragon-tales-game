// Dragon Tales — turn-based battles. Pure logic, no DOM.
//
// Each dragon fights with three moves: Tackle (always), one move per element it
// carries, and Guard for single-element dragons. Elements are strong against
// the pairings in data.js, so type matters but never decides a fight on its own.

import {
  SPECIES, BATTLE, STRONG_AGAINST, ELEMENT_MOVE, TACKLE, GUARD, RARITY, ELEMENTS,
} from './data.js';
import { addPlayerXp, playerLevel } from './state.js';

const RARITY_HP = { Common: 0, Rare: 12, Epic: 26, Legendary: 44 };
const RARITY_WEIGHT = { Common: 10, Rare: 4, Epic: 1.6, Legendary: 0.5 };

export const dragonHp = (dragon) => 60
  + (dragon.level || 1) * 12
  + (RARITY_HP[SPECIES[dragon.species]?.rarity] ?? 0);

function movesFor(speciesId) {
  const els = SPECIES[speciesId]?.elements ?? [];
  const moves = [{ ...TACKLE, element: null, kind: 'hit' }];
  for (const el of els) {
    const m = ELEMENT_MOVE[el];
    if (m) moves.push({ ...m, element: el, kind: 'hit' });
  }
  if (els.length < 2) moves.push({ ...GUARD, element: null, kind: 'heal', uses: 0, maxUses: 1 });
  return moves;
}

export function combatant(dragon, side) {
  const def = SPECIES[dragon.species];
  const maxHp = dragonHp(dragon);
  return {
    uid: dragon.uid,
    species: dragon.species,
    name: def?.name || 'Dragon',
    elements: def?.elements ?? [],
    rarity: def?.rarity || 'Common',
    level: dragon.level || 1,
    maxHp,
    hp: maxHp,
    moves: movesFor(dragon.species),
    side,
  };
}

// 1.5x when the move's element beats one of the defender's, 0.75x the other way.
export function effectiveness(element, defenderElements) {
  if (!element) return 1;
  let strong = false;
  let weak = false;
  for (const el of defenderElements) {
    if ((STRONG_AGAINST[element] || []).includes(el)) strong = true;
    if ((STRONG_AGAINST[el] || []).includes(element)) weak = true;
  }
  if (strong && !weak) return 1.5;
  if (weak && !strong) return 0.75;
  return 1;
}

export const effectivenessLabel = (eff) => {
  if (eff > 1) return 'super effective';
  if (eff < 1) return 'not very effective';
  return '';
};

export function damageOf(attacker, move, defender, roll = Math.random()) {
  if (move.kind === 'heal') return 0;
  const eff = effectiveness(move.element, defender.elements);
  const base = (move.power + attacker.level * 2.2) * (attacker.atkMul ?? 1);
  return Math.max(1, Math.round(base * eff * (0.9 + roll * 0.2)));
}

export const active = (battle, side) => {
  const list = side === 'team' ? battle.team : battle.foes;
  const idx = side === 'team' ? battle.teamIdx : battle.foeIdx;
  return list[idx] || null;
};

export const sideAlive = (battle, side) => (side === 'team' ? battle.team : battle.foes)
  .some((u) => u.hp > 0);

// ------------------------------------------------------------------ setup
export function battleGate(state) {
  const level = playerLevel(state);
  if (level < BATTLE.unlockLevel) return { ok: false, reason: `Reach level ${BATTLE.unlockLevel}` };
  const ready = eligibleDragons(state);
  if (!ready.length) return { ok: false, reason: `Dragons must be level ${BATTLE.minDragonLevel}+` };
  return { ok: true, reason: '' };
}

export function eligibleDragons(state) {
  return state.dragons.filter((d) => (d.level || 1) >= BATTLE.minDragonLevel);
}

function pickFoes(state, teamLevel) {
  const pool = Object.keys(SPECIES).filter((id) => (SPECIES[id].unlock || 1) <= playerLevel(state) + 1);
  const weighted = [];
  for (const id of pool) {
    const w = RARITY_WEIGHT[SPECIES[id].rarity] ?? 1;
    const n = Math.max(1, Math.round(w * 2));
    for (let i = 0; i < n; i += 1) weighted.push(id);
  }
  const count = Math.min(3, Math.max(2, Math.round(teamLevel / 4)));
  const foes = [];
  const used = new Set();
  for (let i = 0; i < count; i += 1) {
    let id = weighted[Math.floor(Math.random() * weighted.length)];
    let guard = 0;
    while (used.has(id) && guard < 30) { id = weighted[Math.floor(Math.random() * weighted.length)]; guard += 1; }
    used.add(id);
    const spread = Math.floor(Math.random() * 3) - 1;
    const level = Math.max(1, teamLevel - 1 + spread);
    const unit = combatant({ uid: `foe${i}`, species: id, level }, 'foes');
    unit.atkMul = 0.78;      // wild dragons swing a little softer than yours
    foes.push(unit);
  }
  return foes;
}

export function makeBattle(state, uids) {
  const dragons = uids
    .map((uid) => state.dragons.find((d) => d.uid === uid))
    .filter((d) => d && (d.level || 1) >= BATTLE.minDragonLevel)
    .slice(0, BATTLE.teamSize);
  if (!dragons.length) return null;
  const team = dragons.map((d) => combatant(d, 'team'));
  const avg = Math.round(team.reduce((n, u) => n + u.level, 0) / team.length);
  const foes = pickFoes(state, avg);
  const foeAvg = Math.round(foes.reduce((n, u) => n + u.level, 0) / foes.length);
  return {
    team,
    foes,
    teamIdx: 0,
    foeIdx: 0,
    turn: 'player',
    log: [`A wild group of ${foes.length} dragons blocks the path.`],
    over: false,
    won: false,
    rewarded: false,
    reward: {
      gold: BATTLE.reward.gold + foeAvg * 18,
      gems: BATTLE.reward.gems + Math.floor(foeAvg / 2),
      xp: BATTLE.reward.xp + foeAvg * 4,
    },
  };
}

// ------------------------------------------------------------------ turns
function advance(battle, side) {
  const list = side === 'team' ? battle.team : battle.foes;
  const key = side === 'team' ? 'teamIdx' : 'foeIdx';
  if (list[battle[key]]?.hp > 0) return;
  const next = list.findIndex((u) => u.hp > 0);
  if (next === -1) return;
  battle[key] = next;
  battle.log.push(`${list[next].name} steps in.`);
}

export function useMove(battle, moveIndex) {
  if (!battle || battle.over || battle.turn !== 'player') return battle;
  const me = active(battle, 'team');
  const foe = active(battle, 'foes');
  if (!me || !foe) return battle;
  const move = me.moves[moveIndex];
  if (!move || !moveAvailable(move)) return battle;

  applyMove(battle, me, foe, move);
  if (!sideAlive(battle, 'foes')) return endBattle(battle, true);
  if (!sideAlive(battle, 'team')) return endBattle(battle, false);
  advance(battle, 'foes');

  battle.turn = 'foe';
  const foeNow = active(battle, 'foes');
  const meNow = active(battle, 'team');
  if (foeNow && meNow) {
    // Foes pick the strongest-looking option, with a little randomness.
    let best = 0;
    let bestScore = -1;
    foeNow.moves.forEach((m, i) => {
      if (!moveAvailable(m)) return;
      const score = (m.kind === 'heal'
        ? (foeNow.hp < foeNow.maxHp * 0.45 ? 26 : -10)
        : damageOf(foeNow, m, meNow, 1)) + Math.random() * 3;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    applyMove(battle, foeNow, meNow, foeNow.moves[best]);
  }
  if (!sideAlive(battle, 'team')) return endBattle(battle, false);
  if (!sideAlive(battle, 'foes')) return endBattle(battle, true);
  advance(battle, 'team');
  battle.turn = 'player';
  return battle;
}

export const moveAvailable = (move) => !(move.maxUses && (move.uses || 0) >= move.maxUses);

function applyMove(battle, attacker, defender, move) {
  if (move.maxUses) move.uses = (move.uses || 0) + 1;
  if (move.kind === 'heal') {
    const heal = Math.round(attacker.maxHp * move.heal);
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
    battle.log.push(`${attacker.name} uses ${move.name} and recovers ${heal} HP.`);
    return;
  }
  const dmg = damageOf(attacker, move, defender);
  defender.hp = Math.max(0, defender.hp - dmg);
  const eff = effectiveness(move.element, defender.elements);
  const tag = eff > 1 ? ' It is super effective!' : (eff < 1 ? ' It is not very effective.' : '');
  battle.log.push(`${attacker.name} uses ${move.name} on ${defender.name} for ${dmg}.${tag}`);
  if (defender.hp === 0) battle.log.push(`${defender.name} faints!`);
}

function endBattle(battle, won) {
  battle.over = true;
  battle.won = won;
  battle.log.push(won ? 'You win the fight!' : 'Your dragons are exhausted. You retreat.');
  return battle;
}

// Pay out once: gold and gems to the keeper, XP to every dragon that fought.
export function settleBattle(state, battle) {
  if (!battle || !battle.over || battle.rewarded) return null;
  battle.rewarded = true;
  if (!battle.won) {
    state.battles.losses += 1;
    addPlayerXp(state, Math.round(BATTLE.reward.xp / 2));
    return { won: false, gold: 0, gems: 0, xp: 0 };
  }
  state.battles.wins += 1;
  state.gold += battle.reward.gold;
  state.gems += battle.reward.gems;
  const per = Math.round(battle.reward.xp / battle.team.length);
  for (const u of battle.team) {
    const d = state.dragons.find((x) => x.uid === u.uid);
    if (!d) continue;
    d.xp = (d.xp || 0) + per;
    while (d.level < 20 && d.xp >= 20 + (d.level - 1) * 10) {
      d.xp -= 20 + (d.level - 1) * 10;
      d.level += 1;
    }
  }
  addPlayerXp(state, battle.reward.xp);
  return { won: true, ...battle.reward };
}

export const elementName = (el) => ELEMENTS[el]?.name || el;
export const rarityOf = (species) => RARITY[SPECIES[species]?.rarity] || null;
