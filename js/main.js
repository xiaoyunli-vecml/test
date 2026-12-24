/**
 * Entry point: connects the game state (game.js), the canvas renderer,
 * keyboard / touch input, sound and the DOM overlays.
 */

import { Tetris } from './game.js';
import { Renderer } from './renderer.js';
import { Sound } from './audio.js';

const STORAGE_KEY_HIGH = 'coconut-tide:high-score';

const DAS_DELAY = 0.17; // seconds before held left/right starts repeating
const ARR = 0.045; // seconds between auto-shift steps
const SOFT_DROP_REPEAT = 0.045;

const $ = (selector) => document.querySelector(selector);

const game = new Tetris();
const sound = new Sound();

const renderer = new Renderer({
  board: $('#board'),
  next: $('#next'),
  hold: $('#hold'),
});

/* ------------------------------------------------------------------ */
/* High score                                                          */
/* ------------------------------------------------------------------ */

function loadHighScore() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY_HIGH));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    localStorage.setItem(STORAGE_KEY_HIGH, String(value));
  } catch {
    /* storage unavailable — the score still shows for this session */
  }
}

let highScore = loadHighScore();
let highScoreAtStart = highScore;

/* ------------------------------------------------------------------ */
/* DOM references                                                      */
/* ------------------------------------------------------------------ */

const statEls = {
  score: [...document.querySelectorAll('[data-stat="score"]')],
  high: [...document.querySelectorAll('[data-stat="high"]')],
  level: [...document.querySelectorAll('[data-stat="level"]')],
  lines: [...document.querySelectorAll('[data-stat="lines"]')],
};

const screens = {
  start: $('#screen-start'),
  pause: $('#screen-pause'),
  over: $('#screen-over'),
};

const pauseBtn = $('#btn-pause');
const soundBtn = $('#btn-sound');
const helpDialog = $('#help-dialog');

const finalEls = {
  score: $('#final-score'),
  lines: $('#final-lines'),
  level: $('#final-level'),
  record: $('#record-badge'),
};

const numberFormat = new Intl.NumberFormat('en-US');

/* ------------------------------------------------------------------ */
/* HUD + overlays                                                      */
/* ------------------------------------------------------------------ */

function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

function updateHUD() {
  if (game.score > highScore) {
    highScore = game.score;
    saveHighScore(highScore);
  }
  const scoreText = numberFormat.format(game.score);
  const highText = numberFormat.format(highScore);
  const levelText = String(game.level);
  const linesText = String(game.lines);

  statEls.score.forEach((el) => setText(el, scoreText));
  statEls.high.forEach((el) => setText(el, highText));
  statEls.level.forEach((el) => setText(el, levelText));
  statEls.lines.forEach((el) => setText(el, linesText));
}

function syncScreens() {
  screens.start.hidden = game.status !== 'ready';
  screens.pause.hidden = game.status !== 'paused';
  screens.over.hidden = game.status !== 'over';

  pauseBtn.disabled = game.status !== 'playing' && game.status !== 'paused';
  setText(pauseBtn, game.status === 'paused' ? '继续' : '暂停');

  document.body.dataset.status = game.status;
}

/* ------------------------------------------------------------------ */
/* Game flow                                                           */
/* ------------------------------------------------------------------ */

function startGame() {
  sound.unlock();
  game.start();
  highScoreAtStart = highScore;
  clearInput();
  sound.play('start');
}

function showGameOverSummary() {
  const isRecord = game.score > highScoreAtStart && game.score > 0;
  finalEls.score.textContent = numberFormat.format(game.score);
  finalEls.lines.textContent = String(game.lines);
  finalEls.level.textContent = String(game.level);
  finalEls.record.hidden = !isRecord;
}

let hardDropped = false;

