const GAME_SECONDS = 30;
const HOLES = 9;
const STORAGE_KEY = "gameitall-reflex-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  combo: document.querySelector("[data-combo]"),
  time: document.querySelector("[data-time]"),
  status: document.querySelector("[data-status]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  pause: document.querySelector("[data-pause]"),
};

let score = 0;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);
let combo = 0;
let timeLeft = GAME_SECONDS;
let running = false;
let paused = false;
let countdownId = 0;
let spawnId = 0;
let activeTargets = new Map();
let remainingMs = GAME_SECONDS * 1000; // frozen round clock while paused
let deadline = 0; // wall-clock end of the round while running
let spawnDelayMs = 0; // delay of the pending spawn timeout
let spawnScheduledAt = 0; // when that timeout was scheduled
let spawnRemainingMs = 0; // frozen pending spawn delay while paused
let lastPointerHitAt = -Infinity; // suppress compat click after pointerdown

function setStatus(text, tone = "") {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function comboMultiplier() {
  return 1 + Math.floor(combo / 3);
}

function updateHud() {
  els.score.textContent = String(score);
  els.best.textContent = String(best);
  els.combo.textContent = `x${comboMultiplier()}`;
  els.time.textContent = String(Math.max(timeLeft, 0));
}

function buildBoard() {
  els.board.innerHTML = "";
  for (let i = 0; i < HOLES; i += 1) {
    const hole = document.createElement("button");
    hole.type = "button";
    hole.className = "reflex-hole";
    hole.dataset.hole = String(i);
    hole.setAttribute("aria-label", `Hole ${i + 1}, key ${i + 1}`);

    const target = document.createElement("span");
    target.className = "reflex-target";
    target.setAttribute("aria-hidden", "true");

    hole.append(target);
    els.board.append(hole);
  }
}

function spawnDelay() {
  // Speeds up as the round progresses.
  const progress = 1 - timeLeft / GAME_SECONDS;
  return Math.max(360, 820 - progress * 420);
}

function targetLifetime() {
  const progress = 1 - timeLeft / GAME_SECONDS;
  return Math.max(620, 1250 - progress * 520);
}

function spawnTarget() {
  if (!running || paused) return;

  const holes = Array.from(els.board.querySelectorAll(".reflex-hole")).filter(
    (hole) => !activeTargets.has(Number(hole.dataset.hole))
  );

  if (holes.length > 0) {
    const hole = holes[Math.floor(Math.random() * holes.length)];
    const index = Number(hole.dataset.hole);
    const isBomb = Math.random() < 0.22;
    const target = hole.querySelector(".reflex-target");

    hole.classList.add("is-up");
    hole.classList.toggle("is-bomb", isBomb);
    target.textContent = isBomb ? "💣" : "";

    const lifeMs = targetLifetime();
    const life = window.setTimeout(() => expireTarget(index, isBomb), lifeMs);
    activeTargets.set(index, { life, isBomb, bornAt: Date.now(), lifeMs, remainingMs: lifeMs });
  }

  spawnDelayMs = spawnDelay();
  spawnScheduledAt = Date.now();
  spawnId = window.setTimeout(spawnTarget, spawnDelayMs);
}

function expireTarget(index, isBomb) {
  const entry = activeTargets.get(index);
  if (!entry) return;
  clearTarget(index);

  // Letting a good target escape breaks the combo.
  if (!isBomb && combo > 0) {
    combo = 0;
    setStatus("Missed it — combo reset");
    updateHud();
  }
}

function clearTarget(index) {
  const entry = activeTargets.get(index);
  if (entry) window.clearTimeout(entry.life);
  activeTargets.delete(index);

  const hole = els.board.querySelector(`[data-hole="${index}"]`);
  if (hole) {
    hole.classList.remove("is-up", "is-bomb", "is-hit");
  }
}

function hitHole(index) {
  if (!running || paused) return;
  const entry = activeTargets.get(index);
  if (!entry) return;

  const hole = els.board.querySelector(`[data-hole="${index}"]`);
  clearTarget(index);
  if (hole) hole.classList.add("is-hit");

  if (entry.isBomb) {
    score = Math.max(0, score - 15);
    combo = 0;
    setStatus("Bomb! -15", "alert");
    sfx("pop");
  } else {
    combo += 1;
    const points = 10 * comboMultiplier();
    score += points;
    setStatus(`+${points}${comboMultiplier() > 1 ? ` (x${comboMultiplier()})` : ""}`, "good");
    sfx(combo % 3 === 0 ? "score" : "hit");
  }

  updateHud();
}

function countdownTick() {
  remainingMs = Math.max(0, deadline - Date.now());
  const seconds = Math.ceil(remainingMs / 1000);
  if (seconds !== timeLeft) {
    timeLeft = seconds;
    updateHud();
    if (timeLeft > 0 && timeLeft <= 5) sfx("tick");
  }
  if (remainingMs <= 0) end();
}

function start() {
  score = 0;
  combo = 0;
  timeLeft = GAME_SECONDS;
  remainingMs = GAME_SECONDS * 1000;
  running = true;
  paused = false;
  activeTargets.forEach((_, index) => clearTarget(index));
  els.overlay.hidden = true;
  els.pause.disabled = false;
  els.pause.textContent = "Pause";
  setStatus("Go!", "good");
  updateHud();

  window.clearInterval(countdownId);
  deadline = Date.now() + remainingMs;
  countdownId = window.setInterval(countdownTick, 200);

  window.clearTimeout(spawnId);
  spawnTarget();
}

function pause() {
  if (!running || paused) return;
  paused = true;
  const now = Date.now();

  // Freeze the round clock and every pending timeout with its remaining ms.
  remainingMs = Math.max(0, deadline - now);
  window.clearInterval(countdownId);
  countdownId = 0;
  window.clearTimeout(spawnId);
  spawnId = 0;
  spawnRemainingMs = Math.max(0, spawnDelayMs - (now - spawnScheduledAt));
  activeTargets.forEach((entry) => {
    window.clearTimeout(entry.life);
    entry.remainingMs = Math.max(0, entry.lifeMs - (now - entry.bornAt));
  });

  els.pause.textContent = "Resume";
  els.overlayKicker.textContent = "Paused";
  els.overlayTitle.textContent = "Clock frozen";
  els.overlayText.textContent = "Press Esc or P, or hit Resume to keep going.";
  els.overlayStart.textContent = "Resume";
  els.overlay.hidden = false;
  setStatus("Paused.");
}

function resume() {
  if (!running || !paused) return;
  paused = false;
  const now = Date.now();

  deadline = now + remainingMs;
  countdownId = window.setInterval(countdownTick, 200);
  spawnDelayMs = spawnRemainingMs;
  spawnScheduledAt = now;
  spawnId = window.setTimeout(spawnTarget, spawnRemainingMs);
  activeTargets.forEach((entry, index) => {
    entry.bornAt = now;
    entry.lifeMs = entry.remainingMs;
    entry.life = window.setTimeout(() => expireTarget(index, entry.isBomb), entry.remainingMs);
  });

  els.pause.textContent = "Pause";
  els.overlay.hidden = true;
  setStatus("Go!", "good");
}

function end() {
  running = false;
  paused = false;
  window.clearInterval(countdownId);
  window.clearTimeout(spawnId);
  activeTargets.forEach((_, index) => clearTarget(index));
  els.pause.disabled = true;
  els.pause.textContent = "Pause";
  sfx(score > 0 ? "score" : "lose");

  if (score > best) {
    best = score;
    localStorage.setItem(STORAGE_KEY, String(best));
  }
  updateHud();
  setStatus("Time's up", "alert");

  els.overlayKicker.textContent = "Round over";
  els.overlayTitle.textContent = `Score ${score}`;
  els.overlayText.textContent = `Best is ${best}. Tap start to run it back.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
}

// pointerdown fires before click — fairer for reaction time. preventDefault
// suppresses the compat mouse events; the timestamp guard also covers browsers
// that still deliver a click, while keyboard Enter/Space clicks pass through.
els.board.addEventListener("pointerdown", (event) => {
  const hole = event.target.closest(".reflex-hole");
  if (!hole) return;
  event.preventDefault();
  lastPointerHitAt = performance.now();
  hitHole(Number(hole.dataset.hole));
});

els.board.addEventListener("click", (event) => {
  if (performance.now() - lastPointerHitAt < 500) return;
  const hole = event.target.closest(".reflex-hole");
  if (hole) hitHole(Number(hole.dataset.hole));
});

els.restart.addEventListener("click", start);
els.overlayStart.addEventListener("click", () => {
  if (paused) resume();
  else start();
});
els.pause.addEventListener("click", () => {
  if (paused) resume();
  else pause();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key.toLowerCase() === "p") {
    if (running) {
      event.preventDefault();
      if (paused) resume();
      else pause();
    }
    return;
  }
  if (!running || paused) return;
  if (/^[1-9]$/.test(event.key)) hitHole(Number(event.key) - 1);
});

// Never let targets spawn or the clock run while the player can't see the game.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") pause();
});
window.addEventListener("blur", pause);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildBoard();
updateHud();
