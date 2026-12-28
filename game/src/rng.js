// A small seeded generator (mulberry32) so a seed fixes every cosmetic detail: ice pebbles, stone
// speckles, handle angles and the house team's shot noise. Nothing here uses Math.random.

export function createRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(random, lo, hi) {
  return lo + (hi - lo) * random();
}

export function pick(random, list) {
  return list[Math.floor(random() * list.length) % list.length];
}
