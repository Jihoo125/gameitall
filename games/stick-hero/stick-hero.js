const W = 560;
const H = 400;
const GROUND = 320;
const BASE_X = 70;
const CHAR_W = 16;
const CHAR_H = 26;
const GROW_SPEED = 260;
const MAX_STICK = 400;
const WALK_SPEED = 260;
const BEST_KEY = "gameitall-stick-hero-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  perfect: document.querySelector("[data-perfect]"),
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
  phase: "idle", // idle | grow | rotate | walk | scroll | fall | over
  platforms: [],
  charX: 0,
  charY: GROUND - CHAR_H,
  charVY: 0,
  stickLen: 0,
  stickAngle: 0,
  walkTarget: 0,
  landingOk: false,
  pendingPerfect: false,
  scrollTotal: 0,
  scrollApplied: 0,
  scrollT: 0,
  score: 0,
  perfects: 0,
  bob: 0,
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
  els.perfect.textContent = String(state.perfects);
}

function spawnNext() {
  const cur = state.platforms[0];
  const w = 40 + Math.random() * 70;
  const maxGap = W - 16 - (cur.x + cur.w) - w;
  const gap = Math.max(40, Math.min(50 + Math.random() * 180, maxGap));
  state.platforms.push({ x: cur.x + cur.w + gap, w });
}

function stickBaseX() {
  return state.charX + CHAR_W;
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.phase = "idle";
  state.platforms = [{ x: BASE_X, w: 80 + Math.random() * 40 }];
  spawnNext();
  state.charX = state.platforms[0].x + state.platforms[0].w - CHAR_W - 4;
  state.charY = GROUND - CHAR_H;
  state.charVY = 0;
  state.stickLen = 0;
  state.stickAngle = 0;
  state.score = 0;
  state.perfects = 0;
  els.overlay.hidden = true;
  updateHud();
  updatePauseButton();
  setStatus("Hold to grow the stick, release to drop it.");
  sfx("click");
}

