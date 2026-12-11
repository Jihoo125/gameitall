/* Zigzag Ball — auto-rolling ball on a turning diamond-tile path. */
const W = 480;
const H = 560;
const HW = 36;               // diamond half width
const HH = 22;               // diamond half height
const BALL_Y = H * 0.66;     // ball stays here; the world scrolls past
const BALL_R = 11;
const BEST_KEY = "gameitall-zigzag-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  speed: document.querySelector("[data-speed]"),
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

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

const state = {
  running: false,
  paused: false,
  fi: 0,             // ball grid position (float)
  fj: 0,
  dir: 0,            // 0 = +i (up-right), 1 = +j (up-left)
  score: 0,
  tiles: new Map(),  // "i,j" -> {i, j, order, fade, bonus, taken}
  genI: 0,
  genJ: 0,
  genDir: 0,
  genRun: 0,
  genOrder: 0,
  fall: null,        // {t, off, vy} while the ball drops after leaving the path
  overShown: false,
  spin: 0,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function speedFactor() { return 1 + Math.min(1.1, state.score * 0.008); }

function updateHud() {
  els.score.textContent = String(state.score);
  els.speed.textContent = `${speedFactor().toFixed(1)}x`;
  els.best.textContent = String(best);
}

// --- Path generation ---------------------------------------------------------
function addTile(i, j) {
  state.genOrder += 1;
  state.tiles.set(`${i},${j}`, {
    i, j,
    order: state.genOrder,
    fade: 1,
    bonus: state.genOrder % 15 === 0,
    taken: false,
  });
}

function generateAhead() {
  const progress = state.fi + state.fj;
  while (state.genI + state.genJ < progress + 34) {
    // Random turns with bounded straight runs.
    if (state.genRun >= 1 && (state.genRun >= 6 || Math.random() < 0.38)) {
      state.genDir = 1 - state.genDir;
      state.genRun = 0;
    }
    if (state.genDir === 0) state.genI += 1;
    else state.genJ += 1;
    state.genRun += 1;
    addTile(state.genI, state.genJ);
  }
}

function tileUnder(fi, fj) {
  // Accept the nearest of the four surrounding tiles if close enough.
  let found = null;
  let bestDist = Infinity;
  for (const i of [Math.floor(fi), Math.ceil(fi)]) {
    for (const j of [Math.floor(fj), Math.ceil(fj)]) {
      const t = state.tiles.get(`${i},${j}`);
      if (!t) continue;
      const d = Math.abs(fi - i) + Math.abs(fj - j);
      if (d < bestDist) { bestDist = d; found = t; }
    }
  }
  return bestDist <= 0.6 ? found : null;
}

// --- Game flow ------------------------------------------------------------------
function startGame() {
  state.running = true;
  state.paused = false;
  state.fi = 0;
  state.fj = 0;
  state.dir = 0;
  state.score = 0;
  state.tiles = new Map();
  state.genI = 0;
  state.genJ = 0;
  state.genDir = 0;
  state.genRun = 0;
  state.genOrder = 0;
  state.fall = null;
  state.overShown = false;
  addTile(0, 0);
  // Gentle straight runway to begin.
  for (let k = 0; k < 6; k += 1) { state.genI += 1; addTile(state.genI, 0); }
  state.genRun = 6;
  generateAhead();
  els.overlay.hidden = true;
  setStatus("Tap at the corners!");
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
  setStatus("Keep rolling!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function fallOff() {
  state.running = false;
  state.fall = { t: 0, off: 0, vy: 0 };
  sfx("lose");
  setStatus("Off the path!", "alert");
  updatePauseButton();
}

function showGameOver() {
  state.overShown = true;
  const isBest = state.score > best;
  if (isBest) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  updateHud();
  els.overlayKicker.textContent = "You fell";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Game over";
  els.overlayText.textContent = `${state.score} tiles rolled. Best ${best}.`;
  els.overlayStart.textContent = "Roll again";
  els.overlay.hidden = false;
}

function switchDir() {
  if (!state.running || state.paused) return;
  // Snap to the tile under the ball so corner turns feel forgiving.
  const t = tileUnder(state.fi, state.fj);
  if (t) { state.fi = t.i; state.fj = t.j; }
  state.dir = 1 - state.dir;
  sfx("tap");
}

// --- Simulation --------------------------------------------------------------------
function step(dt) {
  const v = 2.2 * speedFactor(); // tiles per second
  if (state.dir === 0) state.fi += v * dt;
  else state.fj += v * dt;
  state.spin += v * dt * 4;

  const tile = tileUnder(state.fi, state.fj);
  if (!tile) { fallOff(); return; }

  const progress = state.fi + state.fj;
  const newScore = Math.floor(progress + 1e-6);
  if (newScore > state.score) {
    state.score = newScore;
    if (tile.bonus && !tile.taken) {
      tile.taken = true;
      state.score += 5;
      sfx("score");
      setStatus("Gem! +5 bonus.", "good");
    } else if (state.score % 10 === 0) {
      sfx("tick");
    }
    updateHud();
  }

  generateAhead();

  // Fade and prune tiles behind the ball.
  for (const [key, t] of state.tiles) {
    if (t.i + t.j < progress - 3) {
      t.fade -= dt * 1.4;
      if (t.fade <= 0) state.tiles.delete(key);
    }
  }
}

function stepFall(dt) {
  if (!state.fall || state.overShown) return;
  state.fall.t += dt;
  state.fall.vy += 1600 * dt;
  state.fall.off += state.fall.vy * dt;
  if (state.fall.t > 0.8) showGameOver();
}

// --- Rendering ----------------------------------------------------------------------
function tileScreen(i, j) {
  return {
    x: W / 2 + ((i - j) - (state.fi - state.fj)) * HW,
    y: BALL_Y + ((state.fi + state.fj) - (i + j)) * HH,
  };
}

function drawTile(t) {
  const { x, y } = tileScreen(t.i, t.j);
  if (x < -HW * 2 || x > W + HW * 2 || y < -HH * 2 || y > H + HH * 2) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, t.fade));
  // Top face.
  ctx.fillStyle = t.order % 2 === 0 ? "#2e2e2e" : "#343434";
  ctx.beginPath();
  ctx.moveTo(x, y - HH);
  ctx.lineTo(x + HW, y);
  ctx.lineTo(x, y + HH);
  ctx.lineTo(x - HW, y);
  ctx.closePath();
  ctx.fill();
  // Left/right depth faces for a light 3D feel.
  ctx.fillStyle = "#242424";
  ctx.beginPath();
  ctx.moveTo(x - HW, y);
  ctx.lineTo(x, y + HH);
  ctx.lineTo(x, y + HH + 10);
  ctx.lineTo(x - HW, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1f1f1f";
  ctx.beginPath();
  ctx.moveTo(x + HW, y);
  ctx.lineTo(x, y + HH);
  ctx.lineTo(x, y + HH + 10);
  ctx.lineTo(x + HW, y + 10);
  ctx.closePath();
  ctx.fill();
  // Emerald rim.
  ctx.strokeStyle = "rgba(62,207,142,0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - HH);
  ctx.lineTo(x + HW, y);
  ctx.lineTo(x, y + HH);
  ctx.lineTo(x - HW, y);
  ctx.closePath();
  ctx.stroke();
  if (t.bonus && !t.taken) {
    ctx.fillStyle = "#3ecf8e";
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 7, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Draw far tiles first so nearer tiles overlap correctly.
  const sorted = [...state.tiles.values()].sort((a, b) => (b.i + b.j) - (a.i + a.j));
  for (const t of sorted) drawTile(t);

  // Ball with a rolling highlight.
  const off = state.fall ? state.fall.off : 0;
  const alpha = state.fall ? Math.max(0, 1 - state.fall.t * 1.1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(W / 2, BALL_Y + 6, BALL_R * 0.9, BALL_R * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5f5f5";
  ctx.beginPath();
  ctx.arc(W / 2, BALL_Y - BALL_R + off, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.arc(
    W / 2 + Math.cos(state.spin) * BALL_R * 0.45,
    BALL_Y - BALL_R + off + Math.sin(state.spin) * BALL_R * 0.45,
    3.4, 0, Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // Direction hint arrow near the ball.
  if (state.running && !state.paused) {
    const dx = state.dir === 0 ? 1 : -1;
    ctx.strokeStyle = "rgba(62,207,142,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W / 2 + dx * 18, BALL_Y - BALL_R - 10);
    ctx.lineTo(W / 2 + dx * 34, BALL_Y - BALL_R - 20);
    ctx.stroke();
  }
}

let lastTime = null;
function frame(now) {
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (state.running && !state.paused) step(dt);
  stepFall(dt);
  draw();
  requestAnimationFrame(frame);
}

// --- Input ---------------------------------------------------------------------------
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  switchDir();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === " " || event.key === "ArrowUp" || event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (state.running && !state.paused) { switchDir(); event.preventDefault(); }
  }
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

// Preview path behind the start overlay.
addTile(0, 0);
for (let k = 0; k < 6; k += 1) { state.genI += 1; addTile(state.genI, 0); }
state.genRun = 6;
generateAhead();
updateHud();
els.overlayKicker.textContent = "Zigzag Ball";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "The ball rolls on its own. Tap to turn at every corner and grab green gems for bonus points.";
els.overlay.hidden = false;
setStatus("Press Roll to start.");
updatePauseButton();
requestAnimationFrame(frame);