/* Fruit Slice — swipe flying fruit, never touch a bomb. */
const W = 560;
const H = 480;
const GRAVITY = 950;
const BEST_KEY = "gameitall-fruit-slice-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  score: document.querySelector("[data-score]"),
  lives: document.querySelector("[data-lives]"),
  combo: document.querySelector("[data-combo]"),
  best: document.querySelector("[data-best]"),
  status: document.querySelector("[data-status]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

const ctx = els.canvas.getContext("2d");

const TYPES = [
  { name: "watermelon", color: "#3ecf8e", flesh: "#f87171", r: 28 },
  { name: "orange", color: "#fb923c", flesh: "#fdba74", r: 24 },
  { name: "berry", color: "#a78bfa", flesh: "#c4b5fd", r: 20 },
  { name: "lemon", color: "#facc15", flesh: "#fde68a", r: 22 },
];

const state = {
  running: false,
  paused: false,
  score: 0,
  lives: 3,
  streak: 0,
  elapsed: 0,
  spawnIn: 0.8,
  fruits: [],
  halves: [],
  particles: [],
  popups: [],
  trail: [],
  pointerDown: false,
  swipeSlices: 0,
  shake: 0,
  flash: 0,
};

let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBestHud() {
  els.best.textContent = best > 0 ? String(best) : "—";
}

function multiplier() {
  return Math.min(4, 1 + Math.floor(state.streak / 6));
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.lives.textContent = "❤".repeat(state.lives) + "♡".repeat(Math.max(0, 3 - state.lives));
  els.combo.textContent = `${state.streak} · ×${multiplier()}`;
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function spawnFruit(forceBomb) {
  const isBomb = forceBomb || (state.elapsed > 6 && Math.random() < 0.14);
  const type = isBomb ? null : TYPES[Math.floor(Math.random() * TYPES.length)];
  const x = rand(70, W - 70);
  state.fruits.push({
    x,
    y: H + 40,
    vx: ((W / 2 - x) / W) * 180 + rand(-60, 60),
    vy: rand(-770, -630),
    rot: rand(0, Math.PI * 2),
    spin: rand(-3, 3),
    r: isBomb ? 24 : type.r,
    type,
    bomb: isBomb,
    sliced: false,
  });
}

function spawnWave() {
  const count = 1 + Math.floor(Math.random() * Math.min(3, 1 + state.elapsed / 18));
  for (let i = 0; i < count; i += 1) spawnFruit(false);
  state.spawnIn = Math.max(0.7, 1.7 - state.elapsed * 0.014) * rand(0.8, 1.2);
}

function addPopup(x, y, text, color) {
  state.popups.push({ x, y, text, color, life: 0.9 });
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const velocity = rand(speed * 0.3, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 60,
      r: rand(2, 5),
      color,
      life: rand(0.4, 0.8),
    });
  }
}

