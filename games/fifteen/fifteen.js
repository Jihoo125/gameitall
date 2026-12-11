const SIZE = 4;
const BEST_KEY = "gameitall-fifteen-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  moves: document.querySelector("[data-moves]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let tiles = []; // tiles[position] = value (0 = blank)
let tileEls = [];
let moves = 0;
let seconds = 0;
let timerId = null;
let started = false;
let solved = true;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  const raw = localStorage.getItem(BEST_KEY);
  els.best.textContent = raw ? `${raw} moves` : "—";
}

function updateHud() {
  els.moves.textContent = String(moves);
  els.time.textContent = `${seconds}s`;
}

function buildBoard() {
  els.board.innerHTML = "";
  tileEls = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "fifteen-tile";
    tile.addEventListener("click", () => tapPosition(i));
    els.board.appendChild(tile);
    tileEls.push(tile);
  }
}

function render() {
  tiles.forEach((value, position) => {
    const el = tileEls[position];
    if (value === 0) {
      el.textContent = "";
      el.classList.add("is-blank");
      el.classList.remove("is-correct");
      el.setAttribute("aria-label", `Empty space at position ${position + 1}`);
    } else {
      el.textContent = String(value);
      el.classList.remove("is-blank");
      el.classList.toggle("is-correct", value === position + 1);
      el.setAttribute("aria-label", `Tile ${value} at position ${position + 1}`);
    }
  });
}

function neighborsOf(position) {
  const row = Math.floor(position / SIZE);
  const col = position % SIZE;
  const result = [];
  if (row > 0) result.push(position - SIZE);
  if (row < SIZE - 1) result.push(position + SIZE);
  if (col > 0) result.push(position - 1);
  if (col < SIZE - 1) result.push(position + 1);
  return result;
}

function isSolved() {
  for (let i = 0; i < SIZE * SIZE - 1; i += 1) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[SIZE * SIZE - 1] === 0;
}

function shuffle() {
  tiles = Array.from({ length: SIZE * SIZE }, (_, i) => (i + 1) % (SIZE * SIZE));
  let blank = SIZE * SIZE - 1;
  let previous = -1;
  for (let step = 0; step < 220; step += 1) {
    const options = neighborsOf(blank).filter((p) => p !== previous);
    const pick = options[Math.floor(Math.random() * options.length)];
    tiles[blank] = tiles[pick];
    tiles[pick] = 0;
    previous = blank;
    blank = pick;
  }
  moves = 0;
  seconds = 0;
  started = false;
  solved = false;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  els.overlay.hidden = true;
  updateHud();
  render();
  setStatus("Slide a tile into the gap to start.");
}

function startTimer() {
  timerId = window.setInterval(() => {
    seconds += 1;
    updateHud();
  }, 1000);
}

function tapPosition(position) {
  if (solved || tiles[position] === 0) return;
  const blank = tiles.indexOf(0);
  if (!neighborsOf(position).includes(blank)) return;

  if (!started) {
    started = true;
    startTimer();
  }

  tiles[blank] = tiles[position];
  tiles[position] = 0;
  moves += 1;
  sfx("move");
  updateHud();
  render();

  if (isSolved()) win();
}

function win() {
  solved = true;
  sfx("win");
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  const raw = localStorage.getItem(BEST_KEY);
  const best = raw ? Number(raw) : Infinity;
  if (moves < best) {
    localStorage.setItem(BEST_KEY, String(moves));
    loadBest();
    els.overlayText.textContent = `Solved in ${moves} moves and ${seconds} seconds — a new best!`;
  } else {
    els.overlayText.textContent = `Solved in ${moves} moves and ${seconds} seconds.`;
  }
  els.overlayKicker.textContent = "Board solved";
  els.overlayTitle.textContent = "In perfect order!";
  els.overlay.hidden = false;
  setStatus("Solved!", "good");
}

els.reset.addEventListener("click", shuffle);
els.overlayStart.addEventListener("click", shuffle);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

window.addEventListener("keydown", (event) => {
  if (solved) return;
  const blank = tiles.indexOf(0);
  const row = Math.floor(blank / SIZE);
  const col = blank % SIZE;
  let target = -1;
  if (event.key === "ArrowUp" && row < SIZE - 1) target = blank + SIZE;
  if (event.key === "ArrowDown" && row > 0) target = blank - SIZE;
  if (event.key === "ArrowLeft" && col < SIZE - 1) target = blank + 1;
  if (event.key === "ArrowRight" && col > 0) target = blank - 1;
  if (target >= 0) {
    event.preventDefault();
    tapPosition(target);
  }
});

buildBoard();
loadBest();
shuffle();
