const BEST_KEY = "gameitall-match3-best";
const SIZE = 8;
const TOTAL_MOVES = 20;
const TARGET = 1000;
const GEMS = [
  { ch: "◆", color: "#3b82f6", name: "blue diamond" },
  { ch: "●", color: "#ef4444", name: "red circle" },
  { ch: "▲", color: "#22c55e", name: "green triangle" },
  { ch: "■", color: "#f59e0b", name: "amber square" },
  { ch: "★", color: "#a855f7", name: "purple star" },
  { ch: "⬢", color: "#14b8a6", name: "teal hexagon" },
];

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  moves: document.querySelector("[data-moves]"),
  target: document.querySelector("[data-target]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let grid = [];
let cellEls = [];
let score = 0;
let moves = TOTAL_MOVES;
let selected = -1;
let busy = false;
let over = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function randType() {
  return Math.floor(Math.random() * GEMS.length);
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    els.best.textContent = raw ? raw : "—";
    return raw ? Number(raw) : 0;
  } catch {
    els.best.textContent = "—";
    return 0;
  }
}

function saveBest() {
  try {
    const best = loadBest();
    if (score > best) localStorage.setItem(BEST_KEY, String(score));
  } catch {
    /* storage unavailable */
  }
  loadBest();
}

function updateHud() {
  els.score.textContent = String(score);
  els.moves.textContent = String(moves);
}

function findMatches() {
  const matched = new Set();
  for (let r = 0; r < SIZE; r += 1) {
    let run = 1;
    for (let c = 1; c <= SIZE; c += 1) {
      const same = c < SIZE && grid[r * SIZE + c] !== null && grid[r * SIZE + c] === grid[r * SIZE + c - 1];
      if (same) run += 1;
      else {
        if (run >= 3) for (let k = c - run; k < c; k += 1) matched.add(r * SIZE + k);
        run = 1;
      }
    }
  }
  for (let c = 0; c < SIZE; c += 1) {
    let run = 1;
    for (let r = 1; r <= SIZE; r += 1) {
      const same = r < SIZE && grid[r * SIZE + c] !== null && grid[r * SIZE + c] === grid[(r - 1) * SIZE + c];
      if (same) run += 1;
      else {
        if (run >= 3) for (let k = r - run; k < r; k += 1) matched.add(k * SIZE + c);
        run = 1;
      }
    }
  }
  return matched;
}

function swapCells(a, b) {
  [grid[a], grid[b]] = [grid[b], grid[a]];
}

function adjacent(a, b) {
  const ra = Math.floor(a / SIZE); const ca = a % SIZE;
  const rb = Math.floor(b / SIZE); const cb = b % SIZE;
  return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
}

function hasMove() {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const i = r * SIZE + c;
      if (c < SIZE - 1) {
        swapCells(i, i + 1);
        const ok = findMatches().size > 0;
        swapCells(i, i + 1);
        if (ok) return true;
      }
      if (r < SIZE - 1) {
        swapCells(i, i + SIZE);
        const ok = findMatches().size > 0;
        swapCells(i, i + SIZE);
        if (ok) return true;
      }
    }
  }
  return false;
}

function makeGrid() {
  let next;
  do {
    next = Array(SIZE * SIZE).fill(0);
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const i = r * SIZE + c;
        let type = randType();
        let guard = 0;
        while (guard < 30 && (
          (c >= 2 && next[i - 1] === type && next[i - 2] === type) ||
          (r >= 2 && next[i - SIZE] === type && next[i - 2 * SIZE] === type)
        )) {
          type = randType();
          guard += 1;
        }
        next[i] = type;
      }
    }
    grid = next;
  } while (!hasMove());
  return next;
}

function applyGravity() {
  for (let c = 0; c < SIZE; c += 1) {
    const column = [];
    for (let r = SIZE - 1; r >= 0; r -= 1) {
      const v = grid[r * SIZE + c];
      if (v !== null) column.push(v);
    }
    for (let r = SIZE - 1; r >= 0; r -= 1) {
      const k = SIZE - 1 - r;
      grid[r * SIZE + c] = k < column.length ? column[k] : randType();
    }
  }
}

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "match3-gem";
    cell.addEventListener("click", () => tapGem(i));
    els.board.appendChild(cell);
    cellEls.push(cell);
  }
}

