// Missile Command — intercept incoming missiles, protect six cities, manage ammo.
const W = 640;
const H = 480;
const GROUND_Y = 452;
const SILO_X = W / 2;
const AMMO_PER_WAVE = 12;
const BEST_KEY = "gameitall-missile-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  wave: document.querySelector("[data-wave]"),
  cities: document.querySelector("[data-cities]"),
  ammo: document.querySelector("[data-ammo]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

const ctx = els.canvas.getContext("2d");

const CITY_XS = [70, 158, 246, 394, 482, 570];

const state = {
  running: false,
  paused: false,
  cities: [],
  missiles: [],   // incoming {x,y,ox,oy,tx,ty,speed,targetCity}
  shots: [],      // interceptors {x,y,tx,ty}
  blasts: [],     // {x,y,r,maxR,age,life,kind}
  score: 0,
  wave: 1,
  ammo: AMMO_PER_WAVE,
  spawnLeft: 0,
  spawnTimer: 0,
  waveDelay: 0,
  siloStun: 0,
  crosshair: null,
};

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }
function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* noop */ } }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.wave.textContent = String(state.wave);
  els.cities.textContent = String(state.cities.filter((c) => c.alive).length);
  els.ammo.textContent = String(state.ammo);
}

function startWave() {
  state.ammo = AMMO_PER_WAVE;
  state.spawnLeft = Math.min(26, 6 + state.wave * 2);
  state.spawnTimer = 1;
  state.missiles = [];
  state.shots = [];
  state.blasts = [];
  state.siloStun = 0;
  updateHud();
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.wave = 1;
  state.cities = CITY_XS.map((x) => ({ x, alive: true }));
  state.waveDelay = 0;
  startWave();
  els.overlay.hidden = true;
  setStatus("Defend the cities!");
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
  setStatus("Keep defending!");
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
  els.overlayTitle.textContent = "All cities lost";
  els.overlayText.textContent = `Score ${state.score} · Wave ${state.wave} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("The cities have fallen.", "alert");
  updatePauseButton();
}

function spawnMissile() {
  const alive = state.cities.filter((c) => c.alive);
  const targetSilo = Math.random() < 0.18;
  const target = targetSilo || !alive.length
    ? { x: SILO_X, y: GROUND_Y - 6, city: null }
    : (() => { const c = alive[Math.floor(Math.random() * alive.length)]; return { x: c.x, y: GROUND_Y - 8, city: c }; })();
  const ox = 20 + Math.random() * (W - 40);
  const speed = (34 + state.wave * 7) * (0.8 + Math.random() * 0.5);
  state.missiles.push({ x: ox, y: -6, ox, oy: -6, tx: target.x, ty: target.y, speed, targetCity: target.city });
}

function addBlast(x, y, kind) {
  const maxR = kind === "player" ? 46 : kind === "chain" ? 24 : 30;
  const life = kind === "player" ? 1.1 : 0.55;
  state.blasts.push({ x, y, r: 0, maxR, age: 0, life, kind });
}

function destroyMissile(index, byPlayer) {
  const m = state.missiles[index];
  state.missiles.splice(index, 1);
  state.score += 25;
  if (state.score > best) { best = state.score; saveBest(); }
  addBlast(m.x, m.y, "chain");
  sfx("pop");
  updateHud();
}

function fireAt(x, y) {
  if (!state.running || state.paused || state.waveDelay > 0) return;
  if (state.siloStun > 0) { setStatus("Silo damaged — hold on!", "alert"); return; }
  if (state.ammo <= 0) { setStatus("Out of ammo! Survive until reload.", "alert"); sfx("error"); return; }
  state.ammo -= 1;
  state.shots.push({ x: SILO_X, y: GROUND_Y - 10, tx: x, ty: Math.min(y, GROUND_Y - 20) });
  updateHud();
  sfx("whoosh");
}

function impact(m) {
  addBlast(m.tx, m.ty, "enemy");
  if (m.targetCity) {
    m.targetCity.alive = false;
    sfx("error");
    setStatus("A city was destroyed!", "alert");
    updateHud();
    if (!state.cities.some((c) => c.alive)) { gameOver(); return; }
  } else {
    state.siloStun = 2.5;
    sfx("error");
    setStatus("Silo hit! Interceptors offline briefly.", "alert");
  }
}

function step(dt) {
  if (state.siloStun > 0) state.siloStun -= dt;

  if (state.waveDelay > 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      state.wave += 1;
      startWave();
      setStatus(`Wave ${state.wave} incoming!`, "alert");
      updateHud();
    }
    return;
  }

  // Spawn staggered incoming missiles.
  if (state.spawnLeft > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnMissile();
      state.spawnLeft -= 1;
      state.spawnTimer = (0.4 + Math.random() * 1.2) * Math.max(0.35, 1 - state.wave * 0.06);
    }
  }

  // Incoming missiles streak toward their targets.
  for (let i = state.missiles.length - 1; i >= 0; i -= 1) {
    const m = state.missiles[i];
    const dx = m.tx - m.x;
    const dy = m.ty - m.y;
    const dist = Math.hypot(dx, dy);
    const travel = m.speed * dt;
    if (dist <= travel) {
      state.missiles.splice(i, 1);
      impact(m);
      if (!state.running) return;
    } else {
      m.x += (dx / dist) * travel;
      m.y += (dy / dist) * travel;
    }
  }

  // Interceptors fly to their aim point, then detonate.
  const shotSpeed = 330;
  state.shots = state.shots.filter((s) => {
    const dx = s.tx - s.x;
    const dy = s.ty - s.y;
    const dist = Math.hypot(dx, dy);
    const travel = shotSpeed * dt;
    if (dist <= travel) {
      addBlast(s.tx, s.ty, "player");
      sfx("hit");
      return false;
    }
    s.x += (dx / dist) * travel;
    s.y += (dy / dist) * travel;
    return true;
  });

  // Blasts expand and contract; anything inside is destroyed.
  state.blasts = state.blasts.filter((b) => {
    b.age += dt;
    b.r = b.maxR * Math.sin(Math.PI * Math.min(1, b.age / b.life));
    if (b.kind !== "enemy") {
      for (let i = state.missiles.length - 1; i >= 0; i -= 1) {
        const m = state.missiles[i];
        if (Math.hypot(m.x - b.x, m.y - b.y) <= b.r) destroyMissile(i, true);
      }
    }
    return b.age < b.life;
  });

  // Wave cleared once everything is resolved.
  if (state.spawnLeft === 0 && !state.missiles.length && !state.shots.length && !state.blasts.length) {
    const citiesLeft = state.cities.filter((c) => c.alive).length;
    const bonus = citiesLeft * 50 + state.ammo * 10;
    state.score += bonus;
    if (state.score > best) { best = state.score; saveBest(); }
    state.waveDelay = 2;
    setStatus(`Wave ${state.wave} held! +${bonus} bonus. Reloading…`, "good");
    sfx("win");
    updateHud();
  }
}

function drawCity(c) {
  if (c.alive) {
    ctx.fillStyle = "#3ecf8e";
    ctx.fillRect(c.x - 16, GROUND_Y - 14, 10, 14);
    ctx.fillRect(c.x - 4, GROUND_Y - 20, 10, 20);
    ctx.fillRect(c.x + 8, GROUND_Y - 11, 9, 11);
    ctx.fillStyle = "#1c1c1c";
    ctx.fillRect(c.x - 1, GROUND_Y - 16, 3, 3);
    ctx.fillRect(c.x - 1, GROUND_Y - 10, 3, 3);
  } else {
    ctx.fillStyle = "#4b4b4b";
    ctx.fillRect(c.x - 15, GROUND_Y - 5, 30, 5);
    ctx.fillRect(c.x - 8, GROUND_Y - 8, 8, 3);
  }
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.14)";
  for (let i = 0; i < 30; i += 1) {
    ctx.fillRect((i * 149 + 7) % W, (i * 83 + 13) % 300, 2, 2);
  }

  // Ground.
  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.strokeStyle = "rgba(62,207,142,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(W, GROUND_Y);
  ctx.stroke();

  for (const c of state.cities) drawCity(c);

  // Silo.
  ctx.fillStyle = state.siloStun > 0 ? "#6b7280" : "#f5f5f5";
  ctx.beginPath();
  ctx.moveTo(SILO_X - 18, GROUND_Y);
  ctx.lineTo(SILO_X, GROUND_Y - 22);
  ctx.lineTo(SILO_X + 18, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Incoming missile trails.
  for (const m of state.missiles) {
    ctx.strokeStyle = "rgba(248,113,113,0.65)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(m.ox, m.oy);
    ctx.lineTo(m.x, m.y);
    ctx.stroke();
    ctx.fillStyle = "#f87171";
    ctx.beginPath();
    ctx.arc(m.x, m.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Interceptor trails.
  for (const s of state.shots) {
    ctx.strokeStyle = "rgba(62,207,142,0.7)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(SILO_X, GROUND_Y - 10);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.fillStyle = "#3ecf8e";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.fill();
    // Aim marker.
    ctx.strokeStyle = "rgba(245,245,245,0.5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.tx - 5, s.ty); ctx.lineTo(s.tx + 5, s.ty);
    ctx.moveTo(s.tx, s.ty - 5); ctx.lineTo(s.tx, s.ty + 5);
    ctx.stroke();
  }

  // Blasts.
  for (const b of state.blasts) {
    const alpha = Math.max(0, 1 - b.age / b.life);
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = b.kind === "player" ? "#3ecf8e" : b.kind === "chain" ? "#f5f5f5" : "#f87171";
    ctx.beginPath();
    ctx.arc(b.x, b.y, Math.max(0.1, b.r), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Crosshair.
  if (state.crosshair && state.running && !state.paused) {
    const { x, y } = state.crosshair;
    ctx.strokeStyle = "rgba(245,245,245,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.moveTo(x - 14, y); ctx.lineTo(x - 5, y);
    ctx.moveTo(x + 5, y); ctx.lineTo(x + 14, y);
    ctx.moveTo(x, y - 14); ctx.lineTo(x, y - 5);
    ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 14);
    ctx.stroke();
  }

  if (state.waveDelay > 0 && state.running) {
    ctx.fillStyle = "#3ecf8e";
    ctx.font = "600 22px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RELOADING…", W / 2, H / 2);
    ctx.textAlign = "left";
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

function canvasPoint(event) {
  const rect = els.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const p = canvasPoint(event);
  state.crosshair = p;
  fireAt(p.x, p.y);
});
els.canvas.addEventListener("pointermove", (event) => {
  state.crosshair = canvasPoint(event);
});
els.canvas.addEventListener("pointerleave", () => {
  state.crosshair = null;
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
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

state.cities = CITY_XS.map((x) => ({ x, alive: true }));
updateHud();
els.overlayKicker.textContent = "Missile Command";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Six cities, twelve interceptors per wave. Lead your shots — blasts take time to bloom.";
els.overlay.hidden = false;
setStatus("Press Play to defend.");
updatePauseButton();
requestAnimationFrame(frame);