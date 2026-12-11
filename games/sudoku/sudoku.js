const BEST_KEY = "gameitall-sudoku-best";
const SIZE = 9;
const CELLS = SIZE * SIZE;
const TARGETS = { easy: 38, medium: 30, hard: 24 };

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  pad: document.querySelector("[data-pad]"),
  status: document.querySelector("[data-status]"),
  time: document.querySelector("[data-time]"),
  filled: document.querySelector("[data-filled]"),
  best: document.querySelector("[data-best]"),
  notes: document.querySelector("[data-notes]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let solution = [];
let puzzle = [];
let givens = [];
let notes = [];
let cellEls = [];
let selected = -1;
let difficulty = "easy";
let notesMode = false;
let seconds = 0;
let timerId = null;
let started = false;
let solved = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function fmtTime(total) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function loadBests() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function showBest() {
  const bests = loadBests();
  const value = bests[difficulty];
  els.best.textContent = typeof value === "number" ? fmtTime(value) : "—";
}

function saveBest() {
  const bests = loadBests();
  const prev = bests[difficulty];
  const isRecord = typeof prev !== "number" || seconds < prev;
  if (isRecord) {
    bests[difficulty] = seconds;
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(bests));
    } catch {
      /* storage unavailable */
    }
  }
  showBest();
  return isRecord;
}

function updateHud() {
  els.time.textContent = fmtTime(seconds);
  const filledCount = puzzle.reduce((acc, v) => acc + (v ? 1 : 0), 0);
  els.filled.textContent = `${filledCount}/${CELLS}`;
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rowOf(i) { return Math.floor(i / SIZE); }
function colOf(i) { return i % SIZE; }
function boxOf(i) { return Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3); }

function allowed(board, index, digit) {
  const r = rowOf(index);
  const c = colOf(index);
  for (let k = 0; k < SIZE; k += 1) {
    if (board[r * SIZE + k] === digit) return false;
    if (board[k * SIZE + c] === digit) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr += 1) {
    for (let dc = 0; dc < 3; dc += 1) {
      if (board[(br + dr) * SIZE + bc + dc] === digit) return false;
    }
  }
  return true;
}

function fillBoard(board) {
  const index = board.indexOf(0);
  if (index === -1) return true;
  const digits = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const digit of digits) {
    if (!allowed(board, index, digit)) continue;
    board[index] = digit;
    if (fillBoard(board)) return true;
    board[index] = 0;
  }
  return false;
}

function countSolutions(board, cap) {
  const index = board.indexOf(0);
  if (index === -1) return 1;
  let total = 0;
  for (let digit = 1; digit <= SIZE; digit += 1) {
    if (!allowed(board, index, digit)) continue;
    board[index] = digit;
    total += countSolutions(board, cap - total);
    board[index] = 0;
    if (total >= cap) break;
  }
  return total;
}

function generate() {
  solution = Array(CELLS).fill(0);
  fillBoard(solution);
  puzzle = solution.slice();
  givens = Array(CELLS).fill(true);
  const target = TARGETS[difficulty];
  let remaining = CELLS;
  const order = shuffleArray(Array.from({ length: CELLS }, (_, i) => i));
  for (const index of order) {
    if (remaining <= target) break;
    const saved = puzzle[index];
    puzzle[index] = 0;
    if (countSolutions(puzzle, 2) !== 1) {
      puzzle[index] = saved;
    } else {
      givens[index] = false;
      remaining -= 1;
    }
  }
  notes = Array.from({ length: CELLS }, () => new Set());
}

function conflictSet() {
  const bad = new Set();
  for (let i = 0; i < CELLS; i += 1) {
    const v = puzzle[i];
    if (!v) continue;
    for (let j = i + 1; j < CELLS; j += 1) {
      if (puzzle[j] !== v) continue;
      if (rowOf(i) === rowOf(j) || colOf(i) === colOf(j) || boxOf(i) === boxOf(j)) {
        bad.add(i);
        bad.add(j);
      }
    }
  }
  return bad;
}

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  for (let i = 0; i < CELLS; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "sudoku-cell";
    if (colOf(i) === 2 || colOf(i) === 5) cell.classList.add("is-box-right");
    if (rowOf(i) === 2 || rowOf(i) === 5) cell.classList.add("is-box-bottom");
    cell.addEventListener("click", () => selectCell(i));
    els.board.appendChild(cell);
    cellEls.push(cell);
  }
}

function buildPad() {
  els.pad.innerHTML = "";
  for (let digit = 1; digit <= SIZE; digit += 1) {
    const key = document.createElement("button");
    key.type = "button";
    key.className = "sudoku-key";
    key.textContent = String(digit);
    key.setAttribute("aria-label", `Enter ${digit}`);
    key.addEventListener("click", () => enterDigit(digit));
    els.pad.appendChild(key);
  }
  const erase = document.createElement("button");
  erase.type = "button";
  erase.className = "sudoku-key sudoku-erase";
  erase.textContent = "Erase";
  erase.setAttribute("aria-label", "Erase cell");
  erase.addEventListener("click", eraseCell);
  els.pad.appendChild(erase);
}

