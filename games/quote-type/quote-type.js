/* Quote Typer — type famous quotes exactly, then meet the author. */
const BEST_KEY = "gameitall-quote-type-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const QUOTES = [
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "Life is what happens when you are busy making other plans.", author: "John Lennon" },
  { text: "In the middle of difficulty lies opportunity.", author: "Albert Einstein" },
  { text: "It does not matter how slowly you go as long as you do not stop.", author: "Confucius" },
  { text: "The journey of a thousand miles begins with one step.", author: "Lao Tzu" },
  { text: "That which does not kill us makes us stronger.", author: "Friedrich Nietzsche" },
  { text: "You miss one hundred percent of the shots you never take.", author: "Wayne Gretzky" },
  { text: "Strive not to be a success, but rather to be of value.", author: "Albert Einstein" },
  { text: "Do what you can, with what you have, where you are.", author: "Theodore Roosevelt" },
  { text: "Everything has beauty, but not everyone can see it.", author: "Confucius" },
  { text: "The future belongs to those who believe in the beauty of their dreams.", author: "Eleanor Roosevelt" },
  { text: "It always seems impossible until it is done.", author: "Nelson Mandela" },
  { text: "Do not watch the clock; do what it does. Keep going.", author: "Sam Levenson" },
  { text: "Keep your face always toward the sunshine and shadows will fall behind you.", author: "Walt Whitman" },
  { text: "Believe you can and you are halfway there.", author: "Theodore Roosevelt" },
  { text: "The only impossible journey is the one you never begin.", author: "Tony Robbins" },
  { text: "Act as if what you do makes a difference. It does.", author: "William James" },
  { text: "I have not failed. I have just found ten thousand ways that do not work.", author: "Thomas Edison" },
  { text: "A person who never made a mistake never tried anything new.", author: "Albert Einstein" },
  { text: "The mind is everything. What you think you become.", author: "Buddha" },
  { text: "It is never too late to be what you might have been.", author: "George Eliot" },
  { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" },
  { text: "When one door of happiness closes, another opens.", author: "Helen Keller" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Life is either a daring adventure or nothing at all.", author: "Helen Keller" },
];

const els = {
  text: document.querySelector("[data-text]"),
  input: document.querySelector("[data-input]"),
  progress: document.querySelector("[data-progress]"),
  author: document.querySelector("[data-author]"),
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

let quote = null;
let charEls = [];
let running = false;
let started = false;
let startTime = 0;
let elapsed = 0;
let totalKeys = 0;
let correctKeys = 0;
let prevValue = "";
let rafId = null;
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

function pickQuote() {
  let next = quote;
  while (next === quote) {
    next = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  }
  return next;
}

function buildQuote() {
  els.text.innerHTML = "";
  charEls = [];
  for (const ch of quote.text) {
    const span = document.createElement("span");
    span.className = "quote-type-char";
    span.textContent = ch;
    els.text.appendChild(span);
    charEls.push(span);
  }
}

function correctInPlace() {
  const typed = els.input.value;
  let count = 0;
  for (let i = 0; i < typed.length && i < quote.text.length; i += 1) {
    if (typed[i] === quote.text[i]) count += 1;
  }
  return count;
}

function render() {
  const typed = els.input.value;
  charEls.forEach((span, i) => {
    span.classList.remove("is-correct", "is-wrong", "is-caret");
    if (i < typed.length) {
      span.classList.add(typed[i] === quote.text[i] ? "is-correct" : "is-wrong");
    } else if (i === typed.length) {
      span.classList.add("is-caret");
    }
  });
  const leading = correctInPlace();
  els.progress.style.width = `${(leading / quote.text.length) * 100}%`;
}

function updateHud() {
  els.time.textContent = `${elapsed.toFixed(1)}s`;
  const minutes = Math.max(elapsed / 60, 1 / 600);
  const wpm = started ? Math.round(correctInPlace() / 5 / minutes) : 0;
  const accuracy = totalKeys > 0 ? Math.round((correctKeys / totalKeys) * 100) : 100;
  els.wpm.textContent = String(wpm);
  els.accuracy.textContent = `${accuracy}%`;
}

function tick(now) {
  if (!running) return;
  if (started) {
    elapsed = (now - startTime) / 1000;
    updateHud();
  }
  rafId = window.requestAnimationFrame(tick);
}

function finish() {
  running = false;
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = null;
  els.input.disabled = true;
  const minutes = Math.max(elapsed / 60, 1 / 600);
  const wpm = Math.round(quote.text.length / 5 / minutes);
  const accuracy = totalKeys > 0 ? Math.round((correctKeys / totalKeys) * 100) : 100;
  const isBest = wpm > best;
  if (isBest) {
    best = wpm;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* storage unavailable */ }
    loadBestHud();
  }
  els.author.textContent = `— ${quote.author}`;
  els.author.classList.add("is-revealed");
  els.progress.style.width = "100%";
  sfx(isBest ? "win" : "match");
  els.overlayKicker.textContent = "Quote complete";
  els.overlayTitle.textContent = isBest ? "New best WPM!" : "Well typed!";
  els.overlayText.textContent =
    `"${quote.text}" — ${quote.author}. ` +
    `${elapsed.toFixed(1)}s · ${wpm} WPM · ${accuracy}% accuracy.` +
    (best > 0 ? ` Best: ${best} WPM.` : "");
  els.overlayStart.textContent = "Next quote";
  els.overlay.hidden = false;
  setStatus(`Finished in ${elapsed.toFixed(1)}s — ${quote.author}.`, "good");
  updateHud();
}

function newQuote() {
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = null;
  quote = pickQuote();
  buildQuote();
  totalKeys = 0;
  correctKeys = 0;
  prevValue = "";
  started = false;
  elapsed = 0;
  running = true;
  els.input.maxLength = quote.text.length;
  els.input.disabled = false;
  els.input.value = "";
  els.author.textContent = "Finish the quote to reveal its author.";
  els.author.classList.remove("is-revealed");
  els.overlay.hidden = true;
  render();
  updateHud();
  setStatus("Type the quote — the clock starts on your first key.");
  els.input.focus();
  rafId = window.requestAnimationFrame(tick);
  sfx("click");
}

els.input.addEventListener("input", () => {
  if (!running) { els.input.value = ""; return; }
  if (!started) {
    started = true;
    startTime = performance.now();
  }
  let value = els.input.value;
  if (value.length > quote.text.length) {
    value = value.slice(0, quote.text.length);
    els.input.value = value;
  }
  for (let i = prevValue.length; i < value.length; i += 1) {
    totalKeys += 1;
    if (value[i] === quote.text[i]) correctKeys += 1;
    else sfx("error");
  }
  prevValue = value;
  render();
  updateHud();
  if (value === quote.text) finish();
});

els.text.addEventListener("click", () => {
  if (running) els.input.focus();
});

els.reset.addEventListener("click", newQuote);
els.overlayStart.addEventListener("click", newQuote);

window.addEventListener("keydown", (event) => {
  if (!els.overlay.hidden && event.key === "Enter") {
    event.preventDefault();
    newQuote();
    return;
  }
  if (running && document.activeElement !== els.input && event.key.length === 1) {
    els.input.focus();
  }
});

if (window.GameSfx) window.GameSfx.bindButton(document.querySelector("[data-mute]"));

loadBestHud();
quote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
buildQuote();
render();
updateHud();
els.overlayKicker.textContent = "Quote Typer";
els.overlayTitle.textContent = "Type a little wisdom";
els.overlayText.textContent = "Type each quote exactly as written. Backspace fixes mistakes; finish to reveal the author and bank your WPM.";
els.overlay.hidden = false;
setStatus("Press Next quote to begin.");