/* Reel It In — cast, react to the bite, then tap-reel against a moving zone. */
const W = 480;
const H = 520;
const WATER_Y = 170;
const BOBBER_X = W / 2 + 40;
const ROUND_TIME = 60;
const BAR_X = W - 74;       // reeling minigame bar
const BAR_Y = 90;
const BAR_W = 34;
const BAR_H = 330;
const BEST_KEY = "gameitall-fishing-best";

const FISH_TYPES = [
  { name: "Minnow", min: 0.2, max: 0.8, zone: 0.30, pull: 0.55, color: "#9ca3af", chance: 0.34 },
  { name: "Perch", min: 0.8, max: 2.2, zone: 0.24, pull: 0.75, color: "#facc15", chance: 0.30 },
  { name: "Bass", min: 2.0, max: 4.5, zone: 0.19, pull: 0.95, color: "#3ecf8e", chance: 0.22 },
  { name: "Catfish", min: 4.0, max: 8.0, zone: 0.15, pull: 1.15, color: "#60a5fa", chance: 0.11 },
  { name: "Golden Koi", min: 8.0, max: 14.0, zone: 0.12, pull: 1.35, color: "#f59e0b", chance: 0.03 },
];

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  weight: document.querySelector("[data-weight]"),
  fish: document.querySelector("[data-fish]"),
  time: document.querySelector("[data-time]"),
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
  phase: "idle",     // idle | waiting | bite | reeling | result
  timeLeft: ROUND_TIME,
  totalWeight: 0,
  fishCount: 0,
  waitTimer: 0,
  biteTimer: 0,
  resultTimer: 0,
  resultText: "",
  resultGood: false,
  fish: null,        // current fish type + weight
  marker: 0.5,       // 0 top .. 1 bottom of the bar
  markerV: 0,
  zoneCenter: 0.5,
  zoneTarget: 0.5,
  zoneTimer: 0,
  progress: 0,
  slack: 0,
  bobDip: 0,
  ripples: [],
  waveT: 0,
};

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.weight.textContent = `${state.totalWeight.toFixed(1)} kg`;
  els.fish.textContent = String(state.fishCount);
  els.time.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
  els.best.textContent = `${best.toFixed(1)} kg`;
}

function pickFish() {
  let roll = Math.random();
  for (const t of FISH_TYPES) {
    if (roll < t.chance) {
      const weight = t.min + Math.random() * (t.max - t.min);
      return { ...t, weight: Math.round(weight * 10) / 10 };
    }
    roll -= t.chance;
  }
  const t = FISH_TYPES[0];
  return { ...t, weight: t.min };
}

// --- Game flow ---------------------------------------------------------------
function startGame() {
  state.running = true;
  state.paused = false;
  state.phase = "idle";
  state.timeLeft = ROUND_TIME;
  state.totalWeight = 0;
  state.fishCount = 0;
  state.fish = null;
  state.slack = 0;
  state.ripples = [];
  els.overlay.hidden = true;
  setStatus("Click or press Space to cast your line.");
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
  setStatus("Back on the water.");
  updatePauseButton();
}

function togglePause() { if (state.paused) resumeGame(); else pauseGame(); }

function endRound() {
  state.running = false;
  const isBest = state.totalWeight > best;
  if (isBest) {
    best = Math.round(state.totalWeight * 10) / 10;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  }
  sfx(isBest ? "win" : "lose");
  updateHud();
  els.overlayKicker.textContent = "Weigh-in";
  els.overlayTitle.textContent = isBest ? "New best haul!" : "Round over";
  els.overlayText.textContent = `${state.fishCount} fish totaling ${state.totalWeight.toFixed(1)} kg. Best ${best.toFixed(1)} kg.`;
  els.overlayStart.textContent = "Fish again";
  els.overlay.hidden = false;
  setStatus(`Time! Haul: ${state.totalWeight.toFixed(1)} kg.`, isBest ? "good" : undefined);
  updatePauseButton();
}

function showResult(text, good, delay) {
  state.phase = "result";
  state.resultText = text;
  state.resultGood = good;
  state.resultTimer = delay;
  setStatus(text, good ? "good" : "alert");
}

function cast() {
  state.phase = "waiting";
  state.waitTimer = 1 + Math.random() * 3;
  state.fish = pickFish();
  state.bobDip = 0;
  state.ripples.push({ x: BOBBER_X, y: WATER_Y + 46, r: 4, t: 0 });
  sfx("whoosh");
  setStatus("Line cast… wait for the bite.");
}

