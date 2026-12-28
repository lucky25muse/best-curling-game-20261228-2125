// Draws the club scoreboard panel on the right (the end-by-end board with hammer marks, the
// status line, the weight meter with its guard / draw / take-out zones, the aim and curl cards,
// the shot log banner and the controls) and the three overlays: title, end card, champion.

import { VIEW, LAYOUT, TEAMS, PALETTE, FONT, SHEET, WEIGHT, PHYSICS } from './config.js';
import { ringName } from './rink.js';
import { weightToSpeed } from './physics.js';
import { roundRect, drawStone } from './render-sheet.js';
import { hammerForEnd, lieLine, totalStones } from './match.js';

function spaced(ctx, text, x, y, spacing) {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  return cursor;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}

function teamChip(ctx, team, x, y, r) {
  const t = TEAMS[team];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = t.handle;
  ctx.fill();
  ctx.strokeStyle = t.handleDark;
  ctx.lineWidth = Math.max(1.4, r * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = t.handleDark;
  ctx.fill();
}

function hammerBadge(ctx, x, y, r = 9, glow = 0) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(242, 178, 28, ${0.24 + glow})`;
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 ${Math.round(r * 1.5)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', x, y + 0.5);
  ctx.restore();
}

/**
 * The end-by-end scoreboard grid: team rows, one column per end with the hammer marked on the end
 * it was held, the in-progress end highlighted, and the running total in the last column.
 */
function drawEndTable(ctx, match, box, style = {}) {
  const { x, y, width } = box;
  const rowH = style.rowH ?? 60;
  const headerH = style.headerH ?? 26;
  const labelW = style.labelW ?? 170;
  const totalW = style.totalW ?? 150;
  const endW = (width - labelW - totalW) / 4;
  const ends = 4;

  ctx.save();
  ctx.textBaseline = 'middle';

  // Highlight the end being played (or being reviewed on the end card).
  let liveEnd = match.end;
  if (match.phase === 'endcard' && match.card) liveEnd = match.card.end;
  if (liveEnd >= 1 && liveEnd <= ends) {
    const hx = x + labelW + (liveEnd - 1) * endW;
    roundRect(ctx, hx + 3, y + 4, endW - 6, headerH + rowH * 2 + 6, 10);
    ctx.fillStyle = 'rgba(242, 178, 28, 0.09)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 178, 28, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Header row.
  ctx.font = `700 ${style.headerFont ?? 12}px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'left';
  ctx.fillText('END', x + 12, y + headerH / 2 + 4);
  ctx.textAlign = 'center';
  for (let e = 1; e <= ends; e += 1) {
    const cx = x + labelW + (e - 0.5) * endW;
    ctx.fillStyle = e === liveEnd ? PALETTE.gold : PALETTE.muted;
    ctx.fillText(String(e), cx, y + headerH / 2 + 4);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('T', x + width - totalW / 2, y + headerH / 2 + 4);

  const rows = ['red', 'gold'];
  rows.forEach((team, rowIndex) => {
    const top = y + headerH + rowIndex * (rowH + 6);
    // Row background with a team-coloured spine.
    roundRect(ctx, x, top, width, rowH, 10);
    ctx.fillStyle = style.rowFill ?? 'rgba(20, 44, 66, 0.85)';
    ctx.fill();
    ctx.save();
    roundRect(ctx, x, top, width, rowH, 10);
    ctx.clip();
    ctx.fillStyle = TEAMS[team].handle;
    ctx.fillRect(x, top, 5, rowH);
    ctx.restore();

    const midY = top + rowH / 2;
    teamChip(ctx, team, x + 26, midY, style.chip ?? 11);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 ${style.nameFont ?? 21}px ${FONT}`;
    ctx.fillText(TEAMS[team].short.toUpperCase(), x + 44, midY - 6);
    ctx.font = `500 ${style.subFont ?? 11}px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(TEAMS[team].name, x + 44, midY + 12);

    for (let e = 1; e <= ends; e += 1) {
      const cx = x + labelW + (e - 0.5) * endW;
      const row = match.ends.find((r) => r.end === e);
      const hammer = hammerForEnd(match, e) === team && (row || e === match.end);
      if (hammer) hammerBadge(ctx, cx, top + rowH * 0.28, style.badge ?? 8, 0);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      if (row) {
        ctx.font = `800 ${style.scoreFont ?? 24}px ${FONT}`;
        ctx.fillText(String(team === 'red' ? row.red : row.gold), cx, top + rowH * 0.66);
      } else {
        ctx.font = `600 ${style.scoreFont ? style.scoreFont - 8 : 16}px ${FONT}`;
        ctx.fillStyle = 'rgba(143, 166, 184, 0.55)';
        ctx.fillText(e === liveEnd && (match.phase === 'aim' || match.phase === 'slide' || match.phase === 'between') ? '•' : '·', cx, top + rowH * 0.62);
      }
    }

    ctx.textAlign = 'center';
    ctx.font = `900 ${style.totalFont ?? 32}px ${FONT}`;
    ctx.fillStyle = team === 'red' ? '#ff8d80' : '#ffd257';
    ctx.fillText(String(match.score[team]), x + width - totalW / 2, top + rowH * 0.58);
  });
  ctx.restore();
}

function drawHeader(ctx) {
  // Crest: a small house (the rings) in a navy roundel.
  ctx.save();
  ctx.beginPath();
  ctx.arc(574, 60, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#16324b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 178, 28, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const rings = [
    { r: 12, c: PALETTE.ringBlue },
    { r: 8, c: PALETTE.ringWhite },
    { r: 4.2, c: PALETTE.ringRed },
    { r: 1.5, c: '#ffffff' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(574, 60, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.c;
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 21px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  spaced(ctx, 'NORTHLIGHT CURLING CLUB', 606, 50, 1.1);
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spaced(ctx, 'THE MIDNIGHT BONSPIEL · FINAL · 4 ENDS · 8 STONES AN END', 606, 74, 0.7);
  ctx.strokeStyle = 'rgba(90, 140, 180, 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(548, 96);
  ctx.lineTo(1236, 96);
  ctx.stroke();
  ctx.restore();
}

function drawStatus(ctx, match) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`END ${Math.min(match.end, 4)} OF 4`, 548, 322);

  // Whose turn and which stone of the end.
  let turnText;
  if (match.phase === 'title') turnText = 'Ready at the hack';
  else if (match.phase === 'endcard') turnText = 'End complete — result on the card';
  else if (match.phase === 'champion') turnText = 'Match complete';
  else if (match.phase === 'between') turnText = 'Stones settling...';
  else {
    const team = TEAMS[match.turnTeam].name + (match.turnTeam === 'red' ? ' (you)' : '');
    turnText = `${team} to throw · stone ${Math.min(match.throwIndex + 1, totalStones())} of ${totalStones()}`;
  }
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#c9dcec';
  ctx.fillText(turnText, 548, 352);

  ctx.font = `500 13.5px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const lie = match.phase === 'aim' || match.phase === 'slide' || match.phase === 'between' ? lieLine(match) : 'No stones in the house';
  ctx.fillText(lie, 548, 374);

  // Hammer card, right of the status lines.
  const hx = 1062;
  roundRect(ctx, hx, 306, 174, 64, 12);
  ctx.fillStyle = 'rgba(20, 44, 66, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 178, 28, 0.4)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.font = `700 10px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spaced(ctx, 'HAMMER', hx + 14, 322, 1);
  hammerBadge(ctx, hx + 24, 348, 11, 0);
  ctx.font = `800 16px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[match.hammer].short.toUpperCase(), hx + 44, 349);
  ctx.restore();
}

function drawMeter(ctx, match) {
  const x0 = 548;
  const x1 = 1236;
  const w = x1 - x0;
  const weight = Math.max(0, Math.min(100, match.aim.weight));
  const label = weight < WEIGHT.guardMax ? 'Guard' : weight < WEIGHT.drawMax ? 'Draw' : 'Take-out';
  const speed = weightToSpeed(weight);

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spaced(ctx, 'WEIGHT', x0, 398, 1.2);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = label === 'Take-out' ? '#ffb07a' : label === 'Draw' ? '#8fe6b4' : '#8fd3f0';
  ctx.fillText(`${label} weight`, x0 + 68, 398);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'right';
  ctx.fillText(`${speed.toFixed(2)} m/s release`, x1, 398);
  ctx.textAlign = 'left';

  // The bar with its three zones.
  const by = 414;
  const bh = 22;
  const zones = [
    { from: 0, to: WEIGHT.guardMax, fill: '#1e5a75', label: 'GUARD' },
    { from: WEIGHT.guardMax, to: WEIGHT.drawMax, fill: '#226a4d', label: 'DRAW' },
    { from: WEIGHT.drawMax, to: 100, fill: '#7f4023', label: 'TAKE-OUT' },
  ];
  ctx.save();
  roundRect(ctx, x0, by, w, bh, bh / 2);
  ctx.clip();
  ctx.fillStyle = '#132c3e';
  ctx.fillRect(x0, by, w, bh);
  for (const zone of zones) {
    const zx = x0 + (zone.from / 100) * w;
    const zw = ((zone.to - zone.from) / 100) * w;
    ctx.fillStyle = zone.fill;
    ctx.fillRect(zx, by, zw, bh);
    ctx.font = `800 9.5px ${FONT}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.textAlign = 'center';
    ctx.fillText(zone.label, zx + zw / 2, by + bh / 2 + 0.5);
  }
  ctx.restore();
  roundRect(ctx, x0, by, w, bh, bh / 2);
  ctx.strokeStyle = 'rgba(120, 170, 200, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // The marker: a bright pin with a small knob.
  const mx = x0 + (weight / 100) * w;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx, by - 5);
  ctx.lineTo(mx, by + bh + 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, by + bh / 2, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#16324b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // What the current setting projects.
  let projected = '';
  if (match.phase === 'aim' && match.preview) {
    const p = match.preview;
    if (p.hit && p.cleared > 0) projected = `Projected: take-out — ${p.cleared} stone${p.cleared === 1 ? '' : 's'} cleared`;
    else if (p.out) projected = 'Projected: runs out past the back line';
    else projected = `Projected rest: ${ringName(p.stop.x, p.stop.y)}`;
    if (p.hit) projected += projected.endsWith('line') ? ' · contact' : ' · will make contact';
  } else if (match.phase === 'slide' && match.delivered) {
    projected = match.sweepActive ? 'Sweeping hard — the stone carries further and holds its line' : 'Stone on its way';
  }
  if (projected) {
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = '#a8c4d8';
    ctx.textAlign = 'left';
    ctx.fillText(projected, x0, by + bh + 20);
  }
  ctx.restore();
}

function drawAimCurl(ctx, match) {
  const human = match.turnTeam === 'red' && match.phase === 'aim';
  ctx.save();
  ctx.textBaseline = 'middle';

  // Aim card.
  const ax = 548;
  const ay = 486;
  const aw = 338;
  const ah = 64;
  roundRect(ctx, ax, ay, aw, ah, 12);
  ctx.fillStyle = 'rgba(20, 44, 66, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 140, 180, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = `700 10px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spaced(ctx, 'AIM', ax + 14, ay + 17, 1);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  const deg = match.aim.deg;
  const sign = deg > 0.05 ? '+' : '';
  ctx.fillText(`${sign}${deg.toFixed(1)}°`, ax + 14, ay + 42);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const sideText = Math.abs(deg) < 0.15 ? 'straight up the sheet' : deg > 0 ? 'aimed right of centre' : 'aimed left of centre';
  ctx.fillText(sideText, ax + 92, ay + 44);

  // A little gauge: an arc of aim ticks with the current aim needle.
  const gx = ax + aw - 44;
  const gy = ay + 48;
  ctx.strokeStyle = 'rgba(120, 170, 200, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(gx, gy, 30, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  for (let t = -3; t <= 3; t += 1) {
    const a = Math.PI * 1.5 + (t / 3) * Math.PI * 0.32;
    ctx.beginPath();
    ctx.moveTo(gx + Math.cos(a) * 26, gy + Math.sin(a) * 26);
    ctx.lineTo(gx + Math.cos(a) * 31, gy + Math.sin(a) * 31);
    ctx.stroke();
  }
  const na = Math.PI * 1.5 + (Math.max(-13, Math.min(13, deg)) / 13) * Math.PI * 0.32;
  ctx.strokeStyle = human ? PALETTE.gold : '#8fd3f0';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(gx, gy-4);
  ctx.lineTo(gx + Math.cos(na) * 27, gy - 4 + Math.sin(na) * 27);
  ctx.stroke();

  // Curl card.
  const cx0 = 898;
  roundRect(ctx, cx0, ay, aw, ah, 12);
  ctx.fillStyle = 'rgba(20, 44, 66, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 140, 180, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = `700 10px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  spaced(ctx, 'CURL', cx0 + 14, ay + 17, 1);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = (TEAMS[match.turnTeam] ?? TEAMS.red).handle;
  ctx.fillText(match.aim.curl === 'right' ? 'Right ↷' : 'Left ↶', cx0 + 14, ay + 42);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(match.aim.curl === 'right' ? 'handle turned in, bends right' : 'handle turned out, bends left', cx0 + 122, ay + 44);
  ctx.restore();
}

