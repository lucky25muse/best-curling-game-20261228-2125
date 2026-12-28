// The rink geometry: where the world's metre coordinates land on screen, what is in the house,
// what is out of play, and how an end is scored. Pure functions over stone records, so the live
// match and the shot simulator share the same rules.

import { SHEET, LAYOUT } from './config.js';

/** Screen pixels per metre inside the sheet view (uniform, so the house rings stay round). */
export const SCALE = (LAYOUT.sheet.y1 - LAYOUT.sheet.y0) / (SHEET.viewTopY - SHEET.viewBottomY);

export function toScreen(wx, wy) {
  return {
    x: LAYOUT.sheet.cx + wx * SCALE,
    y: LAYOUT.sheet.y0 + (SHEET.viewTopY - wy) * SCALE,
  };
}

export function toWorld(px, py) {
  return {
    x: (px - LAYOUT.sheet.cx) / SCALE,
    y: SHEET.viewTopY - (py - LAYOUT.sheet.y0) / SCALE,
  };
}

/** Metres from the button (the centre of the house). */
export function houseDistance(x, y) {
  return Math.hypot(x, y - SHEET.teeY);
}

export function inHouse(x, y) {
  return houseDistance(x, y) <= SHEET.houseRadius;
}

/** The name of the ring a stone at (x, y) rests in, for the shot log. */
export function ringName(x, y) {
  const d = houseDistance(x, y);
  if (d <= SHEET.buttonRadius) return 'button';
  if (d <= SHEET.fourFootRadius) return 'four-foot';
  if (d <= SHEET.eightFootRadius) return 'eight-foot';
  if (d <= SHEET.houseRadius) return 'twelve-foot';
  return 'out of the house';
}

/** Stones in the house, nearest the button first, with their distance. */
export function lieOf(stones) {
  return stones
    .filter((s) => s.state !== 'out' && inHouse(s.x, s.y))
    .map((s) => ({ stone: s, dist: houseDistance(s.x, s.y) }))
    .sort((a, b) => a.dist - b.dist);
}

/** Standard curling scoring: the team holding the nearest stone scores one for each stone it has
 *  closer than the other team's nearest. A house with no stones (or only one team's) is handled
 *  the same way; with no stones at all the end is blank. */
export function scoreEnd(stones) {
  const lie = lieOf(stones);
  if (lie.length === 0) return { red: 0, gold: 0, team: null, count: 0 };
  const leader = lie[0].stone.team;
  let count = 0;
  for (const row of lie) {
    if (row.stone.team !== leader) break;
    count += 1;
  }
  return { red: leader === 'red' ? count : 0, gold: leader === 'gold' ? count : 0, team: leader, count };
}

/** Who is lying shot and how many, for the scoreboard's "lies" line. */
export function describeLie(stones) {
  const lie = lieOf(stones);
  if (lie.length === 0) return null;
  const leader = lie[0].stone.team;
  let count = 0;
  for (const row of lie) {
    if (row.stone.team !== leader) break;
    count += 1;
  }
  return { team: leader, count, dist: lie[0].dist, ring: ringName(lie[0].stone.x, lie[0].stone.y) };
}

/** True once a stone's centre has crossed the back line or left the sheet. */
export function isOut(x, y) {
  return y > SHEET.backLineY || Math.abs(x) > SHEET.halfWidth;
}
