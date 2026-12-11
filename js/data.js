// Dragon Tales — content. Everything here is authored data, not logic.
// Adding a dragon or a building means adding one entry and one image.

// The island plate is 1.33x wider than the art file, so buildings read smaller
// against it and there is room for a full island of habitats.
export const WORLD = { width: 1600, height: 2844 };

// Grass the player can build on, in world pixels.
// Buildings snap to this grid, which keeps the island tidy.
export const GRID = { x: 80, y: 70 };

export const BUILD_BOUNDS = { x1: 175, y1: 445, x2: 1430, y2: 1775 };

export const ELEMENTS = {
  fire:   { name: 'Fire',   color: '#f0562f', deep: '#a32b12' },
  water:  { name: 'Water',  color: '#2f8ff0', deep: '#12509e' },
  nature: { name: 'Nature', color: '#4caf3f', deep: '#1f6b1c' },
  air:    { name: 'Air',    color: '#6cc9e8', deep: '#2b7d99' },
  light:  { name: 'Light',  color: '#f2b632', deep: '#a87400' },
  dark:   { name: 'Dark',   color: '#8a5ad6', deep: '#4a2a8a' },
};

export const ELEMENT_ORDER = ['fire', 'water', 'nature', 'air', 'light', 'dark'];

// 24x24 icon paths, filled white.
export const ELEMENT_ICON = {
  fire: 'M12 2c2.6 4.4 6 6.4 6 10.4A6 6 0 0 1 6 12.4c0-1.9 1-3.2 2-4.2 0 1.9.9 2.9 1.9 2.9C8.9 7.6 10.8 4.4 12 2z',
  water: 'M12 2.2s6.8 7.6 6.8 11.6a6.8 6.8 0 0 1-13.6 0C5.2 9.8 12 2.2 12 2.2z',
  nature: 'M20.5 3.5c-9.8 0-16 4.8-16 11.4 0 2 .9 3.8.9 3.8s8.2.6 12.2-4.2c2.4-2.9 2.9-7.1 2.9-11z',
  air: 'M3 8h11.5a2.8 2.8 0 1 0-2.8-2.8M3 12h14.5a2.8 2.8 0 1 1-2.8 2.8M3 16.2h8a2.3 2.3 0 1 1-2.3 2.3',
  light: 'M12 6.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2zM12 1v2.6M12 20.4V23M1 12h2.6M20.4 12H23M4.2 4.2l1.9 1.9M17.9 17.9l1.9 1.9M19.8 4.2l-1.9 1.9M6.1 17.9l-1.9 1.9',
  dark: 'M20.6 14.4A8.8 8.8 0 0 1 9.6 3.4a9.2 9.2 0 1 0 11 11z',
};

// ---------------------------------------------------------------- species
export const SPECIES = {
  ember_drake: {
    name: 'Fire Dragon', elements: ['fire'], tier: 1,
    sprite: 'art/build/dragon-fire.png', egg: 'art/build/egg-fire.png',
    blurb: 'Hatches warm. Sleeps in the ash pits.', rate: 1,
  },
  tide_drake: {
    name: 'Water Dragon', elements: ['water'], tier: 1,
    sprite: 'art/build/dragon-water.png', egg: 'art/build/egg-fire.png', tint: 'hue-rotate(168deg) saturate(1.35)',
    blurb: 'Counts raindrops on the pond. All of them.', rate: 1,
  },
  verdant_wyrm: {
    name: 'Nature Dragon', elements: ['nature'], tier: 1,
    sprite: 'art/build/dragon-nature.png', egg: 'art/build/egg-nature.png',
    blurb: 'Grows a new leaf for every friend it makes.', rate: 1,
  },
  sky_drake: {
    name: 'Air Dragon', elements: ['air'], tier: 1,
    sprite: 'art/build/dragon-air.png', egg: 'art/build/egg-fire.png', tint: 'hue-rotate(150deg) saturate(1.1) brightness(1.12)',
    blurb: 'Never lands on the same rock twice.', rate: 1,
  },
  sunscale: {
    name: 'Light Dragon', elements: ['light'], tier: 2,
    sprite: 'art/build/dragon-light.png', egg: 'art/build/egg-fire.png', tint: 'saturate(1.5) brightness(1.08)',
    blurb: 'The island gets brighter wherever it stands.', rate: 2.2,
  },
  shadow_drake: {
    name: 'Dark Dragon', elements: ['dark'], tier: 2,
    sprite: 'art/build/dragon-dark.png', egg: 'art/build/egg-fire.png', tint: 'hue-rotate(238deg) saturate(1.05)',
    blurb: 'Polite. Arrives without a sound and leaves the same way.', rate: 2.2,
  },

  // ---- hybrids
  steam_drake: {
    name: 'Steam Dragon', elements: ['fire', 'water'], tier: 2,
    sprite: 'art/build/dragon-steam-drake.png', egg: 'art/build/egg-fire.png',
    tint: 'hue-rotate(120deg) saturate(0.8) brightness(1.15)',
    blurb: 'Sleeps in the hot springs. Fogs up the whole habitat.', rate: 1.8,
  },
  mist_wyrm: {
    name: 'Mist Dragon', elements: ['water', 'air'], tier: 2,
    sprite: 'art/build/dragon-mist-wyrm.png', egg: 'art/build/egg-fire.png',
    tint: 'hue-rotate(190deg) saturate(0.7) brightness(1.2)',
    blurb: 'Half dragon, half weather. Drifts in around dawn.', rate: 1.8,
  },
  cinder_wyrm: {
    name: 'Cinder Dragon', elements: ['fire', 'dark'], tier: 2,
    sprite: 'art/build/dragon-cinder-wyrm.png', egg: 'art/build/egg-fire.png',
    tint: 'hue-rotate(300deg) saturate(1.2)',
    blurb: 'Leaves a warm ash footprint wherever it lands.', rate: 2,
  },
  bloom_drake: {
    name: 'Bloom Dragon', elements: ['nature', 'light'], tier: 2,
    sprite: 'art/build/dragon-bloom-drake.png', egg: 'art/build/egg-nature.png',
    tint: 'saturate(1.3) brightness(1.1)',
    blurb: 'Flowers open when it walks past. It takes the long way.', rate: 2,
  },
  gale_drake: {
    name: 'Gale Dragon', elements: ['air', 'light'], tier: 1,
    sprite: 'art/build/dragon-gale-drake.png', egg: 'art/build/egg-fire.png',
    tint: 'hue-rotate(140deg) saturate(0.6) brightness(1.25)',
    blurb: 'Fast enough that the island feels quiet when it rests.', rate: 1.2,
  },
  thornback: {
    name: 'Thorn Dragon', elements: ['nature', 'dark'], tier: 2,
    sprite: 'art/build/dragon-thornback.png', egg: 'art/build/egg-nature.png',
    tint: 'hue-rotate(260deg) saturate(0.9)',
    blurb: 'Grumpy, prickly, and secretly fond of the pond.', rate: 2,
  },
};

