const BEST_KEY = "gameitall-water-sort-best";
const CAP = 4;
const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6"];
const COLOR_NAMES = ["red", "orange", "yellow", "green", "blue", "violet", "pink", "teal"];

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  level: document.querySelector("[data-level]"),
  moves: document.querySelector("[data-moves]"),
  best: document.querySelector("[data-best]"),
  undo: document.querySelector("[data-undo]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
};

let level = 1;
let tubes = [];
let initial = [];
let moves = 0;
let selected = -1;
let history = [];
let won = false;
let tubeEls = [];

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function colorsForLevel(lv) {
  return Math.min(2 + lv, COLORS.length);
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function copyTubes(state) {
  return state.map((tube) => tube.slice());
}

function isComplete(tube) {
  return tube.length === CAP && tube.every((c) => c === tube[0]);
}

function topRun(tube) {
  if (!tube.length) return 0;
  const color = tube[tube.length - 1];
  let run = 0;
  for (let i = tube.length - 1; i >= 0 && tube[i] === color; i -= 1) run += 1;
  return run;
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    els.best.textContent = raw ? `Lv ${raw}` : "—";
    return raw ? Number(raw) : 0;
  } catch {
    els.best.textContent = "—";
    return 0;
  }
}

function saveBest() {
  try {
    const best = loadBest();
    if (level > best) localStorage.setItem(BEST_KEY, String(level));
  } catch {
    /* storage unavailable */
  }
  loadBest();
}

function updateHud() {
  els.level.textContent = String(level);
  els.moves.textContent = String(moves);
}

function generateLevel() {
  const colorCount = colorsForLevel(level);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const pool = [];
    for (let c = 0; c < colorCount; c += 1) {
      for (let k = 0; k < CAP; k += 1) pool.push(c);
    }
    shuffleArray(pool);
    const next = [];
    for (let t = 0; t < colorCount; t += 1) {
      next.push(pool.slice(t * CAP, (t + 1) * CAP));
    }
    next.push([], []);
    if (next.some((tube) => isComplete(tube))) continue;
    return next;
  }
  // Fallback: deterministic interleave that is never pre-solved.
  const fallbackColors = colorsForLevel(level);
  const next = Array.from({ length: fallbackColors }, () => []);
  for (let k = 0; k < CAP; k += 1) {
    for (let c = 0; c < fallbackColors; c += 1) {
      next[(c + k) % fallbackColors].push(c);
    }
  }
  next.push([], []);
  return next;
}

function describeTube(tube) {
  if (!tube.length) return "empty";
  return `bottom to top: ${tube.map((c) => COLOR_NAMES[c]).join(", ")}`;
}

function render() {
  els.board.innerHTML = "";
  tubeEls = [];
  tubes.forEach((tube, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "water-sort-tube";
    btn.classList.toggle("is-selected", i === selected);
    btn.classList.toggle("is-complete", isComplete(tube));
    btn.setAttribute("aria-label", `Tube ${i + 1}, ${describeTube(tube)}${i === selected ? ", selected" : ""}`);
    const lift = i === selected ? topRun(tube) : 0;
    tube.forEach((color, j) => {
      const seg = document.createElement("div");
      seg.className = "water-sort-segment";
      seg.style.background = COLORS[color];
      if (j >= tube.length - lift) seg.classList.add("is-lifted");
      btn.appendChild(seg);
    });
    btn.addEventListener("click", () => tapTube(i));
    els.board.appendChild(btn);
    tubeEls.push(btn);
  });
  updateHud();
}

function canPour(from, to) {
  if (from === to) return false;
  const a = tubes[from];
  const b = tubes[to];
  if (!a.length || isComplete(a)) return false;
  if (b.length >= CAP) return false;
  if (b.length && b[b.length - 1] !== a[a.length - 1]) return false;
  return true;
}

function anyMoveAvailable() {
  for (let a = 0; a < tubes.length; a += 1) {
    for (let b = 0; b < tubes.length; b += 1) {
      if (canPour(a, b)) return true;
    }
  }
  return false;
}

function flashError(i) {
  const el = tubeEls[i];
  if (!el) return;
  el.classList.add("is-error");
  window.setTimeout(() => el.classList.remove("is-error"), 340);
}

function pour(from, to) {
  const a = tubes[from];
  const b = tubes[to];
  const amount = Math.min(topRun(a), CAP - b.length);
  history.push({ tubes: copyTubes(tubes), moves });
  for (let k = 0; k < amount; k += 1) b.push(a.pop());
  moves += 1;
  selected = -1;
  sfx("whoosh");
  render();
  if (tubes.every((tube) => tube.length === 0 || isComplete(tube))) {
    win();
    return;
  }
  if (!anyMoveAvailable()) {
    sfx("error");
    setStatus("No moves left — undo or restart the level.", "alert");
  } else {
    setStatus(`Poured ${COLOR_NAMES[b[b.length - 1]]}. Keep sorting!`);
  }
}

function tapTube(i) {
  if (won) return;
  const tube = tubes[i];
  if (selected === i) {
    selected = -1;
    sfx("click");
    render();
    return;
  }
  if (selected >= 0) {
    if (canPour(selected, i)) {
      pour(selected, i);
    } else {
      sfx("error");
      flashError(i);
      if (tube.length >= CAP) setStatus("That tube is full.", "alert");
      else if (tube.length) setStatus("Pour onto the same color or an empty tube.", "alert");
      else setStatus("You cannot pour from that tube.", "alert");
    }
    return;
  }
  if (!tube.length) {
    setStatus("Pick a tube with water first.");
    return;
  }
  if (isComplete(tube)) {
    setStatus("That tube is already sorted.", "good");
    return;
  }
  selected = i;
  sfx("click");
  render();
  setStatus(`Lifted ${COLOR_NAMES[tube[tube.length - 1]]} — choose a destination.`);
}

function undo() {
  if (won || !history.length) {
    setStatus("Nothing to undo.");
    return;
  }
  const snap = history.pop();
  tubes = snap.tubes;
  moves = snap.moves;
  selected = -1;
  sfx("move");
  render();
  setStatus("Move undone.");
}

function win() {
  won = true;
  selected = -1;
  sfx("win");
  saveBest();
  render();
  els.overlayKicker.textContent = `Level ${level} cleared`;
  els.overlayTitle.textContent = "Perfectly sorted!";
  els.overlayText.textContent = `Every tube is single-color in ${moves} moves. Ready for level ${level + 1}?`;
  els.overlay.hidden = false;
  setStatus("Level complete!", "good");
}

function startLevel(fresh) {
  if (fresh) {
    tubes = generateLevel();
    initial = copyTubes(tubes);
  } else {
    tubes = copyTubes(initial);
  }
  moves = 0;
  selected = -1;
  history = [];
  won = false;
  els.overlay.hidden = true;
  render();
  setStatus(`Level ${level}: sort ${colorsForLevel(level)} colors into their own tubes.`);
}

els.reset.addEventListener("click", () => startLevel(false));
els.undo.addEventListener("click", undo);
els.overlayStart.addEventListener("click", () => {
  level += 1;
  startLevel(true);
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

loadBest();
startLevel(true);