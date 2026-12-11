/* Sky Hop — doodle-jump style climber with wrapping edges and platform types. */
const W = 420;
const H = 560;
const PLAYER_R = 14;
const PLAT_W = 68;
const PLAT_H = 14;
const GRAVITY = 1350;
const BOUNCE_VY = -640;
const SPRING_VY = -1080;
const MOVE_SPEED = 330;
const BEST_KEY = "gameitall-doodle-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  height: document.querySelector("[data-height]"),
  hops: document.querySelector("[data-hops]"),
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
  x: W / 2,
  y: H - 120,
  vy: BOUNCE_VY,
  cameraY: 0,        // world y at top of screen (decreases as we climb)
  maxHeight: 0,
  hops: 0,
  platforms: [],     // {x,y,type,vx,broken,phase}
  topGenerated: 0,   // world y of highest platform generated
  keys: { left: false, right: false },
  pointerX: null,
  squash: 0,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function heightMeters() { return Math.floor(state.maxHeight / 10); }

function updateHud() {
  els.height.textContent = `${heightMeters()} m`;
  els.hops.textContent = String(state.hops);
  els.best.textContent = `${best} m`;
}

// --- Platform generation ------------------------------------------------------
function pickType(worldY) {
  const climbed = -worldY;
  const roll = Math.random();
  const hard = Math.min(0.5, climbed / 12000);
  if (roll < 0.08) return "spring";
  if (roll < 0.08 + 0.14 + hard * 0.3) return "moving";
  if (roll < 0.22 + 0.16 + hard * 0.5) return "breakable";
  return "normal";
}

function addPlatform(y, forceNormal) {
  const type = forceNormal ? "normal" : pickType(y);
  const x = 10 + Math.random() * (W - PLAT_W - 20);
  state.platforms.push({
    x, y, type,
    vx: type === "moving" ? (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 70) : 0,
    broken: false,
    breakT: 0,
    phase: Math.random() * Math.PI * 2,
  });
}

