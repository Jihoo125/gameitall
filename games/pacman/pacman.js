// Maze Munch — a compact pac-man: eat every dot, dodge four ghosts, grab power pellets.
const TILE = 24;
const COLS = 19;
const ROWS = 21;
const W = COLS * TILE;
const H = ROWS * TILE;
const TUNNEL_ROW = 9;
const BEST_KEY = "gameitall-pacman-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  lives: document.querySelector("[data-lives]"),
  level: document.querySelector("[data-level]"),
  dots: document.querySelector("[data-dots]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

const ctx = els.canvas.getContext("2d");

// # wall, . dot, o power pellet, - ghost door, P pac start, space = open.
const MAZE_SRC = [
  "###################",
  "#........#........#",
  "#o##.###.#.###.##o#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.#.......#.####",
  "####.#.##-##.#.####",
  "####.#.#   #.#.####",
  "    .  #   #  .    ",
  "####.#.#####.#.####",
  "####.#.......#.####",
  "####.###.#.###.####",
  "#....###.#.###....#",
  "#o..#....P....#..o#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#.................#",
  "###################",
];

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const GHOST_COLORS = ["#f87171", "#f9a8d4", "#67e8f9", "#fbbf24"];
const CORNERS = [{ c: COLS - 1, r: 0 }, { c: 0, r: 0 }, { c: COLS - 1, r: ROWS - 1 }, { c: 0, r: ROWS - 1 }];

let maze = [];
const state = {
  running: false,
  paused: false,
  pac: null,
  ghosts: [],
  desired: { x: -1, y: 0 },
  score: 0,
  lives: 3,
  level: 1,
  dots: 0,
  frightTimer: 0,
  combo: 0,
  mode: "scatter",
  modeTimer: 5,
  invuln: 0,
  anim: 0,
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
  els.lives.textContent = String(state.lives);
  els.level.textContent = String(state.level);
  els.dots.textContent = String(state.dots);
}

function buildMaze() {
  maze = MAZE_SRC.map((row) => row.split(""));
  state.dots = 0;
  for (const row of maze) for (const t of row) if (t === "." || t === "o") state.dots += 1;
}

function walkable(c, r, isGhost) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  const t = maze[r][c];
  if (t === "#") return false;
  if (t === "-") return isGhost;
  return true;
}

function nextTile(col, row, d) {
  let c = col + d.x;
  let r = row + d.y;
  let wrapped = false;
  if (r === TUNNEL_ROW) {
    if (c < 0) { c = COLS - 1; wrapped = true; }
    else if (c >= COLS) { c = 0; wrapped = true; }
  }
  return { c, r, wrapped };
}

function canGo(col, row, d, isGhost) {
  const n = nextTile(col, row, d);
  return walkable(n.c, n.r, isGhost);
}

function center(c, r) { return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }; }

// Move an entity node-to-node; decide() picks a new direction at each tile center.
function moveEntity(e, dt, isGhost, decide) {
  let remaining = e.speed * dt;
  let guard = 0;
  while (remaining > 1e-6 && guard++ < 10) {
    if (e.dir.x === 0 && e.dir.y === 0) {
      decide(e, isGhost);
      if (e.dir.x === 0 && e.dir.y === 0) return;
    }
    const n = nextTile(e.col, e.row, e.dir);
    if (!walkable(n.c, n.r, isGhost)) {
      e.dir = { x: 0, y: 0 };
      decide(e, isGhost);
      if (e.dir.x === 0 && e.dir.y === 0) return;
      continue;
    }
    const cx = (n.c + 0.5) * TILE;
    const cy = (n.r + 0.5) * TILE;
    if (n.wrapped) {
      e.col = n.c; e.row = n.r; e.x = cx; e.y = cy;
      decide(e, isGhost);
      continue;
    }
    const dx = cx - e.x;
    const dy = cy - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= remaining) {
      e.x = cx; e.y = cy; e.col = n.c; e.row = n.r;
      remaining -= dist;
      decide(e, isGhost);
    } else {
      e.x += (dx / dist) * remaining;
      e.y += (dy / dist) * remaining;
      remaining = 0;
    }
  }
}

function pacDecide(e) {
  const d = state.desired;
  if ((d.x || d.y) && canGo(e.col, e.row, d, false)) { e.dir = { x: d.x, y: d.y }; return; }
  if ((e.dir.x || e.dir.y) && canGo(e.col, e.row, e.dir, false)) return;
  e.dir = { x: 0, y: 0 };
}

function bestToward(opts, g, target) {
  let bestDir = opts[0];
  let bd = Infinity;
  for (const d of opts) {
    const n = nextTile(g.col, g.row, d);
    const dist = (n.c - target.c) ** 2 + (n.r - target.r) ** 2;
    if (dist < bd) { bd = dist; bestDir = d; }
  }
  return bestDir;
}

