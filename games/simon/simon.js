const BEST_KEY = "gameitall-simon-best";
const PAD_FREQS = [329.63, 261.63, 220, 164.81];

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  round: document.querySelector("[data-round]"),
  best: document.querySelector("[data-best]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

const pads = Array.from(document.querySelectorAll("[data-pad]"));

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

let toneCtx = null;
let sequence = [];
let inputIndex = 0;
let acceptingInput = false;
let roundToken = 0;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  const raw = localStorage.getItem(BEST_KEY);
  els.best.textContent = raw || "0";
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/* Classic Simon pad tones — one lazy AudioContext, created on first gesture. */
function ensureToneCtx() {
  if (toneCtx) return toneCtx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    toneCtx = new Ctor();
  } catch {
    toneCtx = null;
  }
  return toneCtx;
}

function playPadTone(index, duration) {
  if (window.GameSfx && window.GameSfx.muted) return;
  const ctx = ensureToneCtx();
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(PAD_FREQS[index], t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  } catch {
    /* never let audio break gameplay */
  }
}

function shakeBoard() {
  els.board.classList.remove("is-shaking");
  void els.board.offsetWidth;
  els.board.classList.add("is-shaking");
  window.setTimeout(() => els.board.classList.remove("is-shaking"), 450);
}

function flashPad(index, duration) {
  const pad = pads[index];
  pad.classList.add("is-lit");
  window.setTimeout(() => pad.classList.remove("is-lit"), duration);
}

async function playSequence() {
  const token = roundToken;
  acceptingInput = false;
  els.board.classList.add("is-showing");
  setStatus("Watch the pattern…");
  await sleep(500);

  const flashTime = Math.max(160, 380 - sequence.length * 18);
  const gap = Math.max(90, 210 - sequence.length * 10);

  for (const index of sequence) {
    if (token !== roundToken) return;
    flashPad(index, flashTime);
    playPadTone(index, 0.32);
    await sleep(flashTime + gap);
  }

  if (token !== roundToken) return;
  els.board.classList.remove("is-showing");
  acceptingInput = true;
  inputIndex = 0;
  setStatus("Your turn — repeat it!");
}

function nextRound() {
  sequence.push(Math.floor(Math.random() * 4));
  els.round.textContent = String(sequence.length);
  playSequence();
}

function pressPad(index) {
  if (!acceptingInput) return;
  flashPad(index, 180);
  playPadTone(index, 0.2);

  if (sequence[inputIndex] !== index) {
    gameOver();
    return;
  }

  inputIndex += 1;
  if (inputIndex === sequence.length) {
    acceptingInput = false;
    sfx("score");
    setStatus("Correct! Next round…", "good");
    window.setTimeout(nextRound, 650);
  }
}

function gameOver() {
  acceptingInput = false;
  roundToken += 1;
  sfx("error");
  shakeBoard();
  els.board.classList.remove("is-showing");
  const reached = sequence.length - 1;
  const best = Number(localStorage.getItem(BEST_KEY) || "0");
  if (reached > best) {
    localStorage.setItem(BEST_KEY, String(reached));
    loadBest();
    sfx("win");
    els.overlayText.textContent = `You repeated ${reached} ${reached === 1 ? "step" : "steps"} — a new best!`;
  } else {
    els.overlayText.textContent = `You repeated ${reached} ${reached === 1 ? "step" : "steps"} this run.`;
  }
  els.overlayKicker.textContent = "Wrong pad";
  els.overlayTitle.textContent = "Sequence broken";
  els.overlayStart.textContent = "Try again";
  els.overlay.hidden = false;
  setStatus("Wrong pad — sequence over.", "alert");
}

function start() {
  ensureToneCtx();
  sfx("click");
  roundToken += 1;
  sequence = [];
  inputIndex = 0;
  acceptingInput = false;
  els.round.textContent = "0";
  els.overlay.hidden = true;
  nextRound();
}

pads.forEach((pad) => {
  pad.addEventListener("click", () => pressPad(Number(pad.dataset.pad)));
});
els.reset.addEventListener("click", start);
els.overlayStart.addEventListener("click", start);

document.addEventListener("keydown", (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  let index = { 1: 0, 2: 1, 3: 2, 4: 3 }[event.key];
  if (index === undefined && /^Numpad[1-4]$/.test(event.code)) {
    index = Number(event.code.slice(-1)) - 1;
  }
  if (index === undefined) return;
  event.preventDefault();
  pressPad(index);
});

loadBest();
els.overlayKicker.textContent = "Simon Says";
els.overlayTitle.textContent = "Watch and repeat";
els.overlayText.textContent = "The pattern grows by one pad every round. How far can you go? Keys 1–4 work too.";
els.overlay.hidden = false;
setStatus("Press Play to begin.");
