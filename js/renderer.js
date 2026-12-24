/**
 * Canvas renderer: playfield, next queue and hold slot.
 * All drawing is done in CSS pixels; the device pixel ratio is applied
 * through the canvas transform so shapes stay crisp on retina screens.
 */

import { COLS, ROWS, PIECES, COLORS } from './pieces.js';

const FONT_STACK = '"Nunito", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export class Renderer {
  constructor({ board, next, hold }) {
    this.boardCanvas = board;
    this.nextCanvas = next;
    this.holdCanvas = hold;

    this.resize();
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(board);
    observer.observe(next);
    observer.observe(hold);
  }

  /** Match each canvas' backing store to its CSS box. */
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const canvas of [this.boardCanvas, this.nextCanvas, this.holdCanvas]) {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      const width = Math.round(w * dpr);
      const height = Math.round(h * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }
  }

  prepare(canvas) {
    const ctx = canvas.getContext('2d');
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }

  draw(game) {
    this.drawBoard(game);
    this.drawNext(game);
    this.drawHold(game);
  }

  /* ------------------------------------------------------------------ */

  drawBoard(game) {
    const canvas = this.boardCanvas;
    if (!canvas.clientWidth) return;
    const ctx = this.prepare(canvas);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cell = w / COLS;

    // Warm sand backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fffdf7');
    bg.addColorStop(1, '#fdf2de');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft grid
    ctx.strokeStyle = 'rgba(15, 86, 94, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x += 1) {
      ctx.beginPath();
      ctx.moveTo(Math.round(x * cell) + 0.5, 0);
      ctx.lineTo(Math.round(x * cell) + 0.5, h);
      ctx.stroke();
    }
    for (let y = 1; y < ROWS; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y * cell) + 0.5);
      ctx.lineTo(w, Math.round(y * cell) + 0.5);
      ctx.stroke();
    }

    // Settled blocks
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const type = game.board[y][x];
        if (type) this.drawBlock(ctx, x * cell, y * cell, cell, COLORS[type]);
      }
    }

    // Ghost + active piece (hidden behind the start / game-over overlays)
    const piece = game.active;
    if (piece && (game.status === 'playing' || game.status === 'paused')) {
      const ghostY = game.ghostY();
      if (ghostY !== piece.y) {
        for (const [cx, cy] of PIECES[piece.type].states[piece.rot]) {
          this.drawGhost(ctx, (piece.x + cx) * cell, (ghostY + cy) * cell, cell);
        }
      }
      for (const [cx, cy] of PIECES[piece.type].states[piece.rot]) {
        this.drawBlock(ctx, (piece.x + cx) * cell, (piece.y + cy) * cell, cell, COLORS[piece.type]);
      }
    }
  }

  drawBlock(ctx, x, y, size, color) {
    const pad = size * 0.055;
    const s = size - pad * 2;
    const bx = x + pad;
    const by = y + pad;
    const r = s * 0.26;

    roundRect(ctx, bx, by, s, s, r);
    ctx.fillStyle = color;
    ctx.fill();

    // light-from-top gloss
    const gloss = ctx.createLinearGradient(0, by, 0, by + s);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.06)');
    gloss.addColorStop(1, 'rgba(10, 50, 70, 0.16)');
    roundRect(ctx, bx, by, s, s, r);
    ctx.fillStyle = gloss;
    ctx.fill();

    // little highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    roundRect(ctx, bx + s * 0.17, by + s * 0.14, s * 0.3, s * 0.12, s * 0.06);
    ctx.fill();
  }

  drawGhost(ctx, x, y, size) {
    const pad = size * 0.055;
    const s = size - pad * 2;
    roundRect(ctx, x + pad, y + pad, s, s, s * 0.26);
    ctx.fillStyle = 'rgba(15, 86, 94, 0.09)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 86, 94, 0.32)';
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.stroke();
  }

  /* ------------------------------------------------------------------ */

  drawNext(game) {
    const canvas = this.nextCanvas;
    if (!canvas.clientWidth) return;
    const ctx = this.prepare(canvas);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const upcoming = game.queue.slice(0, 3);

    if (w >= h * 1.15) {
      // horizontal strip (compact layouts)
      const slot = w / 3;
      const cell = Math.min(slot / 4.6, h / 2.6);
      upcoming.forEach((type, i) => {
        this.drawMiniPiece(ctx, type, slot * i + slot / 2, h / 2, cell);
      });
    } else {
      // vertical column
      const slot = h / 3;
      const cell = Math.min(w / 4.6, slot / 2.6);
      upcoming.forEach((type, i) => {
        this.drawMiniPiece(ctx, type, w / 2, slot * i + slot / 2, cell);
      });
    }
  }

  drawHold(game) {
    const canvas = this.holdCanvas;
    if (!canvas.clientWidth) return;
    const ctx = this.prepare(canvas);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    if (game.hold) {
      const cell = Math.min(w / 4.6, h / 2.6);
      ctx.globalAlpha = game.canHold ? 1 : 0.35;
      this.drawMiniPiece(ctx, game.hold, w / 2, h / 2, cell);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(15, 86, 94, 0.3)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(Math.min(w, h) * 0.2)}px ${FONT_STACK}`;
      ctx.fillText('空', w / 2, h / 2);
    }
  }

  /** Draw a rotation-0 piece centred on (cx, cy). */
  drawMiniPiece(ctx, type, cx, cy, cell) {
    const cells = PIECES[type].states[0];
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const width = (maxX - minX + 1) * cell;
    const height = (maxY - minY + 1) * cell;
    const ox = cx - width / 2 - minX * cell;
    const oy = cy - height / 2 - minY * cell;

    for (const [x, y] of cells) {
      this.drawBlock(ctx, ox + x * cell, oy + y * cell, cell, COLORS[type]);
    }
  }
}
