/* Bubble Shooter — hex-packed grid, flood-fill pops, descending wall. */
const W = 640;
const H = 560;
const R = 20;               // bubble radius
const COLS = 16;            // even rows hold 16, odd rows 15 (offset)
const ROW_H = R * Math.sqrt(3);
const TOP = 8;              // y of first row centers minus R
const SHOOTER_X = W / 2;
const SHOOTER_Y = H - 42;
const DEADLINE = H - 96;    // bubbles crossing this line end the game
const SPEED = 720;
const BEST_KEY = "gameitall-bubble-best";

const COLORS = ["#3ecf8e", "#f59e0b", "#60a5fa", "#f87171", "#c084fc", "#facc15"];

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  level: document.querySelector("[data-level]"),
  drop: document.querySelector("[data-drop]"),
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
const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const state = {
  running: false,
  paused: false,
  grid: [],          // grid[r][c] = color index or -1
  offset: 0,         // parity flip when a row is inserted on top
  shotsLeft: 6,
  shotsPerDrop: 6,
  score: 0,
  level: 1,
  current: 0,
  next: 0,
  flying: null,      // {x,y,vx,vy,color}
  aimAngle: -Math.PI / 2,
  falling: [],       // detached bubbles animating down
  popping: [],       // pop animation particles
};

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.level.textContent = String(state.level);
  els.drop.textContent = `${state.shotsLeft} shot${state.shotsLeft === 1 ? "" : "s"}`;
  els.best.textContent = String(best);
}

function saveBest() {
  if (state.score > best) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
}

// --- Hex grid helpers -------------------------------------------------------
function rowShift(r) { return (r + state.offset) % 2; }
function colsInRow(r) { return rowShift(r) === 0 ? COLS : COLS - 1; }
function cellX(r, c) { return R + c * R * 2 + rowShift(r) * R; }
function cellY(r) { return TOP + R + r * ROW_H; }

function neighbors(r, c) {
  const shifted = rowShift(r) === 1;
  const list = [
    [r, c - 1], [r, c + 1],
    [r - 1, shifted ? c : c - 1], [r - 1, shifted ? c + 1 : c],
    [r + 1, shifted ? c : c - 1], [r + 1, shifted ? c + 1 : c],
  ];
  return list.filter(([rr, cc]) => rr >= 0 && rr < state.grid.length && cc >= 0 && cc < colsInRow(rr));
}

function activeColors() {
  const set = new Set();
  for (const row of state.grid) for (const v of row) if (v >= 0) set.add(v);
  return set.size ? [...set] : [0, 1, 2];
}

function pickColor() {
  const pool = activeColors();
  return pool[Math.floor(Math.random() * pool.length)];
}

function buildLevel(level) {
  const rows = Math.min(5 + level, 9);
  const colorCount = Math.min(3 + level, COLORS.length);
  state.offset = 0;
  state.grid = [];
  for (let r = 0; r < rows; r += 1) {
    const row = [];
    for (let c = 0; c < colsInRow(r); c += 1) row.push(Math.floor(Math.random() * colorCount));
    state.grid.push(row);
  }
  state.shotsPerDrop = Math.max(4, 8 - level);
  state.shotsLeft = state.shotsPerDrop;
  state.flying = null;
  state.falling = [];
  state.popping = [];
  state.current = pickColor();
  state.next = pickColor();
}

