// PAPER TIDE POST — a riso-print canal-post courier maze.
// Bright cream paper, teal canals, coral postboxes: the deliberate opposite of a dark labyrinth.
// Five seeded canal mazes, twelve letters, sluice gates that rotate on a bell cycle.

export const STAGE = { width: 1280, height: 720 };
export const STEP = 1 / 60;

/** Riso-print palette: cream paper, teal canal ink, coral, mustard, deep ink outlines. */
export const INK = {
  paper: '#fff6e3', paperDeep: '#f7e8c3', ink: '#17323f', teal: '#0e7c86', tealDeep: '#0a5a66',
  tealPale: '#bfe6df', coral: '#ff5d47', coralDeep: '#d93a2b', mustard: '#ffb81c',
  mustardPale: '#ffe3a1', sky: '#8fd8e8', leaf: '#37b06d', white: '#fffdf6', grey: '#7d8b90',
};

/**
 * The five deliveries. Mazes grow, letters total twelve across the run, and every level is
 * timed against its par. Gates are shortcuts only — the base canal always stays solvable.
 */
export const LEVELS = [
  { name: 'Dawn Basin', cols: 15, rows: 11, letters: 2, par: 45, gates: 2, herons: 1, seed: 1103 },
  { name: 'Market Reach', cols: 17, rows: 13, letters: 2, par: 60, gates: 3, herons: 1, seed: 2207 },
  { name: 'Bellwater Cut', cols: 19, rows: 13, letters: 3, par: 75, gates: 4, herons: 2, seed: 3313 },
  { name: 'Heron Flats', cols: 21, rows: 15, letters: 2, par: 90, gates: 5, herons: 2, seed: 4421 },
  { name: 'Grand Post Canal', cols: 23, rows: 15, letters: 3, par: 110, gates: 6, herons: 3, seed: 5531 },
];

export const TOTAL_LETTERS = LEVELS.reduce((sum, level) => sum + level.letters, 0);
export const TOTAL_PAR = LEVELS.reduce((sum, level) => sum + level.par, 0);

/** Sluice bell: gates flip every half cycle; group A and group B take turns being open. */
export const BELL_CYCLE_SECONDS = 8;
export const HERON_PENALTY_SECONDS = 5;
export const PLAYER_CELLS_PER_SECOND = 6.5;
export const HERON_STEP_SECONDS = 0.5;
export const BEST_KEY = 'paper-tide-post-best-grade';

/** Grade a finished run (or level) against par: S is beating par by a tenth or more. */
export function gradeForRatio(ratio) {
  if (ratio <= 0.9) return 'S';
  if (ratio <= 1.15) return 'A';
  if (ratio <= 1.45) return 'B';
  return 'C';
}

/** Format seconds as m:ss.t for the big HUD clock. */
export function formatClock(seconds) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}
