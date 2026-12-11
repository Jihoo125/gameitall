const W = 420;
const H = 560;
const TRUNK_W = 70;
const TRUNK_X = (W - TRUNK_W) / 2;
const SEG_H = 72;
const SEG_COUNT = 9;
const GROUND_Y = H - 50;
const PLAYER_W = 34;
const PLAYER_H = 56;
const BRANCH_W = 52;
const TIME_GAIN = 0.12;
const BEST_KEY = "gameitall-timber-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  time: document.querySelector("[data-time]"),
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
  dying: false,
  segments: [],
  playerSide: -1,
  playerX: 0,
  playerY: GROUND_Y - PLAYER_H,
  playerVX: 0,
  playerVY: 0,
  playerRot: 0,
  score: 0,
  time: 1,
  shiftAnim: 0,
  chopFlash: 0,
  deathTimer: 0,
  deathReason: "branch",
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
  els.time.textContent = `${Math.round(state.time * 100)}%`;
}

function makeSegment(safe) {
  if (safe) return { branch: 0 };
  const r = Math.random();
  return { branch: r < 0.3 ? 0 : r < 0.65 ? -1 : 1 };
}

function playerBaseX(side) {
  return side === -1 ? TRUNK_X - PLAYER_W - 2 : TRUNK_X + TRUNK_W + 2;
}

