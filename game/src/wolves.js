// The tide-wolves: they rise out of the dark water at night, hunt the
// castaway, and shy away from campfire light and a lit torch. Only touches
// the wolf pool and the player it bites; the world owns spawning and score.
import { ISLAND, PLAYER, SPIKE_DAMAGE, WOLF } from './config.js';
import { onLand } from './player.js';

export const EVENT_HIT = 4;

/** How many wolves the given night (1-based) sends. */
export function wolvesForNight(night) {
  return Math.min(WOLF.maxCount, WOLF.baseCount + WOLF.perNight * (night - 1));
}

export function createWolves() {
  const wolves = [];
  for (let index = 0; index < WOLF.maxCount; index += 1) {
    wolves.push({ active: false, x: 0, y: 0, hp: WOLF.baseHp, speed: WOLF.baseSpeed, biteTimer: 0, hitFlash: 0, angle: 0 });
  }
  return wolves;
}

function freeWolf(wolves) {
  for (let index = 0; index < wolves.length; index += 1) if (!wolves[index].active) return wolves[index];
  return null;
}

/** Wake one wolf at the water's edge, at the given angle around the island. */
export function spawnWolf(state, angle, night) {
  const wolf = freeWolf(state.wolves);
  if (wolf === null) return false;
  wolf.active = true;
  wolf.hp = WOLF.baseHp + WOLF.hpPerNight * (night - 1);
  wolf.speed = WOLF.baseSpeed + WOLF.speedPerNight * (night - 1);
  wolf.biteTimer = 0.5;
  wolf.hitFlash = 0;
  wolf.x = ISLAND.cx + Math.cos(angle) * ISLAND.rx * 1.28;
  wolf.y = ISLAND.cy + Math.sin(angle) * ISLAND.ry * 1.28;
  wolf.angle = angle;
  return true;
}

function nearestCampfire(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (let index = 0; index < state.buildings.length; index += 1) {
    const b = state.buildings[index];
    if (b.kind !== 'campfire') continue;
    const dist = Math.hypot(b.x - x, b.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return best === null ? null : { fire: best, dist: bestDist };
}

/**
 * One fixed step for every live wolf. Returns event flags. Wolves chase the
 * player, circle a lit campfire instead of entering its ward, back off from a
 * lit torch, and take damage from spike walls they blunder into.
 */
export function stepWolves(state, dt) {
  const player = state.player;
  let events = 0;
  for (let index = 0; index < state.wolves.length; index += 1) {
    const wolf = state.wolves[index];
    if (!wolf.active) continue;
    if (wolf.biteTimer > 0) wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    if (wolf.hitFlash > 0) wolf.hitFlash = Math.max(0, wolf.hitFlash - dt);

    const dx = player.x - wolf.x;
    const dy = player.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    let mx = dx / dist;
    let my = dy / dist;

    const near = nearestCampfire(state, wolf.x, wolf.y);
    if (near !== null && near.dist < WOLF.fireWard) {
      // Circle the firelight instead of stepping into it.
      const fx = wolf.x - near.fire.x;
      const fy = wolf.y - near.fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      const tangent = index % 2 === 0 ? 1 : -1;
      mx = (-fy / fd) * tangent + (fx / fd) * 0.35;
      my = (fx / fd) * tangent + (fy / fd) * 0.35;
      const mLen = Math.hypot(mx, my) || 1;
      mx /= mLen;
      my /= mLen;
    } else if (player.torchLit && dist < WOLF.torchWard) {
      // A lit torch pushes them back.
      mx = -dx / dist;
      my = -dy / dist;
    }

    wolf.angle = Math.atan2(my, mx);
    const nx = wolf.x + mx * wolf.speed * dt;
    const ny = wolf.y + my * wolf.speed * dt;
    if (onLand(nx, wolf.y, 1.32)) wolf.x = nx;
    if (onLand(wolf.x, ny, 1.32)) wolf.y = ny;

    // Spike walls: a wolf that touches one is hurt and thrown back.
    for (let b = 0; b < state.buildings.length; b += 1) {
      const building = state.buildings[b];
      if (building.kind !== 'spikes' || building.hp <= 0) continue;
      const sdx = wolf.x - building.x;
      const sdy = wolf.y - building.y;
      const sdist = Math.hypot(sdx, sdy);
      if (sdist < 30) {
        wolf.hp -= SPIKE_DAMAGE;
        wolf.hitFlash = 0.25;
        building.hp -= 1;
        const push = sdist || 1;
        wolf.x += (sdx / push) * 34;
        wolf.y += (sdy / push) * 34;
        break;
      }
    }

    // Bite when close enough, the player is not invulnerable, and the wolf is ready.
    const biteDist = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    if (biteDist < 28 && wolf.biteTimer <= 0 && player.invulnerable <= 0) {
      player.health -= WOLF.biteDamage;
      player.invulnerable = PLAYER.invulnerable;
      wolf.biteTimer = WOLF.biteCooldown;
      const kx = (player.x - wolf.x) / (biteDist || 1);
      const ky = (player.y - wolf.y) / (biteDist || 1);
      const px = player.x + kx * 22;
      const py = player.y + ky * 22;
      if (onLand(px, player.y)) player.x = px;
      if (onLand(player.x, py)) player.y = py;
      events |= EVENT_HIT;
    }
  }
  return events;
}
