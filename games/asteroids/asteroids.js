// Asteroid Belt — rotate, thrust, and shatter splitting rocks in wrap-around space.
const W = 640;
const H = 480;
const BEST_KEY = "gameitall-asteroids-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  lives: document.querySelector("[data-lives]"),
  wave: document.querySelector("[data-wave]"),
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

const SHIP_R = 12;
const ROT_SPEED = 3.8;
const THRUST = 280;
const MAX_SPEED = 330;
const BULLET_SPEED = 470;
const BULLET_LIFE = 1.05;
const SIZE_R = { 3: 42, 2: 24, 1: 13 };
const SIZE_POINTS = { 3: 20, 2: 50, 1: 100 };

const state = {
  running: false,
  paused: false,
  ship: { x: W / 2, y: H / 2, angle: -Math.PI / 2, vx: 0, vy: 0 },
  keys: { left: false, right: false, up: false },
  touch: { left: false, right: false, up: false },
  bullets: [],
  rocks: [],
  particles: [],
  fireCooldown: 0,
  invuln: 0,
  score: 0,
  lives: 3,
  wave: 1,
  waveDelay: 0,
};

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

function saveBest() {
  try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.lives.textContent = String(state.lives);
  els.wave.textContent = String(state.wave);
  els.best.textContent = String(best);
}

function makeRock(x, y, size) {
  const speed = 30 + Math.random() * 55 + state.wave * 7;
  const dir = Math.random() * Math.PI * 2;
  const verts = [];
  const n = 10;
  for (let i = 0; i < n; i += 1) verts.push(0.72 + Math.random() * 0.36);
  return {
    x, y, size,
    r: SIZE_R[size],
    vx: Math.cos(dir) * speed,
    vy: Math.sin(dir) * speed,
    spin: (Math.random() - 0.5) * 1.6,
    rot: Math.random() * Math.PI * 2,
    verts,
  };
}

