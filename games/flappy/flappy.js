const W = 420;
const H = 560;
const GRAVITY = 1350;
const FLAP_VELOCITY = -420;
const BIRD_X = 110;
const BIRD_R = 13;
const PIPE_W = 62;
const PIPE_GAP = 158;
const PIPE_SPACING = 210;
const SCROLL_SPEED = 150;
const GROUND_H = 56;
const BEST_KEY = "gameitall-flappy-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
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
  phase: "idle", // idle | flying | dead
  paused: false,
  birdY: H / 2,
  velocity: 0,
  pipes: [],
  score: 0,
  distanceToNextPipe: 0,
  shake: 0,
  flash: 0,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  els.best.textContent = localStorage.getItem(BEST_KEY) || "0";
}

function updateHud() {
  els.score.textContent = String(state.score);
}

function spawnPipe() {
  const margin = 70;
  const gapY = margin + Math.random() * (H - GROUND_H - PIPE_GAP - margin * 2);
  state.pipes.push({ x: W + PIPE_W, gapY, scored: false });
}

function start() {
  state.phase = "flying";
  state.paused = false;
  state.birdY = H / 2;
  state.velocity = FLAP_VELOCITY;
  state.pipes = [];
  state.score = 0;
  state.distanceToNextPipe = 120;
  state.shake = 0;
  state.flash = 0;
  els.overlay.hidden = true;
  updateHud();
  setStatus("Flap!");
  updatePauseButton();
  sfx("click");
}

function flap() {
  if (state.phase === "flying" && !state.paused) {
    state.velocity = FLAP_VELOCITY;
    sfx("whoosh");
  }
}

function die() {
  state.phase = "dead";
  state.shake = 0.3;
  state.flash = 0.25;
  sfx("lose");
  const best = Number(localStorage.getItem(BEST_KEY) || "0");
  if (state.score > best) {
    localStorage.setItem(BEST_KEY, String(state.score));
    loadBest();
    els.overlayText.textContent = `You cleared ${state.score} ${state.score === 1 ? "pipe" : "pipes"} — a new best!`;
  } else {
    els.overlayText.textContent = `You cleared ${state.score} ${state.score === 1 ? "pipe" : "pipes"}.`;
  }
  els.overlayKicker.textContent = "Crashed";
  els.overlayTitle.textContent = "Down!";
  els.overlayStart.textContent = "Fly again";
  setStatus("Crashed.", "alert");
  updatePauseButton();
}

function updatePauseButton() {
  els.pause.disabled = state.phase !== "flying";
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function pauseGame() {
  if (state.phase !== "flying" || state.paused) return;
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
  setStatus("Flap!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function step(dt) {
  if (state.paused) return;

  state.shake = Math.max(0, state.shake - dt);
  state.flash = Math.max(0, state.flash - dt);

  if (state.phase === "dead") {
    // Let the bird tumble to the ground before showing the overlay.
    state.velocity += GRAVITY * dt;
    state.birdY = Math.min(H - GROUND_H - BIRD_R, state.birdY + state.velocity * dt);
    if (state.birdY + BIRD_R >= H - GROUND_H) els.overlay.hidden = false;
    return;
  }
  if (state.phase !== "flying") return;

  state.velocity += GRAVITY * dt;
  state.birdY += state.velocity * dt;

  state.distanceToNextPipe -= SCROLL_SPEED * dt;
  if (state.distanceToNextPipe <= 0) {
    spawnPipe();
    state.distanceToNextPipe = PIPE_SPACING;
  }

  for (const pipe of state.pipes) {
    pipe.x -= SCROLL_SPEED * dt;

    if (!pipe.scored && pipe.x + PIPE_W < BIRD_X - BIRD_R) {
      pipe.scored = true;
      state.score += 1;
      updateHud();
      sfx("score");
    }

    const withinX = BIRD_X + BIRD_R > pipe.x && BIRD_X - BIRD_R < pipe.x + PIPE_W;
    if (withinX) {
      const hitTop = state.birdY - BIRD_R < pipe.gapY;
      const hitBottom = state.birdY + BIRD_R > pipe.gapY + PIPE_GAP;
      if (hitTop || hitBottom) {
        die();
        return;
      }
    }
  }

  state.pipes = state.pipes.filter((pipe) => pipe.x > -PIPE_W - 10);

  if (state.birdY + BIRD_R >= H - GROUND_H) {
    state.birdY = H - GROUND_H - BIRD_R;
    die();
    return;
  }
  if (state.birdY - BIRD_R <= 0) {
    state.birdY = BIRD_R;
    state.velocity = 0;
  }
}

/* roundRect fallback for older Safari (pre-2023). Accepts a number or [tl, tr, br, bl]. */
function rr(x, y, w, h, radii) {
  const list = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const cap = Math.min(w / 2, h / 2);
  const [tl, tr, br, bl] = list.map((r) => Math.max(0, Math.min(r, cap)));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  if (state.shake > 0) {
    const magnitude = state.shake * 16;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#101828");
  sky.addColorStop(1, "#1c1c1c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#24b47e";
  for (const pipe of state.pipes) {
    rr(pipe.x, 0, PIPE_W, pipe.gapY, [0, 0, 6, 6]);
    ctx.fill();
    rr(pipe.x, pipe.gapY + PIPE_GAP, PIPE_W, H - GROUND_H - pipe.gapY - PIPE_GAP, [6, 6, 0, 0]);
    ctx.fill();
  }

  ctx.fillStyle = "#2d2d2d";
  ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(0, H - GROUND_H, W, 4);

  const tilt = Math.max(-0.5, Math.min(0.9, state.velocity / 600));
  ctx.save();
  ctx.translate(BIRD_X, state.birdY);
  ctx.rotate(tilt);
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5f5f5";
  ctx.beginPath();
  ctx.arc(5, -4, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(6, -4, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(BIRD_R - 2, -2);
  ctx.lineTo(BIRD_R + 8, 2);
  ctx.lineTo(BIRD_R - 2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${((state.flash / 0.25) * 0.8).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let lastTime = null;
function frame(now) {
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}

function handleTap(event) {
  if (event) event.preventDefault();
  if (state.phase === "flying") flap();
}

els.canvas.addEventListener("pointerdown", handleTap);
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === " " || event.key === "Spacebar" || event.key === "ArrowUp") {
    if (state.phase === "flying" && !state.paused) {
      flap();
      event.preventDefault();
    }
  }
});

els.reset.addEventListener("click", start);
els.overlayStart.addEventListener("click", () => {
  if (state.paused) resumeGame();
  else start();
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
els.overlayKicker.textContent = "Flappy Hop";
els.overlayTitle.textContent = "Ready to fly?";
els.overlayText.textContent = "Each pipe gap you pass is one point.";
els.overlay.hidden = false;
setStatus("Press Play, then tap to flap.");
updatePauseButton();
requestAnimationFrame(frame);