function drainRate() {
  return Math.min(0.55, 0.12 + state.score * 0.004);
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.dying = false;
  state.segments = [];
  for (let i = 0; i < SEG_COUNT; i += 1) state.segments.push(makeSegment(i < 2));
  state.playerSide = -1;
  state.playerX = playerBaseX(-1);
  state.playerY = GROUND_Y - PLAYER_H;
  state.playerVX = 0;
  state.playerVY = 0;
  state.playerRot = 0;
  state.score = 0;
  state.time = 1;
  state.shiftAnim = 0;
  state.chopFlash = 0;
  state.deathTimer = 0;
  els.overlay.hidden = true;
  updateHud();
  updatePauseButton();
  setStatus("Chop! Stay clear of the branches.");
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
  setStatus("Chop! Stay clear of the branches.");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function die(reason) {
  state.dying = true;
  state.deathReason = reason;
  state.deathTimer = 0;
  state.playerVX = state.playerSide * 240;
  state.playerVY = reason === "branch" ? -280 : -160;
  sfx("error");
  setStatus(reason === "branch" ? "A branch got you!" : "Out of time!", "alert");
}

function endGame() {
  state.running = false;
  state.dying = false;
  saveBest();
  updatePauseButton();
  sfx("lose");
  els.overlayKicker.textContent = "Run over";
  els.overlayTitle.textContent = state.deathReason === "branch" ? "Timber! You got hit" : "Out of time";
  els.overlayText.textContent = `Chops ${state.score} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(state.deathReason === "branch" ? "Watch the branches." : "Keep chopping to stay alive.", "alert");
}

function chop(side) {
  if (!state.running || state.paused || state.dying) return;
  state.playerSide = side;
  state.playerX = playerBaseX(side);
  state.playerY = GROUND_Y - PLAYER_H;
  state.chopFlash = 0.12;

  state.segments.shift();
  state.segments.push(makeSegment(false));
  state.shiftAnim = SEG_H;

  if (state.segments[0].branch === side) {
    die("branch");
    return;
  }
  state.score += 1;
  state.time = Math.min(1, state.time + TIME_GAIN);
  sfx("tap");
  updateHud();
}

function step(dt) {
  state.chopFlash = Math.max(0, state.chopFlash - dt);
  state.shiftAnim = Math.max(0, state.shiftAnim - (SEG_H * dt) / 0.09);

  if (state.dying) {
    state.deathTimer += dt;
    state.playerVY += 900 * dt;
    state.playerX += state.playerVX * dt;
    state.playerY += state.playerVY * dt;
    state.playerRot += state.playerVX * dt * 0.012;
    if (state.deathTimer > 0.8) endGame();
    return;
  }

  state.time -= drainRate() * dt;
  if (state.time <= 0) {
    state.time = 0;
    updateHud();
    die("time");
    return;
  }
  updateHud();
}

function drawSegment(i) {
  const seg = state.segments[i];
  const top = GROUND_Y - (i + 1) * SEG_H - state.shiftAnim;
  if (top > H || top + SEG_H < 0) return;
  ctx.fillStyle = i % 2 === 0 ? "#a0673a" : "#96602f";
  ctx.fillRect(TRUNK_X, top, TRUNK_W, SEG_H);
  ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
  ctx.fillRect(TRUNK_X, top + SEG_H - 3, TRUNK_W, 3);

  if (seg.branch !== 0) {
    const by = top + SEG_H / 2 - 11;
    const bx = seg.branch === -1 ? TRUNK_X - BRANCH_W : TRUNK_X + TRUNK_W;
    ctx.fillStyle = "#8a5a2b";
    ctx.fillRect(bx, by, BRANCH_W, 22);
    ctx.fillStyle = "#3ecf8e";
    const leafX = seg.branch === -1 ? bx - 12 : bx + BRANCH_W;
    ctx.fillRect(leafX, by - 6, 14, 34);
  }
}

function drawPlayer() {
  const px = state.playerX;
  const py = state.playerY;
  ctx.save();
  if (state.dying) {
    ctx.translate(px + PLAYER_W / 2, py + PLAYER_H / 2);
    ctx.rotate(state.playerRot);
    ctx.translate(-(px + PLAYER_W / 2), -(py + PLAYER_H / 2));
  }
  ctx.fillStyle = "#3f3f46";
  ctx.fillRect(px + 5, py + 40, 9, 16);
  ctx.fillRect(px + PLAYER_W - 14, py + 40, 9, 16);
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(px + 2, py + 18, PLAYER_W - 4, 24);
  ctx.fillStyle = "#e8b98c";
  ctx.fillRect(px + 9, py + 2, PLAYER_W - 18, 16);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(px + 7, py - 2, PLAYER_W - 14, 6);

  const dir = state.playerSide === -1 ? 1 : -1;
  const lunge = state.chopFlash > 0 ? 7 : 0;
  const hx = px + PLAYER_W / 2 + dir * lunge;
  ctx.fillStyle = "#8b5a2b";
  ctx.fillRect(dir === 1 ? hx : hx - 22, py + 24, 22, 4);
  ctx.fillStyle = "#d1d5db";
  ctx.fillRect(dir === 1 ? hx + 22 : hx - 30, py + 17, 8, 17);
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.font = "700 52px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(String(state.score), W / 2, 44);

  for (let i = state.segments.length - 1; i >= 0; i -= 1) drawSegment(i);

  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = "#3a3a3a";
  ctx.fillRect(0, GROUND_Y, W, 3);

  drawPlayer();

  const barX = 20;
  const barW = W - 40;
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(barX, 16, barW, 12);
  const frac = Math.max(0, Math.min(1, state.time));
  ctx.fillStyle = frac > 0.5 ? "#3ecf8e" : frac > 0.25 ? "#f59e0b" : "#ef4444";
  ctx.fillRect(barX, 16, barW * frac, 12);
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
  const x = ((event.clientX - rect.left) / rect.width) * W;
  chop(x < W / 2 ? -1 : 1);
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
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    event.preventDefault();
    chop(-1);
  } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    event.preventDefault();
    chop(1);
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
els.overlayKicker.textContent = "Timber Chop";
els.overlayTitle.textContent = "Chop fast, dodge branches";
els.overlayText.textContent = "Tap the left or right side (or ← / →) to chop from that side. A branch on your side ends the run — every chop buys a little time.";
els.overlay.hidden = false;
setStatus("Press Play to start.");
updatePauseButton();
requestAnimationFrame(frame);