function pauseGame() {
  if (!state.running || state.paused) return;
  if (state.phase === "grow") releaseStick();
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
  setStatus("Hold to grow the stick, release to drop it.");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function startGrow() {
  if (!state.running || state.paused || state.phase !== "idle") return;
  state.phase = "grow";
  state.stickLen = 0;
  state.stickAngle = 0;
  setStatus("Growing… release to drop.");
}

function releaseStick() {
  if (state.phase !== "grow") return;
  state.phase = "rotate";
  sfx("whoosh");
}

function resolveLanding() {
  const tip = stickBaseX() + state.stickLen;
  const next = state.platforms[1];
  state.landingOk = tip >= next.x && tip <= next.x + next.w;
  if (state.landingOk) {
    state.pendingPerfect = Math.abs(tip - (next.x + next.w / 2)) <= 8;
    state.walkTarget = Math.max(state.charX, next.x + next.w - CHAR_W - 4);
  } else {
    state.pendingPerfect = false;
    state.walkTarget = tip - CHAR_W;
  }
  state.phase = "walk";
}

function finishCrossing() {
  const points = state.pendingPerfect ? 3 : 1;
  state.score += points;
  if (state.pendingPerfect) state.perfects += 1;
  saveBest();
  updateHud();
  sfx(state.pendingPerfect ? "score" : "pop");
  setStatus(state.pendingPerfect ? "Perfect landing! +3" : "Crossed! +1", "good");
  state.phase = "scroll";
  state.scrollT = 0;
  state.scrollApplied = 0;
  state.scrollTotal = state.platforms[1].x - BASE_X;
  state.stickLen = 0;
  state.stickAngle = 0;
}

function endGame() {
  state.running = false;
  state.phase = "over";
  saveBest();
  updatePauseButton();
  sfx("lose");
  els.overlayKicker.textContent = "Run over";
  els.overlayTitle.textContent = "You fell!";
  els.overlayText.textContent = `Score ${state.score} · Perfect ${state.perfects} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("The gap won this time.", "alert");
}

function step(dt) {
  state.bob += dt;
  if (state.phase === "grow") {
    state.stickLen = Math.min(MAX_STICK, state.stickLen + GROW_SPEED * dt);
  } else if (state.phase === "rotate") {
    state.stickAngle += (Math.PI / 2) * (dt / 0.22);
    if (state.stickAngle >= Math.PI / 2) {
      state.stickAngle = Math.PI / 2;
      resolveLanding();
    }
  } else if (state.phase === "walk") {
    state.charX += WALK_SPEED * dt;
    if (state.charX >= state.walkTarget) {
      state.charX = state.walkTarget;
      if (state.landingOk) finishCrossing();
      else {
        state.phase = "fall";
        state.charVY = 0;
        setStatus("Uh oh…", "alert");
      }
    }
  } else if (state.phase === "scroll") {
    state.scrollT += dt;
    const k = Math.min(1, state.scrollT / 0.35);
    const eased = k * k * (3 - 2 * k);
    const applied = state.scrollTotal * eased;
    const dx = applied - state.scrollApplied;
    state.scrollApplied = applied;
    for (const p of state.platforms) p.x -= dx;
    state.charX -= dx;
    if (k >= 1) {
      state.platforms.shift();
      spawnNext();
      state.phase = "idle";
      setStatus("Hold to grow the next bridge.");
    }
  } else if (state.phase === "fall") {
    state.stickAngle = Math.min(Math.PI, state.stickAngle + (Math.PI / 2) * (dt / 0.35));
    state.charVY += 1400 * dt;
    state.charY += state.charVY * dt;
    state.charX += 30 * dt;
    if (state.charY > H + 60) endGame();
  }
}

function drawCharacter(x, y) {
  const bobOffset = state.phase === "walk" ? Math.sin(state.bob * 22) * 1.5 : 0;
  const top = y + bobOffset;
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(x + 2, top, 12, 9);
  ctx.fillStyle = "#f5f5f5";
  ctx.fillRect(x, top + 9, CHAR_W, 12);
  ctx.fillStyle = "#9ca3af";
  ctx.fillRect(x + 1, top + 21, 5, 5);
  ctx.fillRect(x + 10, top + 21, 5, 5);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.font = "700 46px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(String(state.score), W / 2, 24);

  for (let i = 0; i < state.platforms.length; i += 1) {
    const p = state.platforms[i];
    ctx.fillStyle = "#2e2e2e";
    ctx.fillRect(p.x, GROUND, p.w, H - GROUND);
    ctx.fillStyle = "#4a4a4a";
    ctx.fillRect(p.x, GROUND, p.w, 4);
    if (i === 1) {
      ctx.fillStyle = "#3ecf8e";
      ctx.fillRect(p.x + p.w / 2 - 5, GROUND + 6, 10, 4);
    }
  }

  if (state.stickLen > 0) {
    ctx.save();
    ctx.translate(stickBaseX(), GROUND);
    ctx.rotate(state.stickAngle);
    ctx.fillStyle = "#e5e5e5";
    ctx.fillRect(-2, -state.stickLen, 4, state.stickLen);
    ctx.restore();
  }

  if (state.phase !== "over") drawCharacter(state.charX, state.charY);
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
  startGrow();
});
window.addEventListener("pointerup", releaseStick);
window.addEventListener("pointercancel", releaseStick);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (event.key === " " || event.key === "Spacebar") {
    if (!state.running || state.paused || event.repeat) return;
    event.preventDefault();
    startGrow();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "Spacebar") releaseStick();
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
els.overlayKicker.textContent = "Bridge Stretch";
els.overlayTitle.textContent = "Mind the gap";
els.overlayText.textContent = "Hold Space or press & hold the canvas to grow a stick. Release to drop it — land on the next platform, aim for the green center.";
els.overlay.hidden = false;
setStatus("Press Play to start.");
updatePauseButton();
requestAnimationFrame(frame);