// The match state machine: ends, the throw order (the team without the hammer throws first, the
// hammer throws last), the player's aim/weight/curl controls, the house team's turn, the shot
// outcome text, end scoring and the hammer moving to the team that did not score. Screens move
// between title, aim, slide, between-shots, the end card and the champion's card.

import { SHEET, MATCH, WEIGHT, AIM, TEAMS, HUMAN_TEAM } from './config.js';
import { houseDistance, lieOf, scoreEnd, describeLie, ringName, inHouse } from './rink.js';
import { createTrail, resetTrail, advanceTrail, recordSweep } from './sweep.js';
import { advanceStones, makeStone, simulateShot, weightToSpeed, speedToWeight, weightLabel } from './physics.js';
import { chooseShot, aiWantsSweep } from './ai.js';

export const PHASE = {
  TITLE: 'title',
  AIM: 'aim',
  SLIDE: 'slide',
  BETWEEN: 'between',
  END_CARD: 'endcard',
  CHAMPION: 'champion',
};

const STONES_PER_END = MATCH.stonesPerTeam * 2;

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

export function createMatch(random) {
  const match = {
    rng: random,
    phase: PHASE.TITLE,
    end: 1,
    ends: [],
    score: { red: 0, gold: 0 },
    hammer: 'red',
    turnTeam: 'red',
    throwOrder: [],
    throwIndex: 0,
    stones: [],
    delivered: null,
    stoneCounter: 0,
    outBefore: new Set(),
    aim: { deg: 0, weight: WEIGHT.default, curl: 'right' },
    preview: null,
    sweepActive: false,
    sweepTime: 0,
    sweeperClock: 0,
    trail: createTrail(),
    currentPath: [],
    pathClock: 0,
    message: 'Northlight Curling Club · Bonspiel Final',
    messageTone: 'info',
    shotTimer: 0,
    aiShot: null,
    aiSweeping: false,
    aiSweepTimer: 0,
    card: null,
    winner: null,
    lie: null,
    shot: 0,
    lastShot: null,
    nextHammer: 'red',
  };
  return match;
}

/** Begin a fresh match: 4 ends, the Foxes hold the opening hammer. */
export function startMatch(match) {
  match.ends = [];
  match.score = { red: 0, gold: 0 };
  match.end = 1;
  match.hammer = 'red';
  match.winner = null;
  match.card = null;
  match.lastShot = null;
  beginEnd(match);
}

function beginEnd(match) {
  match.stones = [];
  match.delivered = null;
  match.outBefore = new Set();
  resetTrail(match.trail);
  match.currentPath = [];
  match.throwIndex = 0;
  const first = match.hammer === 'red' ? 'gold' : 'red';
  match.throwOrder = [];
  for (let i = 0; i < STONES_PER_END; i += 1) match.throwOrder.push(i % 2 === 0 ? first : match.hammer);
  match.shot = 0;
  match.lie = null;
  beginTurn(match);
}

export function totalStones() {
  return STONES_PER_END;
}

function beginTurn(match) {
  match.turnTeam = match.throwOrder[match.throwIndex];
  match.delivered = null;
  match.phase = PHASE.AIM;
  match.sweepActive = false;
  match.sweepTime = 0;
  match.shotTimer = 0;
  match.preview = null;
  match.aiSweeping = false;
  if (match.turnTeam === HUMAN_TEAM) {
    match.aim = { deg: 0, weight: WEIGHT.default, curl: 'right' };
    match.aiShot = null;
    match.message = `Your stone — ${ordinal(match.throwIndex + 1)} of ${STONES_PER_END} this end.`;
    match.messageTone = 'info';
  } else {
    match.aiShot = chooseShot(match);
    match.aim = {
      deg: match.aiShot.aimDeg,
      weight: speedToWeight(match.aiShot.speed),
      curl: match.aiShot.curl,
    };
    match.shotTimer = MATCH.aiAimPause;
    match.message = `${TEAMS[match.turnTeam].name} line up stone ${match.throwIndex + 1} of ${STONES_PER_END}...`;
    match.messageTone = 'info';
  }
  updatePreview(match);
}

/** Re-run the shot simulator for the current aim so the screen can draw the projected line. */
export function updatePreview(match) {
  if (match.phase !== PHASE.AIM) return;
  const result = simulateShot(
    match.stones,
    { team: match.turnTeam, aimDeg: match.aim.deg, speed: weightToSpeed(match.aim.weight), curl: match.aim.curl },
    { record: true },
  );
  match.preview = {
    path: result.path,
    stop: { x: result.delivered.x, y: result.delivered.y },
    hit: result.hit,
    out: result.delivered.state === 'out',
    cleared: result.cleared,
  };
}

export function adjustAim(match, deltaDeg) {
  if (match.phase !== PHASE.AIM || match.turnTeam !== HUMAN_TEAM) return;
  match.aim.deg = clamp(match.aim.deg + deltaDeg, -AIM.rangeDeg, AIM.rangeDeg);
  updatePreview(match);
}

