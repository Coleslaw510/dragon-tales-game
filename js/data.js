// Dragon Tales — content. Authored data, no logic.

import { art } from './art.js';

// ------------------------------------------------------------------ world
// Three islands side by side. Each plate is 1600 x 2844; the gap is sky.
export const ISLAND_W = 1600;
export const ISLAND_H = 2844;
// Islands butt up against each other and cross-fade over the overlap, so panning
// reads as one continuous sky instead of plates floating in blue.
export const ISLAND_OVERLAP = 120;
export const ISLAND_STEP = ISLAND_W - ISLAND_OVERLAP;

export const ISLANDS = [
  { id: 'home', name: 'Home Island', x: 0, wild: false },
  { id: 'wild1', name: 'Wildwood', x: ISLAND_STEP, wild: true },
  { id: 'wild2', name: 'Tangleroot', x: ISLAND_STEP * 2, wild: true },
];

export const WORLD = {
  width: ISLAND_STEP * (ISLANDS.length - 1) + ISLAND_W,
  height: ISLAND_H,
};

// Buildable grass on one island, in island-local pixels. The wild plate is
// drawn with a jungle canopy across its top half, so its open grass sits lower.
export const GRID = { x: 80, y: 70 };
export const BUILD_BOUNDS = { x1: 175, y1: 445, x2: 1430, y2: 1775 };
export const WILD_BOUNDS = { x1: 175, y1: 1620, x2: 1430, y2: 2260 };

export const boundsFor = (island) => (island && island.wild ? WILD_BOUNDS : BUILD_BOUNDS);

// Trees block building on the wild islands until you pay to clear them.
export const TREE = { cost: 150, r: 72, sprite: art('tree-blocker', 'art/build/tree.png') };

// ------------------------------------------------------------------ elements
// The ten base elements. Hues are used to tint art-less dragons and eggs.
export const ELEMENTS = {
  fire:      { name: 'Fire',      color: '#f0562f', deep: '#a32b12', hue: 0 },
  water:     { name: 'Water',     color: '#2f8ff0', deep: '#12509e', hue: 205 },
  earth:     { name: 'Earth',     color: '#a97b4a', deep: '#6b4522', hue: 32 },
  air:       { name: 'Air',       color: '#6cc9e8', deep: '#2b7d99', hue: 190 },
  lightning: { name: 'Lightning', color: '#f5c518', deep: '#9a7600', hue: 52 },
  plant:     { name: 'Plant',     color: '#4caf3f', deep: '#1f6b1c', hue: 100 },
  ice:       { name: 'Ice',       color: '#7fd8ef', deep: '#2c7d94', hue: 175 },
  light:     { name: 'Light',     color: '#f2b632', deep: '#a87400', hue: 45 },
  metal:     { name: 'Metal',     color: '#8d9aa8', deep: '#4a5560', hue: 215 },
  star:      { name: 'Star',      color: '#9b6be0', deep: '#4a2a8a', hue: 285 },
};

export const ELEMENT_ORDER = [
  'fire', 'water', 'earth', 'air', 'lightning', 'plant', 'ice', 'light', 'metal', 'star',
];

// 24x24 icon paths.
export const ELEMENT_ICON = {
  fire: 'M12 2c2.6 4.4 6 6.4 6 10.4A6 6 0 0 1 6 12.4c0-1.9 1-3.2 2-4.2 0 1.9.9 2.9 1.9 2.9C8.9 7.6 10.8 4.4 12 2z',
  water: 'M12 2.2s6.8 7.6 6.8 11.6a6.8 6.8 0 0 1-13.6 0C5.2 9.8 12 2.2 12 2.2z',
  earth: 'M2.5 20.5 8 9.5l3.4 5.6 2.1-3.1 8 8.5z',
  air: 'M3 8h11.5a2.8 2.8 0 1 0-2.8-2.8M3 12h14.5a2.8 2.8 0 1 1-2.8 2.8M3 16.2h8a2.3 2.3 0 1 1-2.3 2.3',
  lightning: 'M13.6 1.5 3.8 13.4h5.7l-1.6 9.1 10.3-12.2h-6z',
  plant: 'M20.5 3.5c-9.8 0-16 4.8-16 11.4 0 2 .9 3.8.9 3.8s8.2.6 12.2-4.2c2.4-2.9 2.9-7.1 2.9-11z',
  ice: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5M3.2 11.5 6.6 12l-1 3.4M20.8 11.5 17.4 12l1 3.4M3.2 12.5 6.6 12M20.8 12.5 17.4 12',
  light: 'M12 6.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2zM12 1v2.6M12 20.4V23M1 12h2.6M20.4 12H23M4.2 4.2l1.9 1.9M17.9 17.9l1.9 1.9M19.8 4.2l-1.9 1.9M6.1 17.9l-1.9 1.9',
  metal: 'M12 2.2 20 7v10l-8 4.8L4 17V7z',
  star: 'M12 2.4l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8-6.1-3.4-6.1 3.4 1.4-6.8L2.2 9.5l6.9-.8z',
};

