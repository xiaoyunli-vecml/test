/**
 * Core Tetris rules, independent from the DOM.
 *
 * The class keeps the whole game state and exposes small, testable
 * operations (move / rotate / softDrop / hardDrop / holdPiece / update).
 * Things worth reacting to in the UI (line clear, level up, game over …)
 * are queued in `events` and read with `drainEvents()`.
 */

import { COLS, ROWS, TYPES, PIECES, getKicks } from './pieces.js';

export const LOCK_DELAY = 0.5; // seconds a grounded piece may still slide
export const MAX_LOCK_RESETS = 15;
export const LINE_SCORES = [0, 100, 300, 500, 800];

const QUEUE_SIZE = 5;

/** Shuffled 7-bag of all tetromino types. */
export function createBag(rng = Math.random) {
  const bag = TYPES.slice();
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export class Tetris {
  constructor({ rng = Math.random } = {}) {
    this.rng = rng;
    this.reset();
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  /** Back to the start screen state (status: 'ready'). */
  reset() {
    this.board = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
    this.bag = createBag(this.rng);
    this.queue = [];
    this.refillQueue();

    this.active = null;
    this.hold = null;
    this.canHold = true;

    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = -1;

    this.status = 'ready'; // 'ready' | 'playing' | 'paused' | 'over'

    this.gravityAcc = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.elapsed = 0;

    this.events = [];
    this.spawn();
  }

  start() {
    this.reset();
    this.status = 'playing';
    this.events.push({ type: 'start' });
  }

  pause() {
    if (this.status !== 'playing') return false;
    this.status = 'paused';
    this.events.push({ type: 'pause' });
    return true;
  }

  resume() {
    if (this.status !== 'paused') return false;
    this.status = 'playing';
    this.lockTimer = 0;
    this.events.push({ type: 'resume' });
    return true;
  }

  togglePause() {
    if (this.status === 'playing') return this.pause();
    if (this.status === 'paused') return this.resume();
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Piece queue / spawning                                              */
  /* ------------------------------------------------------------------ */

  refillQueue() {
    while (this.queue.length < QUEUE_SIZE) {
      if (this.bag.length === 0) this.bag = createBag(this.rng);
      this.queue.push(this.bag.pop());
    }
  }

  /** Spawn `type` (or the next from the queue) at the top centre. */
  spawn(type = null) {
    this.refillQueue();
    const nextType = type ?? this.queue.shift();
    const piece = PIECES[nextType];
    const cells = piece.states[0];
    const topmost = Math.min(...cells.map(([, cy]) => cy));

    const x = Math.floor((COLS - piece.size) / 2);
    const y = topmost > 0 ? -topmost : 0;

    this.active = { type: nextType, rot: 0, x, y };
    this.gravityAcc = 0;
    this.lockTimer = 0;
    this.lockResets = 0;

    if (this.collides(nextType, 0, x, y)) this.gameOver();
  }

  gameOver() {
    this.status = 'over';
    this.events.push({ type: 'gameover' });
  }

  /* ------------------------------------------------------------------ */
  /* Geometry helpers                                                    */
  /* ------------------------------------------------------------------ */

  /** Absolute board cells of the active piece (or a given piece state). */
  cells(piece = this.active) {
    return PIECES[piece.type].states[piece.rot].map(([cx, cy]) => [
      piece.x + cx,
      piece.y + cy,
    ]);
  }

  /** Would a piece of `type` at rotation `rot` and position (x, y) overlap? */
  collides(type, rot, x, y) {
    for (const [cx, cy] of PIECES[type].states[rot]) {
      const bx = x + cx;
      const by = y + cy;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && this.board[by][bx] !== null) return true;
    }
    return false;
  }

  canFall() {
    if (!this.active) return false;
    const { type, rot, x, y } = this.active;
    return !this.collides(type, rot, x, y + 1);
  }

  /** Row index the active piece would land on if dropped straight down. */
  ghostY() {
    if (!this.active) return 0;
    const { type, rot, x } = this.active;
    let y = this.active.y;
    while (!this.collides(type, rot, x, y + 1)) y += 1;
    return y;
  }

  /** Restart the lock countdown when a grounded piece is moved or turned. */
  touchGround() {
    if (!this.canFall() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Player actions                                                      */
  /* ------------------------------------------------------------------ */

  move(dx) {
    if (this.status !== 'playing' || !this.active) return false;
    const { type, rot, x, y } = this.active;
    if (this.collides(type, rot, x + dx, y)) return false;
    this.active.x += dx;
    this.touchGround();
    return true;
  }

  /** Rotate clockwise (dir = 1) or counter-clockwise (dir = -1), with wall kicks. */
  rotate(dir = 1) {
    if (this.status !== 'playing' || !this.active) return false;
    const { type, rot, x, y } = this.active;
    const to = (rot + (dir > 0 ? 1 : 3)) % 4;

    for (const [kx, ky] of getKicks(type, rot, to)) {
      const nx = x + kx;
      const ny = y - ky; // SRS tables use +y up; the board uses +y down
      if (!this.collides(type, to, nx, ny)) {
        this.active.rot = to;
        this.active.x = nx;
        this.active.y = ny;
        this.touchGround();
        return true;
      }
    }
    return false;
  }

  /** One step down, scoring 1 point. Returns false when blocked. */
  softDrop() {
    if (this.status !== 'playing' || !this.active) return false;
    const { type, rot, x, y } = this.active;
    if (this.collides(type, rot, x, y + 1)) return false;
    this.active.y += 1;
    this.score += 1;
    this.gravityAcc = 0;
    return true;
  }

  /** Drop to the bottom and lock immediately; 2 points per cell. */
  hardDrop() {
    if (this.status !== 'playing' || !this.active) return 0;
    let distance = 0;
    const { type, rot, x } = this.active;
    while (!this.collides(type, rot, x, this.active.y + 1)) {
      this.active.y += 1;
      distance += 1;
    }
    this.score += distance * 2;
    this.events.push({ type: 'harddrop', distance });
    this.lock();
    return distance;
  }

  /** Park the active piece (or swap with the parked one). Once per drop. */
  holdPiece() {
    if (this.status !== 'playing' || !this.active || !this.canHold) return false;
    const current = this.active.type;
    if (this.hold === null) {
      this.hold = current;
      this.spawn();
    } else {
      const parked = this.hold;
      this.hold = current;
      this.spawn(parked);
    }
    this.canHold = false;
    this.events.push({ type: 'hold' });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Locking, line clears, scoring                                       */
  /* ------------------------------------------------------------------ */

  lock() {
    for (const [bx, by] of this.cells()) {
      if (by >= 0) this.board[by][bx] = this.active.type;
    }
    this.canHold = true;

    const cleared = this.clearLines();
    if (cleared > 0) {
      this.combo += 1;
      const base = LINE_SCORES[cleared] * this.level;
      const comboBonus = this.combo > 0 ? 50 * this.combo * this.level : 0;
      this.score += base + comboBonus;
      this.lines += cleared;

      this.events.push({ type: 'clear', lines: cleared, points: base + comboBonus });

      const nextLevel = Math.floor(this.lines / 10) + 1;
      if (nextLevel > this.level) {
        this.level = nextLevel;
        this.events.push({ type: 'levelup', level: this.level });
      }
    } else {
      this.combo = -1;
    }

    this.events.push({ type: 'lock' });
    this.spawn();
  }

  /** Remove full rows (compacting downward) and return how many were cleared. */
  clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y -= 1) {
      if (this.board[y].every((cell) => cell !== null)) {
        this.board.splice(y, 1);
        this.board.unshift(new Array(COLS).fill(null));
        cleared += 1;
        y += 1; // the row above just slid into index y — check it again
      }
    }
    return cleared;
  }

  /** Seconds per gravity step at the current level (official guideline curve). */
  dropInterval() {
    const level = this.level;
    return Math.max(0.05, Math.pow(0.8 - (level - 1) * 0.007, level - 1));
  }

  /** Advance gravity and the lock delay by `dt` seconds. */
  update(dt) {
    if (this.status !== 'playing' || !this.active) return;
    this.elapsed += dt;
    this.gravityAcc += dt;

    const interval = this.dropInterval();
    while (this.gravityAcc >= interval) {
      this.gravityAcc -= interval;
      if (this.canFall()) this.active.y += 1;
      else break;
    }

    if (this.canFall()) {
      this.lockTimer = 0;
      this.lockResets = 0;
    } else {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) this.lock();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  drainEvents() {
    const drained = this.events;
    this.events = [];
    return drained;
  }
}
