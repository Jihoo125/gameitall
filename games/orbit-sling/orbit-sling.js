/* Orbit Sling — one-button gravity arcade.
 * Hold to tether to the nearest world and swing around it; release to slingshot
 * away on the tangent. The starfield is generated endlessly from seeded chunks.
 */
"use strict";

const W = 900;
const H = 560;
const BEST_KEY = "gameitall-orbit-sling-best";
const CHUNK = 620;
const TETHER_RANGE = 260;
const MIN_ORBIT = 16;
const BASE_SPEED = 210;

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  shards: document.querySelector("[data-shards]"),
  speed: document.querySelector("[data-speed]"),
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
  ship: { x: 0, y: 0, vx: BASE_SPEED, vy: 0 },
  tether: null, // { planet, radius, angle, dir }
  holding: false,
  chunks: new Map(),
  planets: [],
  shards: [],
  particles: [],
  trail: [],
  camX: 0,
  camY: 0,
  score: 0,
  collected: 0,
  distance: 0,
  speed: BASE_SPEED,
  shake: 0,
  flash: 0,
  seed: 1,
  stars: [],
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
  els.shards.textContent = String(state.collected);
  els.speed.textContent = `${(state.speed / BASE_SPEED).toFixed(2)}x`;
}

/* ---------- seeded procedural starfield ---------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildChunk(index) {
  const rng = mulberry32(state.seed * 7919 + index * 104729);
  const planets = [];
  const shards = [];
  const baseX = index * CHUNK;
  const count = 2 + Math.floor(rng() * 2);

  for (let i = 0; i < count; i += 1) {
    const r = 26 + rng() * 40;
    const x = baseX + 90 + rng() * (CHUNK - 180);
    const y = 70 + rng() * (H - 140);
    // keep worlds apart so orbits stay readable
    if (planets.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 120)) continue;
    planets.push({
      x,
      y,
      r,
      hue: rng(),
      ring: rng() < 0.32,
      spin: rng() * Math.PI * 2,
    });
  }

  const shardCount = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < shardCount; i += 1) {
    const x = baseX + 60 + rng() * (CHUNK - 120);
    const y = 50 + rng() * (H - 100);
    if (planets.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 34)) continue;
    shards.push({ x, y, taken: false, phase: rng() * Math.PI * 2 });
  }

  return { planets, shards };
}

function ensureChunks() {
  const first = Math.floor((state.camX - CHUNK) / CHUNK);
  const last = Math.floor((state.camX + W + CHUNK) / CHUNK);
  for (let i = first; i <= last; i += 1) {
    if (i < 0 || state.chunks.has(i)) continue;
    const chunk = buildChunk(i);
    state.chunks.set(i, chunk);
    state.planets.push(...chunk.planets);
    state.shards.push(...chunk.shards);
  }
  // drop far-behind chunks so memory stays flat
  for (const [i, chunk] of state.chunks) {
    if (i < first - 1) {
      state.planets = state.planets.filter((p) => !chunk.planets.includes(p));
      state.shards = state.shards.filter((s) => !chunk.shards.includes(s));
      state.chunks.delete(i);
    }
  }
}

function buildStars() {
  const rng = mulberry32(99);
  state.stars = [];
  for (let i = 0; i < 140; i += 1) {
    state.stars.push({
      x: rng() * W,
      y: rng() * H,
      z: 0.25 + rng() * 0.75,
      s: rng() < 0.85 ? 1 : 2,
    });
  }
}

/* ---------- flow ---------- */

function startGame() {
  state.seed = 1 + Math.floor(Math.random() * 100000);
  state.phase = "flying";
  state.paused = false;
  state.ship = { x: 120, y: H / 2, vx: BASE_SPEED, vy: 0 };
  state.tether = null;
  state.holding = false;
  state.chunks = new Map();
  state.planets = [];
  state.shards = [];
  state.particles = [];
  state.trail = [];
  state.camX = 0;
  state.camY = 0;
  state.score = 0;
  state.collected = 0;
  state.distance = 0;
  state.speed = BASE_SPEED;
  state.shake = 0;
  state.flash = 0;
  ensureChunks();
  els.overlay.hidden = true;
  updateHud();
  updatePauseButton();
  setStatus("Hold to tether. Release to sling.");
  sfx("click");
}

function die(reason) {
  if (state.phase !== "flying") return;
  state.phase = "dead";
  state.shake = 0.35;
  state.flash = 0.3;
  burst(state.ship.x, state.ship.y, "#f87171", 22);
  sfx("lose");
  const best = Number(localStorage.getItem(BEST_KEY) || 0);
  if (state.score > best) {
    localStorage.setItem(BEST_KEY, String(state.score));
    loadBest();
    els.overlayText.textContent = `${reason} Score ${state.score} — a new best!`;
  } else {
    els.overlayText.textContent = `${reason} Score ${state.score}, ${state.collected} shards.`;
  }
  els.overlayKicker.textContent = "Drift ended";
  els.overlayTitle.textContent = "Lost in the dark";
  els.overlayStart.textContent = "Fly again";
  els.overlay.hidden = false;
  setStatus(reason, "alert");
  updatePauseButton();
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 170;
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.4 + Math.random() * 0.4,
      max: 0.8,
      color,
    });
  }
  if (state.particles.length > 260) state.particles.splice(0, state.particles.length - 260);
}