function drawMessage(ctx, match, time) {
  const x = 548;
  const y = 560;
  const w = 688;
  const h = 48;
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(9, 24, 38, 0.92)';
  ctx.fill();
  const tone = match.messageTone === 'good' ? PALETTE.green : match.messageTone === 'warn' ? PALETTE.warning : PALETTE.gold;
  roundRect(ctx, x, y, 5, h, 3);
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#e6f0f8';
  const text = match.message || '';
  // Keep the banner to two lines at most.
  const words = text.split(' ');
  let line = '';
  const lines = [];
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 36 && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length <= 1) {
    ctx.fillText(lines[0] ?? '', x + 18, y + h / 2);
  } else {
    ctx.font = `600 13.5px ${FONT}`;
    ctx.fillText(lines[0], x + 18, y + 16);
    ctx.fillText(lines[1], x + 18, y + 34);
  }
  ctx.restore();
}

function drawControls(ctx) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 12.5px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('← →  Aim      ↑ ↓  Weight      Z / X  Curl      Enter / Space / Click  Release', 548, 636);
  ctx.fillStyle = 'rgba(143, 166, 184, 0.8)';
  ctx.fillText('Hold Space or the mouse button to sweep the stone   ·   M  Mute', 548, 660);
  ctx.font = `500 10.5px ${FONT}`;
  ctx.fillStyle = 'rgba(120, 150, 172, 0.75)';
  ctx.textAlign = 'right';
  ctx.fillText('Rink 2 · Ice crew: Polar Kettle Coffee', 1236, 684);
  ctx.restore();
}

