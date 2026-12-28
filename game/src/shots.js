// The staged screenshot scenes behind ?shot=cover|takeout|endcard|champion. Each one sets up a
// real match state and then lets the real rules and physics play the last shot forward, stopping
// at a natural moment: a draw being swept toward the house, a take-out a moment before impact, an
// end card after Owens' two, and the champion's card after the final end.

import { SHEET, MATCH, STEP, TEAMS } from './config.js';
import { PHASE, releaseShot, updateMatch } from './match.js';

let stageCounter = 0;

/** Place a stone already at rest on the sheet (a settled stone from an earlier shot of the end). */
function restStone(match, team, x, y, curl = 'right') {
  stageCounter += 1;
  match.stones.push({
    id: `stage-${stageCounter}`,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    curl,
    state: 'rest',
    crossed: true,
  });
}

/** Set the scoreboard and turn state for a scene without replaying the earlier ends. */
function setScene(match, scene) {
  match.end = scene.end;
  match.ends = scene.ends.map((row) => ({ ...row }));
  match.score = {
    red: scene.ends.reduce((sum, row) => sum + row.red, 0),
    gold: scene.ends.reduce((sum, row) => sum + row.gold, 0),
  };
  match.hammer = scene.hammer;
  const first = match.hammer === 'red' ? 'gold' : 'red';
  match.throwOrder = [];
  for (let i = 0; i < MATCH.stonesPerTeam * 2; i += 1) match.throwOrder.push(i % 2 === 0 ? first : match.hammer);
  match.throwIndex = scene.throwIndex;
  match.turnTeam = match.throwOrder[match.throwIndex] ?? scene.hammer;
  match.shot = scene.throwIndex;
  match.stones = [];
  match.delivered = null;
  match.currentPath = [];
  match.preview = null;
  match.sweepActive = false;
  match.sweepTime = 0;
  match.trail.marks = [];
  match.trail.paths = [];
  match.trail.lastRecord = -1;
  match.winner = scene.winner ?? null;
  match.card = scene.card ?? null;
}

/** Throw one real shot and run the physics with the brushes working, stopping when `until` says so. */
function flyShot(match, shot, until, sweeping = true, maxSeconds = 8) {
  match.phase = PHASE.AIM;
  match.aim = { deg: shot.aimDeg, weight: shot.weight, curl: shot.curl };
  match.aiShot = null;
  releaseShot(match, { aimDeg: shot.aimDeg, weight: shot.weight, curl: shot.curl });
  const limit = Math.round(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    updateMatch(match, STEP, { sweeping, forceSweep: sweeping });
    if (!match.delivered || until(match.delivered, match)) break;
  }
  return match.delivered;
}

