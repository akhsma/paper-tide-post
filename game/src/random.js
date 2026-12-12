// Deterministic seeded randomness: the same seed always prints the same canal maze,
// so a run can be learned, raced, and screenshot-staged identically every time.

/** Mulberry32 PRNG seeded from any integer. */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, bound). */
export function randomInt(random, bound) {
  return Math.floor(random() * bound);
}

/** Fisher-Yates shuffle in place, driven by the seeded random. */
export function shuffleWith(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Pick one element with the seeded random. */
export function pickWith(random, list) {
  return list[randomInt(random, list.length)];
}