function generateUpTo(worldY) {
  while (state.topGenerated > worldY) {
    const climbed = -state.topGenerated;
    const gap = 52 + Math.random() * Math.min(58, 30 + climbed / 200);
    state.topGenerated -= gap;
    addPlatform(state.topGenerated, false);
  }
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.x = W / 2;
  state.y = H - 120;
  state.vy = BOUNCE_VY;
  state.cameraY = 0;
  state.maxHeight = 0;
  state.hops = 0;
  state.platforms = [];
  state.pointerX = null;
  // Guaranteed starting staircase.
  addPlatform(H - 60, true);
  state.platforms[0].x = W / 2 - PLAT_W / 2;
  state.topGenerated = H - 60;
  for (let i = 1; i < 9; i += 1) {
    state.topGenerated -= 62;
    addPlatform(state.topGenerated, i < 3);
  }
  generateUpTo(-H);
  els.overlay.hidden = true;
  setStatus("Climb as high as you can!");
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
  setStatus("Keep climbing!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function gameOver() {
  state.running = false;
  const h = heightMeters();
  const isBest = h > best;
  if (isBest) {
    best = h;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  sfx("lose");
  updateHud();
  els.overlayKicker.textContent = "You fell";
  els.overlayTitle.textContent = isBest ? "New best height!" : "Game over";
  els.overlayText.textContent = `You climbed ${h} m with ${state.hops} hops. Best ${best} m.`;
  els.overlayStart.textContent = "Hop again";
  els.overlay.hidden = false;
  setStatus(`Fell at ${h} m.`, "alert");
  updatePauseButton();
}

// --- Simulation ----------------------------------------------------------------
function step(dt) {
  // Horizontal control: keys take priority, otherwise glide toward pointer.
  let vx = 0;
  if (state.keys.left) vx -= MOVE_SPEED;
  if (state.keys.right) vx += MOVE_SPEED;
  if (vx === 0 && state.pointerX !== null) {
    const delta = state.pointerX - state.x;
    vx = Math.max(-MOVE_SPEED, Math.min(MOVE_SPEED, delta * 8));
  }
  state.x += vx * dt;
  if (state.x < -PLAYER_R) state.x = W + PLAYER_R;
  if (state.x > W + PLAYER_R) state.x = -PLAYER_R;

  const prevY = state.y;
  state.vy += GRAVITY * dt;
  state.y += state.vy * dt;
  state.squash = Math.max(0, state.squash - dt * 4);

  // Moving platforms patrol; broken ones crumble away.
  for (const p of state.platforms) {
    if (p.type === "moving" && !p.broken) {
      p.x += p.vx * dt;
      if (p.x < 6) { p.x = 6; p.vx = Math.abs(p.vx); }
      if (p.x > W - PLAT_W - 6) { p.x = W - PLAT_W - 6; p.vx = -Math.abs(p.vx); }
    }
    if (p.broken) p.breakT += dt;
  }

  // Land only while falling, crossing the platform top this frame.
  if (state.vy > 0) {
    for (const p of state.platforms) {
      if (p.broken) continue;
      const top = p.y;
      if (
        prevY + PLAYER_R <= top + 6 &&
        state.y + PLAYER_R >= top &&
        state.x + PLAYER_R * 0.7 > p.x &&
        state.x - PLAYER_R * 0.7 < p.x + PLAT_W
      ) {
        state.y = top - PLAYER_R;
        if (p.type === "breakable") {
          p.broken = true;
          sfx("error");
          // No bounce — the platform gives way.
        } else {
          state.vy = p.type === "spring" ? SPRING_VY : BOUNCE_VY;
          state.hops += 1;
          state.squash = 1;
          sfx(p.type === "spring" ? "whoosh" : "tap");
        }
        break;
      }
    }
  }

  // Camera follows upward only.
  const screenY = state.y - state.cameraY;
  if (screenY < H * 0.42) state.cameraY = state.y - H * 0.42;
  state.maxHeight = Math.max(state.maxHeight, -(state.y - (H - 120)));

  generateUpTo(state.cameraY - 120);
  state.platforms = state.platforms.filter((p) => p.y - state.cameraY < H + 60 && p.breakT < 0.5);

  if (state.y - state.cameraY > H + PLAYER_R * 2) { gameOver(); return; }
  updateHud();
}

// --- Rendering -------------------------------------------------------------------
const PLAT_COLORS = { normal: "#3ecf8e", moving: "#60a5fa", breakable: "#a16207", spring: "#3ecf8e" };

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Faint altitude stripes for a sense of motion.
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  const stripe = 80;
  const start = Math.floor(state.cameraY / stripe) * stripe;
  for (let y = start; y < state.cameraY + H + stripe; y += stripe) {
    const sy = y - state.cameraY;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(W, sy);
    ctx.stroke();
  }

  for (const p of state.platforms) {
    const sy = p.y - state.cameraY;
    if (sy < -30 || sy > H + 30) continue;
    ctx.save();
    if (p.broken) {
      ctx.globalAlpha = Math.max(0, 1 - p.breakT * 2.4);
      ctx.translate(0, p.breakT * 160);
    }
    ctx.fillStyle = PLAT_COLORS[p.type];
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(p.x, sy, PLAT_W, PLAT_H, 7);
    else ctx.rect(p.x, sy, PLAT_W, PLAT_H);
    ctx.fill();
    if (p.type === "breakable") {
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + PLAT_W * 0.35, sy + 2);
      ctx.lineTo(p.x + PLAT_W * 0.5, sy + PLAT_H - 2);
      ctx.lineTo(p.x + PLAT_W * 0.65, sy + 3);
      ctx.stroke();
    }
    if (p.type === "spring") {
      // Little yellow coil sitting on the platform.
      ctx.fillStyle = "#facc15";
      ctx.fillRect(p.x + PLAT_W / 2 - 8, sy - 10, 16, 10);
      ctx.strokeStyle = "#1c1c1c";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x + PLAT_W / 2 - 8, sy - 6);
      ctx.lineTo(p.x + PLAT_W / 2 + 8, sy - 6);
      ctx.moveTo(p.x + PLAT_W / 2 - 8, sy - 3);
      ctx.lineTo(p.x + PLAT_W / 2 + 8, sy - 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Player: round hopper with eyes, squashing on landing.
  const sy = state.y - state.cameraY;
  const squashX = 1 + state.squash * 0.25;
  const squashY = 1 - state.squash * 0.25;
  ctx.save();
  ctx.translate(state.x, sy);
  ctx.scale(squashX, squashY);
  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1c1c1c";
  ctx.beginPath();
  ctx.arc(-5, -3, 3, 0, Math.PI * 2);
  ctx.arc(5, -3, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1c1c1c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 3, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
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

// --- Input ---------------------------------------------------------------------
function pointerToX(event) {
  const rect = els.canvas.getBoundingClientRect();
  const p = event.touches ? event.touches[0] : event;
  return ((p.clientX - rect.left) / rect.width) * W;
}

els.canvas.addEventListener("pointermove", (event) => { state.pointerX = pointerToX(event); });
els.canvas.addEventListener("pointerdown", (event) => { event.preventDefault(); state.pointerX = pointerToX(event); });
els.canvas.addEventListener("pointerleave", () => { state.pointerX = null; });

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    state.keys.left = true;
    state.pointerX = null;
    event.preventDefault();
  } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    state.keys.right = true;
    state.pointerX = null;
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") state.keys.left = false;
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") state.keys.right = false;
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

updateHud();
els.overlayKicker.textContent = "Sky Hop";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Bounce upward forever. Green is solid, blue moves, brown crumbles, yellow springs launch you high.";
els.overlay.hidden = false;
setStatus("Press Hop to start.");
updatePauseButton();
requestAnimationFrame(frame);