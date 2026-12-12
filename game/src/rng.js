// rng.js — deterministic seeded randomness, so every depth can be replayed
// from its seed (and screenshots can stage an exact run).

/** Hash a string/number seed into a 32-bit integer (xmur3-style). */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** A small fast PRNG (mulberry32) with the helpers the generator needs. */
export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 0x9e3779b9;
  }
  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Integer in [0, bound). */
  int(bound) {
    return Math.floor(this.next() * bound);
  }
  /** Float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }
  /** A random element of `items`. */
  pick(items) {
    return items[this.int(items.length)];
  }
  /** In-place Fisher–Yates shuffle; returns the array. */
  shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  /** True with probability `p`. */
  chance(p) {
    return this.next() < p;
  }
}

/** Stable per-cell hash in [0,1) for tile colour variation (no state). */
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
