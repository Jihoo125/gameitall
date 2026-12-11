const N = 5;
const CELLS = N * N;
const BEST_KEY = "gameitall-skyscrapers-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  pad: document.querySelector("[data-pad]"),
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

let clues = { top: [], bottom: [], left: [], right: [] }; // 0 = hidden clue
let board = [];    // player heights, 0 empty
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
  els.filled.textContent = `${board.filter((v) => v > 0).length}/${CELLS}`;
}

/* --- generation & solving -------------------------------------------- */

function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function randomLatin() {
  const rows = shuffle(Array.from({ length: N }, (_, i) => i));
  const cols = shuffle(Array.from({ length: N }, (_, i) => i));
  const symbols = shuffle(Array.from({ length: N }, (_, i) => i + 1));
  return Array.from({ length: CELLS }, (_, pos) => {
    const r = Math.floor(pos / N);
    const c = pos % N;
    return symbols[(rows[r] + cols[c]) % N];
  });
}

function visible(line) {
  let count = 0;
  let max = 0;
  for (const h of line) {
    if (h > max) { count += 1; max = h; }
  }
  return count;
}

function computeClues(grid) {
  const out = { top: [], bottom: [], left: [], right: [] };
  for (let c = 0; c < N; c += 1) {
    const col = Array.from({ length: N }, (_, r) => grid[r * N + c]);
    out.top.push(visible(col));
    out.bottom.push(visible(col.slice().reverse()));
  }
  for (let r = 0; r < N; r += 1) {
    const row = Array.from({ length: N }, (_, c) => grid[r * N + c]);
    out.left.push(visible(row));
    out.right.push(visible(row.slice().reverse()));
  }
  return out;
}

// Count completions (capped) consistent with the given clue set.
function countSolutions(clueSet, cap) {
  const grid = Array(CELLS).fill(0);
  const rowUsed = Array.from({ length: N }, () => new Set());
  const colUsed = Array.from({ length: N }, () => new Set());
  let count = 0;

  function prefixOk(line, clue) {
    if (!clue) return true;
    let vis = 0;
    let max = 0;
    for (const h of line) {
      if (h === 0) break;
      if (h > max) { vis += 1; max = h; }
    }
    if (vis > clue) return false;
    const filled = line.filter((h) => h > 0).length;
    if (vis + (N - filled) < clue) return false;
    if (max === N && vis < clue) return false;
    return true;
  }

  function rec(pos) {
    if (count >= cap) return;
    if (pos === CELLS) { count += 1; return; }
    const r = Math.floor(pos / N);
    const c = pos % N;
    for (let v = 1; v <= N; v += 1) {
      if (rowUsed[r].has(v) || colUsed[c].has(v)) continue;
      grid[pos] = v;
      rowUsed[r].add(v);
      colUsed[c].add(v);

      const row = Array.from({ length: N }, (_, cc) => grid[r * N + cc]);
      const col = Array.from({ length: N }, (_, rr) => grid[rr * N + c]);
      let ok = prefixOk(row, clueSet.left[r]) && prefixOk(col, clueSet.top[c]);
      if (ok && c === N - 1) {
        if (clueSet.left[r] && visible(row) !== clueSet.left[r]) ok = false;
        if (ok && clueSet.right[r] && visible(row.slice().reverse()) !== clueSet.right[r]) ok = false;
      }
      if (ok && r === N - 1) {
        if (clueSet.top[c] && visible(col) !== clueSet.top[c]) ok = false;
        if (ok && clueSet.bottom[c] && visible(col.slice().reverse()) !== clueSet.bottom[c]) ok = false;
      }
      if (ok) rec(pos + 1);

      grid[pos] = 0;
      rowUsed[r].delete(v);
      colUsed[c].delete(v);
      if (count >= cap) return;
    }
  }

  rec(0);
  return count;
}

function generatePuzzle() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const solution = randomLatin();
    const full = computeClues(solution);
    if (countSolutions(full, 2) !== 1) continue;

    for (let t = 0; t < 30; t += 1) {
      const masked = { top: [], bottom: [], left: [], right: [] };
      let kept = 0;
      for (const side of ["top", "bottom", "left", "right"]) {
        for (let i = 0; i < N; i += 1) {
          const keep = Math.random() < 0.65;
          masked[side].push(keep ? full[side][i] : 0);
          if (keep) kept += 1;
        }
      }
      if (kept < 8) continue;
      if (countSolutions(masked, 2) === 1) return masked;
    }
    return full; // all clues shown; verified unique above
  }
  // Extremely unlikely fallback: a fresh board with every clue.
  return computeClues(randomLatin());
}

