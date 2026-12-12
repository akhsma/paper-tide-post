// Boot and the one loop for PAPER TIDE POST. Screens: title (maze visible behind it),
// play, paused, help, level-complete, victory. ?seed=N shifts every maze seed;
// ?shot=cover|gates|map|victory|title stages a deterministic scene for screenshots.
import { BEST_KEY, LEVELS, STEP } from './config.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_WAIT, createInput,
} from './input.js';
import {
  SCREEN_HELP, SCREEN_LEVEL_DONE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY,
  buttonsFor, cellAtPoint, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_BELL, EVENT_BUMP, EVENT_LETTER, EVENT_LEVEL_DONE, EVENT_LOCKED, EVENT_RUN_DONE,
  EVENT_STEP, createGame,
} from './world.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seedOffset = Number.isInteger(seedParam) ? seedParam : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(seedOffset);
const renderer = createRenderer(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let helpReturn = SCREEN_TITLE;
let best = null;
try { best = window.localStorage.getItem(BEST_KEY); } catch { best = null; }

function announce(message) {
  status.textContent = message;
}

function saveBest(grade) {
  const order = ['S', 'A', 'B', 'C'];
  if (!best || order.indexOf(grade) < order.indexOf(best)) {
    best = grade;
    try { window.localStorage.setItem(BEST_KEY, grade); } catch { /* storage may be off */ }
  }
}

function startRunAt(levelIndex) {
  game.startRun();
  if (levelIndex > 0) game.startLevel(levelIndex);
  screen = SCREEN_PLAY;
  announce(`Level ${levelIndex + 1}: ${LEVELS[levelIndex].name}. Collect ${LEVELS[levelIndex].letters} letters, then reach the exit postbox.`);
}

function handleButton(id) {
  audio.unlock();
  audio.click();
  if (id === 'start') startRunAt(0);
  else if (id.startsWith('level-')) {
    const index = Number(id.slice(6));
    if (index < game.unlocked) startRunAt(index);
  } else if (id === 'help') { helpReturn = screen; screen = SCREEN_HELP; }
  else if (id === 'close-help') screen = helpReturn;
  else if (id === 'pause') screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
  else if (id === 'restart') { game.startLevel(game.levelIndex); screen = SCREEN_PLAY; }
  else if (id === 'mute') audio.toggleMute();
  else if (id === 'next') { game.startLevel(game.levelIndex + 1); screen = SCREEN_PLAY; }
  else if (id === 'again') startRunAt(0);
}

function onPointer(x, y) {
  audio.unlock();
  for (const button of buttonsFor(screen, game, audio.muted)) {
    if (!button.disabled && x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
      handleButton(button.id);
      return;
    }
  }
  if (screen === SCREEN_PLAY) {
    const cell = cellAtPoint(game.maze, x, y);
    if (cell && game.walkTo(cell.x, cell.y)) audio.click();
  }
}

const input = createInput(canvas, onPointer);

function handleActions() {
  const actions = input.takeActions();
  if (!actions) return;
  audio.unlock();
  if (actions & ACTION_MUTE) audio.toggleMute();
  if (actions & ACTION_HELP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
    helpReturn = screen;
    screen = SCREEN_HELP;
    return;
  }
  if (screen === SCREEN_HELP && (actions & (ACTION_CONFIRM | ACTION_PAUSE))) {
    screen = helpReturn;
    return;
  }
  if (actions & ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); return; }
    if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); return; }
  }
  if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
    game.startLevel(game.levelIndex);
    screen = SCREEN_PLAY;
    return;
  }
  if (actions & ACTION_CONFIRM) {
    if (screen === SCREEN_TITLE) { startRunAt(0); return; }
    if (screen === SCREEN_LEVEL_DONE) { game.startLevel(game.levelIndex + 1); screen = SCREEN_PLAY; return; }
    if (screen === SCREEN_VICTORY) { startRunAt(0); return; }
    if (screen === SCREEN_PLAY && actions & ACTION_WAIT) game.wait();
  }
}

function reactToEvents(events) {
  if (events & EVENT_RUN_DONE) {
    audio.victory();
    saveBest(game.finalGrade);
    screen = SCREEN_VICTORY;
    announce(`All post delivered! Final grade ${game.finalGrade}.`);
  } else if (events & EVENT_LEVEL_DONE) {
    audio.levelDone();
    screen = SCREEN_LEVEL_DONE;
    announce(`Delivery complete. Grade ${game.levelResults[game.levelIndex].grade}.`);
  } else if (events & EVENT_BUMP) {
    audio.bump();
    announce('Heron bump! Back to the checkpoint, plus five seconds.');
  } else if (events & EVENT_LETTER) {
    audio.letter();
    announce(game.message);
  } else if (events & EVENT_LOCKED) {
    audio.locked();
    announce(game.message);
  } else if (events & EVENT_BELL) {
    audio.bell();
  } else if (events & EVENT_STEP) {
    audio.step();
  }
}

function runShot(name) {
  screen = stageShot(name, game);
  if (screen === SCREEN_VICTORY) saveBest(game.finalGrade);
  let painted = 0;
  function paint() {
    renderer.draw(game, screen, { muted: false, best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        reactToEvents(game.update(STEP, input.direction()));
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(game, screen, { muted: audio.muted, best });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  });
  announce('Paper Tide Post. Press Space or click Start Delivery.');
  requestAnimationFrame(frame);
}

// Exposed for play-testing tools; harmless in normal play.
window.__paperTidePost = { game, get screen() { return screen; } };

if (shot) runShot(shot);
else runGame();
