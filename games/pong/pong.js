const W = 640;
const H = 400;
const PADDLE_W = 10;
const PADDLE_H = 72;
const BALL_R = 7;
const WIN_SCORE = 5;
const PLAYER_SPEED = 420;
const CPU_MAX_SPEED = 300;
const RECORD_KEY = "gameitall-pong-record";

const els = {
  canvas: document.querySelector("[data-canvas]"),
  status: document.querySelector("[data-status]"),
  playerScore: document.querySelector("[data-player-score]"),
  cpuScore: document.querySelector("[data-cpu-score]"),
  rally: document.querySelector("[data-rally]"),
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

const sfx = (n) => {
  if (window.GameSfx) window.GameSfx.play(n);
};

const state = {
  running: false,
  paused: false,
  playerY: H / 2 - PADDLE_H / 2,
  cpuY: H / 2 - PADDLE_H / 2,
  ballX: W / 2,
  ballY: H / 2,
  ballVX: 0,
  ballVY: 0,
  playerPoints: 0,
  cpuPoints: 0,
  rallyHits: 0,
  keys: { up: false, down: false },
  pointerY: null,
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

function updateRecordHud() {
  els.record.textContent = `${record.wins}–${record.losses}`;
}

function saveRecord() {
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    /* storage unavailable */
  }
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.playerScore.textContent = String(state.playerPoints);
  els.cpuScore.textContent = String(state.cpuPoints);
  els.rally.textContent = String(state.rallyHits);
}

function serve(direction) {
  state.ballX = W / 2;
  state.ballY = H / 2;
  const angle = (Math.random() * 0.6 - 0.3) * Math.PI;
  const speed = 260;
  state.ballVX = Math.cos(angle) * speed * direction;
  state.ballVY = Math.sin(angle) * speed;
  state.rallyHits = 0;
  updateHud();
}

function resetMatch() {
  state.playerPoints = 0;
  state.cpuPoints = 0;
  state.playerY = H / 2 - PADDLE_H / 2;
  state.cpuY = H / 2 - PADDLE_H / 2;
  els.overlay.hidden = true;
  state.running = true;
  state.paused = false;
  serve(Math.random() < 0.5 ? 1 : -1);
  setStatus("Rally!");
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
  setStatus("Rally!");
  updatePauseButton();
}

function togglePause() {
  if (state.paused) resumeGame();
  else pauseGame();
}

function scorePoint(side) {
  if (side === "player") {
    state.playerPoints += 1;
    setStatus("Point for you!", "good");
  } else {
    state.cpuPoints += 1;
    setStatus("Point for the computer.", "alert");
  }
  updateHud();
  sfx("score");

  if (state.playerPoints >= WIN_SCORE || state.cpuPoints >= WIN_SCORE) {
    state.running = false;
    const won = state.playerPoints > state.cpuPoints;
    if (won) record.wins += 1;
    else record.losses += 1;
    saveRecord();
    updateRecordHud();
    sfx(won ? "win" : "lose");
    els.overlayKicker.textContent = "Match over";
    els.overlayTitle.textContent = won ? "You win the duel!" : "Computer takes it";
    els.overlayText.textContent = `Final score ${state.playerPoints} – ${state.cpuPoints}. Record ${record.wins}–${record.losses}.`;
    els.overlayStart.textContent = "Play again";
    els.overlay.hidden = false;
    updatePauseButton();
    return;
  }

  serve(side === "player" ? -1 : 1);
}

function step(dt) {
  if (state.keys.up) state.playerY -= PLAYER_SPEED * dt;
  if (state.keys.down) state.playerY += PLAYER_SPEED * dt;
  if (state.pointerY !== null) {
    state.playerY = state.pointerY - PADDLE_H / 2;
  }
  state.playerY = Math.max(0, Math.min(H - PADDLE_H, state.playerY));

  const cpuCenter = state.cpuY + PADDLE_H / 2;
  const target = state.ballVX > 0 ? state.ballY : H / 2;
  const delta = target - cpuCenter;
  const maxStep = CPU_MAX_SPEED * dt;
  state.cpuY += Math.max(-maxStep, Math.min(maxStep, delta));
  state.cpuY = Math.max(0, Math.min(H - PADDLE_H, state.cpuY));

  // Substep the ball so it can't tunnel through a paddle at high speed.
  const travel = Math.hypot(state.ballVX, state.ballVY) * dt;
  const steps = Math.max(1, Math.ceil(travel / (PADDLE_W / 2)));
  const subDt = dt / steps;
  for (let i = 0; i < steps && state.running; i += 1) {
    moveBall(subDt);
  }
}

function moveBall(dt) {
  state.ballX += state.ballVX * dt;
  state.ballY += state.ballVY * dt;

  if (state.ballY - BALL_R <= 0) {
    state.ballY = BALL_R;
    state.ballVY = Math.abs(state.ballVY);
    sfx("tick");
  } else if (state.ballY + BALL_R >= H) {
    state.ballY = H - BALL_R;
    state.ballVY = -Math.abs(state.ballVY);
    sfx("tick");
  }

  const playerX = 18;
  if (
    state.ballVX < 0 &&
    state.ballX - BALL_R <= playerX + PADDLE_W &&
    state.ballX - BALL_R > playerX - 14 &&
    state.ballY >= state.playerY - BALL_R &&
    state.ballY <= state.playerY + PADDLE_H + BALL_R
  ) {
    bounceOffPaddle(playerX + PADDLE_W + BALL_R, 1);
  }

  const cpuX = W - 18 - PADDLE_W;
  if (
    state.ballVX > 0 &&
    state.ballX + BALL_R >= cpuX &&
    state.ballX + BALL_R < cpuX + PADDLE_W + 14 &&
    state.ballY >= state.cpuY - BALL_R &&
    state.ballY <= state.cpuY + PADDLE_H + BALL_R
  ) {
    bounceOffPaddle(cpuX - BALL_R, -1);
  }

  if (state.ballX < -BALL_R * 2) scorePoint("cpu");
  else if (state.ballX > W + BALL_R * 2) scorePoint("player");
}

function bounceOffPaddle(newX, direction) {
  const paddleY = direction === 1 ? state.playerY : state.cpuY;
  const relative = (state.ballY - (paddleY + PADDLE_H / 2)) / (PADDLE_H / 2);
  const clamped = Math.max(-1, Math.min(1, relative));
  const speed = Math.min(560, Math.hypot(state.ballVX, state.ballVY) * 1.05);
  const angle = clamped * 0.72;
  state.ballVX = Math.cos(angle) * speed * direction;
  state.ballVY = Math.sin(angle) * speed;
  state.ballX = newX;
  state.rallyHits += 1;
  updateHud();
  sfx("hit");
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#1c1c1c";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#f5f5f5";
  ctx.fillRect(18, state.playerY, PADDLE_W, PADDLE_H);
  ctx.fillStyle = "#9ca3af";
  ctx.fillRect(W - 18 - PADDLE_W, state.cpuY, PADDLE_W, PADDLE_H);

  ctx.fillStyle = "#3ecf8e";
  ctx.beginPath();
  ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
  ctx.fill();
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

function pointerToY(event) {
  const rect = els.canvas.getBoundingClientRect();
  const clientY = event.touches ? event.touches[0].clientY : event.clientY;
  return ((clientY - rect.top) / rect.height) * H;
}

els.canvas.addEventListener("mousemove", (event) => {
  state.pointerY = pointerToY(event);
});
els.canvas.addEventListener("mouseleave", () => {
  state.pointerY = null;
});
els.canvas.addEventListener("touchmove", (event) => {
  event.preventDefault();
  state.pointerY = pointerToY(event);
}, { passive: false });
els.canvas.addEventListener("touchstart", (event) => {
  event.preventDefault();
  state.pointerY = pointerToY(event);
}, { passive: false });

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    togglePause();
    event.preventDefault();
    return;
  }
  if (event.key === "ArrowUp") {
    state.keys.up = true;
    state.pointerY = null;
    event.preventDefault();
  } else if (event.key === "ArrowDown") {
    state.keys.down = true;
    state.pointerY = null;
    event.preventDefault();
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowUp") state.keys.up = false;
  if (event.key === "ArrowDown") state.keys.down = false;
});

els.reset.addEventListener("click", resetMatch);
els.overlayStart.addEventListener("click", () => {
  if (state.paused) resumeGame();
  else resetMatch();
});
els.pause.addEventListener("click", togglePause);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame();
});
window.addEventListener("blur", pauseGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

updateHud();
updateRecordHud();
els.overlayKicker.textContent = "Pong Duel";
els.overlayTitle.textContent = "Ready to rally?";
els.overlayText.textContent = "First to 5 points wins the match.";
els.overlay.hidden = false;
setStatus("Press Play to serve.");
updatePauseButton();
requestAnimationFrame(frame);
