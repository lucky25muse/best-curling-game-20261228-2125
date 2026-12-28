// The house team (Aurora Owls): it tries a handful of real shots in the shot simulator — draws to
// the button and the rings, guards, and take-outs of the shot stone — scores the board each one
// leaves behind, and plays the best. During the slide it checks the same physics and sweeps only
// when the brushes genuinely help the stone reach its target or hold its line.

import { SHEET, PHYSICS, MATCH, STEP } from './config.js';
import { simulateShot, weightToSpeed, speedToWeight } from './physics.js';
import { houseDistance } from './rink.js';
import { shouldSweep } from './sweep.js';

/** Distance from the release point to the tee line: a draw that stops on the button. */
const HOG_TO_TEE = SHEET.teeY - SHEET.releaseY;

/** Release speed that, unswept, comes to rest `travel` metres after the release point. */
function speedForTravel(travel) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0.2, travel));
}

/** A number for the board from `team`'s point of view: in-house stones weighted by proximity and
 *  rank, a small bonus for guards in front of the house, and a nudge for the hammer's last stone. */
export function evaluateBoard(stones, team) {
  const inHouse = stones
    .filter((s) => s.state !== 'out' && houseDistance(s.x, s.y) <= SHEET.houseRadius)
    .map((s) => ({ stone: s, dist: houseDistance(s.x, s.y) }))
    .sort((a, b) => a.dist - b.dist);
  let value = 0;
  inHouse.forEach((row, index) => {
    const sign = row.stone.team === team ? 1 : -1;
    const prox = 1 - row.dist / SHEET.houseRadius;
    value += sign * (0.55 + prox) * Math.pow(0.78, index);
  });
  for (const s of stones) {
    if (s.state === 'out') continue;
    const centreGuard = s.y > SHEET.teeY - SHEET.houseRadius - 1.2 && s.y < SHEET.teeY - SHEET.houseRadius && Math.abs(s.x) < 1.3;
    if (centreGuard) value += s.team === team ? 0.14 : -0.14;
    if (s.y > SHEET.teeY - SHEET.houseRadius && s.y <= SHEET.teeY && Math.abs(s.x) > 1.3 && Math.abs(s.x) < 2.1) {
      value += s.team === team ? 0.05 : -0.05; // corner guards: a little cover
    }
  }
  return value;
}

/**
 * Choose the house team's shot: returns { aimDeg, speed, weight, curl, type, target } where target
 * is the point the stone is trying to reach (for sweeping decisions during the slide).
 */
export function chooseShot(match) {
  const team = match.turnTeam;
  const opponent = team === 'red' ? 'gold' : 'red';
  const random = match.rng;
  const lie = match.stones
    .filter((s) => s.state !== 'out' && houseDistance(s.x, s.y) <= SHEET.houseRadius)
    .map((s) => ({ stone: s, dist: houseDistance(s.x, s.y) }))
    .sort((a, b) => a.dist - b.dist);
  const oppShot = lie.find((row) => row.stone.team === opponent) || null;
  const ourShot = lie.find((row) => row.stone.team === team) || null;
  const lastStone = match.throwIndex >= 16 - 2;
  const shotCount = 16 - match.throwIndex;

  const candidates = [];
  const add = (aimDeg, weight, curl, type, target) => {
    candidates.push({ aimDeg, speed: weightToSpeed(weight), weight, curl, type, target });
  };

  // Draws: to the button and either side of it, at draw weight; a touch heavier to the back of the four.
  const drawSpeeds = [speedForTravel(HOG_TO_TEE + 0.05), speedForTravel(HOG_TO_TEE + 0.5)];
  for (const curl of ['left', 'right']) {
    for (const aimDeg of [-1.4, 0, 1.4]) {
      for (const speed of drawSpeeds) {
        add(aimDeg, speedToWeight(speed), curl, 'draw', { x: 0, y: SHEET.teeY + 0.1 });
      }
    }
  }

  // Guards: a stone left in front of the house, either side of the centre line.
  for (const curl of ['left', 'right']) {
    for (const aimDeg of [-1.6, 1.6]) {
      const speed = speedForTravel(HOG_TO_TEE - 1.55);
      add(aimDeg + (curl === 'right' ? -0.4 : 0.4), speedToWeight(speed), curl, 'guard', {
        x: aimDeg < 0 ? -0.35 : 0.35,
        y: SHEET.teeY - SHEET.houseRadius,
      });
    }
  }

  // Take-outs: at the opponent's shot stone when there is one worth removing.
  if (oppShot && (oppShot.dist < SHEET.houseRadius - 0.1 || shotCount <= 4 || !ourShot)) {
    const tx = oppShot.stone.x;
    const ty = oppShot.stone.y;
    const base = (Math.atan2(tx, ty - SHEET.releaseY) * 180) / Math.PI;
    for (const curl of ['left', 'right']) {
      for (const offset of [-1.2, -0.4, 0.4, 1.2]) {
        for (const weight of [72, 82, 92]) {
          // a curling take-out is aimed a little to the inside so the stone bends onto the target
          const side = curl === 'right' ? -1 : 1;
          add(base + offset + side * 0.5, weight, curl, 'takeout', { x: tx, y: ty });
        }
      }
    }
  }

  let best = null;
  for (const candidate of candidates) {
    const result = simulateShot(match.stones, {
      team,
      aimDeg: candidate.aimDeg,
      speed: candidate.speed,
      curl: candidate.curl,
    });
    // Slight preference for keeping the hammer when it is ours: guards and draws edge take-outs.
    let value = evaluateBoard(result.stones, team);
    if (candidate.type === 'takeout') value -= oppShot && oppShot.dist < 1.0 ? 0.05 : 0.35;
    if (candidate.type === 'guard' && (lastStone || match.hammer === team)) value -= 0.15;
    if (candidate.type === 'draw' && !oppShot) value += 0.08;
    if (best === null || value > best.value) best = { candidate, value, result };
  }

  // A house team is good but not perfect: a small, seeded miss on the aim and the weight.
  const noiseAim = (random() - 0.5) * 0.55;
  const noiseSpeed = 1 + (random() - 0.5) * 0.035;
  const chosen = best.candidate;
  const aimDeg = Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, chosen.aimDeg + noiseAim));
  const speed = chosen.speed * noiseSpeed;
  const target = chosen.type === 'takeout' ? chosen.target : { x: best.result.delivered.x, y: best.result.delivered.y };
  return {
    aimDeg,
    speed,
    weight: speedToWeight(speed),
    curl: chosen.curl,
    type: chosen.type,
    target,
  };
}

const AIM_LIMIT = 13;

/** Decide on this tick whether the house team's sweepers should be working the stone. */
export function aiWantsSweep(match) {
  const stone = match.delivered;
  const plan = match.aiShot;
  if (!stone || !plan || stone.state !== 'moving') return false;
  if (stone.y > SHEET.teeY + 0.5) return false;
  // Re-check the decision a few times a second rather than every tick.
  match.aiSweepTimer = (match.aiSweepTimer ?? 0) - STEP;
  if (match.aiSweepTimer > 0) return match.aiSweeping;
  match.aiSweepTimer = 0.09;
  match.aiSweeping = shouldSweep(stone, plan.target, plan.type === 'takeout' ? 'takeout' : 'draw');
  return match.aiSweeping;
}
