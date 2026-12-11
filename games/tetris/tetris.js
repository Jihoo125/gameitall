// Block Drop — classic falling-block puzzle: 7 tetrominoes, ghost, hold, next, levels.
const COLS = 10;
const ROWS = 20;
const CELL = 28;
const BOARD_X = 16;
const BOARD_Y = 0;
const W = 480;
const H = 560;
const BEST_KEY = "gameitall-tetris-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  lines: document.querySelector("[data-lines]"),
  level: document.querySelector("[data-level]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

const ctx = els.canvas.getContext("2d");

const SHAPES = {
  I: { m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], color: "#67e8f9" },
  J: { m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], color: "#60a5fa" },
  L: { m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]], color: "#fbbf24" },
  O: { m: [[1, 1], [1, 1]], color: "#f5d90a" },
  S: { m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], color: "#3ecf8e" },
  T: { m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], color: "#c084fc" },
  Z: { m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]], color: "#f87171" },
};
const TYPES = Object.keys(SHAPES);
const LINE_SCORES = [0, 100, 300, 500, 800];

const state = {
  running: false,
  paused: false,
  board: [],
  cur: null,
  queue: [],
  bag: [],
  hold: null,
  holdUsed: false,
  dropTimer: 0,
  keys: { down: false },
  score: 0,
  lines: 0,
  level: 1,
  flashRows: [],
  flashTimer: 0,
};

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }
function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* noop */ } }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.lines.textContent = String(state.lines);
  els.level.textContent = String(state.level);
  els.best.textContent = String(best);
}

function gravityInterval() {
  return Math.max(0.07, 0.8 * Math.pow(0.85, state.level - 1));
}

function refillBag() {
  const bag = [...TYPES];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  state.bag.push(...bag);
}

function nextType() {
  if (state.bag.length < 4) refillBag();
  return state.bag.shift();
}

function makePiece(type) {
  const m = SHAPES[type].m.map((row) => [...row]);
  return { type, m, x: Math.floor((COLS - m[0].length) / 2), y: 0 };
}

function collide(m, x, y) {
  for (let cy = 0; cy < m.length; cy += 1) {
    for (let cx = 0; cx < m[cy].length; cx += 1) {
      if (!m[cy][cx]) continue;
      const bx = x + cx;
      const by = y + cy;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && state.board[by][bx]) return true;
    }
  }
  return false;
}

function rotateMatrix(m, dir) {
  const n = m.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (dir > 0) out[y][x] = m[n - 1 - x][y];
      else out[y][x] = m[x][n - 1 - y];
    }
  }
  return out;
}

