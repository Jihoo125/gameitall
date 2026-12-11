/* Odd One Out — spot the single different symbol against a 45s clock. */
const BEST_KEY = "gameitall-odd-one-out-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const ROUND_SECONDS = 45;
const TIME_BONUS = 2;
const WRONG_PENALTY = 3;

/* Curated confusable pairs: [majority, odd]. Tiers get subtler as levels rise. */
const EASY_PAIRS = [
  ["🟢", "🟩"], ["😊", "😄"], ["O", "Q"], ["★", "✦"],
  ["◆", "◈"], ["🔵", "🟦"], ["♠", "♤"], ["🌝", "🌕"],
];
const MEDIUM_PAIRS = [
  ["0", "O"], ["●", "⬤"], ["5", "S"], ["8", "B"],
  ["Z", "2"], ["g", "q"], ["b", "d"], ["🟡", "🟨"],
  ["😺", "😸"], ["□", "▫"], ["♥", "♡"], ["🟥", "🔴"],
];
const HARD_PAIRS = [
  ["l", "I"], ["rn", "m"], ["•", "·"], ["-", "–"],
  ["o", "ο"], ["x", "×"], ["1", "l"], ["n", "u"],
  ["~", "∼"], ["c", "¢"], ["t", "†"], ["=", "≡"],
];
const SHADE_HUES = [150, 210, 340, 40, 270, 180];

const els = {
  status: document.querySelector("[data-status]"),
  level: document.querySelector("[data-level]"),
  score: document.querySelector("[data-score]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  board: document.querySelector("[data-board]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

let level = 1;
let score = 0;
let timeLeft = ROUND_SECONDS;
let oddIndex = -1;
let locked = false;
let over = false;
let clockId = null;
let roundTimer = null;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  try { return Number(localStorage.getItem(BEST_KEY) || "0"); } catch { return 0; }
}

function saveBest(value) {
  try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage unavailable */ }
}

function gridSize() {
  return Math.min(6, 3 + Math.floor((level - 1) / 2));
}

function pickPair() {
  const pool = level <= 2 ? EASY_PAIRS : level <= 4 ? MEDIUM_PAIRS : HARD_PAIRS;
  const pair = pool[Math.floor(Math.random() * pool.length)];
  return Math.random() < 0.5 ? pair : [pair[1], pair[0]];
}

function updateHud() {
  els.level.textContent = String(level);
  els.score.textContent = String(score);
  els.time.textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
  els.best.textContent = loadBest() > 0 ? String(loadBest()) : "—";
}

function buildRound() {
  const size = gridSize();
  const count = size * size;
  oddIndex = Math.floor(Math.random() * count);
  els.board.style.setProperty("--odd-n", String(size));
  els.board.innerHTML = "";
  els.board.classList.remove("is-locked");
  locked = false;

  /* From level 3, some rounds are shade hunts: same glyph, subtly different color. */
  const shadeRound = level >= 3 && Math.random() < 0.35;
  let baseGlyph;
  let oddGlyph;
  let baseColor = null;
  let oddColor = null;
  if (shadeRound) {
    baseGlyph = "⬤";
    oddGlyph = "⬤";
    const hue = SHADE_HUES[Math.floor(Math.random() * SHADE_HUES.length)];
    const delta = Math.max(2, 8 - level * 0.7);
    const lighter = Math.random() < 0.5;
    baseColor = `hsl(${hue}, 65%, 46%)`;
    oddColor = `hsl(${hue}, 65%, ${lighter ? 46 + delta : 46 - delta}%)`;
  } else {
    [baseGlyph, oddGlyph] = pickPair();
  }

  for (let i = 0; i < count; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "odd-cell";
    const isOdd = i === oddIndex;
    cell.textContent = isOdd ? oddGlyph : baseGlyph;
    if (shadeRound) cell.style.color = isOdd ? oddColor : baseColor;
    cell.setAttribute("aria-label", `Symbol at row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`);
    cell.addEventListener("click", () => tapCell(i, cell));
    els.board.appendChild(cell);
  }
  updateHud();
}

function tapCell(index, cell) {
  if (over || locked) return;
  if (index === oddIndex) {
    locked = true;
    els.board.classList.add("is-locked");
    cell.classList.add("is-right");
    const gained = 10 + (level - 1) * 5;
    score += gained;
    timeLeft += TIME_BONUS;
    level += 1;
    sfx(level >= 6 ? "score" : "pop");
    updateHud();
    setStatus(`Found it! +${gained} points, +${TIME_BONUS}s. Level ${level}.`, "good");
    roundTimer = window.setTimeout(() => {
      roundTimer = null;
      if (!over) buildRound();
    }, 320);
  } else {
    cell.classList.remove("is-wrong");
    void cell.offsetWidth;
    cell.classList.add("is-wrong");
    timeLeft -= WRONG_PENALTY;
    sfx("error");
    updateHud();
    setStatus(`Not that one — −${WRONG_PENALTY}s. Keep looking!`, "alert");
    if (timeLeft <= 0) finish();
  }
}

function finish() {
  if (over) return;
  over = true;
  if (clockId) window.clearInterval(clockId);
  clockId = null;
  if (roundTimer) window.clearTimeout(roundTimer);
  roundTimer = null;
  timeLeft = 0;
  const best = loadBest();
  const isNewBest = score > best;
  if (isNewBest) saveBest(score);
  updateHud();
  sfx(isNewBest ? "win" : "lose");
  els.overlayKicker.textContent = "Time up";
  els.overlayTitle.textContent = `Score: ${score}`;
  els.overlayText.textContent =
    `You reached level ${level}${isNewBest ? " and set a new best!" : ` (best: ${Math.max(best, score)})`}. ` +
    `Sharper eyes, faster clicks — go again?`;
  els.overlay.hidden = false;
  setStatus(`Round over at level ${level}.`, "alert");
}

function newGame() {
  if (clockId) window.clearInterval(clockId);
  if (roundTimer) window.clearTimeout(roundTimer);
  clockId = null;
  roundTimer = null;
  level = 1;
  score = 0;
  timeLeft = ROUND_SECONDS;
  over = false;
  els.overlay.hidden = true;
  buildRound();
  setStatus("Find the odd one out — fast!");
  clockId = window.setInterval(() => {
    if (over) return;
    const before = Math.ceil(timeLeft);
    timeLeft -= 0.1;
    const after = Math.ceil(timeLeft);
    if (after < before && after <= 5 && after > 0) sfx("tick");
    updateHud();
    if (timeLeft <= 0) finish();
  }, 100);
}

els.reset.addEventListener("click", () => { sfx("whoosh"); newGame(); });
els.overlayStart.addEventListener("click", () => { sfx("whoosh"); newGame(); });

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

newGame();