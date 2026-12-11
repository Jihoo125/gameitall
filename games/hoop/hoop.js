/* Hoop Shot — drag-to-sling basketball with rim physics, 60s rounds. */
const W = 480;
const H = 560;
const BALL_R = 13;
const GRAVITY = 1300;
const START_X = W / 2;
const START_Y = H - 70;
const RIM_Y = 170;
const RIM_HALF = 36;
const POWER_K = 4.4;
const MAX_POWER = 1080;
const ROUND_TIME = 60;
const BEST_KEY = "gameitall-hoop-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  time: document.querySelector("[data-time]"),
  streak: document.querySelector("[data-streak]"),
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
  phase: "ready",       // ready | flying | between
  ball: { x: START_X, y: START_Y, vx: 0, vy: 0 },
  drag: null,           // {sx, sy, cx, cy}
  touchedRim: false,
  scored: false,
  flightTime: 0,
  resetTimer: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  timeLeft: ROUND_TIME,
  hoopT: 0,
  hoopAmp: 0,
  hoopX: W / 2,
  floats: [],           // {x, y, text, t, color}
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.time.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
  els.streak.textContent = String(state.streak);
  els.best.textContent = String(best);
}

function addFloat(text, color) {
  state.floats.push({ x: state.hoopX, y: RIM_Y - 30, text, t: 0, color });
}

