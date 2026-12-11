const W = 640;
const H = 420;
const PADDLE_W = 92;
const PADDLE_H = 12;
const BALL_R = 7;
const COLS = 8;
const ROWS = 5;
const BRICK_GAP = 6;
const BRICK_TOP = 54;
const BRICK_H = 20;
const BEST_KEY = "gameitall-breakout-best";

const ROW_COLORS = ["#3ecf8e", "#22c55e", "#f59e0b", "#f97316", "#ef4444"];

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  lives: document.querySelector("[data-lives]"),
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

const sfx = (n) => {
  if (window.GameSfx) window.GameSfx.play(n);
};

const state = {
  running: false,
  paused: false,
  ballLive: false,
  paddleX: W / 2 - PADDLE_W / 2,
  ballX: W / 2,
  ballY: H - 60,
  ballVX: 0,
  ballVY: 0,
  bricks: [],
  particles: [],
  paddleFlash: 0,
  score: 0,
  lives: 3,
  level: 1,
  keys: { left: false, right: false },
  pointerX: null,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  els.best.textContent = localStorage.getItem(BEST_KEY) || "0";
}

function saveBest() {
  const best = Number(localStorage.getItem(BEST_KEY) || "0");
  if (state.score > best) {
    localStorage.setItem(BEST_KEY, String(state.score));
    loadBest();
  }
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.lives.textContent = String(state.lives);
  els.level.textContent = String(state.level);
}

/* Deterministic per-level layouts: each pattern decides which cells of the
   ROWS x COLS grid hold a brick. Later cycles reinforce the top row. */
const PATTERNS = [
  { name: "Full Grid", keep: () => true },
  { name: "Checkerboard", keep: (row, col) => (row + col) % 2 === 0 },
  { name: "Pyramid", keep: (row, col) => Math.abs(col - (COLS - 1) / 2) <= row + 0.5 },
  { name: "Diamond", keep: (row, col) => Math.abs(col - (COLS - 1) / 2) + Math.abs(row - (ROWS - 1) / 2) <= (COLS - 1) / 2 },
  { name: "Columns", keep: (row, col) => col % 2 === 0 },
  { name: "Fortress", keep: (row, col) => row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1 },
  { name: "Zigzag", keep: (row, col) => (col + row) % 4 < 2 },
  { name: "Cluster", keep: (row, col) => Math.abs(col - (COLS - 1) / 2) <= 2.5 && Math.abs(row - (ROWS - 1) / 2) <= 1.5 },
  { name: "Delta", keep: (row, col) => Math.abs(col - (COLS - 1) / 2) <= (ROWS - 1 - row) + 0.5 },
  { name: "Stripes", keep: (row) => row % 2 === 0 },
];

function currentPattern() {
  return PATTERNS[(state.level - 1) % PATTERNS.length];
}

function buildBricks() {
  state.bricks = [];
  const pattern = currentPattern();
  const cycle = Math.floor((state.level - 1) / PATTERNS.length);
  const brickW = (W - 24 - BRICK_GAP * (COLS - 1)) / COLS;
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (!pattern.keep(row, col) && !(cycle > 0 && row === 0)) continue;
      state.bricks.push({
        x: 12 + col * (brickW + BRICK_GAP),
        y: BRICK_TOP + row * (BRICK_H + BRICK_GAP),
        w: brickW,
        h: BRICK_H,
        alive: true,
        color: ROW_COLORS[row],
        points: (ROWS - row) * 10,
      });
    }
  }
}

function launchBall() {
  state.ballLive = true;
  state.ballX = state.paddleX + PADDLE_W / 2;
  state.ballY = H - 40 - BALL_R;
  const speed = 280 + (state.level - 1) * 30;
  const angle = -Math.PI / 2 + (Math.random() * 0.5 - 0.25);
  state.ballVX = Math.cos(angle) * speed;
  state.ballVY = Math.sin(angle) * speed;
}

function resetBallOnPaddle() {
  state.ballLive = false;
  state.ballX = state.paddleX + PADDLE_W / 2;
  state.ballY = H - 40 - BALL_R;
}

