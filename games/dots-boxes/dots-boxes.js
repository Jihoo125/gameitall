/* Dots and Boxes — 5x5 boxes vs a chain-aware CPU. */
(function () {
  "use strict";

  const BOXES = 5;
  const DOTS = BOXES + 1;
  const GRID = DOTS * 2 - 1; // 11x11 tracks: dots, edges and boxes
  const YOU = 1;
  const CPU = 2;
  const RECORD_KEY = "gameitall-dots-boxes-record";
  const TOTAL_EDGES = 2 * BOXES * DOTS; // 60

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    board: document.querySelector("[data-board]"),
    youScore: document.querySelector("[data-you-score]"),
    cpuScore: document.querySelector("[data-cpu-score]"),
    edgesLeft: document.querySelector("[data-edges-left]"),
    status: document.querySelector("[data-status]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayStart: document.querySelector("[data-overlay-start]"),
    reset: document.querySelector("[data-reset]"),
  };

  /* Edge ids: horizontal h(r,c) r in 0..5, c in 0..4 -> r*5+c;
     vertical v(r,c) r in 0..4, c in 0..5 -> 30 + r*6+c. */
  const H_COUNT = DOTS * BOXES; // 30
  let edges = [];   // 0 unclaimed, YOU, CPU
  let boxes = [];   // 0 open, YOU, CPU (25)
  let edgeEls = [];
  let boxEls = [];
  let turn = YOU;
  let busy = false;
  let over = false;
  let lastEdge = -1;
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

  const hId = (r, c) => r * BOXES + c;
  const vId = (r, c) => H_COUNT + r * DOTS + c;
  const boxEdges = (br, bc) => [hId(br, bc), hId(br + 1, bc), vId(br, bc), vId(br, bc + 1)];
  const boxIndex = (br, bc) => br * BOXES + bc;

  function edgeBoxes(e) {
    const out = [];
    if (e < H_COUNT) {
      const r = Math.floor(e / BOXES);
      const c = e % BOXES;
      if (r > 0) out.push(boxIndex(r - 1, c));
      if (r < BOXES) out.push(boxIndex(r, c));
    } else {
      const k = e - H_COUNT;
      const r = Math.floor(k / DOTS);
      const c = k % DOTS;
      if (c > 0) out.push(boxIndex(r, c - 1));
      if (c < BOXES) out.push(boxIndex(r, c));
    }
    return out;
  }

  function sidesTaken(bi) {
    const br = Math.floor(bi / BOXES);
    const bc = bi % BOXES;
    return boxEdges(br, bc).filter((e) => edges[e] !== 0).length;
  }

  function buildBoard() {
    els.board.innerHTML = "";
    edgeEls = new Array(TOTAL_EDGES).fill(null);
    boxEls = new Array(BOXES * BOXES).fill(null);
    for (let gr = 0; gr < GRID; gr += 1) {
      for (let gc = 0; gc < GRID; gc += 1) {
        const evenR = gr % 2 === 0;
        const evenC = gc % 2 === 0;
        if (evenR && evenC) {
          const dot = document.createElement("span");
          dot.className = "db-dot";
          dot.setAttribute("aria-hidden", "true");
          els.board.appendChild(dot);
        } else if (evenR && !evenC) {
          const e = hId(gr / 2, (gc - 1) / 2);
          const btn = makeEdge(e, "h", gr / 2, (gc - 1) / 2);
          els.board.appendChild(btn);
          edgeEls[e] = btn;
        } else if (!evenR && evenC) {
          const e = vId((gr - 1) / 2, gc / 2);
          const btn = makeEdge(e, "v", (gr - 1) / 2, gc / 2);
          els.board.appendChild(btn);
          edgeEls[e] = btn;
        } else {
          const bi = boxIndex((gr - 1) / 2, (gc - 1) / 2);
          const box = document.createElement("div");
          box.className = "db-box";
          box.setAttribute("aria-label", `Box row ${(gr - 1) / 2 + 1}, column ${(gc - 1) / 2 + 1}: open`);
          els.board.appendChild(box);
          boxEls[bi] = box;
        }
      }
    }
  }

  function makeEdge(e, orient, r, c) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `db-edge db-${orient}`;
    btn.dataset.edge = String(e);
    btn.setAttribute("aria-label", `${orient === "h" ? "Horizontal" : "Vertical"} edge at row ${r + 1}, column ${c + 1}: unclaimed`);
    btn.addEventListener("click", () => tap(e));
    return btn;
  }

  function render() {
    let you = 0;
    let cpu = 0;
    let left = 0;
    edges.forEach((v, e) => {
      const el = edgeEls[e];
      el.classList.toggle("is-you", v === YOU);
      el.classList.toggle("is-cpu", v === CPU);
      el.classList.toggle("is-last", e === lastEdge);
      el.disabled = v !== 0 || over || busy || turn !== YOU;
      if (v === 0) left += 1;
      const base = el.getAttribute("aria-label").split(":")[0];
      el.setAttribute("aria-label", `${base}: ${v === YOU ? "yours" : v === CPU ? "CPU" : "unclaimed"}`);
    });
    boxes.forEach((v, bi) => {
      const el = boxEls[bi];
      el.classList.toggle("is-you", v === YOU);
      el.classList.toggle("is-cpu", v === CPU);
      el.textContent = v === YOU ? "Y" : v === CPU ? "C" : "";
      if (v === YOU) you += 1;
      if (v === CPU) cpu += 1;
      const br = Math.floor(bi / BOXES) + 1;
      const bc = (bi % BOXES) + 1;
      el.setAttribute("aria-label", `Box row ${br}, column ${bc}: ${v === YOU ? "yours" : v === CPU ? "CPU" : `open, ${sidesTaken(bi)} sides taken`}`);
    });
    els.youScore.textContent = String(you);
    els.cpuScore.textContent = String(cpu);
    els.edgesLeft.textContent = String(left);
    return { you, cpu, left };
  }

  /* Claim an edge; returns number of boxes completed. */
  function claim(e, side) {
    edges[e] = side;
    lastEdge = e;
    let scored = 0;
    for (const bi of edgeBoxes(e)) {
      if (boxes[bi] === 0 && sidesTaken(bi) === 4) {
        boxes[bi] = side;
        scored += 1;
      }
    }
    return scored;
  }

  function freeEdges() {
    const out = [];
    for (let e = 0; e < TOTAL_EDGES; e += 1) if (edges[e] === 0) out.push(e);
    return out;
  }

  /* Edges that complete a box right now. */
  function scoringEdges() {
    return freeEdges().filter((e) => edgeBoxes(e).some((bi) => boxes[bi] === 0 && sidesTaken(bi) === 3));
  }

  /* Edges that do NOT create a third side on any box. */
  function safeEdges() {
    return freeEdges().filter((e) => edgeBoxes(e).every((bi) => boxes[bi] !== 0 || sidesTaken(bi) < 2));
  }

  function tap(e) {
    if (over || busy || turn !== YOU || edges[e] !== 0) return;
    const scored = claim(e, YOU);
    if (scored > 0) {
      sfx("score");
      setStatus(`Box! You scored ${scored} — go again.`, "good");
      const state = render();
      if (state.left === 0) endGame();
      return;
    }
    sfx("tap");
    turn = CPU;
    busy = true;
    setStatus("CPU is thinking...");
    render();
    window.setTimeout(cpuTurn, 450 + Math.random() * 250);
  }

  function cpuPick() {
    const scoring = scoringEdges();
    if (scoring.length > 0) return scoring[0];
    const safe = safeEdges();
    if (safe.length > 0) return safe[Math.floor(Math.random() * safe.length)];
    /* All moves give something away: open the shortest chain. */
    const open = freeEdges();
    let best = open[0];
    let bestCost = Infinity;
    for (const e of open) {
      const cost = chainCost(e);
      if (cost < bestCost) { bestCost = cost; best = e; }
    }
    return best;
  }

  /* Estimate how many boxes this sacrifice hands over by simulating greedy take-all. */
  function chainCost(e) {
    const savedEdges = edges.slice();
    const savedBoxes = boxes.slice();
    let given = 0;
    let cur = e;
    for (;;) {
      edges[cur] = CPU;
      let scored = 0;
      for (const bi of edgeBoxes(cur)) {
        if (boxes[bi] === 0 && sidesTaken(bi) === 4) { boxes[bi] = YOU; scored += 1; }
      }
      given += scored;
      const next = scoringEdges();
      if (next.length === 0) break;
      cur = next[0];
      if (given > 25) break;
    }
    edges = savedEdges;
    boxes = savedBoxes;
    return given;
  }

  function cpuTurn() {
    if (over) { busy = false; return; }
    const e = cpuPick();
    const scored = claim(e, CPU);
    if (scored > 0) {
      sfx("hit");
      setStatus(`CPU completed ${scored} box${scored > 1 ? "es" : ""} and goes again.`, "alert");
      const state = render();
      if (state.left === 0) { endGame(); return; }
      window.setTimeout(cpuTurn, 450 + Math.random() * 200);
      return;
    }
    sfx("move");
    turn = YOU;
    busy = false;
    setStatus("Your turn — claim an edge.");
    render();
  }

  function endGame() {
    over = true;
    busy = false;
    const { you, cpu } = render();
    if (you > cpu) {
      record.wins += 1;
      sfx("win");
      setStatus(`You win ${you}–${cpu}!`, "good");
      els.overlayKicker.textContent = "Most boxes";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = `Final score ${you}–${cpu} across 25 boxes.`;
    } else if (cpu > you) {
      record.losses += 1;
      sfx("lose");
      setStatus(`CPU wins ${cpu}–${you}.`, "alert");
      els.overlayKicker.textContent = "Outmaneuvered";
      els.overlayTitle.textContent = "CPU wins";
      els.overlayText.textContent = `Final score ${cpu}–${you}. Force the CPU to open chains first.`;
    } else {
      sfx("flip");
      setStatus(`Draw at ${you}–${cpu}.`);
      els.overlayKicker.textContent = "Split evenly";
      els.overlayTitle.textContent = "Draw";
      els.overlayText.textContent = `Both sides claimed ${you} boxes.`;
    }
    els.overlayText.textContent += ` Record: ${record.wins}W – ${record.losses}L.`;
    saveRecord();
    render();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 800);
  }

  function newGame() {
    edges = new Array(TOTAL_EDGES).fill(0);
    boxes = new Array(BOXES * BOXES).fill(0);
    turn = YOU;
    busy = false;
    over = false;
    lastEdge = -1;
    els.overlay.hidden = true;
    setStatus("Your turn — click an edge between two dots.");
    render();
  }

  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  buildBoard();
  newGame();
})();