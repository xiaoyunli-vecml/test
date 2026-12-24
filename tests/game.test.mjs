import test from 'node:test';
import assert from 'node:assert/strict';

import { Tetris, createBag, LINE_SCORES, LOCK_DELAY } from '../js/game.js';
import { COLS, ROWS, TYPES, PIECES } from '../js/pieces.js';

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function newGame(seed = 42) {
  const game = new Tetris({ rng: seededRandom(seed) });
  game.start();
  game.drainEvents();
  return game;
}

/** Fill a row except for the given columns. */
function prefillRow(game, row, keepOpenColumns) {
  for (let x = 0; x < COLS; x += 1) {
    if (!keepOpenColumns.includes(x)) game.board[row][x] = 'T';
  }
}

/* ---------------------------------------------------------------------- */
/* Pieces + 7-bag                                                          */
/* ---------------------------------------------------------------------- */

test('every tetromino has 4 rotation states with 4 cells', () => {
  for (const type of TYPES) {
    assert.equal(PIECES[type].states.length, 4, `${type} states`);
    for (const cells of PIECES[type].states) {
      assert.equal(cells.length, 4, `${type} cell count`);
    }
  }
});

test('createBag returns a shuffled permutation of the 7 types', () => {
  const bag = createBag(seededRandom(7));
  assert.deepEqual([...bag].sort(), [...TYPES].sort());
});

test('a fresh game draws from one 7-bag without repeats', () => {
  const game = new Tetris({ rng: seededRandom(1) });
  const drawn = new Set([game.active.type, ...game.queue, ...game.bag]);
  assert.equal(drawn.size, 7, 'active + queue + remaining bag must cover all 7 types once');
});

/* ---------------------------------------------------------------------- */
/* Spawning + movement                                                     */
/* ---------------------------------------------------------------------- */

test('pieces spawn horizontally centred at the top', () => {
  const game = newGame();
  const cases = [
    ['I', 3, -1],
    ['O', 4, 0],
    ['T', 3, 0],
    ['J', 3, 0],
  ];
  for (const [type, x, y] of cases) {
    game.spawn(type);
    assert.equal(game.active.x, x, `${type} spawn x`);
    assert.equal(game.active.y, y, `${type} spawn y`);
    assert.equal(game.collides(type, 0, x, y), false, `${type} spawn is free`);
  }
});

test('move() stops at the left wall', () => {
  const game = newGame();
  game.spawn('O'); // x = 4
  for (let i = 0; i < 10; i += 1) game.move(-1);
  assert.equal(game.active.x, 0);
  assert.equal(game.move(-1), false);
});

test('move() stops at the right wall', () => {
  const game = newGame();
  game.spawn('O'); // occupies columns 4 and 5
  for (let i = 0; i < 10; i += 1) game.move(1);
  assert.equal(game.active.x, COLS - 2);
  assert.equal(game.move(1), false);
});

test('rotation uses wall kicks when the natural rotation collides', () => {
  const game = newGame();
  // Vertical I pushed against the left wall: its cells sit in column 1.
  game.active = { type: 'I', rot: 1, x: -1, y: 5 };
  assert.equal(game.collides('I', 1, -1, 5), false);

  const rotated = game.rotate(1); // 1 -> 2, needs a kick to fit
  assert.equal(rotated, true);
  assert.equal(game.active.rot, 2);
  assert.equal(game.collides('I', 2, game.active.x, game.active.y), false);

  for (const [bx] of game.cells()) {
    assert.ok(bx >= 0 && bx < COLS, `cell ${bx} inside the board`);
  }
});

test('the O piece does not shift when rotated', () => {
  const game = newGame();
  game.spawn('O');
  const { x, y } = game.active;
  game.rotate(1);
  assert.equal(game.active.x, x);
  assert.equal(game.active.y, y);
});

/* ---------------------------------------------------------------------- */
/* Dropping, locking, scoring                                              */
/* ---------------------------------------------------------------------- */

test('ghostY points at the landing row', () => {
  const game = newGame();
  game.spawn('O');
  assert.equal(game.ghostY(), ROWS - 2);
});

test('hardDrop lands the piece, scores 2 points per cell and spawns the next one', () => {
  const game = newGame();
  game.spawn('O');
  const nextType = game.queue[0];

  const distance = game.hardDrop();
  assert.equal(distance, ROWS - 2);
  assert.equal(game.score, distance * 2);
  assert.equal(game.board[ROWS - 1][4], 'O');
  assert.equal(game.board[ROWS - 1][5], 'O');
  assert.equal(game.active.type, nextType, 'next piece is now active');
  assert.equal(game.lines, 0);
});

test('completing a row clears it and scores a single line', () => {
  const game = newGame();
  game.spawn('O');
  prefillRow(game, ROWS - 1, [4, 5]);

  game.hardDrop();

  assert.equal(game.lines, 1);
  assert.equal(game.score, (ROWS - 2) * 2 + LINE_SCORES[1]);
  // The two O cells that were on row ROWS-2 fell to the bottom row.
  assert.equal(game.board[ROWS - 1][4], 'O');
  assert.equal(game.board[ROWS - 1][5], 'O');
  assert.equal(game.board[ROWS - 2][4], null);
});

