/* Typing Speed — a timed word-stream typing test. */
const BEST_KEY = "gameitall-typing-test-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const POOL = (
  "the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did does said made where why while much before right too own same tell through great little world life still hand high keep last long let begin seem help talk turn start might show hear play run move live believe hold bring happen write sit stand lose pay meet include continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain suggest raise pass sell require report decide pull"
).split(/\s+/);

const els = {
  words: document.querySelector("[data-words]"),
  input: document.querySelector("[data-input]"),
  time: document.querySelector("[data-time]"),
  wpm: document.querySelector("[data-wpm]"),
  accuracy: document.querySelector("[data-accuracy]"),
  best: document.querySelector("[data-best]"),
  status: document.querySelector("[data-status]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let duration = 60;
let words = [];
let wordEls = [];
let charEls = [];
let wordIndex = 0;
let committedCorrect = 0;
let totalKeys = 0;
let correctKeys = 0;
let prevValue = "";
let running = false;
let started = false;
let startTime = 0;
let timerId = null;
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

function saveBest(value) {
  if (value <= best) return false;
  best = value;
  try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
  loadBestHud();
  return true;
}

function randomWords(count) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(POOL[Math.floor(Math.random() * POOL.length)]);
  }
  return out;
}

function appendWords(list) {
  list.forEach((word) => {
    const wordEl = document.createElement("span");
    wordEl.className = "typing-test-word";
    const chars = [];
    for (const ch of word) {
      const charEl = document.createElement("span");
      charEl.className = "typing-test-char";
      charEl.textContent = ch;
      wordEl.appendChild(charEl);
      chars.push(charEl);
    }
    els.words.appendChild(wordEl);
    words.push(word);
    wordEls.push(wordEl);
    charEls.push(chars);
  });
}

function currentTarget() {
  return words[wordIndex] || "";
}

function matchedChars(typed, target) {
  let matched = 0;
  const limit = Math.min(typed.length, target.length);
  for (let i = 0; i < limit; i += 1) {
    if (typed[i] === target[i]) matched += 1;
  }
  return matched;
}

function scrollToCurrent() {
  const el = wordEls[wordIndex];
  if (!el) return;
  const target = Math.max(0, el.offsetTop - els.words.clientHeight * 0.35);
  els.words.scrollTop = target;
}

function setCurrent() {
  wordEls.forEach((el, i) => el.classList.toggle("is-current", i === wordIndex));
  scrollToCurrent();
}

function renderCurrent() {
  const typed = els.input.value;
  const target = currentTarget();
  const chars = charEls[wordIndex] || [];
  chars.forEach((span, i) => {
    span.classList.remove("is-correct", "is-wrong", "is-caret");
    if (i < typed.length) {
      span.classList.add(typed[i] === target[i] ? "is-correct" : "is-wrong");
    } else if (i === typed.length) {
      span.classList.add("is-caret");
    }
  });
}

function liveStats() {
  const correct = committedCorrect + matchedChars(els.input.value, currentTarget());
  const minutes = started ? Math.max((performance.now() - startTime) / 60000, 1 / 600) : 0;
  const wpm = started ? Math.round(correct / 5 / minutes) : 0;
  const accuracy = totalKeys > 0 ? Math.round((correctKeys / totalKeys) * 100) : 100;
  return { correct, wpm, accuracy };
}

function updateHud() {
  const stats = liveStats();
  els.wpm.textContent = String(stats.wpm);
  els.accuracy.textContent = `${stats.accuracy}%`;
  if (started) {
    const left = Math.max(0, duration - (performance.now() - startTime) / 1000);
    els.time.textContent = `${Math.ceil(left)}s`;
  } else {
    els.time.textContent = `${duration}s`;
  }
}

function countAddedKeys(from, to) {
  const target = currentTarget();
  for (let i = from.length; i < to.length; i += 1) {
    totalKeys += 1;
    if (to[i] === target[i]) correctKeys += 1;
  }
}