function spawnWave() {
  state.rocks = [];
  const count = Math.min(8, 3 + state.wave);
  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    // Keep spawns away from the ship.
    do {
      x = Math.random() * W;
      y = Math.random() * H;
    } while (Math.hypot(x - state.ship.x, y - state.ship.y) < 150);
    state.rocks.push(makeRock(x, y, 3));
  }
  state.bullets = [];
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.lives = 3;
  state.wave = 1;
  state.ship = { x: W / 2, y: H / 2, angle: -Math.PI / 2, vx: 0, vy: 0 };
  state.invuln = 2;
  state.waveDelay = 0;
  state.particles = [];
  spawnWave();
  els.overlay.hidden = true;
  setStatus("Clear the belt!");
  updateHud();
  updatePauseButton();
  sfx("click");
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
  setStatus("Clear the belt!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function gameOver() {
  state.running = false;
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = "Ship lost in the belt";
  els.overlayText.textContent = `Score ${state.score} · Wave ${state.wave} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("All ships destroyed.", "alert");
  updatePauseButton();
}

function wrap(obj) {
  if (obj.x < -50) obj.x += W + 100;
  if (obj.x > W + 50) obj.x -= W + 100;
  if (obj.y < -50) obj.y += H + 100;
  if (obj.y > H + 50) obj.y -= H + 100;
}

function fire() {
  if (!state.running || state.paused || state.fireCooldown > 0) return;
  const s = state.ship;
  state.bullets.push({
    x: s.x + Math.cos(s.angle) * SHIP_R,
    y: s.y + Math.sin(s.angle) * SHIP_R,
    vx: Math.cos(s.angle) * BULLET_SPEED + s.vx * 0.4,
    vy: Math.sin(s.angle) * BULLET_SPEED + s.vy * 0.4,
    life: BULLET_LIFE,
  });
  state.fireCooldown = 0.22;
  sfx("whoosh");
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 120;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.3, color });
  }
}

function destroyRock(index) {
  const rock = state.rocks[index];
  state.rocks.splice(index, 1);
  state.score += SIZE_POINTS[rock.size];
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
  burst(rock.x, rock.y, "#9ca3af", rock.size * 4);
  sfx("pop");
  if (rock.size > 1) {
    for (let i = 0; i < 2; i += 1) {
      const child = makeRock(rock.x, rock.y, rock.size - 1);
      state.rocks.push(child);
    }
  }
  if (!state.rocks.length) {
    state.waveDelay = 1.5;
    setStatus("Belt cleared! Next wave incoming.", "good");
    sfx("win");
  }
}

function shipHit() {
  state.lives -= 1;
  burst(state.ship.x, state.ship.y, "#3ecf8e", 16);
  sfx("error");
  updateHud();
  if (state.lives <= 0) { gameOver(); return; }
  state.ship = { x: W / 2, y: H / 2, angle: -Math.PI / 2, vx: 0, vy: 0 };
  state.invuln = 2.5;
  setStatus(`Ship down! ${state.lives} left.`, "alert");
}

function step(dt) {
  if (state.fireCooldown > 0) state.fireCooldown -= dt;
  if (state.invuln > 0) state.invuln -= dt;

  const s = state.ship;
  const left = state.keys.left || state.touch.left;
  const right = state.keys.right || state.touch.right;
  const up = state.keys.up || state.touch.up;
  if (left) s.angle -= ROT_SPEED * dt;
  if (right) s.angle += ROT_SPEED * dt;
  if (up) {
    s.vx += Math.cos(s.angle) * THRUST * dt;
    s.vy += Math.sin(s.angle) * THRUST * dt;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > MAX_SPEED) { s.vx *= MAX_SPEED / sp; s.vy *= MAX_SPEED / sp; }
  }
  // Gentle space drag so the ship stays controllable.
  const drag = Math.pow(0.55, dt);
  s.vx *= drag;
  s.vy *= drag;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  wrap(s);

  if (state.waveDelay > 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      state.wave += 1;
      spawnWave();
      setStatus(`Wave ${state.wave}: denser belt!`, "alert");
      updateHud();
    }
  }

  for (const rock of state.rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    wrap(rock);
  }

  state.bullets = state.bullets.filter((b) => {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    wrap(b);
    if (b.life <= 0) return false;
    for (let i = 0; i < state.rocks.length; i += 1) {
      const rock = state.rocks[i];
      if (Math.hypot(b.x - rock.x, b.y - rock.y) < rock.r) {
        destroyRock(i);
        return false;
      }
    }
    return true;
  });

  if (state.invuln <= 0) {
    for (const rock of state.rocks) {
      if (Math.hypot(s.x - rock.x, s.y - rock.y) < rock.r + SHIP_R * 0.7) {
        shipHit();
        break;
      }
    }
  }

  state.particles = state.particles.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    return p.life > 0;
  });
}

function drawRock(rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.rot);
  ctx.strokeStyle = "#9ca3af";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const n = rock.verts.length;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const r = rock.r * rock.verts[i];
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.16)";
  for (let i = 0; i < 36; i += 1) {
    ctx.fillRect((i * 173 + 11) % W, (i * 97 + 29) % H, 2, 2);
  }

  for (const rock of state.rocks) drawRock(rock);

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.6);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#f5f5f5";
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const s = state.ship;
  if (state.running && (state.invuln <= 0 || Math.floor(state.invuln * 10) % 2 === 0)) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.strokeStyle = "#3ecf8e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHIP_R, 0);
    ctx.lineTo(-SHIP_R * 0.8, SHIP_R * 0.7);
    ctx.lineTo(-SHIP_R * 0.4, 0);
    ctx.lineTo(-SHIP_R * 0.8, -SHIP_R * 0.7);
    ctx.closePath();
    ctx.stroke();
    if (state.keys.up || state.touch.up) {
      ctx.strokeStyle = "#f5f5f5";
      ctx.beginPath();
      ctx.moveTo(-SHIP_R * 0.6, 4);
      ctx.lineTo(-SHIP_R - 6 - Math.random() * 5, 0);
      ctx.lineTo(-SHIP_R * 0.6, -4);
      ctx.stroke();
    }
    ctx.restore();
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

// Touch zones: left third turns left, right third turns right, middle thrusts.
// Any tap also fires.
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const rect = els.canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  if (x < W / 3) state.touch.left = true;
  else if (x > (W * 2) / 3) state.touch.right = true;
  else state.touch.up = true;
  fire();
});
function clearTouch() {
  state.touch.left = false;
  state.touch.right = false;
  state.touch.up = false;
}
els.canvas.addEventListener("pointerup", clearTouch);
els.canvas.addEventListener("pointercancel", clearTouch);
els.canvas.addEventListener("pointerleave", clearTouch);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
    return;
  }
  if (!state.running || state.paused) return;
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    state.keys.left = true;
    event.preventDefault();
  } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    state.keys.right = true;
    event.preventDefault();
  } else if (event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
    state.keys.up = true;
    event.preventDefault();
  } else if (event.key === " ") {
    fire();
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") state.keys.left = false;
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") state.keys.right = false;
  if (event.key === "ArrowUp" || event.key === "w" || event.key === "W") state.keys.up = false;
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

spawnWave();
updateHud();
els.overlayKicker.textContent = "Asteroid Belt";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Big rocks split into smaller, faster ones. Three ships, endless waves.";
els.overlay.hidden = false;
setStatus("Press Play to launch.");
updatePauseButton();
requestAnimationFrame(frame);