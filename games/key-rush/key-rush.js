/* Key Rush — press the shown key before the clock runs out. */
const BEST_KEY = "gameitall-key-rush-best";
const ROUND_SECONDS = 45;
const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  key: document.querySelector("[data-key]"),
  score: document.querySelector("[data-score]"),
  time: document.querySelector("[data-time]"),
  combo: document.querySelector("[data-combo]"),
  best: document.querySelector("[data-best]"),
  meter: document.querySelector("[data-meter]"),
  status: document.querySelector("[data-status]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let running = false;
let target = "";
let score = 0;
let streak = 0;
let hits = 0;
let misses = 0;
let remaining = ROUND_SECONDS;
let timerId = null;
let lastTick = 0;
let best = 0;

try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage unavailable */ }

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBestHud() {
  els.best.textContent = best > 0 ? String(best) : "—";
}

function multiplier() {
  return Math.min(5, 1 + Math.floor(streak / 5));
}

function updateHud() {
  els.score.textContent = String(score);
  els.time.textContent = `${Math.ceil(remaining)}s`;
  els.combo.textContent = `${streak} · ×${multiplier()}`;
  els.meter.style.width = `${((streak % 5) / 5) * 100}%`;
}

function nextKey() {
  let pick = target;
  while (pick === target) {
    pick = KEYS[Math.floor(Math.random() * KEYS.length)];
  }
  target = pick;
  els.key.textContent = target;
  els.key.classList.remove("is-shake");
  els.key.classList.remove("is-pop");
  void els.key.offsetWidth; // restart the pop animation
  els.key.classList.add("is-pop");
}

function flashError() {
  els.key.classList.remove("is-pop");
  els.key.classList.remove("is-shake");
  void els.key.offsetWidth;
  els.key.classList.add("is-shake");
}

function startTimer() {
  lastTick = performance.now();
  timerId = window.setInterval(() => {
    if (!running) return;
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (document.hidden) return; // pause the clock in background tabs
    remaining -= dt;
    if (remaining <= 0) {
      remaining = 0;
      updateHud();
      finish();
      return;
    }
    updateHud();
  }, 100);
}

function start() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  score = 0;
  streak = 0;
  hits = 0;
  misses = 0;
  remaining = ROUND_SECONDS;
  running = true;
  target = "";
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Play again";
  nextKey();
  updateHud();
  setStatus("Hit the key!", "good");
  startTimer();
  sfx("click");
}

function finish() {
  running = false;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  const attempts = hits + misses;
  const accuracy = attempts > 0 ? Math.round((hits / attempts) * 100) : 0;
  const isBest = score > best;
  if (isBest) {
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  sfx(isBest ? "win" : "lose");
  els.overlayKicker.textContent = "Round over";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Time!";
  els.overlayText.textContent =
    `Score ${score} · ${hits} keys hit · ${accuracy}% accuracy.` +
    (best > 0 ? ` Best: ${best}.` : "");
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${score}!` : `Round over at ${score}.`, isBest ? "good" : "alert");
  updateHud();
}

function handleKey(key) {
  if (key === target) {
    streak += 1;
    hits += 1;
    const gained = multiplier();
    score += gained;
    sfx(streak > 0 && streak % 5 === 0 ? "score" : "tap");
    if (streak % 5 === 0) setStatus(`Streak ${streak} — multiplier ×${multiplier()}!`, "good");
    nextKey();
    updateHud();
  } else {
    misses += 1;
    streak = 0;
    sfx("error");
    flashError();
    setStatus("Wrong key — combo reset.", "alert");
    updateHud();
  }
}

window.addEventListener("keydown", (event) => {
  if (!els.overlay.hidden) {
    if (event.key === "Enter") {
      event.preventDefault();
      start();
    }
    return;
  }
  if (!running) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length !== 1) return;
  const key = event.key.toUpperCase();
  if (!KEYS.includes(key)) return;
  event.preventDefault();
  handleKey(key);
});

els.reset.addEventListener("click", start);
els.overlayStart.addEventListener("click", start);

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

loadBestHud();
updateHud();
els.overlayKicker.textContent = "Key Rush";
els.overlayTitle.textContent = "Ready for the rush?";
els.overlayText.textContent = `You have ${ROUND_SECONDS} seconds. Every correct key scores points — every 5-hit streak raises the multiplier up to ×5.`;
els.overlay.hidden = false;
setStatus("Press Start, then use your keyboard.");