// icons drawn with strokes rather than fills
export const STROKE_ICONS = new Set(['air', 'light', 'ice']);

// ------------------------------------------------------------------ rarity
export const RARITY = {
  Common:    { label: 'Common',    color: '#7a8a99', deep: '#4a5560', weight: 1 },
  Rare:      { label: 'Rare',      color: '#3f8fd0', deep: '#1c5480', weight: 0.16 },
  Epic:      { label: 'Epic',      color: '#9b5bd8', deep: '#5a2b8c', weight: 0.04 },
  Legendary: { label: 'Legendary', color: '#e0a020', deep: '#8a5a00', weight: 0.012 },
};

// Dragons unlock by rarity: commons early, legendaries once you're a real keeper.
export const SPECIES_UNLOCK = { Common: 1, Rare: 3, Epic: 6, Legendary: 10 };


// ------------------------------------------------------------------ species
// Base dragons: named after their element, nothing else.
// Sprites are looked up by file name in art/build, so new art needs no code
// change: drop dragon-earth.webp in and it appears. Plant is drawn from the
// original nature dragon.
const BASE = {
  fire: { artKey: 'dragon-fire', egg: 'art/build/egg-fire.png', rate: 1.0, blurb: 'Hatches warm. Sleeps in the ash pits.' },
  water: { artKey: 'dragon-water', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(168deg) saturate(1.35)', rate: 1.0, blurb: 'Counts raindrops on the pond. All of them.' },
  earth: { artKey: 'dragon-earth', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(20deg) saturate(0.75) brightness(0.9)', rate: 1.1, blurb: 'Sits very still. Occasionally grows a hill.' },
  air: { artKey: 'dragon-air', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(150deg) saturate(1.1) brightness(1.12)', rate: 1.0, blurb: 'Never lands on the same rock twice.' },
  lightning: { artKey: 'dragon-lightning', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(48deg) saturate(2) brightness(1.15)', rate: 1.3, blurb: 'Hums faintly. Do not hold the egg.' },
  plant: { artKey: 'dragon-plant', altKey: 'dragon-nature', egg: 'art/build/egg-nature.png', rate: 1.0, blurb: 'Grows a new leaf for every friend it makes.' },
  ice: { artKey: 'dragon-ice', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(180deg) saturate(0.6) brightness(1.2)', rate: 1.2, blurb: 'Keeps the habitat pleasantly chilly.' },
  light: { artKey: 'dragon-light', egg: 'art/build/egg-fire.png', eggTint: 'saturate(1.5) brightness(1.08)', rate: 1.4, blurb: 'The island gets brighter wherever it stands.' },
  metal: { artKey: 'dragon-metal', egg: 'art/build/egg-fire.png', eggTint: 'saturate(0.15) brightness(1.05)', rate: 1.3, blurb: 'Clanks when happy. Clanks when sad.' },
  star: { artKey: 'dragon-star', egg: 'art/build/egg-fire.png', eggTint: 'hue-rotate(260deg) saturate(1.3)', rate: 1.6, blurb: 'Arrives at night, leaves before breakfast.' },
};

const baseSprite = (el) => art(BASE[el].artKey, art(BASE[el].altKey, null));

// Combo art that already exists, keyed by "a+b" of the rare variant.
const COMBO_ART = {
  'fire+water': 'art/build/dragon-steam-drake.png',
  'water+air': 'art/build/dragon-mist-wyrm.png',
  'plant+light': 'art/build/dragon-bloom-drake.png',
  'air+light': 'art/build/dragon-gale-drake.png',
};

const pairKey = (a, b) => [a, b].sort().join('+');

// The 45 element pairs, named and ranked exactly as on the combo sheets: the
// lower-tier dragon first, its rarer partner second. Species ids keep the old
// `${a}-${b}-r` / `${a}-${b}-e` form so existing saves still resolve.
const PAIRS = {
  'air+earth': [['Sand', 'Rare'], ['Tornado', 'Epic']],
  'air+fire': [['Smoke', 'Rare'], ['Lantern', 'Epic']],
  'air+ice': [['Flurry', 'Rare'], ['Snow', 'Epic']],
  'air+light': [['Sky', 'Rare'], ['Cloud', 'Legendary']],
  'air+lightning': [['Thunder', 'Rare'], ['Storm', 'Epic']],
  'air+metal': [['Tin', 'Rare'], ['Airplane', 'Epic']],
  'air+plant': [['Dandelion', 'Rare'], ['Pollen', 'Epic']],
  'air+star': [['Starcloud', 'Rare'], ['Galaxy', 'Epic']],
  'air+water': [['Mist', 'Rare'], ['Rain', 'Epic']],
  'earth+fire': [['Clay', 'Rare'], ['Lava', 'Epic']],
  'earth+ice': [['Snowrock', 'Rare'], ['Igloo', 'Epic']],
  'earth+light': [['Dawn', 'Rare'], ['Sunrock', 'Legendary']],
  'earth+lightning': [['Boulder', 'Rare'], ['Rumble', 'Legendary']],
  'earth+metal': [['Iron', 'Rare'], ['Nugget', 'Epic']],
  'earth+plant': [['Moss', 'Rare'], ['Cactus', 'Epic']],
  'earth+star': [['Meteor', 'Epic'], ['Planet', 'Legendary']],
  'earth+water': [['Mud', 'Rare'], ['Beach', 'Epic']],
  'fire+ice': [['Popsicle', 'Rare'], ['Melt', 'Epic']],
  'fire+light': [['Candle', 'Rare'], ['Sun', 'Legendary']],
  'fire+lightning': [['Crackle', 'Rare'], ['Bolt', 'Epic']],
  'fire+metal': [['Grill', 'Rare'], ['Copper', 'Legendary']],
  'fire+plant': [['Ember', 'Rare'], ['Chili', 'Epic']],
  'fire+star': [['Comet', 'Epic'], ['Firework', 'Legendary']],
  'fire+water': [['Steam', 'Rare'], ['Fizz', 'Epic']],
  'ice+light': [['Shine', 'Rare'], ['Mirror', 'Epic']],
  'ice+lightning': [['Icicle', 'Rare'], ['Hail', 'Epic']],
  'ice+metal': [['Silver', 'Rare'], ['Skate', 'Epic']],
  'ice+plant': [['Mint', 'Rare'], ['Pine', 'Epic']],
  'ice+star': [['Glitter', 'Rare'], ['Flake', 'Epic']],
  'ice+water': [['Iceberg', 'Rare'], ['Slush', 'Epic']],
  'light+lightning': [['Lightbulb', 'Rare'], ['Flash', 'Epic']],
  'light+metal': [['Coin', 'Rare'], ['Gold', 'Legendary']],
  'light+plant': [['Bloom', 'Epic'], ['Sunflower', 'Legendary']],
  'light+star': [['Nightlight', 'Rare'], ['Wish', 'Epic']],
  'light+water': [['Rainbow', 'Rare'], ['Lighthouse', 'Epic']],
  'lightning+metal': [['Steel', 'Rare'], ['Magnet', 'Epic']],
  'lightning+plant': [['Ivy', 'Rare'], ['Thorn', 'Epic']],
  'lightning+star': [['Sparkler', 'Rare'], ['Zap', 'Legendary']],
  'lightning+water': [['Eel', 'Rare'], ['Jolt', 'Epic']],
  'metal+plant': [['Gear', 'Rare'], ['Robot', 'Epic']],
  'metal+star': [['Spaceship', 'Rare'], ['Rocket', 'Legendary']],
  'metal+water': [['Float', 'Rare'], ['Boat', 'Epic']],
  'plant+star': [['Clover', 'Rare'], ['Starfruit', 'Epic']],
  'plant+water': [['Dew', 'Rare'], ['Lily', 'Epic']],
  'star+water': [['Wave', 'Rare'], ['Starfish', 'Legendary']],
};


const BLURBS = [
  'Two natures, one very confused dragon.',
  'Born in the space between two elements.',
  'Smells faintly of both parents. Mostly trouble.',
  'Half of one thing, half of another, all appetite.',
  'Impossible on paper. Extremely real at breakfast.',
  'The island is still deciding what to make of it.',
];

function buildSpecies() {
  const out = {};

  for (const el of ELEMENT_ORDER) {
    const b = BASE[el];
    out[el] = {
      name: `${ELEMENTS[el].name} Dragon`,
      elements: [el],
      rarity: 'Common',
      unlock: SPECIES_UNLOCK.Common,
      tier: 1,
      sprite: baseSprite(el),
      egg: art(`egg-${el}`, b.egg),
      eggTint: art(`egg-${el}`) ? null : (b.eggTint || null),
      rate: b.rate,
      eggCost: 100 + ELEMENT_ORDER.indexOf(el) * 15,
      blurb: b.blurb,
    };
  }

  let n = 0;
  for (let i = 0; i < ELEMENT_ORDER.length; i += 1) {
    for (let j = i + 1; j < ELEMENT_ORDER.length; j += 1) {
      const a = ELEMENT_ORDER[i];
      const b = ELEMENT_ORDER[j];
      const key = pairKey(a, b);
      const baseRate = (BASE[a].rate + BASE[b].rate) / 2;
      const [first, second] = PAIRS[key]
        || [[`${ELEMENTS[a].name} ${ELEMENTS[b].name}`, 'Rare'],
            [`Greater ${ELEMENTS[a].name} ${ELEMENTS[b].name}`, 'Epic']];
      const rareArt = art(`dragon-${a}-${b}-r`, COMBO_ART[key] || null);
      const epicArt = art(`dragon-${a}-${b}-e`, null);

      out[`${a}-${b}-r`] = {
        name: `${first[0]} Dragon`,
        elements: [a, b],
        rarity: first[1],
        unlock: SPECIES_UNLOCK[first[1]],
        tier: 2,
        sprite: rareArt,
        egg: BASE[a].egg,
        eggTint: BASE[a].eggTint,
        rate: +(baseRate * 1.6).toFixed(2),
        blurb: BLURBS[n % BLURBS.length],
      };
      out[`${a}-${b}-e`] = {
        name: `${second[0]} Dragon`,
        elements: [a, b],
        rarity: second[1],
        unlock: SPECIES_UNLOCK[second[1]],
        tier: 3,
        sprite: epicArt,
        egg: BASE[a].egg,
        eggTint: BASE[a].eggTint,
        rate: +(baseRate * 2.4).toFixed(2),
        blurb: BLURBS[(n + 3) % BLURBS.length],
      };
      n += 1;
    }
  }
  return out;
}

export const SPECIES = buildSpecies();

export const STARTERS = ['fire', 'plant'];

// ------------------------------------------------------------------ progression
// The player levels up from doing things. Levels gate what you can buy, build
// and grow, so the island opens up instead of everything being on tap at once.
export const PLAYER = {
  maxLevel: 40,
  xpNeed: (level) => 60 + (level - 1) * 40,
  startGems: 25000,           // generous on purpose: testing speed-ups
  xp: { collect: 1, perGold: 10, hatch: 25, breed: 15, harvest: 10, clear: 20, feed: 5, battle: 40 },
};


// How long things take. Real timestamps, so they keep running while closed.
export const BREED_SECONDS = { Common: 60, Rare: 180, Epic: 600, Legendary: 1800 };
export const HATCH_SECONDS = { Common: 45, Rare: 120, Epic: 300, Legendary: 900 };

// One gem buys a minute off any timer (never less than one gem).
export const gemCost = (secondsLeft) => Math.max(1, Math.ceil(secondsLeft / 60));

// ------------------------------------------------------------------ battles
export const BATTLE = {
  unlockLevel: 2,
  minDragonLevel: 5,
  teamSize: 3,
  reward: { gold: 120, gems: 8, xp: 40 },
};

// What each element is strong against. Everything else is neutral; the reverse
// pairing counts as resisted.
export const STRONG_AGAINST = {
  fire: ['plant', 'ice'],
  water: ['fire', 'earth'],
  earth: ['lightning', 'metal'],
  air: ['plant', 'earth'],
  lightning: ['water', 'air'],
  plant: ['water', 'earth'],
  ice: ['plant', 'air'],
  light: ['star', 'metal'],
  metal: ['ice', 'light'],
  star: ['light', 'metal'],
};

// The move each element brings to a fight.
export const ELEMENT_MOVE = {
  fire: { name: 'Ember Blast', power: 14 },
  water: { name: 'Tidal Crash', power: 14 },
  earth: { name: 'Rock Slam', power: 14 },
  air: { name: 'Gust Cutter', power: 13 },
  lightning: { name: 'Volt Strike', power: 15 },
  plant: { name: 'Vine Lash', power: 13 },
  ice: { name: 'Frost Bite', power: 14 },
  light: { name: 'Sun Beam', power: 15 },
  metal: { name: 'Iron Ram', power: 14 },
  star: { name: 'Star Fall', power: 16 },
};

export const TACKLE = { name: 'Tackle', power: 8 };
export const GUARD = { name: 'Guard', heal: 0.18 };

// ------------------------------------------------------------------ buildings
// w is display width in world pixels at zoom 1. Nothing here earns gold:
// only dragons do, and their gold pools in the habitat they live in.
const HABITAT = (element, cost, unlock, sprite, tint) => ({
  name: `${ELEMENTS[element].name} Habitat`,
  unlock,
  sprite: art(`habitat-${element}`, sprite),
  tint: art(`habitat-${element}`) ? null : (tint || null),
  cost,
  element,
  w: 250,
  r: 86,
  cap: 2,
  desc: `Home for two ${ELEMENTS[element].name.toLowerCase()} dragons.`,
});

export const BUILDINGS = {
  nest: {
    name: 'Hatchery', sprite: 'art/build/building-hatchery.png', cost: 0, unique: true,
    w: 250, r: 84, nest: true,
    desc: 'Buy eggs here and choose which habitat each hatchling moves into.',
  },
  cave: {
    name: 'Breeding Cave', sprite: 'art/build/building-breeding-cave.png', cost: 500, unique: true, unlock: 2,
    w: 260, r: 88, breed: true,
    desc: 'Pair two dragons and wait for an egg.',
  },
  farm: {
    name: 'Food Farm', sprite: 'art/build/building-food-farm.png', cost: 300, unlock: 1,
    w: 250, r: 86, farm: true,
    desc: 'Grow food here, then feed your dragons to level them up.',
  },
  'habitat-fire': HABITAT('fire', 180, 1, 'art/build/habitat-fire.png'),
  'habitat-water': HABITAT('water', 180, 1, 'art/build/habitat-water.png'),
  'habitat-earth': HABITAT('earth', 200, 2, 'art/build/habitat-fire.png', 'hue-rotate(20deg) saturate(0.55) brightness(0.95)'),
  'habitat-air': HABITAT('air', 220, 3, 'art/build/habitat-air.png'),
  'habitat-lightning': HABITAT('lightning', 260, 4, 'art/build/habitat-fire.png', 'hue-rotate(45deg) saturate(1.9) brightness(1.15)'),
  'habitat-plant': HABITAT('plant', 180, 1, 'art/build/habitat-nature.png'),
  'habitat-ice': HABITAT('ice', 260, 5, 'art/build/habitat-water.png', 'hue-rotate(-25deg) saturate(0.5) brightness(1.2)'),
  'habitat-light': HABITAT('light', 300, 7, 'art/build/habitat-light.png'),
  'habitat-metal': HABITAT('metal', 300, 9, 'art/build/habitat-dark.png', 'saturate(0.15) brightness(1.25)'),
  'habitat-star': HABITAT('star', 360, 12, 'art/build/habitat-dark.png'),
  tree: {
    name: 'Palm', sprite: 'art/build/tree.png', cost: 45,
    w: 155, r: 46, decor: true,
    desc: 'Decoration. Looks good, does nothing.',
  },
};

// ------------------------------------------------------------------ crops
export const CROPS = {
  sunberry: { name: 'Sunberries', cost: 30, seconds: 60, food: 10, unlock: 1, color: '#f2b632', desc: 'A minute. Ten food.' },
  honeydew: { name: 'Honeydew', cost: 80, seconds: 180, food: 32, unlock: 3, color: '#4caf3f', desc: 'Three minutes. Thirty-two food.' },
  emberfruit: { name: 'Emberfruit', cost: 200, seconds: 480, food: 90, unlock: 5, color: '#f0562f', desc: 'Eight minutes. Ninety food.' },
  moonmelon: { name: 'Moonmelon', cost: 420, seconds: 900, food: 190, unlock: 7, color: '#7b6cd8', desc: 'Fifteen minutes. A hundred and ninety food.' },
  starberry: { name: 'Starberries', cost: 900, seconds: 1800, food: 420, unlock: 10, color: '#e0a020', desc: 'Half an hour. Four hundred and twenty food.' },
};

export const CONFIG = {
  goldPerSecondPerRate: 0.5,
  // a habitat holds far more than a single dragon ever did
  habitatGoldCap: 200,
  habitatGoldCapPerLevel: 12,
  tickMs: 400,
  pityBreeds: 4,
  startGold: 900,
  refundPct: 0.5,
  feedFood: 5,
  feedXp: 12,
  xpBase: 20,
  xpStep: 10,
  maxLevel: 20,
  levelRateStep: 0.12,
  levelCapStep: 0.08,
  treesPerWildIsland: 24,
};
