// Headless logic tests for Tidehollow: the rules live in world.js / player.js /
// wolves.js with no DOM in them, so node can run them directly. Run with:
//   node test/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { DAY_LENGTH, GATHER_RANGE, STEP } from '../game/src/config.js';
import { createWorld, phaseOf } from '../game/src/world.js';
import { autopilot, stageShot } from '../game/src/shots.js';

function freshWorld(seed = 1) {
  return createWorld(createRandom(seed));
}

function stepFor(world, seconds, cmd = {}) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) events |= world.step(STEP, cmd, false);
  return events;
}

test('day/night phases advance in order', () => {
  const world = freshWorld();
  assert.equal(phaseOf(world.state.dayTime), 'dawn');
  stepFor(world, DAY_LENGTH * 0.3);
  assert.equal(world.state.phase, 'day');
  stepFor(world, DAY_LENGTH * 0.3);
  assert.equal(world.state.phase, 'dusk');
  stepFor(world, DAY_LENGTH * 0.2);
  assert.equal(world.state.phase, 'night');
  assert.equal(world.state.day, 1);
});

test('hunger drains over time, starvation hurts health', () => {
  const world = freshWorld();
  stepFor(world, 10);
  assert.ok(world.state.player.hunger < 100, 'hunger should have dropped');
  assert.ok(world.state.player.hunger > 80, 'hunger should not crash in 10s');
  assert.equal(world.state.player.health, 100);
  world.state.player.hunger = 0;
  stepFor(world, 4);
  assert.ok(world.state.player.health < 100, 'starving should hurt');
});

test('gathering driftwood pays wood', () => {
  const world = freshWorld();
  const node = world.state.nodes.find((n) => n.kind === 'driftwood');
  world.state.player.x = node.x - 20;
  world.state.player.y = node.y;
  const before = world.state.inventory.wood;
  const events = stepFor(world, 1.2, { gather: true });
  assert.ok(events & 1, 'gather event should fire');
  assert.equal(world.state.inventory.wood, before + 2);
  assert.equal(node.stock, 0);
});

test('gathering a berry bush pays berries, and eating restores hunger', () => {
  const world = freshWorld();
  const node = world.state.nodes.find((n) => n.kind === 'bush');
  world.state.player.x = node.x - 20;
  world.state.player.y = node.y;
  stepFor(world, 1.2, { gather: true });
  assert.equal(world.state.inventory.berry, 3);
  world.state.player.hunger = 50;
  world.step(STEP, { eat: 'berry' }, false);
  assert.equal(world.state.inventory.berry, 2);
  assert.ok(world.state.player.hunger > 50, 'eating should restore hunger');
});

test('building a campfire costs resources and scores', () => {
  const world = freshWorld();
  const inv = world.state.inventory;
  inv.wood = 5;
  inv.stone = 2;
  const before = world.state.score;
  const events = stepFor(world, 0.1, { build: 'campfire' });
  assert.ok(events & 2, 'build event should fire');
  assert.equal(world.state.buildings.length, 1);
  assert.equal(world.state.buildings[0].kind, 'campfire');
  assert.equal(inv.wood, 0);
  assert.equal(inv.stone, 0);
  assert.equal(world.state.score, before + 20);
});

test('building without resources fails and charges nothing', () => {
  const world = freshWorld();
  const events = stepFor(world, 0.1, { build: 'campfire' });
  assert.ok(events & 1024, 'build-fail event should fire');
  assert.equal(world.state.buildings.length, 0);
});

test('a wolf bite hurts the player and then the wolf must wait', () => {
  const world = freshWorld();
  const wolf = world.state.wolves[0];
  wolf.active = true;
  wolf.hp = 40;
  wolf.x = world.state.player.x + 10;
  wolf.y = world.state.player.y;
  wolf.biteTimer = 0;
  const health = world.state.player.health;
  const events = stepFor(world, 0.1, {});
  assert.ok(events & 4, 'hit event should fire');
  assert.ok(world.state.player.health < health, 'health should drop');
  // Invulnerable now: a second bite in the next tenth of a second must not land.
  const afterFirst = world.state.player.health;
  stepFor(world, 0.1, {});
  assert.equal(world.state.player.health, afterFirst);
});

