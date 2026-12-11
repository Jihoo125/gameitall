/* Four in a Row — Connect Four against a minimax AI. */
(function () {
  "use strict";

  const boardEl = document.querySelector("[data-board]");
  const colsEl = document.querySelector("[data-cols]");
  const resetButton = document.querySelector("[data-reset]");
  const overlay = document.querySelector("[data-overlay]");
  const overlayTitle = document.querySelector("[data-overlay-title]");
  const overlayText = document.querySelector("[data-overlay-text]");
  const overlayStart = document.querySelector("[data-overlay-start]");
  const youEl = document.querySelector("[data-you]");
  const aiEl = document.querySelector("[data-ai]");
  const drawsEl = document.querySelector("[data-draws]");
  const statusEl = document.querySelector("[data-status]");

  const COLS = 7;
  const ROWS = 6;
  const EMPTY = 0;
  const YOU = 1;
  const AI = 2;
  const SCORE_KEY = "gameitall-connect4-score";

  let board = new Array(COLS * ROWS).fill(EMPTY);
  let turn = YOU;
  let roundOver = false;
  let thinking = false;
  let tally = { you: 0, ai: 0, draws: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(SCORE_KEY) || "null");
    if (saved && typeof saved.you === "number") tally = saved;
  } catch { /* ignore */ }

  const cells = [];
  const colButtons = [];

  function idx(col, row) { return row * COLS + col; }

  function buildUi() {
    for (let c = 0; c < COLS; c += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "c4-col";
      btn.textContent = String(c + 1);
      btn.setAttribute("aria-label", "Drop disc in column " + (c + 1));
      btn.addEventListener("click", () => humanMove(c));
      colsEl.appendChild(btn);
      colButtons.push(btn);
    }
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "c4-cell";
        cell.setAttribute("aria-label", "Column " + (c + 1) + ", row " + (ROWS - r) + ", empty");
        cell.addEventListener("click", () => humanMove(c));
        boardEl.appendChild(cell);
        cells.push(cell);
      }
    }
  }

  function renderTally() {
    youEl.textContent = String(tally.you);
    aiEl.textContent = String(tally.ai);
    drawsEl.textContent = String(tally.draws);
  }

  function saveTally() {
    try { localStorage.setItem(SCORE_KEY, JSON.stringify(tally)); } catch { /* ignore */ }
  }

  function setStatus(text, tone) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function render(winCells) {
    const winSet = new Set(winCells || []);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const i = idx(c, r);
        const cell = cells[i];
        const v = board[i];
        cell.classList.toggle("is-you", v === YOU);
        cell.classList.toggle("is-ai", v === AI);
        cell.classList.toggle("is-win", winSet.has(i));
        const label = v === YOU ? "your disc" : v === AI ? "AI disc" : "empty";
        cell.setAttribute("aria-label", "Column " + (c + 1) + ", row " + (ROWS - r) + ", " + label);
      }
    }
    const locked = roundOver || turn !== YOU || thinking;
    colButtons.forEach((btn, c) => { btn.disabled = locked || dropRow(c) < 0; });
  }

  function dropRow(col) {
    for (let r = ROWS - 1; r >= 0; r -= 1) {
      if (board[idx(col, r)] === EMPTY) return r;
    }
    return -1;
  }

  function winLine(player) {
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (board[idx(c, r)] !== player) continue;
        for (const [dc, dr] of dirs) {
          const line = [idx(c, r)];
          for (let k = 1; k < 4; k += 1) {
            const nc = c + dc * k;
            const nr = r + dr * k;
            if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) break;
            const i = idx(nc, nr);
            if (board[i] !== player) break;
            line.push(i);
          }
          if (line.length === 4) return line;
        }
      }
    }
    return null;
  }

  function isFull() { return board.every((v) => v !== EMPTY); }

  function place(col, player) {
    const r = dropRow(col);
    if (r < 0) return -1;
    board[idx(col, r)] = player;
    return r;
  }

  function unplace(col, row) { board[idx(col, row)] = EMPTY; }

  function humanMove(col) {
    if (roundOver || turn !== YOU || thinking) return;
    const r = place(col, YOU);
    if (r < 0) { window.GameSfx && GameSfx.play("error"); return; }
    window.GameSfx && GameSfx.play("pop");
    const win = winLine(YOU);
    if (win) { endRound("you", win); return; }
    if (isFull()) { endRound("draw"); return; }
    turn = AI;
    thinking = true;
    setStatus("AI is thinking...", "");
    render();
    setTimeout(aiMove, 380 + Math.random() * 320);
  }

  /* --- AI: alpha-beta minimax with window heuristics --- */

  function scoreWindow(vals) {
    let ai = 0, you = 0, empty = 0;
    for (const v of vals) { if (v === AI) ai += 1; else if (v === YOU) you += 1; else empty += 1; }
    if (ai && you) return 0;
    if (ai === 4) return 10000;
    if (ai === 3 && empty === 1) return 60;
    if (ai === 2 && empty === 2) return 8;
    if (you === 4) return -10000;
    if (you === 3 && empty === 1) return -90;
    if (you === 2 && empty === 2) return -6;
    return 0;
  }

  function evaluate() {
    let score = 0;
    for (let r = 0; r < ROWS; r += 1) {
      const v = board[idx(3, r)];
      if (v === AI) score += 5;
      else if (v === YOU) score -= 5;
    }
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        for (const [dc, dr] of dirs) {
          const ec = c + dc * 3;
          const er = r + dr * 3;
          if (ec < 0 || ec >= COLS || er < 0 || er >= ROWS) continue;
          const vals = [];
          for (let k = 0; k < 4; k += 1) vals.push(board[idx(c + dc * k, r + dr * k)]);
          score += scoreWindow(vals);
        }
      }
    }
    return score;
  }

  function orderedCols() {
    return [3, 2, 4, 1, 5, 0, 6].filter((c) => dropRow(c) >= 0);
  }

  function minimax(depth, alpha, beta, maximizing) {
    if (winLine(AI)) return 100000 + depth;
    if (winLine(YOU)) return -100000 - depth;
    if (isFull() || depth === 0) return evaluate();
    const cols = orderedCols();
    if (maximizing) {
      let value = -Infinity;
      for (const c of cols) {
        const r = place(c, AI);
        value = Math.max(value, minimax(depth - 1, alpha, beta, false));
        unplace(c, r);
        alpha = Math.max(alpha, value);
        if (alpha >= beta) break;
      }
      return value;
    }
    let value = Infinity;
    for (const c of cols) {
      const r = place(c, YOU);
      value = Math.min(value, minimax(depth - 1, alpha, beta, true));
      unplace(c, r);
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }

  function aiMove() {
    if (roundOver) { thinking = false; return; }
    const depth = 5;
    let bestCol = orderedCols()[0];
    let bestVal = -Infinity;
    for (const c of orderedCols()) {
      const r = place(c, AI);
      const val = minimax(depth - 1, -Infinity, Infinity, false) + Math.random() * 2;
      unplace(c, r);
      if (val > bestVal) { bestVal = val; bestCol = c; }
    }
    place(bestCol, AI);
    window.GameSfx && GameSfx.play("tap");
    thinking = false;
    const win = winLine(AI);
    if (win) { endRound("ai", win); return; }
    if (isFull()) { endRound("draw"); return; }
    turn = YOU;
    setStatus("Your turn. Pick a column.", "");
    render();
  }

  function endRound(result, winCells) {
    roundOver = true;
    thinking = false;
    if (result === "you") {
      tally.you += 1;
      window.GameSfx && GameSfx.play("win");
      setStatus("You connected four!", "good");
      overlayTitle.textContent = "You win!";
      overlayText.textContent = "Four in a row. The AI wants a rematch.";
    } else if (result === "ai") {
      tally.ai += 1;
      window.GameSfx && GameSfx.play("lose");
      setStatus("The AI connected four.", "alert");
      overlayTitle.textContent = "AI wins";
      overlayText.textContent = "It found a line of four. Block its threats earlier next round.";
    } else {
      tally.draws += 1;
      window.GameSfx && GameSfx.play("flip");
      setStatus("Board full. It's a draw.", "");
      overlayTitle.textContent = "Draw";
      overlayText.textContent = "All 42 slots filled with no line of four. Solid defense on both sides.";
    }
    saveTally();
    renderTally();
    render(winCells);
    setTimeout(() => { if (roundOver) overlay.hidden = false; }, 900);
  }

  function newMatch() {
    board = new Array(COLS * ROWS).fill(EMPTY);
    turn = YOU;
    roundOver = false;
    thinking = false;
    overlay.hidden = true;
    setStatus("Your turn. Pick a column.", "");
    render();
  }

  document.addEventListener("keydown", (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= 7) humanMove(n - 1);
  });
  resetButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newMatch(); });
  overlayStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newMatch(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));

  buildUi();
  renderTally();
  newMatch();
})();