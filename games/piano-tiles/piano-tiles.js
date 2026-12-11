const W = 420;
const H = 560;
const LANES = 4;
const LANE_W = W / LANES;
const TILE_H = 130;
const HIT_TOP = H - 180;
const HIT_BOTTOM = H - 8;
const KEYS = ["d", "f", "j", "k"];
const BEST_KEY = "gameitall-piano-tiles-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  combo: document.querySelector("[data-combo]"),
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

const state = {
  running: false,
  paused: false,
  score: 0,
  combo: 0,
  tiles: [],
  lastSpawn: null,
  flash: 0,
};

let best = 0;

function loadBest() {
  try {
    best = Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    best = 0;
  }
  els.best.textContent = String(best);
}

function saveBest() {
  if (state.score <= best) return;
  best = state.score;
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* storage unavailable */
  }
  els.best.textContent = String(best);
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.combo.textContent = String(state.combo);
}

function speed() {
  return Math.min(680, 230 + state.score * 7);
}

function spawnGap() {
  return Math.max(TILE_H + 24, speed() * 0.5);
}

function spawnTile(lane, y) {
  const tile = { lane, y, hit: false, perfect: false };
  state.tiles.push(tile);
  return tile;
}

function spawnWave() {
  const lane = Math.floor(Math.random() * LANES);
  state.lastSpawn = spawnTile(lane, -TILE_H);
  if (state.score >= 12 && Math.random() < 0.18) {
    let other = Math.floor(Math.random() * (LANES - 1));
    if (other >= lane) other += 1;
    spawnTile(other, -TILE_H);
  }
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.tiles = [];
  state.lastSpawn = null;
  state.flash = 0;
  els.overlay.hidden = true;
  spawnWave();
  updateHud();
  updatePauseButton();
  setStatus("Tap tiles in the green zone!");
  sfx("click");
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
  setStatus("Tap tiles in the green zone!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function gameOver(reason) {
  state.running = false;
  state.paused = false;
  saveBest();
  updatePauseButton();
  sfx("lose");
  els.overlayKicker.textContent = "Run over";
  els.overlayTitle.textContent = reason === "miss" ? "Tile missed!" : "Wrong lane!";
  els.overlayText.textContent = `Score ${state.score} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(reason === "miss" ? "A tile slipped past." : "No tile there.", "alert");
}

function tapLane(lane) {
  if (!state.running || state.paused) return;
  let target = null;
  for (const tile of state.tiles) {
    if (tile.lane !== lane || tile.hit) continue;
    const bottom = tile.y + TILE_H;
    if (bottom >= HIT_TOP && tile.y <= HIT_BOTTOM) {
      if (!target || tile.y > target.y) target = tile;
    }
  }
  if (!target) {
    sfx("error");
    gameOver("wrong");
    return;
  }
  target.hit = true;
  const bottom = target.y + TILE_H;
  target.perfect = bottom >= H - 150 && bottom <= H - 30;
  state.combo += 1;
  state.score += target.perfect ? 2 : 1;
  state.flash = 0.12;
  sfx(target.perfect ? "hit" : "tap");
  setStatus(target.perfect ? "Perfect! +2" : "+1", "good");
  updateHud();
}

function step(dt) {
  const v = speed();
  for (const tile of state.tiles) tile.y += v * dt;

  for (const tile of state.tiles) {
    if (!tile.hit && tile.y > H) {
      sfx("error");
      gameOver("miss");
      return;
    }
  }
  state.tiles = state.tiles.filter((tile) => tile.y < H + TILE_H);

  if (!state.lastSpawn || state.lastSpawn.y >= spawnGap()) spawnWave();
  state.flash = Math.max(0, state.flash - dt);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Hit zone
  ctx.fillStyle = state.flash > 0 ? "rgba(62, 207, 142, 0.16)" : "rgba(62, 207, 142, 0.07)";
  ctx.fillRect(0, HIT_TOP, W, H - HIT_TOP);
  ctx.strokeStyle = "rgba(62, 207, 142, 0.35)";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(0, HIT_TOP);
  ctx.lineTo(W, HIT_TOP);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#3ecf8e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H - 90);
  ctx.lineTo(W, H - 90);
  ctx.stroke();

  // Lane dividers
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let i = 1; i < LANES; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * LANE_W, 0);
    ctx.lineTo(i * LANE_W, H);
    ctx.stroke();
  }

  // Tiles
  for (const tile of state.tiles) {
    const x = tile.lane * LANE_W + 6;
    const w = LANE_W - 12;
    if (tile.hit) {
      ctx.fillStyle = tile.perfect ? "rgba(62, 207, 142, 0.9)" : "rgba(62, 207, 142, 0.55)";
      ctx.fillRect(x, tile.y, w, TILE_H - 6);
    } else {
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(x, tile.y, w, TILE_H - 6);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, tile.y, w, TILE_H - 6);
    }
  }

  // Key labels
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  KEYS.forEach((key, i) => {
    ctx.fillText(key.toUpperCase(), i * LANE_W + LANE_W / 2, H - 26);
  });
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

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const rect = els.canvas.getBoundingClientRect();
  const lane = Math.max(0, Math.min(LANES - 1,
    Math.floor(((event.clientX - rect.left) / rect.width) * LANES)));
  tapLane(lane);
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (!state.running || state.paused || event.repeat) return;
  const lane = KEYS.indexOf(event.key.toLowerCase());
  if (lane >= 0) {
    event.preventDefault();
    tapLane(lane);
  }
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

loadBest();
updateHud();
els.overlayKicker.textContent = "Tile Tap";
els.overlayTitle.textContent = "Four lanes, one rule";
els.overlayText.textContent = "Tap tiles while they're in the green zone. Click a lane or use D F J K. The pace keeps climbing.";
els.overlay.hidden = false;
setStatus("Press Play to start.");
updatePauseButton();
requestAnimationFrame(frame);