function render() {
  const bad = conflictSet();
  const selValue = selected >= 0 ? puzzle[selected] : 0;
  for (let i = 0; i < CELLS; i += 1) {
    const el = cellEls[i];
    const value = puzzle[i];
    el.classList.toggle("is-fixed", givens[i]);
    el.classList.toggle("is-selected", i === selected);
    el.classList.toggle("is-error", bad.has(i));
    const peer = selected >= 0 && i !== selected &&
      (rowOf(i) === rowOf(selected) || colOf(i) === colOf(selected) || boxOf(i) === boxOf(selected));
    el.classList.toggle("is-peer", peer);
    el.classList.toggle("is-same", Boolean(selValue) && value === selValue && i !== selected);
    el.innerHTML = "";
    if (value) {
      el.textContent = String(value);
    } else if (notes[i].size) {
      const grid = document.createElement("div");
      grid.className = "sudoku-notes";
      grid.setAttribute("aria-hidden", "true");
      for (let d = 1; d <= SIZE; d += 1) {
        const mark = document.createElement("span");
        mark.textContent = notes[i].has(d) ? String(d) : "";
        grid.appendChild(mark);
      }
      el.appendChild(grid);
    }
    const label = value
      ? `Row ${rowOf(i) + 1} column ${colOf(i) + 1}: ${value}${givens[i] ? ", given" : ""}`
      : `Row ${rowOf(i) + 1} column ${colOf(i) + 1}: empty${notes[i].size ? `, notes ${[...notes[i]].sort().join(" ")}` : ""}`;
    el.setAttribute("aria-label", label);
  }
  updateHud();
}

function selectCell(i) {
  if (solved) return;
  selected = i;
  sfx("click");
  render();
}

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

function ensureStarted() {
  if (!started) {
    started = true;
    startTimer();
  }
}

function enterDigit(digit) {
  if (solved) return;
  if (selected < 0) {
    setStatus("Select a cell first.", "alert");
    return;
  }
  if (givens[selected]) {
    setStatus("That cell is a given — pick an empty cell.", "alert");
    sfx("error");
    return;
  }
  ensureStarted();
  if (notesMode) {
    if (puzzle[selected]) {
      setStatus("Erase the digit before adding notes.", "alert");
      return;
    }
    if (notes[selected].has(digit)) notes[selected].delete(digit);
    else notes[selected].add(digit);
    sfx("tick");
    render();
    return;
  }
  puzzle[selected] = digit;
  notes[selected].clear();
  const bad = conflictSet();
  if (bad.has(selected)) {
    sfx("error");
    setStatus("Conflict in that row, column, or box.", "alert");
  } else {
    sfx("tap");
    setStatus("Looking good — keep going.");
  }
  render();
  checkWin();
}

function eraseCell() {
  if (solved || selected < 0) return;
  if (givens[selected]) {
    setStatus("Givens cannot be erased.", "alert");
    return;
  }
  if (!puzzle[selected] && !notes[selected].size) return;
  puzzle[selected] = 0;
  notes[selected].clear();
  sfx("move");
  render();
  setStatus("Cell cleared.");
}

function checkWin() {
  for (let i = 0; i < CELLS; i += 1) {
    if (puzzle[i] !== solution[i]) return;
  }
  win();
}

function win() {
  solved = true;
  stopTimer();
  sfx("win");
  const record = saveBest();
  els.overlayKicker.textContent = `${difficulty[0].toUpperCase()}${difficulty.slice(1)} puzzle solved`;
  els.overlayTitle.textContent = "Grid complete!";
  els.overlayText.textContent = record
    ? `Solved in ${fmtTime(seconds)} — a new best for ${difficulty}!`
    : `Solved in ${fmtTime(seconds)}.`;
  els.overlay.hidden = false;
  setStatus("Solved!", "good");
  render();
}

function toggleNotes() {
  notesMode = !notesMode;
  els.notes.textContent = `Notes: ${notesMode ? "on" : "off"}`;
  els.notes.setAttribute("aria-pressed", String(notesMode));
  els.notes.classList.toggle("is-active", notesMode);
  sfx("flip");
  setStatus(notesMode ? "Pencil mode: digits become small notes." : "Pencil mode off.");
}

function newGame() {
  stopTimer();
  seconds = 0;
  started = false;
  solved = false;
  selected = -1;
  generate();
  els.overlay.hidden = true;
  render();
  showBest();
  const givenCount = givens.filter(Boolean).length;
  setStatus(`New ${difficulty} puzzle — ${givenCount} givens. Good luck!`);
}

els.reset.addEventListener("click", newGame);
els.overlayStart.addEventListener("click", newGame);
els.notes.addEventListener("click", toggleNotes);

document.querySelectorAll("[data-difficulty]").forEach((btn) => {
  btn.addEventListener("click", () => {
    difficulty = btn.dataset.difficulty;
    document.querySelectorAll("[data-difficulty]").forEach((other) => {
      const active = other === btn;
      other.classList.toggle("is-active", active);
      other.setAttribute("aria-pressed", String(active));
    });
    sfx("click");
    newGame();
  });
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

window.addEventListener("keydown", (event) => {
  if (solved) return;
  if (event.key >= "1" && event.key <= "9") {
    enterDigit(Number(event.key));
    return;
  }
  if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
    event.preventDefault();
    eraseCell();
    return;
  }
  if (event.key.toLowerCase() === "n") {
    toggleNotes();
    return;
  }
  const moves = {
    ArrowUp: -SIZE,
    ArrowDown: SIZE,
    ArrowLeft: -1,
    ArrowRight: 1,
  };
  if (event.key in moves) {
    event.preventDefault();
    const base = selected < 0 ? 0 : selected;
    let next = base + moves[event.key];
    if (event.key === "ArrowLeft" && colOf(base) === 0) next = base + SIZE - 1;
    if (event.key === "ArrowRight" && colOf(base) === SIZE - 1) next = base - SIZE + 1;
    if (next < 0) next += CELLS;
    if (next >= CELLS) next -= CELLS;
    selectCell(next);
  }
});

buildBoard();
buildPad();
newGame();