// --- Game flow ---------------------------------------------------------------
function resetBall() {
  state.ball.x = START_X;
  state.ball.y = START_Y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.touchedRim = false;
  state.scored = false;
  state.flightTime = 0;
  state.phase = "ready";
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.timeLeft = ROUND_TIME;
  state.hoopT = 0;
  state.hoopAmp = 0;
  state.hoopX = W / 2;
  state.floats = [];
  state.drag = null;
  resetBall();
  els.overlay.hidden = true;
  setStatus("Drag back from the ball, release to shoot.");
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
  state.drag = null;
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
  setStatus("Keep shooting!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function endRound() {
  state.running = false;
  const isBest = state.score > best;
  if (isBest) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  sfx(isBest ? "win" : "lose");
  updateHud();
  els.overlayKicker.textContent = "Buzzer";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Round over";
  els.overlayText.textContent = `${state.score} points, best streak ${state.bestStreak}. Best score ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(`Time! Final score ${state.score}.`, isBest ? "good" : undefined);
  updatePauseButton();
}

// --- Shooting ------------------------------------------------------------------
function launchVelocity() {
  const d = state.drag;
  let vx = (d.sx - d.cx) * POWER_K;
  let vy = (d.sy - d.cy) * POWER_K;
  const mag = Math.hypot(vx, vy);
  if (mag > MAX_POWER) {
    vx = (vx / mag) * MAX_POWER;
    vy = (vy / mag) * MAX_POWER;
  }
  return { vx, vy, mag };
}

function shoot() {
  const v = launchVelocity();
  if (v.mag < 70) return; // too weak, treat as cancelled
  state.ball.vx = v.vx;
  state.ball.vy = v.vy;
  state.phase = "flying";
  state.touchedRim = false;
  state.scored = false;
  state.flightTime = 0;
  sfx("whoosh");
}

function registerScore() {
  state.scored = true;
  const swish = !state.touchedRim;
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  const bonus = state.streak >= 3 ? Math.min(3, state.streak - 2) : 0;
  const pts = (swish ? 3 : 2) + bonus;
  state.score += pts;
  addFloat(swish ? `SWISH +${pts}` : `+${pts}`, swish ? "#3ecf8e" : "#f5f5f5");
  if (bonus) setStatus(`${swish ? "Swish" : "Rim-in"}! Streak bonus +${bonus}.`, "good");
  else setStatus(swish ? "Swish! +3" : "Off the rim and in! +2", "good");
  sfx(swish ? "match" : "score");
  updateHud();
}

function registerMiss() {
  if (state.streak > 0) setStatus("Miss — streak reset.", "alert");
  else setStatus("Missed. Adjust your drag.");
  state.streak = 0;
  sfx("error");
  updateHud();
}

// --- Simulation ------------------------------------------------------------------
function bounceOffPoint(px, py) {
  const b = state.ball;
  const dx = b.x - px;
  const dy = b.y - py;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = BALL_R + 4 - d;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const dot = b.vx * nx + b.vy * ny;
  if (dot < 0) {
    b.vx -= 2 * dot * nx;
    b.vy -= 2 * dot * ny;
    b.vx *= 0.55;
    b.vy *= 0.55;
  }
  state.touchedRim = true;
  sfx("hit");
}

function stepBall(dt) {
  const b = state.ball;
  const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 6));
  const sub = dt / steps;
  const boardX = state.hoopX + RIM_HALF + 10;

  for (let i = 0; i < steps; i += 1) {
    const prevY = b.y;
    b.vy += GRAVITY * sub;
    b.x += b.vx * sub;
    b.y += b.vy * sub;

    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * 0.6; }
    if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) * 0.6; }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.6; }

    // Backboard.
    if (b.x + BALL_R > boardX && b.x - BALL_R < boardX + 6 && b.y > RIM_Y - 84 && b.y < RIM_Y + 4) {
      if (b.vx > 0) {
        b.x = boardX - BALL_R;
        b.vx = -Math.abs(b.vx) * 0.55;
        state.touchedRim = true;
        sfx("hit");
      }
    }

    // Rim endpoints.
    for (const px of [state.hoopX - RIM_HALF, state.hoopX + RIM_HALF]) {
      if (Math.hypot(b.x - px, b.y - RIM_Y) < BALL_R + 4) bounceOffPoint(px, RIM_Y);
    }

    // Scoring: crossing the rim plane downward, inside the cylinder.
    if (!state.scored && b.vy > 0 && prevY <= RIM_Y && b.y > RIM_Y && Math.abs(b.x - state.hoopX) < RIM_HALF - 8) {
      registerScore();
    }
  }

  state.flightTime += dt;
  if (b.y > H + BALL_R * 2 || state.flightTime > 6) {
    if (!state.scored) registerMiss();
    state.phase = "between";
    state.resetTimer = 0.45;
  }
}

function step(dt) {
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) { endRound(); return; }

  // Hoop drifts side to side once the streak heats up.
  const targetAmp = state.streak >= 3 ? Math.min(130, 24 + state.streak * 12) : 0;
  state.hoopAmp += (targetAmp - state.hoopAmp) * Math.min(1, dt * 2);
  state.hoopT += dt * (1.1 + state.streak * 0.06);
  state.hoopX = W / 2 + Math.sin(state.hoopT) * state.hoopAmp;

  if (state.phase === "flying") stepBall(dt);
  else if (state.phase === "between") {
    state.resetTimer -= dt;
    if (state.resetTimer <= 0) resetBall();
  }

  for (const f of state.floats) f.t += dt;
  state.floats = state.floats.filter((f) => f.t < 1.1);
  updateHud();
}

// --- Rendering ---------------------------------------------------------------------
function drawHoop() {
  const hx = state.hoopX;
  const boardX = hx + RIM_HALF + 10;
  // Backboard.
  ctx.fillStyle = "#e5e7eb";
  ctx.fillRect(boardX, RIM_Y - 84, 6, 88);
  ctx.fillStyle = "#9ca3af";
  ctx.fillRect(boardX + 6, RIM_Y - 60, 4, 40);
  // Net.
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    const topX = hx - RIM_HALF + t * RIM_HALF * 2;
    const botX = hx - RIM_HALF * 0.5 + t * RIM_HALF;
    ctx.beginPath();
    ctx.moveTo(topX, RIM_Y);
    ctx.lineTo(botX, RIM_Y + 34);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(hx - RIM_HALF * 0.62, RIM_Y + 18);
  ctx.lineTo(hx + RIM_HALF * 0.62, RIM_Y + 18);
  ctx.stroke();
  // Rim.
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hx - RIM_HALF, RIM_Y);
  ctx.lineTo(hx + RIM_HALF, RIM_Y);
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  for (const px of [hx - RIM_HALF, hx + RIM_HALF]) {
    ctx.beginPath();
    ctx.arc(px, RIM_Y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(x, y) {
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(28,28,28,0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - BALL_R, y);
  ctx.lineTo(x + BALL_R, y);
  ctx.moveTo(x, y - BALL_R);
  ctx.lineTo(x, y + BALL_R);
  ctx.stroke();
}

function drawTrajectory() {
  if (!state.drag || state.phase !== "ready") return;
  const v = launchVelocity();
  if (v.mag < 70) return;
  let x = START_X;
  let y = START_Y;
  let vx = v.vx;
  let vy = v.vy;
  ctx.fillStyle = "rgba(62,207,142,0.65)";
  const dt = 0.045;
  for (let i = 0; i < 26; i += 1) {
    vy += GRAVITY * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < 0 || x > W || y > H) break;
    ctx.globalAlpha = 1 - i / 30;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Drag indicator line.
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(state.drag.cx, state.drag.cy);
  ctx.lineTo(state.drag.sx, state.drag.sy);
  ctx.stroke();
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Floor.
  ctx.fillStyle = "#242424";
  ctx.fillRect(0, H - 26, W, 26);
  ctx.strokeStyle = "rgba(62,207,142,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - 26);
  ctx.lineTo(W, H - 26);
  ctx.stroke();

  drawHoop();
  drawTrajectory();
  if (state.phase !== "between") drawBall(state.ball.x, state.ball.y);

  for (const f of state.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.fillStyle = f.color;
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.text, f.x, f.y - f.t * 40);
  }
  ctx.globalAlpha = 1;

  // Streak heat indicator.
  if (state.streak >= 3 && state.running) {
    ctx.fillStyle = "#3ecf8e";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`ON FIRE x${state.streak}`, 12, 24);
  }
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

// --- Input ---------------------------------------------------------------------------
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
  if (!state.running || state.paused || state.phase !== "ready") return;
  const p = pointerPos(event);
  state.drag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y };
});
els.canvas.addEventListener("pointermove", (event) => {
  if (!state.drag) return;
  const p = pointerPos(event);
  state.drag.cx = p.x;
  state.drag.cy = p.y;
});
window.addEventListener("pointerup", () => {
  if (!state.drag) return;
  if (state.running && !state.paused && state.phase === "ready") shoot();
  state.drag = null;
});
window.addEventListener("pointercancel", () => { state.drag = null; });

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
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
els.overlayKicker.textContent = "Hoop Shot";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "60 seconds on the clock. Drag back to aim, release to fire. Swishes score 3, rim-in 2, streaks add bonuses — and the hoop starts moving.";
els.overlay.hidden = false;
setStatus("Press Shoot to start.");
updatePauseButton();
requestAnimationFrame(frame);