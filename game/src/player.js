// The castaway: movement, hunger and health, gathering, building, eating,
// torch and the paddle swing. Only touches its own slice of the world state
// plus the nodes and buildings it reads; the world owns score and events.
import {
  BUILD,
  FIELD,
  FOOD,
  GATHER_RANGE,
  ISLAND,
  NODE,
  PLAYER,
  TORCH_COST_WOOD,
  TORCH_DURATION,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 16;
export const EVENT_TORCH = 512;
export const EVENT_CRAFT = 2048;
export const EVENT_SWING_HIT = 4096;
export const EVENT_BUILD_FAIL = 1024;

/** True when (x, y) is on the island or in the wading shallows around it. */
export function onLand(x, y, wade = 1.15) {
  const dx = (x - ISLAND.cx) / ISLAND.rx;
  const dy = (y - ISLAND.cy) / ISLAND.ry;
  return dx * dx + dy * dy <= wade * wade;
}

/** 1 on dry land, slower in the shallows. */
export function landFactor(x, y) {
  const dx = (x - ISLAND.cx) / ISLAND.rx;
  const dy = (y - ISLAND.cy) / ISLAND.ry;
  return dx * dx + dy * dy <= 1 ? 1 : 0.62;
}

export function createPlayer() {
  return {
    x: ISLAND.cx,
    y: ISLAND.cy + 40,
    facing: -Math.PI / 2,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    invulnerable: 0,
    swingTimer: 0,
    swingCooldown: 0,
    gatherTimer: 0,
    gatherTarget: null,
    torchLit: false,
    torchTime: 0,
    torches: 0,
    moveTarget: null,
  };
}

export function createInventory() {
  return { wood: 0, stone: 0, berry: 0, fish: 0, torch: 0 };
}

function nearestNode(state, x, y) {
  let best = null;
  let bestDist = GATHER_RANGE;
  for (let index = 0; index < state.nodes.length; index += 1) {
    const node = state.nodes[index];
    if (node.stock <= 0) continue;
    const dist = Math.hypot(node.x - x, node.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = node;
    }
  }
  return best;
}

function tryBuild(state, kind) {
  const cost = BUILD[kind];
  const inv = state.inventory;
  if (inv.wood < cost.wood || inv.stone < cost.stone) return EVENT_BUILD_FAIL;
  const player = state.player;
  const bx = player.x + Math.cos(player.facing) * 38;
  const by = player.y + Math.sin(player.facing) * 38;
  if (!onLand(bx, by, kind === 'spikes' ? 1.05 : 0.98)) return EVENT_BUILD_FAIL;
  inv.wood -= cost.wood;
  inv.stone -= cost.stone;
  const building = { kind, x: bx, y: by, hp: kind === 'spikes' ? 3 : 0 };
  state.buildings.push(building);
  state.built += 1;
  return EVENT_BUILD;
}

/**
 * One fixed step of the player. `cmd` is { move: {x, y}, gather, swing,
 * build, eat, craftTorch, lightTorch, moveTarget } — all optional. Returns
 * event flags. The world passes its whole state in; this module reads nodes,
 * buildings and wolves from it but only writes the player and inventory.
 */
export function stepPlayer(state, dt, cmd) {
  const player = state.player;
  const inv = state.inventory;
  let events = 0;

  if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
  if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.torchLit) {
    player.torchTime -= dt;
    if (player.torchTime <= 0) player.torchLit = false;
  }

  // Hunger drains; at zero, health follows. Resting by the shelter at night heals.
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
  if (player.hunger <= 0) player.health -= PLAYER.starveRate * dt;
  if (state.phase === 'night') {
    for (let index = 0; index < state.buildings.length; index += 1) {
      const b = state.buildings[index];
      if (b.kind === 'shelter' && Math.hypot(b.x - player.x, b.y - player.y) < 78) {
        player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.shelterHeal * dt);
        break;
      }
    }
  }

  // A fresh click sets a destination; any held key clears it.
  if (cmd.moveTarget) player.moveTarget = cmd.moveTarget;
  const moving = cmd.move && (cmd.move.x !== 0 || cmd.move.y !== 0);
  if (moving) player.moveTarget = null;

  // Gathering roots the player; moving cancels it.
  if (player.gatherTarget) {
    if (moving) {
      player.gatherTarget = null;
      player.gatherTimer = 0;
    } else {
      player.gatherTimer -= dt;
      if (player.gatherTimer <= 0) {
        const node = player.gatherTarget;
        player.gatherTarget = null;
        if (node.stock > 0) {
          node.stock -= 1;
          node.regrow = NODE[node.kind].regrow;
          inv[NODE[node.kind].give] += NODE[node.kind].amount;
          state.gathered += 1;
          events |= EVENT_GATHER;
        }
      }
    }
  } else if (cmd.gather) {
    const node = nearestNode(state, player.x, player.y);
    if (node) {
      player.gatherTarget = node;
      player.gatherTimer = PLAYER.gatherTime;
    }
  }

  if (cmd.build) events |= tryBuild(state, cmd.build);
  if (cmd.eat === 'berry' && inv.berry > 0 && player.hunger < PLAYER.maxHunger) {
    inv.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
    events |= EVENT_EAT;
  }
  if (cmd.eat === 'fish' && inv.fish > 0 && (player.hunger < PLAYER.maxHunger || player.health < PLAYER.maxHealth)) {
    inv.fish -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.fishHunger);
    player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.fishHeal);
    events |= EVENT_EAT;
  }
  if (cmd.craftTorch && inv.wood >= TORCH_COST_WOOD && inv.torch < 5) {
    inv.wood -= TORCH_COST_WOOD;
    inv.torch += 1;
    events |= EVENT_CRAFT;
  }
  if (cmd.lightTorch && inv.torch > 0 && !player.torchLit) {
    inv.torch -= 1;
    player.torchLit = true;
    player.torchTime = TORCH_DURATION;
    events |= EVENT_TORCH;
  }

  // Swing the paddle: wolves inside the arc and range take a hit.
  if (cmd.swing && player.swingCooldown <= 0 && !player.gatherTarget) {
    player.swingTimer = 0.28;
    player.swingCooldown = PLAYER.swingCooldown;
    for (let index = 0; index < state.wolves.length; index += 1) {
      const wolf = state.wolves[index];
      if (!wolf.active) continue;
      const dx = wolf.x - player.x;
      const dy = wolf.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > PLAYER.swingRange + wolf.radius) continue;
      let angle = Math.atan2(dy, dx) - player.facing;
      while (angle > Math.PI) angle -= Math.PI * 2;
      while (angle < -Math.PI) angle += Math.PI * 2;
      if (Math.abs(angle) > PLAYER.swingArc / 2) continue;
      wolf.hp -= PLAYER.swingDamage;
      wolf.hitFlash = 0.25;
      wolf.x += (dx / (dist || 1)) * 26;
      wolf.y += (dy / (dist || 1)) * 26;
      events |= EVENT_SWING_HIT;
    }
  }

  // Move: held keys first, else walk toward the clicked destination.
  let mx = 0;
  let my = 0;
  if (moving) {
    mx = cmd.move.x;
    my = cmd.move.y;
  } else if (player.moveTarget) {
    const dx = player.moveTarget.x - player.x;
    const dy = player.moveTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) player.moveTarget = null;
    else {
      mx = dx / dist;
      my = dy / dist;
    }
  }
  if ((mx !== 0 || my !== 0) && !player.gatherTarget) {
    player.facing = Math.atan2(my, mx);
    const speed = PLAYER.speed * landFactor(player.x, player.y);
    const nx = player.x + mx * speed * dt;
    const ny = player.y + my * speed * dt;
    if (onLand(nx, player.y)) player.x = nx;
    if (onLand(player.x, ny)) player.y = ny;
    player.x = Math.min(FIELD.width - 10, Math.max(10, player.x));
    player.y = Math.min(FIELD.height - 10, Math.max(10, player.y));
  }

  return events;
}
