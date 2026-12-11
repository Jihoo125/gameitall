const ROUNDS = 5;
const BEST_KEY = "gameitall-reaction-best";
const SINGLE_KEY = "gameitall-reaction-best-single";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  panel: document.querySelector("[data-panel]"),
  panelTitle: document.querySelector("[data-panel-title]"),
  panelSub: document.querySelector("[data-panel-sub]"),
  status: document.querySelector("[data-status]"),
  round: document.querySelector("[data-round]"),
  last: document.querySelector("[data-last]"),
  bestSingle: document.querySelector("[data-best-single]"),
  bestAvg: document.querySelector("[data-best-avg]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  pause: document.querySelector("[data-pause]"),
};

let phase = "idle"; // idle | waiting | go | result | false | done
let times = [];
let waitId = null;
let goAt = 0;
let paused = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function readNumber(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function writeNumber(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage unavailable */
  }
}

function loadBests() {
  const single = readNumber(SINGLE_KEY);
  const avg = readNumber(BEST_KEY);
  els.bestSingle.textContent = single ? `${single} ms` : "—";
  els.bestAvg.textContent = avg ? `${avg} ms` : "—";
}

function updateHud() {
  els.round.textContent = `${Math.min(times.length + 1, ROUNDS)}/${ROUNDS}`;
  els.last.textContent = times.length ? `${times[times.length - 1]} ms` : "—";
}

function setPanel(state, title, sub) {
  phase = state;
  els.panel.className = `reaction-panel is-${state}`;
  els.panelTitle.textContent = title;
  els.panelSub.textContent = sub;
  updatePauseButton();
}

function updatePauseButton() {
  const allowed = !paused && (phase === "waiting" || phase === "result");
  els.pause.disabled = !allowed && !paused;
  els.pause.textContent = paused ? "▶" : "⏸";
  els.pause.setAttribute("aria-label", paused ? "Resume game" : "Pause game");
}

function clearWait() {
  if (waitId) window.clearTimeout(waitId);
  waitId = null;
}

function scheduleGreen() {
  clearWait();
  const delay = 1500 + Math.random() * 2500;
  waitId = window.setTimeout(() => {
    waitId = null;
    if (paused || phase !== "waiting") return;
    goAt = performance.now();
    setPanel("go", "CLICK!", "Now — as fast as you can!");
    setStatus("Green! React!", "good");
    sfx("pop");
  }, delay);
}

function startRound() {
  setPanel("waiting", "Wait for green…", `Round ${times.length + 1} of ${ROUNDS} — don't click yet.`);
  setStatus("Steady… wait for the green flash.");
  scheduleGreen();
}

function falseStart() {
  clearWait();
  setPanel("false", "Too soon!", `False start. Click to retry round ${times.length + 1}.`);
  setStatus("False start — the round restarts.", "alert");
  sfx("error");
}

function registerHit() {
  const ms = Math.max(1, Math.round(performance.now() - goAt));
  times.push(ms);
  const bestSingle = readNumber(SINGLE_KEY);
  const isRecord = !bestSingle || ms < bestSingle;
  if (isRecord) {
    writeNumber(SINGLE_KEY, ms);
    loadBests();
  }
  updateHud();
  sfx(isRecord ? "score" : "hit");
  if (times.length >= ROUNDS) {
    setPanel("result", `${ms} ms`, "Click to see your results.");
    setStatus(isRecord ? "New best single!" : "Round complete.", "good");
  } else {
    setPanel("result", `${ms} ms`, `Click for round ${times.length + 1}.`);
    setStatus(isRecord ? "New best single!" : `${ms} ms — nice reflexes.`, "good");
  }
}

function finish() {
  clearWait();
  const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  const bestAvg = readNumber(BEST_KEY);
  const isRecord = !bestAvg || avg < bestAvg;
  if (isRecord) {
    writeNumber(BEST_KEY, avg);
    loadBests();
  }
  setPanel("done", `${avg} ms average`, "Test complete.");
  els.overlayKicker.textContent = "Test complete";
  els.overlayTitle.textContent = `${avg} ms average`;
  els.overlayText.textContent =
    `Rounds: ${times.join(" · ")} ms.` + (isRecord ? " New best average!" : "");
  els.overlayStart.textContent = "Play again";
  els.overlay.hidden = false;
  setStatus(isRecord ? "New best average!" : "Test complete.", "good");
  sfx("win");
}

function act() {
  if (paused || !els.overlay.hidden) return;
  if (phase === "idle" || phase === "false") startRound();
  else if (phase === "waiting") falseStart();
  else if (phase === "go") registerHit();
  else if (phase === "result") {
    if (times.length >= ROUNDS) finish();
    else startRound();
  }
}

function pauseGame() {
  if (paused || (phase !== "waiting" && phase !== "result")) return;
  paused = true;
  clearWait();
  els.overlayKicker.textContent = "Paused";
  els.overlayTitle.textContent = "Paused";
  els.overlayText.textContent = "Press Resume or P to continue.";
  els.overlayStart.textContent = "Resume";
  els.overlay.hidden = false;
  setStatus("Paused.");
  updatePauseButton();
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  els.overlay.hidden = true;
  if (phase === "waiting") {
    setStatus("Steady… wait for the green flash.");
    scheduleGreen();
  } else {
    setStatus("Click the panel to continue.");
  }
  updatePauseButton();
}

function togglePause() {
  if (paused) resumeGame();
  else pauseGame();
}

function reset() {
  clearWait();
  times = [];
  paused = false;
  els.overlay.hidden = true;
  setPanel("idle", "Click to start", "Five rounds. Wait for green, then react.");
  updateHud();
  setStatus("Press the panel or Space to begin.");
}

els.panel.addEventListener("click", act);
els.reset.addEventListener("click", reset);
els.overlayStart.addEventListener("click", () => {
  if (paused) resumeGame();
  else reset();
});
els.pause.addEventListener("click", togglePause);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "p" || event.key === "P") {
    if (paused || phase === "waiting" || phase === "result") {
      event.preventDefault();
      togglePause();
    }
    return;
  }
  if (event.key === " " || event.key === "Spacebar") {
    if (!els.overlay.hidden || event.repeat) return;
    event.preventDefault();
    act();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && phase === "waiting" && !paused) pauseGame();
});
window.addEventListener("blur", () => {
  if (phase === "waiting" && !paused) pauseGame();
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

loadBests();
reset();