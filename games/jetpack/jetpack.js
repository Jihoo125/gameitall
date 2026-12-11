/* Cave Fly — hold-to-thrust cave flyer with procedural tunnel + pillars. */
const W = 640;
const H = 400;
const SEG_W = 16;            // width of one cave column sample
const PLAYER_X = 140;
const PLAYER_R = 12;
const GRAVITY = 900;
const THRUST = -1750;
const MAX_VY = 460;
const BEST_KEY = "gameitall-jetpack-best";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  distance: document.querySelector("[data-distance]"),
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
  thrusting: false,
  scrollX: 0,          // world x at left edge of screen
  y: H / 2,
  vy: 0,
  segments: [],        // {ceil, floor} per column, index = world column
  pillars: [],         // {x, gapY, gapH, w}
  nextPillarX: 900,
  particles: [],
  crashed: false,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function meters() { return Math.floor(state.scrollX / 10); }

function speedFactor() { return 1 + Math.min(1.6, state.scrollX / 9000); }

function updateHud() {
  els.distance.textContent = `${meters()} m`;
  els.speed.textContent = `${speedFactor().toFixed(1)}x`;
  els.best.textContent = `${best} m`;
}

// --- Cave generation --------------------------------------------------------
// Random-walk the gap center and slowly shrink the gap as distance grows.
function ensureSegments(upToColumn) {
  while (state.segments.length <= upToColumn) {
    const i = state.segments.length;
    const prev = state.segments[i - 1] || { ceil: 60, floor: H - 60 };
    const progress = Math.min(1, i / 900);
    const gap = 230 - progress * 110;               // 230px down to 120px
    const prevCenter = (prev.ceil + prev.floor) / 2;
    let center = prevCenter + (Math.random() * 2 - 1) * 26;
    center = Math.max(gap / 2 + 20, Math.min(H - gap / 2 - 20, center));
    state.segments.push({ ceil: center - gap / 2, floor: center + gap / 2 });
  }
}

function segmentAt(worldX) {
  const col = Math.max(0, Math.floor(worldX / SEG_W));
  ensureSegments(col + 1);
  return state.segments[col];
}

function maybeSpawnPillar() {
  const ahead = state.scrollX + W + 200;
  while (state.nextPillarX < ahead) {
    const seg = segmentAt(state.nextPillarX);
    const gapH = Math.max(86, (seg.floor - seg.ceil) * 0.5);
    const gapY = seg.ceil + 24 + Math.random() * Math.max(1, seg.floor - seg.ceil - gapH - 48);
    state.pillars.push({ x: state.nextPillarX, gapY, gapH, w: 26 });
    state.nextPillarX += 520 + Math.random() * 480;
  }
  state.pillars = state.pillars.filter((p) => p.x + p.w > state.scrollX - 60);
}

