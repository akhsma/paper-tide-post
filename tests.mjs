// Rule tests for PAPER TIDE POST. Run: node tests.mjs
// Covers maze solvability in every gate state, determinism, movement/collision, the bell
// cycle, heron bump penalty, timer/steps, letter gating, level/run completion and grades,
// click-to-walk pathfinding, and the main.ts dossier hand-in.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BELL_CYCLE_SECONDS, HERON_PENALTY_SECONDS, LEVELS, STEP, TOTAL_LETTERS, gradeForRatio } from './game/src/config.js';
import { findPath, generateMaze, isPassable } from './game/src/maze.js';
import { bellCountdown, createGame, openGroupAt, EVENT_BUMP, EVENT_LEVEL_DONE, EVENT_LOCKED, EVENT_RUN_DONE } from './game/src/world.js';
import { driveAutopilot } from './game/src/shots.js';

const here = dirname(fileURLToPath(import.meta.url));
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

// --- Maze generation: solvable start -> every letter -> exit, in every gate state. ---
for (const [index, level] of LEVELS.entries()) {
  for (const seedOffset of [0, 1, 7]) {
    const maze = generateMaze(level, seedOffset);
    check(`level ${index + 1} seed+${seedOffset}: solvable with gates shut, A open, B open`, () => {
      for (const group of ['none', 'A', 'B', 'both']) {
        assert.ok(findPath(maze, maze.start, maze.exit, group), `exit unreachable (${group})`);
        for (const letter of maze.letters) {
          assert.ok(findPath(maze, maze.start, letter, group), `letter unreachable (${group})`);
          assert.ok(findPath(maze, letter, maze.exit, group), `letter->exit unreachable (${group})`);
        }
      }
      assert.equal(maze.letters.length, level.letters);
      assert.equal(maze.gates.length, level.gates);
      assert.ok(maze.heronRoutes.length >= 1 && maze.heronRoutes.length <= level.herons);
    });
  }
}

check('12 letters across the 5 levels', () => assert.equal(TOTAL_LETTERS, 12));

check('determinism: same seed, same maze; different seed, different maze', () => {
  const a = generateMaze(LEVELS[2], 0);
  const b = generateMaze(LEVELS[2], 0);
  const c = generateMaze(LEVELS[2], 1);
  assert.deepEqual(a.cells, b.cells);
  assert.deepEqual(a.letters, b.letters);
  assert.notDeepEqual(a.cells, c.cells);
});

// --- Bell cycle. ---
check('sluice bell flips A/B every half cycle with a countdown', () => {
  assert.equal(openGroupAt(0), 'A');
  assert.equal(openGroupAt(BELL_CYCLE_SECONDS / 2 - 0.01), 'A');
  assert.equal(openGroupAt(BELL_CYCLE_SECONDS / 2), 'B');
  assert.equal(openGroupAt(BELL_CYCLE_SECONDS), 'A');
  const bell = bellCountdown(1);
  assert.ok(bell.secondsLeft > 2.9 && bell.secondsLeft < 3.1);
  assert.ok(bell.progress > 0.24 && bell.progress < 0.26);
});

// --- Movement, collision, counting. ---
check('walls block, open cells step, steps and timer count', () => {
  const game = createGame(0);
  const start = { ...game.player };
  // Find a walled direction and an open direction from the dock.
  let moved = false;
  for (const dir of [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]) {
    const passable = isPassable(game.maze, start.x + dir.dx, start.y + dir.dy, game.openGroup());
    const stepsBefore = game.steps;
    game.tryStep(dir.dx, dir.dy);
    if (passable) {
      assert.equal(game.steps, stepsBefore + 1);
      moved = true;
      break;
    }
    assert.equal(game.steps, stepsBefore, 'wall step must not count');
    assert.deepEqual({ x: game.player.x, y: game.player.y }, { x: start.x, y: start.y });
  }
  assert.ok(moved, 'dock must have an open neighbour');
  const t0 = game.time;
  for (let i = 0; i < 60; i += 1) game.update(STEP, null);
  assert.ok(Math.abs(game.time - t0 - 1) < 0.02, 'timer advances one second per 60 steps');
});

check('shut gate refuses entry, open gate admits it', () => {
  const game = createGame(0);
  game.startLevel(4);
  const gate = game.maze.gates[0];
  // Stand beside the gate on a floor neighbour.
  const neighbour = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]
    .map((d) => ({ x: gate.x + d.dx, y: gate.y + d.dy, back: { dx: -d.dx, dy: -d.dy } }))
    .find((n) => isPassable(game.maze, n.x, n.y, 'none'));
  assert.ok(neighbour);
  game.player.x = neighbour.x;
  game.player.y = neighbour.y;
  game.bellTime = gate.group === 'A' ? BELL_CYCLE_SECONDS / 2 : 0; // this gate shut
  game.tryStep(neighbour.back.dx, neighbour.back.dy);
  assert.deepEqual({ x: game.player.x, y: game.player.y }, { x: neighbour.x, y: neighbour.y }, 'shut gate blocked');
  game.bellTime = gate.group === 'A' ? 0 : BELL_CYCLE_SECONDS / 2; // this gate open
  game.tryStep(neighbour.back.dx, neighbour.back.dy);
  assert.deepEqual({ x: game.player.x, y: game.player.y }, { x: gate.x, y: gate.y }, 'open gate admitted');
});

