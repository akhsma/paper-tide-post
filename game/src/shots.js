// Screenshot scenes behind ?shot=cover|gates|map|victory|title. Each scene plays the real
// rules forward with a BFS autopilot (nearest letter first, then the exit postbox, waiting
// out shut gates and herons), so every frame is a moment a real run passes through and the
// same seed always stages the same frame.
import { STEP } from './config.js';
import { DIRECTIONS, cellKey, findPath, isPassable, openCells } from './maze.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY } from './render.js';
import { EVENT_LEVEL_DONE, EVENT_RUN_DONE } from './world.js';

/** Next autopilot target: nearest uncollected letter, else the exit. */
function autopilotTarget(game) {
  let best = null;
  let bestLen = Infinity;
  for (const letter of game.maze.letters) {
    if (letter.taken) continue;
    const path = findPath(game.maze, game.player, letter, game.openGroup())
      ?? findPath(game.maze, game.player, letter, 'none');
    if (path && path.length < bestLen) { bestLen = path.length; best = letter; }
  }
  return best ?? game.maze.exit;
}

/**
 * Drive the game with the autopilot until `until(game)` is true or the step budget runs
 * out. `pace` idle seconds are inserted per cell so staged clocks look human, not robotic.
 */
/** BFS that steers around heron-adjacent cells when a detour exists. */
function cautiousPath(game, target) {
  const danger = new Set();
  for (const heron of game.herons) {
    danger.add(cellKey(heron.x, heron.y));
    for (const d of DIRECTIONS) danger.add(cellKey(heron.x + d.dx, heron.y + d.dy));
  }
  const start = game.player;
  const prev = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const d of DIRECTIONS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const key = cellKey(nx, ny);
      if (prev.has(key) || !isPassable(game.maze, nx, ny, game.openGroup())) continue;
      if (danger.has(key) && !(nx === target.x && ny === target.y)) continue;
      prev.set(key, cur);
      if (nx === target.x && ny === target.y) {
        const path = [];
        let node = { x: nx, y: ny };
        while (node && !(node.x === start.x && node.y === start.y)) {
          path.unshift(node);
          node = prev.get(cellKey(node.x, node.y));
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function driveAutopilot(game, until, { maxSteps = 40000, pace = 0.32 } = {}) {
  let events = 0;
  for (let i = 0; i < maxSteps && !until(game); i += 1) {
    const target = autopilotTarget(game);
    const path = cautiousPath(game, target) ?? findPath(game.maze, game.player, target, game.openGroup());
    if (!path || path.length === 0) {
      events |= game.update(STEP, null); // gate shut on the only shortcut: wait for the bell
      continue;
    }
    const next = path[0];
    const heronOnNext = game.graceTime <= 0 && game.herons.some((h) => h.x === next.x && h.y === next.y);
    const heronNearPlayer = game.herons.some(
      (h) => Math.abs(h.x - game.player.x) + Math.abs(h.y - game.player.y) <= 1,
    );
    const heronNear = heronOnNext && !heronNearPlayer;
    if (heronNear) {
      for (let w = 0; w < 18 && !until(game); w += 1) events |= game.update(STEP, null);
      continue;
    }
    const dir = { dx: Math.sign(next.x - game.player.x), dy: Math.sign(next.y - game.player.y) };
    const before = { x: game.player.x, y: game.player.y };
    for (let w = 0; w < 40 && game.player.x === before.x && game.player.y === before.y && !until(game); w += 1) {
      events |= game.update(STEP, dir);
    }
    // Human pace: a beat of reading the canal between cells (timer and herons keep moving).
    const heronClose = game.herons.some(
      (h) => Math.abs(h.x - game.player.x) + Math.abs(h.y - game.player.y) <= 3,
    );
    const idleSteps = heronClose ? 0 : Math.round(pace / STEP);
    for (let w = 0; w < idleSteps && !until(game); w += 1) events |= game.update(STEP, null);
    if (events & (EVENT_LEVEL_DONE | EVENT_RUN_DONE)) break;
  }
  return events;
}

/** Stage a named scene on a fresh game and return the screen to draw. */
export function stageShot(name, game) {
  if (name === 'title' || name === 'start') {
    game.startRun();
    driveAutopilot(game, (g) => g.levelSteps >= 14);
    return SCREEN_TITLE;
  }
  if (name === 'gates') {
    game.startRun();
    game.unlocked = 5;
    game.startLevel(2);
    driveAutopilot(game, (g) => g.levelLettersGot >= 1 && g.exploredPercent() >= 42, { pace: 0.6 });
    game.bellTime = 3.55; // ring nearly full: the flip is about to happen
    game.message = 'Bell! Sluice gates B swing open';
    game.messageTime = 3;
    return SCREEN_PLAY;
  }
  if (name === 'map') {
    game.startRun();
    game.unlocked = 5;
    game.startLevel(3);
    driveAutopilot(game, (g) => g.levelLettersGot >= 2, { pace: 0.45 });
    // Wander to the farthest un-inked canal cells (click-to-walk rules) until the map
    // is mostly filled, then stop well short of the exit.
    for (let leg = 0; leg < 14 && game.exploredPercent() < 72; leg += 1) {
      let target = null;
      let bestScore = -1;
      for (const cell of openCells(game.maze)) {
        if (game.explored.has(cellKey(cell.x, cell.y))) continue;
        if (cell.x === game.maze.exit.x && cell.y === game.maze.exit.y) continue;
        const path = findPath(game.maze, game.player, cell, 'none');
        if (path && path.length > bestScore) { bestScore = path.length; target = cell; }
      }
      if (!target || !game.walkTo(target.x, target.y)) break;
      for (let i = 0; i < 60 * 20 && game.pathQueue.length > 0 && game.exploredPercent() < 72; i += 1) {
        game.update(STEP, null);
        if (i % 22 === 21) { // human pace between cells
          for (let w = 0; w < 7; w += 1) game.update(STEP, null);
        }
      }
    }
    game.pathQueue = [];
    game.bellTime = 5.4;
    game.message = 'All letters in! The postbox gate is OPEN — go!';
    game.messageTime = 3;
    return SCREEN_PLAY;
  }
  if (name === 'victory' || name === 'end') {
    game.startRun();
    for (let level = 0; level < 5; level += 1) {
      driveAutopilot(game, (g) => g.levelResults[level] !== undefined, { pace: 0.8, maxSteps: 90000 });
      if (level < 4) game.startLevel(level + 1);
    }
    return SCREEN_VICTORY;
  }
  // cover / play: mid-run on the first canal, one letter in, heading for the next.
  game.startRun();
  driveAutopilot(game, (g) => g.levelLettersGot >= 1 && g.exploredPercent() >= 38, { pace: 0.6 });
  driveAutopilot(game, (g) => g.levelSteps >= 46, { pace: 0.45 });
  game.bellTime = 2.2;
  game.message = game.exitUnlocked() ? 'All letters in! The postbox gate is OPEN — go!' : `Letter collected (${game.levelLettersGot}/${game.lettersNeeded()}). Checkpoint inked.`;
  game.messageTime = 3;
  return SCREEN_PLAY;
}
