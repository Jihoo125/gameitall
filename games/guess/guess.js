const BEST_KEY = "gameitall-guess-best";

const els = {
  form: document.querySelector("[data-form]"),
  input: document.querySelector("[data-input]"),
  status: document.querySelector("[data-status]"),
  tries: document.querySelector("[data-tries]"),
  range: document.querySelector("[data-range]"),
  best: document.querySelector("[data-best]"),
  history: document.querySelector("[data-history]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

let secret = 0;
let tries = 0;
let lowBound = 1;
let highBound = 100;
let solved = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  const raw = localStorage.getItem(BEST_KEY);
  els.best.textContent = raw ? `${raw} tries` : "—";
}

function updateHud() {
  els.tries.textContent = String(tries);
  els.range.textContent = `${lowBound} – ${highBound}`;
}

function addHistory(value, verdict) {
  const item = document.createElement("li");
  item.classList.add(`is-${verdict}`);
  const label = verdict === "high" ? "too high" : verdict === "low" ? "too low" : "correct";
  item.innerHTML = `${value} <span>${label}</span>`;
  els.history.prepend(item);
}

function submitGuess(event) {
  event.preventDefault();
  if (solved) return;

  const value = Math.floor(Number(els.input.value));
  if (!Number.isFinite(value) || value < 1 || value > 100) {
    sfx("error");
    setStatus("Enter a whole number from 1 to 100.", "alert");
    els.input.focus();
    return;
  }

  sfx("tap");
  tries += 1;
  els.input.value = "";
  els.input.focus();

  if (value === secret) {
    solved = true;
    sfx("win");
    addHistory(value, "hit");
    updateHud();
    const raw = localStorage.getItem(BEST_KEY);
    const best = raw ? Number(raw) : Infinity;
    if (tries < best) {
      localStorage.setItem(BEST_KEY, String(tries));
      loadBest();
      els.overlayText.textContent = `Found ${secret} in ${tries} ${tries === 1 ? "try" : "tries"} — a new best!`;
    } else {
      els.overlayText.textContent = `Found ${secret} in ${tries} ${tries === 1 ? "try" : "tries"}.`;
    }
    els.overlayKicker.textContent = "Solved";
    els.overlayTitle.textContent = "You found it!";
    els.overlayStart.textContent = "Play again";
    els.overlay.hidden = false;
    setStatus(`Correct — ${secret}!`, "good");
    return;
  }

  if (value < secret) {
    addHistory(value, "low");
    lowBound = Math.max(lowBound, value + 1);
    setStatus("Too low — aim higher.");
  } else {
    addHistory(value, "high");
    highBound = Math.min(highBound, value - 1);
    setStatus("Too high — aim lower.");
  }
  updateHud();
}

function reset() {
  secret = 1 + Math.floor(Math.random() * 100);
  tries = 0;
  lowBound = 1;
  highBound = 100;
  solved = false;
  els.history.innerHTML = "";
  els.overlay.hidden = true;
  els.input.value = "";
  els.input.focus();
  updateHud();
  setStatus("Make your first guess.");
}

els.form.addEventListener("submit", submitGuess);
els.reset.addEventListener("click", reset);
els.overlayStart.addEventListener("click", reset);

loadBest();
reset();