export function stageShot(name, match) {
  if (name === 'cover' || name === 'sheet') {
    // End 3, 1–1 on the board, the Foxes holding the hammer, six stones thrown and the sixth — a
    // sweeping draw that curls in toward the button — in flight.
    setScene(match, {
      end: 3,
      ends: [
        { end: 1, red: 1, gold: 0, hammer: 'red' },
        { end: 2, red: 0, gold: 1, hammer: 'gold' },
      ],
      hammer: 'red',
      throwIndex: 5,
    });
    restStone(match, 'gold', -0.26, 15.92, 'left'); // sitting shot, just off the button
    restStone(match, 'red', 0.36, 16.26, 'right');
    restStone(match, 'gold', 0.78, 15.56, 'right');
    restStone(match, 'red', -0.86, 16.42, 'left');
    restStone(match, 'gold', 0.24, 13.92, 'right'); // a centre guard guarding the house
    flyShot(match, { aimDeg: -1.15, weight: 34.5, curl: 'right' }, (stone) => stone.y >= 15.05 || stone.state !== 'moving', true);
    match.phase = PHASE.SLIDE;
    match.sweepActive = true;
    match.sweepTime = 1.9;
    match.message = 'Foxes draw to the button — the sweepers are carrying it in!';
    match.messageTone = 'good';
    match.lie = null;
    return;
  }

  if (name === 'takeout') {
    // End 4, 2–2, the Owls with the hammer; their last stone is a take-out aimed at the red
    // stone on the button, frozen a blade's width before the hit with the brushes holding the line.
    setScene(match, {
      end: 4,
      ends: [
        { end: 1, red: 1, gold: 0, hammer: 'red' },
        { end: 2, red: 0, gold: 2, hammer: 'gold' },
        { end: 3, red: 1, gold: 0, hammer: 'red' },
      ],
      hammer: 'gold',
      throwIndex: 13,
    });
    restStone(match, 'red', 0.1, 16.04, 'right'); // the red shot stone on the button
    restStone(match, 'gold', 0.66, 15.82, 'left');
    restStone(match, 'red', -0.76, 16.38, 'right');
    restStone(match, 'gold', 0.02, 16.82, 'right'); // a gold stone tucked behind the button
    restStone(match, 'gold', -0.98, 15.52, 'left');
    restStone(match, 'red', -0.42, 13.95, 'left'); // corner guards
    restStone(match, 'gold', 0.46, 13.88, 'right');
    const target = { x: 0.1, y: 16.04 };
    flyShot(
      match,
      { aimDeg: 0.55, weight: 82, curl: 'right' },
      (stone, m) => {
        if (stone.state !== 'moving') return true;
        const d = Math.hypot(stone.x - target.x, stone.y - target.y);
        return d <= 0.52;
      },
      true,
    );
    match.phase = PHASE.SLIDE;
    match.sweepActive = true;
    match.sweepTime = 1.3;
    match.message = 'Owls fire the take-out at the red stone on the button!';
    match.messageTone = 'good';
    match.lie = null;
    return;
  }

  if (name === 'endcard') {
    // End 2 just finished: the Owls counted two and the hammer passes back to the Foxes.
    setScene(match, {
      end: 2,
      ends: [
        { end: 1, red: 1, gold: 0, hammer: 'red' },
        { end: 2, red: 0, gold: 2, hammer: 'gold' },
      ],
      hammer: 'gold',
      throwIndex: 16,
      card: {
        end: 2,
        red: 0,
        gold: 2,
        team: 'gold',
        count: 2,
        hammer: 'gold',
        hammerNext: 'red',
        blank: false,
        final: false,
        score: { red: 1, gold: 2 },
        lie: [
          { team: 'gold', dist: 0.26, ring: 'button' },
          { team: 'gold', dist: 0.92, ring: 'eight-foot' },
          { team: 'red', dist: 1.28, ring: 'twelve-foot' },
        ],
      },
    });
    restStone(match, 'gold', 0.12, 16.02, 'left');
    restStone(match, 'gold', 0.74, 15.74, 'right');
    restStone(match, 'red', -0.62, 16.36, 'right');
    restStone(match, 'red', 0.34, 17.32, 'left');
    restStone(match, 'gold', 0.22, 14.02, 'right');
    match.phase = PHASE.END_CARD;
    match.message = 'Aurora Owls score 2 in end 2.';
    match.messageTone = 'good';
    match.lie = null;
    return;
  }

  if (name === 'champion') {
    // The final end is in: the Foxes edge it 4–3 with the hammer passing to the Owls in the last.
    setScene(match, {
      end: 4,
      ends: [
        { end: 1, red: 2, gold: 0, hammer: 'red' },
        { end: 2, red: 0, gold: 1, hammer: 'gold' },
        { end: 3, red: 2, gold: 0, hammer: 'red' },
        { end: 4, red: 0, gold: 2, hammer: 'gold' },
      ],
      hammer: 'gold',
      throwIndex: 16,
      winner: 'red',
      card: {
        end: 4,
        red: 0,
        gold: 2,
        team: 'gold',
        count: 2,
        hammer: 'gold',
        hammerNext: 'red',
        blank: false,
        final: true,
        score: { red: 4, gold: 3 },
        lie: [
          { team: 'gold', dist: 0.34, ring: 'four-foot' },
          { team: 'gold', dist: 1.04, ring: 'eight-foot' },
        ],
      },
    });
    restStone(match, 'gold', 0.24, 16.18, 'right');
    restStone(match, 'gold', -0.58, 15.78, 'left');
    restStone(match, 'red', 0.88, 16.52, 'right');
    restStone(match, 'red', -0.12, 15.12, 'left');
    match.phase = PHASE.CHAMPION;
    match.message = 'Frostbay Foxes take the bonspiel, 4–3.';
    match.messageTone = 'good';
    match.lie = null;
    return;
  }

  // Unknown shot name: leave the match on the title card.
  match.phase = PHASE.TITLE;
}