function spawn() {
  while (state.queue.length < 4) state.queue.push(nextType());
  const type = state.queue.shift();
  state.cur = makePiece(type);
  state.dropTimer = 0;
  if (collide(state.cur.m, state.cur.x, state.cur.y)) {
    gameOver();
  }
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  state.queue = [];
  state.bag = [];
  state.hold = null;
  state.holdUsed = false;
  state.score = 0;
  state.lines = 0;
  state.level = 1;
  state.flashRows = [];
  state.flashTimer = 0;
  spawn();
  els.overlay.hidden = true;
  setStatus("Stack and clear!");
  updateHud();
  updatePauseButton();
  sfx("click");
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function pauseGame() {
  if (!state.running || state.paused) return;
  state.paused = true;
  els.overlayKicker.textContent = "Paused";
  els.overlayTitle.textContent = "Paused";
  els.overlayText.textContent = "Press Resume or P to continue.";
  els.overlayStart.textContent = "Resume";
  els.overlay.hidden = false;
  setStatus("Paused.");
  updatePauseButton();
}

function resumeGame() {
  if (!state.paused) return;
  state.paused = false;
  els.overlay.hidden = true;
  setStatus("Keep stacking!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function gameOver() {
  state.running = false;
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = "Topped out";
  els.overlayText.textContent = `Score ${state.score} · Lines ${state.lines} · Level ${state.level} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("The stack reached the top.", "alert");
  updatePauseButton();
}

function clearLines() {
  const full = [];
  for (let y = 0; y < ROWS; y += 1) {
    if (state.board[y].every((v) => v)) full.push(y);
  }
  if (!full.length) return;
  state.board = state.board.filter((_, y) => !full.includes(y));
  while (state.board.length < ROWS) {
    state.board.unshift(Array(COLS).fill(0));
  }
  const gained = LINE_SCORES[full.length] * state.level;
  state.score += gained;
  state.lines += full.length;
  const newLevel = Math.floor(state.lines / 10) + 1;
  if (newLevel > state.level) {
    state.level = newLevel;
    setStatus(`Level ${state.level} — speed up!`, "good");
    sfx("win");
  } else {
    setStatus(`${full.length} line${full.length > 1 ? "s" : ""}! +${gained}.`, "good");
    sfx("score");
  }
  state.flashRows = full;
  state.flashTimer = 0.22;
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
}

function lockPiece() {
  const { m, x, y, type } = state.cur;
  let topOut = false;
  for (let cy = 0; cy < m.length; cy += 1) {
    for (let cx = 0; cx < m[cy].length; cx += 1) {
      if (!m[cy][cx]) continue;
      const by = y + cy;
      if (by < 0) { topOut = true; continue; }
      state.board[by][x + cx] = SHAPES[type].color;
    }
  }
  sfx("hit");
  if (topOut) { gameOver(); return; }
  clearLines();
  state.holdUsed = false;
  spawn();
}

function move(dx) {
  if (!state.running || state.paused || !state.cur) return;
  const p = state.cur;
  if (!collide(p.m, p.x + dx, p.y)) {
    p.x += dx;
    sfx("move");
  }
}

function rotate(dir) {
  if (!state.running || state.paused || !state.cur) return;
  const p = state.cur;
  if (p.type === "O") return;
  const rotated = rotateMatrix(p.m, dir);
  const kicks = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];
  for (const [kx, ky] of kicks) {
    if (!collide(rotated, p.x + kx, p.y + ky)) {
      p.m = rotated;
      p.x += kx;
      p.y += ky;
      sfx("flip");
      return;
    }
  }
}

function softDrop() {
  if (!state.running || state.paused || !state.cur) return;
  const p = state.cur;
  if (!collide(p.m, p.x, p.y + 1)) {
    p.y += 1;
    state.score += 1;
    state.dropTimer = 0;
    updateHud();
  }
}

function hardDrop() {
  if (!state.running || state.paused || !state.cur) return;
  const p = state.cur;
  let cells = 0;
  while (!collide(p.m, p.x, p.y + 1)) { p.y += 1; cells += 1; }
  state.score += cells * 2;
  updateHud();
  sfx("whoosh");
  lockPiece();
}

function holdPiece() {
  if (!state.running || state.paused || !state.cur || state.holdUsed) return;
  const currentType = state.cur.type;
  if (state.hold) {
    const swapped = state.hold;
    state.hold = currentType;
    state.cur = makePiece(swapped);
    if (collide(state.cur.m, state.cur.x, state.cur.y)) { gameOver(); return; }
  } else {
    state.hold = currentType;
    spawn();
  }
  state.holdUsed = true;
  state.dropTimer = 0;
  sfx("click");
}

function step(dt) {
  if (state.flashTimer > 0) state.flashTimer -= dt;
  state.dropTimer += dt;
  const interval = state.keys.down ? Math.min(0.045, gravityInterval()) : gravityInterval();
  while (state.dropTimer >= interval && state.running) {
    state.dropTimer -= interval;
    const p = state.cur;
    if (!collide(p.m, p.x, p.y + 1)) {
      p.y += 1;
      if (state.keys.down) { state.score += 1; updateHud(); }
    } else {
      lockPiece();
      break;
    }
  }
}

function drawCell(x, y, color, size, ghost) {
  if (ghost) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(x + 1, y + 1, size - 2, 4);
}

function drawMini(type, px, py, cellSize) {
  const { m, color } = SHAPES[type];
  // Center the piece's filled bounds inside a 4x2 slot.
  let minX = 4; let maxX = -1; let minY = 4; let maxY = -1;
  for (let y = 0; y < m.length; y += 1) {
    for (let x = 0; x < m[y].length; x += 1) {
      if (!m[y][x]) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  const w = (maxX - minX + 1) * cellSize;
  const h = (maxY - minY + 1) * cellSize;
  const ox = px + (4 * cellSize - w) / 2 - minX * cellSize;
  const oy = py + (2 * cellSize - h) / 2 - minY * cellSize;
  for (let y = 0; y < m.length; y += 1) {
    for (let x = 0; x < m[y].length; x += 1) {
      if (m[y][x]) drawCell(ox + x * cellSize, oy + y * cellSize, color, cellSize, false);
    }
  }
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Board backdrop + grid.
  ctx.fillStyle = "#202020";
  ctx.fillRect(BOARD_X, BOARD_Y, COLS * CELL, ROWS * CELL);
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x += 1) {
    ctx.moveTo(BOARD_X + x * CELL, BOARD_Y);
    ctx.lineTo(BOARD_X + x * CELL, BOARD_Y + ROWS * CELL);
  }
  for (let y = 1; y < ROWS; y += 1) {
    ctx.moveTo(BOARD_X, BOARD_Y + y * CELL);
    ctx.lineTo(BOARD_X + COLS * CELL, BOARD_Y + y * CELL);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.strokeRect(BOARD_X + 0.5, BOARD_Y + 0.5, COLS * CELL - 1, ROWS * CELL - 1);

  // Locked cells.
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const color = state.board[y] && state.board[y][x];
      if (color) drawCell(BOARD_X + x * CELL, BOARD_Y + y * CELL, color, CELL, false);
    }
  }

  // Line-clear flash.
  if (state.flashTimer > 0) {
    ctx.fillStyle = `rgba(245,245,245,${state.flashTimer * 3})`;
    for (const y of state.flashRows) {
      ctx.fillRect(BOARD_X, BOARD_Y + y * CELL, COLS * CELL, CELL);
    }
  }

  if (state.cur && state.running) {
    const p = state.cur;
    const color = SHAPES[p.type].color;
    // Ghost piece.
    let gy = p.y;
    while (!collide(p.m, p.x, gy + 1)) gy += 1;
    for (let cy = 0; cy < p.m.length; cy += 1) {
      for (let cx = 0; cx < p.m[cy].length; cx += 1) {
        if (!p.m[cy][cx]) continue;
        if (gy + cy >= 0) drawCell(BOARD_X + (p.x + cx) * CELL, BOARD_Y + (gy + cy) * CELL, color, CELL, true);
      }
    }
    // Active piece.
    for (let cy = 0; cy < p.m.length; cy += 1) {
      for (let cx = 0; cx < p.m[cy].length; cx += 1) {
        if (p.m[cy][cx] && p.y + cy >= 0) {
          drawCell(BOARD_X + (p.x + cx) * CELL, BOARD_Y + (p.y + cy) * CELL, color, CELL, false);
        }
      }
    }
  }

  // Side panel: hold + next.
  const px = 324;
  ctx.fillStyle = "#9ca3af";
  ctx.font = "600 13px Inter, Arial, sans-serif";
  ctx.fillText("HOLD (C)", px, 26);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.strokeRect(px, 36, 128, 64);
  if (state.hold) drawMini(state.hold, px + 16, 48, 20);

  ctx.fillText("NEXT", px, 140);
  ctx.strokeRect(px, 150, 128, 216);
  state.queue.slice(0, 3).forEach((type, i) => {
    drawMini(type, px + 16, 162 + i * 68, 20);
  });

  ctx.fillStyle = "#f5f5f5";
  ctx.font = "600 15px Inter, Arial, sans-serif";
  ctx.fillText(`Level ${state.level}`, px, 408);
  ctx.fillStyle = "#9ca3af";
  ctx.font = "500 13px Inter, Arial, sans-serif";
  ctx.fillText(`${state.lines % 10}/10 lines to next`, px, 430);
  ctx.fillText("Space = hard drop", px, 466);
  ctx.fillText("Z / X = rotate", px, 486);
}

let lastTime = null;
function frame(now) {
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (state.running && !state.paused) step(dt);
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
    return;
  }
  if (!state.running || state.paused) return;
  const k = event.key;
  if (k === "ArrowLeft") { move(-1); event.preventDefault(); }
  else if (k === "ArrowRight") { move(1); event.preventDefault(); }
  else if (k === "ArrowDown") { state.keys.down = true; softDrop(); event.preventDefault(); }
  else if (k === "ArrowUp" || k === "x" || k === "X") { if (!event.repeat) rotate(1); event.preventDefault(); }
  else if (k === "z" || k === "Z") { if (!event.repeat) rotate(-1); event.preventDefault(); }
  else if (k === " ") { if (!event.repeat) hardDrop(); event.preventDefault(); }
  else if (k === "c" || k === "C") { if (!event.repeat) holdPiece(); }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowDown") state.keys.down = false;
});

// Touch buttons: left/right auto-repeat while held.
const repeatTimers = {};
function touchAction(action) {
  if (action === "left") move(-1);
  else if (action === "right") move(1);
  else if (action === "rotate") rotate(1);
  else if (action === "drop") hardDrop();
}
document.querySelectorAll("[data-touch]").forEach((btn) => {
  const action = btn.dataset.touch;
  btn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    touchAction(action);
    if (action === "left" || action === "right") {
      repeatTimers[action] = window.setInterval(() => touchAction(action), 140);
    }
  });
  const stop = () => {
    if (repeatTimers[action]) { window.clearInterval(repeatTimers[action]); repeatTimers[action] = null; }
  };
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointercancel", stop);
  btn.addEventListener("pointerleave", stop);
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => {
  if (state.paused) resumeGame();
  else startGame();
});
els.pause.addEventListener("click", togglePause);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame();
});
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

state.board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
updateHud();
els.overlayKicker.textContent = "Block Drop";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Clear lines to score — 100/300/500/800 × level. Every 10 lines speeds things up.";
els.overlay.hidden = false;
setStatus("Press Play to drop.");
updatePauseButton();
requestAnimationFrame(frame);