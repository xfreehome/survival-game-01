// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and rescued.
//
// ?seed=N fixes the island. ?shot=cover|title|night|survived (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BUILD,
  EVENT_BUILD_FAIL,
  EVENT_CRAFT,
  EVENT_DAWN,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HIT,
  EVENT_NIGHT,
  EVENT_OVER,
  EVENT_SWING_HIT,
  EVENT_TORCH,
  EVENT_WOLF_DOWN,
  EVENT_WON,
  createWorld,
} from './world.js';
import {
  ACTION_BUILD_1,
  ACTION_BUILD_2,
  ACTION_BUILD_3,
  ACTION_BUILD_MENU,
  ACTION_CONFIRM,
  ACTION_CRAFT_TORCH,
  ACTION_EAT_BERRY,
  ACTION_EAT_FISH,
  ACTION_GATHER,
  ACTION_LIGHT_TORCH,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_SWING,
  createInput,
} from './input.js';
import {
  BUILD_RECTS,
  INVENTORY_RECTS,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WON,
  createRenderer,
} from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildOpen = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    buildOpen = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Survive 5 nights — rescue comes at the dawn of day 6.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(
      won
        ? `Rescued at dawn! Score ${world.state.score}. Best ${best}.`
        : `The tide took you on day ${world.state.day}. Score ${world.state.score}. Best ${best}.`,
    );
  }

  /** Translate a click in logical pixels into a game action. */
  function handleClick(logical) {
    if (screen !== SCREEN_PLAY) return false;
    if (buildOpen) {
      const kinds = ['campfire', 'shelter', 'spikes'];
      for (let i = 0; i < 3; i += 1) {
        const r = BUILD_RECTS[i];
        if (logical.x >= r.x && logical.x <= r.x + r.w && logical.y >= r.y && logical.y <= r.y + r.h) {
          return { build: kinds[i] };
        }
      }
      buildOpen = false;
      return {};
    }
    for (let i = 0; i < 5; i += 1) {
      const r = INVENTORY_RECTS[i];
      if (logical.x >= r.x && logical.x <= r.x + r.w && logical.y >= r.y && logical.y <= r.y + r.h) {
        if (i === 2) return { eat: 'berry' };
        if (i === 3) return { eat: 'fish' };
        if (i === 4) return { lightTorch: true };
        return {};
      }
    }
    // Otherwise the click is a walk-to destination (and a gather, if a node is there).
    return { moveTarget: logical };
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      buildOpen = false;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_BUILD_MENU) buildOpen = !buildOpen;
    if (click) {
      const logical = renderer.toLogical(click.x, click.y);
      const result = handleClick(logical);
      if (result) {
        if (result.build) queueCommand({ build: result.build });
        else if (result.eat) queueCommand({ eat: result.eat });
        else if (result.lightTorch) queueCommand({ lightTorch: true });
        else if (result.moveTarget) queueCommand({ moveTarget: result.moveTarget });
      }
    }
    if (actions & ACTION_GATHER) queueCommand({ gather: true });
    if (actions & ACTION_SWING) queueCommand({ swing: true });
    if (buildOpen) {
      // Digits 1-3 pick a building while the menu is open.
      if (actions & ACTION_BUILD_1) queueCommand({ build: 'campfire' });
      else if (actions & ACTION_BUILD_2) queueCommand({ build: 'shelter' });
      else if (actions & ACTION_BUILD_3) queueCommand({ build: 'spikes' });
    } else {
      if (actions & ACTION_EAT_BERRY) queueCommand({ eat: 'berry' });
      if (actions & ACTION_EAT_FISH) queueCommand({ eat: 'fish' });
      if (actions & ACTION_CRAFT_TORCH) queueCommand({ craftTorch: true });
    }
    if (actions & ACTION_LIGHT_TORCH) queueCommand({ lightTorch: true });
  }

  // One-shot commands queued between frames, consumed by the next step.
  let queued = null;
  function queueCommand(cmd) {
    queued = { ...(queued || {}), ...cmd };
  }
  function takeCommand() {
    const cmd = queued || {};
    queued = null;
    cmd.move = input.direction();
    return cmd;
  }

  function playSound(events) {
    if (events & EVENT_GATHER) audio.play('chop');
    if (events & EVENT_BUILD) audio.play('build');
    if (events & EVENT_BUILD_FAIL) audio.play('fail');
    if (events & EVENT_EAT) audio.play('eat');
    if (events & EVENT_TORCH) audio.play('torch');
    if (events & EVENT_CRAFT) audio.play('pickup');
    if (events & EVENT_SWING_HIT) audio.play('hit');
    if (events & EVENT_HIT) audio.play('hurt');
    if (events & EVENT_WOLF_DOWN) audio.play('wolfDown');
    if (events & EVENT_NIGHT) audio.play('howl');
    if (events & EVENT_DAWN) audio.play('dawn');
    if (events & EVENT_WON) audio.play('win');
    if (events & EVENT_OVER) audio.play('lose');
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, true);
      return;
    }
    const cmd = takeCommand();
    const events = world.step(STEP, cmd, false);
    playSound(events);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WON) endGame(true);
    else if (events & EVENT_NIGHT) announce(`Night ${world.state.day} — the tide-wolves are coming. Get to your campfire.`);
    else if (events & EVENT_DAWN) announce(`Dawn of day ${world.state.day}. ${world.state.day > 5 ? 'Rescue is here.' : 'You survived the night.'}`);
    else if (events & EVENT_HIT) announce(`Bitten! Health ${Math.ceil(world.state.player.health)}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, buildOpen);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      buildOpen = false;
      announce('Paused.');
    }
  });

  announce('Tidehollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
