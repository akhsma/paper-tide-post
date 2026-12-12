// Canal maze generation and pathfinding. A recursive-backtracker carves the base canal;
// extra walls are then knocked through as loops, and some of those loop cells become sluice
// gates. Because gates only ever add shortcuts, the maze is solvable with every gate shut,
// and faster when the bell opens the right one.
import { createRandom, shuffleWith } from './random.js';

export const CELL_WALL = 0;
export const CELL_FLOOR = 1;
export const CELL_GATE_A = 2;
export const CELL_GATE_B = 3;

export const DIRECTIONS = [
  { dx: 1, dy: 0, name: 'east' }, { dx: -1, dy: 0, name: 'west' },
  { dx: 0, dy: 1, name: 'south' }, { dx: 0, dy: -1, name: 'north' },
];

export const cellKey = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
export const cellAt = (maze, x, y) => (inBounds(maze, x, y) ? maze.cells[y * maze.cols + x] : CELL_WALL);
export const isGateCell = (cell) => cell === CELL_GATE_A || cell === CELL_GATE_B;

/**
 * Can the courier enter (x, y)? `openGroup` is 'A', 'B', 'both', or 'none' — which sluice
 * gates the bell currently holds open. Walls never open; floors always do.
 */
export function isPassable(maze, x, y, openGroup = 'both') {
  const cell = cellAt(maze, x, y);
  if (cell === CELL_FLOOR) return true;
  if (cell === CELL_GATE_A) return openGroup === 'A' || openGroup === 'both';
  if (cell === CELL_GATE_B) return openGroup === 'B' || openGroup === 'both';
  return false;
}

