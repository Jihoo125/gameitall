const BEST_KEY = "gameitall-peg-best";
const SIZE = 7;
const CENTER = 3 * SIZE + 3;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  pegs: document.querySelector("[data-pegs]"),
  moves: document.querySelector("[data-moves]"),
  best: document.querySelector("[data-best]"),
  undo: document.querySelector("[data-undo]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

// board values: -1 = not a hole (corner void), 0 = empty hole, 1 = peg
let board = [];
let holeEls = [];
let selected = -1;
let targets = new Map(); // landing index -> jumped index
let moves = 0;
let history = [];
let over = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function isValidHole(r, c) {
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
  const cornerRow = r < 2 || r > 4;
  const cornerCol = c < 2 || c > 4;
  return !(cornerRow && cornerCol);
}

function freshBoard() {
  const next = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      next.push(isValidHole(r, c) ? 1 : -1);
    }
  }
  next[CENTER] = 0;
  return next;
}

function pegCount() {
  return board.reduce((acc, v) => acc + (v === 1 ? 1 : 0), 0);
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    els.best.textContent = raw ? `${raw} peg${Number(raw) === 1 ? "" : "s"}` : "—";
    return raw ? Number(raw) : Infinity;
  } catch {
    els.best.textContent = "—";
    return Infinity;
  }
}

function saveBest(count) {
  try {
    const best = loadBest();
    if (count < best) localStorage.setItem(BEST_KEY, String(count));
  } catch {
    /* storage unavailable */
  }
  loadBest();
}

function updateHud() {
  els.pegs.textContent = String(pegCount());
  els.moves.textContent = String(moves);
}

function legalTargets(index) {
  const result = new Map();
  if (board[index] !== 1) return result;
  const r = Math.floor(index / SIZE);
  const c = index % SIZE;
  for (const [dr, dc] of DIRS) {
    const mr = r + dr; const mc = c + dc;
    const lr = r + dr * 2; const lc = c + dc * 2;
    if (!isValidHole(mr, mc) || !isValidHole(lr, lc)) continue;
    const mid = mr * SIZE + mc;
    const land = lr * SIZE + lc;
    if (board[mid] === 1 && board[land] === 0) result.set(land, mid);
  }
  return result;
}

function anyMoves() {
  for (let i = 0; i < board.length; i += 1) {
    if (board[i] === 1 && legalTargets(i).size > 0) return true;
  }
  return false;
}

function buildBoard() {
  els.board.innerHTML = "";
  holeEls = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    if (!isValidHole(r, c)) {
      const voidEl = document.createElement("div");
      voidEl.className = "peg-hole is-void";
      voidEl.setAttribute("aria-hidden", "true");
      els.board.appendChild(voidEl);
      holeEls.push(null);
      continue;
    }
    const hole = document.createElement("button");
    hole.type = "button";
    hole.className = "peg-hole";
    hole.addEventListener("click", () => tapHole(i));
    els.board.appendChild(hole);
    holeEls.push(hole);
  }
}

function render() {
  for (let i = 0; i < board.length; i += 1) {
    const el = holeEls[i];
    if (!el) continue;
    const value = board[i];
    el.classList.toggle("is-peg", value === 1);
    el.classList.toggle("is-selected", i === selected);
    el.classList.toggle("is-target", targets.has(i));
    const pos = `row ${Math.floor(i / SIZE) + 1} column ${(i % SIZE) + 1}`;
    if (value === 1) {
      el.setAttribute("aria-label", `Peg at ${pos}${i === selected ? ", selected" : ""}`);
    } else if (targets.has(i)) {
      el.setAttribute("aria-label", `Jump target at ${pos}`);
    } else {
      el.setAttribute("aria-label", `Empty hole at ${pos}`);
    }
  }
  updateHud();
}

function clearSelection() {
  selected = -1;
  targets = new Map();
}

function doMove(from, land, jumped) {
  history.push({ board: board.slice(), moves });
  board[from] = 0;
  board[jumped] = 0;
  board[land] = 1;
  moves += 1;
  clearSelection();
  sfx("pop");
  render();
  const left = pegCount();
  if (left === 1) {
    finish(true);
    return;
  }
  if (!anyMoves()) {
    finish(false);
    return;
  }
  setStatus(`${left} pegs left. Keep jumping!`);
}

function tapHole(i) {
  if (over) return;
  if (board[i] === 1) {
    if (selected === i) {
      clearSelection();
      render();
      return;
    }
    selected = i;
    targets = legalTargets(i);
    sfx("click");
    render();
    if (!targets.size) setStatus("That peg has no legal jumps.", "alert");
    else setStatus("Choose a highlighted hole to jump into.");
    return;
  }
  if (selected >= 0 && targets.has(i)) {
    doMove(selected, i, targets.get(i));
    return;
  }
  if (selected >= 0) {
    sfx("error");
    setStatus("Jump over an adjacent peg into an empty hole two spaces away.", "alert");
    return;
  }
  setStatus("Select a peg first.");
}

function finish(won) {
  over = true;
  clearSelection();
  const left = pegCount();
  saveBest(left);
  render();
  if (won) {
    const perfect = board[CENTER] === 1;
    sfx("win");
    els.overlayKicker.textContent = perfect ? "Perfect finish" : "One peg left";
    els.overlayTitle.textContent = perfect ? "Centered perfection!" : "You did it!";
    els.overlayText.textContent = perfect
      ? `A single peg in the center after ${moves} moves — the classic perfect game.`
      : `One peg remains after ${moves} moves. Can you finish in the center?`;
    setStatus("Solved — one peg left!", "good");
  } else {
    sfx("lose");
    els.overlayKicker.textContent = "No moves left";
    els.overlayTitle.textContent = "Board locked";
    els.overlayText.textContent = `${left} pegs remain with no legal jumps. Undo or try again!`;
    setStatus(`No moves left — ${left} pegs remain.`, "alert");
  }
  els.overlay.hidden = false;
}

function undo() {
  if (!history.length) {
    setStatus("Nothing to undo.");
    return;
  }
  const snap = history.pop();
  board = snap.board;
  moves = snap.moves;
  over = false;
  clearSelection();
  els.overlay.hidden = true;
  sfx("move");
  render();
  setStatus("Jump undone.");
}

function restart() {
  board = freshBoard();
  moves = 0;
  history = [];
  over = false;
  clearSelection();
  els.overlay.hidden = true;
  render();
  setStatus("Jump pegs until only one remains. Center finish is perfect!");
}

els.reset.addEventListener("click", restart);
els.undo.addEventListener("click", undo);
els.overlayStart.addEventListener("click", restart);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
loadBest();
restart();