function render() {
  for (let i = 0; i < grid.length; i += 1) {
    const el = cellEls[i];
    const type = grid[i];
    el.classList.remove("is-matched", "is-error");
    el.classList.toggle("is-selected", i === selected);
    if (type === null) {
      el.textContent = "";
      el.style.color = "";
      el.setAttribute("aria-label", `Empty cell row ${Math.floor(i / SIZE) + 1} column ${(i % SIZE) + 1}`);
    } else {
      const gem = GEMS[type];
      el.textContent = gem.ch;
      el.style.color = gem.color;
      el.setAttribute("aria-label", `${gem.name}, row ${Math.floor(i / SIZE) + 1} column ${(i % SIZE) + 1}`);
    }
  }
  updateHud();
}

function resolve(matches, combo) {
  busy = true;
  matches.forEach((i) => cellEls[i].classList.add("is-matched"));
  const gained = matches.size * 10 * combo;
  score += gained;
  updateHud();
  sfx(combo > 1 ? "score" : "match");
  setStatus(combo > 1 ? `Cascade ×${combo}! +${gained} points.` : `Match! +${gained} points.`, "good");
  window.setTimeout(() => {
    matches.forEach((i) => { grid[i] = null; });
    applyGravity();
    render();
    const next = findMatches();
    if (next.size) {
      resolve(next, combo + 1);
    } else {
      busy = false;
      afterMove();
    }
  }, 230);
}

function afterMove() {
  if (score >= TARGET) {
    finish(true);
    return;
  }
  if (moves <= 0) {
    finish(false);
    return;
  }
  if (!hasMove()) {
    grid = makeGrid();
    render();
    sfx("whoosh");
    setStatus("No swaps available — the board was reshuffled.");
  }
}

function attemptSwap(a, b) {
  busy = true;
  swapCells(a, b);
  render();
  const matches = findMatches();
  if (!matches.size) {
    sfx("error");
    cellEls[a].classList.add("is-error");
    cellEls[b].classList.add("is-error");
    setStatus("That swap makes no match — try another.", "alert");
    window.setTimeout(() => {
      swapCells(a, b);
      render();
      busy = false;
    }, 260);
    return;
  }
  moves -= 1;
  sfx("move");
  resolve(matches, 1);
}

function tapGem(i) {
  if (busy || over) return;
  if (selected < 0) {
    selected = i;
    sfx("click");
    render();
    return;
  }
  if (selected === i) {
    selected = -1;
    render();
    return;
  }
  if (!adjacent(selected, i)) {
    selected = i;
    sfx("click");
    render();
    return;
  }
  const from = selected;
  selected = -1;
  attemptSwap(from, i);
}

function finish(won) {
  over = true;
  busy = false;
  selected = -1;
  saveBest();
  render();
  if (won) {
    sfx("win");
    els.overlayKicker.textContent = "Target reached";
    els.overlayTitle.textContent = "Brilliant swapping!";
    els.overlayText.textContent = `You scored ${score} with ${moves} move${moves === 1 ? "" : "s"} to spare.`;
    setStatus("Target reached — you win!", "good");
  } else {
    sfx("lose");
    els.overlayKicker.textContent = "Out of moves";
    els.overlayTitle.textContent = "So close!";
    els.overlayText.textContent = `You scored ${score} of ${TARGET}. One more round?`;
    setStatus("Out of moves.", "alert");
  }
  els.overlay.hidden = false;
}

function newGame() {
  grid = makeGrid();
  score = 0;
  moves = TOTAL_MOVES;
  selected = -1;
  busy = false;
  over = false;
  els.overlay.hidden = true;
  render();
  setStatus(`Score ${TARGET} points in ${TOTAL_MOVES} moves. Cascades multiply points!`);
}

els.reset.addEventListener("click", newGame);
els.overlayStart.addEventListener("click", newGame);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

els.target.textContent = String(TARGET);
buildBoard();
loadBest();
newGame();