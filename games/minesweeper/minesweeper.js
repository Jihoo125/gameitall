const SIZE = 9;
const MINES = 10;
const BEST_KEY = "gameitall-minesweeper-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  mines: document.querySelector("[data-mines]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  flagMode: document.querySelector("[data-flag-mode]"),
};

let grid = [];
let cells = [];
let started = false;
let over = false;
let flagMode = false;
let flags = 0;
let revealedCount = 0;
let seconds = 0;
let timerId = null;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  const raw = localStorage.getItem(BEST_KEY);
  const value = raw ? Number(raw) : NaN;
  els.best.textContent = Number.isFinite(value) ? `${value}s` : "—";
}

function neighborsOf(index) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const result = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) result.push(r * SIZE + c);
    }
  }
  return result;
}

function buildBoard() {
  els.board.innerHTML = "";
  cells = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "ms-cell";
    cell.dataset.index = String(i);
    cell.setAttribute("aria-label", `Cell ${i + 1}`);
    cell.addEventListener("click", () => handleTap(i));
    cell.addEventListener("dblclick", () => chord(i));
    cell.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      toggleFlag(i);
    });
    els.board.appendChild(cell);
    cells.push(cell);
  }
}

function newGame() {
  grid = Array.from({ length: SIZE * SIZE }, () => ({
    mine: false,
    revealed: false,
    flagged: false,
    adj: 0,
  }));
  started = false;
  over = false;
  flags = 0;
  revealedCount = 0;
  seconds = 0;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  cells.forEach((cell) => {
    cell.textContent = "";
    cell.className = "ms-cell";
    delete cell.dataset.n;
  });
  els.overlay.hidden = true;
  els.time.textContent = "0s";
  els.mines.textContent = String(MINES);
  setStatus("Reveal a cell to start. Your first click is always safe.");
}

function placeMines(safeIndex) {
  const blocked = new Set([safeIndex, ...neighborsOf(safeIndex)]);
  let placed = 0;
  while (placed < MINES) {
    const i = Math.floor(Math.random() * SIZE * SIZE);
    if (blocked.has(i) || grid[i].mine) continue;
    grid[i].mine = true;
    placed += 1;
  }
  grid.forEach((cell, i) => {
    cell.adj = neighborsOf(i).filter((n) => grid[n].mine).length;
  });
}

function startTimer() {
  timerId = window.setInterval(() => {
    seconds += 1;
    els.time.textContent = `${seconds}s`;
  }, 1000);
}

function handleTap(i) {
  if (over) return;
  if (flagMode && !grid[i].revealed) {
    toggleFlag(i);
    return;
  }
  reveal(i);
}

function toggleFlag(i) {
  if (over || grid[i].revealed) return;
  const cell = grid[i];
  cell.flagged = !cell.flagged;
  flags += cell.flagged ? 1 : -1;
  cells[i].classList.toggle("is-flagged", cell.flagged);
  cells[i].textContent = cell.flagged ? "⚑" : "";
  els.mines.textContent = String(MINES - flags);
  sfx("pop");
}

// Chord: double-click a revealed number whose neighbors carry exactly that
// many flags to reveal the rest. A wrong flag means a mine gets hit — same
// loss as clicking it directly.
function chord(i) {
  if (over || !started) return;
  const cell = grid[i];
  if (!cell.revealed || cell.adj === 0) return;
  const around = neighborsOf(i);
  const flaggedCount = around.filter((n) => grid[n].flagged).length;
  if (flaggedCount !== cell.adj) return;
  for (const n of around) {
    if (over) break;
    const target = grid[n];
    if (target.revealed || target.flagged) continue;
    if (target.mine) {
      lose(n);
      return;
    }
    reveal(n);
  }
}

function reveal(i) {
  const cell = grid[i];
  if (cell.revealed || cell.flagged) return;

  if (!started) {
    started = true;
    placeMines(i);
    startTimer();
  }

  if (cell.mine) {
    lose(i);
    return;
  }

  sfx("tap");
  const stack = [i];
  while (stack.length > 0) {
    const index = stack.pop();
    const target = grid[index];
    if (target.revealed || target.flagged || target.mine) continue;
    target.revealed = true;
    revealedCount += 1;
    const el = cells[index];
    el.classList.add("is-revealed");
    if (target.adj > 0) {
      el.textContent = String(target.adj);
      el.dataset.n = String(target.adj);
    } else {
      stack.push(...neighborsOf(index));
    }
  }

  if (revealedCount === SIZE * SIZE - MINES) {
    win();
  }
}

function lose(hitIndex) {
  over = true;
  sfx("lose");
  if (timerId) window.clearInterval(timerId);
  grid.forEach((cell, i) => {
    if (cell.mine) {
      cells[i].classList.add("is-mine", "is-revealed");
      cells[i].textContent = "✸";
    }
  });
  cells[hitIndex].classList.add("is-hit");
  endRound("Field lost", "Boom!", `You hit a mine after ${seconds} seconds.`, "alert");
}

function win() {
  over = true;
  sfx("win");
  if (timerId) window.clearInterval(timerId);
  const raw = localStorage.getItem(BEST_KEY);
  const best = raw ? Number(raw) : Infinity;
  if (seconds < best) {
    localStorage.setItem(BEST_KEY, String(seconds));
    loadBest();
    endRound("Field cleared", "New best time!", `Cleared in ${seconds} seconds — a personal record.`, "good");
  } else {
    endRound("Field cleared", "You win!", `Cleared in ${seconds} seconds with every mine avoided.`, "good");
  }
}

function endRound(kicker, title, text, tone) {
  els.overlayKicker.textContent = kicker;
  els.overlayTitle.textContent = title;
  els.overlayText.textContent = text;
  els.overlay.hidden = false;
  setStatus(title, tone);
}

els.reset.addEventListener("click", newGame);
els.overlayStart.addEventListener("click", newGame);
els.flagMode.addEventListener("click", () => {
  flagMode = !flagMode;
  els.flagMode.textContent = `Flag mode: ${flagMode ? "on" : "off"}`;
  els.flagMode.setAttribute("aria-pressed", String(flagMode));
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
loadBest();
newGame();