check('click-to-walk pathfinds and arrives', () => {
  const game = createGame(0);
  const letter = game.maze.letters[0];
  assert.ok(game.walkTo(letter.x, letter.y));
  for (let i = 0; i < 60 * 30 && game.levelLettersGot === 0; i += 1) {
    game.update(STEP, null);
    if (game.pathQueue.length === 0 && game.levelLettersGot === 0) game.walkTo(letter.x, letter.y);
  }
  assert.equal(game.levelLettersGot, 1);
  assert.deepEqual(game.checkpoint, { x: letter.x, y: letter.y }, 'letter inks a checkpoint');
});

check('exit stays locked until every letter is collected', () => {
  const game = createGame(0);
  const path = findPath(game.maze, game.player, game.maze.exit, 'none');
  let events = 0;
  for (const cell of path) {
    events = game.tryStep(Math.sign(cell.x - game.player.x), Math.sign(cell.y - game.player.y));
  }
  assert.ok(events & EVENT_LOCKED, 'locked event on early exit');
  assert.equal(game.levelResults[0], undefined, 'level not completed early');
});

check('heron bump: back to checkpoint, +5s, counted', () => {
  const game = createGame(0);
  driveAutopilot(game, (g) => g.levelSteps >= 8, { pace: 0 });
  const checkpoint = { ...game.checkpoint };
  const timeBefore = game.time;
  const heron = game.herons[0];
  heron.x = game.player.x;
  heron.y = game.player.y;
  heron.timer = 10; // force a patrol step onto/through the courier cell next update
  heron.route = [{ x: game.player.x, y: game.player.y }, { x: game.player.x, y: game.player.y }];
  heron.index = 0;
  const events = game.update(STEP, null);
  assert.ok(events & EVENT_BUMP, 'bump event fired');
  assert.deepEqual({ x: game.player.x, y: game.player.y }, checkpoint);
  assert.ok(game.time >= timeBefore + HERON_PENALTY_SECONDS, 'penalty seconds added');
  assert.equal(game.bumps, 1);
});

check('explored map inks in as the courier moves', () => {
  const game = createGame(0);
  const before = game.exploredPercent();
  driveAutopilot(game, (g) => g.levelLettersGot >= 1, { pace: 0 });
  assert.ok(game.exploredPercent() > before + 10, `${before}% -> ${game.exploredPercent()}%`);
});

// --- Full run: completion, grades, totals. ---
check('autopilot completes all 5 levels and earns a grade', () => {
  const game = createGame(0);
  let lastEvents = 0;
  for (let level = 0; level < LEVELS.length; level += 1) {
    lastEvents = driveAutopilot(game, (g) => g.levelResults[level] !== undefined, { pace: 0.05, maxSteps: 120000 });
    assert.ok(game.levelResults[level], `level ${level + 1} completed`);
    assert.ok(['S', 'A', 'B', 'C'].includes(game.levelResults[level].grade));
    if (level < LEVELS.length - 1) {
      assert.ok(lastEvents & EVENT_LEVEL_DONE);
      game.startLevel(level + 1);
    }
  }
  assert.ok(lastEvents & EVENT_RUN_DONE, 'run-done event on final exit');
  assert.ok(game.finished);
  const summary = game.runSummary();
  assert.equal(summary.letters, 12);
  assert.ok(summary.steps > 200, `steps counted across run: ${summary.steps}`);
  assert.ok(['S', 'A', 'B', 'C'].includes(summary.grade));
  assert.equal(game.unlocked, LEVELS.length);
});

check('grade bands against par', () => {
  assert.equal(gradeForRatio(0.85), 'S');
  assert.equal(gradeForRatio(1.0), 'A');
  assert.equal(gradeForRatio(1.3), 'B');
  assert.equal(gradeForRatio(1.8), 'C');
});

// --- Hand-in: main.ts writes game/, screenshots/, dossier.json within caps. ---
check('main.ts dossier hand-in within caps', () => {
  const out = mkdtempSync(join(tmpdir(), 'paper-tide-post-'));
  execFileSync('node', ['main.ts'], { cwd: here, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out }, stdio: 'pipe' });
  assert.ok(existsSync(join(out, 'game', 'index.html')));
  assert.ok(existsSync(join(out, 'game', 'src', 'main.js')));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  assert.ok(shots.length >= 3 && shots.length <= 4, `screenshots: ${shots.join(', ')}`);
  for (const shot of shots) {
    const bytes = statSync(join(out, 'screenshots', shot)).size;
    assert.ok(bytes <= 262144, `${shot} is ${bytes} bytes (cap 262144)`);
  }
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  assert.ok(dossierBytes <= 1.5 * 1024 * 1024, `dossier ${dossierBytes} bytes over 1.5 MiB`);
  const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
  assert.ok(JSON.stringify(dossier).includes('PAPER TIDE POST') || JSON.stringify(dossier).length > 1000);
  console.log(`      dossier ${dossierBytes} bytes, screenshots ${shots.join(', ')}`);
});

check('game/ has no network references or external assets', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name));
      else files.push(join(dir, entry.name));
    }
  };
  walk(join(here, 'game'));
  for (const file of files) {
    const body = readFileSync(file, 'utf8');
    assert.ok(!/https?:\/\//.test(body), `${file} references a URL`);
    assert.ok(!/@import|url\(/.test(body), `${file} loads an external asset`);
  }
});

console.log(`\n${passed} checks passed`);
