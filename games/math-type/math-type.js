/* Math Typer — solve arithmetic against the clock. */
const BEST_KEY = "gameitall-math-type-best";
const ROUND_SECONDS = 60;

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  card: document.querySelector("[data-card]"),
  level: document.querySelector("[data-level]"),
  problem: document.querySelector("[data-problem]"),
  form: document.querySelector("[data-form]"),
  input: document.querySelector("[data-input]"),
  score: document.querySelector("[data-score]"),
  time: document.querySelector("[data-time]"),
  streak: document.querySelector("[data-streak]"),
  best: document.querySelector("[data-best]"),
  status: document.querySelector("[data-status]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let running = false;
let score = 0;
let streak = 0;
let solved = 0;
let attempts = 0;
let remaining = ROUND_SECONDS;
let timerId = null;
let lastTick = 0;
let answer = 0;
let level = 0;
let flashId = null;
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

function updateHud() {
  els.score.textContent = String(score);
  els.time.textContent = `${Math.ceil(remaining)}s`;
  els.streak.textContent = String(streak);
}

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function levelForScore(value) {
  return Math.min(4, Math.floor(value / 120));
}

function makeProblem() {
  const lv = levelForScore(score);
  const roll = Math.random();
  let a;
  let b;
  let text;
  let result;
  let base;
  if (roll < 0.3) {
    const span = [[2, 15], [5, 40], [10, 90], [20, 200], [50, 450]][lv];
    a = randInt(span[0], span[1]);
    b = randInt(span[0], span[1]);
    text = `${a} + ${b} = ?`;
    result = a + b;
    base = 10;
  } else if (roll < 0.55) {
    const span = [[2, 15], [5, 40], [10, 90], [20, 200], [50, 450]][lv];
    a = randInt(span[0], span[1]);
    b = randInt(span[0], span[1]);
    if (b > a) [a, b] = [b, a];
    text = `${a} − ${b} = ?`;
    result = a - b;
    base = 10;
  } else if (roll < 0.85) {
    const ranges = [[[2, 5], [2, 5]], [[2, 9], [2, 9]], [[3, 12], [2, 9]], [[4, 15], [3, 12]], [[6, 25], [3, 15]]][lv];
    a = randInt(ranges[0][0], ranges[0][1]);
    b = randInt(ranges[1][0], ranges[1][1]);
    text = `${a} × ${b} = ?`;
    result = a * b;
    base = 15;
  } else {
    const ranges = [[[2, 5], [2, 5]], [[2, 9], [2, 9]], [[3, 9], [3, 12]], [[3, 12], [3, 12]], [[4, 15], [4, 15]]][lv];
    b = randInt(ranges[0][0], ranges[0][1]);
    const quotient = randInt(ranges[1][0], ranges[1][1]);
    a = b * quotient;
    text = `${a} ÷ ${b} = ?`;
    result = quotient;
    base = 20;
  }
  answer = result;
  level = lv;
  els.problem.textContent = text;
  els.level.textContent = `Level ${lv + 1}`;
}

function flashCard(className) {
  els.card.classList.remove("is-correct", "is-wrong");
  void els.card.offsetWidth;
  els.card.classList.add(className);
  if (flashId) window.clearTimeout(flashId);
  flashId = window.setTimeout(() => els.card.classList.remove(className), 320);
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
  solved = 0;
  attempts = 0;
  remaining = ROUND_SECONDS;
  running = true;
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Play again";
  els.input.disabled = false;
  els.input.value = "";
  makeProblem();
  updateHud();
  setStatus("Solve as many as you can!", "good");
  startTimer();
  els.input.focus();
  sfx("click");
}

function finish() {
  running = false;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  els.input.disabled = true;
  const accuracy = attempts > 0 ? Math.round((solved / attempts) * 100) : 0;
  const isBest = score > best;
  if (isBest) {
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  sfx(isBest ? "win" : "lose");
  els.overlayKicker.textContent = "Round over";
  els.overlayTitle.textContent = isBest ? "New best score!" : "Time is up";
  els.overlayText.textContent =
    `Score ${score} · ${solved} solved · ${accuracy}% first-try accuracy · reached level ${level + 1}.` +
    (best > 0 ? ` Best: ${best}.` : "");
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${score}!` : `Round over at ${score}.`, isBest ? "good" : "alert");
  updateHud();
}

function submitAnswer() {
  if (!running) return;
  const raw = els.input.value.trim();
  if (raw === "") return;
  const value = Number(raw);
  attempts += 1;
  if (Number.isFinite(value) && value === answer) {
    streak += 1;
    solved += 1;
    const base = 10 + level * 5 + (els.problem.textContent.includes("×") ? 5 : 0) + (els.problem.textContent.includes("÷") ? 10 : 0);
    const gained = Math.round(base * (1 + Math.min(streak, 10) * 0.1));
    const beforeLevel = level;
    score += gained;
    sfx("score");
    flashCard("is-correct");
    makeProblem();
    if (level > beforeLevel) setStatus(`Level up! +${gained} points.`, "good");
    else setStatus(`Correct! +${gained}${streak > 1 ? ` (streak ${streak})` : ""}.`, "good");
  } else {
    streak = 0;
    sfx("error");
    flashCard("is-wrong");
    setStatus("Not quite — try again.", "alert");
  }
  els.input.value = "";
  updateHud();
  els.input.focus();
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitAnswer();
});

els.input.addEventListener("input", () => {
  const cleaned = els.input.value.replace(/[^0-9]/g, "").slice(0, 6);
  if (cleaned !== els.input.value) els.input.value = cleaned;
});

els.reset.addEventListener("click", start);
els.overlayStart.addEventListener("click", start);

window.addEventListener("keydown", (event) => {
  if (!els.overlay.hidden && event.key === "Enter") {
    event.preventDefault();
    start();
  }
});

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

loadBestHud();
updateHud();
els.overlayKicker.textContent = "Math Typer";
els.overlayTitle.textContent = "Quick math, fast fingers";
els.overlayText.textContent = `Solve problems for ${ROUND_SECONDS} seconds. Type the answer and press Enter — streaks multiply your points and the math gets harder as you score.`;
els.overlay.hidden = false;
setStatus("Press Start to begin.");