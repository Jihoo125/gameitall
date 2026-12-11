/* Color Gate — bounce upward through rotating color rings. */
const W = 420;
const H = 560;
const GRAVITY = 1400;
const JUMP_V = -600;
const BALL_R = 9;
const GATE_R = 74;
const GATE_T = 13;
const SPACING = 250;
const BEST_KEY = "gameitall-color-gate-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const PALETTE = [
  { hex: "#3ecf8e", name: "Emerald" },
  { hex: "#facc15", name: "Gold" },
  { hex: "#a78bfa", name: "Violet" },
  { hex: "#f87171", name: "Coral" },
];

const els = {
  canvas: document.querySelector("[data-canvas]"),
  score: document.querySelector("[data-score]"),
  color: document.querySelector("[data-color]"),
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

const state = {
  running: false,
  paused: false,
  ballY: 0, // world coordinates; up is negative
  vy: 0,
  colorIndex: 0,
  cameraY: -H * 0.62,
  score: 0,
  gates: [],
  stars: [],
  particles: [],
  trail: [],
  nextGateY: 0,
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

function updateHud() {
  els.score.textContent = String(state.score);
  const color = PALETTE[state.colorIndex];
  els.color.textContent = color.name;
  els.color.style.color = color.hex;
}

function updatePauseButton() {
  els.pause.disabled = !state.running;
  els.pause.textContent = state.paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", state.paused ? "Resume game" : "Pause game");
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function shuffledColors() {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function addGate(worldY) {
  state.gates.push({
    y: worldY,
    rotation: rand(0, Math.PI * 2),
    speed: rand(0.45, 1.0) * (Math.random() < 0.5 ? -1 : 1),
    colors: shuffledColors(),
    cleared: false,
    scored: false,
  });
  state.stars.push({
    y: worldY + SPACING / 2,
    taken: false,
    spin: rand(0, Math.PI * 2),
  });
}

function generateAhead() {
  while (state.nextGateY > state.ballY - H * 1.4) {
    addGate(state.nextGateY);
    state.nextGateY -= SPACING;
  }
  state.gates = state.gates.filter((g) => g.y < state.cameraY + H + 240);
  state.stars = state.stars.filter((s) => s.y < state.cameraY + H + 240 && !s.taken);
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(60, 240);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: rand(2, 4),
      color,
      life: rand(0.35, 0.7),
    });
  }
}

function jump() {
  if (!state.running || state.paused) return;
  state.vy = JUMP_V;
  sfx("tap");
  burst(W / 2, state.ballY + BALL_R, "rgba(255,255,255,0.8)", 4);
}

function gateSegmentAt(gate, angle) {
  let rel = (angle - gate.rotation) % (Math.PI * 2);
  if (rel < 0) rel += Math.PI * 2;
  return Math.floor(rel / (Math.PI / 2)) % 4;
}

function crash(reason) {
  state.running = false;
  state.flash = 0.6;
  burst(W / 2, state.ballY, PALETTE[state.colorIndex].hex, 22);
  const isBest = state.score > best;
  if (isBest) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  sfx("lose");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = isBest ? "New best run!" : reason === "fall" ? "You fell!" : "Wrong color!";
  els.overlayText.textContent =
    `You passed ${state.score} gate${state.score === 1 ? "" : "s"}.` +
    (best > 0 ? ` Best: ${best}.` : "");
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${state.score} gates!` : "Run over.", isBest ? "good" : "alert");
  updatePauseButton();
}

function step(dt) {
  state.flash = Math.max(0, state.flash - dt * 1.8);

  // Substep so the ball never tunnels through a thin ring.
  const travel = Math.abs(state.vy) * dt;
  const steps = Math.max(1, Math.ceil(travel / 7));
  const subDt = dt / steps;
  for (let i = 0; i < steps && state.running; i += 1) {
    state.vy += GRAVITY * subDt;
    state.ballY += state.vy * subDt;

    for (const gate of state.gates) {
      const dy = state.ballY - gate.y;
      const dist = Math.abs(dy); // ball x is fixed at the gate center
      // Only the entry crossing (ball below the ring center) is tested;
      // once the ball rises past the center the gate is cleared.
      if (!gate.cleared && dy >= 0 && dist <= GATE_R + GATE_T / 2 + BALL_R && dist >= GATE_R - GATE_T / 2 - BALL_R) {
        const segment = gateSegmentAt(gate, Math.PI / 2);
        if (gate.colors[segment] !== state.colorIndex) {
          crash("color");
          return;
        }
      }
      if (!gate.cleared && state.ballY < gate.y) gate.cleared = true;
      if (!gate.scored && state.ballY < gate.y - GATE_R - BALL_R) {
        gate.scored = true;
        state.score += 1;
        sfx("score");
        updateHud();
        setStatus(`Gate ${state.score} passed!`, "good");
      }
    }

    for (const star of state.stars) {
      if (!star.taken && Math.abs(state.ballY - star.y) < BALL_R + 12) {
        star.taken = true;
        let next = state.colorIndex;
        while (next === state.colorIndex) next = Math.floor(Math.random() * PALETTE.length);
        state.colorIndex = next;
        burst(W / 2, star.y, PALETTE[next].hex, 14);
        sfx("flip");
        updateHud();
        setStatus(`Color changed to ${PALETTE[next].name}.`);
      }
    }
  }
  if (!state.running) return;

  for (const gate of state.gates) gate.rotation += gate.speed * dt;
  for (const star of state.stars) star.spin += 2.4 * dt;

  state.cameraY = Math.min(state.cameraY, state.ballY - H * 0.62);
  generateAhead();

  state.trail.push({ y: state.ballY, life: 0.35 });
  for (const t of state.trail) t.life -= dt;
  state.trail = state.trail.filter((t) => t.life > 0);

  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.ballY - state.cameraY > H + BALL_R * 3) crash("fall");
}

function drawStar(x, y, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const radius = i % 2 === 0 ? 12 : 4.5;
    const angle = (i / 8) * Math.PI * 2;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff7d6";
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  const gridOffset = ((-state.cameraY) % 56 + 56) % 56;
  for (let y = gridOffset - 56; y < H + 56; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  for (const star of state.stars) {
    const sy = star.y - state.cameraY;
    if (sy < -30 || sy > H + 30 || star.taken) continue;
    drawStar(W / 2, sy, star.spin);
  }

  for (const gate of state.gates) {
    const gy = gate.y - state.cameraY;
    if (gy < -GATE_R - 30 || gy > H + GATE_R + 30) continue;
    ctx.lineWidth = GATE_T;
    ctx.lineCap = "butt";
    for (let i = 0; i < 4; i += 1) {
      const start = gate.rotation + i * (Math.PI / 2) + 0.035;
      const end = gate.rotation + (i + 1) * (Math.PI / 2) - 0.035;
      ctx.strokeStyle = PALETTE[gate.colors[i]].hex;
      ctx.beginPath();
      ctx.arc(W / 2, gy, GATE_R, start, end);
      ctx.stroke();
    }
  }

  const ballScreenY = state.ballY - state.cameraY;
  for (const t of state.trail) {
    ctx.globalAlpha = Math.max(0, t.life / 0.35) * 0.3;
    ctx.fillStyle = PALETTE[state.colorIndex].hex;
    ctx.beginPath();
    ctx.arc(W / 2, t.y - state.cameraY, BALL_R * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y - state.cameraY, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = PALETTE[state.colorIndex].hex;
  ctx.beginPath();
  ctx.arc(W / 2, ballScreenY, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(220, 38, 38, ${state.flash * 0.3})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function start() {
  state.running = true;
  state.paused = false;
  state.ballY = 0;
  state.vy = JUMP_V;
  state.colorIndex = Math.floor(Math.random() * PALETTE.length);
  state.cameraY = -H * 0.62;
  state.score = 0;
  state.gates = [];
  state.stars = [];
  state.particles = [];
  state.trail = [];
  state.flash = 0;
  state.nextGateY = -SPACING;
  generateAhead();
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Play again";
  updateHud();
  updatePauseButton();
  setStatus("Jump! Match your color to the ring.");
  sfx("click");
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
  setStatus("Jump! Match your color to the ring.");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (event.key === " " || event.key === "ArrowUp") {
    if (!els.overlay.hidden) {
      if (event.key === " ") {
        event.preventDefault();
        if (state.paused) resumeGame();
        else start();
      }
      return;
    }
    event.preventDefault();
    jump();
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
els.overlayKicker.textContent = "Color Gate";
els.overlayTitle.textContent = "Match the color, climb the tower";
els.overlayText.textContent = "Tap, click, or press Space to jump. Cross each ring only where its arc matches your ball's color. Grab stars to change color — one wrong touch ends the run.";
els.overlay.hidden = false;
setStatus("Press Play to start climbing.");
window.requestAnimationFrame(frame);