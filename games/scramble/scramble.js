const WORDS = [
  "apple", "brave", "candy", "dream", "eagle", "flame", "grape", "house",
  "ivory", "joker", "kayak", "lemon", "music", "night", "ocean", "piano",
  "quiet", "river", "sugar", "tiger", "unity", "vivid", "water", "youth",
  "zebra", "amber", "bloom", "cloud", "dance", "earth", "frost", "ghost",
  "honey", "input", "juice", "kneel", "light", "mango", "noble", "olive",
  "pearl", "quilt", "robin", "storm", "toast", "urban", "vocal", "whale",
  "orbit", "pixel", "quest", "spark", "torch", "glide", "charm", "blend",
  "crisp", "dwarf", "elbow", "fable", "globe", "hatch", "index", "jelly",
];

const GAME_SECONDS = 60;
const STORAGE_KEY = "gameitall-scramble-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  word: document.querySelector("[data-word]"),
  form: document.querySelector("[data-form]"),
  input: document.querySelector("[data-input]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  streak: document.querySelector("[data-streak]"),
  solved: document.querySelector("[data-solved]"),
  time: document.querySelector("[data-time]"),
  status: document.querySelector("[data-status]"),
  shuffle: document.querySelector("[data-shuffle]"),
  hint: document.querySelector("[data-hint]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  pause: document.querySelector("[data-pause]"),
};

let current = "";
let scrambled = "";
let revealed = 0;
let score = 0;
let best = Number(localStorage.getItem(STORAGE_KEY) || 0);
let streak = 0;
let solved = 0;
let timeLeft = GAME_SECONDS;
let running = false;
let paused = false;
let countdownId = 0;
let remainingMs = GAME_SECONDS * 1000; // frozen countdown while paused
let deadline = 0; // wall-clock end of the round while running
let usedIndexes = new Set();

function setStatus(text, tone = "") {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.score.textContent = String(score);
  els.best.textContent = String(best);
  els.streak.textContent = String(streak);
  els.solved.textContent = String(solved);
  els.time.textContent = String(Math.max(timeLeft, 0));
}

function shuffleLetters(word) {
  const letters = word.split("");
  for (let i = letters.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const result = letters.join("");
  return result === word ? shuffleLetters(word) : result;
}

function pickWord() {
  if (usedIndexes.size >= WORDS.length) usedIndexes.clear();
  let index;
  do {
    index = Math.floor(Math.random() * WORDS.length);
  } while (usedIndexes.has(index));
  usedIndexes.add(index);
  return WORDS[index];
}

function nextWord() {
  current = pickWord();
  scrambled = shuffleLetters(current);
  revealed = 0;
  els.input.value = "";
  els.input.disabled = !running;
  renderWord();
}

function renderWord() {
  els.word.innerHTML = "";
  for (let i = 0; i < scrambled.length; i += 1) {
    const tile = document.createElement("span");
    tile.className = "scramble-letter";
    tile.textContent = scrambled[i].toUpperCase();
    if (i < revealed) tile.classList.add("is-hint");
    els.word.append(tile);
  }
}

function countdownTick() {
  remainingMs = Math.max(0, deadline - Date.now());
  const seconds = Math.ceil(remainingMs / 1000);
  if (seconds !== timeLeft) {
    timeLeft = seconds;
    updateHud();
    if (timeLeft > 0 && timeLeft <= 10) sfx("tick");
  }
  if (remainingMs <= 0) end();
}

function start() {
  score = 0;
  streak = 0;
  solved = 0;
  timeLeft = GAME_SECONDS;
  remainingMs = GAME_SECONDS * 1000;
  running = true;
  paused = false;
  usedIndexes.clear();
  els.overlay.hidden = true;
  els.pause.disabled = false;
  els.pause.textContent = "Pause";
  setStatus("Unscramble it", "good");
  updateHud();
  nextWord();
  els.input.focus();

  window.clearInterval(countdownId);
  deadline = Date.now() + remainingMs;
  countdownId = window.setInterval(countdownTick, 200);
}

function pause() {
  if (!running || paused) return;
  paused = true;
  remainingMs = Math.max(0, deadline - Date.now());
  window.clearInterval(countdownId);
  countdownId = 0;
  els.input.disabled = true;
  els.pause.textContent = "Resume";
  els.overlayKicker.textContent = "Paused";
  els.overlayTitle.textContent = "Clock frozen";
  els.overlayText.textContent = "Press Esc, or hit Resume to keep going.";
  els.overlayStart.textContent = "Resume";
  els.overlay.hidden = false;
  setStatus("Paused.");
}

function resume() {
  if (!running || !paused) return;
  paused = false;
  deadline = Date.now() + remainingMs;
  countdownId = window.setInterval(countdownTick, 200);
  els.input.disabled = false;
  els.pause.textContent = "Pause";
  els.overlay.hidden = true;
  setStatus("Unscramble it", "good");
  els.input.focus();
}

function end() {
  running = false;
  paused = false;
  window.clearInterval(countdownId);
  els.input.disabled = true;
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
  els.overlayText.textContent = `You solved ${solved} words. Best is ${best}.`;
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
}

function submit(event) {
  event.preventDefault();
  if (!running || paused) return;

  const guess = els.input.value.trim().toLowerCase();
  if (!guess) return;

  if (guess === current) {
    const base = current.length * 5;
    const bonus = streak * 2;
    score += base + bonus;
    streak += 1;
    solved += 1;
    setStatus(`Correct! +${base + bonus}`, "good");
    sfx("hit");
    updateHud();
    nextWord();
  } else {
    streak = 0;
    setStatus("Not quite — try again");
    sfx("error");
    updateHud();
    els.input.value = "";
    els.form.classList.remove("is-shake");
    // Force reflow so the shake animation can replay.
    void els.form.offsetWidth;
    els.form.classList.add("is-shake");
  }
  els.input.focus();
}

function giveHint() {
  if (!running || paused) return;
  if (revealed >= current.length - 1) return;
  revealed += 1;
  score = Math.max(0, score - 3);
  setStatus(`Hint: starts with "${current.slice(0, revealed).toUpperCase()}" (-3)`);
  sfx("click");
  updateHud();
  renderWord();
}

function reshuffle() {
  if (!running || paused) return;
  scrambled = shuffleLetters(current);
  revealed = 0;
  renderWord();
  setStatus("Letters reshuffled");
  sfx("flip");
}

els.form.addEventListener("submit", submit);
els.shuffle.addEventListener("click", reshuffle);
els.hint.addEventListener("click", giveHint);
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
  // Esc always pauses; P only when not typing, so words containing "p" are safe.
  const isPauseKey =
    event.key === "Escape" ||
    (event.key.toLowerCase() === "p" && document.activeElement !== els.input);
  if (isPauseKey && running) {
    event.preventDefault();
    if (paused) resume();
    else pause();
  }
});

// Never let the clock run while the player can't see the game.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") pause();
});
window.addEventListener("blur", pause);

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

els.input.disabled = true;
updateHud();
nextWord();
