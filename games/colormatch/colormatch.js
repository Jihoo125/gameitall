const GAME_SECONDS = 30;
const BEST_KEY = "gameitall-colormatch-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const COLORS = [
  { name: "RED", css: "#dc2626" },
  { name: "GREEN", css: "#16a34a" },
  { name: "BLUE", css: "#2563eb" },
  { name: "YELLOW", css: "#d97706" },
];

const els = {
  word: document.querySelector("[data-word]"),
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  streak: document.querySelector("[data-streak]"),
  time: document.querySelector("[data-time]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

const answerButtons = Array.from(document.querySelectorAll("[data-answer]"));

let score = 0;
let streak = 0;
let timeLeft = GAME_SECONDS;
let timerId = null;
let currentIsMatch = false;
let playing = false;
let paused = false;
let remainingMs = GAME_SECONDS * 1000; // frozen countdown while paused
let deadline = 0; // wall-clock end of the round while running

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  els.best.textContent = localStorage.getItem(BEST_KEY) || "0";
}

function updateHud() {
  els.score.textContent = String(score);
  els.streak.textContent = String(streak);
  els.time.textContent = `${timeLeft}s`;
}

function nextRound() {
  const wordColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  currentIsMatch = Math.random() < 0.5;
  const inkColor = currentIsMatch
    ? wordColor
    : COLORS.filter((c) => c !== wordColor)[Math.floor(Math.random() * (COLORS.length - 1))];

  els.word.textContent = wordColor.name;
  els.word.style.color = inkColor.css;
  els.word.classList.remove("is-pop");
  void els.word.offsetWidth;
  els.word.classList.add("is-pop");
}

function answer(choice) {
  if (!playing || paused) return;
  const saidMatch = choice === "yes";
  if (saidMatch === currentIsMatch) {
    streak += 1;
    score += 1 + Math.floor(streak / 3);
    setStatus("Correct!", "good");
    sfx("hit");
  } else {
    streak = 0;
    score = Math.max(0, score - 1);
    setStatus("Wrong — look at the ink, not the word.", "alert");
    sfx("error");
  }
  updateHud();
  nextRound();
}

function tick() {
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
  streak = 0;
  timeLeft = GAME_SECONDS;
  remainingMs = GAME_SECONDS * 1000;
  playing = true;
  paused = false;
  els.overlay.hidden = true;
  els.pause.disabled = false;
  els.pause.textContent = "Pause";
  if (timerId) window.clearInterval(timerId);
  deadline = Date.now() + remainingMs;
  timerId = window.setInterval(tick, 200);
  updateHud();
  setStatus("Go! Judge the ink, not the word.");
  nextRound();
}

function pause() {
  if (!playing || paused) return;
  paused = true;
  remainingMs = Math.max(0, deadline - Date.now());
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  els.pause.textContent = "Resume";
  els.overlayKicker.textContent = "Paused";
  els.overlayTitle.textContent = "Clock frozen";
  els.overlayText.textContent = "Press Esc or P, or hit Resume to keep going.";
  els.overlayStart.textContent = "Resume";
  els.overlay.hidden = false;
  setStatus("Paused.");
}

function resume() {
  if (!playing || !paused) return;
  paused = false;
  deadline = Date.now() + remainingMs;
  timerId = window.setInterval(tick, 200);
  els.pause.textContent = "Pause";
  els.overlay.hidden = true;
  setStatus("Go! Judge the ink, not the word.");
}

function end() {
  playing = false;
  paused = false;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  els.pause.disabled = true;
  els.pause.textContent = "Pause";
  sfx(score > 0 ? "score" : "lose");
  const best = Number(localStorage.getItem(BEST_KEY) || "0");
  if (score > best) {
    localStorage.setItem(BEST_KEY, String(score));
    loadBest();
    els.overlayText.textContent = `You scored ${score} points — a new best!`;
  } else {
    els.overlayText.textContent = `You scored ${score} points in ${GAME_SECONDS} seconds.`;
  }
  els.overlayKicker.textContent = "Time's up";
  els.overlayTitle.textContent = "Round over";
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus("Time's up.", "alert");
}

answerButtons.forEach((button) => {
  button.addEventListener("click", () => answer(button.dataset.answer));
});
els.reset.addEventListener("click", start);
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
    if (playing) {
      event.preventDefault();
      if (paused) resume();
      else pause();
    }
    return;
  }
  if (!playing || paused) return;
  if (event.key === "ArrowLeft") answer("yes");
  if (event.key === "ArrowRight") answer("no");
});

// Never let the clock run while the player can't see the game.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") pause();
});
window.addEventListener("blur", pause);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

loadBest();
updateHud();
els.word.textContent = "GREEN";
els.word.style.color = "#dc2626";
els.overlayKicker.textContent = "Color Match";
els.overlayTitle.textContent = "Ink vs. word";
els.overlayText.textContent = "Say whether the word matches the color it is printed in. Arrow keys work too.";
els.overlay.hidden = false;
setStatus("Press Play to start the clock.");
