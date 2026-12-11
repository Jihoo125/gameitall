const BEST_KEY = "gameitall-word-search-best";
const SIZE = 12;
const WORD_COUNT = 8;

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const THEMES = {
  Animals: ["ELEPHANT", "GIRAFFE", "DOLPHIN", "PENGUIN", "LEOPARD", "CHEETAH", "RABBIT", "TURTLE", "MONKEY", "BADGER", "FALCON", "IGUANA", "JAGUAR", "KOALA", "ZEBRA", "OTTER", "PANDA", "CAMEL", "BISON", "LEMUR"],
  Space: ["PLANET", "GALAXY", "COMET", "NEBULA", "ORBIT", "ROCKET", "METEOR", "SATURN", "JUPITER", "MERCURY", "ECLIPSE", "GRAVITY", "COSMOS", "ASTEROID", "TELESCOPE", "LUNAR", "SOLAR", "VENUS", "MARS", "STAR"],
  Food: ["PIZZA", "BURGER", "NOODLE", "CHEESE", "BANANA", "COOKIE", "MUFFIN", "WAFFLE", "PANCAKE", "SANDWICH", "AVOCADO", "TOMATO", "CARROT", "GARLIC", "PEPPER", "YOGURT", "HONEY", "MANGO", "PEACH", "GRAPE"],
  Ocean: ["CORAL", "WHALE", "SHARK", "OCTOPUS", "SEAHORSE", "LOBSTER", "STARFISH", "JELLYFISH", "SEAWEED", "LAGOON", "TIDE", "WAVE", "REEF", "ANCHOR", "SAILOR", "HARBOR", "CURRENT", "TRENCH", "PEARL", "SQUID"],
  Music: ["GUITAR", "VIOLIN", "TRUMPET", "PIANO", "DRUMS", "FLUTE", "MELODY", "HARMONY", "RHYTHM", "TEMPO", "CHORUS", "CONCERT", "LYRICS", "BANJO", "CELLO", "ORGAN", "SOPRANO", "OCTAVE", "BALLAD", "ANTHEM"],
};

const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const els = {
  board: document.querySelector("[data-board]"),
  words: document.querySelector("[data-words]"),
  status: document.querySelector("[data-status]"),
  found: document.querySelector("[data-found]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let grid = [];
let placements = [];
let themeName = "";
let foundWords = new Set();
let cellEls = [];
let wordEls = new Map();
let anchor = -1;
let dragging = false;
let pendingClick = false;
let preview = [];
let seconds = 0;
let timerId = null;
let started = false;
let won = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function randInt(max) { return Math.floor(Math.random() * max); }

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    els.best.textContent = raw ? `${raw}s` : "—";
    return raw ? Number(raw) : Infinity;
  } catch {
    els.best.textContent = "—";
    return Infinity;
  }
}

function updateHud() {
  els.found.textContent = `${foundWords.size}/${WORD_COUNT}`;
  els.time.textContent = `${seconds}s`;
}

function tryPlaceWord(word, letters) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const [dr, dc] = DIRS[randInt(DIRS.length)];
    const len = word.length;
    const rMin = dr === 1 ? 0 : dr === -1 ? len - 1 : 0;
    const rMax = dr === 1 ? SIZE - len : dr === -1 ? SIZE - 1 : SIZE - 1;
    const cMin = dc === 1 ? 0 : dc === -1 ? len - 1 : 0;
    const cMax = dc === 1 ? SIZE - len : dc === -1 ? SIZE - 1 : SIZE - 1;
    if (rMax < rMin || cMax < cMin) continue;
    const r0 = rMin + randInt(rMax - rMin + 1);
    const c0 = cMin + randInt(cMax - cMin + 1);
    const cells = [];
    let fits = true;
    for (let k = 0; k < len; k += 1) {
      const index = (r0 + dr * k) * SIZE + (c0 + dc * k);
      const existing = letters[index];
      if (existing && existing !== word[k]) { fits = false; break; }
      cells.push(index);
    }
    if (!fits) continue;
    cells.forEach((index, k) => { letters[index] = word[k]; });
    return cells;
  }
  return null;
}

function generate() {
  const names = Object.keys(THEMES);
  for (let round = 0; round < 80; round += 1) {
    themeName = names[randInt(names.length)];
    const words = shuffleArray(THEMES[themeName].slice()).slice(0, WORD_COUNT);
    const letters = Array(SIZE * SIZE).fill("");
    const placed = [];
    let ok = true;
    for (const word of words) {
      const cells = tryPlaceWord(word, letters);
      if (!cells) { ok = false; break; }
      placed.push({ word, cells });
    }
    if (!ok) continue;
    for (let i = 0; i < letters.length; i += 1) {
      if (!letters[i]) letters[i] = LETTERS[randInt(LETTERS.length)];
    }
    grid = letters;
    placements = placed;
    return;
  }
  // Extremely unlikely fallback: shorter words always fit.
  themeName = "Animals";
  const letters = Array(SIZE * SIZE).fill("");
  placements = [];
  for (const word of ["KOALA", "ZEBRA", "OTTER", "PANDA", "CAMEL", "BISON", "LEMUR", "TURTLE"]) {
    const cells = tryPlaceWord(word, letters);
    if (cells) placements.push({ word, cells });
  }
  for (let i = 0; i < letters.length; i += 1) {
    if (!letters[i]) letters[i] = LETTERS[randInt(LETTERS.length)];
  }
  grid = letters;
}

function buildBoard() {
  els.board.innerHTML = "";
  cellEls = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "word-search-cell";
    cell.dataset.index = String(i);
    cell.textContent = grid[i];
    cell.setAttribute("aria-label", `Row ${Math.floor(i / SIZE) + 1} column ${(i % SIZE) + 1}: ${grid[i]}`);
    cell.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        tapCell(i);
      }
    });
    els.board.appendChild(cell);
    cellEls.push(cell);
  }
}