function commitWord(typed) {
  const target = currentTarget();
  committedCorrect += matchedChars(typed, target);
  const el = wordEls[wordIndex];
  el.classList.remove("is-current");
  el.classList.add(typed === target ? "is-done" : "is-skipped");
  wordIndex += 1;
  if (wordIndex >= words.length - 12) appendWords(randomWords(30));
  setCurrent();
  renderCurrent();
}

function startClock() {
  started = true;
  startTime = performance.now();
  timerId = window.setInterval(() => {
    if (!running) return;
    updateHud();
    if (performance.now() - startTime >= duration * 1000) finish();
  }, 100);
  setStatus("Go! Keep the rhythm.");
}

function finish() {
  if (!running) return;
  running = false;
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  committedCorrect += matchedChars(els.input.value, currentTarget());
  els.input.value = "";
  els.input.disabled = true;
  const stats = liveStats();
  const incorrect = Math.max(0, totalKeys - correctKeys);
  const isBest = saveBest(stats.wpm);
  sfx(isBest ? "win" : "score");
  els.overlayKicker.textContent = "Test complete";
  els.overlayTitle.textContent = isBest ? "New best speed!" : "Time is up";
  els.overlayText.textContent =
    `${stats.wpm} WPM · ${stats.accuracy}% accuracy · ${stats.correct} correct / ${incorrect} incorrect characters.` +
    (best > 0 ? ` Best: ${best} WPM.` : "");
  els.overlayStart.textContent = "Type again";
  els.overlay.hidden = false;
  setStatus(isBest ? `New best: ${stats.wpm} WPM!` : `Finished at ${stats.wpm} WPM.`, isBest ? "good" : "");
  updateHud();
}

function newRound() {
  if (timerId) window.clearInterval(timerId);
  timerId = null;
  words = [];
  wordEls = [];
  charEls = [];
  els.words.innerHTML = "";
  els.words.scrollTop = 0;
  wordIndex = 0;
  committedCorrect = 0;
  totalKeys = 0;
  correctKeys = 0;
  prevValue = "";
  started = false;
  running = true;
  appendWords(randomWords(60));
  setCurrent();
  renderCurrent();
  els.input.disabled = false;
  els.input.value = "";
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Start typing";
  updateHud();
  setStatus("Start typing — the clock begins on your first key.");
  els.input.focus();
  sfx("click");
}

els.input.addEventListener("input", () => {
  if (!running) { els.input.value = ""; return; }
  if (!started) startClock();
  const value = els.input.value;
  const spaceAt = value.indexOf(" ");
  if (spaceAt !== -1) {
    const typedPart = value.slice(0, spaceAt);
    countAddedKeys(prevValue, typedPart);
    totalKeys += 1;
    if (typedPart === currentTarget()) correctKeys += 1;
    commitWord(typedPart);
    els.input.value = "";
    prevValue = "";
    sfx("tap");
    updateHud();
    return;
  }
  countAddedKeys(prevValue, value);
  prevValue = value;
  renderCurrent();
  updateHud();
});

els.words.addEventListener("click", () => {
  if (running) els.input.focus();
});

document.querySelectorAll("[data-duration]").forEach((button) => {
  button.addEventListener("click", () => {
    duration = Number(button.dataset.duration) || 60;
    document.querySelectorAll("[data-duration]").forEach((b) => {
      b.classList.toggle("is-active", b === button);
    });
    sfx("click");
    newRound();
  });
});

els.reset.addEventListener("click", newRound);
els.overlayStart.addEventListener("click", newRound);

window.addEventListener("keydown", (event) => {
  if (!els.overlay.hidden && event.key === "Enter") {
    event.preventDefault();
    newRound();
    return;
  }
  if (running && document.activeElement !== els.input && event.key.length === 1) {
    els.input.focus();
  }
});

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

loadBestHud();
appendWords(randomWords(60));
setCurrent();
updateHud();
els.overlayKicker.textContent = "Typing Speed";
els.overlayTitle.textContent = "How fast can you type?";
els.overlayText.textContent = `Type the word stream for ${duration} seconds. Space advances to the next word — no going back.`;
els.overlay.hidden = false;
setStatus("Press Start to begin.");