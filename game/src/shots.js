// The screenshot scenes behind ?shot=cover|title|night|survived. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (gather what the island needs, build a
// campfire before dark, stand in its light at night and eat when hungry), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame. The autopilot is also imported by the headless tests.
import { FIELD, GATHER_RANGE, ISLAND, STEP } from './config.js';
import { EVENT_OVER, EVENT_WON } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const TITLE_SECONDS = 5;
const COVER_LIMIT_SECONDS = 20;
const NIGHT_LIMIT_SECONDS = 200;
const SURVIVED_LIMIT_SECONDS = 500;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearestWolf(state) {
  let best = null;
  let bestDist = Infinity;
  for (const wolf of state.wolves) {
    if (!wolf.active) continue;
    const d = dist(wolf.x, wolf.y, state.player.x, state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = wolf;
    }
  }
  return best === null ? null : { wolf: best, dist: bestDist };
}

function nearestBuilding(state, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const b of state.buildings) {
    if (b.kind !== kind) continue;
    const d = dist(b.x, b.y, state.player.x, state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

/** The nearest stocked node, preferring `kinds` in order, then any stocked node. */
function chooseNode(state, kinds) {
  for (const kind of kinds) {
    let best = null;
    let bestDist = Infinity;
    for (const node of state.nodes) {
      if (node.kind !== kind || node.stock <= 0) continue;
      const d = dist(node.x, node.y, state.player.x, state.player.y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    if (best) return best;
  }
  let best = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (node.stock <= 0) continue;
    const d = dist(node.x, node.y, state.player.x, state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

function moveToward(cmd, from, to) {
  const d = dist(from.x, from.y, to.x, to.y);
  if (d < 1) return;
  cmd.move.x = (to.x - from.x) / d;
  cmd.move.y = (to.y - from.y) / d;
}

/**
 * One autopilot decision for the current state. `opts.prefer` names a node
 * kind to gather first (the cover scene wants driftwood by the shore).
 */
export function autopilot(state, opts) {
  const player = state.player;
  const inv = state.inventory;
  const cmd = {
    move: { x: 0, y: 0 },
    gather: false,
    swing: false,
    build: null,
    eat: null,
    craftTorch: false,
    lightTorch: false,
    moveTarget: null,
  };

  // Eat before anything else when hungry.
  if (player.hunger < 70) {
    if (inv.fish > 0) cmd.eat = 'fish';
    else if (inv.berry > 0) cmd.eat = 'berry';
  }

  const hasFire = nearestBuilding(state, 'campfire') !== null;
  const hasShelter = nearestBuilding(state, 'shelter') !== null;
  const hasSpikes = nearestBuilding(state, 'spikes') !== null;
  const food = inv.berry + inv.fish;
  const hungry = player.hunger < 70 && food === 0;

  // Night (and dusk): get to the firelight and stay there.
  if (state.phase === 'night' || state.phase === 'dusk') {
    if (hasFire) {
      const fire = nearestBuilding(state, 'campfire');
      if (dist(player.x, player.y, fire.x, fire.y) > 55) {
        moveToward(cmd, player, fire);
      } else {
        const near = nearestWolf(state);
        if (near !== null && near.dist < 70) {
          moveToward(cmd, player, near.wolf);
          cmd.swing = true;
        }
      }
      return cmd;
    }
    // No fire yet: light a torch if wolves are close, fight them off, else wait mid-island.
    const near = nearestWolf(state);
    if (near !== null && near.dist < 120 && inv.torch > 0 && !player.torchLit) cmd.lightTorch = true;
    if (near !== null && near.dist < 75) {
      moveToward(cmd, player, near.wolf);
      cmd.swing = true;
      return cmd;
    }
    if (hasShelter) {
      const shelter = nearestBuilding(state, 'shelter');
      if (dist(player.x, player.y, shelter.x, shelter.y) > 40) moveToward(cmd, player, shelter);
      return cmd;
    }
    moveToward(cmd, player, { x: ISLAND.cx, y: ISLAND.cy });
    return cmd;
  }

  // Daylight: build what is missing, food first when hungry.
  if (!hasFire && inv.wood >= 5 && inv.stone >= 2) {
    cmd.build = 'campfire';
    return cmd;
  }
  if (hungry || food < 3) {
    const target = chooseNode(state, ['bush', 'pool']);
    if (target) {
      if (dist(player.x, player.y, target.x, target.y) < GATHER_RANGE - 8) cmd.gather = true;
      else moveToward(cmd, player, target);
      return cmd;
    }
  }
  if (!hasShelter && inv.wood >= 8 && inv.stone >= 3) {
    cmd.build = 'shelter';
    return cmd;
  }
  if (!hasSpikes && inv.wood >= 4 && inv.stone >= 2) {
    cmd.build = 'spikes';
    return cmd;
  }
  if (inv.wood >= 1 && inv.torch === 0 && !player.torchLit) cmd.craftTorch = true;

  const kinds = opts && opts.prefer ? [opts.prefer] : ['driftwood', 'stone', 'mangrove', 'bush', 'pool'];
  const target = chooseNode(state, kinds);
  if (target) {
    if (dist(player.x, player.y, target.x, target.y) < GATHER_RANGE - 8) cmd.gather = true;
    else moveToward(cmd, player, target);
  } else {
    moveToward(cmd, player, { x: ISLAND.cx, y: ISLAND.cy });
  }
  return cmd;
}

/** Run the autopilot for `seconds` of game time, or until `stop` says otherwise. */
function runFor(world, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilot(world.state, {}), false);
    if (stop && stop(world.state, events)) break;
    if (events & (EVENT_OVER | EVENT_WON)) break;
  }
}

/**
 * Set `world` to the named scene (cover, title, night or survived; any other
 * name is the title) and return the screen to draw over it and the best
 * score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title' || !name) {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) world.step(STEP, {}, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'cover') {
    // Daytime on the shore: gather driftwood until mid-gather in full daylight, then hold the frame.
    const limit = Math.floor(COVER_LIMIT_SECONDS / STEP);
    for (let index = 0; index < limit; index += 1) {
      world.step(STEP, autopilot(world.state, { prefer: 'driftwood' }), false);
      const p = world.state.player;
      if (world.state.phase === 'day' && p.gatherTarget && p.gatherTarget.kind === 'driftwood' && p.gatherTimer < 0.55) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    // Play into the first night and hold the frame once wolves press the firelight.
    runFor(world, NIGHT_LIMIT_SECONDS, (state) => {
      if (state.phase !== 'night') return false;
      const near = nearestWolf(state);
      return near !== null && near.dist < 260 && state.buildings.some((b) => b.kind === 'campfire');
    });
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // Survived: play the whole run — five nights — with the real rules.
  runFor(world, SURVIVED_LIMIT_SECONDS, (state) => state.won || state.over);
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_WON, best: world.state.score };
}

// FIELD is the stage the autopilot walks; kept referenced for the reader.
export { FIELD };
