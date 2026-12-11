/* Flood It — flood the board with one color in 20 moves. */
(function () {
  "use strict";
  const boardEl = document.querySelector("[data-board]");
  const paletteEl = document.querySelector("[data-palette]");
  const newButton = document.querySelector("[data-new]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const movesEl = document.querySelector("[data-moves]");
  const winsEl = document.querySelector("[data-wins]");
  const bestEl = document.querySelector("[data-best]");
  const statusEl = document.querySelector("[data-status]");

  const SIZE = 12, MAX_MOVES = 20;
  const COLORS = ["#3ecf8e", "#ffdb13", "#644fc1", "#f87171", "#38bdf8", "#fb923c"];
  const NAMES = ["green", "yellow", "violet", "red", "blue", "orange"];
  const BEST_KEY = "gameitall-flood-best";
  const WINS_KEY = "gameitall-flood-wins";

  let grid = [], movesLeft = MAX_MOVES, done = false;
  let wins = 0, streak = 0, best = 0;
  try {
    wins = Number(localStorage.getItem(WINS_KEY)) || 0;
    best = Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {}

  const cells = [];
  const swatches = [];

  function buildUi() {
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const cell = document.createElement("div");
      cell.className = "flood-cell";
      boardEl.appendChild(cell);
      cells.push(cell);
    }
    COLORS.forEach((color, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flood-swatch";
      btn.style.background = color;
      btn.setAttribute("aria-label", "Flood with " + NAMES[i]);
      btn.addEventListener("click", () => pick(i));
      paletteEl.appendChild(btn);
      swatches.push(btn);
    });
  }

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function render() {
    cells.forEach((cell, i) => { cell.style.background = COLORS[grid[i]]; });
    movesEl.textContent = String(movesLeft);
    winsEl.textContent = String(wins);
    bestEl.textContent = String(best);
    const current = grid[0];
    swatches.forEach((btn, i) => { btn.disabled = done || i === current; });
    boardEl.setAttribute("aria-label", "Flood It board, " + movesLeft + " moves left");
  }

  function newBoard() {
    grid = Array.from({ length: SIZE * SIZE }, () => Math.floor(Math.random() * COLORS.length));
    movesLeft = MAX_MOVES;
    done = false;
    overlay.hidden = true;
    setStatus("Flood from the top-left corner.", "");
    render();
  }

  function pick(color) {
    if (done || color === grid[0]) return;
    const from = grid[0];
    const stack = [0];
    const seen = new Set([0]);
    while (stack.length) {
      const i = stack.pop();
      grid[i] = color;
      const r = Math.floor(i / SIZE), c = i % SIZE;
      const nbs = [];
      if (r > 0) nbs.push(i - SIZE);
      if (r < SIZE - 1) nbs.push(i + SIZE);
      if (c > 0) nbs.push(i - 1);
      if (c < SIZE - 1) nbs.push(i + 1);
      for (const j of nbs) {
        if (!seen.has(j) && grid[j] === from) { seen.add(j); stack.push(j); }
      }
    }
    movesLeft -= 1;
    window.GameSfx && GameSfx.play("flip");
    const solved = grid.every((v) => v === color);
    if (solved) {
      done = true;
      wins += 1;
      streak += 1;
      if (streak > best) {
        best = streak;
        try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
      }
      try { localStorage.setItem(WINS_KEY, String(wins)); } catch {}
      window.GameSfx && GameSfx.play("win");
      setStatus("Board flooded with " + movesLeft + " to spare!", "good");
      oTitle.textContent = "Board flooded!";
      oText.textContent = "One color in " + (MAX_MOVES - movesLeft) + " moves. Streak: " + streak + ".";
      oStart.textContent = "Next board";
      setTimeout(() => { if (done) overlay.hidden = false; }, 550);
    } else if (movesLeft <= 0) {
      done = true;
      streak = 0;
      window.GameSfx && GameSfx.play("lose");
      setStatus("Out of moves.", "alert");
      oTitle.textContent = "Out of moves";
      oText.textContent = "The board still has mixed colors. Your streak resets, but a fresh board is one click away.";
      oStart.textContent = "Try a new board";
      setTimeout(() => { if (done) overlay.hidden = false; }, 550);
    } else {
      setStatus(movesLeft + " moves left.", "");
    }
    render();
  }

  newButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); streak = 0; newBoard(); });
  oStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newBoard(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  buildUi();
  newBoard();
})();