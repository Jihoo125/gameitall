const SIZE = 6;
const CELLS = SIZE * SIZE;
const BEST_KEY = "gameitall-hitori-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  shaded: document.querySelector("[data-shaded]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let digits = [];   // puzzle digits 1..6
let marks = [];    // 0 keep, 1 shaded, 2 marked-safe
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
  els.shaded.textContent = String(marks.filter((m) => m === 1).length);
}

/* --- generation ------------------------------------------------------- */

function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function neighbors(pos) {
  const r = Math.floor(pos / SIZE);
  const c = pos % SIZE;
  const out = [];
  if (r > 0) out.push(pos - SIZE);
  if (r < SIZE - 1) out.push(pos + SIZE);
  if (c > 0) out.push(pos - 1);
  if (c < SIZE - 1) out.push(pos + 1);
  return out;
}

// Are all cells that are NOT in `shadedSet` orthogonally connected?
function unshadedConnected(shadedSet) {
  let start = -1;
  for (let i = 0; i < CELLS; i += 1) {
    if (!shadedSet.has(i)) { start = i; break; }
  }
  if (start < 0) return false;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const pos = queue.pop();
    for (const n of neighbors(pos)) {
      if (!shadedSet.has(n) && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen.size === CELLS - shadedSet.size;
}

// Build FROM a known solution: a latin square is the unshaded core, then
// duplicate digits are planted on cells we shade, keeping shading legal.
function generatePuzzle() {
  const rowOrder = shuffle(Array.from({ length: SIZE }, (_, i) => i));
  const colOrder = shuffle(Array.from({ length: SIZE }, (_, i) => i));
  const symbolOrder = shuffle(Array.from({ length: SIZE }, (_, i) => i + 1));
  const board = Array.from({ length: CELLS }, (_, pos) => {
    const r = Math.floor(pos / SIZE);
    const c = pos % SIZE;
    return symbolOrder[(rowOrder[r] + colOrder[c]) % SIZE];
  });

  const shaded = new Set();
  const target = 8 + Math.floor(Math.random() * 4);
  let tries = 0;
  while (shaded.size < target && tries < 500) {
    tries += 1;
    const pos = Math.floor(Math.random() * CELLS);
    if (shaded.has(pos)) continue;
    if (neighbors(pos).some((n) => shaded.has(n))) continue;
    const trial = new Set(shaded);
    trial.add(pos);
    if (!unshadedConnected(trial)) continue;

    // Plant a duplicate: copy a digit from an unshaded row/column mate.
    const r = Math.floor(pos / SIZE);
    const c = pos % SIZE;
    const mates = [];
    for (let cc = 0; cc < SIZE; cc += 1) {
      const p = r * SIZE + cc;
      if (p !== pos && !shaded.has(p)) mates.push(board[p]);
    }
    for (let rr = 0; rr < SIZE; rr += 1) {
      const p = rr * SIZE + c;
      if (p !== pos && !shaded.has(p)) mates.push(board[p]);
    }
    if (!mates.length) continue;
    board[pos] = mates[Math.floor(Math.random() * mates.length)];
    shaded.add(pos);
  }
  return board;
}

/* --- rules ------------------------------------------------------------ */

function findConflicts() {
  const bad = new Set();
  const lines = [];
  for (let r = 0; r < SIZE; r += 1) {
    lines.push(Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
  }
  for (let c = 0; c < SIZE; c += 1) {
    lines.push(Array.from({ length: SIZE }, (_, r) => r * SIZE + c));
  }
  for (const line of lines) {
    const byDigit = new Map();
    for (const pos of line) {
      if (marks[pos] === 1) continue;
      const d = digits[pos];
      if (!byDigit.has(d)) byDigit.set(d, []);
      byDigit.get(d).push(pos);
    }
    for (const group of byDigit.values()) {
      if (group.length > 1) group.forEach((pos) => bad.add(pos));
    }
  }
  for (let pos = 0; pos < CELLS; pos += 1) {
    if (marks[pos] !== 1) continue;
    for (const n of neighbors(pos)) {
      if (marks[n] === 1) { bad.add(pos); bad.add(n); }
    }
  }
  return bad;
}

function unshadedSet() {
  const shaded = new Set();
  for (let i = 0; i < CELLS; i += 1) if (marks[i] === 1) shaded.add(i);
  return shaded;
}

/* --- rendering & play -------------------------------------------------- */

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  for (let i = 0; i < CELLS; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "hitori-cell";
    cell.addEventListener("click", () => cycleCell(i));
    cell.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      toggleMark(i);
    });
    cell.addEventListener("focus", () => { selected = i; render(); });
    els.board.appendChild(cell);
    cellEls.push(cell);
  }
}

function render() {
  const bad = findConflicts();
  digits.forEach((digit, i) => {
    const el = cellEls[i];
    el.textContent = String(digit);
    el.classList.toggle("is-shaded", marks[i] === 1);
    el.classList.toggle("is-marked", marks[i] === 2);
    el.classList.toggle("is-conflict", bad.has(i));
    el.classList.toggle("is-selected", selected === i);
    el.classList.toggle("is-solved", solved);
    const state = marks[i] === 1 ? "shaded" : marks[i] === 2 ? "marked safe" : "unshaded";
    el.setAttribute("aria-label",
      `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}: ${digit}, ${state}`);
  });
  updateHud();
  return bad;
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

function afterChange() {
  if (!started) { started = true; startTimer(); }
  const bad = render();
  const shaded = unshadedSet();
  if (bad.size === 0 && shaded.size < CELLS && unshadedConnected(shaded)) {
    win();
  } else if (bad.size > 0) {
    setStatus("Conflicts highlighted — fix repeats and touching shades.", "alert");
  } else if (!unshadedConnected(shaded)) {
    setStatus("No repeats, but the unshaded cells are split apart.", "alert");
  } else {
    setStatus("Looking clean — keep eliminating duplicates.");
  }
}

function cycleCell(i) {
  if (solved) return;
  selected = i;
  marks[i] = (marks[i] + 1) % 3;
  sfx(marks[i] === 1 ? "hit" : marks[i] === 2 ? "flip" : "pop");
  afterChange();
}

function toggleMark(i) {
  if (solved) return;
  selected = i;
  marks[i] = marks[i] === 2 ? 0 : 2;
  sfx("flip");
  afterChange();
}

function moveSelection(dr, dc) {
  if (selected < 0) selected = 0;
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
  els.overlayTitle.textContent = "One of each!";
  els.overlayText.textContent = `Every rule satisfied in ${seconds} seconds.`;
  els.overlay.hidden = false;
  setStatus("Solved!", "good");
}

function newPuzzle() {
  stopTimer();
  digits = generatePuzzle();
  marks = Array(CELLS).fill(0);
  seconds = 0;
  started = false;
  solved = false;
  selected = -1;
  els.overlay.hidden = true;
  render();
  setStatus("Shade duplicates. Right-click (or click twice) to mark a cell safe.");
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
  if (selected < 0) return;
  if (event.key === "x" || event.key === "X") {
    event.preventDefault();
    marks[selected] = marks[selected] === 1 ? 0 : 1;
    sfx("hit");
    afterChange();
  } else if (event.key === "c" || event.key === "C") {
    event.preventDefault();
    toggleMark(selected);
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
loadBest();
newPuzzle();