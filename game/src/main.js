// Boot and the one loop. Input is read every frame, the match advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one) and the renderer paints the sheet and the panel.
// ?seed=N fixes every cosmetic detail and the house team's shot noise. ?shot=cover|takeout|endcard|
// champion stages that screenshot scene, paints it twice and sets window.__shotReady.

import { VIEW, STEP, AIM, WEIGHT, LAYOUT } from './config.js';
import { createRandom } from './rng.js';
import {
  PHASE,
  createMatch,
  updateMatch,
  releaseShot,
  adjustAim,
  adjustWeight,
  setCurl,
  aimAtWorld,
  confirmAction,
} from './match.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { renderSheet } from './render-sheet.js';
import { toWorld } from './rink.js';
import { renderPanel, renderTitle, renderEndCard, renderChampion } from './render-hud.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const match = createMatch(createRandom(seed));

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round((rect.width || VIEW.width) * dpr));
  const height = Math.max(1, Math.round((rect.height || VIEW.height) * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}
window.addEventListener('resize', resize);
resize();

function draw(time) {
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  renderSheet(ctx, match, time);
  renderPanel(ctx, match, time);
  if (match.phase === PHASE.TITLE) renderTitle(ctx, match, time);
  else if (match.phase === PHASE.END_CARD) renderEndCard(ctx, match, time);
  else if (match.phase === PHASE.CHAMPION) renderChampion(ctx, match, time);
}

function runShot(name) {
  stageShot(name, match);
  let painted = 0;
  const frozenTime = 2.6;
  function paint() {
    resize();
    draw(frozenTime);
    painted += 1;
    if (painted < 2) {
      requestAnimationFrame(paint);
    } else {
      window.__shotInfo = JSON.stringify({
        shot: name,
        phase: match.phase,
        end: match.end,
        score: match.score,
        stones: match.stones.length,
        marks: match.trail.marks.length,
        sweepers: Boolean(match.sweepActive),
      });
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let last = performance.now();
  let accumulator = 0;
  let aimRepeatAt = 0;
  let weightRepeatAt = 0;
  let lastPointer = { x: -1, y: -1 };
  let lastPhase = match.phase;

  function handleEvents(events) {
    for (const event of events) {
      if (event.type === 'clack') audio.clack(event.power);
      else if (event.type === 'board') audio.board(event.power);
      else if (event.type === 'out') audio.board(0.7);
    }
  }

  function handleInput(now) {
    const pressed = input.takePressed();
    const clicks = input.takeClicks();
    const pointer = input.pointer;

    if (pressed.includes('KeyM')) audio.toggleMute();
    const confirm = pressed.includes('Enter') || pressed.includes('NumpadEnter') || pressed.includes('Space') || clicks.length > 0;
    const wake = pressed.length > 0 || clicks.length > 0 || pointer.down;
    if (wake) audio.unlock();

    if (match.phase === PHASE.TITLE || match.phase === PHASE.END_CARD || match.phase === PHASE.CHAMPION) {
      if (confirm) {
        audio.click();
        confirmAction(match);
      }
      return;
    }

    if (match.phase === PHASE.AIM && match.turnTeam === 'red') {
      // Held aim keys (with repeat) and weight keys.
      if (now >= aimRepeatAt) {
        let delta = 0;
        if (input.isDown('ArrowLeft')) delta -= AIM.stepDeg;
        if (input.isDown('ArrowRight')) delta += AIM.stepDeg;
        if (delta !== 0) {
          adjustAim(match, delta);
          aimRepeatAt = now + 65;
        }
      }
      if (now >= weightRepeatAt) {
        let delta = 0;
        if (input.isDown('ArrowUp')) delta += WEIGHT.step;
        if (input.isDown('ArrowDown')) delta -= WEIGHT.step;
        if (delta !== 0) {
          adjustWeight(match, delta);
          weightRepeatAt = now + 55;
        }
      }
      if (pressed.includes('KeyZ')) setCurl(match, 'left');
      if (pressed.includes('KeyX')) setCurl(match, 'right');

      // Mouse aiming: point at the sheet and the line follows the pointer.
      const onSheet =
        pointer.inside &&
        pointer.x >= LAYOUT.sheet.x0 &&
        pointer.x <= LAYOUT.sheet.x1 &&
        pointer.y >= LAYOUT.sheet.y0 &&
        pointer.y <= LAYOUT.sheet.y1;
      if (onSheet && (pointer.x !== lastPointer.x || pointer.y !== lastPointer.y)) {
        const world = toWorld(pointer.x, pointer.y);
        aimAtWorld(match, world.x, world.y);
      }
      lastPointer = { x: pointer.x, y: pointer.y };

      if (pressed.includes('Enter') || pressed.includes('NumpadEnter') || pressed.includes('Space') || clicks.length > 0) {
        if (releaseShot(match)) audio.release();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    handleInput(now);
    while (accumulator >= STEP) {
      const sweeping = input.isDown('Space') || input.isDown('KeyS') || input.pointer.down;
      const events = updateMatch(match, STEP, { sweeping });
      handleEvents(events);
      accumulator -= STEP;
    }
    if (match.phase !== lastPhase) {
      if (match.phase === PHASE.END_CARD) audio.chime(false);
      if (match.phase === PHASE.CHAMPION) audio.chime(true);
      if (match.phase === PHASE.AIM) status.textContent = `End ${match.end}. ${match.turnTeam === 'red' ? 'Your stone' : 'Aurora Owls to throw'}.`;
      if (match.phase === PHASE.END_CARD || match.phase === PHASE.CHAMPION) status.textContent = match.message;
      lastPhase = match.phase;
    }
    const stone = match.delivered;
    audio.setSlide(Boolean(stone && stone.state === 'moving' && match.phase === PHASE.SLIDE), stone ? Math.hypot(stone.vx, stone.vy) : 0);
    audio.setSweep(match.sweepActive);
    draw(now / 1000);
  }

  status.textContent = 'Northlight Curling. Press Enter or click to begin.';
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
