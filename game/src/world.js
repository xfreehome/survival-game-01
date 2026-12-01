// The game's rules and state, with no drawing and no browser in it: the
// island and its nodes, the day/night cycle, the wolves' nights, score, win
// and loss. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.
import {
  DAY_LENGTH,
  ISLAND,
  NIGHTS_TO_WIN,
  PHASES,
  SCORE,
} from './config.js';
import { createInventory, createPlayer, stepPlayer } from './player.js';
import { createWolves, spawnWolf, stepWolves, wolvesForNight } from './wolves.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HIT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_EAT = 16;
export const EVENT_NIGHT = 32;
export const EVENT_DAWN = 64;
export const EVENT_OVER = 128;
export const EVENT_WON = 256;
export const EVENT_TORCH = 512;
export const EVENT_BUILD_FAIL = 1024;
export const EVENT_CRAFT = 2048;
export const EVENT_SWING_HIT = 4096;

export const NODE_DRIFTWOOD = 'driftwood';
export const NODE_MANGROVE = 'mangrove';
export const NODE_BUSH = 'bush';
export const NODE_POOL = 'pool';
export const NODE_STONE = 'stone';

/** Which part of the day `dayTime` (0..1) is in. */
export function phaseOf(dayTime) {
  if (dayTime < PHASES.dawn) return 'dawn';
  if (dayTime < PHASES.day) return 'day';
  if (dayTime < PHASES.dusk) return 'dusk';
  return 'night';
}

function placeOnRing(random, inner, outer) {
  const angle = random() * Math.PI * 2;
  const factor = inner + random() * (outer - inner);
  return {
    x: ISLAND.cx + Math.cos(angle) * ISLAND.rx * factor,
    y: ISLAND.cy + Math.sin(angle) * ISLAND.ry * factor,
  };
}

export function createWorld(random) {
  const player = createPlayer();
  const inventory = createInventory();
  const wolves = createWolves();
  const nodes = [];
  const decor = [];
  const fireflies = [];

  function addNode(kind, ring) {
    const pos = placeOnRing(random, ring[0], ring[1]);
    nodes.push({ kind, x: pos.x, y: pos.y, stock: 1, regrow: 0 });
  }

  for (let index = 0; index < 6; index += 1) addNode(NODE_DRIFTWOOD, [0.8, 0.98]);
  for (let index = 0; index < 5; index += 1) addNode(NODE_STONE, [0.7, 0.95]);
  for (let index = 0; index < 5; index += 1) addNode(NODE_BUSH, [0.35, 0.75]);
  for (let index = 0; index < 6; index += 1) addNode(NODE_MANGROVE, [0.45, 0.85]);
  for (let index = 0; index < 4; index += 1) addNode(NODE_POOL, [1.03, 1.1]);
  // Decorative mangroves that are never harvested, and the fireflies that
  // drift over the island after dark.
  for (let index = 0; index < 10; index += 1) {
    const pos = placeOnRing(random, [0.3, 0.9]);
    decor.push({ x: pos.x, y: pos.y, s: 0.8 + random() * 0.5 });
  }
  for (let index = 0; index < 24; index += 1) {
    const pos = placeOnRing(random, [0.2, 1.0]);
    fireflies.push({ x: pos.x, y: pos.y, phase: random() * Math.PI * 2 });
  }

  const state = {
    player,
    inventory,
    wolves,
    nodes,
    decor,
    fireflies,
    buildings: [],
    day: 1,
    dayTime: 0,
    phase: 'dawn',
    elapsed: 0,
    score: 0,
    gathered: 0,
    built: 0,
    wolvesDown: 0,
    nightsSurvived: 0,
    wolvesToSpawn: 0,
    spawnTimer: 0,
    over: false,
    won: false,
  };

  function reset() {
    player.x = ISLAND.cx;
    player.y = ISLAND.cy + 40;
    player.facing = -Math.PI / 2;
    player.health = 100;
    player.hunger = 100;
    player.invulnerable = 0;
    player.swingTimer = 0;
    player.swingCooldown = 0;
    player.gatherTimer = 0;
    player.gatherTarget = null;
    player.torchLit = false;
    player.torchTime = 0;
    player.torches = 0;
    player.moveTarget = null;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    inventory.fish = 0;
    inventory.torch = 0;
    for (const wolf of wolves) wolf.active = false;
    for (const node of nodes) {
      node.stock = 1;
      node.regrow = 0;
    }
    state.buildings.length = 0;
    state.day = 1;
    state.dayTime = 0;
    state.phase = 'dawn';
    state.elapsed = 0;
    state.score = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolvesDown = 0;
    state.nightsSurvived = 0;
    state.wolvesToSpawn = 0;
    state.spawnTimer = 0;
    state.over = false;
    state.won = false;
  }

  /**
   * One fixed step. `cmd` is the player's command for this step (see
   * player.js). With `harmless` set (the title screen's backdrop) time
   * advances but nothing drains, nothing spawns and nothing scores.
   */
  function step(dt, cmd, harmless) {
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;

    const prevPhase = state.phase;
    state.dayTime += dt / DAY_LENGTH;
    if (state.dayTime >= 1) {
      state.dayTime -= 1;
      state.day += 1;
      state.nightsSurvived += 1;
      state.score += SCORE.night;
      events |= EVENT_DAWN;
    }
    state.phase = phaseOf(state.dayTime);

    // Dawn sends the wolves back into the water — before the rescue check,
    // so the won screen shows a quiet dawn, not a night full of wolves.
    if (state.phase === 'dawn' && prevPhase === 'night') {
      for (const wolf of state.wolves) wolf.active = false;
      state.wolvesToSpawn = 0;
    }
    if (state.day > NIGHTS_TO_WIN) {
      state.won = true;
      return events | EVENT_WON;
    }

    if (state.phase === 'night' && prevPhase !== 'night') {
      events |= EVENT_NIGHT;
      if (!harmless) {
        state.wolvesToSpawn = wolvesForNight(state.day);
        state.spawnTimer = 0;
      }
    }

    if (harmless) return events;

    // Wolves trickle in through the night instead of arriving all at once.
    if (state.wolvesToSpawn > 0 && state.phase === 'night') {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const angle = random() * Math.PI * 2;
        if (spawnWolf(state, angle, state.day)) {
          state.wolvesToSpawn -= 1;
          state.spawnTimer = 3.5 + random() * 2;
        } else {
          state.wolvesToSpawn = 0;
        }
      }
    }

    // Nodes grow back after being harvested.
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      if (node.stock <= 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.stock = 1;
      }
    }

    events |= stepPlayer(state, dt, cmd || {});
    events |= stepWolves(state, dt);

    // Wolves the paddle (or the spikes) finished off.
    for (let index = 0; index < wolves.length; index += 1) {
      const wolf = wolves[index];
      if (wolf.active && wolf.hp <= 0) {
        wolf.active = false;
        state.wolvesDown += 1;
        state.score += SCORE.wolf;
        events |= EVENT_WOLF_DOWN;
      }
    }
    if (events & EVENT_GATHER) state.score += SCORE.gather;
    if (events & EVENT_BUILD) state.score += SCORE.build;

    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