function hook() {
  state.phase = "reeling";
  state.marker = 0.5;
  state.markerV = 0;
  state.zoneCenter = 0.5;
  state.zoneTarget = 0.5;
  state.zoneTimer = 0;
  state.progress = 0;
  sfx("hit");
  setStatus(`Hooked! Tap to reel in the ${state.fish.name}.`, "good");
}

function action() {
  if (!state.running || state.paused) return;
  if (state.phase === "idle") cast();
  else if (state.phase === "waiting") {
    sfx("error");
    showResult("Too early — you spooked it!", false, 0.9);
  } else if (state.phase === "bite") hook();
  else if (state.phase === "reeling") {
    state.markerV = Math.max(-0.9, state.markerV - 0.34);
    sfx("tap");
  }
}

// --- Simulation ------------------------------------------------------------------
function step(dt) {
  state.timeLeft -= dt;
  state.waveT += dt;
  if (state.timeLeft <= 0) { endRound(); return; }

  for (const r of state.ripples) { r.t += dt; r.r += 26 * dt; }
  state.ripples = state.ripples.filter((r) => r.t < 1.2);

  if (state.phase === "waiting") {
    state.waitTimer -= dt;
    state.bobDip = Math.sin(state.waveT * 3) * 2;
    if (state.waitTimer <= 0) {
      state.phase = "bite";
      // Bigger fish give a slightly shorter reaction window.
      state.biteTimer = 0.95 - state.fish.pull * 0.25;
      state.ripples.push({ x: BOBBER_X, y: WATER_Y + 46, r: 6, t: 0 });
      sfx("tick");
      setStatus("BITE! Press now!", "alert");
    }
  } else if (state.phase === "bite") {
    state.biteTimer -= dt;
    state.bobDip = 10 + Math.sin(state.waveT * 22) * 3;
    if (state.biteTimer <= 0) {
      sfx("error");
      showResult("It got away… too slow!", false, 0.9);
    }
  } else if (state.phase === "reeling") {
    stepReeling(dt);
  } else if (state.phase === "result") {
    state.resultTimer -= dt;
    if (state.resultTimer <= 0) {
      state.phase = "idle";
      setStatus("Cast again — click or Space.");
    }
  }
  updateHud();
}

function stepReeling(dt) {
  const f = state.fish;
  // Marker physics: gravity down, taps push up.
  state.markerV += f.pull * 1.15 * dt;
  state.markerV = Math.min(1.1, state.markerV);
  state.marker += state.markerV * dt;
  if (state.marker < 0) { state.marker = 0; state.markerV = Math.max(0, state.markerV); }
  if (state.marker > 1) { state.marker = 1; state.markerV = Math.min(0, state.markerV); }

  // Green zone wanders; bigger fish move it faster and shrink it as progress grows.
  state.zoneTimer -= dt;
  if (state.zoneTimer <= 0) {
    state.zoneTarget = 0.15 + Math.random() * 0.7;
    state.zoneTimer = 0.7 + Math.random() * 1.1;
  }
  state.zoneCenter += (state.zoneTarget - state.zoneCenter) * Math.min(1, dt * (1.2 + f.pull));
  const zoneHalf = (f.zone / 2) * (1 - state.progress * 0.35);

  const inside = Math.abs(state.marker - state.zoneCenter) <= zoneHalf;
  if (inside) state.progress += dt * 0.24;
  else state.progress -= dt * 0.13;
  state.progress = Math.max(0, Math.min(1, state.progress));

  if (state.progress >= 1) {
    state.totalWeight = Math.round((state.totalWeight + f.weight) * 10) / 10;
    state.fishCount += 1;
    sfx("score");
    showResult(`Caught a ${f.weight.toFixed(1)} kg ${f.name}!`, true, 1.1);
  } else if (state.marker >= 0.999 && state.markerV >= 0 && state.progress <= 0.001) {
    // Slack line at the bottom with no progress: the fish shakes free.
    state.slack = (state.slack || 0) + dt;
    if (state.slack > 1.2) {
      state.slack = 0;
      sfx("error");
      showResult(`The ${f.name} shook the hook!`, false, 0.9);
    }
  } else {
    state.slack = 0;
  }
}

