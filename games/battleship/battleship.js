/* Battleship — place five ships, then trade shots with a hunting CPU. */
(function () {
  "use strict";

  const SIZE = 8;
  const SHIP_SIZES = [4, 3, 3, 2, 2];
  const SHIP_NAMES = ["Carrier", "Cruiser", "Submarine", "Destroyer", "Patrol boat"];
  const RECORD_KEY = "gameitall-battleship-record";
  const LETTERS = "ABCDEFGH";

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    own: document.querySelector("[data-own-board]"),
    enemy: document.querySelector("[data-enemy-board]"),
    shots: document.querySelector("[data-shots]"),
    hits: document.querySelector("[data-hits]"),
    enemyLeft: document.querySelector("[data-enemy-left]"),
    fleetLeft: document.querySelector("[data-fleet-left]"),
    status: document.querySelector("[data-status]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayStart: document.querySelector("[data-overlay-start]"),
    reset: document.querySelector("[data-reset]"),
    autoplace: document.querySelector("[data-autoplace]"),
    rotate: document.querySelector("[data-rotate]"),
  };

  let record = { wins: 0, losses: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (saved && typeof saved.wins === "number") record = saved;
  } catch { /* ignore */ }

  let phase = "place"; // place | battle | over
  let horizontal = true;
  let playerFleet = [];
  let enemyFleet = [];
  let placedCount = 0;
  let playerShots = []; // shots on enemy waters: "" | "hit" | "miss"
  let enemyShots = [];  // shots on player waters
  let shots = 0;
  let hits = 0;
  let cpuBusy = false;
  let cpuHits = [];     // unresolved hit cells on player board
  let cpuQueue = [];    // candidate cells adjacent to unresolved hits

  const ownCells = [];
  const enemyCells = [];

  const idx = (r, c) => r * SIZE + c;
  const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  const coordName = (i) => `${LETTERS[i % SIZE]}${Math.floor(i / SIZE) + 1}`;

  function setStatus(text, tone) {
    els.status.textContent = text;
    els.status.classList.toggle("is-good", tone === "good");
    els.status.classList.toggle("is-alert", tone === "alert");
  }

  function saveRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  }

  function shipCells(r, c, size, horiz) {
    const cells = [];
    for (let k = 0; k < size; k += 1) {
      const rr = horiz ? r : r + k;
      const cc = horiz ? c + k : c;
      if (!inBounds(rr, cc)) return null;
      cells.push(idx(rr, cc));
    }
    return cells;
  }

  function occupied(fleet) {
    const set = new Set();
    fleet.forEach((ship) => ship.cells.forEach((c) => set.add(c)));
    return set;
  }

  function randomFleet() {
    const fleet = [];
    for (let s = 0; s < SHIP_SIZES.length; s += 1) {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        const horiz = Math.random() < 0.5;
        const cells = shipCells(
          Math.floor(Math.random() * SIZE),
          Math.floor(Math.random() * SIZE),
          SHIP_SIZES[s],
          horiz
        );
        if (!cells) continue;
        const taken = occupied(fleet);
        if (cells.some((c) => taken.has(c))) continue;
        fleet.push({ name: SHIP_NAMES[s], size: SHIP_SIZES[s], cells, hits: 0 });
        break;
      }
    }
    return fleet;
  }

  function buildBoards() {
    els.own.innerHTML = "";
    els.enemy.innerHTML = "";
    ownCells.length = 0;
    enemyCells.length = 0;
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      const own = document.createElement("button");
      own.type = "button";
      own.className = "bs-cell";
      own.addEventListener("click", () => tapOwn(i));
      own.addEventListener("mouseenter", () => previewAt(i));
      own.addEventListener("mouseleave", clearPreview);
      els.own.appendChild(own);
      ownCells.push(own);

      const enemy = document.createElement("button");
      enemy.type = "button";
      enemy.className = "bs-cell";
      enemy.addEventListener("click", () => fireAt(i));
      els.enemy.appendChild(enemy);
      enemyCells.push(enemy);
    }
  }

  function clearPreview() {
    ownCells.forEach((cell) => cell.classList.remove("is-preview", "is-blocked"));
  }

  function previewAt(i) {
    if (phase !== "place" || placedCount >= SHIP_SIZES.length) return;
    clearPreview();
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const cells = shipCells(r, c, SHIP_SIZES[placedCount], horizontal);
    const taken = occupied(playerFleet);
    const valid = cells && !cells.some((x) => taken.has(x));
    const marks = cells || [i];
    marks.forEach((x) => ownCells[x].classList.add(valid ? "is-preview" : "is-blocked"));
  }

  function renderOwn() {
    const taken = occupied(playerFleet);
    const sunkCells = new Set();
    playerFleet.forEach((ship) => {
      if (ship.hits >= ship.size) ship.cells.forEach((c) => sunkCells.add(c));
    });
    ownCells.forEach((cell, i) => {
      cell.classList.toggle("is-ship", taken.has(i) && !sunkCells.has(i) && enemyShots[i] !== "hit");
      cell.classList.toggle("is-hit", enemyShots[i] === "hit" && !sunkCells.has(i));
      cell.classList.toggle("is-sunk", sunkCells.has(i));
      cell.classList.toggle("is-miss", enemyShots[i] === "miss");
      const state = sunkCells.has(i) ? "sunk ship"
        : enemyShots[i] === "hit" ? "ship, hit"
        : enemyShots[i] === "miss" ? "enemy miss"
        : taken.has(i) ? "your ship" : "empty water";
      cell.setAttribute("aria-label", `Your grid ${coordName(i)}: ${state}`);
      cell.disabled = phase === "over";
    });
  }

  function renderEnemy() {
    const sunkCells = new Set();
    enemyFleet.forEach((ship) => {
      if (ship.hits >= ship.size) ship.cells.forEach((c) => sunkCells.add(c));
    });
    const taken = occupied(enemyFleet);
    enemyCells.forEach((cell, i) => {
      cell.classList.toggle("is-hit", playerShots[i] === "hit" && !sunkCells.has(i));
      cell.classList.toggle("is-sunk", sunkCells.has(i));
      cell.classList.toggle("is-miss", playerShots[i] === "miss");
      cell.classList.toggle("is-reveal", phase === "over" && taken.has(i) && !playerShots[i]);
      const state = sunkCells.has(i) ? "sunk enemy ship"
        : playerShots[i] === "hit" ? "hit"
        : playerShots[i] === "miss" ? "miss"
        : phase === "over" && taken.has(i) ? "revealed enemy ship" : "unexplored";
      cell.setAttribute("aria-label", `Enemy grid ${coordName(i)}: ${state}`);
      cell.disabled = phase !== "battle" || cpuBusy || Boolean(playerShots[i]);
    });
  }

  function updateHud() {
    els.shots.textContent = String(shots);
    els.hits.textContent = String(hits);
    els.enemyLeft.textContent = String(enemyFleet.filter((s) => s.hits < s.size).length);
    els.fleetLeft.textContent = String(playerFleet.filter((s) => s.hits < s.size).length);
  }

  function render() {
    renderOwn();
    renderEnemy();
    updateHud();
    els.autoplace.disabled = phase !== "place";
    els.rotate.disabled = phase !== "place";
  }

  function tapOwn(i) {
    if (phase !== "place" || placedCount >= SHIP_SIZES.length) return;
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const size = SHIP_SIZES[placedCount];
    const cells = shipCells(r, c, size, horizontal);
    const taken = occupied(playerFleet);
    if (!cells || cells.some((x) => taken.has(x))) {
      sfx("error");
      setStatus("That ship does not fit there — try another cell or rotate.", "alert");
      return;
    }
    playerFleet.push({ name: SHIP_NAMES[placedCount], size, cells, hits: 0 });
    placedCount += 1;
    sfx("pop");
    clearPreview();
    if (placedCount >= SHIP_SIZES.length) {
      startBattle();
    } else {
      setStatus(`Placed ${SHIP_NAMES[placedCount - 1]}. Next: ${SHIP_NAMES[placedCount]} (${SHIP_SIZES[placedCount]} cells).`, "good");
    }
    render();
  }

  function autoPlace() {
    if (phase !== "place") return;
    playerFleet = randomFleet();
    placedCount = SHIP_SIZES.length;
    sfx("whoosh");
    clearPreview();
    startBattle();
    render();
  }

  function rotate() {
    if (phase !== "place") return;
    horizontal = !horizontal;
    sfx("click");
    setStatus(`Orientation: ${horizontal ? "horizontal" : "vertical"}. Placing ${SHIP_NAMES[placedCount]} (${SHIP_SIZES[placedCount]} cells).`);
  }

  function startBattle() {
    phase = "battle";
    setStatus("Fleet ready! Fire at the enemy waters.", "good");
  }

  function applyShot(fleet, shotsArr, i) {
    const ship = fleet.find((s) => s.cells.includes(i));
    if (ship) {
      ship.hits += 1;
      shotsArr[i] = "hit";
      return { hit: true, sunk: ship.hits >= ship.size, ship };
    }
    shotsArr[i] = "miss";
    return { hit: false, sunk: false, ship: null };
  }

  function fleetDestroyed(fleet) {
    return fleet.every((s) => s.hits >= s.size);
  }

  function fireAt(i) {
    if (phase !== "battle" || cpuBusy || playerShots[i]) return;
    shots += 1;
    const result = applyShot(enemyFleet, playerShots, i);
    if (result.hit) {
      hits += 1;
      sfx(result.sunk ? "score" : "hit");
      setStatus(result.sunk ? `Direct hit — you sunk their ${result.ship.name}!` : `Hit at ${coordName(i)}!`, "good");
    } else {
      sfx("tap");
      setStatus(`Miss at ${coordName(i)}. Enemy is taking aim...`);
    }
    render();
    if (fleetDestroyed(enemyFleet)) { endGame(true); return; }
    cpuBusy = true;
    render();
    window.setTimeout(cpuTurn, 450 + Math.random() * 250);
  }

  /* CPU: parity hunt, then chase adjacent cells around unresolved hits. */
  function neighbors(i) {
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const out = [];
    if (r > 0) out.push(i - SIZE);
    if (r < SIZE - 1) out.push(i + SIZE);
    if (c > 0) out.push(i - 1);
    if (c < SIZE - 1) out.push(i + 1);
    return out;
  }

  function cpuPick() {
    cpuQueue = cpuQueue.filter((i) => !enemyShots[i]);
    if (cpuQueue.length > 0) {
      return cpuQueue.splice(Math.floor(Math.random() * cpuQueue.length), 1)[0];
    }
    const open = [];
    for (let i = 0; i < SIZE * SIZE; i += 1) if (!enemyShots[i]) open.push(i);
    const parity = open.filter((i) => (Math.floor(i / SIZE) + (i % SIZE)) % 2 === 0);
    const pool = parity.length > 0 ? parity : open;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function cpuTurn() {
    if (phase !== "battle") { cpuBusy = false; return; }
    const i = cpuPick();
    const result = applyShot(playerFleet, enemyShots, i);
    if (result.hit) {
      cpuHits.push(i);
      if (result.sunk) {
        const sunkSet = new Set(result.ship.cells);
        cpuHits = cpuHits.filter((h) => !sunkSet.has(h));
        cpuQueue = [];
        cpuHits.forEach((h) => neighbors(h).forEach((n) => {
          if (!enemyShots[n] && !cpuQueue.includes(n)) cpuQueue.push(n);
        }));
        sfx("error");
        setStatus(`Enemy sunk your ${result.ship.name} at ${coordName(i)}! Your turn.`, "alert");
      } else {
        neighbors(i).forEach((n) => {
          if (!enemyShots[n] && !cpuQueue.includes(n)) cpuQueue.push(n);
        });
        sfx("hit");
        setStatus(`Enemy hit your fleet at ${coordName(i)}. Your turn — fire back.`, "alert");
      }
    } else {
      sfx("tap");
      setStatus(`Enemy missed at ${coordName(i)}. Your turn.`);
    }
    cpuBusy = false;
    render();
    if (fleetDestroyed(playerFleet)) endGame(false);
  }

  function endGame(won) {
    phase = "over";
    cpuBusy = false;
    if (won) {
      record.wins += 1;
      sfx("win");
      setStatus("Enemy fleet destroyed!", "good");
      els.overlayKicker.textContent = "Victory at sea";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = `All five enemy ships sunk in ${shots} shots (${hits} hits, ${Math.round((hits / Math.max(shots, 1)) * 100)}% accuracy).`;
    } else {
      record.losses += 1;
      sfx("lose");
      setStatus("Your fleet was destroyed.", "alert");
      els.overlayKicker.textContent = "Fleet lost";
      els.overlayTitle.textContent = "Defeat";
      els.overlayText.textContent = `The enemy sank your last ship. You landed ${hits} hits in ${shots} shots — the enemy positions are revealed.`;
    }
    saveRecord();
    render();
    window.setTimeout(() => { if (phase === "over") els.overlay.hidden = false; }, 800);
  }

  function newGame() {
    phase = "place";
    horizontal = true;
    playerFleet = [];
    enemyFleet = randomFleet();
    placedCount = 0;
    playerShots = new Array(SIZE * SIZE).fill("");
    enemyShots = new Array(SIZE * SIZE).fill("");
    shots = 0;
    hits = 0;
    cpuBusy = false;
    cpuHits = [];
    cpuQueue = [];
    els.overlay.hidden = true;
    clearPreview();
    render();
    setStatus(`Place your ${SHIP_NAMES[0]} (${SHIP_SIZES[0]} cells). Click a start cell; R rotates. Or auto-place.`);
  }

  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });
  els.autoplace.addEventListener("click", autoPlace);
  els.rotate.addEventListener("click", rotate);

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  window.addEventListener("keydown", (event) => {
    if (event.key === "r" || event.key === "R") rotate();
  });

  buildBoards();
  newGame();
})();