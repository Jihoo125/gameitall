// Road Cross — hop across traffic, ride logs and turtles, fill the home slots.
const W = 640;
const H = 520;
const CELL = 40;
const COLS = 16;
const ROWS = 13;
const BEST_KEY = "gameitall-frogger-best";
const HOME_COLS = [1, 4, 8, 11, 14];

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  lives: document.querySelector("[data-lives]"),
  level: document.querySelector("[data-level]"),
  time: document.querySelector("[data-time]"),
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
  frog: { px: 8 * CELL + CELL / 2, row: 12 },
  bestRow: 12,
  lanes: [],
  homes: [],
  score: 0,
  lives: 3,
  level: 1,
  time: 30,
  timeMax: 30,
  clock: 0,
  hopCooldown: 0,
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
  els.level.textContent = String(state.level);
  els.time.textContent = String(Math.max(0, Math.ceil(state.time)));
}

function speedMult() {
  return Math.min(2.2, 1 + (state.level - 1) * 0.18);
}

function makeLanes() {
  const lanes = [];
  const road = [
    { row: 7, dir: -1, speed: 95, len: 64, count: 3, color: "#9ca3af" },
    { row: 8, dir: 1, speed: 60, len: 96, count: 2, color: "#6b7280" },
    { row: 9, dir: -1, speed: 140, len: 56, count: 3, color: "#e5e7eb" },
    { row: 10, dir: 1, speed: 80, len: 64, count: 3, color: "#3ecf8e" },
    { row: 11, dir: -1, speed: 110, len: 56, count: 3, color: "#9ca3af" },
  ];
  for (const r of road) {
    const spacing = (W + 160) / r.count;
    const items = [];
    for (let i = 0; i < r.count; i += 1) items.push(i * spacing - 80);
    lanes.push({ type: "road", ...r, spacing, items });
  }
  const river = [
    { row: 1, dir: 1, speed: 55, len: 150, count: 3, kind: "log" },
    { row: 2, dir: -1, speed: 75, len: 90, count: 3, kind: "turtle" },
    { row: 3, dir: 1, speed: 90, len: 120, count: 3, kind: "log" },
    { row: 4, dir: -1, speed: 50, len: 90, count: 3, kind: "turtle" },
    { row: 5, dir: 1, speed: 65, len: 170, count: 3, kind: "log" },
  ];
  for (const r of river) {
    const spacing = (W + 140) / r.count;
    const items = [];
    for (let i = 0; i < r.count; i += 1) items.push({ x: i * spacing - 70, phase: i * 2.3 });
    lanes.push({ type: "river", ...r, spacing, items });
  }
  return lanes;
}

function laneAt(row) {
  return state.lanes.find((l) => l.row === row) || null;
}

function turtleUnder(item) {
  return ((state.clock + item.phase) % 7) > 4.6;
}