function ghostTarget(g) {
  if (state.mode === "scatter") return g.corner;
  const p = { c: state.pac.col, r: state.pac.row };
  if (g.idx === 0) return p;
  if (g.idx === 1) return { c: p.c + state.pac.dir.x * 2, r: p.r + state.pac.dir.y * 2 };
  if (g.idx === 2) {
    const red = state.ghosts[0];
    return { c: p.c + (p.c - red.col), r: p.r + (p.r - red.row) };
  }
  return Math.hypot(p.c - g.col, p.r - g.row) > 6 ? p : g.corner;
}

function ghostDecide(g) {
  if (g.inHouse && g.col === 9 && g.row === 6) g.inHouse = false;
  const rev = { x: -g.dir.x, y: -g.dir.y };
  let opts = DIRS.filter((d) => !(d.x === rev.x && d.y === rev.y) && canGo(g.col, g.row, d, true));
  if (!opts.length) opts = DIRS.filter((d) => canGo(g.col, g.row, d, true));
  if (!opts.length) { g.dir = { x: 0, y: 0 }; return; }
  if (g.inHouse) { g.dir = bestToward(opts, g, { c: 9, r: 6 }); return; }
  if (state.frightTimer > 0) { g.dir = opts[Math.floor(Math.random() * opts.length)]; return; }
  g.dir = bestToward(opts, g, ghostTarget(g));
}

