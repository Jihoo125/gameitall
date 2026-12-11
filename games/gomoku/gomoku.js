/* Five in a Row — 13x13 gomoku vs a threat-scoring CPU. */
(function () {
  "use strict";

  const SIZE = 13;
  const YOU = 1;
  const CPU = 2;
  const RECORD_KEY = "gameitall-gomoku-record";
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    board: document.querySelector("[data-board]"),
    moves: document.querySelector("[data-moves]"),
    youStones: document.querySelector("[data-you-stones]"),
    cpuStones: document.querySelector("[data-cpu-stones]"),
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
  let moves = 0;
  let lastMove = -1;
  let winLine = [];
  let record = { wins: 0, losses: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (saved && typeof saved.wins === "number") record = saved;
  } catch { /* ignore */ }

  const rowOf = (i) => Math.floor(i / SIZE);
  const colOf = (i) => i % SIZE;
  const at = (r, c) => (r >= 0 && r < SIZE && c >= 0 && c < SIZE ? board[r * SIZE + c] : -1);

  function setStatus(text, tone) {
    els.status.textContent = text;
    els.status.classList.toggle("is-good", tone === "good");
    els.status.classList.toggle("is-alert", tone === "alert");
  }

  function saveRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  }

  function buildBoard() {
    els.board.innerHTML = "";
    cellEls = [];
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "gm-cell";
      cell.addEventListener("click", () => tap(i));
      els.board.appendChild(cell);
      cellEls.push(cell);
    }
  }

  function render() {
    const winSet = new Set(winLine);
    let you = 0;
    let cpu = 0;
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const cell = cellEls[i];
      const v = board[i];
      cell.innerHTML = "";
      cell.classList.toggle("is-last", i === lastMove);
      cell.classList.toggle("is-win", winSet.has(i));
      const pos = `row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
      if (v === YOU) {
        you += 1;
        const stone = document.createElement("span");
        stone.className = "gm-stone gm-you";
        cell.appendChild(stone);
        cell.setAttribute("aria-label", `${pos}: your stone`);
      } else if (v === CPU) {
        cpu += 1;
        const stone = document.createElement("span");
        stone.className = "gm-stone gm-cpu";
        cell.appendChild(stone);
        cell.setAttribute("aria-label", `${pos}: CPU stone`);
      } else {
        cell.setAttribute("aria-label", `${pos}: empty`);
      }
      cell.disabled = over || busy || turn !== YOU || v !== 0;
    }
    els.moves.textContent = String(moves);
    els.youStones.textContent = String(you);
    els.cpuStones.textContent = String(cpu);
  }

  /* Return the winning line through i for side, or null. */
  function lineThrough(b, i, side) {
    const r = rowOf(i);
    const c = colOf(i);
    for (const [dr, dc] of DIRS) {
      const line = [i];
      for (const sign of [1, -1]) {
        let rr = r + dr * sign;
        let cc = c + dc * sign;
        while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && b[rr * SIZE + cc] === side) {
          line.push(rr * SIZE + cc);
          rr += dr * sign;
          cc += dc * sign;
        }
      }
      if (line.length >= 5) return line;
    }
    return null;
  }

  /* Score placing `side` at empty cell i: run length + open ends per direction. */
  function placementScore(i, side) {
    const r = rowOf(i);
    const c = colOf(i);
    let total = 0;
    for (const [dr, dc] of DIRS) {
      let run = 1;
      let open = 0;
      for (const sign of [1, -1]) {
        let rr = r + dr * sign;
        let cc = c + dc * sign;
        while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc] === side) {
          run += 1;
          rr += dr * sign;
          cc += dc * sign;
        }
        if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc] === 0) open += 1;
      }
      if (run >= 5) total += 1000000;
      else if (run === 4) total += open === 2 ? 100000 : open === 1 ? 12000 : 0;
      else if (run === 3) total += open === 2 ? 6000 : open === 1 ? 600 : 0;
      else if (run === 2) total += open === 2 ? 300 : open === 1 ? 60 : 0;
      else total += open === 2 ? 20 : open === 1 ? 6 : 0;
    }
    return total;
  }

  function candidates() {
    const set = new Set();
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      if (board[i] === 0) continue;
      const r = rowOf(i);
      const c = colOf(i);
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc] === 0) {
            set.add(rr * SIZE + cc);
          }
        }
      }
    }
    if (set.size === 0) set.add(Math.floor(SIZE / 2) * SIZE + Math.floor(SIZE / 2));
    return Array.from(set);
  }

  function cpuChoose() {
    let best = -1;
    let bestVal = -Infinity;
    for (const i of candidates()) {
      const attack = placementScore(i, CPU);
      const defend = placementScore(i, YOU);
      /* Win now if possible; otherwise block the player's biggest threat. */
      const val = attack + defend * 0.9 + Math.random() * 8;
      if (val > bestVal) { bestVal = val; best = i; }
    }
    return best;
  }

  function place(i, side) {
    board[i] = side;
    lastMove = i;
    moves += 1;
  }

  function tap(i) {
    if (over || busy || turn !== YOU || board[i] !== 0) return;
    place(i, YOU);
    sfx("pop");
    const line = lineThrough(board, i, YOU);
    if (line) { winLine = line; endGame(true); return; }
    if (moves >= SIZE * SIZE) { endGame(null); return; }
    turn = CPU;
    busy = true;
    setStatus("CPU is thinking...");
    render();
    window.setTimeout(cpuMove, 450 + Math.random() * 250);
  }

  function cpuMove() {
    if (over) { busy = false; return; }
    const i = cpuChoose();
    if (i < 0) { busy = false; endGame(null); return; }
    place(i, CPU);
    busy = false;
    turn = YOU;
    sfx("tap");
    const line = lineThrough(board, i, CPU);
    if (line) { winLine = line; endGame(false); return; }
    if (moves >= SIZE * SIZE) { endGame(null); return; }
    setStatus("Your turn — place a stone.");
    render();
  }

  function endGame(won) {
    over = true;
    busy = false;
    if (won === true) {
      record.wins += 1;
      sfx("win");
      setStatus("Five in a row — you win!", "good");
      els.overlayKicker.textContent = "Line complete";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = `Five emerald stones in a row after ${moves} total moves.`;
    } else if (won === false) {
      record.losses += 1;
      sfx("lose");
      setStatus("The CPU lined up five.", "alert");
      els.overlayKicker.textContent = "Outbuilt";
      els.overlayTitle.textContent = "CPU wins";
      els.overlayText.textContent = `The CPU connected five after ${moves} total moves. Watch its open threes!`;
    } else {
      sfx("flip");
      setStatus("Board full — draw.");
      els.overlayKicker.textContent = "No room left";
      els.overlayTitle.textContent = "Draw";
      els.overlayText.textContent = "All 169 cells filled with no line of five.";
    }
    els.overlayText.textContent += ` Record: ${record.wins}W – ${record.losses}L.`;
    saveRecord();
    render();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 900);
  }

  function newGame() {
    board = new Array(SIZE * SIZE).fill(0);
    turn = YOU;
    busy = false;
    over = false;
    moves = 0;
    lastMove = -1;
    winLine = [];
    els.overlay.hidden = true;
    setStatus("Your turn — emerald opens. Place anywhere.");
    render();
  }

  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  buildBoard();
  newGame();
})();