function resetFrog() {
  state.frog = { px: 8 * CELL + CELL / 2, row: 12 };
  state.bestRow = 12;
  state.timeMax = Math.max(14, 32 - (state.level - 1) * 3);
  state.time = state.timeMax;
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.lives = 3;
  state.level = 1;
  state.homes = HOME_COLS.map(() => false);
  state.lanes = makeLanes();
  state.clock = 0;
  resetFrog();
  els.overlay.hidden = true;
  setStatus("Cross the road, ride the river!");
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
  setStatus("Keep hopping!");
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
  els.overlayTitle.textContent = "Out of frogs";
  els.overlayText.textContent = `Score ${state.score} · Level ${state.level} · Best ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("The crossing got the better of you.", "alert");
  updatePauseButton();
}

function die(reason) {
  state.lives -= 1;
  sfx("error");
  updateHud();
  if (state.lives <= 0) { gameOver(); return; }
  const messages = {
    car: "Squashed by traffic!",
    water: "Splash! Logs and turtles only.",
    edge: "Swept off the screen!",
    hedge: "Only the home slots are safe.",
    time: "Too slow! Time ran out.",
  };
  setStatus(`${messages[reason] || "Ouch!"} ${state.lives} left.`, "alert");
  resetFrog();
}

function reachHome(col) {
  const slot = HOME_COLS.indexOf(col);
  if (slot === -1 || state.homes[slot]) { die("hedge"); return; }
  state.homes[slot] = true;
  const bonus = 50 + Math.floor(state.time) * 2;
  state.score += bonus;
  sfx("score");
  if (state.homes.every(Boolean)) {
    state.level += 1;
    state.score += 200;
    state.homes = HOME_COLS.map(() => false);
    state.lanes = makeLanes();
    setStatus(`Level ${state.level}! Traffic speeds up.`, "good");
    sfx("win");
  } else {
    setStatus(`Home safe! +${bonus}.`, "good");
  }
  if (state.score > best) { best = state.score; saveBest(); }
  resetFrog();
  updateHud();
}

function hop(dx, dy) {
  if (!state.running || state.paused || state.hopCooldown > 0) return;
  const f = state.frog;
  if (f.row === 0 && dy === 0) return;
  const px = Math.max(CELL / 2, Math.min(W - CELL / 2, f.px + dx * CELL));
  const row = Math.max(0, Math.min(ROWS - 1, f.row + dy));
  f.px = px;
  f.row = row;
  state.hopCooldown = 0.14;
  sfx("move");
  if (row === 0) {
    reachHome(Math.floor(px / CELL));
    return;
  }
  if (row < state.bestRow) {
    state.bestRow = row;
    state.score += 10;
    if (state.score > best) { best = state.score; saveBest(); }
    updateHud();
  }
}

function step(dt) {
  state.clock += dt;
  if (state.hopCooldown > 0) state.hopCooldown -= dt;
  state.time -= dt;
  if (state.time <= 0) { die("time"); return; }
  const prevTime = Math.ceil(state.time + dt);
  if (Math.ceil(state.time) !== prevTime) updateHud();

  const mult = speedMult();
  for (const lane of state.lanes) {
    const v = lane.dir * lane.speed * mult * dt;
    const total = lane.spacing * lane.count;
    if (lane.type === "road") {
      for (let i = 0; i < lane.items.length; i += 1) {
        let x = lane.items[i] + v;
        if (lane.dir > 0 && x > W + 80) x -= total;
        if (lane.dir < 0 && x + lane.len < -80) x += total;
        lane.items[i] = x;
      }
    } else {
      for (const item of lane.items) {
        item.x += v;
        if (lane.dir > 0 && item.x > W + 80) item.x -= total;
        if (lane.dir < 0 && item.x + lane.len < -80) item.x += total;
      }
    }
  }

  const f = state.frog;
  const lane = laneAt(f.row);
  if (!lane) return; // safe grass rows

  if (lane.type === "road") {
    for (const x of lane.items) {
      if (f.px + 12 > x && f.px - 12 < x + lane.len) { die("car"); return; }
    }
    return;
  }

  // River: must be standing on a log or a surfaced turtle group.
  let riding = null;
  for (const item of lane.items) {
    if (f.px >= item.x + 4 && f.px <= item.x + lane.len - 4) {
      if (lane.kind === "turtle" && turtleUnder(item)) continue;
      riding = item;
      break;
    }
  }
  if (!riding) { die("water"); return; }
  f.px += lane.dir * lane.speed * mult * dt;
  if (f.px < 10 || f.px > W - 10) { die("edge"); return; }
}

function drawFrog(x, y, size) {
  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.42, size * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1c1c1c";
  ctx.beginPath();
  ctx.arc(x - size * 0.18, y - size * 0.22, 2.6, 0, Math.PI * 2);
  ctx.arc(x + size * 0.18, y - size * 0.22, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  for (let row = 0; row < ROWS; row += 1) {
    const y = row * CELL;
    if (row === 0) {
      ctx.fillStyle = "#1e3a2a";
      ctx.fillRect(0, y, W, CELL);
      HOME_COLS.forEach((col, i) => {
        ctx.fillStyle = state.homes[i] ? "#2f5d3f" : "#173021";
        ctx.fillRect(col * CELL + 3, y + 3, CELL - 6, CELL - 6);
        if (state.homes[i]) drawFrog(col * CELL + CELL / 2, y + CELL / 2, 30);
      });
    } else if (row >= 1 && row <= 5) {
      ctx.fillStyle = "#12283a";
      ctx.fillRect(0, y, W, CELL);
    } else if (row >= 7 && row <= 11) {
      ctx.fillStyle = "#242424";
      ctx.fillRect(0, y, W, CELL);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 18]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = row === 6 ? "#234832" : "#1f3d2b";
      ctx.fillRect(0, y, W, CELL);
    }
  }

  for (const lane of state.lanes) {
    const y = lane.row * CELL;
    if (lane.type === "road") {
      for (const x of lane.items) {
        ctx.fillStyle = lane.color;
        ctx.fillRect(x, y + 8, lane.len, CELL - 16);
        ctx.fillStyle = "#1c1c1c";
        const windX = lane.dir > 0 ? x + lane.len - 18 : x + 8;
        ctx.fillRect(windX, y + 12, 10, CELL - 24);
      }
    } else if (lane.kind === "log") {
      for (const item of lane.items) {
        ctx.fillStyle = "#7c4a21";
        ctx.fillRect(item.x, y + 9, lane.len, CELL - 18);
        ctx.fillStyle = "#5d3717";
        for (let k = 1; k < 4; k += 1) {
          ctx.fillRect(item.x + (lane.len / 4) * k, y + 9, 3, CELL - 18);
        }
      }
    } else {
      for (const item of lane.items) {
        const under = turtleUnder(item);
        ctx.globalAlpha = under ? 0.22 : 1;
        for (let k = 0; k < 3; k += 1) {
          const tx = item.x + 15 + k * 30;
          ctx.fillStyle = "#2ea88a";
          ctx.beginPath();
          ctx.arc(tx, y + CELL / 2, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1c1c1c";
          ctx.beginPath();
          ctx.arc(tx - 3, y + CELL / 2 - 3, 1.8, 0, Math.PI * 2);
          ctx.arc(tx + 3, y + CELL / 2 - 3, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  const f = state.frog;
  drawFrog(f.px, f.row * CELL + CELL / 2, 34);

  // Crossing timer bar along the bottom edge.
  const ratio = Math.max(0, state.time / state.timeMax);
  ctx.fillStyle = ratio < 0.25 ? "#f87171" : "#3ecf8e";
  ctx.fillRect(0, H - 5, W * ratio, 5);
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

let pointerStart = null;
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const rect = els.canvas.getBoundingClientRect();
  pointerStart = {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
});
els.canvas.addEventListener("pointerup", (event) => {
  if (!pointerStart) return;
  const rect = els.canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  const y = ((event.clientY - rect.top) / rect.height) * H;
  const dx = x - pointerStart.x;
  const dy = y - pointerStart.y;
  pointerStart = null;
  if (!state.running || state.paused) return;
  if (Math.hypot(dx, dy) > 18) {
    // Swipe.
    if (Math.abs(dx) > Math.abs(dy)) hop(Math.sign(dx), 0);
    else hop(0, Math.sign(dy));
    return;
  }
  // Tap: hop toward the tapped side of the frog.
  const fx = state.frog.px;
  const fy = state.frog.row * CELL + CELL / 2;
  const tx = x - fx;
  const ty = y - fy;
  if (Math.hypot(tx, ty) < 14) { hop(0, -1); return; }
  if (Math.abs(tx) > Math.abs(ty)) hop(Math.sign(tx), 0);
  else hop(0, Math.sign(ty));
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
    return;
  }
  if (!state.running || state.paused) return;
  const k = event.key;
  if (k === "ArrowUp" || k === "w" || k === "W") { hop(0, -1); event.preventDefault(); }
  else if (k === "ArrowDown" || k === "s" || k === "S") { hop(0, 1); event.preventDefault(); }
  else if (k === "ArrowLeft" || k === "a" || k === "A") { hop(-1, 0); event.preventDefault(); }
  else if (k === "ArrowRight" || k === "d" || k === "D") { hop(1, 0); event.preventDefault(); }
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

state.lanes = makeLanes();
state.homes = HOME_COLS.map(() => false);
updateHud();
els.overlayKicker.textContent = "Road Cross";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "Fill all 5 home slots to level up. Three frogs, one busy road.";
els.overlay.hidden = false;
setStatus("Press Play to hop.");
updatePauseButton();
requestAnimationFrame(frame);