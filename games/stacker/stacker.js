/* Sky Stack — drop sliding blocks and build the tallest tower. */
(function () {
  "use strict";

  const canvas = document.querySelector("[data-board]");
  const ctx = canvas.getContext("2d");
  const dropButton = document.querySelector("[data-drop]");
  const restartButton = document.querySelector("[data-restart]");
  const overlay = document.querySelector("[data-overlay]");
  const overlayTitle = document.querySelector("[data-overlay-title]");
  const overlayText = document.querySelector("[data-overlay-text]");
  const overlayStart = document.querySelector("[data-overlay-start]");
  const heightEl = document.querySelector("[data-height]");
  const perfectEl = document.querySelector("[data-perfect]");
  const bestEl = document.querySelector("[data-best]");
  const statusEl = document.querySelector("[data-status]");

  const BEST_KEY = "gameitall-stacker-best";
  const W = canvas.width;
  const H = canvas.height;
  const BLOCK_H = 26;
  const BASE_W = 210;
  const BASE_Y = H - 46;
  const PERFECT_EPS = 5;

  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* ignore */ }
  bestEl.textContent = String(best);

  let state = "ready"; // ready | playing | over
  let stack = [];      // placed blocks: {x, w, hue}
  let mover = null;    // {x, w, hue, dir, speed}
  let debris = [];
  let perfects = 0;
  let flash = 0;
  let shake = 0;
  let rafId = null;
  let lastTime = 0;

  function hueFor(level) { return (152 + level * 9) % 360; }

  function setStatus(text, tone) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function cameraOffset() {
    const visible = 12;
    return Math.max(0, (stack.length - visible) * BLOCK_H);
  }

  function screenY(level) {
    return BASE_Y - (level + 1) * BLOCK_H + cameraOffset();
  }

  function reset() {
    stack = [{ x: (W - BASE_W) / 2, w: BASE_W, hue: hueFor(0) }];
    debris = [];
    perfects = 0;
    flash = 0;
    shake = 0;
    heightEl.textContent = "0";
    perfectEl.textContent = "0";
    spawnMover();
  }

  function spawnMover() {
    const top = stack[stack.length - 1];
    const level = stack.length;
    const speed = Math.min(340, 130 + level * 7);
    const fromLeft = level % 2 === 1;
    mover = {
      x: fromLeft ? -top.w : W,
      w: top.w,
      hue: hueFor(level),
      dir: fromLeft ? 1 : -1,
      speed
    };
  }

  function start() {
    reset();
    state = "playing";
    overlay.hidden = true;
    setStatus("Line it up and drop.", "");
    lastTime = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function drop() {
    if (state !== "playing" || !mover) return;
    const top = stack[stack.length - 1];
    const dx = mover.x - top.x;
    const overlap = mover.w - Math.abs(dx);
    const y = screenY(stack.length);

    if (overlap <= 0) {
      // Whole block misses — it tumbles off and the run ends.
      debris.push({ x: mover.x, y, w: mover.w, h: BLOCK_H, vx: mover.dir * 60, vy: -40, hue: mover.hue, spin: mover.dir * 2 });
      mover = null;
      gameOver();
      return;
    }

    let newX = Math.max(mover.x, top.x);
    let newW = overlap;
    const perfect = Math.abs(dx) <= PERFECT_EPS;
    if (perfect) {
      newX = top.x;
      newW = top.w;
      perfects += 1;
      perfectEl.textContent = String(perfects);
      flash = 1;
      window.GameSfx && GameSfx.play("match");
      setStatus("Perfect drop!", "good");
    } else {
      const cutW = mover.w - overlap;
      const cutX = dx > 0 ? newX + overlap : mover.x;
      debris.push({ x: cutX, y, w: cutW, h: BLOCK_H, vx: (dx > 0 ? 1 : -1) * 70, vy: -30, hue: mover.hue, spin: (dx > 0 ? 1 : -1) * 3 });
      window.GameSfx && GameSfx.play("hit");
      setStatus(Math.round(overlap) + "px wide. Keep climbing.", "");
    }

    stack.push({ x: newX, w: newW, hue: mover.hue });
    heightEl.textContent = String(stack.length - 1);

    if (newW < 8) {
      mover = null;
      gameOver();
      return;
    }
    spawnMover();
  }

  function gameOver() {
    state = "over";
    shake = 1;
    const height = stack.length - 1;
    window.GameSfx && GameSfx.play("lose");
    if (height > best) {
      best = height;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* ignore */ }
      bestEl.textContent = String(best);
      setStatus("New best: " + height + " blocks!", "good");
    } else {
      setStatus("Tower toppled at " + height + ".", "alert");
    }
    // Let the debris finish falling before the dialog covers it.
    setTimeout(() => {
      if (state !== "over") return;
      overlayTitle.textContent = height >= best && height > 0 ? "New best height!" : "The tower toppled";
      overlayText.textContent = "You stacked " + height + " block" + (height === 1 ? "" : "s") + " with " + perfects + " perfect drop" + (perfects === 1 ? "" : "s") + ". Best: " + best + ".";
      overlayStart.textContent = "Stack again";
      overlay.hidden = false;
    }, 700);
  }

  function update(dt) {
    if (state === "playing" && mover) {
      mover.x += mover.dir * mover.speed * dt;
      if (mover.dir > 0 && mover.x > W) mover.dir = -1;
      if (mover.dir < 0 && mover.x + mover.w < 0) mover.dir = 1;
    }
    debris.forEach((d) => {
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    });
    debris = debris.filter((d) => d.y < H + 80);
    flash = Math.max(0, flash - dt * 2.4);
    shake = Math.max(0, shake - dt * 2);
  }

  function drawBlock(x, y, w, hue, alpha) {
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = "hsl(" + hue + " 62% 52%)";
    ctx.fillRect(x, y, w, BLOCK_H - 2);
    ctx.fillStyle = "hsl(" + hue + " 70% 66%)";
    ctx.fillRect(x, y, w, 5);
    ctx.globalAlpha = 1;
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    const climb = Math.min(1, stack.length / 40);
    sky.addColorStop(0, climb > 0.5 ? "#0b1030" : "#17325c");
    sky.addColorStop(1, "#7fb2e5");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Drifting stars appear as the tower climbs.
    if (climb > 0.25) {
      ctx.fillStyle = "rgba(255,255,255," + (0.5 * climb).toFixed(2) + ")";
      for (let i = 0; i < 24; i += 1) {
        const sx = (i * 73) % W;
        const sy = (i * 131) % Math.floor(H * 0.6);
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 8 * shake, (Math.random() - 0.5) * 8 * shake);

    // Ground platform
    ctx.fillStyle = "#22303f";
    ctx.fillRect(0, BASE_Y, W, H - BASE_Y);
    ctx.fillStyle = "#31465c";
    ctx.fillRect(0, BASE_Y, W, 5);

    const startLevel = Math.max(0, stack.length - 16);
    for (let i = startLevel; i < stack.length; i += 1) {
      const b = stack[i];
      drawBlock(b.x, screenY(i), b.w, b.hue);
    }
    if (mover) drawBlock(mover.x, screenY(stack.length), mover.w, mover.hue);
    debris.forEach((d) => drawBlock(d.x, d.y, d.w, d.hue, 0.9));

    if (flash > 0) {
      ctx.fillStyle = "rgba(62,207,142," + (0.28 * flash).toFixed(2) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    rafId = requestAnimationFrame(loop);
  }

  overlayStart.addEventListener("click", start);
  restartButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); start(); });
  dropButton.addEventListener("click", drop);
  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); drop(); });
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter") {
      if (document.activeElement && document.activeElement.tagName === "BUTTON" && e.code === "Enter") return;
      e.preventDefault();
      if (state === "playing") drop();
      else if (!overlay.hidden) start();
    }
  });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));

  reset();
  draw();
})();