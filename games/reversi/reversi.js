/* Reversi — Othello vs a positional-weight CPU with 2-ply lookahead. */
(function () {
  "use strict";

  const SIZE = 8;
  const YOU = 1;
  const CPU = 2;
  const RECORD_KEY = "gameitall-reversi-record";
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const WEIGHTS = [
    120, -25, 20, 8, 8, 20, -25, 120,
    -25, -45, -6, -4, -4, -6, -45, -25,
    20, -6, 14, 4, 4, 14, -6, 20,
    8, -4, 4, 2, 2, 4, -4, 8,
    8, -4, 4, 2, 2, 4, -4, 8,
    20, -6, 14, 4, 4, 14, -6, 20,
    -25, -45, -6, -4, -4, -6, -45, -25,
    120, -25, 20, 8, 8, 20, -25, 120,
  ];

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    board: document.querySelector("[data-board]"),
    youCount: document.querySelector("[data-you-count]"),
    cpuCount: document.querySelector("[data-cpu-count]"),
    empty: document.querySelector("[data-empty]"),
    status: document.querySelector("[data-status]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayStart: document.querySelector("[data-overlay-start]"),
    reset: document.querySelector("[data-reset]"),
  };

  let board = [];
  let cellEls = [];
  let turn = YOU;
  let busy = false;
  let over = false;
  let hints = new Map(); // index -> flips array
  let lastMove = -1;
  let record = { wins: 0, losses: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (saved && typeof saved.wins === "number") record = saved;
  } catch { /* ignore */ }

  function setStatus(text, tone) {
    els.status.textContent = text;
    els.status.classList.toggle("is-good", tone === "good");
    els.status.classList.toggle("is-alert", tone === "alert");
  }

  function saveRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  }

  function flipsFor(b, i, side) {
    if (b[i] !== 0) return [];
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const opp = side === YOU ? CPU : YOU;
    const all = [];
    for (const [dr, dc] of DIRS) {
      const line = [];
      let rr = r + dr;
      let cc = c + dc;
      while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && b[rr * SIZE + cc] === opp) {
        line.push(rr * SIZE + cc);
        rr += dr;
        cc += dc;
      }
      if (line.length > 0 && rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && b[rr * SIZE + cc] === side) {
        all.push(...line);
      }
    }
    return all;
  }

  function legalMoves(b, side) {
    const map = new Map();
    for (let i = 0; i < 64; i += 1) {
      if (b[i] !== 0) continue;
      const flips = flipsFor(b, i, side);
      if (flips.length > 0) map.set(i, flips);
    }
    return map;
  }

  function applyMove(b, i, side, flips) {
    const nb = b.slice();
    nb[i] = side;
    flips.forEach((f) => { nb[f] = side; });
    return nb;
  }

  function counts(b) {
    let you = 0;
    let cpu = 0;
    for (const v of b) {
      if (v === YOU) you += 1;
      else if (v === CPU) cpu += 1;
    }
    return { you, cpu, empty: 64 - you - cpu };
  }

  /* Positional + mobility evaluation from the CPU's perspective. */
  function evaluate(b) {
    let score = 0;
    for (let i = 0; i < 64; i += 1) {
      if (b[i] === CPU) score += WEIGHTS[i];
      else if (b[i] === YOU) score -= WEIGHTS[i];
    }
    const cpuMob = legalMoves(b, CPU).size;
    const youMob = legalMoves(b, YOU).size;
    score += (cpuMob - youMob) * 6;
    const c = counts(b);
    if (c.empty <= 10) score += (c.cpu - c.you) * 12;
    return score;
  }

  function cpuChoose() {
    const moves = legalMoves(board, CPU);
    let best = -1;
    let bestVal = -Infinity;
    for (const [i, flips] of moves) {
      const after = applyMove(board, i, CPU, flips);
      /* 2-ply: assume the player answers with their strongest positional move. */
      const replies = legalMoves(after, YOU);
      let replyBest = 0;
      for (const [j, jFlips] of replies) {
        const val = evaluate(applyMove(after, j, YOU, jFlips));
        replyBest = Math.max(replyBest, -val);
      }
      const val = replies.size > 0
        ? evaluate(after) - replyBest * 0.8 + flips.length * 2
        : evaluate(after) + 50;
      const jittered = val + Math.random() * 6;
      if (jittered > bestVal) { bestVal = jittered; best = i; }
    }
    return best;
  }

  function buildBoard() {
    els.board.innerHTML = "";
    cellEls = [];
    for (let i = 0; i < 64; i += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "rv-cell";
      cell.addEventListener("click", () => tap(i));
      els.board.appendChild(cell);
      cellEls.push(cell);
    }
  }

  function render() {
    const c = counts(board);
    for (let i = 0; i < 64; i += 1) {
      const cell = cellEls[i];
      const v = board[i];
      cell.innerHTML = "";
      cell.classList.toggle("is-hint", turn === YOU && !busy && !over && hints.has(i));
      cell.classList.toggle("is-last", i === lastMove);
      const pos = `row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}`;
      if (v !== 0) {
        const disc = document.createElement("span");
        disc.className = `rv-disc ${v === YOU ? "rv-you" : "rv-cpu"}`;
        cell.appendChild(disc);
        cell.setAttribute("aria-label", `${pos}: ${v === YOU ? "your" : "CPU"} disc`);
      } else {
        cell.setAttribute("aria-label", `${pos}: ${hints.has(i) && turn === YOU ? "empty, legal move" : "empty"}`);
      }
      cell.disabled = over || busy || turn !== YOU || !hints.has(i);
    }
    els.youCount.textContent = String(c.you);
    els.cpuCount.textContent = String(c.cpu);
    els.empty.textContent = String(c.empty);
  }

  function tap(i) {
    if (over || busy || turn !== YOU || !hints.has(i)) return;
    const flips = hints.get(i);
    board = applyMove(board, i, YOU, flips);
    lastMove = i;
    sfx(flips.length >= 4 ? "score" : "flip");
    setStatus(`You flipped ${flips.length} disc${flips.length > 1 ? "s" : ""}.`, "good");
    advance(CPU);
  }

  /* Move to `next`, handling passes and the end of the game. */
  function advance(next) {
    const nextMoves = legalMoves(board, next);
    if (nextMoves.size === 0) {
      const other = next === YOU ? CPU : YOU;
      const otherMoves = legalMoves(board, other);
      if (otherMoves.size === 0) { endGame(); return; }
      if (next === YOU) {
        setStatus("No legal move for you — turn passes.", "alert");
        sfx("error");
        turn = CPU;
        busy = true;
        render();
        window.setTimeout(cpuMove, 700);
      } else {
        setStatus("CPU has no legal move — it passes. Your turn!", "good");
        turn = YOU;
        busy = false;
        hints = otherMoves;
        render();
      }
      return;
    }
    if (next === YOU) {
      turn = YOU;
      busy = false;
      hints = nextMoves;
      setStatus("Your turn — pick a hint square.");
      render();
    } else {
      turn = CPU;
      busy = true;
      hints = new Map();
      setStatus("CPU is thinking...");
      render();
      window.setTimeout(cpuMove, 450 + Math.random() * 250);
    }
  }

  function cpuMove() {
    if (over) { busy = false; return; }
    const i = cpuChoose();
    if (i < 0) { busy = false; advance(YOU); return; }
    const flips = flipsFor(board, i, CPU);
    board = applyMove(board, i, CPU, flips);
    lastMove = i;
    busy = false;
    sfx("tap");
    setStatus(`CPU flipped ${flips.length} disc${flips.length > 1 ? "s" : ""}.`);
    advance(YOU);
  }

  function endGame() {
    over = true;
    busy = false;
    hints = new Map();
    const c = counts(board);
    const margin = c.you - c.cpu;
    if (margin > 0) {
      record.wins += 1;
      sfx("win");
      setStatus(`You win ${c.you}–${c.cpu}!`, "good");
      els.overlayKicker.textContent = "Board dominated";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = `Final count ${c.you}–${c.cpu}. A ${margin}-disc margin.`;
    } else if (margin < 0) {
      record.losses += 1;
      sfx("lose");
      setStatus(`CPU wins ${c.cpu}–${c.you}.`, "alert");
      els.overlayKicker.textContent = "Outflanked";
      els.overlayTitle.textContent = "CPU wins";
      els.overlayText.textContent = `Final count ${c.cpu}–${c.you}. Corners are gold — grab them early next time.`;
    } else {
      sfx("flip");
      setStatus(`Draw at ${c.you}–${c.cpu}.`);
      els.overlayKicker.textContent = "Dead even";
      els.overlayTitle.textContent = "Draw";
      els.overlayText.textContent = `Both sides finished with ${c.you} discs.`;
    }
    els.overlayText.textContent += ` Record: ${record.wins}W – ${record.losses}L.`;
    saveRecord();
    render();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 800);
  }

  function newGame() {
    board = new Array(64).fill(0);
    board[27] = CPU; // d4
    board[36] = CPU; // e5
    board[28] = YOU; // e4
    board[35] = YOU; // d5
    turn = YOU;
    busy = false;
    over = false;
    lastMove = -1;
    hints = legalMoves(board, YOU);
    els.overlay.hidden = true;
    setStatus("Your turn — emerald opens. Pick a hint square.");
    render();
  }

  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  buildBoard();
  newGame();
})();