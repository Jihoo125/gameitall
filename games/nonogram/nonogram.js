/* Picross Mini — 5x5 nonogram puzzles from number clues. */
(function () {
  "use strict";
  const wrap = document.querySelector("[data-board]");
  const modeButton = document.querySelector("[data-mode]");
  const newButton = document.querySelector("[data-new]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const solvedEl = document.querySelector("[data-solved]");
  const movesEl = document.querySelector("[data-moves]");
  const statusEl = document.querySelector("[data-status]");

  const S = 5;
  const SOLVED_KEY = "gameitall-nonogram-solved";
  let solution = [], cellsState = [], rowClues = [], colClues = [];
  let moves = 0, done = false, markMode = false;
  let solved = 0;
  try { solved = Number(localStorage.getItem(SOLVED_KEY)) || 0; } catch {}

  const cellEls = [];
  const rowClueEls = [];
  const colClueEls = [];

  function runs(line) {
    const out = [];
    let n = 0;
    for (const v of line) {
      if (v) n += 1;
      else if (n) { out.push(n); n = 0; }
    }
    if (n) out.push(n);
    return out.length ? out : [0];
  }

  function buildUi() {
    wrap.style.gridTemplateColumns = "auto repeat(" + S + ", 1fr)";
    const corner = document.createElement("div");
    corner.className = "ng-corner";
    wrap.appendChild(corner);
    for (let c = 0; c < S; c += 1) {
      const el = document.createElement("div");
      el.className = "ng-clue ng-col-clue";
      wrap.appendChild(el);
      colClueEls.push(el);
    }
    for (let r = 0; r < S; r += 1) {
      const clue = document.createElement("div");
      clue.className = "ng-clue ng-row-clue";
      wrap.appendChild(clue);
      rowClueEls.push(clue);
      for (let c = 0; c < S; c += 1) {
        const i = r * S + c;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ng-cell";
        btn.addEventListener("click", () => tap(i, markMode));
        btn.addEventListener("contextmenu", (e) => { e.preventDefault(); tap(i, true); });
        wrap.appendChild(btn);
        cellEls.push(btn);
      }
    }
  }

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function clueText(list) { return list.join(" "); }

  function lineSatisfied(current, clue) {
    return clueText(runs(current)) === clueText(clue);
  }

  function render() {
    cellEls.forEach((el, i) => {
      el.classList.toggle("is-filled", cellsState[i] === 1);
      el.classList.toggle("is-marked", cellsState[i] === 2);
      el.disabled = done;
      const label = cellsState[i] === 1 ? "filled" : cellsState[i] === 2 ? "marked empty" : "blank";
      el.setAttribute("aria-label", "Row " + (Math.floor(i / S) + 1) + " column " + (i % S + 1) + ", " + label);
    });
    for (let r = 0; r < S; r += 1) {
      const cur = cellsState.slice(r * S, r * S + S).map((v) => v === 1);
      rowClueEls[r].textContent = clueText(rowClues[r]);
      rowClueEls[r].classList.toggle("is-done", lineSatisfied(cur, rowClues[r]));
    }
    for (let c = 0; c < S; c += 1) {
      const cur = Array.from({ length: S }, (_, r) => cellsState[r * S + c] === 1);
      colClueEls[c].textContent = clueText(colClues[c]);
      colClueEls[c].classList.toggle("is-done", lineSatisfied(cur, colClues[c]));
    }
    solvedEl.textContent = String(solved);
    movesEl.textContent = String(moves);
  }

  function newPuzzle() {
    do {
      solution = Array.from({ length: S * S }, () => Math.random() < 0.55);
    } while (solution.every((v) => !v) || solution.every(Boolean));
    rowClues = [];
    colClues = [];
    for (let r = 0; r < S; r += 1) rowClues.push(runs(solution.slice(r * S, r * S + S)));
    for (let c = 0; c < S; c += 1) colClues.push(runs(Array.from({ length: S }, (_, r) => solution[r * S + c])));
    cellsState = new Array(S * S).fill(0);
    moves = 0;
    done = false;
    overlay.hidden = true;
    setStatus("Read the clues and fill the picture.", "");
    render();
  }

  function checkWin() {
    for (let r = 0; r < S; r += 1) {
      const cur = cellsState.slice(r * S, r * S + S).map((v) => v === 1);
      if (!lineSatisfied(cur, rowClues[r])) return false;
    }
    for (let c = 0; c < S; c += 1) {
      const cur = Array.from({ length: S }, (_, r) => cellsState[r * S + c] === 1);
      if (!lineSatisfied(cur, colClues[c])) return false;
    }
    return true;
  }

  function tap(i, mark) {
    if (done) return;
    if (mark) cellsState[i] = cellsState[i] === 2 ? 0 : 2;
    else cellsState[i] = cellsState[i] === 1 ? 0 : 1;
    moves += 1;
    window.GameSfx && GameSfx.play(mark ? "tick" : "tap");
    if (checkWin()) {
      done = true;
      solved += 1;
      try { localStorage.setItem(SOLVED_KEY, String(solved)); } catch {}
      window.GameSfx && GameSfx.play("win");
      setStatus("Picture complete in " + moves + " moves!", "good");
      oTitle.textContent = "Picture complete!";
      oText.textContent = "Solved in " + moves + " moves. Total pictures: " + solved + ".";
      setTimeout(() => { if (done) overlay.hidden = false; }, 550);
    }
    render();
  }

  modeButton.addEventListener("click", () => {
    markMode = !markMode;
    modeButton.setAttribute("aria-pressed", String(markMode));
    modeButton.textContent = markMode ? "Fill mode" : "Mark mode";
    window.GameSfx && GameSfx.play("click");
  });
  newButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newPuzzle(); });
  oStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newPuzzle(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  buildUi();
  newPuzzle();
})();