const BEST_KEY = "gameitall-maze-best";
const CANVAS_SIZE = 520;
const PAD = 14;
const N = 1; const E = 2; const S = 4; const W = 8;
const DIRS = [
  { dr: -1, dc: 0, bit: N, opp: S },
  { dr: 0, dc: 1, bit: E, opp: W },
  { dr: 1, dc: 0, bit: S, opp: N },
  { dr: 0, dc: -1, bit: W, opp: E },
];

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  level: document.querySelector("[data-level]"),
  moves: document.querySelector("[data-moves]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

const ctx = els.canvas.getContext("2d");

let level = 1;
let size = 11;
let walls = [];
let player = 0;
let exitIndex = 0;
let visited = new Set();
let moves = 0;
let seconds = 0;
let timerId = null;
let started = false;
let won = false;
let touchStart = null;
let suppressClick = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function sizeForLevel(lv) {
  return Math.min(11 + 2 * (lv - 1), 21);
}

function loadBests() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function showBest() {
  const bests = loadBests();
  const value = bests[size];
  els.best.textContent = typeof value === "number" ? `${value}s` : "—";
}

function saveBest() {
  const bests = loadBests();
  const prev = bests[size];
  const record = typeof prev !== "number" || seconds < prev;
  if (record) {
    bests[size] = seconds;
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(bests));
    } catch {
      /* storage unavailable */
    }
  }
  showBest();
  return record;
}

function updateHud() {
  els.level.textContent = String(level);
  els.moves.textContent = String(moves);
  els.time.textContent = `${seconds}s`;
}

function generateMaze() {
  size = sizeForLevel(level);
  const total = size * size;
  walls = Array(total).fill(N | E | S | W);
  const seen = Array(total).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const r = Math.floor(cur / size);
    const c = cur % size;
    const options = [];
    for (const dir of DIRS) {
      const nr = r + dir.dr;
      const nc = c + dir.dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const idx = nr * size + nc;
      if (!seen[idx]) options.push({ idx, dir });
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(Math.random() * options.length)];
    walls[cur] &= ~pick.dir.bit;
    walls[pick.idx] &= ~pick.dir.opp;
    seen[pick.idx] = true;
    stack.push(pick.idx);
  }
  player = 0;
  exitIndex = total - 1;
  visited = new Set([0]);
}

function cellSize() {
  return (CANVAS_SIZE - PAD * 2) / size;
}

function draw() {
  const cell = cellSize();
  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Trail of visited cells.
  ctx.fillStyle = "rgba(62, 207, 142, 0.14)";
  visited.forEach((idx) => {
    const r = Math.floor(idx / size);
    const c = idx % size;
    ctx.fillRect(PAD + c * cell, PAD + r * cell, cell, cell);
  });

  // Exit marker.
  const er = Math.floor(exitIndex / size);
  const ec = exitIndex % size;
  const ex = PAD + ec * cell;
  const ey = PAD + er * cell;
  ctx.fillStyle = "rgba(62, 207, 142, 0.3)";
  ctx.fillRect(ex, ey, cell, cell);
  ctx.fillStyle = "#24b47e";
  ctx.font = `bold ${Math.floor(cell * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("⚑", ex + cell / 2, ey + cell / 2 + 1);

  // Walls: draw north and west per cell, plus far east and south edges.
  ctx.strokeStyle = "#171717";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const idx = r * size + c;
      const x = PAD + c * cell;
      const y = PAD + r * cell;
      if (walls[idx] & N) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
      if (walls[idx] & W) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
      if (c === size - 1 && walls[idx] & E) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
      if (r === size - 1 && walls[idx] & S) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    }
  }
  ctx.stroke();

  // Player.
  const pr = Math.floor(player / size);
  const pc = player % size;
  const px = PAD + pc * cell + cell / 2;
  const py = PAD + pr * cell + cell / 2;
  ctx.beginPath();
  ctx.arc(px, py, cell * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = "#3ecf8e";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#171717";
  ctx.stroke();
}

function ensureTimer() {
  if (started || won) return;
  started = true;
  timerId = window.setInterval(() => {
    seconds += 1;
    updateHud();
  }, 1000);
}

function stopTimer() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
}

function tryMove(dr, dc) {
  if (won) return;
  const dir = DIRS.find((d) => d.dr === dr && d.dc === dc);
  if (!dir) return;
  if (walls[player] & dir.bit) return;
  const r = Math.floor(player / size) + dr;
  const c = (player % size) + dc;
  if (r < 0 || r >= size || c < 0 || c >= size) return;
  player = r * size + c;
  visited.add(player);
  moves += 1;
  ensureTimer();
  sfx("move");
  updateHud();
  draw();
  if (player === exitIndex) win();
}

function win() {
  won = true;
  stopTimer();
  sfx("win");
  const record = saveBest();
  els.overlayKicker.textContent = `Level ${level} · ${size}×${size} maze`;
  els.overlayTitle.textContent = "Escaped!";
  els.overlayText.textContent = record
    ? `Out in ${moves} moves and ${seconds}s — a new best for this size!`
    : `Out in ${moves} moves and ${seconds}s.`;
  els.overlay.hidden = false;
  setStatus("You found the exit!", "good");
}

function newMaze() {
  stopTimer();
  seconds = 0;
  started = false;
  won = false;
  moves = 0;
  generateMaze();
  els.overlay.hidden = true;
  updateHud();
  showBest();
  draw();
  setStatus(`Level ${level}: reach the green flag. The trail shows where you've been.`);
}

els.reset.addEventListener("click", newMaze);
els.overlayStart.addEventListener("click", () => {
  level += 1;
  newMaze();
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

window.addEventListener("keydown", (event) => {
  if (won) return;
  const key = event.key.toLowerCase();
  const map = {
    arrowup: [-1, 0], w: [-1, 0],
    arrowdown: [1, 0], s: [1, 0],
    arrowleft: [0, -1], a: [0, -1],
    arrowright: [0, 1], d: [0, 1],
  };
  if (map[key]) {
    event.preventDefault();
    tryMove(map[key][0], map[key][1]);
  }
});

els.canvas.addEventListener("click", (event) => {
  if (won) return;
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  const rect = els.canvas.getBoundingClientRect();
  const scale = CANVAS_SIZE / rect.width;
  const x = (event.clientX - rect.left) * scale;
  const y = (event.clientY - rect.top) * scale;
  const cell = cellSize();
  const c = Math.floor((x - PAD) / cell);
  const r = Math.floor((y - PAD) / cell);
  if (r < 0 || r >= size || c < 0 || c >= size) return;
  const pr = Math.floor(player / size);
  const pc = player % size;
  const dr = r - pr;
  const dc = c - pc;
  if (Math.abs(dr) + Math.abs(dc) === 1) tryMove(dr, dc);
});

els.canvas.addEventListener("touchstart", (event) => {
  if (event.touches.length === 1) {
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
}, { passive: true });

els.canvas.addEventListener("touchend", (event) => {
  if (!touchStart || won) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  suppressClick = true;
  if (Math.abs(dx) > Math.abs(dy)) tryMove(0, Math.sign(dx));
  else tryMove(Math.sign(dy), 0);
}, { passive: true });

newMaze();