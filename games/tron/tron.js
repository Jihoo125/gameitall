// Light Cycles — grid duel: leave solid trails, force the CPU to crash. First to 3 rounds.
const COLS = 60;
const ROWS = 40;
const CELL = 10;
const W = COLS * CELL;
const H = ROWS * CELL;
const WIN_ROUNDS = 3;
const RECORD_KEY = "gameitall-tron-record";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  playerScore: document.querySelector("[data-player-score]"),
  cpuScore: document.querySelector("[data-cpu-score]"),
  round: document.querySelector("[data-round]"),
  record: document.querySelector("[data-record]"),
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
  grid: new Uint8Array(COLS * ROWS), // 0 empty, 1 player trail, 2 cpu trail
  player: { x: 10, y: 24, dir: { x: 1, y: 0 } },
  cpu: { x: 49, y: 15, dir: { x: -1, y: 0 } },
  pending: null,
  tickTimer: 0,
  roundDelay: 0,
  playerWins: 0,
  cpuWins: 0,
  roundNumber: 1,
  crashes: [], // explosion particles
};

function loadRecord() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECORD_KEY) || "{}");
    return { wins: Number(raw.wins) || 0, losses: Number(raw.losses) || 0 };
  } catch {
    return { wins: 0, losses: 0 };
  }
}
const record = loadRecord();
function saveRecord() {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* storage unavailable */ }
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.playerScore.textContent = String(state.playerWins);
  els.cpuScore.textContent = String(state.cpuWins);
  els.round.textContent = String(state.roundNumber);
  els.record.textContent = `${record.wins}–${record.losses}`;
}

function idx(x, y) { return y * COLS + x; }

function isOpen(x, y) {
  return x >= 1 && x <= COLS - 2 && y >= 1 && y <= ROWS - 2 && state.grid[idx(x, y)] === 0;
}

function tickInterval() {
  return Math.max(0.05, 0.115 - (state.roundNumber - 1) * 0.008);
}

function resetRound() {
  state.grid = new Uint8Array(COLS * ROWS);
  state.player = { x: 10, y: 24, dir: { x: 1, y: 0 } };
  state.cpu = { x: 49, y: 15, dir: { x: -1, y: 0 } };
  state.pending = null;
  state.tickTimer = 0;
  state.crashes = [];
  state.grid[idx(state.player.x, state.player.y)] = 1;
  state.grid[idx(state.cpu.x, state.cpu.y)] = 2;
  state.roundDelay = 1.3;
}