function sliceFruit(fruit, ax, ay, bx, by) {
  fruit.sliced = true;
  if (fruit.bomb) {
    state.lives -= 1;
    state.streak = 0;
    state.shake = 0.45;
    state.flash = 0.55;
    burst(fruit.x, fruit.y, "#f59e0b", 16, 320);
    burst(fruit.x, fruit.y, "#9ca3af", 10, 220);
    addPopup(fruit.x, fruit.y, "BOOM!", "#f87171");
    sfx("error");
    setStatus(`Bomb sliced! ${state.lives} ${state.lives === 1 ? "life" : "lives"} left.`, "alert");
    updateHud();
    if (state.lives <= 0) gameOver();
    return;
  }
  state.streak += 1;
  state.swipeSlices += 1;
  const gained = 10 * multiplier();
  state.score += gained;
  addPopup(fruit.x, fruit.y, `+${gained}`, "#3ecf8e");
  burst(fruit.x, fruit.y, fruit.type.color, 10, 240);
  // Two halves fly apart perpendicular to the swipe direction.
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  for (const side of [-1, 1]) {
    state.halves.push({
      x: fruit.x, y: fruit.y,
      vx: fruit.vx + px * side * 130,
      vy: fruit.vy * 0.4 + py * side * 130 - 60,
      rot: Math.atan2(dy, dx) + (side === 1 ? 0 : Math.PI),
      spin: side * rand(2, 5),
      r: fruit.r,
      type: fruit.type,
      life: 1.1,
    });
  }
  if (state.swipeSlices === 3) {
    state.score += 25;
    addPopup(fruit.x, fruit.y - 26, "COMBO +25", "#facc15");
    sfx("score");
    setStatus("Triple slice combo! +25 bonus.", "good");
  } else {
    sfx("pop");
  }
  updateHud();
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function checkSwipe(ax, ay, bx, by) {
  if (Math.hypot(bx - ax, by - ay) < 2) return;
  for (const fruit of state.fruits) {
    if (fruit.sliced) continue;
    if (distToSegment(fruit.x, fruit.y, ax, ay, bx, by) < fruit.r + 4) {
      sliceFruit(fruit, ax, ay, bx, by);
      if (!state.running) break;
    }
  }
  state.fruits = state.fruits.filter((f) => !f.sliced);
}

function step(dt) {
  state.elapsed += dt;
  state.spawnIn -= dt;
  if (state.spawnIn <= 0) spawnWave();
  state.shake = Math.max(0, state.shake - dt);
  state.flash = Math.max(0, state.flash - dt * 1.6);

  for (const fruit of state.fruits) {
    fruit.vy += GRAVITY * dt;
    fruit.x += fruit.vx * dt;
    fruit.y += fruit.vy * dt;
    fruit.rot += fruit.spin * dt;
  }
  const missed = state.fruits.filter((f) => f.y > H + 60 && f.vy > 0);
  if (missed.length > 0) {
    state.fruits = state.fruits.filter((f) => !(f.y > H + 60 && f.vy > 0));
    const missedFruit = missed.some((f) => !f.bomb);
    if (missedFruit && state.streak > 0) {
      state.streak = 0;
      updateHud();
      setStatus("Missed fruit — combo reset.", "alert");
    }
  }

  for (const half of state.halves) {
    half.vy += GRAVITY * dt;
    half.x += half.vx * dt;
    half.y += half.vy * dt;
    half.rot += half.spin * dt;
    half.life -= dt;
  }
  state.halves = state.halves.filter((h) => h.life > 0 && h.y < H + 90);

  for (const p of state.particles) {
    p.vy += GRAVITY * 0.6 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  for (const popup of state.popups) {
    popup.y -= 44 * dt;
    popup.life -= dt;
  }
  state.popups = state.popups.filter((p) => p.life > 0);

  const now = performance.now() / 1000;
  state.trail = state.trail.filter((pt) => now - pt.t < 0.22);
}

function drawFruit(fruit) {
  ctx.save();
  ctx.translate(fruit.x, fruit.y);
  ctx.rotate(fruit.rot);
  if (fruit.bomb) {
    ctx.fillStyle = "#2f2f2f";
    ctx.beginPath();
    ctx.arc(0, 0, fruit.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#525252";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.arc(-fruit.r * 0.35, -fruit.r * 0.35, fruit.r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#a3a3a3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fruit.r * 0.4, -fruit.r * 0.7);
    ctx.quadraticCurveTo(fruit.r * 0.9, -fruit.r * 1.3, fruit.r * 0.6, -fruit.r * 1.5);
    ctx.stroke();
    ctx.fillStyle = Math.random() < 0.5 ? "#facc15" : "#fb923c";
    ctx.beginPath();
    ctx.arc(fruit.r * 0.6, -fruit.r * 1.5, 3 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = fruit.type.color;
    ctx.beginPath();
    ctx.arc(0, 0, fruit.r, 0, Math.PI * 2);
    ctx.fill();
    if (fruit.type.name === "watermelon") {
      ctx.strokeStyle = "rgba(20, 83, 45, 0.55)";
      ctx.lineWidth = 4;
      for (const offset of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.arc(offset * fruit.r, 0, fruit.r * 0.9, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
      }
    } else if (fruit.type.name === "berry") {
      ctx.fillStyle = "rgba(49, 20, 90, 0.4)";
      for (const [ox, oy] of [[-6, -4], [6, 2], [-2, 8]]) {
        ctx.beginPath();
        ctx.arc(ox, oy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fruit.type.name === "orange") {
      ctx.fillStyle = "#3f6212";
      ctx.fillRect(-3, -fruit.r - 5, 6, 7);
    }
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.beginPath();
    ctx.arc(-fruit.r * 0.35, -fruit.r * 0.4, fruit.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate(rand(-6, 6) * state.shake, rand(-6, 6) * state.shake);
  }
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(-10, -10, W + 20, H + 20);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let y = 60; y < H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  for (const half of state.halves) {
    ctx.save();
    ctx.translate(half.x, half.y);
    ctx.rotate(half.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, half.life));
    ctx.fillStyle = half.type.flesh;
    ctx.beginPath();
    ctx.arc(0, 0, half.r, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = half.type.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, half.r - 2, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  for (const fruit of state.fruits) drawFruit(fruit);

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const now = performance.now() / 1000;
  if (state.trail.length > 1) {
    for (let i = 1; i < state.trail.length; i += 1) {
      const a = state.trail[i - 1];
      const b = state.trail[i];
      const age = Math.max(0, 1 - (now - b.t) / 0.22);
      ctx.strokeStyle = `rgba(62, 207, 142, ${0.7 * age})`;
      ctx.lineWidth = 2 + 5 * age;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  ctx.textAlign = "center";
  ctx.font = "700 18px system-ui, sans-serif";
  for (const popup of state.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, popup.life * 1.4));
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, popup.x, popup.y);
  }
  ctx.globalAlpha = 1;

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(220, 38, 38, ${state.flash * 0.35})`;
    ctx.fillRect(-10, -10, W + 20, H + 20);
  }
  ctx.restore();
}

function gameOver() {
  state.running = false;
  state.pointerDown = false;
  const isBest = state.score > best;
  if (isBest) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Out of lives";
  els.overlayText.textContent =
    `You scored ${state.score} points in ${Math.floor(state.elapsed)} seconds.` +
    (best > 0 ? ` Best: ${best}.` : "");
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${state.score}!` : `Game over at ${state.score}.`, isBest ? "good" : "alert");
  updatePauseButton();
}

function start() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.lives = 3;
  state.streak = 0;
  state.elapsed = 0;
  state.spawnIn = 0.7;
  state.fruits = [];
  state.halves = [];
  state.particles = [];
  state.popups = [];
  state.trail = [];
  state.pointerDown = false;
  state.swipeSlices = 0;
  state.shake = 0;
  state.flash = 0;
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Play again";
  updateHud();
  updatePauseButton();
  setStatus("Slice away — dodge the bombs!");
  sfx("click");
}

function pauseGame() {
  if (!state.running || state.paused) return;
  state.paused = true;
  state.pointerDown = false;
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
  setStatus("Slice away — dodge the bombs!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function canvasPoint(event) {
  const rect = els.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

els.canvas.addEventListener("pointerdown", (event) => {
  if (!state.running || state.paused) return;
  event.preventDefault();
  els.canvas.setPointerCapture(event.pointerId);
  state.pointerDown = true;
  state.swipeSlices = 0;
  const pt = canvasPoint(event);
  state.trail = [{ ...pt, t: performance.now() / 1000 }];
});

els.canvas.addEventListener("pointermove", (event) => {
  if (!state.pointerDown || !state.running || state.paused) return;
  event.preventDefault();
  const pt = canvasPoint(event);
  const prev = state.trail[state.trail.length - 1];
  state.trail.push({ ...pt, t: performance.now() / 1000 });
  if (prev) checkSwipe(prev.x, prev.y, pt.x, pt.y);
});

function endSwipe() {
  state.pointerDown = false;
  state.swipeSlices = 0;
}
els.canvas.addEventListener("pointerup", endSwipe);
els.canvas.addEventListener("pointercancel", endSwipe);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (!els.overlay.hidden && event.key === "Enter") {
    event.preventDefault();
    if (state.paused) resumeGame();
    else start();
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

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

let lastTime = null;
function frame(now) {
  if (lastTime === null) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (state.running && !state.paused) step(dt);
  draw();
  window.requestAnimationFrame(frame);
}

loadBestHud();
updateHud();
updatePauseButton();
els.overlayKicker.textContent = "Fruit Slice";
els.overlayTitle.textContent = "Ready to slice?";
els.overlayText.textContent = "Swipe with your mouse or finger to slice fruit. Slicing a bomb costs one of your three lives; missed fruit only resets your combo. Slice 3 in one swipe for a bonus.";
els.overlay.hidden = false;
setStatus("Press Play to start slicing.");
window.requestAnimationFrame(frame);