/** The right-hand scoreboard panel. */
export function renderPanel(ctx, match, time) {
  const P = LAYOUT.panel;
  ctx.save();
  // Wooden frame.
  roundRect(ctx, P.x0 - 10, P.y0 - 10, P.x1 - P.x0 + 20, P.y1 - P.y0 + 20, 18);
  const wood = ctx.createLinearGradient(P.x0, P.y0, P.x1, P.y1);
  wood.addColorStop(0, '#6d4a2c');
  wood.addColorStop(1, '#3e2917');
  ctx.fillStyle = wood;
  ctx.fill();
  // Inner panel.
  roundRect(ctx, P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0, 12);
  const panel = ctx.createLinearGradient(0, P.y0, 0, P.y1);
  panel.addColorStop(0, '#122a3f');
  panel.addColorStop(0.5, '#0e2234');
  panel.addColorStop(1, '#0a1928');
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 150, 190, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  drawHeader(ctx);
  drawEndTable(ctx, match, { x: 548, y: 108, width: 688 });
  drawStatus(ctx, match);
  drawMeter(ctx, match);
  drawAimCurl(ctx, match);
  drawMessage(ctx, match, time);
  drawControls(ctx);
}

function dimScreen(ctx, alpha) {
  ctx.save();
  ctx.fillStyle = `rgba(4, 12, 22, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

function pulse(time) {
  return 0.62 + 0.38 * Math.sin(time * 3.2);
}

/** The title card over the rink: who is playing, what the game is, and how to throw a stone. */
export function renderTitle(ctx, match, time) {
  dimScreen(ctx, 0.74);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  spacedAt(ctx, 'NORTHLIGHT CURLING CLUB PRESENTS', VIEW.width / 2, 118, 3);

  ctx.save();
  ctx.shadowColor = 'rgba(111, 183, 255, 0.55)';
  ctx.shadowBlur = 28;
  ctx.font = `900 78px ${FONT}`;
  ctx.fillStyle = '#f3f8fc';
  ctx.fillText('NORTHLIGHT CURLING', VIEW.width / 2, 196);
  ctx.restore();

  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  spacedAt(ctx, 'THE MIDNIGHT BONSPIEL · FINAL', VIEW.width / 2, 254, 2.4);

  ctx.font = `500 17px ${FONT}`;
  ctx.fillStyle = '#c6d9e8';
  ctx.fillText('Four ends · eight stones each · the hammer on the line · the house is at the top of the sheet', VIEW.width / 2, 296);

  // Team cards.
  const cards = [
    { team: 'red', x: 322, title: 'FROSTBAY FOXES', sub: 'You · hold the opening hammer' },
    { team: 'gold', x: 650, title: 'AURORA OWLS', sub: 'House team · they sweep to plan' },
  ];
  for (const card of cards) {
    roundRect(ctx, card.x, 352, 308, 92, 16);
    ctx.fillStyle = 'rgba(18, 40, 60, 0.92)';
    ctx.fill();
    ctx.strokeStyle = card.team === 'red' ? 'rgba(216, 56, 44, 0.7)' : 'rgba(242, 178, 28, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawStone(ctx, { id: `title-${card.team}`, team: card.team }, { screen: { x: card.x + 48, y: 398 }, scale: 2.1 });
    ctx.textAlign = 'left';
    ctx.font = `800 21px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(card.title, card.x + 88, 384);
    ctx.font = `500 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(card.sub, card.x + 88, 410);
  }

  // How to play.
  ctx.textAlign = 'center';
  roundRect(ctx, 322, 470, 636, 104, 16);
  ctx.fillStyle = 'rgba(12, 28, 44, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 140, 180, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  spacedAt(ctx, 'HOW TO THROW A STONE', VIEW.width / 2, 492, 2);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#dbe9f4';
  ctx.fillText('← →  aim      ↑ ↓  weight      Z / X  curl      Enter / Space / click  release', VIEW.width / 2, 522);
  ctx.fillText('then hold Space or the mouse button to sweep — sweeping carries the stone and straightens the line', VIEW.width / 2, 548);

  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = `rgba(255, 255, 255, ${pulse(time)})`;
  ctx.fillText('Press Enter or click to begin the bonspiel', VIEW.width / 2, 622);
  ctx.restore();
}

function spacedAt(ctx, text, centerX, y, spacing) {
  let total = 0;
  for (const ch of text) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  let cursor = centerX - total / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
}

/** The card between ends: what was scored, who is counting, and who has the hammer next. */
export function renderEndCard(ctx, match, time) {
  const card = match.card;
  if (!card) return;
  dimScreen(ctx, 0.62);
  ctx.save();
  const x = 340;
  const y = 104;
  const w = 600;
  const h = 512;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fillStyle = 'rgba(13, 32, 50, 0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 178, 28, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 15px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  spacedAt(ctx, `END ${card.end} COMPLETE`, VIEW.width / 2, y + 44, 3);

  if (card.team) {
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = TEAMS[card.team].handle;
    ctx.fillText(`${TEAMS[card.team].name}`, VIEW.width / 2, y + 104);
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`score ${card.count}`, VIEW.width / 2, y + 146);
  } else {
    ctx.font = `900 40px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Blank end', VIEW.width / 2, y + 112);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`the hammer stays with the ${TEAMS[card.hammer].short}`, VIEW.width / 2, y + 150);
  }

  // Counting stones.
  if (card.lie && card.lie.length > 0) {
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = '#b9d1e2';
    const parts = card.lie.slice(0, 4).map((row) => `${TEAMS[row.team].short} · ${row.ring}`);
    ctx.fillText(`Counting: ${parts.join('   ·   ')}`, VIEW.width / 2, y + 188);
  }

  drawEndTable(ctx, match, { x: x + 40, y: y + 214, width: w - 80 }, { rowH: 46, headerH: 22, labelW: 130, totalW: 96, nameFont: 17, subFont: 9.5, scoreFont: 19, totalFont: 24, chip: 9, badge: 7, headerFont: 10.5 });

  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  const hammerLine = card.blank
    ? `Hammer stays: ${TEAMS[card.hammerNext].name}`
    : `Hammer passes to ${TEAMS[card.hammerNext].name}`;
  ctx.fillText(hammerLine, VIEW.width / 2, y + 410);

  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = `rgba(255, 255, 255, ${pulse(time)})`;
  ctx.fillText(`Press Enter or click for End ${card.end + 1}`, VIEW.width / 2, y + 468);
  ctx.restore();
}

