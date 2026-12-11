const { createGame, moveLane, setLane, updateGame, TAU } = window.AuroraCore;

const els = {
  best: document.querySelector("[data-best]"),
  canvas: document.querySelector("[data-canvas]"),
  combo: document.querySelector("[data-combo]"),
  laneDots: Array.from(document.querySelectorAll("[data-lane-dot]")),
  laneIn: document.querySelector("[data-lane-in]"),
  laneOut: document.querySelector("[data-lane-out]"),
  log: document.querySelector("[data-log]"),
  mute: document.querySelector("[data-mute]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayPrimary: document.querySelector("[data-overlay-primary]"),
  overlaySecondary: document.querySelector("[data-overlay-secondary]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  pause: document.querySelector("[data-pause]"),
  restart: document.querySelector("[data-restart]"),
  score: document.querySelector("[data-score]"),
  seedMeter: document.querySelector("[data-seed-meter]"),
  seeds: document.querySelector("[data-seeds]"),
  shields: document.querySelector("[data-shields]"),
  state: document.querySelector("[data-state]"),
  status: document.querySelector("[data-status]"),
  wave: document.querySelector("[data-wave]"),
};

const ctx = els.canvas.getContext("2d");
const BEST_KEY = "gameitall-aurora-best";
const logLines = [];
const particles = [];
let game = createGame({ seed: 1250612 });
let best = loadBest();
let newBest = false;
let lastTime = 0;
let paused = false;
let lastSeenEvent = null;
let starfield = [];

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

function loadBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* storage unavailable */
  }
}

function createRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function createElement(tag, className = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

function resizeCanvas() {
  const rect = els.canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(320, Math.round(rect.width));
  const height = Math.max(220, Math.round(rect.height));

  if (els.canvas.width !== width * ratio || els.canvas.height !== height * ratio) {
    els.canvas.width = width * ratio;
    els.canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    buildStarfield(width, height);
  }
}

function buildStarfield(width, height) {
  const random = createRandom(503);
  starfield = Array.from({ length: 92 }, () => ({
    x: random() * width,
    y: random() * height,
    r: 0.6 + random() * 1.7,
    alpha: 0.25 + random() * 0.6,
  }));
}

function laneRadius(lane) {
  const width = els.canvas.width / Math.min(window.devicePixelRatio || 1, 2);
  const height = els.canvas.height / Math.min(window.devicePixelRatio || 1, 2);
  const shortest = Math.min(width, height);
  return shortest * (0.19 + lane * 0.105);
}

function centerPoint() {
  return {
    x: (els.canvas.width / Math.min(window.devicePixelRatio || 1, 2)) / 2,
    y: (els.canvas.height / Math.min(window.devicePixelRatio || 1, 2)) / 2,
  };
}

function pointOnOrbit(lane, angle) {
  const center = centerPoint();
  const radius = laneRadius(lane);
  return {
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
    radius,
  };
}

function setStatus(message, tone = "") {
  els.status.textContent = message;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function addLog(tag, text) {
  logLines.unshift({ tag, text });
  logLines.splice(5);
}

function renderLog() {
  els.log.innerHTML = "";
  logLines.forEach((line) => {
    const row = createElement("div", "aurora-log-line");
    const tag = createElement("span");
    const code = document.createElement("code");
    tag.textContent = line.tag;
    code.textContent = line.text;
    row.append(tag, code);
    els.log.append(row);
  });
}

function spawnBurst(lane, angle, color, count) {
  const point = pointOnOrbit(lane, angle);
  for (let index = 0; index < count; index += 1) {
    const drift = angle + Math.PI + (Math.random() - 0.5) * 1.6;
    particles.push({
      x: point.x,
      y: point.y,
      vx: Math.cos(drift) * (34 + Math.random() * 86),
      vy: Math.sin(drift) * (34 + Math.random() * 86),
      age: 0,
      life: 0.4 + Math.random() * 0.45,
      size: 2 + Math.random() * 3.5,
      color,
    });
  }
}

function handleEvents() {
  const events = game.events;
  const seenIndex = lastSeenEvent ? events.indexOf(lastSeenEvent) : -1;
  const fresh = events.slice(seenIndex + 1);
  lastSeenEvent = events.length > 0 ? events[events.length - 1] : null;

  fresh.forEach((event) => {
    if (event.type === "seed") {
      sfx("score");
      setStatus("Seed gathered", "good");
      addLog("seed", `combo ${game.combo}`);
      spawnBurst(event.lane, event.angle, "#3ecf8e", 16);
      return;
    }

    if (event.type === "hazard") {
      sfx("error");
      setStatus("Shield struck", "alert");
      addLog("spark", `${game.shields} shields`);
      spawnBurst(event.lane, event.angle, "#fb7185", 22);
      return;
    }

    if (event.type === "wave") {
      sfx("match");
      setStatus("New wave blooming", "good");
      addLog("wave", `wave ${game.wave}`);
      spawnBurst(1, game.player.angle, "#38bdf8", 34);
      return;
    }

    if (event.type === "lost") {
      sfx("lose");
      newBest = game.score > best;
      if (newBest) {
        best = game.score;
        saveBest(best);
      }
      setStatus("Run ended", "alert");
      addLog("end", "orchard dark");
    }
  });
}

function updateHud() {
  const progress = game.totalSeeds > 0 ? (game.collectedSeeds / game.totalSeeds) * 100 : 0;

  els.wave.textContent = String(game.wave);
  els.seeds.textContent = `${game.collectedSeeds}/${game.totalSeeds}`;
  els.score.textContent = String(game.score);
  els.best.textContent = String(best);
  els.shields.textContent = String(Math.max(0, game.shields));
  els.combo.textContent = `Combo ${game.combo}`;
  els.seedMeter.style.width = `${progress}%`;
  els.state.textContent = paused ? "Paused" : game.state === "lost" ? "Lost" : "Live";
  els.laneDots.forEach((dot, index) => {
    dot.classList.toggle("is-active", index === game.player.lane);
  });

  renderLog();
  renderOverlay();
}

function renderOverlay() {
  if (!paused && game.state !== "lost") {
    els.overlay.hidden = true;
    return;
  }

  els.overlay.hidden = false;

  if (paused) {
    els.overlayKicker.textContent = "Paused";
    els.overlayTitle.textContent = "Orbit held";
    els.overlayText.textContent = `${game.score} points held at wave ${game.wave}.`;
    els.overlayPrimary.textContent = "Restart";
    els.overlaySecondary.textContent = "Resume";
    els.overlaySecondary.hidden = false;
    return;
  }

  els.overlayKicker.textContent = "Nightfall";
  els.overlayTitle.textContent = "Shields spent";
  els.overlayText.textContent = `${game.score} points across ${game.wave} waves.${newBest ? " New best!" : ""}`;
  els.overlayPrimary.textContent = "Restart";
  els.overlaySecondary.hidden = true;
}

function clearScene(width, height) {
  const gradient = ctx.createRadialGradient(width * 0.5, height * 0.48, 20, width * 0.5, height * 0.5, width * 0.62);
  gradient.addColorStop(0, "#20304f");
  gradient.addColorStop(0.52, "#172033");
  gradient.addColorStop(1, "#111827");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  starfield.forEach((star) => {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, TAU);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawRings(width, height) {
  const center = centerPoint();

  ctx.save();
  ctx.translate(center.x, center.y);

  game.lanes.forEach((lane, index) => {
    const radius = laneRadius(index);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.strokeStyle = index === game.player.lane ? "rgba(62, 207, 142, 0.78)" : "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = index === game.player.lane ? 3 : 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius + 1, game.player.angle - 0.24, game.player.angle + 0.24);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.52)";
    ctx.lineWidth = 5;
    ctx.stroke();
  });

  const core = ctx.createRadialGradient(0, 0, 3, 0, 0, Math.min(width, height) * 0.12);
  core.addColorStop(0, "#f8c14a");
  core.addColorStop(0.48, "rgba(62, 207, 142, 0.72)");
  core.addColorStop(1, "rgba(62, 207, 142, 0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(width, height) * 0.12, 0, TAU);
  ctx.fill();

  ctx.restore();
}

function drawSeed(item) {
  const point = pointOnOrbit(item.lane, item.angle);
  const pulse = 1 + Math.sin(game.time * 4 + item.angle) * 0.08;

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(item.angle + game.time * 0.9);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#3ecf8e";
  for (let petal = 0; petal < 4; petal += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, -8, 4, 9, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#f8c14a";
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawHazard(item) {
  const point = pointOnOrbit(item.lane, item.angle);
  const size = 12 + Math.sin(game.time * 5 + item.angle) * 2;

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(-game.time * 1.8 + item.angle);
  ctx.fillStyle = "#fb7185";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.7, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPlayer() {
  const point = pointOnOrbit(game.player.lane, game.player.angle);
  const tail = pointOnOrbit(game.player.lane, game.player.angle - 0.18);
  const hurt = game.time < game.invulnerableUntil;

  ctx.save();
  ctx.strokeStyle = hurt ? "rgba(251, 113, 133, 0.7)" : "rgba(62, 207, 142, 0.68)";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();

  ctx.fillStyle = hurt ? "#fb7185" : "#ffffff";
  ctx.beginPath();
  ctx.arc(point.x, point.y, 11, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.arc(point.x + Math.cos(game.player.angle) * 3, point.y + Math.sin(game.player.angle) * 3, 5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawParticles(dt) {
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.97;
    particle.vy *= 0.97;

    const alpha = Math.max(0, 1 - particle.age / particle.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * alpha, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (particle.age >= particle.life) {
      particles.splice(index, 1);
    }
  }
}

function render(dt) {
  resizeCanvas();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = els.canvas.width / ratio;
  const height = els.canvas.height / ratio;

  clearScene(width, height);
  drawRings(width, height);
  game.items.forEach((item) => {
    if (item.collected) return;
    if (item.type === "seed") {
      drawSeed(item);
    } else {
      drawHazard(item);
    }
  });
  drawPlayer();
  drawParticles(dt);
}

function frame(time) {
  const dt = Math.min(0.04, Math.max(0, (time - lastTime) / 1000 || 0));
  lastTime = time;

  if (!paused && game.state === "playing") {
    updateGame(game, dt);
    handleEvents();
  }

  updateHud();
  render(dt);
  window.requestAnimationFrame(frame);
}

function restartGame() {
  sfx("click");
  game = createGame({ seed: 1250612 + Math.floor(performance.now()) });
  paused = false;
  newBest = false;
  lastSeenEvent = null;
  particles.splice(0);
  logLines.splice(0);
  addLog("boot", "aurora/orchard");
  setStatus("Orbit live", "");
  els.canvas.focus();
}

function togglePause(force) {
  if (game.state === "lost") return;
  paused = typeof force === "boolean" ? force : !paused;
  setStatus(paused ? "Orbit held" : "Orbit live", paused ? "" : "good");
}

function cycleLane() {
  const next = game.player.lane >= game.lanes.length - 1 ? 0 : game.player.lane + 1;
  const previous = game.player.lane;
  setLane(game, next);
  if (game.player.lane !== previous) sfx("move");
}

function shiftLane(delta) {
  const previous = game.player.lane;
  moveLane(game, delta);
  if (game.player.lane !== previous) sfx("move");
}

function laneFromPointer(event) {
  const rect = els.canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const center = { x: rect.width / 2, y: rect.height / 2 };
  const distance = Math.hypot(x - center.x, y - center.y);
  const ratios = [0.19, 0.295, 0.4].map((value) => value * Math.min(rect.width, rect.height));
  const lane = ratios.reduce((best, radius, index) => (
    Math.abs(radius - distance) < Math.abs(ratios[best] - distance) ? index : best
  ), 0);
  const previous = game.player.lane;
  setLane(game, lane);
  if (game.player.lane !== previous) sfx("move");
  els.canvas.focus();
}

if (window.GameSfx) window.GameSfx.bindButton(els.mute);

els.laneIn.addEventListener("click", () => shiftLane(-1));
els.laneOut.addEventListener("click", () => shiftLane(1));
els.pause.addEventListener("click", () => togglePause());
els.restart.addEventListener("click", restartGame);
els.overlayPrimary.addEventListener("click", restartGame);
els.overlaySecondary.addEventListener("click", () => togglePause(false));
els.canvas.addEventListener("pointerdown", laneFromPointer);

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") {
    event.preventDefault();
    shiftLane(-1);
    return;
  }

  if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") {
    event.preventDefault();
    shiftLane(1);
    return;
  }

  if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    cycleLane();
    return;
  }

  if (event.key.toLowerCase() === "p") {
    togglePause();
    return;
  }

  if (event.key.toLowerCase() === "r") {
    restartGame();
  }
});

window.addEventListener("resize", resizeCanvas);

addLog("boot", "aurora/orchard");
setStatus("Orbit live", "");
window.requestAnimationFrame(frame);