/** Breadth-first distances from a start cell; unreachable cells are absent from the map. */
export function bfsDistances(maze, start, openGroup = 'both') {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y));
    for (const dir of DIRECTIONS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (!dist.has(cellKey(nx, ny)) && isPassable(maze, nx, ny, openGroup)) {
        dist.set(cellKey(nx, ny), d + 1);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/** Shortest path (list of cells after `start`, ending at `goal`) or null when unreachable. */
export function findPath(maze, start, goal, openGroup = 'both') {
  if (start.x === goal.x && start.y === goal.y) return [];
  const prev = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const dir of DIRECTIONS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      const key = cellKey(nx, ny);
      if (prev.has(key) || !isPassable(maze, nx, ny, openGroup)) continue;
      prev.set(key, cur);
      if (nx === goal.x && ny === goal.y) {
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

/** Every floor/gate cell of the maze, in reading order. */
export function openCells(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (cellAt(maze, x, y) !== CELL_WALL) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Generate one level's canal from its spec and seed offset. Start is the south-west dock,
 * the exit postbox is the farthest reachable cell from it, letters sit on far, spread-out
 * cells, and heron patrols run between distant pairs of cells.
 */
export function generateMaze(level, seedOffset = 0) {
  const { cols, rows } = level;
  const random = createRandom(level.seed + seedOffset * 7919);
  const cells = new Array(cols * rows).fill(CELL_WALL);
  const set = (x, y, v) => { cells[y * cols + x] = v; };

  // Recursive backtracker over odd coordinates.
  const stack = [{ x: 1, y: 1 }];
  set(1, 1, CELL_FLOOR);
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRECTIONS
      .map((d) => ({ x: cur.x + d.dx * 2, y: cur.y + d.dy * 2, wx: cur.x + d.dx, wy: cur.y + d.dy }))
      .filter((n) => n.x > 0 && n.y > 0 && n.x < cols - 1 && n.y < rows - 1 && cells[n.y * cols + n.x] === CELL_WALL);
    if (options.length === 0) { stack.pop(); continue; }
    const next = options[Math.floor(random() * options.length)];
    set(next.wx, next.wy, CELL_FLOOR);
    set(next.x, next.y, CELL_FLOOR);
    stack.push({ x: next.x, y: next.y });
  }

  const maze = { cols, rows, cells, level, gates: [], letters: [], heronRoutes: [] };
  const start = { x: 1, y: rows - 2 };
  maze.start = start;

  // Knock loop walls: candidates separate two floor cells. Some become gates (alternating
  // A/B), the rest stay open loops, so the canal has choices but never depends on a gate.
  const loopWalls = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (cellAt(maze, x, y) !== CELL_WALL) continue;
      const horiz = cellAt(maze, x - 1, y) === CELL_FLOOR && cellAt(maze, x + 1, y) === CELL_FLOOR;
      const vert = cellAt(maze, x, y - 1) === CELL_FLOOR && cellAt(maze, x, y + 1) === CELL_FLOOR;
      if (horiz !== vert) loopWalls.push({ x, y });
    }
  }
  shuffleWith(random, loopWalls);
  const loops = Math.min(loopWalls.length, level.gates + 3);
  for (let i = 0; i < loops; i += 1) {
    const spot = loopWalls[i];
    if (i < level.gates) {
      const group = i % 2 === 0 ? 'A' : 'B';
      set(spot.x, spot.y, group === 'A' ? CELL_GATE_A : CELL_GATE_B);
      maze.gates.push({ x: spot.x, y: spot.y, group });
    } else {
      set(spot.x, spot.y, CELL_FLOOR);
    }
  }

  // Exit: the farthest cell from the dock with all gates shut (always reachable).
  const distFromStart = bfsDistances(maze, start, 'none');
  let exit = start;
  let bestDist = -1;
  for (const cell of openCells(maze)) {
    const d = distFromStart.get(cellKey(cell.x, cell.y));
    if (d !== undefined && d > bestDist && !isGateCell(cellAt(maze, cell.x, cell.y))) {
      bestDist = d;
      exit = cell;
    }
  }
  maze.exit = exit;
  maze.solutionLength = bestDist;

  // Letters: far from the dock, far from each other and from the exit, so collecting them
  // is a real detour that inks most of the map.
  const candidates = openCells(maze)
    .filter((c) => !isGateCell(cellAt(maze, c.x, c.y)))
    .filter((c) => (distFromStart.get(cellKey(c.x, c.y)) ?? 0) >= Math.floor(bestDist * 0.35))
    .filter((c) => !(c.x === exit.x && c.y === exit.y));
  shuffleWith(random, candidates);
  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= level.letters) break;
    const spread = chosen.every((c) => Math.abs(c.x - cand.x) + Math.abs(c.y - cand.y) >= Math.floor(cols / 3));
    if (spread) chosen.push(cand);
  }
  for (const cand of candidates) {
    if (chosen.length >= level.letters) break;
    if (!chosen.some((c) => c.x === cand.x && c.y === cand.y)) chosen.push(cand);
  }
  maze.letters = chosen.map((c, i) => ({ x: c.x, y: c.y, id: i, taken: false }));

  // Heron patrols: fixed loops between two distant cells, walked there and back.
  const patrolPool = openCells(maze).filter((c) => !isGateCell(cellAt(maze, c.x, c.y)));
  for (let h = 0; h < level.herons; h += 1) {
    const a = patrolPool[Math.floor(random() * patrolPool.length)];
    const distA = bfsDistances(maze, a, 'none');
    let b = a;
    let far = -1;
    for (const cell of patrolPool) {
      const d = distA.get(cellKey(cell.x, cell.y));
      if (d !== undefined && d > far && d <= 26) { far = d; b = cell; }
    }
    const there = findPath(maze, a, b, 'none') ?? [];
    const back = findPath(maze, b, a, 'none') ?? [];
    const route = [a, ...there, ...back.slice(0, -1)];
    if (route.length > 3) maze.heronRoutes.push(route);
  }

  // Decorative wall tint per cell (deterministic): mostly teal, a few coral/mustard blocks.
  maze.wallTint = cells.map(() => {
    const r = random();
    return r < 0.78 ? 0 : r < 0.9 ? 1 : 2;
  });
  return maze;
}