function startGame() {
  state.score = 0;
  state.level = 1;
  buildLevel(1);
  state.running = true;
  state.paused = false;
  els.overlay.hidden = true;
  setStatus("Clear every bubble to advance.");
  updatePauseButton();
  updateHud();
  sfx("click");
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "\u25B6" : "\u23F8";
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
  setStatus("Keep popping!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function gameOver() {
  state.running = false;
  saveBest();
  updateHud();
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = "The wall broke through";
  els.overlayText.textContent = `Score ${state.score} on level ${state.level}. Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("Bubbles crossed the line.", "alert");
  updatePauseButton();
}

function levelClear() {
  state.level += 1;
  state.score += 100;
  buildLevel(state.level);
  sfx("win");
  setStatus(`Level clear! Welcome to level ${state.level}.`, "good");
  updateHud();
}

// --- Shooting ---------------------------------------------------------------
function fire() {
  if (!state.running || state.paused || state.flying) return;
  state.flying = {
    x: SHOOTER_X, y: SHOOTER_Y,
    vx: Math.cos(state.aimAngle) * SPEED,
    vy: Math.sin(state.aimAngle) * SPEED,
    color: state.current,
  };
  state.current = state.next;
  state.next = pickColor();
  sfx("whoosh");
}

function nearestEmptyCell(x, y) {
  // Search existing rows plus one potential new row for the closest empty slot.
  let bestCell = null;
  let bestDist = Infinity;
  const maxRow = state.grid.length;
  for (let r = 0; r <= maxRow; r += 1) {
    const cols = r < state.grid.length ? colsInRow(r) : ((r + state.offset) % 2 === 0 ? COLS : COLS - 1);
    for (let c = 0; c < cols; c += 1) {
      if (r < state.grid.length && state.grid[r][c] >= 0) continue;
      const d = Math.hypot(cellX(r, c) - x, cellY(r) - y);
      if (d < bestDist) { bestDist = d; bestCell = { r, c }; }
    }
  }
  return bestCell;
}

function landBubble(x, y, color) {
  const cell = nearestEmptyCell(x, y);
  if (!cell) return;
  while (state.grid.length <= cell.r) {
    const r = state.grid.length;
    state.grid.push(new Array((r + state.offset) % 2 === 0 ? COLS : COLS - 1).fill(-1));
  }
  state.grid[cell.r][cell.c] = color;
  resolveMatches(cell.r, cell.c);

  // A shot that clears the board wins immediately — no row drop afterwards.
  const remaining = state.grid.some((row) => row.some((v) => v >= 0));
  if (remaining) {
    state.shotsLeft -= 1;
    if (state.shotsLeft <= 0) insertRow();
  }
  updateHud();
  checkEndConditions();
}

function floodSame(r, c) {
  const color = state.grid[r][c];
  const seen = new Set([`${r},${c}`]);
  const stack = [[r, c]];
  const group = [];
  while (stack.length) {
    const [rr, cc] = stack.pop();
    group.push([rr, cc]);
    for (const [nr, nc] of neighbors(rr, cc)) {
      const key = `${nr},${nc}`;
      if (!seen.has(key) && state.grid[nr][nc] === color) {
        seen.add(key);
        stack.push([nr, nc]);
      }
    }
  }
  return group;
}

function dropFloating() {
  // Anything not connected to the top row falls.
  const anchored = new Set();
  const stack = [];
  if (state.grid.length) {
    for (let c = 0; c < colsInRow(0); c += 1) {
      if (state.grid[0][c] >= 0) { anchored.add(`0,${c}`); stack.push([0, c]); }
    }
  }
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [nr, nc] of neighbors(r, c)) {
      const key = `${nr},${nc}`;
      if (!anchored.has(key) && state.grid[nr][nc] >= 0) { anchored.add(key); stack.push([nr, nc]); }
    }
  }
  let dropped = 0;
  for (let r = 0; r < state.grid.length; r += 1) {
    for (let c = 0; c < state.grid[r].length; c += 1) {
      if (state.grid[r][c] >= 0 && !anchored.has(`${r},${c}`)) {
        state.falling.push({ x: cellX(r, c), y: cellY(r), vy: -60, color: state.grid[r][c] });
        state.grid[r][c] = -1;
        dropped += 1;
      }
    }
  }
  return dropped;
}

function resolveMatches(r, c) {
  const group = floodSame(r, c);
  if (group.length >= 3) {
    for (const [rr, cc] of group) {
      state.popping.push({ x: cellX(rr, cc), y: cellY(rr), color: state.grid[rr][cc], t: 0 });
      state.grid[rr][cc] = -1;
    }
    state.score += group.length * 10;
    const dropped = dropFloating();
    if (dropped) state.score += dropped * 20;
    sfx("pop");
    setStatus(dropped ? `Popped ${group.length}, dropped ${dropped}!` : `Popped ${group.length}!`, "good");
  } else {
    sfx("tap");
  }
}

function insertRow() {
  state.offset = (state.offset + 1) % 2; // keep existing bubbles' x positions stable
  const colorCount = Math.min(3 + state.level, COLORS.length);
  const row = [];
  const cols = state.offset % 2 === 0 ? COLS : COLS - 1;
  for (let c = 0; c < cols; c += 1) row.push(Math.floor(Math.random() * colorCount));
  state.grid.unshift(row);
  state.shotsLeft = state.shotsPerDrop;
  sfx("move");
  setStatus("The wall descends!", "alert");
}

function checkEndConditions() {
  let any = false;
  let crossed = false;
  for (let r = 0; r < state.grid.length; r += 1) {
    for (let c = 0; c < state.grid[r].length; c += 1) {
      if (state.grid[r][c] >= 0) {
        any = true;
        if (cellY(r) + R >= DEADLINE) crossed = true;
      }
    }
  }
  if (!any) levelClear();
  else if (crossed) gameOver();
}

// --- Simulation -------------------------------------------------------------
function step(dt) {
  if (state.flying) {
    const f = state.flying;
    // Substep so fast shots can't tunnel between bubbles.
    const steps = Math.max(1, Math.ceil((SPEED * dt) / (R / 2)));
    const sub = dt / steps;
    for (let i = 0; i < steps && state.flying; i += 1) {
      f.x += f.vx * sub;
      f.y += f.vy * sub;
      if (f.x < R) { f.x = R; f.vx = Math.abs(f.vx); }
      if (f.x > W - R) { f.x = W - R; f.vx = -Math.abs(f.vx); }
      if (f.y <= TOP + R) {
        state.flying = null;
        landBubble(f.x, TOP + R, f.color);
        break;
      }
      let hit = false;
      for (let r = 0; r < state.grid.length && !hit; r += 1) {
        for (let c = 0; c < state.grid[r].length; c += 1) {
          if (state.grid[r][c] < 0) continue;
          if (Math.hypot(cellX(r, c) - f.x, cellY(r) - f.y) < R * 1.8) { hit = true; break; }
        }
      }
      if (hit) {
        state.flying = null;
        landBubble(f.x, f.y, f.color);
      }
    }
  }
  for (const b of state.falling) { b.vy += 1400 * dt; b.y += b.vy * dt; }
  state.falling = state.falling.filter((b) => b.y < H + R * 2);
  for (const p of state.popping) p.t += dt;
  state.popping = state.popping.filter((p) => p.t < 0.25);
}

// --- Rendering --------------------------------------------------------------
function drawBubble(x, y, colorIdx, scale = 1, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS[colorIdx];
  ctx.beginPath();
  ctx.arc(x, y, R * 0.92 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(x - R * 0.3 * scale, y - R * 0.3 * scale, R * 0.22 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawAimLine() {
  if (state.flying) return;
  let x = SHOOTER_X;
  let y = SHOOTER_Y;
  let vx = Math.cos(state.aimAngle);
  const vy = Math.sin(state.aimAngle);
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  for (let i = 0; i < 90; i += 1) {
    x += vx * 8;
    y += vy * 8;
    if (x < R) { x = R; vx = Math.abs(vx); }
    if (x > W - R) { x = W - R; vx = -Math.abs(vx); }
    if (y < TOP + R) break;
    let blocked = false;
    for (let r = 0; r < state.grid.length && !blocked; r += 1) {
      for (let c = 0; c < state.grid[r].length; c += 1) {
        if (state.grid[r][c] >= 0 && Math.hypot(cellX(r, c) - x, cellY(r) - y) < R * 1.8) { blocked = true; break; }
      }
    }
    if (blocked) break;
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Danger line
  ctx.strokeStyle = "rgba(248,113,113,0.5)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, DEADLINE);
  ctx.lineTo(W, DEADLINE);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let r = 0; r < state.grid.length; r += 1) {
    for (let c = 0; c < state.grid[r].length; c += 1) {
      if (state.grid[r][c] >= 0) drawBubble(cellX(r, c), cellY(r), state.grid[r][c]);
    }
  }
  for (const b of state.falling) drawBubble(b.x, b.y, b.color);
  for (const p of state.popping) drawBubble(p.x, p.y, p.color, 1 + p.t * 2, Math.max(0, 1 - p.t * 4));

  if (state.running && !state.paused) drawAimLine();
  if (state.flying) drawBubble(state.flying.x, state.flying.y, state.flying.color);

  // Shooter base + loaded bubble + next preview
  ctx.fillStyle = "#2a2a2a";
  ctx.beginPath();
  ctx.arc(SHOOTER_X, SHOOTER_Y, R + 8, 0, Math.PI * 2);
  ctx.fill();
  drawBubble(SHOOTER_X, SHOOTER_Y, state.current);
  ctx.fillStyle = "#9ca3af";
  ctx.font = "12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("NEXT", SHOOTER_X + 78, SHOOTER_Y - 16);
  drawBubble(SHOOTER_X + 78, SHOOTER_Y + 6, state.next, 0.7);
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

// --- Input ------------------------------------------------------------------
function pointerPos(event) {
  const rect = els.canvas.getBoundingClientRect();
  const p = event.touches ? event.touches[0] : event;
  return {
    x: ((p.clientX - rect.left) / rect.width) * W,
    y: ((p.clientY - rect.top) / rect.height) * H,
  };
}

function aimAt(pos) {
  const dx = pos.x - SHOOTER_X;
  const dy = pos.y - SHOOTER_Y;
  let angle = Math.atan2(dy, dx);
  // Clamp to upward hemisphere so shots always go up.
  const min = -Math.PI + 0.12;
  const max = -0.12;
  if (angle > max && angle <= Math.PI / 2) angle = max;
  else if (angle > Math.PI / 2 || angle < min) angle = min;
  state.aimAngle = angle;
}

els.canvas.addEventListener("pointermove", (event) => aimAt(pointerPos(event)));
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  aimAt(pointerPos(event));
  fire();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === "ArrowLeft") {
    state.aimAngle = Math.max(-Math.PI + 0.12, state.aimAngle - 0.06);
    event.preventDefault();
  } else if (event.key === "ArrowRight") {
    state.aimAngle = Math.min(-0.12, state.aimAngle + 0.06);
    event.preventDefault();
  } else if (event.key === " " || event.key === "ArrowUp") {
    if (state.running && !state.paused) { fire(); event.preventDefault(); }
  }
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildLevel(1);
updateHud();
els.overlayKicker.textContent = "Bubble Shooter";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Match 3+ bubbles of a color to pop them. Clear the board before it reaches the red line.";
els.overlay.hidden = false;
setStatus("Press Play to start.");
updatePauseButton();
requestAnimationFrame(frame);