const SIZE = 8;
const HALF = SIZE / 2;
const CELLS = SIZE * SIZE;
const BEST_KEY = "gameitall-binary-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  filled: document.querySelector("[data-filled]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let givens = [];   // -1 empty, 0/1 fixed clue
let board = [];    // player values, -1 empty
let cellEls = [];
let seconds = 0;
let timerId = null;
let started = false;
let solved = false;
let selected = -1;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    els.best.textContent = raw ? `${raw}s` : "—";
  } catch {
    els.best.textContent = "—";
  }
}

function saveBest(value) {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw || value < Number(raw)) localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* storage unavailable */
  }
}

function updateHud() {
  els.time.textContent = `${seconds}s`;
  const filled = board.filter((v) => v >= 0).length;
  els.filled.textContent = `${filled}/${CELLS}`;
}

/* --- generation & solving -------------------------------------------- */

function lineKey(grid, start, step) {
  let key = "";
  for (let i = 0; i < SIZE; i += 1) key += grid[start + i * step];
  return key;
}

// Backtracking search over the flat grid. `fixed` marks clue cells.
// Counts solutions up to `cap`; with randomize it builds a random board.
function search(grid, fixed, cap, randomize) {
  const rows = Array.from({ length: SIZE }, () => [0, 0]);
  const cols = Array.from({ length: SIZE }, () => [0, 0]);
  for (let i = 0; i < CELLS; i += 1) {
    if (grid[i] >= 0) {
      rows[Math.floor(i / SIZE)][grid[i]] += 1;
      cols[i % SIZE][grid[i]] += 1;
    }
  }
  let count = 0;

  function fits(pos, v) {
    const r = Math.floor(pos / SIZE);
    const c = pos % SIZE;
    if (rows[r][v] >= HALF || cols[c][v] >= HALF) return false;
    if (c >= 2 && grid[pos - 1] === v && grid[pos - 2] === v) return false;
    if (r >= 2 && grid[pos - SIZE] === v && grid[pos - 2 * SIZE] === v) return false;
    if (c === SIZE - 1) {
      const key = lineKey(grid, r * SIZE, 1) + v;
      for (let rr = 0; rr < r; rr += 1) {
        if (lineKey(grid, rr * SIZE, 1) === key) return false;
      }
    }
    if (r === SIZE - 1) {
      const key = lineKey(grid, c, SIZE) + v;
      for (let cc = 0; cc < c; cc += 1) {
        if (lineKey(grid, cc, SIZE) === key) return false;
      }
    }
    return true;
  }

  function rec(pos) {
    if (count >= cap) return;
    if (pos === CELLS) { count += 1; return; }
    if (fixed[pos]) { rec(pos + 1); return; }
    const order = randomize && Math.random() < 0.5 ? [1, 0] : [0, 1];
    for (const v of order) {
      if (!fits(pos, v)) continue;
      const r = Math.floor(pos / SIZE);
      const c = pos % SIZE;
      grid[pos] = v;
      rows[r][v] += 1;
      cols[c][v] += 1;
      rec(pos + 1);
      grid[pos] = -1;
      rows[r][v] -= 1;
      cols[c][v] -= 1;
      if (count >= cap) return;
    }
  }

  rec(0);
  return count;
}

function shuffledPositions() {
  const list = Array.from({ length: CELLS }, (_, i) => i);
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function generatePuzzle() {
  const full = Array(CELLS).fill(-1);
  search(full, Array(CELLS).fill(false), 1, true);

  const removeCount = Math.round(CELLS * 0.4);
  let clues = full.slice();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = full.slice();
    for (const pos of shuffledPositions().slice(0, removeCount)) candidate[pos] = -1;
    const fixed = candidate.map((v) => v >= 0);
    const probe = candidate.slice();
    if (search(probe, fixed, 2, false) === 1) {
      clues = candidate;
      break;
    }
    clues = candidate; // still solvable; keep last candidate as fallback
  }
  return clues;
}

/* --- board rendering -------------------------------------------------- */

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  for (let i = 0; i < CELLS; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "binary-cell";
    cell.addEventListener("click", () => clickCell(i));
    cell.addEventListener("focus", () => { selected = i; render(); });
    els.board.appendChild(cell);
    cellEls.push(cell);
  }
}

