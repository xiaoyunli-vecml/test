/**
 * Tetromino definitions and SRS rotation data.
 *
 * Board coordinates used everywhere in this project:
 *   x grows to the right (0 .. COLS-1)
 *   y grows downwards (0 .. ROWS-1)
 */

export const COLS = 10;
export const ROWS = 20;

export const TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

/** Rotation-0 shapes in their official SRS orientation. */
const BASE_MATRICES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

/** Fresh seaside palette, one colour per tetromino. */
export const COLORS = {
  I: '#35c6e0', // lagoon aqua
  J: '#4d80f0', // deep sea blue
  L: '#ff9d4d', // mango
  O: '#ffd23f', // sun yellow
  S: '#63cf8e', // palm green
  T: '#a97bf0', // hibiscus violet
  Z: '#ff6b6b', // coral
};

function rotateMatrixClockwise(matrix) {
  const n = matrix.length;
  return matrix.map((row, r) => row.map((_, c) => matrix[n - 1 - c][r]));
}

function matrixToCells(matrix) {
  const cells = [];
  matrix.forEach((row, y) =>
    row.forEach((value, x) => {
      if (value) cells.push([x, y]);
    })
  );
  return cells;
}

/**
 * PIECES[type] = {
 *   size:   matrix edge length (2, 3 or 4),
 *   states: 4 rotation states, each an array of [x, y] cell offsets (0 = spawn)
 * }
 */
export const PIECES = (() => {
  const pieces = {};
  for (const type of TYPES) {
    const cells = [];
    let matrix = BASE_MATRICES[type];
    for (let rotation = 0; rotation < 4; rotation += 1) {
      cells.push(matrixToCells(matrix));
      matrix = rotateMatrixClockwise(matrix);
    }
    pieces[type] = { size: BASE_MATRICES[type].length, states: cells };
  }
  return pieces;
})();

/*
 * Super Rotation System wall kicks.
 * Offsets are listed as [x, y] with +y pointing UP (as in the SRS tables);
 * game.js flips the sign when converting to board coordinates.
 */
const JLSTZ_KICKS = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const I_KICKS = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

/** Kick offsets to try when rotating `type` from `from` to `to` (rotation index). */
export function getKicks(type, from, to) {
  if (type === 'O') return [[0, 0]];
  const table = type === 'I' ? I_KICKS : JLSTZ_KICKS;
  return table[`${from}>${to}`] || [[0, 0]];
}
