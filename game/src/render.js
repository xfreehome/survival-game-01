// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x480 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Everything is flat canvas shapes and text:
// mangrove island, water, nodes, buildings, wolves, the castaway, day/night
// tint, firelight, HUD and panels.
import {
  CAMPFIRE_LIGHT,
  FIELD,
  FONT,
  ISLAND,
  PALETTE,
  TORCH_LIGHT,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

/** HUD geometry in logical pixels, shared with main.js for click handling. */
export const INVENTORY_RECTS = [];
for (let i = 0; i < 5; i += 1) {
  INVENTORY_RECTS.push({ x: 16 + i * 54, y: 424, w: 48, h: 48 });
}
export const BUILD_RECTS = [];
for (let i = 0; i < 3; i += 1) {
  BUILD_RECTS.push({ x: 313 + i * 222, y: 404, w: 210, h: 64 });
}

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const nightLabel = cachedLabel('Night ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function ellipse(x, y, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  /** How dark the world is, and which tint, for the current phase. */
  function tintFor(phase, dayTime) {
    if (phase === 'night') return { color: PALETTE.nightTint, alpha: 0.5 };
    if (phase === 'dusk') return { color: PALETTE.duskTint, alpha: 0.22 };
    if (phase === 'dawn') return { color: PALETTE.dawnTint, alpha: 0.14 };
    return { color: PALETTE.nightTint, alpha: 0 };
  }

  function drawWater(state) {
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Shallow ring around the island.
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 26, ISLAND.ry + 26, PALETTE.waterShallow);
    // Slow wave lines, driven by elapsed time so a screenshot is repeatable.
    context.strokeStyle = 'rgba(232, 244, 246, 0.16)';
    context.lineWidth = 2;
    for (let row = 0; row < 4; row += 1) {
      const y = 60 + row * 110;
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const yy = y + Math.sin(x * 0.02 + state.elapsed * 0.9 + row * 2.1) * 5;
        if (x === 0) context.moveTo(x, yy);
        else context.lineTo(x, yy);
      }
      context.stroke();
    }
  }

  function drawIsland() {
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, PALETTE.sand);
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - ISLAND.sand, ISLAND.ry - ISLAND.sand, PALETTE.grass);
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - ISLAND.sand - 26, ISLAND.ry - ISLAND.sand - 18, PALETTE.grassDark);
  }

  function drawMangrove(x, y, s, bare) {
    // Prop roots.
    context.strokeStyle = PALETTE.mangroveTrunk;
    context.lineWidth = 3 * s;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(x, y - 6 * s);
      context.lineTo(x + i * 10 * s, y + 8 * s);
      context.stroke();
    }
    context.fillStyle = PALETTE.mangroveTrunk;
    context.fillRect(x - 3 * s, y - 22 * s, 6 * s, 24 * s);
    if (!bare) {
      circle(x - 12 * s, y - 26 * s, 12 * s, PALETTE.mangroveLeaf);
      circle(x + 12 * s, y - 26 * s, 12 * s, PALETTE.mangroveLeaf);
      circle(x, y - 34 * s, 14 * s, PALETTE.mangroveLeafLight);
    } else {
      circle(x, y - 30 * s, 8 * s, PALETTE.mangroveLeaf);
    }
  }

  function drawNode(state, node) {
    const stocked = node.stock > 0;
    if (node.kind === 'driftwood') {
      context.strokeStyle = PALETTE.driftwood;
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(node.x - 14, node.y + 4);
      context.lineTo(node.x + 12, node.y - 6);
      context.stroke();
      context.beginPath();
      context.moveTo(node.x - 8, node.y - 8);
      context.lineTo(node.x + 14, node.y + 2);
      context.stroke();
    } else if (node.kind === 'mangrove') {
      drawMangrove(node.x, node.y, 1, !stocked);
    } else if (node.kind === 'bush') {
      circle(node.x - 8, node.y, 11, PALETTE.mangroveLeaf);
      circle(node.x + 8, node.y, 11, PALETTE.mangroveLeaf);
      circle(node.x, node.y - 8, 12, PALETTE.mangroveLeafLight);
      if (stocked) {
        circle(node.x - 8, node.y - 4, 3, PALETTE.berry);
        circle(node.x + 6, node.y - 10, 3, PALETTE.berry);
        circle(node.x + 2, node.y + 2, 3, PALETTE.berry);
      }
    } else if (node.kind === 'pool') {
      ellipse(node.x, node.y, 22, 13, '#2a9db5');
      ellipse(node.x, node.y, 16, 9, '#57c4d6');
      if (stocked) {
        const wiggle = Math.sin(state.elapsed * 3 + node.x) * 2;
        ellipse(node.x - 4 + wiggle, node.y, 6, 3, PALETTE.fish);
        ellipse(node.x + 7 - wiggle, node.y + 2, 5, 2.5, PALETTE.fish);
      }
    } else if (node.kind === 'stone') {
      ellipse(node.x, node.y, 12, 8, PALETTE.stone);
      ellipse(node.x + 8, node.y + 3, 8, 5, '#7a8794');
    }
  }

  function drawCampfire(state, b) {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      circle(b.x + Math.cos(a) * 15, b.y + Math.sin(a) * 11, 4, PALETTE.stone);
    }
    context.strokeStyle = PALETTE.driftwood;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(b.x - 10, b.y + 4);
    context.lineTo(b.x + 10, b.y - 4);
    context.stroke();
    context.beginPath();
    context.moveTo(b.x - 10, b.y - 4);
    context.lineTo(b.x + 10, b.y + 4);
    context.stroke();
    // Flickering flame: three layered teardrops.
    const flick = 1 + Math.sin(state.elapsed * 13 + b.x) * 0.12 + Math.sin(state.elapsed * 29) * 0.06;
    const flame = (r, color, lift) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(b.x, b.y - 26 * flick * lift);
      context.quadraticCurveTo(b.x + r, b.y - 6, b.x, b.y + 2);
      context.quadraticCurveTo(b.x - r, b.y - 6, b.x, b.y - 26 * flick * lift);
      context.fill();
    };
    flame(11, PALETTE.fireOuter, 1);
    flame(8, PALETTE.fireMid, 0.85);
    flame(4.5, PALETTE.fireCore, 0.65);
  }

  function drawShelter(b) {
    context.strokeStyle = PALETTE.mangroveTrunk;
    context.lineWidth = 4;
    for (const [ox, oy] of [[-16, 10], [16, 10], [-16, -8], [16, -8]]) {
      context.beginPath();
      context.moveTo(b.x + ox, b.y + oy);
      context.lineTo(b.x + ox, b.y + 22);
      context.stroke();
    }
    context.fillStyle = '#a8763e';
    context.fillRect(b.x - 22, b.y - 2, 44, 12);
    context.fillStyle = PALETTE.mangroveLeaf;
    context.beginPath();
    context.moveTo(b.x - 28, b.y - 2);
    context.lineTo(b.x, b.y - 26);
    context.lineTo(b.x + 28, b.y - 2);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.mangroveLeafLight;
    context.beginPath();
    context.moveTo(b.x - 20, b.y - 6);
    context.lineTo(b.x, b.y - 22);
    context.lineTo(b.x + 20, b.y - 6);
    context.closePath();
    context.fill();
  }

  function drawSpikes(b) {
    context.fillStyle = '#c9b18a';
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(b.x + i * 14 - 7, b.y + 10);
      context.lineTo(b.x + i * 14, b.y - 12);
      context.lineTo(b.x + i * 14 + 7, b.y + 10);
      context.closePath();
      context.fill();
    }
    if (b.hp <= 1) {
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.fillRect(b.x - 22, b.y - 12, 44, 22);
    }
  }

  function drawBuilding(state, b) {
    if (b.kind === 'campfire') drawCampfire(state, b);
    else if (b.kind === 'shelter') drawShelter(b);
    else drawSpikes(b);
  }

  function drawWolf(state, wolf) {
    const w = wolf;
    const night = state.phase === 'night';
    ellipse(w.x, w.y + 8, 14, 5, 'rgba(0,0,0,0.25)');
    context.save();
    context.translate(w.x, w.y);
    context.rotate(w.angle);
    context.fillStyle = w.hitFlash > 0 ? '#e8e8f0' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    context.fill();
    // Head, ears, tail.
    context.beginPath();
    context.arc(15, 0, 9, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = w.hitFlash > 0 ? '#e8e8f0' : PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(10, -6);
    context.lineTo(13, -13);
    context.lineTo(16, -5);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(10, 6);
    context.lineTo(13, 13);
    context.lineTo(16, 5);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(-14, 0);
    context.lineTo(-24, -4 + Math.sin(state.elapsed * 6 + w.x) * 2);
    context.lineTo(-22, 3);
    context.closePath();
    context.fill();
    context.restore();
    // Eyes glow after dark.
    const eye = night ? PALETTE.wolfEye : '#20202a';
    const ex = w.x + Math.cos(w.angle) * 17;
    const ey = w.y + Math.sin(w.angle) * 17;
    const px = -Math.sin(w.angle);
    const py = Math.cos(w.angle);
    circle(ex + px * 3.5, ey + py * 3.5, night ? 2.4 : 1.8, eye);
    circle(ex - px * 3.5, ey - py * 3.5, night ? 2.4 : 1.8, eye);
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return; // Blink while hurt.
    ellipse(p.x, p.y + 10, 13, 5, 'rgba(0,0,0,0.3)');
    const fx = Math.cos(p.facing);
    const fy = Math.sin(p.facing);
    // Paddle, swung in an arc while attacking, carried otherwise.
    const swing = p.swingTimer > 0 ? (0.28 - p.swingTimer) / 0.28 : 0;
    const paddleAngle = p.facing + (swing > 0 ? -0.9 + swing * 1.8 : 0.5);
    context.strokeStyle = '#7a5230';
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(p.x + fx * 8, p.y + fy * 8);
    context.lineTo(p.x + Math.cos(paddleAngle) * 30, p.y + Math.sin(paddleAngle) * 30);
    context.stroke();
    if (swing > 0) {
      context.fillStyle = 'rgba(255, 255, 255, 0.25)';
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.arc(p.x, p.y, 58, p.facing - 0.95, p.facing + 0.95);
      context.closePath();
      context.fill();
    }
    // Body, head, straw hat.
    circle(p.x, p.y, 12, PALETTE.playerShirt);
    circle(p.x + fx * 2, p.y + fy * 2 - 3, 8, PALETTE.playerSkin);
    circle(p.x + fx * 2, p.y + fy * 2 - 5, 9.5, PALETTE.playerHat);
    circle(p.x + fx * 2, p.y + fy * 2 - 5, 5.5, '#e8c25a');
    // Gather progress ring.
    if (p.gatherTarget) {
      const done = 1 - p.gatherTimer / 0.8;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y - 22, 10, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
      context.stroke();
    }
  }

  function drawCelestial(state) {
    const night = state.phase === 'night';
    const x = 90 + state.dayTime * 1100;
    const y = 62 - Math.sin(state.dayTime * Math.PI) * 10;
    if (night) {
      circle(x, y, 15, PALETTE.moon);
      circle(x - 5, y - 3, 3, '#d8cdb2');
      circle(x + 4, y + 5, 2.5, '#d8cdb2');
    } else {
      circle(x, y, 16, PALETTE.sun);
      context.strokeStyle = 'rgba(255, 210, 62, 0.6)';
      context.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + state.elapsed * 0.1;
        context.beginPath();
        context.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20);
        context.lineTo(x + Math.cos(a) * 25, y + Math.sin(a) * 25);
        context.stroke();
      }
    }
  }

  function drawFireflies(state) {
    if (state.phase !== 'night') return;
    for (const f of state.fireflies) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 1.4 + f.phase));
      const x = f.x + Math.sin(state.elapsed * 0.7 + f.phase) * 6;
      const y = f.y + Math.cos(state.elapsed * 0.9 + f.phase * 2) * 5;
      context.fillStyle = `rgba(255, 240, 120, ${a.toFixed(2)})`;
      context.beginPath();
      context.arc(x, y, 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGlow(x, y, radius, color) {
    const gradient = context.createRadialGradient(x, y, 4, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 1, y - 1, w + 2, h + 2);
    context.fillStyle = '#20262b';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    text(label, x + 6, y + h - 4, 11, '#ffffff', 'left');
  }

  function drawClock(state) {
    const cx = 640;
    const cy = 23;
    circle(cx, cy, 16, '#0b1c22');
    context.strokeStyle = '#f2efe4';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(cx, cy, 16, 0, Math.PI * 2);
    context.stroke();
    // Sun/moon hand around the dial.
    const a = -Math.PI / 2 + state.dayTime * Math.PI * 2;
    const hx = cx + Math.cos(a) * 11;
    const hy = cy + Math.sin(a) * 11;
    circle(hx, hy, 5, state.phase === 'night' ? PALETTE.moon : PALETTE.sun);
    const phaseName = state.phase.charAt(0).toUpperCase() + state.phase.slice(1);
    text(`${phaseName} · Day ${state.day}`, cx + 24, cy + 5, 15, PALETTE.text, 'left');
    text(`Night ${Math.min(state.nightsSurvived + 1, 5)}/5`, cx - 24, cy + 5, 15, PALETTE.muted, 'right');
  }

  function drawHud(state, best, buildOpen) {
    // Top strip.
    context.fillStyle = 'rgba(11, 28, 34, 0.72)';
    context.fillRect(0, 0, FIELD.width, 46);
    const healthFrac = state.player.health / 100;
    bar(16, 12, 180, 16, healthFrac, healthFrac < 0.3 ? PALETTE.healthLow : PALETTE.health, `Health ${Math.ceil(state.player.health)}`);
    const hungerFrac = state.player.hunger / 100;
    bar(208, 12, 180, 16, hungerFrac, PALETTE.hunger, `Hunger ${Math.ceil(state.player.hunger)}`);
    drawClock(state);
    text(scoreLabel(state.score), 1264, 29, 18, PALETTE.text, 'right');
    text(`Best ${best}`, 1264, 44, 11, PALETTE.muted, 'right');

    // Threat indicator: nearest wolf, when one is close.
    let nearest = Infinity;
    let count = 0;
    for (const wolf of state.wolves) {
      if (!wolf.active) continue;
      count += 1;
      const d = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
      if (d < nearest) nearest = d;
    }
    if (count > 0 && nearest < 300) {
      const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 6);
      context.fillStyle = `rgba(226, 60, 30, ${pulse.toFixed(2)})`;
      context.beginPath();
      context.moveTo(1100, 56);
      context.lineTo(1112, 76);
      context.lineTo(1088, 76);
      context.closePath();
      context.fill();
      text('!', 1100, 74, 14, '#ffffff', 'center');
      text(`Wolves near ×${count}`, 1118, 72, 15, '#ff9a86', 'left');
    }

    // Inventory slots.
    const icons = ['wood', 'stone', 'berry', 'fish', 'torch'];
    const counts = [state.inventory.wood, state.inventory.stone, state.inventory.berry, state.inventory.fish, state.inventory.torch];
    const keys = ['', '', '1', '2', '4'];
    for (let i = 0; i < 5; i += 1) {
      const r = INVENTORY_RECTS[i];
      context.fillStyle = 'rgba(11, 28, 34, 0.72)';
      context.fillRect(r.x, r.y, r.w, r.h);
      context.strokeStyle = state.player.torchLit && i === 4 ? PALETTE.fireCore : '#3a4a44';
      context.lineWidth = 2;
      context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      const cx = r.x + 24;
      const cy = r.y + 24;
      if (icons[i] === 'wood') {
        context.strokeStyle = PALETTE.driftwood;
        context.lineWidth = 5;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(cx - 12, cy + 4);
        context.lineTo(cx + 12, cy - 4);
        context.stroke();
      } else if (icons[i] === 'stone') {
        ellipse(cx, cy, 11, 8, PALETTE.stone);
      } else if (icons[i] === 'berry') {
        circle(cx - 5, cy + 2, 6, PALETTE.berry);
        circle(cx + 6, cy - 3, 6, PALETTE.berry);
        circle(cx + 1, cy - 9, 5, '#e0604f');
      } else if (icons[i] === 'fish') {
        ellipse(cx, cy, 11, 5, PALETTE.fish);
        context.fillStyle = PALETTE.fish;
        context.beginPath();
        context.moveTo(cx + 10, cy);
        context.lineTo(cx + 16, cy - 4);
        context.lineTo(cx + 16, cy + 4);
        context.closePath();
        context.fill();
      } else {
        context.strokeStyle = '#8a6b45';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(cx, cy + 10);
        context.lineTo(cx, cy - 2);
        context.stroke();
        circle(cx, cy - 8, 6, PALETTE.fireMid);
        circle(cx, cy - 8, 3, PALETTE.fireCore);
      }
      text(String(counts[i]), r.x + r.w - 5, r.y + r.h - 5, 14, PALETTE.text, 'right');
      if (keys[i]) text(keys[i], r.x + 6, r.y + 13, 11, PALETTE.muted, 'left');
    }

    // Build menu.
    if (buildOpen) {
      const defs = [
        ['1 · Campfire', '5 wood · 2 stone'],
        ['2 · Stilt shelter', '8 wood · 3 stone'],
        ['3 · Spike wall', '4 wood · 2 stone'],
      ];
      for (let i = 0; i < 3; i += 1) {
        const r = BUILD_RECTS[i];
        context.fillStyle = 'rgba(18, 38, 43, 0.92)';
        context.fillRect(r.x, r.y, r.w, r.h);
        context.strokeStyle = '#3a4a44';
        context.lineWidth = 2;
        context.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        text(defs[i][0], r.x + 12, r.y + 26, 16, PALETTE.text, 'left');
        text(defs[i][1], r.x + 12, r.y + 50, 13, PALETTE.muted, 'left');
      }
    } else {
      text('B build · E gather · Space swing · 1/2 eat · 3 torch · 4 light · P pause', 1264, 470, 13, PALETTE.muted, 'right');
    }
    if (state.player.torchLit) {
      text(`Torch ${Math.ceil(state.player.torchTime)}s`, 1264, 448, 13, PALETTE.fireCore, 'right');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 24, 28, 0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = '#3a5a50';
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, PANEL.width - 2, height - 2);
    text(title, FIELD.width / 2, y + 74, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 20, PALETTE.fireCore, 'center');
  }

  function drawField(state) {
    drawWater(state);
    drawCelestial(state);
    drawIsland();
    for (const tree of state.decor) drawMangrove(tree.x, tree.y, tree.s, false);
    for (const node of state.nodes) drawNode(state, node);
    for (const b of state.buildings) drawBuilding(state, b);
    for (const wolf of state.wolves) if (wolf.active) drawWolf(state, wolf);
    drawPlayer(state);
    drawFireflies(state);
    // Night tint, then warm light pooled around fires and the torch.
    const tint = tintFor(state.phase, state.dayTime);
    if (tint.alpha > 0) {
      context.fillStyle = tint.color;
      context.globalAlpha = tint.alpha;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
      context.save();
      context.globalCompositeOperation = 'lighter';
      for (const b of state.buildings) {
        if (b.kind === 'campfire') drawGlow(b.x, b.y, CAMPFIRE_LIGHT, 'rgba(255, 140, 50, 0.34)');
      }
      if (state.player.torchLit) drawGlow(state.player.x, state.player.y, TORCH_LIGHT, 'rgba(255, 170, 60, 0.30)');
      context.restore();
    }
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, buildOpen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'A castaway on a mangrove tidal island. Survive 5 nights —',
        'rescue comes at the dawn of day 6.',
        'WASD / arrows to move · E gather · Space swing your paddle',
        'B build: campfire, shelter, spikes · 1 eat berries · 2 eat fish',
        `Best ${best}`,
      ];
      drawPanel('TIDEHOLLOW', lines, 'Press Space or click to start');
      return;
    }
    drawHud(state, best, buildOpen);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The tide waits for no one — except now.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `Nights survived ${state.nightsSurvived} · Gathered ${state.gathered} · Built ${state.built} · Wolves driven off ${state.wolvesDown}`,
        finalLabel(state.score),
        bestLabel(best),
      ];
      drawPanel('The tide took you…', lines, 'Press Space or click to try again');
    } else if (screen === SCREEN_WON) {
      const lines = [
        `Five nights survived · Gathered ${state.gathered} · Built ${state.built} · Wolves driven off ${state.wolvesDown}`,
        finalLabel(state.score),
        bestLabel(best),
      ];
      drawPanel('Rescued at dawn!', lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a CSS-pixel click on the canvas to logical field pixels. */
    toLogical(cssX, cssY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (cssX - rect.left - view.x) / view.scale,
        y: (cssY - rect.top - view.y) / view.scale,
      };
    },
  };
}
