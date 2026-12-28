// Draws the rink from above: the arena floor and boards, the pebbled ice sheet with its hog line,
// tee line, back line and house rings, the brush trail and slide lines the stones have left, the
// aim preview, the stones themselves (granite with coloured handles), the two sweepers working
// the delivered stone, and the little scorebug strip above the sheet.

import { VIEW, LAYOUT, SHEET, TEAMS, PALETTE, FONT } from './config.js';
import { SCALE, toScreen } from './rink.js';
import { createRandom } from './rng.js';
import { trailAlpha } from './sweep.js';

let pebbles = null;

function seededPebbles() {
  if (pebbles) return pebbles;
  const random = createRandom(20261228);
  const { x0, x1, y0, y1 } = LAYOUT.sheet;
  pebbles = [];
  for (let i = 0; i < 620; i += 1) {
    pebbles.push({
      x: x0 + 6 + random() * (x1 - x0 - 12),
      y: y0 + 6 + random() * (y1 - y0 - 12),
      r: 0.6 + random() * 1.5,
      a: 0.05 + random() * 0.1,
      light: random() > 0.45,
    });
  }
  return pebbles;
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawArena(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#0b1a2b');
  g.addColorStop(0.55, '#0e2437');
  g.addColorStop(1, '#091521');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // A soft aurora ribbon drifting behind the rink.
  ctx.save();
  for (let band = 0; band < 3; band += 1) {
    const yBase = 26 + band * 17;
    const grad = ctx.createLinearGradient(0, yBase - 14, 0, yBase + 20);
    grad.addColorStop(0, 'rgba(79, 208, 138, 0)');
    grad.addColorStop(0.5, band === 1 ? 'rgba(120, 230, 190, 0.10)' : 'rgba(90, 170, 255, 0.09)');
    grad.addColorStop(1, 'rgba(79, 208, 138, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= 520; x += 20) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.012 + time * 0.25 + band * 1.7) * 11);
    }
    ctx.lineTo(520, yBase + 26);
    ctx.lineTo(0, yBase + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Arena floor boards behind the sheet: a wood surround with a soft shadow.
  const S = LAYOUT.sheet;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  const wood = ctx.createLinearGradient(S.x0 - 16, S.y0 - 14, S.x1 + 16, S.y1 + 14);
  wood.addColorStop(0, '#7a5636');
  wood.addColorStop(0.5, '#5d3f24');
  wood.addColorStop(1, '#402a17');
  ctx.fillStyle = wood;
  roundRect(ctx, S.x0 - 16, S.y0 - 12, S.x1 - S.x0 + 32, S.y1 - S.y0 + 24, 14);
  ctx.fill();
  ctx.restore();

  // Wood plank seams on the surround.
  ctx.save();
  ctx.strokeStyle = 'rgba(30, 18, 8, 0.35)';
  ctx.lineWidth = 1;
  for (let y = S.y0 + 30; y < S.y1; y += 46) {
    ctx.beginPath();
    ctx.moveTo(S.x0 - 14, y);
    ctx.lineTo(S.x0 - 2, y);
    ctx.moveTo(S.x1 + 2, y + 12);
    ctx.lineTo(S.x1 + 14, y + 12);
    ctx.stroke();
  }
  ctx.restore();

  // Sponsor plates on the wood surround, left side, original club names.
  ctx.save();
  ctx.translate(S.x0 - 34, S.y0 + 230);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = 'rgba(255, 233, 200, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('NORTHLIGHT CURLING CLUB  ·  RINK 2  ·  POLAR KETTLE COFFEE', 0, 5);
  ctx.restore();
  ctx.save();
  ctx.translate(S.x1 + 40, S.y0 + 250);
  ctx.rotate(Math.PI / 2);
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = 'rgba(255, 233, 200, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('AURORA OUTFITTERS  ·  FROSTBAY TAXI  ·  BONSPIEL FINAL', 0, 5);
  ctx.restore();
}

/** The ice itself: pebbled surface, lines, house, hack, and the slide lines and brush trail. */
function drawIce(ctx, match) {
  const S = LAYOUT.sheet;
  const ice = ctx.createLinearGradient(S.x0, S.y0, S.x0, S.y1);
  ice.addColorStop(0, '#e7f3fb');
  ice.addColorStop(0.45, '#d7e9f5');
  ice.addColorStop(1, '#c4ddec');
  ctx.save();
  roundRect(ctx, S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0, 6);
  ctx.clip();
  ctx.fillStyle = ice;
  ctx.fillRect(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0);

  // Frozen pebble: tiny light and dark specks scattered over the ice.
  for (const p of seededPebbles()) {
    ctx.fillStyle = p.light ? `rgba(255, 255, 255, ${p.a})` : `rgba(120, 160, 190, ${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Long sheen streaks along the direction of play.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 7;
  for (let x = S.x0 + 26; x < S.x1; x += 58) {
    ctx.beginPath();
    ctx.moveTo(x, S.y0 + 8);
    ctx.lineTo(x + 4, S.y1 - 8);
    ctx.stroke();
  }

  // Sheet edges: dark blue side cushions.
  ctx.fillStyle = '#274d74';
  ctx.fillRect(S.x0, S.y0, 5, S.y1 - S.y0);
  ctx.fillRect(S.x1 - 5, S.y0, 5, S.y1 - S.y0);

  const centerTop = toScreen(0, SHEET.backLineY);
  const centerBottom = toScreen(0, SHEET.hogY);
  const sheetLeft = toScreen(-SHEET.halfWidth, 0).x;
  const sheetRight = toScreen(SHEET.halfWidth, 0).x;

  // Centre line from the hog line up through the house.
  ctx.strokeStyle = 'rgba(47, 95, 150, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerTop.x, centerTop.y);
  ctx.lineTo(centerBottom.x, centerBottom.y);
  ctx.stroke();

  // Back line.
  ctx.strokeStyle = PALETTE.lineRed;
  ctx.lineWidth = 3.5;
  const back = toScreen(0, SHEET.backLineY).y;
  ctx.beginPath();
  ctx.moveTo(sheetLeft + 6, back);
  ctx.lineTo(sheetRight - 6, back);
  ctx.stroke();

  // Tee line through the house.
  ctx.strokeStyle = 'rgba(194, 54, 44, 0.85)';
  ctx.lineWidth = 2;
  const tee = toScreen(0, SHEET.teeY).y;
  ctx.beginPath();
  ctx.moveTo(sheetLeft + 6, tee);
  ctx.lineTo(sheetRight - 6, tee);
  ctx.stroke();

  // The house: 12-foot blue, 8-foot white, 4-foot red, white button.
  const centre = toScreen(0, SHEET.teeY);
  const rings = [
    { radius: SHEET.houseRadius, fill: PALETTE.ringBlue },
    { radius: SHEET.eightFootRadius, fill: PALETTE.ringWhite },
    { radius: SHEET.fourFootRadius, fill: PALETTE.ringRed },
    { radius: SHEET.buttonRadius, fill: '#ffffff' },
  ];
  for (const ring of rings) {
    const r = ring.radius * SCALE;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 44, 70, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // A soft sheen on the button and a tiny pin.
  ctx.beginPath();
  ctx.arc(centre.x - 5, centre.y - 6, SHEET.houseRadius * SCALE * 0.92, Math.PI * 1.05, Math.PI * 1.52);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#b8362c';
  ctx.fill();

  // Far hog line: broad red line with a thin highlight, and the word on the ice.
  const hog = toScreen(0, SHEET.hogY).y;
  ctx.fillStyle = PALETTE.lineRed;
  ctx.fillRect(sheetLeft + 5, hog - 4, sheetRight - sheetLeft - 10, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(sheetLeft + 5, hog - 4, sheetRight - sheetLeft - 10, 2);

  // Hack: the rubber starting block at the bottom edge of the view.
  const hack = toScreen(0, SHEET.viewBottomY);
  ctx.fillStyle = '#26323c';
  roundRect(ctx, hack.x - 22, hack.y - 12, 44, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#3d4c59';
  ctx.fillRect(hack.x - 16, hack.y - 9, 14, 5);
  ctx.fillRect(hack.x + 2, hack.y - 9, 14, 5);

  // Slide lines (the polished line each stone has travelled) and the sweepers' brush trail.
  if (match.trail) {
    ctx.save();
    ctx.lineCap = 'round';
    const paths = match.trail.paths || [];
    for (const path of paths) drawPath(ctx, path, 2.2, 'rgba(58, 108, 150, 0.16)');
    if (match.currentPath && match.currentPath.length > 1) {
      drawPath(ctx, match.currentPath, 3, 'rgba(52, 108, 158, 0.26)');
    }
    for (const mark of match.trail.marks) {
      drawBrushMark(ctx, mark);
    }
    ctx.restore();
  }

  // Vignette and a cool edge so the sheet looks set into the arena.
  const vignette = ctx.createLinearGradient(S.x0, S.y0, S.x0, S.y1);
  vignette.addColorStop(0, 'rgba(20, 50, 80, 0.13)');
  vignette.addColorStop(0.12, 'rgba(20, 50, 80, 0)');
  vignette.addColorStop(0.88, 'rgba(20, 50, 80, 0)');
  vignette.addColorStop(1, 'rgba(20, 50, 80, 0.15)');
  ctx.fillStyle = vignette;
  ctx.fillRect(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0);
  ctx.restore();
}

function drawPath(ctx, path, width, color) {
  if (!path || path.length < 2) return;
  ctx.beginPath();
  const first = toScreen(path[0].x, path[0].y);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < path.length; i += 1) {
    const p = toScreen(path[i].x, path[i].y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** One brush mark: a handful of short pale bristle strokes fanned across the direction of travel. */
function drawBrushMark(ctx, mark) {
  const p = toScreen(mark.x, mark.y);
  const alpha = trailAlpha(mark);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(mark.heading + Math.PI);
  ctx.strokeStyle = `rgba(246, 253, 255, ${alpha})`;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  const jitter = ((mark.seed % 7) - 3) * 0.35;
  for (let i = -2; i <= 2; i += 1) {
    const x = i * 2.6 + jitter;
    ctx.beginPath();
    ctx.moveTo(x, -4.5);
    ctx.quadraticCurveTo(x + 1.6 * mark.side, 0, x + 0.8 * mark.side, 4.5);
    ctx.stroke();
  }
  // The swept sheen under the bristles.
  ctx.fillStyle = `rgba(236, 248, 255, ${alpha * 0.32})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPreview(ctx, match) {
  const preview = match.preview;
  if (!preview || !preview.path || preview.path.length < 2) return;
  const team = TEAMS[match.turnTeam];
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(20, 52, 86, 0.55)';
  ctx.beginPath();
  const start = toScreen(preview.path[0].x, preview.path[0].y);
  ctx.moveTo(start.x, start.y);
  for (let i = 1; i < preview.path.length; i += 1) {
    const p = toScreen(preview.path[i].x, preview.path[i].y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Target ring where the stone would come to rest.
  const stop = toScreen(preview.stop.x, preview.stop.y);
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(stop.x, stop.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(stop.x, stop.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = team.handle;
  ctx.fill();

  // Aim tick at the release point.
  const release = toScreen(0, SHEET.releaseY);
  ctx.strokeStyle = 'rgba(20, 52, 86, 0.75)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(release.x, release.y);
  const dir = (match.aim.deg * Math.PI) / 180;
  ctx.lineTo(release.x + Math.sin(dir) * 46, release.y - Math.cos(dir) * 46);
  ctx.stroke();
  ctx.restore();
}

function stoneLook(stone) {
  if (stone.look) return stone.look;
  let hash = 2166136261;
  for (let i = 0; i < stone.id.length; i += 1) {
    hash ^= stone.id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const random = createRandom(hash >>> 0);
  const speckles = [];
  for (let i = 0; i < 11; i += 1) {
    const angle = random() * Math.PI * 2;
    const dist = Math.sqrt(random()) * 0.66;
    speckles.push({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, light: random() > 0.55, size: 0.06 + random() * 0.07 });
  }
  stone.look = { speckles, rot: random() * Math.PI };
  return stone.look;
}

export function drawStone(ctx, stone, options = {}) {
  const p = options.screen ?? toScreen(stone.x, stone.y);
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius * SCALE * (options.scale ?? 1);
  const look = stoneLook(stone);

  // Shadow on the ice.
  ctx.beginPath();
  ctx.ellipse(p.x + 2.2, p.y + 3.2, r * 1.0, r * 0.94, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 24, 40, 0.32)';
  ctx.fill();

  // Granite body: a cool top-left light fading into dark granite.
  const granite = ctx.createRadialGradient(p.x - r * 0.36, p.y - r * 0.4, r * 0.1, p.x, p.y, r * 1.04);
  granite.addColorStop(0, '#b3bcc4');
  granite.addColorStop(0.5, '#7b858e');
  granite.addColorStop(1, '#3c454d');
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();

  // Granite speckle.
  for (const spec of look.speckles) {
    ctx.beginPath();
    ctx.arc(p.x + spec.x * r, p.y + spec.y * r, spec.size * r, 0, Math.PI * 2);
    ctx.fillStyle = spec.light ? 'rgba(226, 236, 242, 0.5)' : 'rgba(26, 32, 38, 0.5)';
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16, 26, 36, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Running band.
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(222, 234, 242, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Coloured handle: outer cap, inner grip and the bar across it.
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = team.handle;
  ctx.fill();
  ctx.strokeStyle = team.handleDark;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = team.handleDark;
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(look.rot + (stone.rotOffset ?? 0));
  roundRect(ctx, -r * 0.56, -r * 0.17, r * 1.12, r * 0.34, r * 0.17);
  ctx.fillStyle = team.handle;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 20, 8, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  roundRect(ctx, -r * 0.46, -r * 0.12, r * 0.5, r * 0.09, r * 0.05);
  ctx.fill();
  ctx.restore();

  // A glint on the upper-left edge.
  ctx.beginPath();
  ctx.arc(p.x - r * 0.28, p.y - r * 0.32, r * 0.24, Math.PI * 1.05, Math.PI * 1.6);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawStones(ctx, match) {
  for (const stone of match.stones) {
    if (stone.state === 'out') continue;
    drawStone(ctx, stone);
  }
}

/** The two sweepers working either side of the delivered stone, brooms swinging. */
function drawSweepers(ctx, match) {
  const stone = match.delivered;
  if (!stone || stone.state !== 'moving' || !match.sweepActive) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.05) return;
  const hx = stone.vx / speed;
  const hy = stone.vy / speed;
  const rx = hy;
  const ry = -hx;
  const team = TEAMS[stone.team];
  const clock = match.sweeperClock;

  for (const side of [-1, 1]) {
    const swing = Math.sin(clock * 17 + side * 1.4) * 0.16;
    const playerW = { x: stone.x + rx * side * 0.62 - hx * 0.34, y: stone.y + ry * side * 0.62 - hy * 0.34 };
    const broomW = {
      x: stone.x + rx * side * (0.34 + swing) + hx * (0.62 + swing * 0.6),
      y: stone.y + ry * side * (0.34 + swing) + hy * (0.62 + swing * 0.6),
    };
    const pp = toScreen(playerW.x, playerW.y);
    const bp = toScreen(broomW.x, broomW.y);
    const heading = Math.atan2(hx, -hy); // screen-space heading angle

    // Ice spray kicked up ahead of the broom head.
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    for (let i = 0; i < 5; i += 1) {
      const j = (Math.sin(clock * 23 + i * 2.1 + side) + 1) / 2;
      ctx.beginPath();
      ctx.arc(bp.x + Math.cos(heading) * (6 + j * 14) + (i - 2) * 2, bp.y + Math.sin(heading) * (6 + j * 14) + (j - 0.5) * 6, 1 + j, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Broom handle from the sweeper's hands to the head.
    ctx.save();
    ctx.strokeStyle = '#c99a5c';
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pp.x, pp.y - 2);
    ctx.lineTo(bp.x, bp.y);
    ctx.stroke();

    // Broom head: a pale pad with bristle lines, angled across the line of travel.
    ctx.translate(bp.x, bp.y);
    ctx.rotate(heading + Math.PI / 2);
    roundRect(ctx, -10, -5, 20, 10, 4);
    ctx.fillStyle = team.trim;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 30, 10, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90, 70, 40, 0.55)';
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 2.6, -4);
      ctx.lineTo(i * 2.6, 4);
      ctx.stroke();
    }
    ctx.restore();

    // Sweeper from above: shoulders in the team jersey and a helmeted head.
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 6.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = team.jersey;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -6.4, 3.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = team.trim;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // SWEEP callout hovering above the stone (or below it when the stone is low in the house, so
  // the pill never covers the stones around the button).
  const sp = toScreen(stone.x, stone.y);
  ctx.save();
  ctx.font = `800 12px ${FONT}`;
  ctx.textAlign = 'center';
  const label = 'SWEEP!';
  const w = ctx.measureText(label).width + 16;
  const low = stone.y < SHEET.teeY - 0.3;
  const labelY = low ? sp.y + 24 : sp.y - 46;
  roundRect(ctx, sp.x - w / 2, labelY, w, 20, 10);
  ctx.fillStyle = 'rgba(242, 178, 28, 0.95)';
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b2430';
  ctx.fillText(label, sp.x, labelY + 11);
  ctx.restore();
}

/** The scorebug strip above the sheet: end number, both scores and who holds the hammer. */
function drawScorebug(ctx, match, time) {
  const B = LAYOUT.scorebug;
  ctx.save();
  roundRect(ctx, B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0, 10);
  ctx.fillStyle = 'rgba(9, 24, 38, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(84, 140, 180, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const midY = (B.y0 + B.y1) / 2;
  ctx.textBaseline = 'middle';

  // End number.
  ctx.textAlign = 'left';
  ctx.font = `700 10px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('END', B.x0 + 14, midY - 11);
  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${Math.min(match.end, 4)}`, B.x0 + 14, midY + 7);
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('/4', B.x0 + 26, midY + 9);

  const red = TEAMS.red;
  const gold = TEAMS.gold;

  // Foxes (left) and Owls (right) with their stones as colour chips.
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = red.handle;
  ctx.beginPath();
  ctx.arc(B.x0 + 62, midY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = red.handleDark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('FOXES', B.x0 + 76, midY);
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(String(match.score.red), B.x0 + 146, midY + 1);

  ctx.font = `800 14px ${FONT}`;
  ctx.fillText('OWLS', B.x0 + 190, midY);
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(match.score.gold), B.x0 + 266, midY + 1);
  ctx.textAlign = 'left';
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = gold.handle;
  ctx.beginPath();
  ctx.arc(B.x0 + 280, midY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = gold.handleDark;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Hammer badge: a small mallet drawn in gold with the letter H.
  const hx = B.x1 - 34;
  const pulse = 0.85 + 0.15 * Math.sin(time * 3);
  ctx.beginPath();
  ctx.arc(hx, midY, 13, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(242, 178, 28, ${0.22 + 0.1 * pulse})`;
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('H', hx, midY + 1);
  ctx.restore();
}

/** The on-sheet "whose turn" hint during the aim phase. */
function drawTurnHint(ctx, match, time) {
  if (match.phase !== 'aim') return;
  const human = match.turnTeam === TEAMS.red.id;
  const S = LAYOUT.sheet;
  const label = human ? 'YOUR SHOT' : `${TEAMS[match.turnTeam].short.toUpperCase()} AIMING`;
  ctx.save();
  ctx.font = `800 12px ${FONT}`;
  ctx.textAlign = 'center';
  const w = ctx.measureText(label).width + 22;
  const x = S.cx;
  const y = S.y0 + 14;
  roundRect(ctx, x - w / 2, y, w, 22, 11);
  ctx.fillStyle = human ? 'rgba(242, 178, 28, 0.95)' : 'rgba(9, 24, 38, 0.82)';
  ctx.fill();
  ctx.strokeStyle = human ? 'rgba(120, 80, 0, 0.5)' : 'rgba(120, 170, 200, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = human ? '#1b2430' : PALETTE.text;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 12);
  ctx.restore();
}

/** Everything on the left: arena, sheet, stone paths, brush trail, preview, stones, sweepers. */
export function renderSheet(ctx, match, time) {
  drawArena(ctx, time);
  drawIce(ctx, match);
  if (match.phase === 'aim') drawPreview(ctx, match);
  drawStones(ctx, match);
  drawSweepers(ctx, match);
  drawTurnHint(ctx, match, time);
  drawScorebug(ctx, match, time);
}
