const SIZE = 4;
const STORAGE_KEY = "gameitall-2048-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  moves: document.querySelector("[data-moves]"),
  status: document.querySelector("[data-status]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayContinue: document.querySelector("[data-overlay-continue]"),
  overlayRestart: document.querySelector("[data-overlay-restart]"),
};

let grid = [];
let score = 0;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);
let moves = 0;
let won = false;
let keepPlaying = false;
let over = false;
let spawnedCells = new Set(); // "r,c" keys of tiles added this turn (spawn animation)
let mergedCells = new Set(); // "r,c" keys of tiles merged this turn (pulse)

function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function emptyCells() {
  const cells = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c] === 0) cells.push({ r, c });
    }
  }
  return cells;
}

function addRandomTile() {
  const cells = emptyCells();
  if (cells.length === 0) return null;
  const cell = cells[Math.floor(Math.random() * cells.length)];
  grid[cell.r][cell.c] = Math.random() < 0.9 ? 2 : 4;
  return cell;
}

function reset() {
  grid = emptyGrid();
  score = 0;
  moves = 0;
  won = false;
  keepPlaying = false;
  over = false;
  spawnedCells = new Set();
  mergedCells = new Set();
  for (const cell of [addRandomTile(), addRandomTile()]) {
    if (cell) spawnedCells.add(`${cell.r},${cell.c}`);
  }
  els.overlay.hidden = true;
  setStatus("Join the tiles");
  render();
}

function setStatus(text, tone = "") {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

// Slide and merge a single row to the left. Returns { row, gained, moved, mergedAt }.
function slideRow(row) {
  const values = row.filter((v) => v !== 0);
  const merged = [];
  const mergedAt = [];
  let gained = 0;

  for (let i = 0; i < values.length; i += 1) {
    if (i + 1 < values.length && values[i] === values[i + 1]) {
      const value = values[i] * 2;
      mergedAt.push(merged.length);
      merged.push(value);
      gained += value;
      if (value === 2048) won = true;
      i += 1;
    } else {
      merged.push(values[i]);
    }
  }

  while (merged.length < SIZE) merged.push(0);
  const moved = merged.some((v, i) => v !== row[i]);
  return { row: merged, gained, moved, mergedAt };
}

function transpose(g) {
  return g[0].map((_, c) => g.map((row) => row[c]));
}

function reverseRows(g) {
  return g.map((row) => [...row].reverse());
}

function move(direction) {
  if (over) return;

  let working = grid.map((row) => [...row]);
  let gained = 0;
  let moved = false;
  const merges = new Set();

  if (direction === "left") {
    const result = working.map(slideRow);
    working = result.map((r) => r.row);
    gained = result.reduce((sum, r) => sum + r.gained, 0);
    moved = result.some((r) => r.moved);
    result.forEach((r, i) => r.mergedAt.forEach((idx) => merges.add(`${i},${idx}`)));
  } else if (direction === "right") {
    working = reverseRows(working);
    const result = working.map(slideRow);
    working = reverseRows(result.map((r) => r.row));
    gained = result.reduce((sum, r) => sum + r.gained, 0);
    moved = result.some((r) => r.moved);
    result.forEach((r, i) => r.mergedAt.forEach((idx) => merges.add(`${i},${SIZE - 1 - idx}`)));
  } else if (direction === "up") {
    working = transpose(working);
    const result = working.map(slideRow);
    working = transpose(result.map((r) => r.row));
    gained = result.reduce((sum, r) => sum + r.gained, 0);
    moved = result.some((r) => r.moved);
    result.forEach((r, i) => r.mergedAt.forEach((idx) => merges.add(`${idx},${i}`)));
  } else if (direction === "down") {
    working = transpose(reverseRows(working));
    const result = working.map(slideRow);
    working = reverseRows(transpose(result.map((r) => r.row)));
    gained = result.reduce((sum, r) => sum + r.gained, 0);
    moved = result.some((r) => r.moved);
    result.forEach((r, i) => r.mergedAt.forEach((idx) => merges.add(`${SIZE - 1 - idx},${i}`)));
  }

  if (!moved) return;

  grid = working;
  score += gained;
  moves += 1;
  mergedCells = merges;
  spawnedCells = new Set();
  const spawned = addRandomTile();
  if (spawned) spawnedCells.add(`${spawned.r},${spawned.c}`);
  sfx("move");
  if (gained > 0) sfx("pop");

  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }

  if (won && !keepPlaying) {
    showOverlay("win");
  } else if (!canMove()) {
    over = true;
    showOverlay("lose");
  } else {
    setStatus(gained > 0 ? `+${gained}` : "Nice move", gained > 0 ? "good" : "");
  }

  render();
}

function canMove() {
  if (emptyCells().length > 0) return true;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const value = grid[r][c];
      if (r + 1 < SIZE && grid[r + 1][c] === value) return true;
      if (c + 1 < SIZE && grid[r][c + 1] === value) return true;
    }
  }
  return false;
}

function showOverlay(kind) {
  const wasHidden = els.overlay.hidden;
  els.overlay.hidden = false;
  if (kind === "win") {
    if (wasHidden) sfx("win");
    els.overlayKicker.textContent = "You win";
    els.overlayTitle.textContent = "Reached 2048!";
    els.overlayText.textContent = `Score ${score} in ${moves} moves. Keep going or start over.`;
    els.overlayContinue.hidden = false;
  } else {
    els.overlayKicker.textContent = "Game over";
    els.overlayTitle.textContent = "No more moves";
    els.overlayText.textContent = `Final score ${score} in ${moves} moves. Best is ${best}.`;
    els.overlayContinue.hidden = true;
    setStatus("Game over", "alert");
    if (wasHidden) sfx("lose");
  }
}

function tileClass(value) {
  if (value === 0) return "is-empty";
  if (value <= 2048) return `tile-${value}`;
  return "tile-super";
}

function render() {
  els.score.textContent = String(score);
  els.best.textContent = String(best);
  els.moves.textContent = String(moves);

  els.board.innerHTML = "";
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const value = grid[r][c];
      const cell = document.createElement("div");
      cell.className = `g2048-tile ${tileClass(value)}`;
      const key = `${r},${c}`;
      if (value !== 0 && spawnedCells.has(key)) cell.classList.add("is-new");
      if (mergedCells.has(key)) cell.classList.add("is-merged");
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", value === 0 ? "empty" : String(value));
      if (value !== 0) cell.textContent = String(value);
      els.board.append(cell);
    }
  }

  // Let the merge pulse play once, then drop the class.
  const pulsing = Array.from(els.board.querySelectorAll(".is-merged"));
  if (pulsing.length > 0) {
    window.setTimeout(() => {
      pulsing.forEach((el) => el.classList.remove("is-merged"));
    }, 220);
  }
  spawnedCells = new Set();
  mergedCells = new Set();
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
};

document.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const dir = KEY_DIRS[key];
  if (dir) {
    event.preventDefault();
    move(dir);
  }
});

// Touch / swipe support.
let touchStart = null;
els.board.addEventListener("touchstart", (event) => {
  const touch = event.touches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });

els.board.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;

  if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    move(dx > 0 ? "right" : "left");
  } else {
    move(dy > 0 ? "down" : "up");
  }
}, { passive: true });

els.restart.addEventListener("click", reset);
els.overlayRestart.addEventListener("click", reset);
els.overlayContinue.addEventListener("click", () => {
  keepPlaying = true;
  els.overlay.hidden = true;
  setStatus("Keep going", "good");
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

reset();
els.best.textContent = String(best);
