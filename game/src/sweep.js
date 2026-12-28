// Sweeping: the brush trail the sweepers leave on the ice, the broom animation clock, and the
// little look-ahead the house team uses to decide when sweeping is worth it.

import { SHEET, SWEEP, PHYSICS, STEP } from './config.js';
import { speedOf } from './physics.js';

export function createTrail() {
  return { clock: 0, lastRecord: -1, marks: [], paths: [] };
}

export function resetTrail(trail) {
  trail.marks = [];
  trail.paths = [];
  trail.lastRecord = -1;
}

/** Age every brush mark and the current stone's slide line; drop marks that have faded out. */
export function advanceTrail(trail, dt) {
  trail.clock += dt;
  for (const mark of trail.marks) mark.age += dt;
  while (trail.marks.length > SWEEP.maxTrail) trail.marks.shift();
}

/**
 * Record the two broom heads working either side of the delivered stone. Each mark stores its
 * place, the stone's heading (so the bristle streaks cross the line of travel) and a little
 * deterministic jitter so the trail reads as many separate strokes.
 */
export function recordSweep(trail, stone) {
  if (trail.clock - trail.lastRecord < SWEEP.trailStep) return;
  trail.lastRecord = trail.clock;
  const speed = Math.max(0.2, speedOf(stone));
  const hx = stone.vx / speed;
  const hy = stone.vy / speed;
  const heading = Math.atan2(hx, hy);
  for (const side of [-1, 1]) {
    const rx = hy;
    const ry = -hx;
    const ahead = 0.22 + 0.1 * side;
    trail.marks.push({
      x: stone.x + rx * side * 0.46 + hx * ahead,
      y: stone.y + ry * side * 0.46 + hy * ahead,
      heading,
      side,
      age: 0,
      seed: Math.floor(trail.clock * 977) + (side > 0 ? 13 : 7),
    });
  }
}

export function trailAlpha(mark) {
  const fade = Math.max(0, 1 - mark.age / SWEEP.trailFade);
  return 0.16 + 0.44 * fade;
}

/**
 * Would sweeping right now help? Used by the house team (and its aim staging): compare where the
 * stone would finish with and without the brushes, and sweep when it brings the stone closer to
 * the shot's target point, or, for a take-out, closer to the stone it is meant to hit.
 */
export function shouldSweep(stone, target, mode) {
  if (stone.state !== 'moving' || stone.y > SHEET.teeY + 0.5) return false;
  const a = projectFree(stone, false);
  const b = projectFree(stone, true);
  const dist = (p) => Math.hypot(p.x - target.x, p.y - target.y);
  if (mode === 'takeout') {
    const pa = nearestApproach(stone, target, false);
    const pb = nearestApproach(stone, target, true);
    return pb < pa - 0.03;
  }
  return dist(b) < dist(a) - 0.04;
}

/** Where a free stone (no collisions) comes to rest, sliding with or without the brushes. */
export function projectFree(stone, sweeping) {
  const probe = { x: stone.x, y: stone.y, vx: stone.vx, vy: stone.vy, curl: stone.curl };
  const decel = sweeping ? PHYSICS.frictionSwept : PHYSICS.friction;
  const curl = sweeping ? PHYSICS.curlAccelSwept : PHYSICS.curlAccel;
  let t = 0;
  let vx = probe.vx;
  let vy = probe.vy;
  while (t < 9) {
    const speed = Math.hypot(vx, vy);
    if (speed <= PHYSICS.stopSpeed) break;
    const next = Math.max(0, speed - decel * STEP);
    const ux = vx / speed;
    const uy = vy / speed;
    const turn = (curl * (stone.curl === 'right' ? 1 : -1) * STEP) / Math.max(speed, 0.25);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    if (stone.curl === 'right') {
      vx = (ux * cos + uy * sin) * next;
      vy = (uy * cos - ux * sin) * next;
    } else {
      vx = (ux * cos - uy * sin) * next;
      vy = (uy * cos + ux * sin) * next;
    }
    probe.x += vx * STEP;
    probe.y += vy * STEP;
    t += STEP;
  }
  return { x: probe.x, y: probe.y };
}

/** Closest the stone's free path comes to a point over the next couple of seconds. */
export function nearestApproach(stone, target, sweeping) {
  const decel = sweeping ? PHYSICS.frictionSwept : PHYSICS.friction;
  const curl = sweeping ? PHYSICS.curlAccelSwept : PHYSICS.curlAccel;
  let x = stone.x;
  let y = stone.y;
  let vx = stone.vx;
  let vy = stone.vy;
  let best = Math.hypot(x - target.x, y - target.y);
  let t = 0;
  while (t < 2.6) {
    const speed = Math.hypot(vx, vy);
    if (speed <= PHYSICS.stopSpeed) break;
    const next = Math.max(0, speed - decel * STEP);
    const ux = vx / speed;
    const uy = vy / speed;
    const turn = (curl * (stone.curl === 'right' ? 1 : -1) * STEP) / Math.max(speed, 0.25);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    if (stone.curl === 'right') {
      vx = (ux * cos + uy * sin) * next;
      vy = (uy * cos - ux * sin) * next;
    } else {
      vx = (ux * cos - uy * sin) * next;
      vy = (uy * cos + ux * sin) * next;
    }
    x += vx * STEP;
    y += vy * STEP;
    const d = Math.hypot(x - target.x, y - target.y);
    if (d < best) best = d;
    if (y > SHEET.backLineY) break;
    t += STEP;
  }
  return best;
}
