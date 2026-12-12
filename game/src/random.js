// Seeded random numbers: one small generator, used by the maze builder, the
// wisp patrols and the screenshot autopilot, so a seed always rebuilds the
// same maze, the same key, the same door and the same wisps.

/** Mulberry32: a tiny, fast seeded PRNG with a full 32-bit period. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a seeded generator. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One element of `items`, chosen by a seeded generator. */
export function randPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Fisher-Yates shuffle of a copy, driven by a seeded generator. */
export function shuffled(rng, items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A human-readable seed from the clock, for the "new maze" button. */
export function freshSeed() {
  return (Date.now() % 2147483647) + 1;
}