export function adjustWeight(match, delta) {
  if (match.phase !== PHASE.AIM || match.turnTeam !== HUMAN_TEAM) return;
  match.aim.weight = clamp(match.aim.weight + delta, 0, 100);
  updatePreview(match);
}

export function setCurl(match, curl) {
  if (match.phase !== PHASE.AIM || match.turnTeam !== HUMAN_TEAM) return;
  if (match.aim.curl === curl) return;
  match.aim.curl = curl;
  updatePreview(match);
}

/** Point the aim at a spot on the sheet (mouse aiming). */
export function aimAtWorld(match, wx, wy) {
  if (match.phase !== PHASE.AIM || match.turnTeam !== HUMAN_TEAM) return;
  if (wy <= SHEET.releaseY + 0.4) return;
  const deg = (Math.atan2(wx, wy - SHEET.releaseY) * 180) / Math.PI;
  match.aim.deg = clamp(deg, -AIM.rangeDeg, AIM.rangeDeg);
  updatePreview(match);
}

export function currentWeightLabel(match) {
  return weightLabel(match.aim.weight);
}

/** Let the stone go: the aim, weight and curl move from the meter onto the ice. */
export function releaseShot(match, override = null) {
  if (match.phase !== PHASE.AIM) return null;
  const team = match.turnTeam;
  const plan = override ?? { aimDeg: match.aim.deg, weight: match.aim.weight, curl: match.aim.curl };
  const speed = plan.speed ?? weightToSpeed(plan.weight);
  match.stoneCounter += 1;
  const stone = makeStone(team, plan.aimDeg, speed, plan.curl, `s${match.stoneCounter}`);
  stone.number = match.shot + 1;
  match.stones.push(stone);
  match.delivered = stone;
  match.outBefore = new Set(match.stones.filter((s) => s.state === 'out').map((s) => s.id));
  match.phase = PHASE.SLIDE;
  match.sweepActive = false;
  match.sweepTime = 0;
  match.shotTimer = 0;
  match.currentPath = [{ x: stone.x, y: stone.y }];
  match.pathClock = 0;
  match.aiSweepTimer = 0;
  match.aiSweeping = false;
  match.preview = null;
  match.lastShot = { team, aimDeg: plan.aimDeg, speed, curl: plan.curl, swept: false };
  match.shot += 1;
  match.message = team === HUMAN_TEAM
    ? 'Stone away — hold Space or the mouse button to sweep it.'
    : `${TEAMS[team].short} stone away — their sweepers take the line.`;
  match.messageTone = 'info';
  return stone;
}

/**
 * Advance the match by one fixed step. `opts.sweeping` is true while the player holds the sweep
 * key or mouse button; the house team decides its own sweeping. Returns the physics events of
 * this step (clacks, board hits, stones leaving) so the caller can play them as sounds.
 */
export function updateMatch(match, dt, opts = {}) {
  const events = [];
  advanceTrail(match.trail, dt);
  match.sweeperClock += dt;

  if (match.phase === PHASE.AIM) {
    if (match.turnTeam !== HUMAN_TEAM) {
      match.shotTimer -= dt;
      if (match.shotTimer <= 0 && match.aiShot) {
        releaseShot(match, { aimDeg: match.aiShot.aimDeg, speed: match.aiShot.speed, curl: match.aiShot.curl });
      }
    }
    return events;
  }

  if (match.phase === PHASE.SLIDE) {
    const stone = match.delivered;
    let sweep = false;
    if (stone && stone.state === 'moving') {
      if (opts.forceSweep) sweep = stone.y < SHEET.teeY + 0.5;
      else if (stone.team === HUMAN_TEAM) sweep = Boolean(opts.sweeping) && stone.y < SHEET.teeY + 0.5;
      else sweep = aiWantsSweep(match);
    }
    match.sweepActive = sweep;
    if (sweep && stone) {
      recordSweep(match.trail, stone);
      match.sweepTime += dt;
    }
    match.pathClock += dt;
    if (stone && match.pathClock >= 0.09) {
      match.pathClock = 0;
      match.currentPath.push({ x: stone.x, y: stone.y });
    }
    if (stone && stone.y >= SHEET.hogY) stone.crossed = true;
    const moving = advanceStones(match.stones, dt, stone, sweep, events);
    if (!moving) finishShot(match);
    return events;
  }

  if (match.phase === PHASE.BETWEEN) {
    match.shotTimer -= dt;
    if (match.shotTimer <= 0) {
      match.throwIndex += 1;
      if (match.throwIndex >= STONES_PER_END) completeEnd(match);
      else beginTurn(match);
    }
  }
  return events;
}