// --- Rendering ---------------------------------------------------------------------
function drawWater() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);
  // Sky strip with a moon.
  ctx.fillStyle = "#232323";
  ctx.fillRect(0, 0, W, WATER_Y);
  ctx.fillStyle = "#e5e7eb";
  ctx.beginPath();
  ctx.arc(70, 60, 22, 0, Math.PI * 2);
  ctx.fill();
  // Water.
  ctx.fillStyle = "#16211d";
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  ctx.strokeStyle = "rgba(62,207,142,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 8) {
    const y = WATER_Y + Math.sin(x * 0.05 + state.waveT * 2) * 3;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Subtle wave lines.
  ctx.strokeStyle = "rgba(62,207,142,0.12)";
  for (let i = 1; i <= 4; i += 1) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) {
      const y = WATER_Y + i * 70 + Math.sin(x * 0.04 + state.waveT * 1.5 + i) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawRodAndBobber() {
  // Rod from the left bank.
  ctx.strokeStyle = "#a16207";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(20, H - 40);
  ctx.quadraticCurveTo(120, H - 200, 190, WATER_Y - 60);
  ctx.stroke();

  const bobY = WATER_Y + 46 + state.bobDip;
  if (state.phase !== "idle" && state.phase !== "result") {
    // Line.
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(190, WATER_Y - 60);
    ctx.lineTo(BOBBER_X, bobY - 8);
    ctx.stroke();
    // Bobber.
    ctx.fillStyle = "#f87171";
    ctx.beginPath();
    ctx.arc(BOBBER_X, bobY - 6, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#f5f5f5";
    ctx.beginPath();
    ctx.arc(BOBBER_X, bobY - 6, 8, 0, Math.PI);
    ctx.fill();
  }
  for (const r of state.ripples) {
    ctx.globalAlpha = Math.max(0, 1 - r.t);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (state.phase === "bite") {
    ctx.fillStyle = "#facc15";
    ctx.font = "bold 42px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", BOBBER_X, bobY - 34);
  }
}

function drawReelBar() {
  if (state.phase !== "reeling") return;
  const f = state.fish;
  // Track.
  ctx.fillStyle = "#242424";
  ctx.fillRect(BAR_X, BAR_Y, BAR_W, BAR_H);
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 1;
  ctx.strokeRect(BAR_X, BAR_Y, BAR_W, BAR_H);
  // Green zone.
  const zoneHalf = (f.zone / 2) * (1 - state.progress * 0.35);
  const zTop = BAR_Y + (state.zoneCenter - zoneHalf) * BAR_H;
  const zH = zoneHalf * 2 * BAR_H;
  ctx.fillStyle = "rgba(62,207,142,0.45)";
  ctx.fillRect(BAR_X, zTop, BAR_W, zH);
  // Marker (fish icon position).
  const my = BAR_Y + state.marker * BAR_H;
  const inside = Math.abs(state.marker - state.zoneCenter) <= zoneHalf;
  ctx.fillStyle = inside ? "#3ecf8e" : "#f87171";
  ctx.beginPath();
  ctx.ellipse(BAR_X + BAR_W / 2, my, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(BAR_X + BAR_W / 2 + 12, my);
  ctx.lineTo(BAR_X + BAR_W / 2 + 20, my - 6);
  ctx.lineTo(BAR_X + BAR_W / 2 + 20, my + 6);
  ctx.closePath();
  ctx.fill();

  // Progress bar.
  const px = BAR_X - 26;
  ctx.fillStyle = "#242424";
  ctx.fillRect(px, BAR_Y, 12, BAR_H);
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(px, BAR_Y + BAR_H * (1 - state.progress), 12, BAR_H * state.progress);
  ctx.fillStyle = "#9ca3af";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("REEL", px + 6, BAR_Y - 8);

  ctx.fillStyle = f.color;
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${f.name} ~${f.weight.toFixed(1)} kg`, 24, BAR_Y + 10);
  ctx.fillStyle = "#9ca3af";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText("Tap to keep the fish in the green.", 24, BAR_Y + 30);
}

function draw() {
  drawWater();
  drawRodAndBobber();
  drawReelBar();

  ctx.textAlign = "center";
  if (state.phase === "idle" && state.running) {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText("Click or press Space to cast", W / 2, H - 60);
  } else if (state.phase === "waiting") {
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Waiting for a bite…", W / 2, H - 60);
  } else if (state.phase === "result") {
    ctx.fillStyle = state.resultGood ? "#3ecf8e" : "#f87171";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.fillText(state.resultText, W / 2, H - 60);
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

// --- Input ---------------------------------------------------------------------------
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  action();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === " " || event.key === "Enter") {
    if (state.running && !state.paused) { action(); event.preventDefault(); }
  }
});

els.reset.addEventListener("click", startGame);
els.overlayStart.addEventListener("click", () => { if (state.paused) resumeGame(); else startGame(); });
els.pause.addEventListener("click", togglePause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

updateHud();
els.overlayKicker.textContent = "Reel It In";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "60 seconds. Cast, wait for the “!” and hook fast, then tap to keep the marker in the green zone. Bigger fish fight harder.";
els.overlay.hidden = false;
setStatus("Press Cast to start.");
updatePauseButton();
requestAnimationFrame(frame);