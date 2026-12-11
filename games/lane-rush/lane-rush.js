/* Lane Rush — 3-lane top-down runner with hearts, coins and rising speed. */
const W = 420;
const H = 560;
const ROAD_X = 34;
const ROAD_W = W - ROAD_X * 2;
const LANE_W = ROAD_W / 3;
const PLAYER_Y = H - 96;
const CART_W = 44;
const CART_H = 66;
const BEST_KEY = "gameitall-lane-rush-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  distance: document.querySelector("[data-distance]"),
  coins: document.querySelector("[data-coins]"),
  hearts: document.querySelector("[data-hearts]"),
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

function laneX(lane) { return ROAD_X + LANE_W * lane + LANE_W / 2; }

const state = {
  running: false,
  paused: false,
  lane: 1,
  x: laneX(1),
  distance: 0,       // world pixels travelled
  coins: 0,
  hearts: 3,
  invuln: 0,
  obstacles: [],     // {lane, y, kind}
  pickups: [],       // {lane, y}
  spawnAt: 400,      // next spawn distance marker
  dashOffset: 0,
  shake: 0,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function meters() { return Math.floor(state.distance / 12); }
function score() { return meters() + state.coins * 25; }
function speed() { return 240 + Math.min(360, state.distance / 40); }

function updateHud() {
  els.distance.textContent = `${meters()} m`;
  els.coins.textContent = String(state.coins);
  els.hearts.textContent = "\u2764".repeat(state.hearts) + "\u2661".repeat(Math.max(0, 3 - state.hearts));
  els.best.textContent = String(best);
}

// --- Spawning -----------------------------------------------------------------
function spawnWave() {
  // Block one or two lanes, never all three.
  const lanes = [0, 1, 2];
  const blockedCount = Math.random() < 0.35 && state.distance > 2500 ? 2 : 1;
  for (let i = lanes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  const kinds = ["crate", "cone", "oil"];
  for (let i = 0; i < blockedCount; i += 1) {
    state.obstacles.push({
      lane: lanes[i],
      y: -80 - Math.random() * 40,
      kind: kinds[Math.floor(Math.random() * kinds.length)],
    });
  }
  // Coin trail in one of the open lanes.
  if (Math.random() < 0.7) {
    const openLane = lanes[blockedCount];
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i += 1) {
      state.pickups.push({ lane: openLane, y: -60 - i * 52 });
    }
  }
}

// --- Game flow -------------------------------------------------------------------
function startGame() {
  state.running = true;
  state.paused = false;
  state.lane = 1;
  state.x = laneX(1);
  state.distance = 0;
  state.coins = 0;
  state.hearts = 3;
  state.invuln = 0;
  state.obstacles = [];
  state.pickups = [];
  state.spawnAt = 420;
  state.shake = 0;
  els.overlay.hidden = true;
  setStatus("Dodge and collect!");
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
  setStatus("Keep driving!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function gameOver() {
  state.running = false;
  const s = score();
  const isBest = s > best;
  if (isBest) {
    best = s;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  sfx("lose");
  updateHud();
  els.overlayKicker.textContent = "Wrecked";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Game over";
  els.overlayText.textContent = `${meters()} m and ${state.coins} coins — score ${s}. Best ${best}.`;
  els.overlayStart.textContent = "Drive again";
  els.overlay.hidden = false;
  setStatus("Out of hearts.", "alert");
  updatePauseButton();
}

function moveLane(dir) {
  if (!state.running || state.paused) return;
  const next = Math.max(0, Math.min(2, state.lane + dir));
  if (next !== state.lane) {
    state.lane = next;
    sfx("move");
  }
}

// --- Simulation ---------------------------------------------------------------------
function step(dt) {
  const v = speed();
  state.distance += v * dt;
  state.dashOffset = (state.dashOffset + v * dt) % 64;
  state.invuln = Math.max(0, state.invuln - dt);
  state.shake = Math.max(0, state.shake - dt * 3);

  // Smoothly slide toward the target lane.
  const target = laneX(state.lane);
  state.x += (target - state.x) * Math.min(1, dt * 14);

  while (state.distance >= state.spawnAt) {
    spawnWave();
    const gap = Math.max(230, 420 - state.distance / 60);
    state.spawnAt += gap + Math.random() * 120;
  }

  for (const o of state.obstacles) o.y += v * dt;
  for (const c of state.pickups) c.y += v * dt;
  state.obstacles = state.obstacles.filter((o) => o.y < H + 100);
  state.pickups = state.pickups.filter((c) => c.y < H + 60);

  // Coin pickup.
  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const c = state.pickups[i];
    if (Math.abs(laneX(c.lane) - state.x) < 34 && Math.abs(c.y - PLAYER_Y) < 40) {
      state.pickups.splice(i, 1);
      state.coins += 1;
      sfx("score");
    }
  }

  // Obstacle collision.
  if (state.invuln <= 0) {
    for (const o of state.obstacles) {
      const ox = laneX(o.lane);
      const halfH = o.kind === "oil" ? 22 : 30;
      if (Math.abs(ox - state.x) < (CART_W + 40) / 2 && Math.abs(o.y - PLAYER_Y) < (CART_H / 2 + halfH)) {
        state.hearts -= 1;
        state.invuln = 1.6;
        state.shake = 1;
        sfx("hit");
        if (state.hearts <= 0) { gameOver(); return; }
        setStatus(`Ouch! ${state.hearts} heart${state.hearts === 1 ? "" : "s"} left.`, "alert");
        break;
      }
    }
  }
  updateHud();
}

// --- Rendering -----------------------------------------------------------------------
function drawObstacle(o) {
  const x = laneX(o.lane);
  if (o.kind === "crate") {
    ctx.fillStyle = "#a16207";
    ctx.fillRect(x - 24, o.y - 24, 48, 48);
    ctx.strokeStyle = "#713f12";
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 24, o.y - 24, 48, 48);
    ctx.beginPath();
    ctx.moveTo(x - 24, o.y - 24);
    ctx.lineTo(x + 24, o.y + 24);
    ctx.moveTo(x + 24, o.y - 24);
    ctx.lineTo(x - 24, o.y + 24);
    ctx.stroke();
  } else if (o.kind === "cone") {
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(x, o.y - 26);
    ctx.lineTo(x + 20, o.y + 22);
    ctx.lineTo(x - 20, o.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f5f5f5";
    ctx.fillRect(x - 11, o.y - 4, 22, 7);
  } else {
    ctx.fillStyle = "rgba(30,30,30,0.95)";
    ctx.beginPath();
    ctx.ellipse(x, o.y, 32, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(96,165,250,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x - 5, o.y - 3, 16, 8, 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function draw() {
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake * 8, (Math.random() - 0.5) * state.shake * 8);

  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(-10, -10, W + 20, H + 20);

  // Roadside + road.
  ctx.fillStyle = "#232323";
  ctx.fillRect(ROAD_X, -10, ROAD_W, H + 20);
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(ROAD_X - 5, -10, 5, H + 20);
  ctx.fillRect(ROAD_X + ROAD_W, -10, 5, H + 20);

  // Scrolling lane dashes.
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 34]);
  ctx.lineDashOffset = -state.dashOffset;
  for (let i = 1; i < 3; i += 1) {
    const x = ROAD_X + LANE_W * i;
    ctx.beginPath();
    ctx.moveTo(x, -40);
    ctx.lineTo(x, H + 40);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;

  // Coins.
  for (const c of state.pickups) {
    const x = laneX(c.lane);
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(x, c.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a16207";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", x, c.y + 1);
  }
  ctx.textBaseline = "alphabetic";

  for (const o of state.obstacles) drawObstacle(o);

  // Player cart (blinks while invulnerable).
  const blink = state.invuln > 0 && Math.floor(state.invuln * 10) % 2 === 0;
  if (!blink) {
    const x = state.x;
    ctx.fillStyle = "#3ecf8e";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x - CART_W / 2, PLAYER_Y - CART_H / 2, CART_W, CART_H, 10);
    else ctx.rect(x - CART_W / 2, PLAYER_Y - CART_H / 2, CART_W, CART_H);
    ctx.fill();
    ctx.fillStyle = "#1c1c1c";
    ctx.fillRect(x - CART_W / 2 + 7, PLAYER_Y - CART_H / 2 + 10, CART_W - 14, 16);
    ctx.fillStyle = "#0f0f0f";
    ctx.fillRect(x - CART_W / 2 - 5, PLAYER_Y - CART_H / 2 + 6, 6, 16);
    ctx.fillRect(x + CART_W / 2 - 1, PLAYER_Y - CART_H / 2 + 6, 6, 16);
    ctx.fillRect(x - CART_W / 2 - 5, PLAYER_Y + CART_H / 2 - 22, 6, 16);
    ctx.fillRect(x + CART_W / 2 - 1, PLAYER_Y + CART_H / 2 - 22, 6, 16);
  }
  ctx.restore();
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

// --- Input ------------------------------------------------------------------------------
let swipeStartX = null;

function pointerPos(event) {
  const rect = els.canvas.getBoundingClientRect();
  const p = event.touches ? event.touches[0] : event;
  return {
    x: ((p.clientX - rect.left) / rect.width) * W,
    y: ((p.clientY - rect.top) / rect.height) * H,
  };
}

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  swipeStartX = pointerPos(event).x;
});
els.canvas.addEventListener("pointerup", (event) => {
  if (swipeStartX === null) return;
  const pos = pointerPos(event);
  const dx = pos.x - swipeStartX;
  swipeStartX = null;
  if (Math.abs(dx) > 24) moveLane(dx > 0 ? 1 : -1);
  else moveLane(pos.x < W / 2 ? -1 : 1); // simple tap: left/right half
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    moveLane(-1);
    event.preventDefault();
  } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    moveLane(1);
    event.preventDefault();
  }
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

updateHud();
els.overlayKicker.textContent = "Lane Rush";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Three hearts, three lanes. Dodge crates, cones and oil slicks; grab coins; survive the speed-up.";
els.overlay.hidden = false;
setStatus("Press Drive to start.");
updatePauseButton();
requestAnimationFrame(frame);