function findBadCells() {
  const bad = new Set();
  const lines = [];
  for (let r = 0; r < SIZE; r += 1) {
    lines.push(Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
  }
  for (let c = 0; c < SIZE; c += 1) {
    lines.push(Array.from({ length: SIZE }, (_, r) => r * SIZE + c));
  }
  for (const line of lines) {
    const counts = [0, 0];
    for (const pos of line) if (board[pos] >= 0) counts[board[pos]] += 1;
    for (let v = 0; v <= 1; v += 1) {
      if (counts[v] > HALF) {
        for (const pos of line) if (board[pos] === v) bad.add(pos);
      }
    }
    for (let i = 0; i + 2 < SIZE; i += 1) {
      const a = board[line[i]];
      if (a >= 0 && a === board[line[i + 1]] && a === board[line[i + 2]]) {
        bad.add(line[i]); bad.add(line[i + 1]); bad.add(line[i + 2]);
      }
    }
    if (line.every((pos) => board[pos] >= 0)) {
      const key = line.map((pos) => board[pos]).join("");
      for (const other of lines) {
        if (other === line || other[0] === line[0]) continue;
        if (!other.every((pos) => board[pos] >= 0)) continue;
        if (other.map((pos) => board[pos]).join("") === key) {
          line.forEach((pos) => bad.add(pos));
          other.forEach((pos) => bad.add(pos));
        }
      }
    }
  }
  return bad;
}

function render() {
  const bad = findBadCells();
  board.forEach((value, i) => {
    const el = cellEls[i];
    el.textContent = value >= 0 ? String(value) : "";
    el.classList.toggle("is-given", givens[i] >= 0);
    el.classList.toggle("is-empty", value < 0 && givens[i] < 0);
    el.classList.toggle("is-bad", bad.has(i));
    el.classList.toggle("is-selected", selected === i);
    el.classList.toggle("is-solved", solved);
    el.setAttribute("aria-label",
      `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}: ` +
      (value >= 0 ? value : "empty") + (givens[i] >= 0 ? ", fixed clue" : ""));
  });
  updateHud();
  return bad;
}

/* --- gameplay --------------------------------------------------------- */

function startTimer() {
  if (timerId) return;
  timerId = window.setInterval(() => {
    seconds += 1;
    updateHud();
  }, 1000);
}

function stopTimer() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
}

function editCell(i, value) {
  if (solved || givens[i] >= 0) return;
  if (!started) { started = true; startTimer(); }
  board[i] = value;
  sfx(value < 0 ? "pop" : "flip");
  const bad = render();
  if (board.every((v) => v >= 0) && bad.size === 0) {
    win();
  } else if (bad.size > 0) {
    setStatus("Rule conflict — check the red cells.", "alert");
  } else {
    const left = board.filter((v) => v < 0).length;
    setStatus(`${left} cell${left === 1 ? "" : "s"} left. No conflicts so far.`);
  }
}

function clickCell(i) {
  selected = i;
  if (solved || givens[i] >= 0) { render(); return; }
  const next = board[i] === -1 ? 0 : board[i] === 0 ? 1 : -1;
  editCell(i, next);
}

function moveSelection(dr, dc) {
  if (selected < 0) { selected = 0; }
  else {
    const r = Math.max(0, Math.min(SIZE - 1, Math.floor(selected / SIZE) + dr));
    const c = Math.max(0, Math.min(SIZE - 1, (selected % SIZE) + dc));
    selected = r * SIZE + c;
  }
  cellEls[selected].focus();
  render();
}

function win() {
  solved = true;
  stopTimer();
  sfx("win");
  saveBest(seconds);
  loadBest();
  render();
  els.overlayKicker.textContent = "Board solved";
  els.overlayTitle.textContent = "Perfectly balanced!";
  els.overlayText.textContent = `You completed the grid in ${seconds} seconds.`;
  els.overlay.hidden = false;
  setStatus("Solved!", "good");
}

function newPuzzle() {
  stopTimer();
  givens = generatePuzzle();
  board = givens.slice();
  seconds = 0;
  started = false;
  solved = false;
  selected = -1;
  els.overlay.hidden = true;
  render();
  setStatus("Click a cell to cycle empty → 0 → 1. Keys 0 / 1 work too.");
}

els.reset.addEventListener("click", newPuzzle);
els.overlayStart.addEventListener("click", newPuzzle);

window.addEventListener("keydown", (event) => {
  if (solved || !els.overlay.hidden) return;
  const arrows = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
  };
  if (arrows[event.key]) {
    event.preventDefault();
    moveSelection(arrows[event.key][0], arrows[event.key][1]);
    return;
  }
  if (selected < 0 || givens[selected] >= 0) return;
  if (event.key === "0" || event.key === "1") {
    event.preventDefault();
    editCell(selected, Number(event.key));
  } else if (event.key === "Backspace" || event.key === "Delete") {
    event.preventDefault();
    editCell(selected, -1);
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
loadBest();
newPuzzle();