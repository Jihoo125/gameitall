/* Alphabet Rush — type A to Z in order against the clock. */
const BEST_KEY = "gameitall-alpha-rush-best";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  current: document.querySelector("[data-current]"),
  strip: document.querySelector("[data-strip]"),
  time: document.querySelector("[data-time]"),
  letter: document.querySelector("[data-letter]"),
  errors: document.querySelector("[data-errors]"),
  best: document.querySelector("[data-best]"),
  status: document.querySelector("[data-status]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let cells = [];
let index = 0;
let errors = 0;
let running = false;
let started = false;
let startTime = 0;
let elapsed = 0;
let rafId = null;
let errorFlashId = null;
let best = 0;

try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBestHud() {
  els.best.textContent = best > 0 ? `${best.toFixed(2)}s` : "—";
}

function buildStrip() {
  els.strip.innerHTML = "";
  cells = [];
  for (const letter of LETTERS) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "alpha-rush-cell";
    cell.textContent = letter;
    cell.setAttribute("aria-label", `Letter ${letter}`);
    cell.addEventListener("click", () => handleInput(letter));
    els.strip.appendChild(cell);
    cells.push(cell);
  }
}

function renderStrip() {
  cells.forEach((cell, i) => {
    cell.classList.toggle("is-done", i < index);
    cell.classList.toggle("is-current", i === index && running);
    cell.classList.remove("is-error");
  });
}

function updateHud() {
  els.time.textContent = `${elapsed.toFixed(2)}s`;
  els.letter.textContent = index < 26 ? LETTERS[index] : "✓";
  els.errors.textContent = String(errors);
}

function tick(now) {
  if (!running) return;
  if (started) {
    elapsed = (now - startTime) / 1000;
    els.time.textContent = `${elapsed.toFixed(2)}s`;
  }
  rafId = window.requestAnimationFrame(tick);
}

function startClock() {
  started = true;
  startTime = performance.now();
  setStatus("Go! A to Z as fast as you can.");
}

function popTile() {
  els.current.classList.remove("is-pop", "is-shake");
  void els.current.offsetWidth;
  els.current.classList.add("is-pop");
}

function flashError(cellIndex) {
  els.current.classList.remove("is-pop", "is-shake");
  void els.current.offsetWidth;
  els.current.classList.add("is-shake");
  if (cellIndex >= 0 && cells[cellIndex]) {
    cells[cellIndex].classList.add("is-error");
    if (errorFlashId) window.clearTimeout(errorFlashId);
    errorFlashId = window.setTimeout(() => {
      cells.forEach((cell) => cell.classList.remove("is-error"));
    }, 300);
  }
}

function finish() {
  running = false;
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = null;
  elapsed = started ? (performance.now() - startTime) / 1000 : 0;
  const isBest = best === 0 || elapsed < best;
  if (isBest) {
    best = elapsed;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  sfx("win");
  renderStrip();
  updateHud();
  els.overlayKicker.textContent = "Alphabet complete";
  els.overlayTitle.textContent = isBest ? "New best time!" : "A to Z, done!";
  els.overlayText.textContent =
    `Finished in ${elapsed.toFixed(2)}s with ${errors} error${errors === 1 ? "" : "s"}.` +
    (best > 0 ? ` Best: ${best.toFixed(2)}s.` : "");
  els.overlayStart.textContent = "Race again";
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${elapsed.toFixed(2)}s!` : `Done in ${elapsed.toFixed(2)}s.`, "good");
}

function handleInput(letter) {
  if (!running || index >= 26) return;
  if (!started) startClock();
  if (letter === LETTERS[index]) {
    index += 1;
    sfx("tap");
    popTile();
    renderStrip();
    updateHud();
    if (index >= 26) {
      finish();
    } else {
      els.current.textContent = LETTERS[index];
    }
  } else {
    errors += 1;
    sfx("error");
    flashError(LETTERS.indexOf(letter));
    updateHud();
    setStatus(`Wrong key — you need ${LETTERS[index]}.`, "alert");
  }
}

function newRound() {
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = null;
  index = 0;
  errors = 0;
  elapsed = 0;
  started = false;
  running = true;
  els.current.textContent = "A";
  els.current.classList.remove("is-pop", "is-shake");
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Race again";
  renderStrip();
  updateHud();
  setStatus("Press A to start the clock.");
  rafId = window.requestAnimationFrame(tick);
  sfx("click");
}

window.addEventListener("keydown", (event) => {
  if (!els.overlay.hidden) {
    if (event.key === "Enter") {
      event.preventDefault();
      newRound();
    }
    return;
  }
  if (!running || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length !== 1) return;
  const letter = event.key.toUpperCase();
  if (!LETTERS.includes(letter)) return;
  event.preventDefault();
  handleInput(letter);
});

els.reset.addEventListener("click", newRound);
els.overlayStart.addEventListener("click", newRound);

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

buildStrip();
loadBestHud();
updateHud();
els.overlayKicker.textContent = "Alphabet Rush";
els.overlayTitle.textContent = "A to Z, as fast as you can";
els.overlayText.textContent = "Type every letter in order. The clock starts on your first keypress and keeps running through mistakes. Tap the letters on touch screens.";
els.overlay.hidden = false;
setStatus("Press Start, then hit A.");