/* Star Whack — 30 seconds of whacking stars, dodging bombs. */
(function () {
  "use strict";

  const boardEl = document.querySelector("[data-board]");
  const restartButton = document.querySelector("[data-restart]");
  const overlay = document.querySelector("[data-overlay]");
  const overlayTitle = document.querySelector("[data-overlay-title]");
  const overlayText = document.querySelector("[data-overlay-text]");
  const overlayStart = document.querySelector("[data-overlay-start]");
  const scoreEl = document.querySelector("[data-score]");
  const bestEl = document.querySelector("[data-best]");
  const timeEl = document.querySelector("[data-time]");
  const statusEl = document.querySelector("[data-status]");

  const HOLES = 9;
  const ROUND_MS = 30000;
  const BEST_KEY = "gameitall-whack-best";

  let score = 0;
  let best = 0;
  let streak = 0;
  let running = false;
  let endAt = 0;
  let spawnTimer = null;
  let tickTimer = null;
  const holes = [];
  const active = new Array(HOLES).fill(null); // {type, timeout}

  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* ignore */ }

  function buildUi() {
    for (let i = 0; i < HOLES; i += 1) {
      const hole = document.createElement("button");
      hole.type = "button";
      hole.className = "whack-hole";
      hole.setAttribute("aria-label", "Hole " + (i + 1) + ", empty");
      const critter = document.createElement("span");
      critter.className = "whack-critter";
      critter.setAttribute("aria-hidden", "true");
      hole.appendChild(critter);
      hole.addEventListener("click", () => whack(i));
      boardEl.appendChild(hole);
      holes.push(hole);
    }
  }

  function setStatus(text, tone) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function renderScore() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
  }

  function clearHole(i) {
    const entry = active[i];
    if (!entry) return;
    clearTimeout(entry.timeout);
    active[i] = null;
    const hole = holes[i];
    hole.classList.remove("is-up", "is-star", "is-gold", "is-bomb", "is-hit");
    hole.firstElementChild.textContent = "";
    hole.setAttribute("aria-label", "Hole " + (i + 1) + ", empty");
  }

  function spawn() {
    if (!running) return;
    const free = [];
    for (let i = 0; i < HOLES; i += 1) if (!active[i]) free.push(i);
    if (free.length) {
      const i = free[Math.floor(Math.random() * free.length)];
      const roll = Math.random();
      const type = roll < 0.16 ? "bomb" : roll < 0.28 ? "gold" : "star";
      const elapsed = ROUND_MS - (endAt - Date.now());
      const life = Math.max(520, 1000 - elapsed / 45);
      const hole = holes[i];
      hole.classList.add("is-up", "is-" + type);
      hole.firstElementChild.textContent = type === "bomb" ? "✹" : "★";
      hole.setAttribute("aria-label", "Hole " + (i + 1) + ", " + (type === "bomb" ? "bomb, avoid" : type === "gold" ? "gold star" : "star"));
      active[i] = {
        type,
        timeout: setTimeout(() => {
          if (active[i] && active[i].type !== "bomb" && running) streak = 0;
          clearHole(i);
        }, life)
      };
    }
    const elapsed = ROUND_MS - (endAt - Date.now());
    const next = Math.max(300, 720 - elapsed / 60);
    spawnTimer = setTimeout(spawn, next);
  }

  function whack(i) {
    if (!running) return;
    const entry = active[i];
    if (!entry) {
      window.GameSfx && GameSfx.play("tap");
      return;
    }
    const hole = holes[i];
    if (entry.type === "bomb") {
      score = Math.max(0, score - 20);
      streak = 0;
      window.GameSfx && GameSfx.play("error");
      setStatus("Bomb! -20 points.", "alert");
      hole.classList.add("is-hit");
      boardEl.classList.remove("is-shake");
      void boardEl.offsetWidth;
      boardEl.classList.add("is-shake");
    } else {
      streak += 1;
      const base = entry.type === "gold" ? 30 : 10;
      const bonus = Math.min(10, Math.max(0, streak - 1) * 2);
      score += base + bonus;
      window.GameSfx && GameSfx.play(entry.type === "gold" ? "score" : "pop");
      setStatus((entry.type === "gold" ? "Gold star! +" : "Hit! +") + (base + bonus) + (streak > 1 ? " (streak x" + streak + ")" : ""), "good");
      hole.classList.add("is-hit");
    }
    renderScore();
    clearTimeout(entry.timeout);
    active[i] = null;
    setTimeout(() => {
      hole.classList.remove("is-up", "is-star", "is-gold", "is-bomb", "is-hit");
      hole.firstElementChild.textContent = "";
      hole.setAttribute("aria-label", "Hole " + (i + 1) + ", empty");
    }, 130);
  }

  function tick() {
    if (!running) return;
    const left = Math.max(0, endAt - Date.now());
    timeEl.textContent = String(Math.ceil(left / 1000));
    if (left <= 0) endRound();
  }

  function start() {
    for (let i = 0; i < HOLES; i += 1) clearHole(i);
    score = 0;
    streak = 0;
    running = true;
    endAt = Date.now() + ROUND_MS;
    overlay.hidden = true;
    renderScore();
    timeEl.textContent = "30";
    setStatus("Go! Whack the stars.", "good");
    clearTimeout(spawnTimer);
    clearInterval(tickTimer);
    spawnTimer = setTimeout(spawn, 400);
    tickTimer = setInterval(tick, 200);
  }

  function endRound() {
    running = false;
    clearTimeout(spawnTimer);
    clearInterval(tickTimer);
    for (let i = 0; i < HOLES; i += 1) clearHole(i);
    timeEl.textContent = "0";
    const isBest = score > best;
    if (isBest) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* ignore */ }
      window.GameSfx && GameSfx.play("win");
      setStatus("New best: " + score + "!", "good");
    } else {
      window.GameSfx && GameSfx.play("lose");
      setStatus("Time! You scored " + score + ".", "");
    }
    renderScore();
    overlayTitle.textContent = isBest ? "New best score!" : "Time's up";
    overlayText.textContent = "You scored " + score + " point" + (score === 1 ? "" : "s") + ". Best: " + best + ".";
    overlayStart.textContent = "Play again";
    overlay.hidden = false;
  }

  document.addEventListener("keydown", (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= 9) whack(n - 1);
  });
  restartButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); start(); });
  overlayStart.addEventListener("click", start);
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));

  buildUi();
  renderScore();
})();