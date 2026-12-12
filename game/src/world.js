// The courier run itself: movement, the sluice bell, heron sentries, letters, the
// self-inking map, timer/steps counting, and grading. Pure state and rules — no DOM —
// so node tests and screenshot staging drive exactly the game the browser plays.
import {
  BELL_CYCLE_SECONDS, HERON_PENALTY_SECONDS, HERON_STEP_SECONDS, LEVELS,
  PLAYER_CELLS_PER_SECOND, TOTAL_LETTERS, TOTAL_PAR, gradeForRatio,
} from './config.js';
import { cellKey, findPath, generateMaze, isPassable, openCells } from './maze.js';

export const EVENT_NONE = 0;
export const EVENT_STEP = 1;
export const EVENT_LETTER = 2;
export const EVENT_BELL = 4;
export const EVENT_BUMP = 8;
export const EVENT_LEVEL_DONE = 16;
export const EVENT_RUN_DONE = 32;
export const EVENT_LOCKED = 64;

/** Which gate group the bell holds open at a moment in the cycle. */
export function openGroupAt(bellTime) {
  const phase = ((bellTime % BELL_CYCLE_SECONDS) + BELL_CYCLE_SECONDS) % BELL_CYCLE_SECONDS;
  return phase < BELL_CYCLE_SECONDS / 2 ? 'A' : 'B';
}

/** Seconds until the bell flips the gates, and the 0..1 progress through this half cycle. */
export function bellCountdown(bellTime) {
  const half = BELL_CYCLE_SECONDS / 2;
  const phase = ((bellTime % BELL_CYCLE_SECONDS) + BELL_CYCLE_SECONDS) % BELL_CYCLE_SECONDS;
  const into = phase % half;
  return { secondsLeft: half - into, progress: into / half, openGroup: openGroupAt(bellTime) };
}

