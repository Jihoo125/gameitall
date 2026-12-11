/* Dune Dash — endless desert runner, one-button jumps. */
(function () {
  "use strict";
  const canvas = document.querySelector("[data-board]");
  const ctx = canvas.getContext("2d");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const scoreEl = document.querySelector("[data-score]");
  const bestEl = document.querySelector("[data-best]");
  const speedEl = document.querySelector("[data-speed]");
  const statusEl = document.querySelector("[data-status]");
  const W = canvas.width, H = canvas.height, GROUND = H - 44;
  const BEST_KEY = "gameitall-dunerun-best";
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  bestEl.textContent = String(best);

  let state = "ready", raf = null, last = 0;
  let dist = 0, speed = 260, spawnIn = 1.2;
  let obstacles = [];
  const player = { x: 78, y: GROUND, w: 26, h: 34, vy: 0, air: false };

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function start() {
    dist = 0; speed = 260; spawnIn = 1.1; obstacles = [];
    player.y = GROUND; player.vy = 0; player.air = false;
    state = "playing";
    overlay.hidden = true;
    scoreEl.textContent = "0";
    speedEl.textContent = "1x";
    setStatus("Run!", "");
    last = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function jump() {
    if (state !== "playing") return;
    if (!player.air) {
      player.vy = -560;
      player.air = true;
      window.GameSfx && GameSfx.play("whoosh");
    }
  }

  function spawn() {
    const kind = Math.random();
    if (kind < 0.55) {
      const h = 28 + Math.random() * 22;
      obstacles.push({ x: W + 20, w: 16, h, type: "cactus" });
    } else if (kind < 0.85) {
      obstacles.push({ x: W + 20, w: 20, h: 44, type: "cactus" });
      obstacles.push({ x: W + 46, w: 14, h: 26, type: "cactus" });
    } else {
      obstacles.push({ x: W + 20, w: 34, h: 18, type: "rock" });
    }
    spawnIn = Math.max(0.62, 1.5 - dist / 2600) + Math.random() * 0.65;
  }

  function gameOver() {
    state = "over";
    window.GameSfx && GameSfx.play("lose");
    const score = Math.floor(dist / 10);
    const isBest = score > best;
    if (isBest) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
      bestEl.textContent = String(best);
      setStatus("New best: " + score + "!", "good");
    } else {
      setStatus("Crashed at " + score + ".", "alert");
    }
    oTitle.textContent = isBest ? "New best run!" : "You crashed";
    oText.textContent = "Score " + score + " at " + (speed / 260).toFixed(1) + "x speed. Best: " + best + ".";
    oStart.textContent = "Run again";
    setTimeout(() => { if (state === "over") overlay.hidden = false; }, 500);
  }

  function update(dt) {
    dist += speed * dt;
    speed = Math.min(620, 260 + dist / 22);
    scoreEl.textContent = String(Math.floor(dist / 10));
    speedEl.textContent = (speed / 260).toFixed(1) + "x";
    spawnIn -= dt;
    if (spawnIn <= 0) spawn();
    obstacles.forEach((o) => { o.x -= speed * dt; });
    obstacles = obstacles.filter((o) => o.x + o.w > -10);
    if (player.air) {
      player.vy += 1500 * dt;
      player.y += player.vy * dt;
      if (player.y >= GROUND) { player.y = GROUND; player.vy = 0; player.air = false; }
    }
    const px = player.x, pw = player.w, ph = player.h, py = player.y;
    for (const o of obstacles) {
      const oy = GROUND - o.h;
      if (px + pw - 6 > o.x && px + 6 < o.x + o.w && py > oy + 4) { gameOver(); return; }
    }
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#fde9c8");
    sky.addColorStop(1, "#f6c98a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.arc(W - 90, 58, 26, 0, Math.PI * 2);
    ctx.fill();
    // far dunes
    ctx.fillStyle = "#eab77a";
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    for (let x = 0; x <= W; x += 8) {
      ctx.lineTo(x, GROUND - 24 - 16 * Math.sin((x + dist * 0.25) / 90));
    }
    ctx.lineTo(W, GROUND);
    ctx.fill();
    // ground
    ctx.fillStyle = "#d99a55";
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#c07f3e";
    for (let i = 0; i < 14; i += 1) {
      const gx = ((i * 97 - dist) % (W + 40) + W + 40) % (W + 40) - 20;
      ctx.fillRect(gx, GROUND + 12 + (i % 3) * 8, 16, 3);
    }
    // obstacles
    obstacles.forEach((o) => {
      const oy = GROUND - o.h;
      if (o.type === "cactus") {
        ctx.fillStyle = "#2f7d4f";
        ctx.fillRect(o.x, oy, o.w, o.h);
        ctx.fillRect(o.x - 6, oy + o.h * 0.3, 6, 4);
        ctx.fillRect(o.x + o.w, oy + o.h * 0.45, 6, 4);
      } else {
        ctx.fillStyle = "#8a6a4f";
        ctx.beginPath();
        ctx.ellipse(o.x + o.w / 2, GROUND - o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    // runner
    const py = player.y;
    ctx.fillStyle = "#171717";
    ctx.fillRect(player.x, py - player.h, player.w, player.h - 10);
    ctx.fillStyle = "#3ecf8e";
    ctx.fillRect(player.x + 4, py - player.h + 5, player.w - 8, 8);
    ctx.fillStyle = "#171717";
    const legPhase = Math.sin(dist / 14);
    if (player.air) {
      ctx.fillRect(player.x + 3, py - 12, 8, 12);
      ctx.fillRect(player.x + 15, py - 12, 8, 12);
    } else {
      ctx.fillRect(player.x + 3, py - 12, 7, 12 + legPhase * 3);
      ctx.fillRect(player.x + 16, py - 12, 7, 12 - legPhase * 3);
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "playing") update(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }

  oStart.addEventListener("click", start);
  document.querySelector("[data-restart]").addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); start(); });
  document.querySelector("[data-jump]").addEventListener("click", jump);
  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); jump(); });
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "ArrowUp") {
      e.preventDefault();
      if (state === "playing") jump();
      else if (!overlay.hidden) start();
    }
  });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  draw();
})();