/* --- board rendering -------------------------------------------------- */

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  const clueAt = (r, c) => {
    if (r === 0 && c >= 1 && c <= N) return ["top", c - 1];
    if (r === N + 1 && c >= 1 && c <= N) return ["bottom", c - 1];
    if (c === 0 && r >= 1 && r <= N) return ["left", r - 1];
    if (c === N + 1 && r >= 1 && r <= N) return ["right", r - 1];
    return null;
  };
  for (let r = 0; r < N + 2; r += 1) {
    for (let c = 0; c < N + 2; c += 1) {
      const clue = clueAt(r, c);
      if (clue) {
        const div = document.createElement("div");
        div.className = "sky-clue";
        div.dataset.side = clue[0];
        div.dataset.index = String(clue[1]);
        els.board.appendChild(div);
      } else if (r >= 1 && r <= N && c >= 1 && c <= N) {
        const idx = (r - 1) * N + (c - 1);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "sky-cell";
        cell.addEventListener("click", () => selectCell(idx));
        cell.addEventListener("focus", () => { selected = idx; render(); });
        els.board.appendChild(cell);
        cellEls[idx] = cell;
      } else {
        const corner = document.createElement("div");
        corner.className = "sky-corner";
        corner.setAttribute("aria-hidden", "true");
        els.board.appendChild(corner);
      }
    }
  }
}

function renderClues() {
  els.board.querySelectorAll(".sky-clue").forEach((div) => {
    const value = clues[div.dataset.side][Number(div.dataset.index)];
    div.textContent = value ? String(value) : "·";
    div.classList.toggle("is-hidden", !value);
    div.setAttribute("aria-label", value
      ? `${div.dataset.side} clue ${Number(div.dataset.index) + 1}: ${value}`
      : `${div.dataset.side} clue ${Number(div.dataset.index) + 1}: hidden`);
  });
}

function findBadCells() {
  const bad = new Set();
  for (let r = 0; r < N; r += 1) {
    for (let c = 0; c < N; c += 1) {
      const v = board[r * N + c];
      if (!v) continue;
      for (let cc = 0; cc < N; cc += 1) {
        if (cc !== c && board[r * N + cc] === v) { bad.add(r * N + c); bad.add(r * N + cc); }
      }
      for (let rr = 0; rr < N; rr += 1) {
        if (rr !== r && board[rr * N + c] === v) { bad.add(r * N + c); bad.add(rr * N + c); }
      }
    }
  }
  return bad;
}

function render() {
  const bad = findBadCells();
  board.forEach((value, i) => {
    const el = cellEls[i];
    el.textContent = value ? String(value) : "";
    el.classList.toggle("is-bad", bad.has(i));
    el.classList.toggle("is-selected", selected === i);
    el.classList.toggle("is-solved", solved);
    el.setAttribute("aria-label",
      `Row ${Math.floor(i / N) + 1}, column ${(i % N) + 1}: ` + (value || "empty"));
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

function cluesSatisfied() {
  for (let c = 0; c < N; c += 1) {
    const col = Array.from({ length: N }, (_, r) => board[r * N + c]);
    if (clues.top[c] && visible(col) !== clues.top[c]) return false;
    if (clues.bottom[c] && visible(col.slice().reverse()) !== clues.bottom[c]) return false;
  }
  for (let r = 0; r < N; r += 1) {
    const row = Array.from({ length: N }, (_, c) => board[r * N + c]);
    if (clues.left[r] && visible(row) !== clues.left[r]) return false;
    if (clues.right[r] && visible(row.slice().reverse()) !== clues.right[r]) return false;
  }
  return true;
}

function selectCell(i) {
  selected = i;
  cellEls[i].focus();
  render();
}

function placeValue(v) {
  if (solved || selected < 0) return;
  if (!started) { started = true; startTimer(); }
  board[selected] = v;
  sfx(v ? "flip" : "pop");
  const bad = render();
  if (board.every((x) => x > 0) && bad.size === 0 && cluesSatisfied()) {
    win();
  } else if (bad.size > 0) {
    setStatus("Duplicate height in a row or column.", "alert");
  } else if (board.every((x) => x > 0)) {
    setStatus("Grid full, but some edge clues don't match yet.", "alert");
  } else {
    setStatus("Select a cell, then tap a number or press 1–5.");
  }
}

function moveSelection(dr, dc) {
  if (selected < 0) selected = 0;
  else {
    const r = Math.max(0, Math.min(N - 1, Math.floor(selected / N) + dr));
    const c = Math.max(0, Math.min(N - 1, (selected % N) + dc));
    selected = r * N + c;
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
  els.overlayKicker.textContent = "City complete";
  els.overlayTitle.textContent = "Skyline solved!";
  els.overlayText.textContent = `Every clue matches — finished in ${seconds} seconds.`;
  els.overlay.hidden = false;
  setStatus("Solved!", "good");
}

function newPuzzle() {
  stopTimer();
  clues = generatePuzzle();
  board = Array(CELLS).fill(0);
  seconds = 0;
  started = false;
  solved = false;
  selected = -1;
  els.overlay.hidden = true;
  renderClues();
  render();
  setStatus("Select a cell, then use the pad or keys 1–5.");
}

els.reset.addEventListener("click", newPuzzle);
els.overlayStart.addEventListener("click", newPuzzle);
els.pad.querySelectorAll("[data-num]").forEach((button) => {
  button.addEventListener("click", () => placeValue(Number(button.dataset.num)));
});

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
  if (/^[1-5]$/.test(event.key)) {
    event.preventDefault();
    placeValue(Number(event.key));
  } else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") {
    event.preventDefault();
    placeValue(0);
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
loadBest();
newPuzzle();