/* Lights Out — flip tiles and their neighbors until every light is off. */
(function () {
  "use strict";

  const boardEl = document.querySelector("[data-board]");
  const resetButton = document.querySelector("[data-reset]");
  const newButton = document.querySelector("[data-new]");
  const overlay = document.querySelector("[data-overlay]");
  const overlayTitle = document.querySelector("[data-overlay-title]");
  const overlayText = document.querySelector("[data-overlay-text]");
  const overlayStart = document.querySelector("[data-overlay-start]");
  const levelEl = document.querySelector("[data-level]");
  const movesEl = document.querySelector("[data-moves]");
  const bestEl = document.querySelector("[data-best]");
  const statusEl = document.querySelector("[data-status]");

  const SIZE = 5;
  const N = SIZE * SIZE;
  const BEST_KEY = "gameitall-lightsout-best";

  let grid = new Array(N).fill(false);
  let initial = grid.slice();
  let level = 1;
  let moves = 0;
  let solved = false;
  let bestLevel = 0;
  try { bestLevel = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* ignore */ }

  const tiles = [];

  function buildUi() {
    for (let i = 0; i < N; i += 1) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "lo-tile";
      tile.addEventListener("click", () => press(i));
      boardEl.appendChild(tile);
      tiles.push(tile);
    }
  }

  function neighbors(i) {
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const list = [i];
    if (r > 0) list.push(i - SIZE);
    if (r < SIZE - 1) list.push(i + SIZE);
    if (c > 0) list.push(i - 1);
    if (c < SIZE - 1) list.push(i + 1);
    return list;
  }

  function flip(i) {
    neighbors(i).forEach((j) => { grid[j] = !grid[j]; });
  }

  function scramble() {
    grid = new Array(N).fill(false);
    // Apply random presses from the solved state so every puzzle is solvable.
    const presses = Math.min(16, 3 + level);
    const used = new Set();
    while (used.size < presses) used.add(Math.floor(Math.random() * N));
    used.forEach((i) => flip(i));
    if (grid.every((v) => !v)) flip(Math.floor(Math.random() * N));
    initial = grid.slice();
  }

  function setStatus(text, tone) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function render() {
    const lit = grid.filter(Boolean).length;
    tiles.forEach((tile, i) => {
      tile.classList.toggle("is-on", grid[i]);
      tile.setAttribute("aria-pressed", String(grid[i]));
      tile.setAttribute("aria-label", "Tile " + (Math.floor(i / SIZE) + 1) + "-" + (i % SIZE + 1) + ", light " + (grid[i] ? "on" : "off"));
      tile.disabled = solved;
    });
    levelEl.textContent = String(level);
    movesEl.textContent = String(moves);
    bestEl.textContent = String(bestLevel);
    if (!solved) setStatus(lit + " light" + (lit === 1 ? "" : "s") + " still on.", "");
  }

  function press(i) {
    if (solved) return;
    flip(i);
    moves += 1;
    window.GameSfx && GameSfx.play("flip");
    if (grid.every((v) => !v)) {
      solved = true;
      window.GameSfx && GameSfx.play("win");
      if (level > bestLevel) {
        bestLevel = level;
        try { localStorage.setItem(BEST_KEY, String(bestLevel)); } catch { /* ignore */ }
      }
      setStatus("Level " + level + " cleared in " + moves + " moves!", "good");
      overlayTitle.textContent = "Lights out!";
      overlayText.textContent = "Level " + level + " cleared in " + moves + " move" + (moves === 1 ? "" : "s") + ". Level " + (level + 1) + " adds another twist.";
      setTimeout(() => { if (solved) overlay.hidden = false; }, 550);
    }
    render();
  }

  function startLevel(next) {
    if (next) level += 1;
    moves = 0;
    solved = false;
    overlay.hidden = true;
    scramble();
    render();
  }

  function resetPuzzle() {
    grid = initial.slice();
    moves = 0;
    solved = false;
    overlay.hidden = true;
    window.GameSfx && GameSfx.play("click");
    render();
  }

  resetButton.addEventListener("click", resetPuzzle);
  newButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); moves = 0; solved = false; overlay.hidden = true; scramble(); render(); });
  overlayStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); startLevel(true); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));

  buildUi();
  startLevel(false);
})();