function buildWordList() {
  els.words.innerHTML = "";
  wordEls = new Map();
  for (const { word } of placements) {
    const li = document.createElement("li");
    li.textContent = word;
    els.words.appendChild(li);
    wordEls.set(word, li);
  }
}

function lineBetween(a, b) {
  if (a < 0 || b < 0) return null;
  const r1 = Math.floor(a / SIZE); const c1 = a % SIZE;
  const r2 = Math.floor(b / SIZE); const c2 = b % SIZE;
  const dr = r2 - r1; const dc = c2 - c1;
  if (dr === 0 && dc === 0) return [a];
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const sr = Math.sign(dr); const sc = Math.sign(dc);
  const cells = [];
  for (let k = 0; k <= steps; k += 1) {
    cells.push((r1 + sr * k) * SIZE + (c1 + sc * k));
  }
  return cells;
}

function paintPreview() {
  cellEls.forEach((el, i) => {
    el.classList.toggle("is-selecting", preview.includes(i));
  });
}

function clearSelection() {
  anchor = -1;
  preview = [];
  pendingClick = false;
  dragging = false;
  paintPreview();
}

function flashError(cells) {
  cells.forEach((i) => cellEls[i].classList.add("is-error"));
  window.setTimeout(() => {
    cells.forEach((i) => cellEls[i].classList.remove("is-error"));
  }, 420);
}

function commitSelection(cells) {
  if (won || cells.length < 2) return;
  const text = cells.map((i) => grid[i]).join("");
  const reversed = text.split("").reverse().join("");
  const match = placements.find(({ word, cells: path }) => {
    if (foundWords.has(word)) return false;
    if (word !== text && word !== reversed) return false;
    if (path.length !== cells.length) return false;
    return path.every((index, k) => index === cells[k]) ||
      path.every((index, k) => index === cells[cells.length - 1 - k]);
  });
  if (!match) {
    sfx("error");
    flashError(cells);
    setStatus("Not one of the hidden words — try another line.", "alert");
    return;
  }
  foundWords.add(match.word);
  match.cells.forEach((i) => cellEls[i].classList.add("is-found"));
  const li = wordEls.get(match.word);
  if (li) li.classList.add("is-found");
  sfx("match");
  updateHud();
  setStatus(`Found ${match.word}! ${WORD_COUNT - foundWords.size} to go.`, "good");
  if (foundWords.size === placements.length) win();
}

function tapCell(i) {
  if (won) return;
  ensureStarted();
  if (pendingClick && anchor >= 0) {
    if (i === anchor) {
      clearSelection();
      return;
    }
    const line = lineBetween(anchor, i);
    if (line) commitSelection(line);
    else {
      sfx("error");
      setStatus("Selections must be a straight line.", "alert");
    }
    clearSelection();
    return;
  }
  anchor = i;
  preview = [i];
  pendingClick = true;
  paintPreview();
  sfx("click");
}

function cellFromPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const cell = el && el.closest ? el.closest(".word-search-cell") : null;
  return cell ? Number(cell.dataset.index) : -1;
}

els.board.addEventListener("pointerdown", (event) => {
  const cell = event.target.closest(".word-search-cell");
  if (!cell || won) return;
  event.preventDefault();
  const i = Number(cell.dataset.index);
  if (pendingClick && anchor >= 0 && i !== anchor) {
    const line = lineBetween(anchor, i);
    if (line) commitSelection(line);
    else {
      sfx("error");
      setStatus("Selections must be a straight line.", "alert");
    }
    clearSelection();
    return;
  }
  ensureStarted();
  anchor = i;
  dragging = true;
  pendingClick = false;
  preview = [i];
  paintPreview();
  sfx("click");
});

els.board.addEventListener("pointermove", (event) => {
  if (!dragging || anchor < 0) return;
  const i = cellFromPoint(event.clientX, event.clientY);
  if (i < 0) return;
  const line = lineBetween(anchor, i);
  if (line) {
    preview = line;
    paintPreview();
  }
});

window.addEventListener("pointerup", () => {
  if (!dragging) return;
  dragging = false;
  if (preview.length > 1) {
    commitSelection(preview.slice());
    clearSelection();
  } else {
    pendingClick = true;
  }
});

window.addEventListener("pointercancel", () => {
  if (dragging) clearSelection();
});

function ensureStarted() {
  if (started || won) return;
  started = true;
  timerId = window.setInterval(() => {
    seconds += 1;
    updateHud();
  }, 1000);
}

function stopTimer() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
}

function win() {
  won = true;
  stopTimer();
  sfx("win");
  let record = false;
  try {
    const best = loadBest();
    if (seconds < best) {
      localStorage.setItem(BEST_KEY, String(seconds));
      record = true;
    }
  } catch {
    /* storage unavailable */
  }
  loadBest();
  els.overlayKicker.textContent = `${themeName} theme cleared`;
  els.overlayTitle.textContent = "All words found!";
  els.overlayText.textContent = record
    ? `You found all ${placements.length} words in ${seconds}s — a new best!`
    : `You found all ${placements.length} words in ${seconds}s.`;
  els.overlay.hidden = false;
  setStatus("Puzzle complete!", "good");
}

function newRound() {
  stopTimer();
  seconds = 0;
  started = false;
  won = false;
  foundWords = new Set();
  clearSelection();
  generate();
  buildBoard();
  buildWordList();
  els.overlay.hidden = true;
  updateHud();
  setStatus(`Theme: ${themeName}. Find all ${placements.length} words.`);
}

els.reset.addEventListener("click", newRound);
els.overlayStart.addEventListener("click", newRound);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

loadBest();
newRound();