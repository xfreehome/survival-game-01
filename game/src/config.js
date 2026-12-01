// Every tuning number and colour in one place. The playfield is a fixed
// 1280x480 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Screens the game moves between. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

/** The island: an ellipse of land in the middle of the water. */
export const ISLAND = { cx: 640, cy: 250, rx: 560, ry: 195, sand: 34 };

export const PLAYER = {
  radius: 14,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second while playing. */
  hungerDrain: 1.15,
  /** Health lost per second while hunger sits at zero. */
  starveRate: 2.5,
  /** Health regained per second while resting beside the shelter at night. */
  shelterHeal: 3,
  swingCooldown: 0.45,
  swingRange: 62,
  swingArc: 1.9,
  swingDamage: 25,
  gatherTime: 0.8,
  invulnerable: 0.9,
};

export const FOOD = {
  berryHunger: 18,
  fishHunger: 32,
  fishHeal: 6,
};

/** One full day (dawn + day + dusk + night), in seconds. */
export const DAY_LENGTH = 75;
/** Fractions of a day: dawn, day, dusk, night. */
export const PHASES = { dawn: 0.14, day: 0.55, dusk: 0.68, night: 1.0 };
/** Survive this many nights; rescue comes at the dawn of day 6. */
export const NIGHTS_TO_WIN = 5;

/** Wolves grow in number and speed each night. */
export const WOLF = {
  baseCount: 2,
  perNight: 1,
  maxCount: 8,
  baseHp: 40,
  hpPerNight: 12,
  baseSpeed: 108,
  speedPerNight: 9,
  biteDamage: 8,
  biteCooldown: 1.0,
  radius: 13,
  /** Wolves will not step inside a lit campfire's ward radius. */
  fireWard: 132,
  /** A lit torch keeps wolves this far away. */
  torchWard: 64,
  score: 15,
};

export const BUILD = {
  campfire: { wood: 5, stone: 2, label: 'Campfire', hint: 'light + wolves keep away' },
  shelter: { wood: 8, stone: 3, label: 'Stilt shelter', hint: 'rest here at night to heal' },
  spikes: { wood: 4, stone: 2, label: 'Spike wall', hint: 'hurts wolves that touch it' },
};
export const CAMPFIRE_LIGHT = 175;
export const SPIKE_DAMAGE = 16;
export const TORCH_COST_WOOD = 1;
export const TORCH_LIGHT = 130;
export const TORCH_DURATION = 40;

/** What each resource node gives, and how long it takes to grow back. */
export const NODE = {
  driftwood: { give: 'wood', amount: 2, regrow: 25, radius: 16 },
  mangrove: { give: 'wood', amount: 3, regrow: 45, radius: 20 },
  bush: { give: 'berry', amount: 3, regrow: 30, radius: 15 },
  pool: { give: 'fish', amount: 2, regrow: 35, radius: 18 },
  stone: { give: 'stone', amount: 2, regrow: 40, radius: 13 },
};
export const GATHER_RANGE = 56;

export const SCORE = { night: 100, gather: 5, build: 20, wolf: 15 };

export const PALETTE = {
  backdrop: '#0b1c22',
  waterDeep: '#0e4d5c',
  waterShallow: '#1b7d8a',
  sand: '#d9c08a',
  sandWet: '#b89a62',
  grass: '#4d7a3a',
  grassDark: '#3a5f2c',
  mangroveTrunk: '#5d4126',
  mangroveLeaf: '#2f6b2a',
  mangroveLeafLight: '#4c8a35',
  driftwood: '#8a6b45',
  berry: '#c0392b',
  fish: '#e8f4f6',
  stone: '#8d99a3',
  playerShirt: '#e07840',
  playerSkin: '#e8b98a',
  playerHat: '#f2d06b',
  wolf: '#4a4a55',
  wolfDark: '#33333d',
  wolfEye: '#ffd23e',
  fireCore: '#ffd23e',
  fireMid: '#ff7b2f',
  fireOuter: '#e23c1e',
  panel: '#12262bd9',
  panelSolid: '#12262b',
  text: '#f2efe4',
  muted: '#a8c0b8',
  health: '#58c96b',
  healthLow: '#e23c1e',
  hunger: '#f2a93b',
  nightTint: '#0a1a3a',
  duskTint: '#7a3b1e',
  dawnTint: '#e08a4c',
  moon: '#f4ecd8',
  sun: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tidehollow.best';
