/* Checkers — American checkers vs a shallow minimax CPU. */
(function () {
  "use strict";

  const SIZE = 8;
  const RECORD_KEY = "gameitall-checkers-record";
  const YOU = 1;
  const CPU = -1;

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    board: document.querySelector("[data-board]"),
    moves: document.querySelector("[data-moves]"),
    youCaptured: document.querySelector("[data-you-captured]"),
    cpuCaptured: document.querySelector("[data-cpu-captured]"),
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
  let selected = -1;
  let chainPiece = -1;
  let targets = new Map(); // landing index -> capture index (or -1)
  let moves = 0;
  let plies = 0;
  let youCaptured = 0;
  let cpuCaptured = 0;
  let lastFrom = -1;
  let lastTo = -1;
  let record = { wins: 0, losses: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (saved && typeof saved.wins === "number") record = saved;
  } catch { /* ignore */ }

  const rowOf = (i) => Math.floor(i / SIZE);
  const colOf = (i) => i % SIZE;
  const playable = (i) => (rowOf(i) + colOf(i)) % 2 === 1;
  const owner = (v) => (v > 0 ? YOU : v < 0 ? CPU : 0);
  const isKing = (v) => Math.abs(v) === 2;

  function setStatus(text, tone) {
    els.status.textContent = text;
    els.status.classList.toggle("is-good", tone === "good");
    els.status.classList.toggle("is-alert", tone === "alert");
  }

  function saveRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  }

  function dirsFor(v) {
    if (isKing(v)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    return v > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
  }

  function hopLanding(i, dr, dc, steps) {
    const r = rowOf(i) + dr * steps;
    const c = colOf(i) + dc * steps;
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return -1;
    return r * SIZE + c;
  }

  function jumpsFrom(b, i) {
    const v = b[i];
    const out = [];
    for (const [dr, dc] of dirsFor(v)) {
      const mid = hopLanding(i, dr, dc, 1);
      const land = hopLanding(i, dr, dc, 2);
      if (mid < 0 || land < 0) continue;
      if (b[mid] !== 0 && owner(b[mid]) !== owner(v) && b[land] === 0) {
        out.push({ to: land, cap: mid });
      }
    }
    return out;
  }

  function stepsFrom(b, i) {
    const v = b[i];
    const out = [];
    for (const [dr, dc] of dirsFor(v)) {
      const land = hopLanding(i, dr, dc, 1);
      if (land >= 0 && b[land] === 0) out.push({ to: land, cap: -1 });
    }
    return out;
  }

  function sideHasJump(b, side) {
    for (let i = 0; i < 64; i += 1) {
      if (b[i] !== 0 && owner(b[i]) === side && jumpsFrom(b, i).length > 0) return true;
    }
    return false;
  }

  function legalForPiece(b, i, mustJump) {
    const jumps = jumpsFrom(b, i);
    if (mustJump) return jumps;
    return jumps.length > 0 ? jumps : stepsFrom(b, i);
  }

  function anyMoves(b, side) {
    const mustJump = sideHasJump(b, side);
    for (let i = 0; i < 64; i += 1) {
      if (b[i] !== 0 && owner(b[i]) === side && legalForPiece(b, i, mustJump).length > 0) return true;
    }
    return false;
  }

  /* Apply one hop; returns {board, crowned}. */
  function applyHop(b, from, to, cap) {
    const nb = b.slice();
    let v = nb[from];
    nb[from] = 0;
    if (cap >= 0) nb[cap] = 0;
    let crowned = false;
    if (!isKing(v) && ((v > 0 && rowOf(to) === 0) || (v < 0 && rowOf(to) === SIZE - 1))) {
      v = v > 0 ? 2 : -2;
      crowned = true;
    }
    nb[to] = v;
    return { board: nb, crowned };
  }

  /* Full turns (with chain jumps) for the search. */
  function genTurns(b, side) {
    const jumpTurns = [];
    const stepTurns = [];
    for (let i = 0; i < 64; i += 1) {
      if (b[i] === 0 || owner(b[i]) !== side) continue;
      const extend = (cur, from, pos, caps) => {
        const js = jumpsFrom(cur, pos);
        if (js.length === 0) {
          if (caps.length > 0) jumpTurns.push({ from, to: pos, caps });
          return;
        }
        for (const j of js) {
          const res = applyHop(cur, pos, j.to, j.cap);
          const nextCaps = caps.concat(j.cap);
          if (res.crowned) {
            jumpTurns.push({ from, to: j.to, caps: nextCaps });
          } else {
            extend(res.board, from, j.to, nextCaps);
          }
        }
      };
      extend(b, i, i, []);
      for (const s of stepsFrom(b, i)) stepTurns.push({ from: i, to: s.to, caps: [] });
    }
    return jumpTurns.length > 0 ? jumpTurns : stepTurns;
  }

  function applyTurn(b, t) {
    const nb = b.slice();
    let v = nb[t.from];
    nb[t.from] = 0;
    t.caps.forEach((c) => { nb[c] = 0; });
    if (!isKing(v) && ((v > 0 && rowOf(t.to) === 0) || (v < 0 && rowOf(t.to) === SIZE - 1))) {
      v = v > 0 ? 2 : -2;
    }
    nb[t.to] = v;
    return nb;
  }

  function evaluate(b) {
    let score = 0;
    for (let i = 0; i < 64; i += 1) {
      const v = b[i];
      if (v === 0) continue;
      let val = isKing(v) ? 160 : 100;
      if (!isKing(v)) val += v > 0 ? (7 - rowOf(i)) * 4 : rowOf(i) * 4;
      const c = colOf(i);
      if (c >= 2 && c <= 5) val += 3;
      score += v < 0 ? val : -val;
    }
    return score;
  }

  function minimax(b, depth, alpha, beta, side) {
    const turns = genTurns(b, side);
    if (turns.length === 0) return side === CPU ? -10000 - depth : 10000 + depth;
    if (depth === 0) return evaluate(b);
    if (side === CPU) {
      let best = -Infinity;
      for (const t of turns) {
        best = Math.max(best, minimax(applyTurn(b, t), depth - 1, alpha, beta, YOU));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const t of turns) {
      best = Math.min(best, minimax(applyTurn(b, t), depth - 1, alpha, beta, CPU));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  function cpuChoose() {
    const turns = genTurns(board, CPU);
    let best = null;
    let bestVal = -Infinity;
    for (const t of turns) {
      const val = minimax(applyTurn(board, t), 3, -Infinity, Infinity, YOU) + Math.random() * 4;
      if (val > bestVal) { bestVal = val; best = t; }
    }
    return best;
  }

  function buildBoard() {
    els.board.innerHTML = "";
    cellEls = [];
    for (let i = 0; i < 64; i += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "ck-cell";
      if (!playable(i)) cell.classList.add("is-light");
      cell.addEventListener("click", () => tap(i));
      els.board.appendChild(cell);
      cellEls.push(cell);
    }
  }

  function render() {
    for (let i = 0; i < 64; i += 1) {
      const cell = cellEls[i];
      const v = board[i];
      cell.innerHTML = "";
      cell.classList.toggle("is-selected", i === selected);
      cell.classList.toggle("is-target", targets.has(i));
      cell.classList.toggle("is-last", i === lastFrom || i === lastTo);
      const pos = `row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;
      if (v !== 0) {
        const piece = document.createElement("span");
        piece.className = `ck-piece ${v > 0 ? "ck-you" : "ck-cpu"}${isKing(v) ? " ck-king" : ""}`;
        if (isKing(v)) piece.textContent = "♛";
        cell.appendChild(piece);
        const who = v > 0 ? "your" : "CPU";
        cell.setAttribute("aria-label", `${pos}: ${who} ${isKing(v) ? "king" : "piece"}${targets.has(i) ? ", legal destination" : ""}`);
      } else {
        cell.setAttribute("aria-label", `${pos}: ${playable(i) ? (targets.has(i) ? "empty, legal destination" : "empty") : "light square"}`);
      }
      cell.disabled = !playable(i) || over || busy;
    }
    els.moves.textContent = String(moves);
    els.youCaptured.textContent = String(youCaptured);
    els.cpuCaptured.textContent = String(cpuCaptured);
  }

  function selectPiece(i) {
    const mustJump = sideHasJump(board, YOU);
    const opts = legalForPiece(board, i, mustJump);
    if (opts.length === 0) {
      sfx("error");
      setStatus(mustJump ? "A jump is available — you must take it." : "That piece has no legal move.", "alert");
      return;
    }
    selected = i;
    targets = new Map(opts.map((o) => [o.to, o.cap]));
    sfx("click");
    setStatus(mustJump ? "Mandatory jump — pick a landing square." : "Pick a highlighted square.");
    render();
  }

  function tap(i) {
    if (over || busy || turn !== YOU) return;
    if (targets.has(i) && selected >= 0) {
      playerHop(selected, i, targets.get(i));
      return;
    }
    if (board[i] !== 0 && owner(board[i]) === YOU) {
      if (chainPiece >= 0 && i !== chainPiece) {
        sfx("error");
        setStatus("Finish the chain jump with the same piece.", "alert");
        return;
      }
      selectPiece(i);
      return;
    }
    if (chainPiece < 0) {
      selected = -1;
      targets = new Map();
      render();
    }
  }

  function playerHop(from, to, cap) {
    const res = applyHop(board, from, to, cap);
    board = res.board;
    lastFrom = from;
    lastTo = to;
    selected = -1;
    targets = new Map();
    if (cap >= 0) {
      youCaptured += 1;
      sfx("hit");
    } else {
      sfx("move");
    }
    if (res.crowned) sfx("score");
    if (cap >= 0 && !res.crowned && jumpsFrom(board, to).length > 0) {
      chainPiece = to;
      selected = to;
      targets = new Map(jumpsFrom(board, to).map((o) => [o.to, o.cap]));
      setStatus("Chain jump! Keep going with the same piece.", "good");
      render();
      return;
    }
    chainPiece = -1;
    moves += 1;
    plies += 1;
    endPlayerTurn();
  }

  function endPlayerTurn() {
    if (!anyMoves(board, CPU)) { endGame(true, "The CPU has no pieces or moves left."); return; }
    if (plies >= 240) { endGame(null, "240 moves without a result — call it a draw."); return; }
    turn = CPU;
    busy = true;
    setStatus("CPU is thinking...");
    render();
    window.setTimeout(cpuMove, 450 + Math.random() * 250);
  }

  function cpuMove() {
    if (over) { busy = false; return; }
    const t = cpuChoose();
    if (!t) { busy = false; endGame(true, "The CPU has no legal move."); return; }
    board = applyTurn(board, t);
    lastFrom = t.from;
    lastTo = t.to;
    cpuCaptured += t.caps.length;
    plies += 1;
    sfx(t.caps.length > 0 ? "hit" : "tap");
    busy = false;
    turn = YOU;
    if (!anyMoves(board, YOU)) { endGame(false, "You have no pieces or legal moves left."); return; }
    const mustJump = sideHasJump(board, YOU);
    setStatus(t.caps.length > 0
      ? `CPU captured ${t.caps.length} piece${t.caps.length > 1 ? "s" : ""}. Your turn${mustJump ? " — you must jump!" : "."}`
      : `Your turn${mustJump ? " — a jump is mandatory!" : "."}`, t.caps.length > 0 ? "alert" : "");
    render();
  }

  function endGame(won, detail) {
    over = true;
    busy = false;
    selected = -1;
    chainPiece = -1;
    targets = new Map();
    if (won === true) {
      record.wins += 1;
      sfx("win");
      setStatus("You win!", "good");
      els.overlayKicker.textContent = "Board cleared";
      els.overlayTitle.textContent = "You win!";
    } else if (won === false) {
      record.losses += 1;
      sfx("lose");
      setStatus("The CPU wins this one.", "alert");
      els.overlayKicker.textContent = "Out of moves";
      els.overlayTitle.textContent = "CPU wins";
    } else {
      sfx("flip");
      setStatus("Draw.");
      els.overlayKicker.textContent = "Stalemate";
      els.overlayTitle.textContent = "Draw";
    }
    els.overlayText.textContent = `${detail} Captures — you: ${youCaptured}, CPU: ${cpuCaptured}. Record: ${record.wins}W – ${record.losses}L.`;
    saveRecord();
    render();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 800);
  }

  function newGame() {
    board = new Array(64).fill(0);
    for (let i = 0; i < 64; i += 1) {
      if (!playable(i)) continue;
      if (rowOf(i) < 3) board[i] = -1;
      else if (rowOf(i) > 4) board[i] = 1;
    }
    turn = YOU;
    busy = false;
    over = false;
    selected = -1;
    chainPiece = -1;
    targets = new Map();
    moves = 0;
    plies = 0;
    youCaptured = 0;
    cpuCaptured = 0;
    lastFrom = -1;
    lastTo = -1;
    els.overlay.hidden = true;
    setStatus("Your move — emerald goes first. Click a piece.");
    render();
  }

  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  buildBoard();
  newGame();
})();