test('wolves keep out of campfire light', () => {
  const world = freshWorld();
  const inv = world.state.inventory;
  inv.wood = 5;
  inv.stone = 2;
  stepFor(world, 0.1, { build: 'campfire' });
  const fire = world.state.buildings[0];
  const wolf = world.state.wolves[0];
  wolf.active = true;
  wolf.hp = 40;
  wolf.x = fire.x + 100;
  wolf.y = fire.y;
  wolf.biteTimer = 0;
  world.state.player.x = fire.x;
  world.state.player.y = fire.y;
  const before = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
  stepFor(world, 2);
  const after = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
  assert.ok(after >= before - 1, 'wolf should not close in on the fire');
  assert.equal(world.state.player.health, 100, 'player at the fire should not be bitten');
});

test('the paddle swing kills a wolf in range', () => {
  const world = freshWorld();
  const wolf = world.state.wolves[0];
  wolf.active = true;
  wolf.hp = 25;
  wolf.x = world.state.player.x + 40;
  wolf.y = world.state.player.y;
  world.state.player.facing = 0;
  const events = stepFor(world, 0.1, { swing: true });
  assert.ok(events & 4096, 'swing-hit event should fire');
  assert.equal(wolf.active, false, 'wolf should be dead');
  assert.equal(world.state.wolvesDown, 1);
});

test('health at zero ends the game', () => {
  const world = freshWorld();
  world.state.player.health = 5;
  const wolf = world.state.wolves[0];
  wolf.active = true;
  wolf.hp = 40;
  wolf.x = world.state.player.x + 10;
  wolf.y = world.state.player.y;
  wolf.biteTimer = 0;
  const events = stepFor(world, 0.2, {});
  assert.ok(events & 128, 'game-over event should fire');
  assert.equal(world.state.over, true);
});

test('the autopilot survives all five nights and is rescued', () => {
  const world = freshWorld();
  let events = 0;
  for (let i = 0; i < 500 / STEP; i += 1) {
    events = world.step(STEP, autopilot(world.state, {}), false);
    if (events & (128 | 256)) break;
  }
  assert.equal(world.state.over, false, 'autopilot should not die');
  assert.equal(world.state.won, true, 'autopilot should be rescued at dawn of day 6');
  assert.equal(world.state.day, 6);
  assert.equal(world.state.nightsSurvived, 5);
  assert.ok(world.state.built >= 1, 'autopilot should have built something');
  assert.ok(world.state.gathered >= 10, 'autopilot should have gathered');
});

test('same seed, same commands, same world', () => {
  const a = freshWorld(7);
  const b = freshWorld(7);
  for (let i = 0; i < 60 / STEP; i += 1) {
    const cmd = autopilot(a.state, {});
    a.step(STEP, cmd, false);
    b.step(STEP, cmd, false);
  }
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
});

test('shot scenes reach their states', () => {
  const cover = freshWorld();
  const coverScene = stageShot('cover', cover);
  assert.equal(coverScene.screen, 'play');
  assert.equal(cover.state.phase, 'day');
  assert.ok(cover.state.player.gatherTarget, 'cover should catch the player gathering');
  assert.equal(cover.state.player.gatherTarget.kind, 'driftwood');

  const title = freshWorld();
  assert.equal(stageShot('title', title).screen, 'title');

  const night = freshWorld();
  const nightScene = stageShot('night', night);
  assert.equal(nightScene.screen, 'play');
  assert.equal(night.state.phase, 'night');
  assert.ok(night.state.buildings.some((b) => b.kind === 'campfire'), 'night scene needs a campfire');
  assert.ok(night.state.wolves.some((w) => w.active), 'night scene needs wolves');

  const survived = freshWorld();
  const survivedScene = stageShot('survived', survived);
  assert.equal(survivedScene.screen, 'won');
  assert.equal(survived.state.won, true);
});

test('nodes regrow after being harvested', () => {
  const world = freshWorld();
  const node = world.state.nodes.find((n) => n.kind === 'stone');
  world.state.player.x = node.x - 20;
  world.state.player.y = node.y;
  stepFor(world, 1.2, { gather: true });
  assert.equal(node.stock, 0);
  stepFor(world, 45);
  assert.equal(node.stock, 1);
});

test('torch crafting and lighting', () => {
  const world = freshWorld();
  world.state.inventory.wood = 2;
  world.step(STEP, { craftTorch: true }, false);
  assert.equal(world.state.inventory.torch, 1);
  assert.equal(world.state.inventory.wood, 1);
  world.step(STEP, { lightTorch: true }, false);
  assert.equal(world.state.player.torchLit, true);
  assert.equal(world.state.inventory.torch, 0);
});
