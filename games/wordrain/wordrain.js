/* Word Rain — type falling words before they land. */
(function () {
  "use strict";
  const field = document.querySelector("[data-field]");
  const input = document.querySelector("[data-input]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const scoreEl = document.querySelector("[data-score]");
  const bestEl = document.querySelector("[data-best]");
  const livesEl = document.querySelector("[data-lives]");
  const statusEl = document.querySelector("[data-status]");

  const WORDS = ("spark river cloud stone flame frost bloom drift gleam swift brave calm dusk dawn ember flare glow " +
    "haven iris jade kite lume moss nova opal peak quest rune sage tide umber vivid wave yield zest " +
    "comet orbit lunar solar prism quill maple cedar birch coral pearl amber onyx ivory cobalt " +
    "rocket planet meteor galaxy nebula quasar pulsar cosmos astro lunar zenith apex summit crest " +
    "anchor beacon harbor lantern compass voyage regatta lagoon atoll reef shoal current rapids " +
    "falcon heron raven swift finch crane egret osprey kestrel condor magpie oriole toucan").split(/\s+/);
  const BEST_KEY = "gameitall-wordrain-best";

  let running = false, raf = null, last = 0;
  let score = 0, lives = 3, elapsed = 0, spawnIn = 0.8;
  let drops = [];
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  bestEl.textContent = String(best);

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function fieldSize() {
    return { w: field.clientWidth, h: field.clientHeight };
  }

  function spawn() {
    const { w } = fieldSize();
    const text = WORDS[Math.floor(Math.random() * WORDS.length)];
    const el = document.createElement("span");
    el.className = "rain-word";
    el.textContent = text;
    field.appendChild(el);
    const width = el.offsetWidth || 60;
    drops.push({
      text,
      el,
      x: 8 + Math.random() * Math.max(10, w - width - 16),
      y: -26,
      vy: 26 + elapsed * 0.9 + Math.random() * 14
    });
    spawnIn = Math.max(0.85, 2.4 - elapsed / 28) * (0.75 + Math.random() * 0.5);
  }

  function start() {
    drops.forEach((d) => d.el.remove());
    drops = [];
    score = 0; lives = 3; elapsed = 0; spawnIn = 0.6;
    running = true;
    overlay.hidden = true;
    input.value = "";
    input.disabled = false;
    input.focus();
    scoreEl.textContent = "0";
    livesEl.textContent = "❤❤❤";
    setStatus("Type the falling words!", "");
    last = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function endRun() {
    running = false;
    input.disabled = true;
    window.GameSfx && GameSfx.play("lose");
    const isBest = score > best;
    if (isBest) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
      bestEl.textContent = String(best);
      window.GameSfx && GameSfx.play("win");
      setStatus("New best: " + score + "!", "good");
    } else {
      setStatus("Run over at " + score + ".", "alert");
    }
    oTitle.textContent = isBest ? "New best score!" : "The rain won";
    oText.textContent = "You scored " + score + " points over " + Math.floor(elapsed) + " seconds. Best: " + best + ".";
    oStart.textContent = "Play again";
    overlay.hidden = false;
  }

  function update(dt) {
    elapsed += dt;
    spawnIn -= dt;
    if (spawnIn <= 0) spawn();
    const { h } = fieldSize();
    for (const d of drops) {
      d.y += d.vy * dt;
      d.el.style.transform = "translate(" + d.x + "px," + d.y + "px)";
    }
    const landed = drops.filter((d) => d.y > h - 26);
    if (landed.length) {
      landed.forEach((d) => d.el.remove());
      drops = drops.filter((d) => d.y <= h - 26);
      lives -= landed.length;
      lives = Math.max(0, lives);
      livesEl.textContent = "❤".repeat(lives) || "0";
      window.GameSfx && GameSfx.play("error");
      if (lives <= 0) { endRun(); return; }
      setStatus(landed[0].text.toUpperCase() + " landed! " + lives + " live" + (lives === 1 ? "" : "s") + " left.", "alert");
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running) update(dt);
    if (running) raf = requestAnimationFrame(loop);
  }

  input.addEventListener("input", () => {
    if (!running) return;
    const typed = input.value.trim().toLowerCase();
    if (!typed) return;
    const match = drops.find((d) => d.text === typed);
    if (match) {
      match.el.classList.add("is-pop");
      const el = match.el;
      setTimeout(() => el.remove(), 160);
      drops = drops.filter((d) => d !== match);
      score += match.text.length * 10;
      scoreEl.textContent = String(score);
      input.value = "";
      window.GameSfx && GameSfx.play("pop");
      setStatus(match.text.toUpperCase() + " +" + match.text.length * 10, "good");
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { input.value = ""; e.preventDefault(); }
  });
  oStart.addEventListener("click", start);
  document.querySelector("[data-restart]").addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); start(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  input.disabled = true;
})();