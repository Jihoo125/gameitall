const COLS = 20;
const ROWS = 20;
const BASE_TICK = 150;
const MIN_TICK = 62;
const STORAGE_KEY = "gameitall-snake-best";

const els = {
  board: document.querySelector("[data-board]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  length: document.querySelector("[data-length]"),
  speed: document.querySelector("[data-speed]"),
  status: document.querySelector("[data-status]"),
  pause: document.querySelector("[data-pause]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

const ctx = els.board.getContext("2d");

const sfx = (n) => {
  if (window.GameSfx) window.GameSfx.play(n);
};

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

let snake = [];
let dir = DIRS.right;
let queuedDir = DIRS.right;
let food = { x: 10, y: 10 };
let score = 0;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);
let running = false;
let paused = false;
let over = false;
let timer = 0;

function cellSize() {
  return els.board.width / COLS;
}

function reset() {
  snake = [
    { x: 8, y: 10 },
    { x: 7, y: 10 },
    { x: 6, y: 10 },
  ];
  dir = DIRS.right;
  queuedDir = DIRS.right;
  score = 0;
  running = false;
  paused = false;
  over = false;
  placeFood();
  updateHud();
  setStatus("Ready");
  draw();
}

function placeFood() {
  const free = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const onSnake = snake.some((part) => part.x === x && part.y === y);
      if (!onSnake) free.push({ x, y });
    }
  }
  if (free.length === 0) return false; // Board is full — player wins.
  food = free[Math.floor(Math.random() * free.length)];
  return true;
}

function tickMs() {
  const level = Math.floor(score / 40);
  return Math.max(MIN_TICK, BASE_TICK - level * 12);
}

function speedLabel() {
  return `${(BASE_TICK / tickMs()).toFixed(1)}x`;
}

function setStatus(text, tone = "") {
  els.status.textContent = text;
  els.status.classList.toggle("is-alert", tone === "alert");
  els.status.classList.toggle("is-good", tone === "good");
}

function updateHud() {
  els.score.textContent = String(score);
  els.best.textContent = String(best);
  els.length.textContent = String(snake.length);
  els.speed.textContent = speedLabel();
}

function start() {
  if (over) reset();
  running = true;
  paused = false;
  els.overlay.hidden = true;
  els.pause.textContent = "Pause";
  setStatus("Running", "good");
  window.clearInterval(timer);
  timer = window.setInterval(step, tickMs());
}

function togglePause() {
  if (!running && !paused) {
    start();
    return;
  }
  if (over) return;

  paused = !paused;
  els.pause.textContent = paused ? "Resume" : "Pause";
  if (paused) {
    window.clearInterval(timer);
    setStatus("Paused");
    els.overlayKicker.textContent = "Paused";
    els.overlayTitle.textContent = "Paused";
    els.overlayText.textContent = "Press Resume or P to continue.";
    els.overlayStart.textContent = "Resume";
    els.overlay.hidden = false;
  } else {
    els.overlay.hidden = true;
    timer = window.setInterval(step, tickMs());
    setStatus("Running", "good");
  }
}

function gameOver() {
  over = true;
  running = false;
  window.clearInterval(timer);
  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }
  updateHud();
  setStatus("Crashed", "alert");
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = "You crashed";
  els.overlayText.textContent = `Final score ${score} with a length of ${snake.length}. Best is ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  sfx("lose");
}

function winGame() {
  over = true;
  running = false;
  window.clearInterval(timer);
  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }
  updateHud();
  draw();
  setStatus("Board filled!", "good");
  els.overlayKicker.textContent = "Perfect run";
  els.overlayTitle.textContent = "You filled the board!";
  els.overlayText.textContent = `Final score ${score} with a length of ${snake.length}. Best is ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  sfx("win");
}

function step() {
  dir = queuedDir;
  const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

  const hitWall = head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS;
  const hitSelf = snake.some((part) => part.x === head.x && part.y === head.y);
  if (hitWall || hitSelf) {
    gameOver();
    return;
  }

  snake.unshift(head);

  if (head.x === food.x && head.y === food.y) {
    score += 10;
    sfx("tap");
    if (!placeFood()) {
      winGame();
      return;
    }
    window.clearInterval(timer);
    timer = window.setInterval(step, tickMs());
  } else {
    snake.pop();
  }

  updateHud();
  draw();
}

function setDirection(name) {
  const next = DIRS[name];
  if (!next) return;
  // Prevent reversing directly into yourself.
  if (next.x === -dir.x && next.y === -dir.y) return;
  queuedDir = next;
  if (!running && !over) start();
}

function draw() {
  const size = cellSize();
  ctx.clearRect(0, 0, els.board.width, els.board.height);

  // Checker background.
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#fafafa" : "#f2f2f2";
      ctx.fillRect(x * size, y * size, size, size);
    }
  }

  // Food spark.
  const fx = food.x * size + size / 2;
  const fy = food.y * size + size / 2;
  ctx.fillStyle = "#f8c14a";
  ctx.beginPath();
  ctx.arc(fx, fy, size * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Snake body.
  snake.forEach((part, index) => {
    const isHead = index === 0;
    ctx.fillStyle = isHead ? "#24b47e" : "#3ecf8e";
    const pad = isHead ? 1 : 2;
    roundRect(part.x * size + pad, part.y * size + pad, size - pad * 2, size - pad * 2, 5);
    ctx.fill();
  });

  // Head eyes.
  const head = snake[0];
  ctx.fillStyle = "#ffffff";
  const ex = head.x * size + size / 2;
  const ey = head.y * size + size / 2;
  ctx.beginPath();
  ctx.arc(ex - size * 0.14, ey - size * 0.1, size * 0.07, 0, Math.PI * 2);
  ctx.arc(ex + size * 0.14, ey - size * 0.1, size * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const KEY_DIRS = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
  W: "up",
  S: "down",
  A: "left",
  D: "right",
};

document.addEventListener("keydown", (event) => {
  const name = KEY_DIRS[event.key];
  if (name) {
    event.preventDefault();
    setDirection(name);
    return;
  }
  if (event.key === " " || event.key === "Escape" || event.key === "p" || event.key === "P") {
    event.preventDefault();
    togglePause();
  }
});

// Swipe steering on the board (d-pad buttons still work too).
const SWIPE_MIN = 24;
let swipeStart = null;
els.board.addEventListener("pointerdown", (event) => {
  swipeStart = { x: event.clientX, y: event.clientY };
});
els.board.addEventListener("pointerup", (event) => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
  if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? "right" : "left");
  else setDirection(dy > 0 ? "down" : "up");
});
els.board.addEventListener("pointercancel", () => {
  swipeStart = null;
});

// Auto-pause when the tab is hidden or the window loses focus.
function autoPause() {
  if (running && !paused && !over) togglePause();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) autoPause();
});
window.addEventListener("blur", autoPause);

document.querySelectorAll("[data-dir]").forEach((button) => {
  button.addEventListener("click", () => setDirection(button.dataset.dir));
});

els.pause.addEventListener("click", togglePause);
els.restart.addEventListener("click", () => {
  reset();
  start();
});
els.overlayStart.addEventListener("click", start);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

reset();
els.best.textContent = String(best);
