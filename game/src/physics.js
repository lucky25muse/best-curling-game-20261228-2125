// Stone physics in metres: ice friction with the sweeping discount, the sideways curl that
// sharpens as a stone slows, elastic stone-on-stone collisions and the side boards. The same
// stepping code runs the live sheet and the shot simulator the aim preview and the house team use.

import { SHEET, STEP, PHYSICS } from './config.js';

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function weightToSpeed(weight) {
  const w = Math.max(0, Math.min(100, weight));
  return PHYSICS.minSpeed + (w / 100) * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

export function speedToWeight(speed) {
  return ((speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed)) * 100;
}

/** The weight bucket the meter shows for a slider value. */
export function weightLabel(weight) {
  if (weight < 29) return 'Guard';
  if (weight < 42) return 'Draw';
  return 'Take-out';
}

/**
 * Advance one moving stone by dt. Slowing comes from ice friction (less while swept); curl turns
 * the stone toward its curl side a little each step, more sharply as it slows. Returns whether the
 * stone came to rest this step.
 */
export function stepStone(stone, dt, sweeping) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    return true;
  }
  const decel = sweeping ? PHYSICS.frictionSwept : PHYSICS.friction;
  const nextSpeed = Math.max(0, speed - decel * dt);
  const curl = sweeping ? PHYSICS.curlAccelSwept : PHYSICS.curlAccel;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Turn the heading toward the curl side: right of travel is (uy, -ux), left is (-uy, ux).
  const turn = (curl * (stone.curl === 'right' ? 1 : -1) * dt) / Math.max(speed, 0.25);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  let nx;
  let ny;
  if (stone.curl === 'right') {
    nx = ux * cos + uy * sin;
    ny = uy * cos - ux * sin;
  } else {
    nx = ux * cos - uy * sin;
    ny = uy * cos + ux * sin;
  }
  stone.vx = nx * nextSpeed;
  stone.vy = ny * nextSpeed;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  if (nextSpeed <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    return true;
  }
  return false;
}

/** Push overlapping stones apart and swap their normal velocities (equal masses, a little loss). */
export function resolveCollisions(stones, events) {
  const minD = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (a.state === 'out') continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (b.state === 'out') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = minD - d;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
      const approach = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (approach < 0) {
        const impulse = (-(1 + PHYSICS.restitution) * approach) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        if (speedOf(a) > PHYSICS.stopSpeed) a.state = 'moving';
        if (speedOf(b) > PHYSICS.stopSpeed) b.state = 'moving';
        if (events) {
          events.push({
            type: 'clack',
            x: a.x + nx * SHEET.stoneRadius,
            y: a.y + ny * SHEET.stoneRadius,
            power: -approach,
          });
        }
      }
    }
  }
}

/** Side boards: a stone that reaches the cushion loses most of its sideways speed. */
export function bounceBoards(stone, events) {
  const limit = SHEET.halfWidth - SHEET.stoneRadius;
  if (stone.x > limit) {
    stone.x = limit;
    if (stone.vx > 0) {
      stone.vx = -stone.vx * PHYSICS.boardRestitution;
      if (events) events.push({ type: 'board', x: stone.x, y: stone.y, power: Math.abs(stone.vx) });
    }
  } else if (stone.x < -limit) {
    stone.x = -limit;
    if (stone.vx < 0) {
      stone.vx = -stone.vx * PHYSICS.boardRestitution;
      if (events) events.push({ type: 'board', x: stone.x, y: stone.y, power: Math.abs(stone.vx) });
    }
  }
}

/**
 * One step of the whole sheet: every moving stone slides, stones collide, moving stones bounce
 * off the boards and anything past the back line leaves. Returns true while anything still moves.
 */
export function advanceStones(stones, dt, delivered, sweeping, events) {
  for (const s of stones) {
    if (s.state !== 'moving') continue;
    const stopped = stepStone(s, dt, s === delivered && sweeping);
    if (stopped) s.state = 'rest';
  }
  resolveCollisions(stones, events);
  for (const s of stones) {
    if (s.state === 'moving') bounceBoards(s, events);
  }
  for (const s of stones) {
    if (s.state !== 'out' && s.y > SHEET.backLineY) {
      s.state = 'out';
      if (events) events.push({ type: 'out', x: s.x, y: s.y, team: s.team });
    }
  }
  return stones.some((s) => s.state === 'moving');
}

/** A fresh delivered stone at the release point, with the given aim (degrees right of straight), speed and curl. */
export function makeStone(team, aimDeg, speed, curl, id) {
  const aim = (aimDeg * Math.PI) / 180;
  return {
    id,
    team,
    x: 0,
    y: SHEET.releaseY,
    vx: Math.sin(aim) * speed,
    vy: Math.cos(aim) * speed,
    curl,
    state: 'moving',
    crossed: false,
    sweptTime: 0,
  };
}

/**
 * Simulate a shot from the current stones without touching the live sheet: used by the aim preview
 * and by the house team to compare candidate shots. Returns the resulting stones (with the new
 * stone), the delivered stone, the path taken and whether it hit anything.
 */
export function simulateShot(stones, shot, options = {}) {
  const { record = false, sweep = false, maxTime = 14 } = options;
  const list = [];
  for (const s of stones) {
    if (s.state === 'out') continue;
    list.push({ id: s.id, team: s.team, x: s.x, y: s.y, vx: 0, vy: 0, curl: s.curl, state: 'rest' });
  }
  const delivered = makeStone(shot.team, shot.aimDeg, shot.speed, shot.curl, 'preview');
  list.push(delivered);
  const path = record ? [{ x: delivered.x, y: delivered.y }] : null;
  const events = [];
  let t = 0;
  while (t < maxTime && list.some((s) => s.state === 'moving')) {
    const sweeping = sweep && delivered.state === 'moving' && delivered.y < SHEET.teeY + 0.5;
    advanceStones(list, STEP, delivered, sweeping, events);
    if (delivered.y >= SHEET.hogY) delivered.crossed = true;
    t += STEP;
    if (record && path) {
      const last = path[path.length - 1];
      if (Math.abs(delivered.y - last.y) + Math.abs(delivered.x - last.x) > 0.06) {
        path.push({ x: delivered.x, y: delivered.y, swept: sweeping });
      }
    }
  }
  if (delivered.state !== 'out' && !delivered.crossed) delivered.state = 'out';
  let removed = 0;
  for (const s of list) {
    if (s.state === 'out' && s !== delivered) removed += 1;
  }
  return {
    stones: list,
    delivered,
    path,
    time: t,
    hit: events.some((e) => e.type === 'clack'),
    cleared: removed,
  };
}
