// Star Invaders — space-invaders arcade: march, shoot, survive the waves.
const W = 640;
const H = 480;
const BEST_KEY = "gameitall-invaders-best";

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

const COLS = 10;
const ROWS = 5;
const CELL_W = 46;
const CELL_H = 34;
const ALIEN_W = 30;
const ALIEN_H = 20;
const PLAYER_W = 36;
const PLAYER_H = 16;
const PLAYER_Y = H - 36;
const ROW_POINTS = [30, 20, 20, 10, 10];
const ROW_COLORS = ["#f5f5f5", "#9ca3af", "#9ca3af", "#3ecf8e", "#3ecf8e"];

const state = {
  running: false,
  paused: false,
  playerX: W / 2,
  keys: { left: false, right: false },
  pointerX: null,
  fireCooldown: 0,
  bullets: [],   // player shots
  bombs: [],     // alien shots
  aliens: [],    // {col,row,x,y,alive}
  dir: 1,
  stepTimer: 0,
  bombTimer: 1,
  score: 0,
  lives: 3,
  wave: 1,
  invuln: 0,
  waveDelay: 0,
  anim: 0,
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

function spawnWave() {
  state.aliens = [];
  const startY = 56 + Math.min(3, state.wave - 1) * 10;
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      state.aliens.push({
        col, row, alive: true,
        x: 60 + col * CELL_W,
        y: startY + row * CELL_H,
      });
    }
  }
  state.dir = 1;
  state.stepTimer = 0;
  state.bombTimer = 1.2;
  state.bullets = [];
  state.bombs = [];
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.lives = 3;
  state.wave = 1;
  state.playerX = W / 2;
  state.invuln = 0;
  state.waveDelay = 0;
  state.fireCooldown = 0;
  spawnWave();
  els.overlay.hidden = true;
  setStatus("Defend the line!");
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
  setStatus("Defend the line!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function gameOver(reason) {
  state.running = false;
  if (state.score > best) { best = state.score; saveBest(); }
  updateHud();
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = reason === "invasion" ? "They landed!" : "Ship destroyed";
  els.overlayText.textContent = `Score ${state.score} · Wave ${state.wave} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(reason === "invasion" ? "The aliens reached the ground." : "Out of ships.", "alert");
  updatePauseButton();
}

function loseLife() {
  state.lives -= 1;
  state.bombs = [];
  sfx("error");
  updateHud();
  if (state.lives <= 0) { gameOver("destroyed"); return; }
  state.invuln = 2;
  state.playerX = W / 2;
  setStatus(`Ship lost! ${state.lives} left.`, "alert");
}

function fire() {
  if (!state.running || state.paused || state.fireCooldown > 0) return;
  state.bullets.push({ x: state.playerX, y: PLAYER_Y - 10 });
  state.fireCooldown = 0.35;
  sfx("whoosh");
}

// Aliens march in discrete steps; pace scales with wave and remaining count.
function stepInterval() {
  const alive = state.aliens.filter((a) => a.alive).length;
  const base = Math.max(0.12, 0.75 - (state.wave - 1) * 0.06);
  return base * (0.25 + 0.75 * (alive / (COLS * ROWS)));
}

function stepAliens() {
  const living = state.aliens.filter((a) => a.alive);
  if (!living.length) return;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const a of living) {
    minX = Math.min(minX, a.x);
    maxX = Math.max(maxX, a.x + ALIEN_W);
  }
  const dx = 12 * state.dir;
  if ((state.dir > 0 && maxX + dx > W - 12) || (state.dir < 0 && minX + dx < 12)) {
    state.dir *= -1;
    for (const a of living) a.y += 18;
    sfx("tick");
  } else {
    for (const a of living) a.x += dx;
  }
  state.anim += 1;
  for (const a of living) {
    if (a.y + ALIEN_H >= PLAYER_Y - 4) { gameOver("invasion"); return; }
  }
}

function dropBomb(dt) {
  state.bombTimer -= dt;
  if (state.bombTimer > 0) return;
  const living = state.aliens.filter((a) => a.alive);
  if (living.length) {
    // Only the lowest alien of each column can drop a bomb.
    const bottoms = new Map();
    for (const a of living) {
      const cur = bottoms.get(a.col);
      if (!cur || a.y > cur.y) bottoms.set(a.col, a);
    }
    const shooters = [...bottoms.values()];
    const shooter = shooters[Math.floor(Math.random() * shooters.length)];
    state.bombs.push({ x: shooter.x + ALIEN_W / 2, y: shooter.y + ALIEN_H });
  }
  state.bombTimer = Math.max(0.35, 1.4 - state.wave * 0.1) * (0.6 + Math.random() * 0.8);
}

function step(dt) {
  state.anim += dt;
  if (state.fireCooldown > 0) state.fireCooldown -= dt;
  if (state.invuln > 0) state.invuln -= dt;

  // Player movement: keys take priority over pointer target.
  const speed = 300;
  if (state.keys.left) { state.playerX -= speed * dt; state.pointerX = null; }
  if (state.keys.right) { state.playerX += speed * dt; state.pointerX = null; }
  if (state.pointerX !== null) state.playerX = state.pointerX;
  state.playerX = Math.max(PLAYER_W / 2 + 6, Math.min(W - PLAYER_W / 2 - 6, state.playerX));

  // Between-wave breather.
  if (state.waveDelay > 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      state.wave += 1;
      spawnWave();
      setStatus(`Wave ${state.wave} incoming!`, "alert");
      updateHud();
    }
    return;
  }

  state.stepTimer += dt;
  if (state.stepTimer >= stepInterval()) {
    state.stepTimer = 0;
    stepAliens();
    if (!state.running) return;
  }
  dropBomb(dt);

  // Player bullets rise; collide with aliens.
  const bulletSpeed = 460;
  state.bullets = state.bullets.filter((b) => {
    b.y -= bulletSpeed * dt;
    if (b.y < -10) return false;
    for (const a of state.aliens) {
      if (!a.alive) continue;
      if (b.x >= a.x - 2 && b.x <= a.x + ALIEN_W + 2 && b.y >= a.y && b.y <= a.y + ALIEN_H + 6) {
        a.alive = false;
        state.score += ROW_POINTS[a.row];
        if (state.score > best) { best = state.score; saveBest(); }
        updateHud();
        sfx("pop");
        if (!state.aliens.some((x) => x.alive)) {
          state.waveDelay = 1.4;
          state.score += 50;
          updateHud();
          setStatus("Wave cleared! +50 bonus.", "good");
          sfx("win");
        }
        return false;
      }
    }
    return true;
  });

  // Alien bombs fall; collide with player.
  const bombSpeed = 150 + state.wave * 14;
  state.bombs = state.bombs.filter((b) => {
    b.y += bombSpeed * dt;
    if (b.y > H + 10) return false;
    if (
      state.invuln <= 0 &&
      b.x >= state.playerX - PLAYER_W / 2 && b.x <= state.playerX + PLAYER_W / 2 &&
      b.y >= PLAYER_Y && b.y <= PLAYER_Y + PLAYER_H + 6
    ) {
      loseLife();
      return false;
    }
    return true;
  });
}

function drawAlien(a) {
  const frame = Math.floor(state.anim * 2) % 2;
  ctx.fillStyle = ROW_COLORS[a.row];
  const x = a.x;
  const y = a.y;
  // Simple pixel-ish invader built from rectangles.
  ctx.fillRect(x + 6, y, ALIEN_W - 12, 6);
  ctx.fillRect(x + 2, y + 6, ALIEN_W - 4, 8);
  ctx.fillRect(x, y + 8, 4, 6);
  ctx.fillRect(x + ALIEN_W - 4, y + 8, 4, 6);
  if (frame === 0) {
    ctx.fillRect(x + 4, y + 14, 6, 6);
    ctx.fillRect(x + ALIEN_W - 10, y + 14, 6, 6);
  } else {
    ctx.fillRect(x, y + 14, 6, 6);
    ctx.fillRect(x + ALIEN_W - 6, y + 14, 6, 6);
  }
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(x + 8, y + 8, 4, 4);
  ctx.fillRect(x + ALIEN_W - 12, y + 8, 4, 4);
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Faint starfield.
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  for (let i = 0; i < 40; i += 1) {
    const sx = (i * 137 + 31) % W;
    const sy = (i * 89 + 17) % (H - 60);
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Ground line.
  ctx.strokeStyle = "rgba(62,207,142,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - 12);
  ctx.lineTo(W, H - 12);
  ctx.stroke();

  for (const a of state.aliens) if (a.alive) drawAlien(a);

  // Player ship (blinks while invulnerable).
  if (state.invuln <= 0 || Math.floor(state.invuln * 10) % 2 === 0) {
    ctx.fillStyle = "#3ecf8e";
    const px = state.playerX;
    ctx.beginPath();
    ctx.moveTo(px, PLAYER_Y - 8);
    ctx.lineTo(px + PLAYER_W / 2, PLAYER_Y + PLAYER_H);
    ctx.lineTo(px - PLAYER_W / 2, PLAYER_Y + PLAYER_H);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(px - 3, PLAYER_Y - 12, 6, 8);
  }

  ctx.fillStyle = "#f5f5f5";
  for (const b of state.bullets) ctx.fillRect(b.x - 2, b.y - 8, 4, 10);
  ctx.fillStyle = "#f87171";
  for (const b of state.bombs) {
    ctx.fillRect(b.x - 2, b.y, 4, 8);
    ctx.fillRect(b.x - 4, b.y + 3, 8, 2);
  }

  if (state.waveDelay > 0 && state.running) {
    ctx.fillStyle = "#3ecf8e";
    ctx.font = "600 22px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WAVE CLEARED", W / 2, H / 2);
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

function pointerToX(event) {
  const rect = els.canvas.getBoundingClientRect();
  return ((event.clientX - rect.left) / rect.width) * W;
}

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  state.pointerX = pointerToX(event);
  fire();
});
els.canvas.addEventListener("pointermove", (event) => {
  if (event.buttons > 0 || event.pointerType === "touch") state.pointerX = pointerToX(event);
});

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
  } else if (event.key === " ") {
    fire();
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") state.keys.left = false;
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") state.keys.right = false;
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
els.overlayKicker.textContent = "Star Invaders";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Clear every alien wave before they land. Three ships, escalating speed.";
els.overlay.hidden = false;
setStatus("Press Play to defend.");
updatePauseButton();
requestAnimationFrame(frame);