/** The stone has come to rest and everything on the sheet has stopped. */
function finishShot(match) {
  const stone = match.delivered;
  match.sweepActive = false;
  match.lie = describeLie(match.stones);
  if (match.lastShot) match.lastShot.swept = match.sweepTime > 0.4;

  let text;
  let tone = 'info';
  if (stone) {
    const newlyOut = match.stones.filter((s) => s.state === 'out' && !match.outBefore.has(s.id) && s !== stone);
    const cleared = newlyOut.length;
    const stoneOut = stone.state === 'out';
    const sweptNote = match.sweepTime > 0.5 ? ' The sweepers carried it.' : '';
    if (cleared > 0) {
      text = `Take-out! ${cleared} stone${cleared === 1 ? '' : 's'} cleared off the sheet.${sweptNote}`;
      tone = 'good';
    } else if (stoneOut && !stone.crossed) {
      text = 'Hogged! The stone stopped short of the hog line.';
      tone = 'warn';
    } else if (stoneOut) {
      text = `Through the back line — out of play.${sweptNote}`;
      tone = 'warn';
    } else if (inHouse(stone.x, stone.y)) {
      text = `Draw! The stone rests in the ${ringName(stone.x, stone.y)}.${sweptNote}`;
      tone = 'good';
    } else if (stone.y >= SHEET.teeY - SHEET.houseRadius - 1.2) {
      text = `Guard — a stone in front of the house.${sweptNote}`;
      tone = 'info';
    } else {
      text = `Short — the stone stops ${(SHEET.teeY - stone.y).toFixed(1)} m shy of the tee line.${sweptNote}`;
      tone = 'warn';
    }
  } else {
    text = '';
  }
  // Keep the slide line of the delivered stone on the ice for the rest of the end.
  if (stone && match.currentPath && match.currentPath.length > 1) {
    match.trail.paths.push(match.currentPath.slice());
  }
  match.message = stone && stone.team !== HUMAN_TEAM ? `${TEAMS[stone.team].short}: ${text}` : text;
  match.messageTone = tone;
  match.shotTimer = MATCH.betweenShots;
  match.phase = PHASE.BETWEEN;
}

function completeEnd(match) {
  const result = scoreEnd(match.stones);
  match.score.red += result.red;
  match.score.gold += result.gold;
  match.ends.push({ end: match.end, red: result.red, gold: result.gold, hammer: match.hammer });
  const nextHammer = result.team ? (result.team === 'red' ? 'gold' : 'red') : match.hammer;
  match.nextHammer = nextHammer;
  match.card = {
    end: match.end,
    red: result.red,
    gold: result.gold,
    team: result.team,
    count: result.count,
    hammer: match.hammer,
    hammerNext: nextHammer,
    blank: result.team === null,
    final: match.end >= MATCH.ends,
    score: { ...match.score },
    lie: lieOf(match.stones)
      .slice(0, 5)
      .map((row) => ({ team: row.stone.team, dist: row.dist, ring: ringName(row.stone.x, row.stone.y) })),
  };
  match.sweepActive = false;
  match.delivered = null;
  match.preview = null;
  match.lie = null;
  if (match.end >= MATCH.ends) {
    match.winner = match.score.red === match.score.gold ? null : match.score.red > match.score.gold ? 'red' : 'gold';
    match.phase = PHASE.CHAMPION;
    match.message = match.winner
      ? `${TEAMS[match.winner].name} take the bonspiel, ${match.score.red}–${match.score.gold}.`
      : `A tied bonspiel, ${match.score.red}–${match.score.gold}.`;
    match.messageTone = 'good';
  } else {
    match.phase = PHASE.END_CARD;
    match.message = result.team
      ? `${TEAMS[result.team].name} score ${result.count} in end ${match.end}.`
      : `Blank end ${match.end} — the hammer stays with ${TEAMS[match.hammer].short}.`;
    match.messageTone = result.team ? 'good' : 'info';
  }
}

/** Confirm: start from the title, leave an end card, or start a rematch. */
export function confirmAction(match) {
  if (match.phase === PHASE.TITLE) {
    startMatch(match);
    return 'start';
  }
  if (match.phase === PHASE.END_CARD) {
    const nextHammer = match.card ? match.card.hammerNext : match.hammer;
    match.end += 1;
    match.hammer = nextHammer;
    match.card = null;
    beginEnd(match);
    return 'nextEnd';
  }
  if (match.phase === PHASE.CHAMPION) {
    startMatch(match);
    return 'rematch';
  }
  return null;
}

/** Which team has the hammer for a given end number (for the scoreboard's H marks). */
export function hammerForEnd(match, endNumber) {
  const row = match.ends.find((r) => r.end === endNumber);
  if (row) return row.hammer;
  if (endNumber === match.end && (match.phase === PHASE.AIM || match.phase === PHASE.SLIDE || match.phase === PHASE.BETWEEN)) {
    return match.hammer;
  }
  return null;
}

/** The current lie line for the HUD: "Foxes lie 2 · 0.42 m from the button". */
export function lieLine(match) {
  if (match.lie === null) {
    match.lie = describeLie(match.stones);
  }
  const lie = match.lie;
  if (!lie) return 'No stones in the house';
  return `${TEAMS[lie.team].short} lie ${lie.count} · ${lie.dist.toFixed(2)} m from the button`;
}

export { houseDistance };