test('back-to-back clears build a combo bonus', () => {
  const game = newGame();
  game.spawn('O');
  prefillRow(game, ROWS - 1, [4, 5]);
  game.hardDrop(); // single: 100 + drop points

  const scoreAfterFirst = game.score;
  assert.equal(game.lines, 1);

  // Row ROWS-1 now holds the two O cells at columns 4 and 5.
  prefillRow(game, ROWS - 1, [4, 5]);
  game.spawn('O');
  const distance = game.hardDrop(); // 17 rows → 34 points

  assert.equal(game.lines, 2);
  assert.equal(game.score - scoreAfterFirst, distance * 2 + LINE_SCORES[1] + 50);
});

test('clearing 4 lines at once uses the tetris score', () => {
  const game = newGame();
  // Four nearly full rows waiting for a vertical I in column 0.
  for (let row = ROWS - 4; row < ROWS; row += 1) prefillRow(game, row, [0]);
  game.active = { type: 'I', rot: 1, x: -2, y: 0 }; // vertical I in column 0
  // Shift it so its cells occupy column 0 (state 1 uses local column 2).
  assert.equal(game.collides('I', 1, -2, 0), false);

  while (!game.collides('I', 1, game.active.x, game.active.y + 1)) game.active.y += 1;
  game.lock();

  assert.equal(game.lines, 4);
  assert.ok(game.score >= LINE_SCORES[4], `expected a tetris score, got ${game.score}`);
});

test('10 cleared lines raise the level', () => {
  const game = newGame();
  game.lines = 9;
  game.spawn('O');
  prefillRow(game, ROWS - 1, [4, 5]);
  game.hardDrop();

  assert.equal(game.lines, 10);
  assert.equal(game.level, 2);
  assert.ok(game.drainEvents().some((e) => e.type === 'levelup'));
});

test('soft drop scores 1 point per cell', () => {
  const game = newGame();
  game.spawn('O');
  const y0 = game.active.y;
  assert.equal(game.softDrop(), true);
  assert.equal(game.active.y, y0 + 1);
  assert.equal(game.score, 1);
});

/* ---------------------------------------------------------------------- */
/* Hold                                                                    */
/* ---------------------------------------------------------------------- */

test('hold swaps the active piece once per drop', () => {
  const game = newGame();
  const first = game.active.type;
  const upcoming = game.queue[0];

  assert.equal(game.holdPiece(), true);
  assert.equal(game.hold, first);
  assert.equal(game.active.type, upcoming);
  assert.equal(game.canHold, false);

  assert.equal(game.holdPiece(), false, 'cannot hold twice before locking');

  game.hardDrop();
  assert.equal(game.canHold, true);

  const current = game.active.type;
  assert.equal(game.holdPiece(), true);
  assert.equal(game.active.type, first);
  assert.equal(game.hold, current);
});

/* ---------------------------------------------------------------------- */
/* Gravity, lock delay, pause, game over                                   */
/* ---------------------------------------------------------------------- */

test('gravity moves the piece down after one drop interval', () => {
  const game = newGame();
  game.spawn('O');
  const y0 = game.active.y;
  const interval = game.dropInterval();

  game.update(interval * 0.5);
  assert.equal(game.active.y, y0, 'no movement before the interval elapses');

  game.update(interval * 0.6);
  assert.equal(game.active.y, y0 + 1);
});

test('a grounded piece locks after the lock delay', () => {
  const game = newGame();
  game.active = { type: 'O', rot: 0, x: 4, y: ROWS - 2 };

  game.update(LOCK_DELAY * 0.6);
  assert.equal(game.board[ROWS - 1][4], null, 'not locked yet');

  game.update(LOCK_DELAY * 0.6);
  assert.equal(game.board[ROWS - 1][4], 'O', 'locked after the delay');
});

test('pausing freezes the game and resuming continues it', () => {
  const game = newGame();
  game.spawn('O');
  const y0 = game.active.y;

  assert.equal(game.pause(), true);
  game.update(10);
  assert.equal(game.status, 'paused');
  assert.equal(game.active.y, y0);

  assert.equal(game.resume(), true);
  assert.equal(game.status, 'playing');
  game.update(game.dropInterval() + 0.01);
  assert.ok(game.active.y > y0);
});

test('spawning into an occupied cell ends the game', () => {
  const game = newGame();
  // O spawns at (4,0) and covers rows 0-1, columns 4-5.
  game.board[0][4] = 'T';
  game.board[0][5] = 'T';
  game.board[1][4] = 'T';
  game.board[1][5] = 'T';

  game.drainEvents();
  game.spawn('O');

  assert.equal(game.status, 'over');
  assert.ok(game.drainEvents().some((e) => e.type === 'gameover'));
});