// --- Game flow ---------------------------------------------------------------
function startGame() {
  state.running = true;
  state.paused = false;
  state.crashed = false;
  state.scrollX = 0;
  state.y = H / 2;
  state.vy = 0;
  state.segments = [];
  state.pillars = [];
  state.particles = [];
  state.nextPillarX = 900;
  ensureSegments(Math.ceil(W / SEG_W) + 4);
  els.overlay.hidden = true;
  setStatus("Hold to fly!");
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
  state.thrusting = false;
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
  setStatus("Hold to fly!");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function crash() {
  state.running = false;
  state.crashed = true;
  const dist = meters();
  const isBest = dist > best;
  if (isBest) {
    best = dist;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  for (let i = 0; i < 22; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 200;
    state.particles.push({ x: PLAYER_X, y: state.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0 });
  }
  sfx("lose");
  updateHud();
  els.overlayKicker.textContent = "Crashed";
  els.overlayTitle.textContent = isBest ? "New best distance!" : "Game over";
  els.overlayText.textContent = `You flew ${dist} m. Best ${best} m.`;
  els.overlayStart.textContent = "Fly again";
  els.overlay.hidden = false;
  setStatus(`Crashed at ${dist} m.`, "alert");
  updatePauseButton();
}

// --- Simulation --------------------------------------------------------------
function step(dt) {
  const speed = 190 * speedFactor();
  state.scrollX += speed * dt;

  state.vy += (state.thrusting ? THRUST : GRAVITY) * dt;
  state.vy = Math.max(-MAX_VY, Math.min(MAX_VY, state.vy));
  state.y += state.vy * dt;

  ensureSegments(Math.ceil((state.scrollX + W) / SEG_W) + 2);
  maybeSpawnPillar();

  // Collide against ceiling/floor around the player's body width.
  const worldX = state.scrollX + PLAYER_X;
  for (const off of [-PLAYER_R * 0.7, 0, PLAYER_R * 0.7]) {
    const seg = segmentAt(worldX + off);
    if (state.y - PLAYER_R < seg.ceil || state.y + PLAYER_R > seg.floor) { crash(); return; }
  }
  for (const p of state.pillars) {
    const px = p.x - state.scrollX;
    if (px < PLAYER_X + PLAYER_R && px + p.w > PLAYER_X - PLAYER_R) {
      if (state.y - PLAYER_R < p.gapY || state.y + PLAYER_R > p.gapY + p.gapH) { crash(); return; }
    }
  }

  if (state.thrusting && Math.random() < 0.6) {
    state.particles.push({
      x: PLAYER_X - 10, y: state.y + 8,
      vx: -120 - Math.random() * 60, vy: 60 + Math.random() * 80, t: 0, flame: true,
    });
  }
  updateHud();
}

function stepParticles(dt) {
  for (const p of state.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (!p.flame) p.vy += 500 * dt;
  }
  state.particles = state.particles.filter((p) => p.t < (p.flame ? 0.3 : 0.9));
}

// --- Rendering ---------------------------------------------------------------
function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Cave walls from column samples.
  const firstCol = Math.floor(state.scrollX / SEG_W);
  const offsetX = -(state.scrollX % SEG_W);
  ensureSegments(firstCol + Math.ceil(W / SEG_W) + 2);

  ctx.fillStyle = "#2b2b2b";
  ctx.beginPath();
  ctx.moveTo(offsetX - SEG_W, 0);
  for (let i = 0; i <= Math.ceil(W / SEG_W) + 1; i += 1) {
    const seg = state.segments[firstCol + i] || state.segments[state.segments.length - 1];
    ctx.lineTo(offsetX + i * SEG_W, seg.ceil);
  }
  ctx.lineTo(W + SEG_W, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(offsetX - SEG_W, H);
  for (let i = 0; i <= Math.ceil(W / SEG_W) + 1; i += 1) {
    const seg = state.segments[firstCol + i] || state.segments[state.segments.length - 1];
    ctx.lineTo(offsetX + i * SEG_W, seg.floor);
  }
  ctx.lineTo(W + SEG_W, H);
  ctx.closePath();
  ctx.fill();

  // Emerald edge glow on the rock.
  ctx.strokeStyle = "rgba(62,207,142,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= Math.ceil(W / SEG_W) + 1; i += 1) {
    const seg = state.segments[firstCol + i] || state.segments[state.segments.length - 1];
    const x = offsetX + i * SEG_W;
    if (i === 0) ctx.moveTo(x, seg.ceil); else ctx.lineTo(x, seg.ceil);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= Math.ceil(W / SEG_W) + 1; i += 1) {
    const seg = state.segments[firstCol + i] || state.segments[state.segments.length - 1];
    const x = offsetX + i * SEG_W;
    if (i === 0) ctx.moveTo(x, seg.floor); else ctx.lineTo(x, seg.floor);
  }
  ctx.stroke();

  // Pillars with a passable gap.
  for (const p of state.pillars) {
    const px = p.x - state.scrollX;
    if (px > W + 40 || px + p.w < -40) continue;
    const seg = segmentAt(p.x);
    ctx.fillStyle = "#3a3a3a";
    ctx.fillRect(px, seg.ceil, p.w, p.gapY - seg.ceil);
    ctx.fillRect(px, p.gapY + p.gapH, p.w, seg.floor - (p.gapY + p.gapH));
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(px, p.gapY - 5, p.w, 5);
    ctx.fillRect(px, p.gapY + p.gapH, p.w, 5);
  }

  // Particles (flames + crash debris).
  for (const p of state.particles) {
    ctx.fillStyle = p.flame ? "rgba(245,158,11,0.8)" : "rgba(62,207,142,0.9)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.flame ? 3 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player: little jetpack capsule.
  if (!state.crashed) {
    ctx.save();
    ctx.translate(PLAYER_X, state.y);
    ctx.rotate(Math.max(-0.4, Math.min(0.4, state.vy / 900)));
    ctx.fillStyle = "#3ecf8e";
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_R + 3, PLAYER_R - 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1c1c1c";
    ctx.beginPath();
    ctx.arc(6, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9ca3af";
    ctx.fillRect(-PLAYER_R - 4, -6, 6, 14);
    ctx.restore();
  }
}

let lastTime = null;
function frame(now) {
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (state.running && !state.paused) step(dt);
  stepParticles(dt);
  draw();
  requestAnimationFrame(frame);
}

// --- Input -------------------------------------------------------------------
function thrustOn() { if (state.running && !state.paused) state.thrusting = true; }
function thrustOff() { state.thrusting = false; }

els.canvas.addEventListener("pointerdown", (event) => { event.preventDefault(); thrustOn(); });
window.addEventListener("pointerup", thrustOff);
window.addEventListener("pointercancel", thrustOff);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === " " || event.key === "ArrowUp") {
    if (state.running && !state.paused) { thrustOn(); event.preventDefault(); }
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "ArrowUp") thrustOff();
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

ensureSegments(Math.ceil(W / SEG_W) + 4);
updateHud();
els.overlayKicker.textContent = "Cave Fly";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Hold to thrust, release to fall. The cave narrows and speeds up — survive as long as you can.";
els.overlay.hidden = false;
setStatus("Press Fly to start.");
updatePauseButton();
requestAnimationFrame(frame);