export const STARTERS = ['ember_drake', 'verdant_wyrm'];

// ---------------------------------------------------------------- buildings
// w is display width in world pixels at zoom 1. Nothing here earns gold:
// only dragons do, and only once they live in a habitat.
export const BUILDINGS = {
  nest: {
    name: 'Hatchery', sprite: 'art/build/building-hatchery.png', cost: 0, unique: true,
    w: 250, r: 84,
    desc: 'Buy eggs here and choose which habitat each hatchling moves into.',
  },
  'habitat-fire': {
    name: 'Fire Habitat', sprite: 'art/build/habitat-fire.png', cost: 180,
    element: 'fire', w: 250, r: 86, cap: 2,
    desc: 'Home for two fire dragons.',
  },
  'habitat-water': {
    name: 'Water Habitat', sprite: 'art/build/habitat-water.png', cost: 180,
    element: 'water', w: 250, r: 86, cap: 2,
    desc: 'Home for two water dragons.',
  },
  'habitat-nature': {
    name: 'Nature Habitat', sprite: 'art/build/habitat-nature.png', cost: 180,
    element: 'nature', w: 250, r: 86, cap: 2,
    desc: 'Home for two nature dragons.',
  },
  'habitat-air': {
    name: 'Air Habitat', sprite: 'art/build/habitat-air.png', cost: 220,
    element: 'air', w: 250, r: 86, cap: 2,
    desc: 'Home for two air dragons.',
  },
  'habitat-light': {
    name: 'Light Habitat', sprite: 'art/build/habitat-light.png', cost: 260,
    element: 'light', w: 250, r: 86, cap: 2,
    desc: 'Home for two light dragons.',
  },
  'habitat-dark': {
    name: 'Dark Habitat', sprite: 'art/build/habitat-dark.png', cost: 260,
    element: 'dark', w: 250, r: 86, cap: 2,
    desc: 'Home for two dark dragons.',
  },
  farm: {
    name: 'Food Farm', sprite: 'art/build/building-food-farm.png', cost: 300,
    w: 250, r: 86, farm: true,
    desc: 'Grow food here, then feed your dragons to level them up.',
  },
  tree: {
    name: 'Palm', sprite: 'art/build/tree.png', cost: 45,
    w: 155, r: 46, decor: true,
    desc: 'Decoration. Looks good, does nothing.',
  },
};

// ---------------------------------------------------------------- crops
// Gold in, food out. Longer crops are cheaper per food.
export const CROPS = {
  sunberry: {
    name: 'Sunberries', cost: 30, seconds: 25, food: 8,
    color: '#f2b632', desc: 'Quick. Eight food.',
  },
  honeydew: {
    name: 'Honeydew', cost: 80, seconds: 70, food: 26,
    color: '#4caf3f', desc: 'Twenty-six food.',
  },
  emberfruit: {
    name: 'Emberfruit', cost: 200, seconds: 200, food: 80,
    color: '#f0562f', desc: 'Eighty food. Worth the wait.',
  },
};

export const CONFIG = {
  goldPerSecondPerRate: 0.5,
  goldCapPerDragon: 60,
  breedSeconds: 25,
  eggSeconds: 20,
  eggCost: 110,
  tickMs: 400,
  pityBreeds: 4,
  startGold: 700,
  refundPct: 0.5,
  // feeding
  feedFood: 5,
  feedXp: 12,
  xpBase: 20,
  xpStep: 10,
  maxLevel: 20,
  levelRateStep: 0.12,
  levelCapStep: 0.08,
};
