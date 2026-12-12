// Canvas rendering in a bright riso-print style: cream paper, teal canal blocks with thick
// ink outlines, coral postboxes, mustard sluice gates. Everything is drawn big and bold so
// the maze, the exit, the inking map, and the clock read clearly even at thumbnail size.
import { INK, LEVELS, STAGE, TOTAL_LETTERS, TOTAL_PAR, formatClock } from './config.js';
import { CELL_GATE_A, CELL_GATE_B, CELL_WALL, cellAt, cellKey } from './maze.js';
import { bellCountdown } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HELP = 'help';
export const SCREEN_LEVEL_DONE = 'level-done';
export const SCREEN_VICTORY = 'victory';

export const BOARD = { x: 24, y: 88, w: 828, h: 608 };
export const PANEL = { x: 872, y: 88, w: 384, h: 608 };
const FONT = "'Arial Black', Arial, Helvetica, sans-serif";
const FONT_BODY = "Arial, Helvetica, sans-serif";

/** Pixel geometry of the maze board for a given maze (cells are square, board centred). */
export function boardGeometry(maze) {
  const cell = Math.floor(Math.min(BOARD.w / maze.cols, BOARD.h / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return { cell, x: BOARD.x + (BOARD.w - w) / 2, y: BOARD.y + (BOARD.h - h) / 2, w, h };
}

/** Which maze cell a stage point falls in, or null outside the board. */
export function cellAtPoint(maze, px, py) {
  const geo = boardGeometry(maze);
  const x = Math.floor((px - geo.x) / geo.cell);
  const y = Math.floor((py - geo.y) / geo.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

/** Clickable buttons for the current screen; the renderer draws exactly these. */
export function buttonsFor(screen, game, muted) {
  const buttons = [];
  if (screen === SCREEN_TITLE) {
    buttons.push({ id: 'start', x: 70, y: 468, w: 330, h: 64, label: '▶  START DELIVERY', fill: INK.coral });
    buttons.push({ id: 'help', x: 416, y: 468, w: 170, h: 64, label: 'HOW TO PLAY', fill: INK.teal });
    for (let i = 0; i < LEVELS.length; i += 1) {
      buttons.push({
        id: `level-${i}`, x: 70 + i * 104, y: 566, w: 92, h: 46,
        label: i < game.unlocked ? `LV ${i + 1}` : `🔒 ${i + 1}`,
        fill: i < game.unlocked ? INK.mustard : INK.grey, disabled: i >= game.unlocked,
      });
    }
  } else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
    buttons.push({ id: 'pause', x: PANEL.x + 16, y: 640, w: 108, h: 42, label: screen === SCREEN_PAUSED ? 'RESUME' : '❚❚ PAUSE', fill: INK.teal });
    buttons.push({ id: 'restart', x: PANEL.x + 136, y: 640, w: 116, h: 42, label: '↺ RESTART', fill: INK.mustard });
    buttons.push({ id: 'mute', x: PANEL.x + 264, y: 640, w: 104, h: 42, label: muted ? 'SOUND OFF' : 'SOUND ON', fill: INK.coral });
  } else if (screen === SCREEN_HELP) {
    buttons.push({ id: 'close-help', x: 490, y: 596, w: 300, h: 56, label: 'GOT IT — BACK', fill: INK.coral });
  } else if (screen === SCREEN_LEVEL_DONE) {
    buttons.push({ id: 'next', x: 440, y: 548, w: 400, h: 64, label: 'NEXT CANAL  ▶', fill: INK.coral });
  } else if (screen === SCREEN_VICTORY) {
    buttons.push({ id: 'again', x: 440, y: 596, w: 400, h: 60, label: '↺  RUN IT AGAIN', fill: INK.coral });
  }
  return buttons;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function inkBox(ctx, x, y, w, h, fill, r = 12, line = 3.5) {
  roundRect(ctx, x + 5, y + 6, w, h, r);
  ctx.fillStyle = 'rgba(23,50,63,0.18)';
  ctx.fill();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK.ink;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color = INK.ink, align = 'left', font = FONT) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

export function createRenderer(canvas) {
  canvas.width = STAGE.width;
  canvas.height = STAGE.height;
  const ctx = canvas.getContext('2d');
  let frame = 0;

  function drawPaper() {
    ctx.fillStyle = INK.paper;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    ctx.fillStyle = 'rgba(14,124,134,0.10)';
    for (let y = 12; y < STAGE.height; y += 26) {
      for (let x = 12 + ((y / 26) % 2) * 13; x < STAGE.width; x += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function hudChip(x, label, value, accent) {
    inkBox(ctx, x, 14, 168, 58, INK.white, 12, 3);
    ctx.fillStyle = accent;
    roundRect(ctx, x, 14, 168, 16, 8);
    ctx.fill();
    text(ctx, label, x + 84, 22, 12, INK.white, 'center');
    text(ctx, value, x + 84, 50, 27, INK.ink, 'center');
    return x + 180;
  }

  function drawTopBar(game) {
    ctx.fillStyle = INK.ink;
    ctx.fillRect(0, 0, STAGE.width, 6);
    text(ctx, 'PAPER TIDE', 24, 30, 27, INK.coral);
    text(ctx, 'POST ✉', 24, 58, 27, INK.teal);
    const level = LEVELS[game.levelIndex];
    let x = 252;
    x = hudChip(x, `⏱ TIME · LEVEL ${game.levelIndex + 1}`, formatClock(game.levelTime), INK.coral);
    x = hudChip(x, 'PAR TO BEAT', formatClock(level.par), INK.teal);
    x = hudChip(x, '👣 STEPS', String(game.levelSteps), INK.mustard);
    // Letters chip with envelope pips.
    inkBox(ctx, x, 14, 196, 58, INK.white, 12, 3);
    ctx.fillStyle = INK.coralDeep;
    roundRect(ctx, x, 14, 196, 16, 8);
    ctx.fill();
    text(ctx, '✉ LETTERS', x + 98, 22, 12, INK.white, 'center');
    const pipGap = game.lettersNeeded() > 2 ? 40 : 46;
    for (let i = 0; i < game.lettersNeeded(); i += 1) {
      drawEnvelope(x + 40 + i * pipGap, 49, 32, i < game.levelLettersGot ? INK.mustard : '#e8dcc0');
    }
    text(ctx, `${game.levelLettersGot}/${game.lettersNeeded()}`, x + 40 + game.lettersNeeded() * pipGap + 2, 50, 24, INK.ink, 'left');
    x += 208;
    hudChip(x, '🗺 MAP INKED', `${game.exploredPercent()}%`, INK.leaf);
    if (game.penaltyFlash > 0) {
      text(ctx, '+5s HERON!', 640, 92, 30, INK.coralDeep, 'center');
    }
  }

  function drawEnvelope(cx, cy, w, fill) {
    const h = w * 0.68;
    roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 3);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - h / 2);
    ctx.lineTo(cx, cy + h * 0.12);
    ctx.lineTo(cx + w / 2, cy - h / 2);
    ctx.stroke();
    ctx.fillStyle = INK.coral;
    ctx.fillRect(cx + w / 2 - 9, cy - h / 2 + 3, 6, 7);
  }

  function drawWallCell(geo, maze, x, y) {
    const px = geo.x + x * geo.cell;
    const py = geo.y + y * geo.cell;
    const tint = maze.wallTint[y * maze.cols + x];
    const fill = tint === 1 ? INK.coral : tint === 2 ? INK.mustard : INK.teal;
    roundRect(ctx, px + 1.5, py + 1.5, geo.cell - 3, geo.cell - 3, 6);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,253,246,0.35)';
    roundRect(ctx, px + 5, py + 4, geo.cell - 10, 5, 2.5);
    ctx.fill();
  }

  function drawGateCell(geo, maze, x, y, openGroup) {
    const px = geo.x + x * geo.cell;
    const py = geo.y + y * geo.cell;
    const cell = cellAt(maze, x, y);
    const group = cell === CELL_GATE_A ? 'A' : 'B';
    const open = group === openGroup;
    const horizontal = cellAt(maze, x - 1, y) !== CELL_WALL && cellAt(maze, x + 1, y) !== CELL_WALL;
    ctx.fillStyle = open ? INK.tealPale : INK.mustardPale;
    ctx.fillRect(px, py, geo.cell, geo.cell);
    const bars = 4;
    for (let i = 0; i < bars; i += 1) {
      const t = (i + 0.5) / bars;
      ctx.fillStyle = open ? INK.leaf : INK.mustard;
      ctx.strokeStyle = INK.ink;
      ctx.lineWidth = 2;
      if (horizontal) {
        const bx = px + t * geo.cell - 3;
        const bh = open ? geo.cell * 0.3 : geo.cell - 4;
        roundRect(ctx, bx, py + 2, 6, bh, 3);
        ctx.fill(); ctx.stroke();
      } else {
        const by = py + t * geo.cell - 3;
        const bw = open ? geo.cell * 0.3 : geo.cell - 4;
        roundRect(ctx, px + 2, by, bw, 6, 3);
        ctx.fill(); ctx.stroke();
      }
    }
    // Group badge: A/B letter in an ink-rimmed circle, green when open, coral when shut.
    ctx.beginPath();
    ctx.arc(px + geo.cell - 10, py + 10, 9, 0, Math.PI * 2);
    ctx.fillStyle = open ? INK.leaf : INK.coral;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    text(ctx, group, px + geo.cell - 10, py + 10.5, 12, INK.white, 'center');
  }

  function drawPostboxExit(geo, game) {
    const { exit } = game.maze;
    const cx = geo.x + (exit.x + 0.5) * geo.cell;
    const cy = geo.y + (exit.y + 0.5) * geo.cell;
    const unlocked = game.exitUnlocked();
    const pulse = 1 + Math.sin(frame / 9) * 0.08;
    ctx.beginPath();
    ctx.arc(cx, cy, geo.cell * 0.62 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = unlocked ? 'rgba(55,176,109,0.35)' : 'rgba(255,184,28,0.4)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = unlocked ? INK.leaf : INK.mustard;
    ctx.stroke();
    // Flag pole + waving flag.
    ctx.strokeStyle = INK.ink;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx + geo.cell * 0.3, cy + geo.cell * 0.42);
    ctx.lineTo(cx + geo.cell * 0.3, cy - geo.cell * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + geo.cell * 0.3, cy - geo.cell * 0.85);
    ctx.lineTo(cx + geo.cell * 0.95, cy - geo.cell * 0.68);
    ctx.lineTo(cx + geo.cell * 0.3, cy - geo.cell * 0.5);
    ctx.closePath();
    ctx.fillStyle = unlocked ? INK.leaf : INK.mustard;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // The postbox itself.
    const w = geo.cell * 0.78;
    const h = geo.cell * 0.92;
    roundRect(ctx, cx - w / 2, cy - h / 2 + 4, w, h, 9);
    ctx.fillStyle = INK.coral;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    roundRect(ctx, cx - w / 2 + 5, cy - h / 2 + 12, w - 10, 7, 3.5);
    ctx.fillStyle = INK.ink;
    ctx.fill();
    drawEnvelope(cx, cy + 9, w * 0.52, INK.white);
    // EXIT sign.
    const signW = Math.max(58, geo.cell * 1.5);
    inkBox(ctx, cx - signW / 2, cy - geo.cell * 1.28, signW, 26, unlocked ? INK.leaf : INK.ink, 8, 2.6);
    text(ctx, unlocked ? 'EXIT ▶' : '🔒 EXIT', cx, cy - geo.cell * 1.28 + 13.5, 16, INK.white, 'center');
  }

  function drawCourier(geo, game) {
    const p = game.player;
    const cx = geo.x + (p.px + 0.5) * geo.cell;
    const bob = p.moving ? Math.abs(Math.sin(frame / 4.5)) * 3 : Math.sin(frame / 14) * 1.4;
    const cy = geo.y + (p.py + 0.5) * geo.cell - bob;
    const r = geo.cell * 0.42;
    ctx.beginPath();
    ctx.ellipse(cx, geo.y + (p.py + 0.92) * geo.cell, r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(23,50,63,0.25)';
    ctx.fill();
    if (game.graceTime > 0) { // post-bump grace ring
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK.mustard;
      ctx.stroke();
    }
    // Satchel with a letter poking out, on the trailing side.
    drawEnvelope(cx - p.facing * r * 0.95, cy + r * 0.35, r * 1.05, INK.mustard);
    // Body: coral coat.
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.25, r * 0.82, 0, Math.PI * 2);
    ctx.fillStyle = INK.coral;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    // Face.
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, r * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd9b3';
    ctx.fill();
    ctx.stroke();
    // Teal post cap with brim toward facing.
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.55, r * 0.6, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = INK.teal;
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, cx + (p.facing > 0 ? r * 0.1 : -r * 0.95), cy - r * 0.62, r * 0.85, r * 0.2, 3);
    ctx.fillStyle = INK.tealDeep;
    ctx.fill();
    ctx.stroke();
    drawEnvelope(cx, cy - r * 0.86, r * 0.55, INK.white);
    // Eyes + smile.
    ctx.fillStyle = INK.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * r * 0.22 + p.facing * 2, cy - r * 0.38, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx + p.facing * 2, cy - r * 0.22, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  function drawHeron(geo, heron) {
    const cx = geo.x + (heron.px + 0.5) * geo.cell;
    const cy = geo.y + (heron.py + 0.5) * geo.cell;
    const s = geo.cell;
    const stepBob = Math.sin(frame / 5 + heron.index) * 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.4, s * 0.34, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(23,50,63,0.22)';
    ctx.fill();
    // Stilt legs.
    ctx.strokeStyle = INK.ink;
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * s * 0.12, cy + s * 0.18);
      ctx.lineTo(cx + side * s * 0.16, cy + s * 0.44);
      ctx.stroke();
    }
    // Body + wing.
    ctx.beginPath();
    ctx.ellipse(cx, cy + stepBob * 0.4, s * 0.4, s * 0.27, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK.white;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx - heron.facing * s * 0.05, cy + stepBob * 0.4, s * 0.26, s * 0.16, -0.3 * heron.facing, 0, Math.PI * 2);
    ctx.fillStyle = INK.sky;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // S-neck, head, dagger beak, crest.
    const hx = cx + heron.facing * s * 0.42;
    const hy = cy - s * 0.42 + stepBob;
    ctx.beginPath();
    ctx.moveTo(cx + heron.facing * s * 0.28, cy - s * 0.05);
    ctx.quadraticCurveTo(cx + heron.facing * s * 0.1, cy - s * 0.34, hx, hy + s * 0.06);
    ctx.lineWidth = s * 0.17;
    ctx.strokeStyle = INK.white;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK.ink;
    ctx.beginPath();
    ctx.arc(hx, hy, s * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = INK.white;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx + heron.facing * s * 0.12, hy - s * 0.05);
    ctx.lineTo(hx + heron.facing * s * 0.52, hy + s * 0.03);
    ctx.lineTo(hx + heron.facing * s * 0.12, hy + s * 0.09);
    ctx.closePath();
    ctx.fillStyle = INK.mustard;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - heron.facing * s * 0.08, hy - s * 0.14);
    ctx.lineTo(hx - heron.facing * s * 0.3, hy - s * 0.3);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK.coral;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx + heron.facing * 2, hy - 2, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = INK.ink;
    ctx.fill();
  }

  function drawMazeBoard(game) {
    const { maze } = game;
    const geo = boardGeometry(maze);
    inkBox(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, INK.paperDeep, 18, 4);
    // Canal floor: pale checker with little wave strokes.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (cellAt(maze, x, y) === CELL_WALL) continue;
        const px = geo.x + x * geo.cell;
        const py = geo.y + y * geo.cell;
        ctx.fillStyle = (x + y) % 2 === 0 ? '#d9f2ec' : '#c4e9e2';
        ctx.fillRect(px, py, geo.cell, geo.cell);
        if ((x * 7 + y * 13) % 5 === 0) {
          ctx.strokeStyle = 'rgba(14,124,134,0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px + geo.cell * 0.32, py + geo.cell * 0.62, geo.cell * 0.16, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(px + geo.cell * 0.66, py + geo.cell * 0.62, geo.cell * 0.16, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
        }
      }
    }
    // Checkpoint dock marker.
    const dockX = geo.x + (game.checkpoint.x + 0.5) * geo.cell;
    const dockY = geo.y + (game.checkpoint.y + 0.5) * geo.cell;
    ctx.beginPath();
    ctx.arc(dockX, dockY, geo.cell * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,184,28,0.55)';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK.mustard;
    ctx.stroke();
    text(ctx, '⚓', dockX, dockY + 1, Math.max(13, geo.cell * 0.42), INK.ink, 'center');
    // Queued click-path dots.
    ctx.fillStyle = INK.coral;
    for (const cell of game.pathQueue) {
      ctx.beginPath();
      ctx.arc(geo.x + (cell.x + 0.5) * geo.cell, geo.y + (cell.y + 0.5) * geo.cell, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const cell = cellAt(maze, x, y);
        if (cell === CELL_WALL) drawWallCell(geo, maze, x, y);
        else if (cell === CELL_GATE_A || cell === CELL_GATE_B) drawGateCell(geo, maze, x, y, game.openGroup());
      }
    }
    // Letters still out there, bobbing with a mustard halo.
    for (const letter of maze.letters) {
      if (letter.taken) continue;
      const cx = geo.x + (letter.x + 0.5) * geo.cell;
      const cy = geo.y + (letter.y + 0.5) * geo.cell + Math.sin(frame / 8 + letter.id * 2) * 3;
      ctx.beginPath();
      ctx.arc(cx, cy, geo.cell * 0.46, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,184,28,0.45)';
      ctx.fill();
      drawEnvelope(cx, cy, geo.cell * 0.78, INK.white);
    }
    drawPostboxExit(geo, game);
    for (const heron of game.herons) drawHeron(geo, heron);
    drawCourier(geo, game);
    // Message banner along the board foot.
    if (game.messageTime > 0 && game.message) {
      const w = Math.min(BOARD.w - 40, 26 + game.message.length * 10.5);
      inkBox(ctx, BOARD.x + (BOARD.w - w) / 2, BOARD.y + BOARD.h - 52, w, 40, INK.ink, 12, 3);
      text(ctx, game.message, BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h - 31, 19, INK.white, 'center', FONT_BODY);
    }
  }

  function drawMinimap(game) {
    const { maze } = game;
    const x = PANEL.x + 16;
    const y = PANEL.y + 16;
    const w = PANEL.w - 32;
    inkBox(ctx, x, y, w, 292, INK.white, 16, 3.5);
    text(ctx, '🗺 MAP', x + 18, y + 28, 26, INK.tealDeep);
    text(ctx, 'inks in as you explore', x + 118, y + 29, 16, INK.grey, 'left', FONT_BODY);
    text(ctx, `${game.exploredPercent()}%`, x + w - 18, y + 28, 30, INK.coral, 'right');
    const mapW = w - 36;
    const mapH = 218;
    const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
    const ox = x + (w - cell * maze.cols) / 2;
    const oy = y + 54 + (mapH - cell * maze.rows) / 2;
    for (let cy = 0; cy < maze.rows; cy += 1) {
      for (let cx = 0; cx < maze.cols; cx += 1) {
        const px = ox + cx * cell;
        const py = oy + cy * cell;
        const seen = game.explored.has(cellKey(cx, cy));
        const cellValue = cellAt(maze, cx, cy);
        if (!seen) {
          ctx.fillStyle = '#efe3c2';
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = 'rgba(23,50,63,0.16)';
          ctx.beginPath();
          ctx.arc(px + cell / 2, py + cell / 2, 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (cellValue === CELL_WALL) {
          ctx.fillStyle = INK.ink;
          ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        } else if (cellValue === CELL_GATE_A || cellValue === CELL_GATE_B) {
          ctx.fillStyle = INK.mustard;
          ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        } else {
          ctx.fillStyle = INK.teal;
          ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }
      }
    }
    for (const letter of maze.letters) {
      if (letter.taken || !game.explored.has(cellKey(letter.x, letter.y))) continue;
      ctx.beginPath();
      ctx.arc(ox + (letter.x + 0.5) * cell, oy + (letter.y + 0.5) * cell, Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
      ctx.fillStyle = INK.mustard;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = INK.ink;
      ctx.stroke();
    }
    // Exit always marked: the way out is worth finding.
    const ex = ox + (maze.exit.x + 0.5) * cell;
    const ey = oy + (maze.exit.y + 0.5) * cell;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(6, cell * 0.55), 0, Math.PI * 2);
    ctx.fillStyle = game.exitUnlocked() ? INK.leaf : INK.coral;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK.white;
    ctx.stroke();
    text(ctx, '★', ex, ey + 0.5, Math.max(10, cell * 0.8), INK.white, 'center');
    const pxp = ox + (game.player.px + 0.5) * cell;
    const pyp = oy + (game.player.py + 0.5) * cell;
    ctx.beginPath();
    ctx.arc(pxp, pyp, Math.max(5.5, cell * 0.5), 0, Math.PI * 2);
    ctx.fillStyle = INK.coral;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK.white;
    ctx.stroke();
  }

  function drawBellPanel(game) {
    const x = PANEL.x + 16;
    const y = PANEL.y + 324;
    const w = PANEL.w - 32;
    inkBox(ctx, x, y, w, 118, INK.ink, 16, 3.5);
    const bell = bellCountdown(game.bellTime);
    const cx = x + 62;
    const cy = y + 59;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fillStyle = INK.white;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 42, -Math.PI / 2, -Math.PI / 2 + bell.progress * Math.PI * 2);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fillStyle = INK.mustard;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    text(ctx, '🔔', cx, cy - 12, 26, INK.ink, 'center');
    text(ctx, `${bell.secondsLeft.toFixed(1)}s`, cx, cy + 20, 19, INK.ink, 'center');
    text(ctx, 'SLUICE BELL', x + 122, y + 30, 23, INK.mustard);
    const other = bell.openGroup === 'A' ? 'B' : 'A';
    text(ctx, `Gates ${bell.openGroup} OPEN`, x + 122, y + 62, 25, INK.leaf);
    text(ctx, `Gates ${other} shut — flip in ${bell.secondsLeft.toFixed(1)}s`, x + 122, y + 92, 16.5, INK.white, 'left', FONT_BODY);
  }

  function drawLegend(game) {
    const x = PANEL.x + 16;
    const y = PANEL.y + 456;
    const w = PANEL.w - 32;
    inkBox(ctx, x, y, w, 76, INK.white, 16, 3);
    const rows = [
      ['✉', `Collect ${game.lettersNeeded()} letters → postbox opens`, INK.coralDeep],
      ['🦩', 'Heron bump = back to ⚓ checkpoint, +5s', INK.tealDeep],
      ['⌨', 'WASD/arrows · click to walk · Space waits', INK.ink],
    ];
    rows.forEach(([icon, label, color], i) => {
      text(ctx, icon, x + 22, y + 20 + i * 22, 16, color, 'center');
      text(ctx, label, x + 44, y + 20 + i * 22, 14.5, INK.ink, 'left', FONT_BODY);
    });
  }

  function drawButtons(buttons) {
    for (const button of buttons) {
      inkBox(ctx, button.x, button.y, button.w, button.h, button.fill, 14, 3.4);
      const dark = button.fill === INK.mustard;
      text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1, button.h >= 60 ? 24 : 17, dark ? INK.ink : INK.white, 'center');
    }
  }

  function drawTitleOverlay(game, best) {
    ctx.fillStyle = 'rgba(255,246,227,0.62)';
    ctx.fillRect(BOARD.x, BOARD.y, 640, BOARD.h);
    inkBox(ctx, 44, 112, 580, 512, 'rgba(255,253,246,0.96)', 22, 4.5);
    text(ctx, 'PAPER', 74, 168, 72, INK.coral);
    text(ctx, 'TIDE POST', 74, 240, 72, INK.teal);
    drawEnvelope(520, 196, 96, INK.mustard);
    text(ctx, 'Outrun the rotating sluice gates!', 74, 292, 27, INK.ink);
    const lines = [
      '5 canal mazes · 12 letters · 1 self-inking map',
      'Every run timed against par, every step counted.',
      'Gates A and B flip on the bell — shortcuts open,',
      'shortcuts seal. Dodge the herons (+5s a bump!).',
    ];
    lines.forEach((line, i) => text(ctx, line, 74, 332 + i * 30, 20, INK.ink, 'left', FONT_BODY));
    if (best) text(ctx, `Best grade so far: ${best}`, 74, 446, 19, INK.coralDeep);
    text(ctx, 'Pick a canal (unlocked levels):', 74, 552, 16, INK.grey, 'left', FONT_BODY);
  }

  function drawHelpOverlay() {
    ctx.fillStyle = 'rgba(23,50,63,0.45)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    inkBox(ctx, 290, 84, 700, 552, INK.white, 22, 4.5);
    text(ctx, 'HOW TO PLAY', 640, 140, 44, INK.coral, 'center');
    const lines = [
      ['🎯', 'Collect every ✉ letter in the canal, then reach the'],
      ['', 'coral EXIT postbox. It stays locked until the bag is full.'],
      ['🔔', 'Sluice gates A and B take turns opening on the bell'],
      ['', 'cycle (watch the countdown ring). Gates are shortcuts —'],
      ['', 'the long way round always works, the gate is faster.'],
      ['🦩', 'Heron sentries patrol fixed loops. A bump sends you'],
      ['', 'back to your ⚓ checkpoint (dock / last letter) and +5s.'],
      ['🗺', 'Your map inks in as you explore. ★ marks the exit.'],
      ['⌨', 'WASD / arrows to glide · click a cell to pathfind-walk'],
      ['', 'Space waits a beat · P pauses · R restarts · M mutes'],
      ['🏆', `5 mazes, ${TOTAL_LETTERS} letters, par ${formatClock(TOTAL_PAR)} total. Grade S/A/B/C.`],
    ];
    lines.forEach(([icon, line], i) => {
      if (icon) text(ctx, icon, 348, 196 + i * 34, 22, INK.ink, 'center');
      text(ctx, line, 386, 196 + i * 34, 20, INK.ink, 'left', FONT_BODY);
    });
  }

  function statRow(label, value, x, y, w) {
    text(ctx, label, x, y, 19, INK.grey, 'left', FONT_BODY);
    text(ctx, value, x + w, y, 23, INK.ink, 'right');
  }

  function drawLevelDoneOverlay(game) {
    const result = game.levelResults[game.levelIndex];
    if (!result) return;
    ctx.fillStyle = 'rgba(23,50,63,0.4)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    inkBox(ctx, 340, 120, 600, 500, INK.white, 22, 4.5);
    text(ctx, 'DELIVERY COMPLETE!', 640, 176, 40, INK.teal, 'center');
    text(ctx, `${result.name} · Level ${result.level + 1} of ${LEVELS.length}`, 640, 216, 20, INK.grey, 'center', FONT_BODY);
    ctx.beginPath();
    ctx.arc(640, 316, 64, 0, Math.PI * 2);
    ctx.fillStyle = result.grade === 'S' ? INK.mustard : result.grade === 'A' ? INK.leaf : INK.sky;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    text(ctx, result.grade, 640, 320, 76, INK.white, 'center');
    text(ctx, 'GRADE', 640, 398, 16, INK.grey, 'center');
    statRow('⏱ Time vs par', `${formatClock(result.time)} / ${formatClock(result.par)}`, 430, 440, 420);
    statRow('👣 Steps', String(result.steps), 430, 476, 420);
    statRow('🗺 Map inked', `${result.explored}%`, 430, 512, 420);
  }

  function drawVictoryOverlay(game, best) {
    const summary = game.runSummary();
    ctx.fillStyle = 'rgba(23,50,63,0.42)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    inkBox(ctx, 300, 66, 680, 614, INK.white, 22, 4.5);
    text(ctx, '🏆 ALL POST DELIVERED!', 640, 122, 42, INK.coral, 'center');
    text(ctx, `5 canals · ${summary.letters}/${summary.totalLetters} letters · every step counted`, 640, 162, 19, INK.grey, 'center', FONT_BODY);
    ctx.beginPath();
    ctx.arc(470, 268, 78, 0, Math.PI * 2);
    ctx.fillStyle = summary.grade === 'S' ? INK.mustard : summary.grade === 'A' ? INK.leaf : INK.sky;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK.ink;
    ctx.stroke();
    text(ctx, summary.grade, 470, 272, 96, INK.white, 'center');
    text(ctx, 'FINAL GRADE', 470, 368, 16, INK.grey, 'center');
    statRow('⏱ Total time', formatClock(summary.time), 600, 216, 320);
    statRow('🎯 Total par', formatClock(summary.par), 600, 256, 320);
    statRow('👣 Total steps', String(summary.steps), 600, 296, 320);
    statRow('🦩 Heron bumps', String(summary.bumps), 600, 336, 320);
    if (best) text(ctx, `Best grade: ${best}`, 760, 372, 17, INK.coralDeep, 'center');
    // Per-level ledger.
    let y = 420;
    for (const result of summary.results) {
      text(ctx, `${result.level + 1}. ${result.name}`, 380, y, 18, INK.ink, 'left', FONT_BODY);
      text(ctx, `${formatClock(result.time)} / par ${formatClock(result.par)}`, 760, y, 18, INK.ink, 'right', FONT_BODY);
      inkBox(ctx, 790, y - 16, 44, 32, result.grade === 'S' ? INK.mustard : INK.tealPale, 8, 2.4);
      text(ctx, result.grade, 812, y + 1, 20, INK.ink, 'center');
      y += 36;
    }
  }

  function drawPausedOverlay() {
    ctx.fillStyle = 'rgba(23,50,63,0.45)';
    ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
    inkBox(ctx, 288, 300, 400, 140, INK.white, 20, 4.5);
    text(ctx, '❚❚ PAUSED', 488, 352, 44, INK.teal, 'center');
    text(ctx, 'Press P or RESUME to keep delivering', 488, 402, 18, INK.grey, 'center', FONT_BODY);
  }

  return {
    draw(game, screen, ui = {}) {
      frame += 1;
      drawPaper();
      drawTopBar(game);
      drawMazeBoard(game);
      drawMinimap(game);
      drawBellPanel(game);
      drawLegend(game);
      if (screen === SCREEN_TITLE) drawTitleOverlay(game, ui.best);
      if (screen === SCREEN_PAUSED) drawPausedOverlay();
      if (screen === SCREEN_HELP) drawHelpOverlay();
      if (screen === SCREEN_LEVEL_DONE) drawLevelDoneOverlay(game);
      if (screen === SCREEN_VICTORY) drawVictoryOverlay(game, ui.best);
      drawButtons(buttonsFor(screen, game, ui.muted));
    },
  };
}