function updatePauseButton() {
  els.pause.disabled = state.phase !== "flying";
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function pauseGame() {
  if (state.phase !== "flying" || state.paused) return;
  state.paused = true;
  state.holding = false;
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
  setStatus("Hold to tether. Release to sling.");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

/* ---------- tether mechanics ---------- */

function nearestTetherable() {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.planets) {
    const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
    const surface = d - p.r;
    if (surface > TETHER_RANGE || surface < -4) continue;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function attach() {
  if (state.tether || state.phase !== "flying") return;
  const planet = nearestTetherable();
  if (!planet) return;
  const dx = state.ship.x - planet.x;
  const dy = state.ship.y - planet.y;
  const radius = Math.max(planet.r + MIN_ORBIT, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  // orbit direction follows the current motion around the world
  const cross = dx * state.ship.vy - dy * state.ship.vx;
  state.tether = { planet, radius, angle, dir: cross >= 0 ? 1 : -1 };
  sfx("whoosh");
}

function release() {
  if (!state.tether) return;
  const t = state.tether;
  const tangent = t.angle + (t.dir * Math.PI) / 2;
  state.ship.vx = Math.cos(tangent) * state.speed;
  state.ship.vy = Math.sin(tangent) * state.speed;
  state.tether = null;
  state.speed = Math.min(BASE_SPEED * 2.6, state.speed + 6);
  burst(state.ship.x, state.ship.y, "#7dd8f7", 6);
  sfx("tap");
}

/* ---------- simulation ---------- */

function step(dt) {
  if (state.paused) return;
  state.shake = Math.max(0, state.shake - dt);
  state.flash = Math.max(0, state.flash - dt);

  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  if (state.phase !== "flying") return;

  const ship = state.ship;

  if (state.holding && !state.tether) attach();
  if (!state.holding && state.tether) release();

  if (state.tether) {
    const t = state.tether;
    const angular = (state.speed / t.radius) * t.dir;
    t.angle += angular * dt;
    // ease the orbit radius toward a comfortable altitude
    const target = t.planet.r + MIN_ORBIT + 18;
    t.radius += (target - t.radius) * Math.min(1, dt * 1.6);
    ship.x = t.planet.x + Math.cos(t.angle) * t.radius;
    ship.y = t.planet.y + Math.sin(t.angle) * t.radius;
    ship.vx = Math.cos(t.angle + (t.dir * Math.PI) / 2) * state.speed;
    ship.vy = Math.sin(t.angle + (t.dir * Math.PI) / 2) * state.speed;
  } else {
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
  }

  state.distance = Math.max(state.distance, ship.x - 120);
  state.score = Math.floor(state.distance / 10) + state.collected * 25;
  state.speed = Math.min(BASE_SPEED * 2.6, Math.max(state.speed, BASE_SPEED + state.distance * 0.006));

  state.trail.push({ x: ship.x, y: ship.y });
  if (state.trail.length > 34) state.trail.shift();

  // camera: follow horizontally, gently vertically
  state.camX = ship.x - W * 0.32;
  state.camY += (Math.max(-90, Math.min(90, ship.y - H / 2)) - state.camY) * Math.min(1, dt * 3);
  ensureChunks();

  // shards
  for (const s of state.shards) {
    if (s.taken) continue;
    if (Math.hypot(s.x - ship.x, s.y - ship.y) < 20) {
      s.taken = true;
      state.collected += 1;
      burst(s.x, s.y, "#c8f169", 10);
      sfx("score");
    }
  }

  // collisions with world surfaces
  for (const p of state.planets) {
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < p.r + 7) {
      if (state.tether && state.tether.planet === p) {
        state.tether.radius = p.r + MIN_ORBIT;
      } else {
        die("You struck a world.");
        return;
      }
    }
  }

  // drifting out of the corridor
  if (ship.y < -140 || ship.y > H + 140) {
    die("You drifted out of the corridor.");
    return;
  }
  if (ship.x < state.camX - 120) {
    die("You fell behind the drift.");
    return;
  }

  updateHud();
}

/* ---------- rendering ---------- */

function planetColor(hue) {
  if (hue < 0.34) return ["#2f6b52", "#3ecf8e"];
  if (hue < 0.67) return ["#2b4a6b", "#7dd8f7"];
  return ["#5a4a2e", "#e0a040"];
}

function draw(time) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (state.shake > 0) {
    const m = state.shake * 18;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1016");
  bg.addColorStop(1, "#141d1a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // parallax stars
  for (const s of state.stars) {
    const x = ((s.x - state.camX * s.z * 0.35) % W + W) % W;
    const y = ((s.y - state.camY * s.z * 0.35) % H + H) % H;
    ctx.fillStyle = s.s === 2 ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.35)";
    ctx.fillRect(x, y, s.s, s.s);
  }

  const ox = -state.camX;
  const oy = -state.camY;

  // corridor bounds
  ctx.strokeStyle = "rgba(224,90,90,0.25)";
  ctx.setLineDash([8, 10]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, oy - 100);
  ctx.lineTo(W, oy - 100);
  ctx.moveTo(0, oy + H + 100);
  ctx.lineTo(W, oy + H + 100);
  ctx.stroke();
  ctx.setLineDash([]);

  // worlds
  for (const p of state.planets) {
    const sx = p.x + ox;
    const sy = p.y + oy;
    if (sx < -160 || sx > W + 160) continue;
    const [dark, light] = planetColor(p.hue);

    // tether range hint on the nearest reachable world
    const reachable = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - p.r <= TETHER_RANGE;
    if (reachable && !state.tether && state.phase === "flying") {
      ctx.strokeStyle = "rgba(200,241,105,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r + TETHER_RANGE, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (p.ring) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.4);
      ctx.strokeStyle = `${light}66`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.75, p.r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const grad = ctx.createRadialGradient(sx - p.r * 0.35, sy - p.r * 0.35, p.r * 0.15, sx, sy, p.r);
    grad.addColorStop(0, light);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // shards
  for (const s of state.shards) {
    if (s.taken) continue;
    const sx = s.x + ox;
    const sy = s.y + oy;
    if (sx < -40 || sx > W + 40) continue;
    const bob = Math.sin(time * 2.4 + s.phase) * 3;
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.rotate(time * 1.2 + s.phase);
    ctx.fillStyle = "#c8f169";
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // trail
  for (let i = 0; i < state.trail.length; i += 1) {
    const t = state.trail[i];
    const a = (i / state.trail.length) * 0.5;
    ctx.fillStyle = `rgba(125,216,247,${a.toFixed(3)})`;
    ctx.fillRect(t.x + ox - 1.5, t.y + oy - 1.5, 3, 3);
  }

  // tether rope + orbit path
  if (state.tether) {
    const t = state.tether;
    const px = t.planet.x + ox;
    const py = t.planet.y + oy;
    ctx.strokeStyle = "rgba(200,241,105,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(state.ship.x + ox, state.ship.y + oy);
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,241,105,0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, t.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // particles
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x + ox - 2, p.y + oy - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  // ship
  if (state.phase !== "dead") {
    const sx = state.ship.x + ox;
    const sy = state.ship.y + oy;
    const angle = Math.atan2(state.ship.vy, state.ship.vx);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.fillStyle = state.tether ? "#c8f169" : "#e8ebdf";
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, 7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7dd8f7";
    ctx.fillRect(-11, -2.5, 4, 5);
    ctx.restore();
  }

  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${((state.flash / 0.3) * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (state.phase === "idle") {
    ctx.fillStyle = "rgba(232,235,223,0.75)";
    ctx.font = "500 20px Inter, 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Hold anywhere to tether · release to slingshot", W / 2, H - 34);
  }
}

let lastTime = null;
function frame(now) {
  requestAnimationFrame(frame);
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  step(dt);
  draw(now / 1000);
}

/* ---------- input ---------- */

function press(event) {
  if (event) event.preventDefault();
  if (state.phase !== "flying" || state.paused) return;
  state.holding = true;
  attach();
}

function letGo() {
  if (!state.holding) return;
  state.holding = false;
  release();
}

els.canvas.addEventListener("pointerdown", press);
window.addEventListener("pointerup", letGo);
window.addEventListener("pointercancel", letGo);

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === "escape" || key === "p") {
    event.preventDefault();
    togglePause();
    return;
  }
  if (event.key === " " || event.key === "Spacebar" || key === "arrowup") {
    event.preventDefault();
    if (state.phase === "idle" || state.phase === "dead") {
      startGame();
      return;
    }
    press();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === " " || event.key === "Spacebar" || event.key.toLowerCase() === "arrowup") {
    letGo();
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
window.addEventListener("blur", () => {
  letGo();
  pauseGame();
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildStars();
ensureChunks();
updateHud();
loadBest();
els.overlayKicker.textContent = "Orbit Sling";
els.overlayTitle.textContent = "Ride the gravity";
els.overlayText.textContent = "Hold to tether to a world and swing around it. Release to fly off on the tangent. Grab shards, never touch a surface.";
els.overlay.hidden = false;
setStatus("Press Play, then hold to tether.");
updatePauseButton();
requestAnimationFrame(frame);

// debug/test handle (same pattern as verdant-foundry's VF.debug)
window.OrbitSling = {
  get state() { return state; },
  start: startGame,
  step,
  attach,
  release,
  pause: pauseGame,
  resume: resumeGame,
};