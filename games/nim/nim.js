/* Nim Match — three rows of matches vs an xor-optimal CPU. */
(function () {
  "use strict";

  const RECORD_KEY = "gameitall-nim-record";
  const ROW_NAMES = ["A", "B", "C"];
  const YOU = 1;
  const CPU = 2;

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    rows: document.querySelector("[data-rows]"),
    left: document.querySelector("[data-left]"),
    wins: document.querySelector("[data-wins]"),
    losses: document.querySelector("[data-losses]"),
    count: document.querySelector("[data-count]"),
    minus: document.querySelector("[data-minus]"),
    plus: document.querySelector("[data-plus]"),
    take: document.querySelector("[data-take]"),
    misere: document.querySelector("[data-misere]"),
    status: document.querySelector("[data-status]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayStart: document.querySelector("[data-overlay-start]"),
    reset: document.querySelector("[data-reset]"),
  };

  let rows = [3, 5, 7];
  let selRow = -1;
  let selCount = 0;
  let turn = YOU;
  let busy = false;
  let over = false;
  let misere = false;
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

  const total = () => rows.reduce((a, b) => a + b, 0);

  function render() {
    els.rows.innerHTML = "";
    rows.forEach((count, r) => {
      const row = document.createElement("div");
      row.className = "nim-row";
      const label = document.createElement("span");
      label.className = "nim-row-label";
      label.innerHTML = `Row ${ROW_NAMES[r]}<strong>${count}</strong>`;
      const matches = document.createElement("div");
      matches.className = "nim-matches";
      if (count === 0) {
        const empty = document.createElement("span");
        empty.className = "nim-empty";
        empty.textContent = "empty";
        matches.appendChild(empty);
      }
      for (let k = 0; k < count; k += 1) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nim-match";
        const marked = selRow === r && k < selCount;
        btn.classList.toggle("is-marked", marked);
        const stick = document.createElement("span");
        stick.className = "nim-stick";
        btn.appendChild(stick);
        btn.setAttribute("aria-label", `Row ${ROW_NAMES[r]}, match ${k + 1}: take ${k + 1} from this row${marked ? ", selected" : ""}`);
        btn.disabled = over || busy || turn !== YOU;
        btn.addEventListener("click", () => selectMatch(r, k + 1));
        matches.appendChild(btn);
      }
      row.append(label, matches);
      els.rows.appendChild(row);
    });
    els.left.textContent = String(total());
    els.wins.textContent = String(record.wins);
    els.losses.textContent = String(record.losses);
    els.count.textContent = String(selCount);
    const locked = over || busy || turn !== YOU;
    els.minus.disabled = locked || selCount <= 0;
    els.plus.disabled = locked || (selRow >= 0 && selCount >= rows[selRow]);
    els.take.disabled = locked || selRow < 0 || selCount < 1 || selCount > rows[selRow];
  }

  function selectMatch(r, count) {
    if (over || busy || turn !== YOU) return;
    selRow = r;
    selCount = count;
    sfx("click");
    setStatus(`Taking ${count} from row ${ROW_NAMES[r]}. Press Take to confirm.`);
    render();
  }

  function step(delta) {
    if (over || busy || turn !== YOU) return;
    if (selRow < 0) {
      const first = rows.findIndex((c) => c > 0);
      if (first < 0) return;
      selRow = first;
      selCount = 1;
    } else {
      selCount = Math.min(rows[selRow], Math.max(0, selCount + delta));
      if (selCount === 0) selRow = -1;
    }
    sfx("tick");
    render();
  }

  function take() {
    if (over || busy || turn !== YOU) return;
    if (selRow < 0 || selCount < 1 || selCount > rows[selRow]) {
      sfx("error");
      setStatus("Pick a row and a count first — click a match or use +.", "alert");
      return;
    }
    const r = selRow;
    const n = selCount;
    rows[r] -= n;
    selRow = -1;
    selCount = 0;
    sfx("whoosh");
    if (total() === 0) { endGame(YOU); return; }
    turn = CPU;
    busy = true;
    setStatus(`You took ${n} from row ${ROW_NAMES[r]}. CPU is thinking...`);
    render();
    window.setTimeout(cpuMove, 450 + Math.random() * 250);
  }

  /* Optimal nim: leave xor 0. Misère endgame: leave an odd number of 1-rows. */
  function cpuChoose() {
    const nonEmpty = rows.map((c, i) => ({ c, i })).filter((x) => x.c > 0);
    const big = nonEmpty.filter((x) => x.c > 1);
    if (misere && big.length <= 1) {
      if (big.length === 0) {
        return { row: nonEmpty[0].i, count: 1 };
      }
      const ones = nonEmpty.length - 1;
      const b = big[0];
      /* Leave an odd number of single-match rows for the player. */
      const leaveOne = ones % 2 === 0;
      return { row: b.i, count: leaveOne ? b.c - 1 : b.c };
    }
    const xor = rows.reduce((a, b) => a ^ b, 0);
    if (xor !== 0) {
      for (const { c, i } of nonEmpty) {
        const target = c ^ xor;
        if (target < c) return { row: i, count: c - target };
      }
    }
    /* Losing position (or no safe move): stall with a small random take. */
    const pick = nonEmpty[Math.floor(Math.random() * nonEmpty.length)];
    return { row: pick.i, count: 1 };
  }

  function cpuMove() {
    if (over) { busy = false; return; }
    const move = cpuChoose();
    rows[move.row] -= move.count;
    busy = false;
    sfx("tap");
    if (total() === 0) { endGame(CPU); return; }
    turn = YOU;
    setStatus(`CPU took ${move.count} from row ${ROW_NAMES[move.row]}. Your turn.`, "");
    render();
  }

  function endGame(lastTaker) {
    over = true;
    busy = false;
    selRow = -1;
    selCount = 0;
    const youWin = misere ? lastTaker === CPU : lastTaker === YOU;
    const rule = misere ? "Misère: taking the last match loses." : "Normal play: taking the last match wins.";
    if (youWin) {
      record.wins += 1;
      sfx("win");
      setStatus("You win the round!", "good");
      els.overlayKicker.textContent = "Round won";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = lastTaker === YOU
        ? `You took the last match. ${rule}`
        : `The CPU was forced to take the last match. ${rule}`;
    } else {
      record.losses += 1;
      sfx("lose");
      setStatus("CPU wins the round.", "alert");
      els.overlayKicker.textContent = "Round lost";
      els.overlayTitle.textContent = "CPU wins";
      els.overlayText.textContent = lastTaker === CPU
        ? `The CPU took the last match. ${rule}`
        : `You took the last match. ${rule}`;
    }
    els.overlayText.textContent += ` Rounds: ${record.wins}W – ${record.losses}L.`;
    saveRecord();
    render();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 700);
  }

  function newGame() {
    rows = Array.from({ length: 3 }, () => 3 + Math.floor(Math.random() * 5));
    /* Avoid a starting xor of 0 so the player always has a winning path. */
    if ((rows[0] ^ rows[1] ^ rows[2]) === 0) rows[2] = rows[2] === 7 ? 6 : rows[2] + 1;
    selRow = -1;
    selCount = 0;
    turn = YOU;
    busy = false;
    over = false;
    els.overlay.hidden = true;
    setStatus(`Your turn. ${misere ? "Misère rules — avoid the last match!" : "Take the last match to win."} Click a match to choose a count.`);
    render();
  }

  function toggleMisere() {
    misere = !misere;
    els.misere.textContent = `Misère: ${misere ? "on" : "off"}`;
    els.misere.setAttribute("aria-pressed", String(misere));
    sfx("click");
    newGame();
  }

  els.take.addEventListener("click", take);
  els.minus.addEventListener("click", () => step(-1));
  els.plus.addEventListener("click", () => step(1));
  els.misere.addEventListener("click", toggleMisere);
  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  window.addEventListener("keydown", (event) => {
    const onButton = event.target && event.target.tagName === "BUTTON";
    if (event.key === "Enter" && !els.take.disabled && !onButton) { event.preventDefault(); take(); }
    if (event.key === "+" || event.key === "=") step(1);
    if (event.key === "-") step(-1);
  });

  newGame();
})();