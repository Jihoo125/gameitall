const SYMBOLS = ["🍎", "🚀", "🎧", "🌵", "🐙", "⚡", "🍩", "🎲"];
const BEST_KEY = "gameitall-memory-best";

const els = {
  board: document.querySelector("[data-board]"),
  moves: document.querySelector("[data-moves]"),
  pairs: document.querySelector("[data-pairs]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  status: document.querySelector("[data-status]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayRestart: document.querySelector("[data-overlay-restart]"),
};

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

let cards = [];
let firstPick = null;
let secondPick = null;
let lock = false;
let matchedPairs = 0;
let moves = 0;
let seconds = 0;
let timerId = 0;
let timerStarted = false;
let flipBackId = 0;

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(total) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function startTimer() {
  if (timerStarted) return;
  timerStarted = true;
  timerId = window.setInterval(() => {
    seconds += 1;
    els.time.textContent = formatTime(seconds);
  }, 1000);
}

function stopTimer() {
  window.clearInterval(timerId);
  timerStarted = false;
}

function loadBest() {
  let best = null;
  try {
    best = JSON.parse(localStorage.getItem(BEST_KEY) || "null");
  } catch {
    best = null;
  }
  if (best && Number.isFinite(best.moves) && Number.isFinite(best.time)) {
    els.best.textContent = `${best.moves} moves · ${formatTime(best.time)}`;
    return best;
  }
  els.best.textContent = "—";
  return null;
}

function reset() {
  stopTimer();
  window.clearTimeout(flipBackId);
  flipBackId = 0;
  cards = shuffle([...SYMBOLS, ...SYMBOLS]);
  firstPick = null;
  secondPick = null;
  lock = false;
  matchedPairs = 0;
  moves = 0;
  seconds = 0;
  els.time.textContent = "0:00";
  els.overlay.hidden = true;
  setStatus("Find the pairs");
  render();
}

function setStatus(text, tone = "") {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
}

function updateHud() {
  els.moves.textContent = String(moves);
  els.pairs.textContent = `${matchedPairs}/${SYMBOLS.length}`;
}

function render() {
  els.board.innerHTML = "";
  cards.forEach((symbol, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "memory-card";
    button.dataset.index = String(index);
    button.dataset.symbol = symbol;
    button.setAttribute("aria-label", `Card ${index + 1}, face down`);

    const inner = document.createElement("span");
    inner.className = "memory-card-inner";

    const back = document.createElement("span");
    back.className = "memory-card-face memory-card-back";
    back.textContent = "?";

    const front = document.createElement("span");
    front.className = "memory-card-face memory-card-front";
    front.textContent = symbol;

    inner.append(back, front);
    button.append(inner);
    els.board.append(button);
  });
  updateHud();
}

function flipCard(button) {
  if (lock) return;
  if (button.classList.contains("is-flipped") || button.classList.contains("is-matched")) return;

  startTimer();
  sfx("flip");
  button.classList.add("is-flipped");
  button.setAttribute("aria-label", `Card ${Number(button.dataset.index) + 1}, ${button.dataset.symbol}`);

  if (!firstPick) {
    firstPick = button;
    return;
  }

  secondPick = button;
  moves += 1;
  updateHud();
  resolvePair();
}

function resolvePair() {
  lock = true;
  const isMatch = firstPick.dataset.symbol === secondPick.dataset.symbol;

  if (isMatch) {
    sfx("match");
    firstPick.classList.add("is-matched");
    secondPick.classList.add("is-matched");
    matchedPairs += 1;
    updateHud();
    setStatus("Match found", "good");
    firstPick = null;
    secondPick = null;
    lock = false;

    if (matchedPairs === SYMBOLS.length) {
      win();
    }
    return;
  }

  setStatus("Not a match");
  sfx("error");
  flipBackId = window.setTimeout(() => {
    flipBackId = 0;
    if (!firstPick || !secondPick) return;
    firstPick.classList.remove("is-flipped");
    secondPick.classList.remove("is-flipped");
    firstPick.setAttribute("aria-label", `Card ${Number(firstPick.dataset.index) + 1}, face down`);
    secondPick.setAttribute("aria-label", `Card ${Number(secondPick.dataset.index) + 1}, face down`);
    firstPick = null;
    secondPick = null;
    lock = false;
  }, 800);
}

function win() {
  stopTimer();
  sfx("win");
  const best = loadBest();
  const isBest = !best || moves < best.moves || (moves === best.moves && seconds < best.time);
  let text = `Finished in ${moves} moves and ${formatTime(seconds)}.`;
  if (isBest) {
    localStorage.setItem(BEST_KEY, JSON.stringify({ moves, time: seconds }));
    loadBest();
    text += " New best!";
  }
  els.overlayTitle.textContent = "You matched them all!";
  els.overlayText.textContent = text;
  els.overlay.hidden = false;
  setStatus("Complete", "good");
}

els.board.addEventListener("click", (event) => {
  const card = event.target.closest(".memory-card");
  if (card) flipCard(card);
});

els.restart.addEventListener("click", reset);
els.overlayRestart.addEventListener("click", reset);

loadBest();
reset();