/** The champion's card after the last end: the winner and the full end-by-end card. */
export function renderChampion(ctx, match, time) {
  const card = match.card;
  dimScreen(ctx, 0.68);
  ctx.save();
  const x = 320;
  const y = 88;
  const w = 640;
  const h = 548;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fillStyle = 'rgba(13, 32, 50, 0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242, 178, 28, 0.8)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 15px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  spacedAt(ctx, 'THE MIDNIGHT BONSPIEL · CHAMPIONS', VIEW.width / 2, y + 42, 3);

  if (match.winner) {
    ctx.font = `900 52px ${FONT}`;
    ctx.fillStyle = TEAMS[match.winner].handle;
    ctx.fillText(TEAMS[match.winner].name.toUpperCase(), VIEW.width / 2, y + 108);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`take the bonspiel, ${match.score.red}–${match.score.gold}`, VIEW.width / 2, y + 158);
  } else {
    ctx.font = `900 46px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('A TIED BONSPIEL', VIEW.width / 2, y + 112);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(`${match.score.red}–${match.score.gold}`, VIEW.width / 2, y + 158);
  }

  drawEndTable(ctx, match, { x: x + 40, y: y + 196, width: w - 80 }, { rowH: 54, headerH: 24, labelW: 140, totalW: 104, nameFont: 19, subFont: 10, scoreFont: 22, totalFont: 28, chip: 10, badge: 7.5, headerFont: 11.5 });

  if (card && card.lie && card.lie.length > 0) {
    ctx.font = `600 13.5px ${FONT}`;
    ctx.fillStyle = '#b9d1e2';
    const parts = card.lie.slice(0, 4).map((row) => `${TEAMS[row.team].short} · ${row.ring}`);
    ctx.fillText(`Last end counting: ${parts.join('   ·   ')}`, VIEW.width / 2, y + 414);
  }

  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Four ends · eight stones an end · the house team swept to its own plan', VIEW.width / 2, y + 446);

  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = `rgba(255, 255, 255, ${pulse(time)})`;
  ctx.fillText('Press Enter or click for a rematch', VIEW.width / 2, y + 500);
  ctx.restore();
}

export { wrapText };