export function createGame(seedOffset = 0) {
  const game = {
    seedOffset,
    levelIndex: 0,
    unlocked: 1,
    maze: null,
    player: { x: 1, y: 1, px: 1, py: 1, facing: 1, moving: false },
    checkpoint: { x: 1, y: 1 },
    herons: [],
    explored: new Set(),
    floorTotal: 1,
    time: 0,
    levelTime: 0,
    steps: 0,
    levelSteps: 0,
    bumps: 0,
    lettersGot: 0,
    levelLettersGot: 0,
    bellTime: 0,
    penaltyFlash: 0,
    message: '',
    messageTime: 0,
    pathQueue: [],
    levelResults: [],
    finished: false,
    finalGrade: null,
    waitBeat: 0,
    graceTime: 0,
  };

  function inkAround(x, y) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        game.explored.add(cellKey(x + dx, y + dy));
      }
    }
  }

  /** Explored share of this level's open canal cells, 0..100. */
  game.exploredPercent = function exploredPercent() {
    let seen = 0;
    for (const cell of openCells(game.maze)) {
      if (game.explored.has(cellKey(cell.x, cell.y))) seen += 1;
    }
    return Math.round((seen / game.floorTotal) * 100);
  };

  game.openGroup = () => openGroupAt(game.bellTime);
  game.lettersNeeded = () => game.maze.letters.length;
  game.exitUnlocked = () => game.levelLettersGot >= game.lettersNeeded();

  /** Load a level fresh: new maze, courier at the dock, map blank, bell at the top. */
  game.startLevel = function startLevel(index, keepRunTotals = true) {
    game.levelIndex = index;
    const level = LEVELS[index];
    game.maze = generateMaze(level, seedOffset);
    game.floorTotal = openCells(game.maze).length;
    game.player = { x: game.maze.start.x, y: game.maze.start.y, px: game.maze.start.x, py: game.maze.start.y, facing: 1, moving: false };
    game.checkpoint = { ...game.maze.start };
    game.herons = game.maze.heronRoutes.map((route, i) => ({
      route, index: Math.floor(route.length / 3) * i % Math.max(1, route.length),
      x: route[0].x, y: route[0].y, px: route[0].x, py: route[0].y, timer: i * 0.21, facing: -1,
    }));
    for (const heron of game.herons) {
      const cell = heron.route[heron.index];
      heron.x = cell.x; heron.y = cell.y; heron.px = cell.x; heron.py = cell.y;
    }
    game.explored = new Set();
    inkAround(game.player.x, game.player.y);
    game.levelTime = 0;
    game.levelSteps = 0;
    game.levelLettersGot = 0;
    game.bellTime = 0;
    game.pathQueue = [];
    game.penaltyFlash = 0;
    game.message = `${level.name} — collect ${level.letters} letter${level.letters > 1 ? 's' : ''}, then reach the postbox!`;
    game.messageTime = 3.2;
    if (!keepRunTotals) {
      game.time = 0; game.steps = 0; game.bumps = 0; game.lettersGot = 0;
      game.levelResults = []; game.finished = false; game.finalGrade = null;
    }
    return game;
  };

  /** Begin a full five-level run from level one. */
  game.startRun = function startRun() {
    game.unlocked = Math.max(game.unlocked, 1);
    return game.startLevel(0, false);
  };

  function say(text, seconds = 2.4) {
    game.message = text;
    game.messageTime = seconds;
  }

  function bumpByHeron() {
    game.bumps += 1;
    game.time += HERON_PENALTY_SECONDS;
    game.levelTime += HERON_PENALTY_SECONDS;
    game.penaltyFlash = 1.2;
    game.player.x = game.checkpoint.x;
    game.player.y = game.checkpoint.y;
    game.player.px = game.checkpoint.x;
    game.player.py = game.checkpoint.y;
    game.player.moving = false;
    game.pathQueue = [];
    game.graceTime = 2.5; // brief grace so the same heron cannot chain-bump the courier
    inkAround(game.player.x, game.player.y);
    say(`Heron bump! Back to the last postbox, +${HERON_PENALTY_SECONDS}s`, 2.6);
    return EVENT_BUMP;
  }

  function arriveAtCell() {
    let events = EVENT_STEP;
    const { x, y } = game.player;
    inkAround(x, y);
    for (const letter of game.maze.letters) {
      if (!letter.taken && letter.x === x && letter.y === y) {
        letter.taken = true;
        game.levelLettersGot += 1;
        game.lettersGot += 1;
        game.checkpoint = { x, y };
        events |= EVENT_LETTER;
        say(game.exitUnlocked()
          ? 'All letters in! The postbox gate is OPEN — go!'
          : `Letter collected (${game.levelLettersGot}/${game.lettersNeeded()}). Checkpoint inked.`);
      }
    }
    if (x === game.maze.exit.x && y === game.maze.exit.y) {
      if (game.exitUnlocked()) {
        const level = LEVELS[game.levelIndex];
        const result = {
          level: game.levelIndex, name: level.name, time: game.levelTime, par: level.par,
          steps: game.levelSteps, explored: game.exploredPercent(),
          grade: gradeForRatio(game.levelTime / level.par),
        };
        game.levelResults[game.levelIndex] = result;
        game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length, game.levelIndex + 2));
        events |= EVENT_LEVEL_DONE;
        if (game.levelIndex === LEVELS.length - 1) {
          game.finished = true;
          game.finalGrade = gradeForRatio(game.time / TOTAL_PAR);
          events |= EVENT_RUN_DONE;
        }
      } else {
        events |= EVENT_LOCKED;
        say(`Postbox locked — ${game.lettersNeeded() - game.levelLettersGot} letter(s) still out there!`);
      }
    }
    if (game.graceTime <= 0) {
      for (const heron of game.herons) {
        if (heron.x === x && heron.y === y) return events | bumpByHeron();
      }
    }
    return events;
  }

  /**
   * Try to step the courier one cell. Returns event flags. A shut gate or wall refuses
   * the step; the exit postbox refuses entry until every letter is collected (the cell
   * itself is standable so the lock message can trigger, but the level does not end).
   */
  game.tryStep = function tryStep(dx, dy) {
    if (game.finished) return EVENT_NONE;
    const nx = game.player.x + dx;
    const ny = game.player.y + dy;
    if (dx !== 0) game.player.facing = dx;
    if (!isPassable(game.maze, nx, ny, game.openGroup())) {
      const gateThere = game.maze.gates.some((g) => g.x === nx && g.y === ny);
      if (gateThere) say(`Sluice gate ${game.openGroup() === 'A' ? 'B' : 'A'} is shut — wait for the bell!`, 1.6);
      return EVENT_NONE;
    }
    game.player.x = nx;
    game.player.y = ny;
    game.steps += 1;
    game.levelSteps += 1;
    return arriveAtCell();
  };

  /** Queue a click-to-walk path (BFS respecting the gates as they stand right now). */
  game.walkTo = function walkTo(x, y) {
    const path = findPath(game.maze, game.player, { x, y }, game.openGroup());
    if (!path || path.length === 0) return false;
    game.pathQueue = path;
    return true;
  };

  /**
   * Advance the run by dt seconds. `held` is the currently held direction {dx, dy} or
   * null; a queued click-path is followed when no key is held. Returns event flags.
   */
  game.update = function update(dt, held = null) {
    let events = EVENT_NONE;
    if (game.finished) return events;
    game.time += dt;
    game.levelTime += dt;
    const groupBefore = game.openGroup();
    game.bellTime += dt;
    if (game.openGroup() !== groupBefore) {
      events |= EVENT_BELL;
      say(`Bell! Sluice gates ${game.openGroup()} swing open`, 1.4);
    }
    if (game.penaltyFlash > 0) game.penaltyFlash = Math.max(0, game.penaltyFlash - dt);
    if (game.messageTime > 0) game.messageTime = Math.max(0, game.messageTime - dt);
    if (game.waitBeat > 0) game.waitBeat = Math.max(0, game.waitBeat - dt);
    if (game.graceTime > 0) game.graceTime = Math.max(0, game.graceTime - dt);

    // Herons patrol their fixed loops; meeting one costs time and position.
    for (const heron of game.herons) {
      heron.timer += dt;
      if (heron.timer >= HERON_STEP_SECONDS) {
        heron.timer = 0;
        heron.index = (heron.index + 1) % heron.route.length;
        const cell = heron.route[heron.index];
        if (cell.x !== heron.x) heron.facing = Math.sign(cell.x - heron.x);
        heron.x = cell.x;
        heron.y = cell.y;
        if (heron.x === game.player.x && heron.y === game.player.y && game.graceTime <= 0) events |= bumpByHeron();
      }
      const ease = Math.min(1, dt * 7);
      heron.px += (heron.x - heron.px) * ease;
      heron.py += (heron.y - heron.py) * ease;
    }

    // Smooth cell-to-cell gliding: step when close to the current cell centre.
    const p = game.player;
    const distToCell = Math.hypot(p.x - p.px, p.y - p.py);
    p.moving = distToCell > 0.02;
    if (distToCell <= 0.08 && game.waitBeat <= 0) {
      p.px = p.x; p.py = p.y;
      let dir = held;
      if (!dir && game.pathQueue.length > 0) {
        const next = game.pathQueue[0];
        dir = { dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) };
        if (Math.abs(next.x - p.x) + Math.abs(next.y - p.y) !== 1) {
          game.pathQueue = [];
          dir = null;
        }
      }
      if (dir && (dir.dx !== 0 || dir.dy !== 0)) {
        const before = { x: p.x, y: p.y };
        events |= game.tryStep(dir.dx, dir.dy);
        if (game.pathQueue.length > 0 && p.x === game.pathQueue[0].x && p.y === game.pathQueue[0].y) {
          game.pathQueue.shift();
        } else if (p.x === before.x && p.y === before.y) {
          game.pathQueue = []; // gate shut under the queued route: stop, player re-plans
        }
      }
    }
    const travel = PLAYER_CELLS_PER_SECOND * dt;
    const gapX = p.x - p.px;
    const gapY = p.y - p.py;
    const gap = Math.hypot(gapX, gapY);
    if (gap > 0.001) {
      const move = Math.min(gap, travel);
      p.px += (gapX / gap) * move;
      p.py += (gapY / gap) * move;
    }
    return events;
  };

  /** Space: wait one beat in place (lets a heron pass or a gate flip). */
  game.wait = function wait() {
    game.waitBeat = 0.45;
    game.pathQueue = [];
  };

  /** Run totals for the victory screen. */
  game.runSummary = function runSummary() {
    return {
      time: game.time, par: TOTAL_PAR, steps: game.steps, bumps: game.bumps,
      letters: game.lettersGot, totalLetters: TOTAL_LETTERS,
      grade: game.finalGrade ?? gradeForRatio(game.time / TOTAL_PAR),
      results: game.levelResults.filter(Boolean),
    };
  };

  game.startRun();
  return game;
}