function startMatch() {
  state.running = true;
  state.paused = false;
  state.playerWins = 0;
  state.cpuWins = 0;
  state.roundNumber = 1;
  resetRound();
  els.overlay.hidden = true;
  setStatus("Round 1 — go!");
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
  setStatus("Ride!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function endMatch(won) {
  state.running = false;
  if (won) record.wins += 1;
  else record.losses += 1;
  saveRecord();
  updateHud();
  sfx(won ? "win" : "lose");
  els.overlayKicker.textContent = "Match over";
  els.overlayTitle.textContent = won ? "You own the grid!" : "CPU takes the match";
  els.overlayText.textContent = `Rounds ${state.playerWins} – ${state.cpuWins}. Record ${record.wins}–${record.losses}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(won ? "Match won!" : "Match lost.", won ? "good" : "alert");
  updatePauseButton();
}

function explode(x, y, color) {
  for (let i = 0; i < 14; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 90;
    state.crashes.push({
      x: x * CELL + CELL / 2, y: y * CELL + CELL / 2,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.6, color,
    });
  }
}

function resolveRound(playerDead, cpuDead) {
  if (playerDead) explode(state.player.x, state.player.y, "#3ecf8e");
  if (cpuDead) explode(state.cpu.x, state.cpu.y, "#f87171");
  sfx(playerDead || cpuDead ? "hit" : "tick");
  if (playerDead && cpuDead) {
    setStatus("Both cycles crashed! Round replayed.", "alert");
  } else if (cpuDead) {
    state.playerWins += 1;
    setStatus("CPU crashed — round to you!", "good");
    sfx("score");
  } else if (playerDead) {
    state.cpuWins += 1;
    setStatus("You crashed — round to the CPU.", "alert");
  }
  updateHud();
  if (state.playerWins >= WIN_ROUNDS) { endMatch(true); return; }
  if (state.cpuWins >= WIN_ROUNDS) { endMatch(false); return; }
  state.roundNumber += 1;
  resetRound();
  updateHud();
}

// Flood-fill-lite: count open space reachable from a cell (capped) so the CPU
// prefers directions that keep room to maneuver.
function openSpace(x, y, cap) {
  const seen = new Set([idx(x, y)]);
  const queue = [[x, y]];
  let count = 0;
  while (queue.length && count < cap) {
    const [cx, cy] = queue.shift();
    count += 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isOpen(nx, ny)) continue;
      const k = idx(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return count;
}

function turnLeft(d) { return { x: d.y, y: -d.x }; }
function turnRight(d) { return { x: -d.y, y: d.x }; }

function cpuChoose() {
  const c = state.cpu;
  const options = [c.dir, turnLeft(c.dir), turnRight(c.dir)]
    .filter((d) => isOpen(c.x + d.x, c.y + d.y));
  if (!options.length) return; // doomed, keep going
  if (Math.random() < 0.1) {
    c.dir = options[Math.floor(Math.random() * options.length)];
    return;
  }
  let best = options[0];
  let bestSpace = -1;
  for (const d of options) {
    const space = openSpace(c.x + d.x, c.y + d.y, 140);
    if (space > bestSpace) { bestSpace = space; best = d; }
  }
  c.dir = best;
}

function tick() {
  const p = state.player;
  const c = state.cpu;
  if (state.pending && !(state.pending.x === -p.dir.x && state.pending.y === -p.dir.y)) {
    p.dir = state.pending;
  }
  state.pending = null;
  cpuChoose();

  const pn = { x: p.x + p.dir.x, y: p.y + p.dir.y };
  const cn = { x: c.x + c.dir.x, y: c.y + c.dir.y };
  const headOn = pn.x === cn.x && pn.y === cn.y;
  const swap = pn.x === c.x && pn.y === c.y && cn.x === p.x && cn.y === p.y;
  const playerDead = !isOpen(pn.x, pn.y) || headOn || swap;
  const cpuDead = !isOpen(cn.x, cn.y) || headOn || swap;

  if (playerDead || cpuDead) { resolveRound(playerDead, cpuDead); return; }

  p.x = pn.x; p.y = pn.y;
  c.x = cn.x; c.y = cn.y;
  state.grid[idx(p.x, p.y)] = 1;
  state.grid[idx(c.x, c.y)] = 2;
}

function step(dt) {
  for (const particle of state.crashes) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  state.crashes = state.crashes.filter((p) => p.life > 0);

  if (state.roundDelay > 0) {
    state.roundDelay -= dt;
    return;
  }
  state.tickTimer += dt;
  const interval = tickInterval();
  while (state.tickTimer >= interval && state.running && state.roundDelay <= 0) {
    state.tickTimer -= interval;
    tick();
  }
}

function draw() {
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  // Faint grid.
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x += 1) { ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H); }
  for (let y = 1; y < ROWS; y += 1) { ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL); }
  ctx.stroke();

  // Arena wall.
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(CELL / 2, CELL / 2, W - CELL, H - CELL);

  // Trails.
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const v = state.grid[idx(x, y)];
      if (!v) continue;
      ctx.fillStyle = v === 1 ? "rgba(62,207,142,0.75)" : "rgba(248,113,113,0.75)";
      ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
    }
  }

  // Heads.
  ctx.fillStyle = "#3ecf8e";
  ctx.fillRect(state.player.x * CELL, state.player.y * CELL, CELL, CELL);
  ctx.fillStyle = "#f87171";
  ctx.fillRect(state.cpu.x * CELL, state.cpu.y * CELL, CELL, CELL);

  for (const p of state.crashes) {
    ctx.globalAlpha = Math.max(0, p.life * 1.5);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  if (state.running && state.roundDelay > 0) {
    ctx.fillStyle = "#f5f5f5";
    ctx.font = "600 26px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`ROUND ${state.roundNumber}`, W / 2, H / 2 - 8);
    ctx.font = "500 15px Inter, Arial, sans-serif";
    ctx.fillStyle = "#3ecf8e";
    ctx.fillText("Get ready…", W / 2, H / 2 + 20);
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

function queueTurn(x, y) {
  if (!state.running || state.paused) return;
  state.pending = { x, y };
}

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (state.running) { togglePause(); event.preventDefault(); }
    return;
  }
  if (!state.running || state.paused) return;
  const k = event.key;
  if (k === "ArrowUp" || k === "w" || k === "W") { queueTurn(0, -1); event.preventDefault(); }
  else if (k === "ArrowDown" || k === "s" || k === "S") { queueTurn(0, 1); event.preventDefault(); }
  else if (k === "ArrowLeft" || k === "a" || k === "A") { queueTurn(-1, 0); event.preventDefault(); }
  else if (k === "ArrowRight" || k === "d" || k === "D") { queueTurn(1, 0); event.preventDefault(); }
});

let pointerStart = null;
els.canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  pointerStart = { x: event.clientX, y: event.clientY };
});
els.canvas.addEventListener("pointerup", (event) => {
  if (!pointerStart) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  pointerStart = null;
  if (Math.hypot(dx, dy) < 16) return;
  if (Math.abs(dx) > Math.abs(dy)) queueTurn(Math.sign(dx), 0);
  else queueTurn(0, Math.sign(dy));
});

els.reset.addEventListener("click", startMatch);
els.overlayStart.addEventListener("click", () => {
  if (state.paused) resumeGame();
  else startMatch();
});
els.pause.addEventListener("click", togglePause);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame();
});
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

resetRound();
state.roundDelay = 0;
updateHud();
els.overlayKicker.textContent = "Light Cycles";
els.overlayTitle.textContent = "Ready?";
els.overlayText.textContent = "First to 3 round wins takes the match. Each round rides faster.";
els.overlay.hidden = false;
setStatus("Press Play to ride.");
updatePauseButton();
requestAnimationFrame(frame);