function startGame() {
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.paddleX = W / 2 - PADDLE_W / 2;
  state.particles = [];
  state.paddleFlash = 0;
  buildBricks();
  resetBallOnPaddle();
  state.running = true;
  state.paused = false;
  els.overlay.hidden = true;
  updateHud();
  setStatus(`Level 1 — ${currentPattern().name} — click or press Space to launch.`);
  updatePauseButton();
  sfx("click");
}

function nextLevel() {
  state.level += 1;
  buildBricks();
  resetBallOnPaddle();
  updateHud();
  setStatus(`Level ${state.level} — ${currentPattern().name} — click or press Space to launch.`, "good");
  sfx("score");
}

function loseLife() {
  state.lives -= 1;
  updateHud();
  sfx("lose");
  if (state.lives <= 0) {
    state.running = false;
    saveBest();
    els.overlayKicker.textContent = "Game over";
    els.overlayTitle.textContent = "Out of lives";
    els.overlayText.textContent = `Final score ${state.score} on level ${state.level}.`;
    els.overlayStart.textContent = "Play again";
    els.overlay.hidden = false;
    setStatus("Game over.", "alert");
    updatePauseButton();
    return;
  }
  resetBallOnPaddle();
  setStatus(`${state.lives} ${state.lives === 1 ? "life" : "lives"} left — launch when ready.`, "alert");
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
  setStatus(state.ballLive ? "Keep it bouncing!" : "Click or press Space to launch.");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function burstBrick(brick) {
  for (let i = 0; i < 6; i += 1) {
    if (state.particles.length >= 120) break;
    const ttl = 0.4 + Math.random() * 0.25;
    state.particles.push({
      x: brick.x + brick.w / 2,
      y: brick.y + brick.h / 2,
      vx: (Math.random() - 0.5) * 260,
      vy: (Math.random() - 0.7) * 220,
      size: 3 + Math.random() * 3,
      life: ttl,
      ttl,
      color: brick.color,
    });
  }
}

function step(dt) {
  state.paddleFlash = Math.max(0, state.paddleFlash - dt);
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  const paddleSpeed = 460;
  if (state.keys.left) state.paddleX -= paddleSpeed * dt;
  if (state.keys.right) state.paddleX += paddleSpeed * dt;
  if (state.pointerX !== null) state.paddleX = state.pointerX - PADDLE_W / 2;
  state.paddleX = Math.max(0, Math.min(W - PADDLE_W, state.paddleX));

  if (!state.ballLive) {
    state.ballX = state.paddleX + PADDLE_W / 2;
    state.ballY = H - 40 - BALL_R;
    return;
  }

  state.ballX += state.ballVX * dt;
  state.ballY += state.ballVY * dt;

  if (state.ballX - BALL_R <= 0) {
    state.ballX = BALL_R;
    state.ballVX = Math.abs(state.ballVX);
    sfx("tick");
  } else if (state.ballX + BALL_R >= W) {
    state.ballX = W - BALL_R;
    state.ballVX = -Math.abs(state.ballVX);
    sfx("tick");
  }
  if (state.ballY - BALL_R <= 0) {
    state.ballY = BALL_R;
    state.ballVY = Math.abs(state.ballVY);
    sfx("tick");
  }

  const paddleTop = H - 28;
  if (
    state.ballVY > 0 &&
    state.ballY + BALL_R >= paddleTop &&
    state.ballY + BALL_R <= paddleTop + PADDLE_H + 10 &&
    state.ballX >= state.paddleX - BALL_R &&
    state.ballX <= state.paddleX + PADDLE_W + BALL_R
  ) {
    const relative = (state.ballX - (state.paddleX + PADDLE_W / 2)) / (PADDLE_W / 2);
    const clamped = Math.max(-1, Math.min(1, relative));
    const speed = Math.min(540, Math.hypot(state.ballVX, state.ballVY) * 1.02);
    const angle = -Math.PI / 2 + clamped * 0.9;
    state.ballVX = Math.cos(angle) * speed;
    state.ballVY = Math.sin(angle) * speed;
    state.ballY = paddleTop - BALL_R;
    state.paddleFlash = 0.15;
    sfx("hit");
  }

  for (const brick of state.bricks) {
    if (!brick.alive) continue;
    if (
      state.ballX + BALL_R > brick.x &&
      state.ballX - BALL_R < brick.x + brick.w &&
      state.ballY + BALL_R > brick.y &&
      state.ballY - BALL_R < brick.y + brick.h
    ) {
      brick.alive = false;
      state.score += brick.points;
      updateHud();
      burstBrick(brick);
      sfx("pop");

      const overlapLeft = state.ballX + BALL_R - brick.x;
      const overlapRight = brick.x + brick.w - (state.ballX - BALL_R);
      const overlapTop = state.ballY + BALL_R - brick.y;
      const overlapBottom = brick.y + brick.h - (state.ballY - BALL_R);
      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
      if (minOverlap === overlapTop) state.ballVY = -Math.abs(state.ballVY);
      else if (minOverlap === overlapBottom) state.ballVY = Math.abs(state.ballVY);
      else if (minOverlap === overlapLeft) state.ballVX = -Math.abs(state.ballVX);
      else state.ballVX = Math.abs(state.ballVX);

      if (state.bricks.every((b) => !b.alive)) {
        sfx("win");
        nextLevel();
      }
      break;
    }
  }

  if (state.ballY - BALL_R > H) {
    loseLife();
  }
}

/* roundRect fallback for older Safari (pre-2023). */
function rr(x, y, w, h, r) {
  const cap = Math.min(w / 2, h / 2, r);
  ctx.beginPath();
  ctx.moveTo(x + cap, y);
  ctx.arcTo(x + w, y, x + w, y + h, cap);
  ctx.arcTo(x + w, y + h, x, y + h, cap);
  ctx.arcTo(x, y + h, x, y, cap);
  ctx.arcTo(x, y, x + w, y, cap);
  ctx.closePath();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  for (const brick of state.bricks) {
    if (!brick.alive) continue;
    ctx.fillStyle = brick.color;
    rr(brick.x, brick.y, brick.w, brick.h, 4);
    ctx.fill();
  }

  ctx.fillStyle = state.paddleFlash > 0 ? "#3ecf8e" : "#f5f5f5";
  rr(state.paddleX, H - 28, PADDLE_W, PADDLE_H, 6);
  ctx.fill();

  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
  ctx.fill();

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.ttl);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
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

function pointerToX(event) {
  const rect = els.canvas.getBoundingClientRect();
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  return ((clientX - rect.left) / rect.width) * W;
}

function tryLaunch() {
  if (state.running && !state.paused && !state.ballLive) launchBall();
}

els.canvas.addEventListener("mousemove", (event) => {
  state.pointerX = pointerToX(event);
});
els.canvas.addEventListener("mouseleave", () => {
  state.pointerX = null;
});
els.canvas.addEventListener("click", tryLaunch);
els.canvas.addEventListener("touchmove", (event) => {
  event.preventDefault();
  state.pointerX = pointerToX(event);
}, { passive: false });
els.canvas.addEventListener("touchstart", (event) => {
  event.preventDefault();
  state.pointerX = pointerToX(event);
  tryLaunch();
}, { passive: false });

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === "ArrowLeft") {
    state.keys.left = true;
    state.pointerX = null;
    event.preventDefault();
  } else if (event.key === "ArrowRight") {
    state.keys.right = true;
    state.pointerX = null;
    event.preventDefault();
  } else if (event.key === " " || event.key === "Spacebar") {
    tryLaunch();
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft") state.keys.left = false;
  if (event.key === "ArrowRight") state.keys.right = false;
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

updateHud();
loadBest();
buildBricks();
resetBallOnPaddle();
els.overlayKicker.textContent = "Breakout";
els.overlayTitle.textContent = "Smash the wall";
els.overlayText.textContent = "Clear all 40 bricks to advance. You have 3 lives.";
els.overlay.hidden = false;
setStatus("Press Play to start.");
updatePauseButton();
requestAnimationFrame(frame);