function handleEvents() {
  for (const event of game.drainEvents()) {
    switch (event.type) {
      case 'rotate':
        sound.play('rotate');
        break;
      case 'harddrop':
        hardDropped = true;
        sound.play('harddrop');
        break;
      case 'lock':
        // a hard drop already played its own sound
        if (hardDropped) hardDropped = false;
        else sound.play('lock');
        break;
      case 'hold':
        sound.play('hold');
        break;
      case 'clear':
        sound.play(event.lines >= 4 ? 'tetris' : 'clear');
        break;
      case 'levelup':
        sound.play('levelup');
        break;
      case 'gameover':
        showGameOverSummary();
        sound.play('gameover');
        break;
      default:
        break;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Input state + auto repeat                                           */
/* ------------------------------------------------------------------ */

const pressed = { left: false, right: false, down: false };
const repeat = { dir: 0, wait: 0 };
let softWait = 0;

function clearInput() {
  pressed.left = false;
  pressed.right = false;
  pressed.down = false;
  repeat.dir = 0;
  repeat.wait = 0;
  softWait = 0;
}

function autoShift(dt) {
  const dir = pressed.left && !pressed.right ? -1 : pressed.right && !pressed.left ? 1 : 0;
  if (dir === 0) {
    repeat.dir = 0;
    repeat.wait = 0;
    return;
  }
  if (repeat.dir !== dir) {
    repeat.dir = dir;
    repeat.wait = DAS_DELAY;
    return;
  }
  repeat.wait -= dt;
  if (repeat.wait <= 0) {
    game.move(dir);
    repeat.wait = ARR;
  }
}

function autoSoftDrop(dt) {
  if (!pressed.down) {
    softWait = 0;
    return;
  }
  softWait -= dt;
  if (softWait <= 0) {
    game.softDrop();
    softWait = SOFT_DROP_REPEAT;
  }
}

/* ------------------------------------------------------------------ */
/* Keyboard                                                            */
/* ------------------------------------------------------------------ */

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return;
  if (helpDialog.open) return;

  const key = event.key;

  // Pause / resume
  if (key === 'p' || key === 'P' || key === 'Escape') {
    if (game.status === 'playing' || game.status === 'paused') {
      togglePause();
      event.preventDefault();
    }
    return;
  }

  if (game.status !== 'playing') {
    if ((key === 'Enter' || key === ' ') && (game.status === 'ready' || game.status === 'over')) {
      startGame();
      event.preventDefault();
    }
    return;
  }

  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      event.preventDefault();
      if (event.repeat) return;
      pressed.left = true;
      game.move(-1);
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      event.preventDefault();
      if (event.repeat) return;
      pressed.right = true;
      game.move(1);
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      event.preventDefault();
      if (event.repeat) return;
      pressed.down = true;
      softWait = 0;
      game.softDrop();
      break;
    case 'ArrowUp':
    case 'x':
    case 'X':
      event.preventDefault();
      if (!event.repeat) game.rotate(1);
      break;
    case 'z':
    case 'Z':
      event.preventDefault();
      if (!event.repeat) game.rotate(-1);
      break;
    case ' ':
      event.preventDefault();
      if (!event.repeat) game.hardDrop();
      break;
    case 'c':
    case 'C':
    case 'Shift':
      if (!event.repeat) game.holdPiece();
      break;
    default:
      break;
  }
});

window.addEventListener('keyup', (event) => {
  switch (event.key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      pressed.left = false;
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      pressed.right = false;
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      pressed.down = false;
      break;
    default:
      break;
  }
});

window.addEventListener('blur', clearInput);

/* ------------------------------------------------------------------ */
/* Touch pad                                                           */
/* ------------------------------------------------------------------ */

const pad = $('.pad');

if (pad) {
  pad.addEventListener('pointerdown', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    event.preventDefault();

    if (game.status === 'ready' || game.status === 'over') {
      startGame();
      return;
    }
    if (game.status === 'paused') {
      game.resume();
      return;
    }
    if (game.status !== 'playing') return;

    switch (btn.dataset.action) {
      case 'left':
        pressed.left = true;
        game.move(-1);
        break;
      case 'right':
        pressed.right = true;
        game.move(1);
        break;
      case 'down':
        pressed.down = true;
        softWait = 0;
        game.softDrop();
        break;
      case 'rotate':
        game.rotate(1);
        break;
      case 'drop':
        game.hardDrop();
        break;
      case 'hold':
        game.holdPiece();
        break;
      default:
        break;
    }
  });

  const release = (event) => {
    const btn = event.target.closest?.('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'left') pressed.left = false;
    if (btn.dataset.action === 'right') pressed.right = false;
    if (btn.dataset.action === 'down') pressed.down = false;
  };

  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);
  pad.addEventListener('lostpointercapture', release);
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

function togglePause() {
  if (game.status === 'playing') {
    game.pause();
    clearInput();
  } else if (game.status === 'paused') {
    game.resume();
    sound.play('rotate');
  }
}

$('#btn-start').addEventListener('click', startGame);
$('#btn-resume').addEventListener('click', () => {
  game.resume();
  sound.play('rotate');
});
$('#btn-restart').addEventListener('click', startGame);
$('#btn-again').addEventListener('click', startGame);
$('#btn-home').addEventListener('click', () => {
  game.reset();
  clearInput();
});
pauseBtn.addEventListener('click', togglePause);

soundBtn.addEventListener('click', () => {
  const enabled = sound.toggle();
  soundBtn.setAttribute('aria-pressed', String(enabled));
  soundBtn.dataset.on = String(enabled);
  soundBtn.setAttribute('aria-label', enabled ? '关闭声音' : '打开声音');
  $('#icon-sound-on').hidden = !enabled;
  $('#icon-sound-off').hidden = enabled;
});

$('#btn-help').addEventListener('click', () => {
  if (game.status === 'playing') {
    game.pause();
    clearInput();
  }
  helpDialog.showModal();
});
$('#btn-close-help').addEventListener('click', () => helpDialog.close());
helpDialog.addEventListener('click', (event) => {
  // Clicking the backdrop closes the dialog
  if (event.target === helpDialog) helpDialog.close();
});

// Reflect the stored sound preference on the button
soundBtn.dataset.on = String(sound.enabled);
soundBtn.setAttribute('aria-pressed', String(sound.enabled));
$('#icon-sound-on').hidden = !sound.enabled;
$('#icon-sound-off').hidden = sound.enabled;

/* ------------------------------------------------------------------ */
/* Main loop                                                           */
/* ------------------------------------------------------------------ */

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (game.status === 'playing') {
    autoShift(dt);
    autoSoftDrop(dt);
    game.update(dt);
  }

  handleEvents();
  updateHUD();
  syncScreens();
  renderer.draw(game);

  requestAnimationFrame(frame);
}

syncScreens();
updateHUD();
requestAnimationFrame(frame);

// Handy for debugging from the console
window.__coconutTide = { game, sound };