function makeEntities() {
  const pc = center(9, 14);
  state.pac = { col: 9, row: 14, x: pc.x, y: pc.y, dir: { x: -1, y: 0 }, speed: 100 };
  state.desired = { x: -1, y: 0 };
  const starts = [
    { c: 9, r: 6, house: false, wait: 0 },
    { c: 9, r: 8, house: true, wait: 0.5 },
    { c: 8, r: 9, house: true, wait: 2.5 },
    { c: 10, r: 9, house: true, wait: 4.5 },
  ];
  state.ghosts = starts.map((s, i) => {
    const p = center(s.c, s.r);
    return {
      idx: i, col: s.c, row: s.r, x: p.x, y: p.y,
      dir: { x: 0, y: -1 }, speed: 80, color: GHOST_COLORS[i],
      corner: CORNERS[i], inHouse: s.house, wait: s.wait,
    };
  });
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.frightTimer = 0;
  state.combo = 0;
  state.mode = "scatter";
  state.modeTimer = 5;
  state.invuln = 1.5;
  buildMaze();
  makeEntities();
  els.overlay.hidden = true;
  setStatus("Munch every dot!");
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
  setStatus("Keep munching!");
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
  els.overlayTitle.textContent = "Caught by the ghosts";
  els.overlayText.textContent = `Score ${state.score} · Level ${state.level} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("Out of lives.", "alert");
  updatePauseButton();
}

function respawn() {
  makeEntities();
  state.frightTimer = 0;
  state.invuln = 2;
  state.mode = "scatter";
  state.modeTimer = 5;
}

function pacDies() {
  state.lives -= 1;
  sfx("error");
  updateHud();
  if (state.lives <= 0) { gameOver(); return; }
  setStatus(`Caught! ${state.lives} lives left.`, "alert");
  respawn();
}

function levelClear() {
  state.level += 1;
  state.score += 100;
  if (state.score > best) { best = state.score; saveBest(); }
  buildMaze();
  respawn();
  setStatus(`Level ${state.level}! The ghosts quicken.`, "good");
  sfx("win");
  updateHud();
}

function eatDot() {
  const c = Math.floor(state.pac.x / TILE);
  const r = Math.floor(state.pac.y / TILE);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
  const t = maze[r][c];
  if (t === ".") {
    maze[r][c] = " ";
    state.score += 10;
    state.dots -= 1;
    sfx("tick");
  } else if (t === "o") {
    maze[r][c] = " ";
    state.score += 50;
    state.dots -= 1;
    state.frightTimer = 6;
    state.combo = 0;
    setStatus("Power up! Ghosts are vulnerable.", "good");
    sfx("score");
  } else {
    return;
  }
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
  if (state.dots <= 0) levelClear();
}

function checkCollisions() {
  const p = state.pac;
  for (const g of state.ghosts) {
    if (g.inHouse) continue;
    if (Math.hypot(p.x - g.x, p.y - g.y) >= TILE * 0.55) continue;
    if (state.frightTimer > 0) {
      state.combo += 1;
      const pts = 200 * state.combo;
      state.score += pts;
      if (state.score > best) { best = state.score; saveBest(); }
      setStatus(`Ghost gobbled! +${pts}.`, "good");
      sfx("pop");
      const home = center(9, 8);
      g.col = 9; g.row = 8; g.x = home.x; g.y = home.y;
      g.inHouse = true; g.wait = 0.6; g.dir = { x: 0, y: -1 };
      updateHud();
    } else if (state.invuln <= 0) {
      pacDies();
      return;
    }
  }
}

function step(dt) {
  state.anim += dt;
  if (state.invuln > 0) state.invuln -= dt;
  if (state.frightTimer > 0) {
    state.frightTimer -= dt;
    if (state.frightTimer <= 0) state.combo = 0;
  }
  state.modeTimer -= dt;
  if (state.modeTimer <= 0) {
    state.mode = state.mode === "scatter" ? "chase" : "scatter";
    state.modeTimer = state.mode === "scatter" ? 5 : 12;
  }

  state.pac.speed = Math.min(150, 100 + state.level * 4);
  moveEntity(state.pac, dt, false, pacDecide);
  eatDot();
  if (!state.running) return;

  for (const g of state.ghosts) {
    if (g.wait > 0) { g.wait -= dt; continue; }
    g.speed = g.inHouse ? 60 : (state.frightTimer > 0 ? 52 : Math.min(120, 78 + state.level * 4));
    moveEntity(g, dt, true, ghostDecide);
  }
  checkCollisions();
}

function drawPac() {
  const p = state.pac;
  if (state.invuln > 0 && Math.floor(state.invuln * 8) % 2 === 0) return;
  const angle = { "1,0": 0, "-1,0": Math.PI, "0,1": Math.PI / 2, "0,-1": -Math.PI / 2 }[`${p.dir.x},${p.dir.y}`] ?? 0;
  const mouth = Math.abs(Math.sin(state.anim * 10)) * 0.32 + 0.04;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#f5d90a";
  ctx.beginPath();
  ctx.arc(0, 0, TILE * 0.46, mouth * Math.PI, (2 - mouth) * Math.PI);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGhost(g) {
  const r = TILE * 0.46;
  const frightened = state.frightTimer > 0 && !g.inHouse;
  const flash = frightened && state.frightTimer < 2 && Math.floor(state.anim * 6) % 2 === 0;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.fillStyle = frightened ? (flash ? "#f5f5f5" : "#3b5bdb") : g.color;
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r, Math.PI, 0);
  ctx.lineTo(r, r * 0.8);
  // wavy skirt
  const waves = 3;
  for (let i = waves; i >= 0; i -= 1) {
    const x = r - (i * 2 * r) / waves;
    ctx.quadraticCurveTo(x + r / waves, r * (i % 2 ? 0.5 : 1.0), x, r * 0.8);
  }
  ctx.closePath();
  ctx.fill();
  // eyes
  const ex = g.dir.x * 2;
  const ey = g.dir.y * 2;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.2, r * 0.28, 0, Math.PI * 2);
  ctx.arc(r * 0.35, -r * 0.2, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = frightened ? "#f5f5f5" : "#1c1c1c";
  ctx.beginPath();
  ctx.arc(-r * 0.35 + ex, -r * 0.2 + ey, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.35 + ex, -r * 0.2 + ey, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const t = maze[r][c];
      const x = c * TILE;
      const y = r * TILE;
      if (t === "#") {
        ctx.fillStyle = "#123b2e";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = "rgba(62,207,142,0.5)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
      } else if (t === "-") {
        ctx.fillStyle = "#f9a8d4";
        ctx.fillRect(x + 2, y + TILE / 2 - 2, TILE - 4, 4);
      } else if (t === ".") {
        ctx.fillStyle = "#e8e8e8";
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (t === "o") {
        const pulse = 4 + Math.sin(state.anim * 5) * 1.6;
        ctx.fillStyle = "#3ecf8e";
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const g of state.ghosts) drawGhost(g);
  drawPac();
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

function setDesired(x, y) {
  state.desired = { x, y };
}

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
    return;
  }
  if (!state.running || state.paused) return;
  const k = event.key;
  if (k === "ArrowUp" || k === "w" || k === "W") { setDesired(0, -1); event.preventDefault(); }
  else if (k === "ArrowDown" || k === "s" || k === "S") { setDesired(0, 1); event.preventDefault(); }
  else if (k === "ArrowLeft" || k === "a" || k === "A") { setDesired(-1, 0); event.preventDefault(); }
  else if (k === "ArrowRight" || k === "d" || k === "D") { setDesired(1, 0); event.preventDefault(); }
});

let pointerStart = null;
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const rect = els.canvas.getBoundingClientRect();
  pointerStart = {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
});
els.canvas.addEventListener("pointerup", (event) => {
  if (!pointerStart || !state.running || state.paused) { pointerStart = null; return; }
  const rect = els.canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  const y = ((event.clientY - rect.top) / rect.height) * H;
  const dx = x - pointerStart.x;
  const dy = y - pointerStart.y;
  pointerStart = null;
  if (Math.hypot(dx, dy) < 12) return;
  if (Math.abs(dx) > Math.abs(dy)) setDesired(Math.sign(dx), 0);
  else setDesired(0, Math.sign(dy));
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

buildMaze();
makeEntities();
updateHud();
els.overlayKicker.textContent = "Maze Munch";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Clear every dot to advance. Power pellets let you eat the ghosts.";
els.overlay.hidden = false;
setStatus("Press Play to munch.");
updatePauseButton();
requestAnimationFrame(frame);