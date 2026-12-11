/* Meteor Dodge — danmaku renderer & DOM shell.
 * Simulation lives in meteor-core.js (window.MeteorCore).
 */
(function () {
  "use strict";
  const Core = window.MeteorCore;
  const canvas = document.querySelector("[data-board]");
  const ctx = canvas.getContext("2d");
  const overlay = document.querySelector("[data-overlay]");
  const oKicker = document.querySelector("[data-overlay-kicker]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const oContinue = document.querySelector("[data-overlay-continue]");
  const diffRow = document.querySelector("[data-diff-row]");
  const scoreEl = document.querySelector("[data-score]");
  const bestEl = document.querySelector("[data-best]");
  const stageEl = document.querySelector("[data-stage]");
  const timeEl = document.querySelector("[data-time]");
  const statusEl = document.querySelector("[data-status]");
  const bombBtn = document.querySelector("[data-touch-bomb]");
  const focusBtn = document.querySelector("[data-touch-focus]");

  const W = Core.W, H = Core.H;
  // Render at CSS resolution: the canvas is displayed at ≤480px wide, so a
  // 2× backing store quadruples fill cost for no visible gain. Bullet glow
  // sprites are still baked at DPR for crisp edges when downscaled.
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W;
  canvas.height = H;

  /* ---------- persistence ---------- */
  const BEST_PREFIX = "gameitall-meteor-danmaku-best-";
  let difficulty = "normal";
  try {
    const saved = localStorage.getItem("gameitall-meteor-danmaku-diff");
    if (saved && Core.DIFFICULTIES[saved]) difficulty = saved;
  } catch {}
  function bestKey() { return BEST_PREFIX + difficulty; }
  function loadBest() {
    try {
      let v = Number(localStorage.getItem(bestKey())) || 0;
      // migrate the original survival best as a starting normal hi-score of 0 (score-based now)
      return v;
    } catch { return 0; }
  }
  let best = loadBest();
  function saveBest() {
    if (state.score > best) {
      best = state.score;
      try { localStorage.setItem(bestKey(), String(best)); } catch {}
      return true;
    }
    return false;
  }

  /* ---------- game state ---------- */
  const state = Core.createGame({ difficulty });
  let paused = false;
  let autoFire = true;
  let last = 0, raf = null;

  // visual-only effect state
  const fx = {
    shake: 0, shakeX: 0, shakeY: 0,
    flash: 0, flashColor: "255,255,255",
    banner: null,        // {text, sub, age, life}
    spellBanner: null,   // {name, age, life}
    bossIntro: 0,
    vignette: 0,
    hitStop: 0
  };

  /* ---------- starfield (kept from the original game) ---------- */
  const stars = [];
  for (let i = 0; i < 70; i += 1) {
    stars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + 0.4, layer: i % 2 });
  }
  const nebulae = [];
  for (let i = 0; i < 4; i += 1) {
    nebulae.push({ x: Math.random() * W, y: Math.random() * H, r: 90 + Math.random() * 120, hue: [222, 268, 190, 300][i], a: 0.05 + Math.random() * 0.04 });
  }
  // pre-baked nebula blobs (per-frame radial gradients are expensive)
  const nebulaSprites = nebulae.map((n) => {
    const size = Math.ceil(n.r * 2);
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(n.r, n.r, 0, n.r, n.r, n.r);
    grad.addColorStop(0, "hsla(" + n.hue + ",60%,50%," + n.a + ")");
    grad.addColorStop(1, "hsla(" + n.hue + ",60%,50%,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  });

  /* ---------- pre-rendered sprites ---------- */
  const PALETTE = {
    red:    ["#ff5a5a", "#ffd9d9"],
    pink:   ["#ff6ad5", "#ffe0f6"],
    purple: ["#b06aff", "#ecdcff"],
    blue:   ["#5a8cff", "#dbe6ff"],
    cyan:   ["#4fd8eb", "#dcfbff"],
    green:  ["#52e08a", "#ddffe9"],
    yellow: ["#ffd94f", "#fff7d9"],
    orange: ["#ff9a3d", "#ffe9d2"],
    white:  ["#e8ecff", "#ffffff"]
  };
  const COLOR_NAMES = Core.COLORS;

  function makeSprite(size, drawFn) {
    const c = document.createElement("canvas");
    c.width = size * DPR; c.height = size * DPR;
    const g = c.getContext("2d");
    g.scale(DPR, DPR);
    g.translate(size / 2, size / 2);
    drawFn(g, size);
    return c;
  }

  // bulletSprites[shape][color] -> {img, size}
  const bulletSprites = [];
  function buildBulletSprites() {
    const defs = [
      { shape: "orb", r: 4 },
      { shape: "rice", r: 3.5 },
      { shape: "ring", r: 4.5 },
      { shape: "bigorb", r: 7 },
      { shape: "kunai", r: 4.5 },
      { shape: "star", r: 5 }
    ];
    defs.forEach((def, si) => {
      bulletSprites[si] = [];
      COLOR_NAMES.forEach((name, ci) => {
        const [main, light] = PALETTE[name];
        const size = Math.ceil(def.r * 2 + 14);
        const img = makeSprite(size, (g) => {
          const r = def.r;
          // baked glow halo
          const glow = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r + 6);
          glow.addColorStop(0, main + "aa");
          glow.addColorStop(1, main + "00");
          g.fillStyle = glow;
          g.beginPath(); g.arc(0, 0, r + 6, 0, Math.PI * 2); g.fill();
          if (def.shape === "orb" || def.shape === "bigorb") {
            const grad = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
            grad.addColorStop(0, light);
            grad.addColorStop(0.55, main);
            grad.addColorStop(1, main);
            g.fillStyle = grad;
            g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
            g.strokeStyle = "rgba(255,255,255,0.85)";
            g.lineWidth = 1;
            g.beginPath(); g.arc(0, 0, r - 0.5, 0, Math.PI * 2); g.stroke();
          } else if (def.shape === "rice") {
            // oriented along +x; rotated at draw time
            g.fillStyle = main;
            g.beginPath();
            g.ellipse(0, 0, r * 2.1, r * 0.85, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = light;
            g.beginPath();
            g.ellipse(r * 0.3, 0, r * 1.1, r * 0.42, 0, 0, Math.PI * 2);
            g.fill();
          } else if (def.shape === "ring") {
            g.strokeStyle = main;
            g.lineWidth = r * 0.55;
            g.beginPath(); g.arc(0, 0, r * 0.75, 0, Math.PI * 2); g.stroke();
            g.strokeStyle = light;
            g.lineWidth = r * 0.22;
            g.beginPath(); g.arc(0, 0, r * 0.75, 0, Math.PI * 2); g.stroke();
          } else if (def.shape === "kunai") {
            g.fillStyle = main;
            g.beginPath();
            g.moveTo(r * 1.8, 0);
            g.lineTo(-r * 0.8, r * 0.75);
            g.lineTo(-r * 0.3, 0);
            g.lineTo(-r * 0.8, -r * 0.75);
            g.closePath(); g.fill();
            g.fillStyle = light;
            g.beginPath();
            g.moveTo(r * 1.4, 0);
            g.lineTo(-r * 0.2, r * 0.3);
            g.lineTo(-r * 0.2, -r * 0.3);
            g.closePath(); g.fill();
          } else if (def.shape === "star") {
            g.fillStyle = main;
            g.beginPath();
            for (let i = 0; i < 10; i += 1) {
              const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
              const rr = i % 2 === 0 ? r * 1.35 : r * 0.55;
              g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
            }
            g.closePath(); g.fill();
            g.fillStyle = light;
            g.beginPath(); g.arc(0, 0, r * 0.4, 0, Math.PI * 2); g.fill();
          }
        });
        bulletSprites[si][ci] = { img, size };
      });
    });
  }
  buildBulletSprites();

  // player shot sprite
  const shotSprite = makeSprite(24, (g) => {
    const grad = g.createLinearGradient(0, -9, 0, 9);
    grad.addColorStop(0, "rgba(190,255,220,0)");
    grad.addColorStop(0.35, "#b9ffd9");
    grad.addColorStop(1, "rgba(62,207,142,0.15)");
    g.fillStyle = grad;
    g.fillRect(-2.4, -9, 4.8, 18);
    g.fillStyle = "#eafff4";
    g.fillRect(-1, -8, 2, 12);
  });

  // item sprites: power (red P), big power (gold P), point (blue star)
  const itemSprites = [
    makeSprite(18, (g) => {
      g.fillStyle = "#ff5a5a"; g.fillRect(-6, -6, 12, 12);
      g.strokeStyle = "#ffd9d9"; g.lineWidth = 1; g.strokeRect(-6, -6, 12, 12);
      g.fillStyle = "#fff"; g.font = "bold 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("P", 0, 0.5);
    }),
    makeSprite(18, (g) => {
      g.fillStyle = "#4f7dff"; g.fillRect(-6, -6, 12, 12);
      g.strokeStyle = "#dbe6ff"; g.lineWidth = 1; g.strokeRect(-6, -6, 12, 12);
      g.fillStyle = "#fff"; g.font = "bold 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("•", 0, 0.5);
    }),
    makeSprite(22, (g) => {
      g.fillStyle = "#ffd94f"; g.fillRect(-8, -8, 16, 16);
      g.strokeStyle = "#fff7d9"; g.lineWidth = 1.2; g.strokeRect(-8, -8, 16, 16);
      g.fillStyle = "#7a4a00"; g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("P", 0, 0.5);
    })
  ];

  /* ---------- audio (shared GameSfx, throttled) ---------- */
  const sfxLast = {};
  function sfx(name, minGap) {
    const now = performance.now();
    if (minGap && sfxLast[name] && now - sfxLast[name] < minGap) return;
    sfxLast[name] = now;
    window.GameSfx && GameSfx.play(name);
  }

  /* ---------- events from core ---------- */
  function consumeEvents() {
    for (const ev of state.events) {
      switch (ev.type) {
        case "playerShot": sfx("tick", 140); break;
        case "enemyShot": sfx("move", 200); break;
        case "graze": sfx("tap", 90); break;
        case "itemGet": sfx("flip", 70); break;
        case "powerUp": sfx("score"); setStatus("Power up!", "good"); break;
        case "enemyDown": sfx("pop", 60); break;
        case "playerHit":
          fx.shake = Math.max(fx.shake, 7);
          fx.flash = 0.25; fx.flashColor = "255,90,90";
          sfx("hit");
          break;
        case "playerDeath":
          fx.shake = Math.max(fx.shake, 14);
          fx.flash = 0.5; fx.flashColor = "255,120,120";
          fx.hitStop = 0.12;
          sfx("lose");
          setStatus("Ship down! " + state.player.lives + " left.", "alert");
          break;
        case "bomb":
          fx.shake = Math.max(fx.shake, 10);
          fx.flash = 0.35; fx.flashColor = "180,255,210";
          sfx("whoosh");
          setStatus("Bomb!", "good");
          break;
        case "deathbomb":
          fx.flash = 0.4; fx.flashColor = "255,230,140";
          sfx("whoosh");
          setStatus("Deathbomb!", "good");
          break;
        case "bossEnter":
          fx.bossIntro = 2.2;
          fx.banner = { text: ev.name, sub: "APPROACHING", age: 0, life: 2.4 };
          sfx("error");
          setStatus("Boss: " + ev.name, "alert");
          break;
        case "spell":
          fx.spellBanner = { name: ev.name, age: 0, life: 2.6 };
          fx.vignette = 1;
          sfx("match");
          setStatus(ev.name, "alert");
          break;
        case "spellCapture":
          fx.banner = { text: "SPELL CAPTURED", sub: "+" + ev.bonus.toLocaleString(), age: 0, life: 2 };
          sfx("win");
          setStatus("Captured " + ev.name + "!", "good");
          break;
        case "spellBonus":
          fx.banner = { text: "SPELL SURVIVED", sub: ev.name, age: 0, life: 1.8 };
          sfx("score");
          break;
        case "phaseBreak":
          fx.shake = Math.max(fx.shake, 8);
          fx.flash = 0.3; fx.flashColor = "255,255,255";
          sfx("pop");
          break;
        case "bossTeleport": sfx("whoosh", 300); break;
        case "bossDown":
          fx.shake = Math.max(fx.shake, 16);
          fx.flash = 0.6; fx.flashColor = "255,240,200";
          fx.hitStop = 0.2;
          sfx("win");
          break;
        case "section":
          fx.banner = { text: ev.text, sub: "", age: 0, life: 2 };
          break;
        case "victory": onVictory(); break;
        case "continuePrompt": onContinuePrompt(); break;
        case "gameover": onGameOver(); break;
        case "continued":
          overlay.hidden = true;
          setStatus("Continue used (" + state.continues + "/" + Core.MAX_CONTINUES + ")", "");
          break;
      }
    }
    state.events.length = 0;
  }

  /* ---------- HUD / overlays ---------- */
  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function refreshHud() {
    scoreEl.textContent = fmt(state.score);
    bestEl.textContent = fmt(Math.max(best, state.score));
    stageEl.textContent = state.boss ? (state.boss.which === "mid" ? "1-Mid" : "1-Boss") : "1-" + state.stageSection;
    timeEl.textContent = state.time.toFixed(1) + "s";
  }

  function showOverlay(kicker, title, text, startLabel, showDiff, showContinue) {
    oKicker.textContent = kicker;
    oTitle.textContent = title;
    oText.textContent = text;
    oStart.textContent = startLabel;
    diffRow.hidden = !showDiff;
    oContinue.hidden = !showContinue;
    overlay.hidden = false;
  }

  function onGameOver() {
    const isBest = saveBest();
    showOverlay("Game over", isBest ? "New high score!" : "Ship lost",
      "Score " + fmt(state.score) + " · graze " + state.graze + " · " + state.time.toFixed(1) + "s on " + Core.DIFFICULTIES[difficulty].label + ". Best: " + fmt(best) + ".",
      "Fly again", true, false);
    setStatus("Game over at " + state.time.toFixed(1) + "s.", "alert");
  }
  function onContinuePrompt() {
    showOverlay("Out of ships", "Continue?",
      "Score carries on, but captures are marked. Continues used: " + state.continues + "/" + Core.MAX_CONTINUES + ".",
      "Give up", false, true);
  }
  function onVictory() {
    const isBest = saveBest();
    fx.banner = { text: "STAGE CLEAR", sub: "The shower subsides…", age: 0, life: 3.5 };
    setTimeout(() => {
      if (state.status !== "victory") return;
      showOverlay("Stage clear", isBest ? "New high score!" : "Shower survived!",
        "Final score " + fmt(state.score) + " · graze " + state.graze + " · " + state.time.toFixed(1) + "s on " + Core.DIFFICULTIES[difficulty].label + (state.usedContinue ? " (continued)" : "") + ". Best: " + fmt(best) + ".",
        "Fly again", true, false);
    }, 1800);
    setStatus("Stage clear!", "good");
  }

  /* ---------- difficulty buttons ---------- */
  const diffButtons = Array.from(diffRow.querySelectorAll("[data-diff]"));
  function renderDiff() {
    diffButtons.forEach((b) => {
      const on = b.dataset.diff === difficulty;
      b.classList.toggle("primary", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }
  diffButtons.forEach((b) => b.addEventListener("click", () => {
    difficulty = b.dataset.diff;
    try { localStorage.setItem("gameitall-meteor-danmaku-diff", difficulty); } catch {}
    best = loadBest();
    renderDiff();
    refreshHud();
    window.GameSfx && GameSfx.play("click");
  }));
  renderDiff();

  /* ---------- input ---------- */
  const keys = { left: false, right: false, up: false, down: false, focus: false, shoot: false };
  const KEYMAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down"
  };
  document.addEventListener("keydown", (e) => {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") { keys.focus = true; e.preventDefault(); }
    if (e.code === "KeyZ" || e.code === "Space") {
      keys.shoot = true;
      if (!overlay.hidden && state.status !== "continue") { startRun(); }
      e.preventDefault();
    }
    if (e.code === "KeyX") { if (state.status === "playing" && !paused) Core.useBomb(state); e.preventDefault(); }
    if (e.code === "Escape" || e.code === "KeyP") {
      if (state.status === "playing") togglePause();
      e.preventDefault();
    }
    if (e.code === "KeyC" && state.status === "continue") { Core.doContinue(state); e.preventDefault(); }
    if (e.code === "KeyF") { autoFire = !autoFire; setStatus(autoFire ? "Auto-fire on" : "Auto-fire off", ""); }
  });
  document.addEventListener("keyup", (e) => {
    if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") keys.focus = false;
    if (e.code === "KeyZ" || e.code === "Space") keys.shoot = false;
  });

  // touch / pointer drag: relative movement, auto-fire while touching
  let dragging = false, dragId = null, lastPX = 0, lastPY = 0;
  let touchDX = 0, touchDY = 0, touching = false;
  let touchFocus = false;
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (W / rect.width), y: (e.clientY - rect.top) * (H / rect.height) };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (dragging) { // second finger = bomb
      if (state.status === "playing" && !paused) Core.useBomb(state);
      return;
    }
    dragging = true; dragId = e.pointerId; touching = true;
    const p = canvasPos(e);
    lastPX = p.x; lastPY = p.y;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic/unsupported capture is fine */ }
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== dragId) return;
    const p = canvasPos(e);
    touchDX += (p.x - lastPX);
    touchDY += (p.y - lastPY);
    lastPX = p.x; lastPY = p.y;
    e.preventDefault();
  });
  function endDrag(e) {
    if (e.pointerId !== dragId) return;
    dragging = false; dragId = null; touching = false;
    touchDX = 0; touchDY = 0;
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  bombBtn.addEventListener("click", () => { if (state.status === "playing" && !paused) Core.useBomb(state); });
  focusBtn.addEventListener("click", () => {
    touchFocus = !touchFocus;
    focusBtn.classList.toggle("primary", touchFocus);
    focusBtn.setAttribute("aria-pressed", String(touchFocus));
  });

  function buildInput(dt) {
    const inp = {
      left: keys.left, right: keys.right, up: keys.up, down: keys.down,
      focus: keys.focus || touchFocus,
      shoot: keys.shoot || autoFire || touching
    };
    if (dragging && (touchDX || touchDY)) {
      // Convert accumulated pixel delta into a direction multiplier. The core
      // applies it over substeps totalling ~dt, so this lands the ship exactly
      // on the finger (1:1), capped at the ship's max speed for this frame.
      const speed = inp.focus ? Core.FOCUS_SPEED : Core.PLAYER_SPEED;
      const maxMove = speed * dt;
      const len = Math.hypot(touchDX, touchDY);
      const scale = len > maxMove ? maxMove / len : 1;
      inp.dx = (touchDX * scale) / (speed * dt || 1);
      inp.dy = (touchDY * scale) / (speed * dt || 1);
      touchDX -= touchDX * scale;
      touchDY -= touchDY * scale;
    }
    return inp;
  }

  /* ---------- run control ---------- */
  function startRun() {
    state.difficulty = difficulty;
    state.diff = Core.DIFFICULTIES[difficulty];
    Core.startGame(state);
    best = loadBest();
    paused = false;
    fx.banner = { text: "STAGE 1", sub: "Meteor Shower — " + Core.DIFFICULTIES[difficulty].label, age: 0, life: 2.4 };
    fx.spellBanner = null; fx.vignette = 0; fx.shake = 0; fx.flash = 0;
    overlay.hidden = true;
    setStatus("Dodge! Shift = focus · X = bomb", "");
    last = performance.now();
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  function togglePause() {
    paused = !paused;
    if (paused) {
      showOverlay("Paused", "Take a breath", "Press Esc or P to resume. Shift focuses, X bombs, F toggles auto-fire.", "Resume", false, false);
    } else {
      overlay.hidden = true;
      last = performance.now();
    }
  }

  oStart.addEventListener("click", () => {
    if (paused) { togglePause(); return; }
    window.GameSfx && GameSfx.play("click");
    startRun();
  });
  oContinue.addEventListener("click", () => { Core.doContinue(state); last = performance.now(); });
  document.querySelector("[data-restart]").addEventListener("click", () => {
    window.GameSfx && GameSfx.play("click");
    startRun();
  });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));

  /* ---------- drawing ---------- */
  function drawBackground(dt) {
    ctx.fillStyle = "#070b18";
    ctx.fillRect(0, 0, W, H);
    // nebula blobs (pre-baked, very subtle, keep bullets readable)
    for (let i = 0; i < nebulae.length; i += 1) {
      const n = nebulae[i];
      n.y += 6 * dt;
      if (n.y - n.r > H) { n.y = -n.r; n.x = Math.random() * W; }
      ctx.drawImage(nebulaSprites[i], n.x - n.r, n.y - n.r);
    }
    ctx.fillStyle = "#9fb4d8";
    for (const s of stars) {
      s.y += (s.layer ? 34 : 16) * dt * (1 + s.s * 0.4);
      if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
      ctx.globalAlpha = s.layer ? 0.9 : 0.45;
      ctx.fillRect(s.x, s.y, s.s, s.s * 2.2);
    }
    ctx.globalAlpha = 1;
  }

  function drawEnemies() {
    const es = state.enemies;
    for (let i = 0; i < es.count; i += 1) {
      const e = es.items[i];
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.kind === "meteor") {
        // original rocky meteor look, preserved
        ctx.rotate(e.spin);
        ctx.fillStyle = e.flash > 0 ? "#d9c4b0" : "#7a5c49";
        ctx.beginPath();
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 7) * Math.PI * 2;
          const rr = e.r * (0.82 + 0.22 * Math.sin(k * 3.7 + e.seed));
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#5d4437";
        ctx.beginPath(); ctx.arc(-e.r * 0.25, e.r * 0.15, e.r * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = "rgba(255,160,90,0.16)";
        ctx.beginPath();
        ctx.ellipse(e.x, e.y - e.r * 1.4, e.r * 0.5, e.r * 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (e.kind === "fairy") {
        // small drone: diamond wings + core
        ctx.rotate(Math.sin(e.age * 3 + e.seed) * 0.2);
        ctx.fillStyle = e.flash > 0 ? "#ffffff" : "#8fb7ff";
        ctx.beginPath();
        ctx.moveTo(0, -e.r); ctx.lineTo(e.r, 0); ctx.lineTo(0, e.r * 0.7); ctx.lineTo(-e.r, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ff6ad5";
        ctx.beginPath(); ctx.arc(0, 0, e.r * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(143,183,255,0.35)";
        ctx.beginPath(); ctx.ellipse(-e.r * 1.1, 0, e.r * 0.55, e.r * 0.3, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(e.r * 1.1, 0, e.r * 0.55, e.r * 0.3, 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "weaver") {
        ctx.rotate(e.age * 1.2);
        ctx.fillStyle = e.flash > 0 ? "#ffffff" : "#b06aff";
        ctx.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2;
          ctx.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#ffd94f";
        ctx.beginPath(); ctx.arc(0, 0, e.r * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(236,220,255,0.6)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, e.r * 0.72, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBoss() {
    const b = state.boss;
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    const pulse = 1 + Math.sin(b.age * 2.4) * 0.04;
    // aura
    const aura = ctx.createRadialGradient(0, 0, b.r * 0.4, 0, 0, b.r * 2.4);
    const auraColor = b.spellActive ? "255,106,213" : "176,106,255";
    aura.addColorStop(0, "rgba(" + auraColor + ",0.28)");
    aura.addColorStop(1, "rgba(" + auraColor + ",0)");
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 2.4, 0, Math.PI * 2); ctx.fill();
    // rotating rune ring
    ctx.save();
    ctx.rotate(b.age * 0.8);
    ctx.strokeStyle = b.flash > 0 ? "rgba(255,255,255,0.9)" : "rgba(236,220,255,0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.arc(0, 0, b.r * 1.5 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // core body: layered crystal
    ctx.rotate(Math.sin(b.age * 1.1) * 0.12);
    ctx.fillStyle = b.flash > 0 ? "#ffffff" : (b.which === "mid" ? "#6a5acd" : "#8a2be2");
    ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = b.r * (k % 2 === 0 ? 1 : 0.72) * pulse;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = b.spellActive ? "#ff6ad5" : "#ffd94f";
    ctx.beginPath(); ctx.arc(0, 0, b.r * 0.42 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.arc(-b.r * 0.12, -b.r * 0.12, b.r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // --- boss HP bar (top) ---
    const frac = Math.max(0, b.hp / b.maxHp);
    const barW = W - 60;
    ctx.fillStyle = "rgba(10,14,30,0.7)";
    ctx.fillRect(28, 10, barW + 4, 10);
    const hpGrad = ctx.createLinearGradient(30, 0, 30 + barW, 0);
    hpGrad.addColorStop(0, b.spellActive ? "#ff6ad5" : "#ff5a5a");
    hpGrad.addColorStop(1, b.spellActive ? "#b06aff" : "#ffd94f");
    ctx.fillStyle = hpGrad;
    ctx.fillRect(30, 12, barW * frac, 6);
    // phase pips
    for (let i = 0; i < b.phases.length; i += 1) {
      ctx.fillStyle = i > b.phase ? "#ffd94f" : "rgba(255,255,255,0.25)";
      ctx.beginPath(); ctx.arc(34 + i * 12, 30, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    // spell timer
    if (!b.entering) {
      ctx.font = "bold 18px 'Segoe UI', sans-serif";
      ctx.textAlign = "right";
      ctx.fillStyle = b.timer < 10 ? "#ff5a5a" : "#e8ecff";
      ctx.fillText(Math.ceil(Math.max(0, b.timer)).toString(), W - 30, 36);
      ctx.textAlign = "left";
    }
    // spell name (small persistent label)
    if (b.spellActive && b.phases[b.phase].name) {
      ctx.font = "12px 'Segoe UI', sans-serif";
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,224,246,0.9)";
      ctx.fillText(b.phases[b.phase].name, W - 30, 52);
      ctx.textAlign = "left";
    }
  }

  function drawBullets() {
    const bl = state.bullets;
    for (let i = 0; i < bl.count; i += 1) {
      const b = bl.items[i];
      if (b.delay > 0) continue;
      const spr = bulletSprites[b.shape][b.color];
      const half = spr.size / 2;
      if (b.shape === 1 || b.shape === 4) {
        // oriented shapes
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.drawImage(spr.img, -half, -half, spr.size, spr.size);
        ctx.restore();
      } else if (b.shape === 5) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.age * (b.spin || 2));
        ctx.drawImage(spr.img, -half, -half, spr.size, spr.size);
        ctx.restore();
      } else {
        ctx.drawImage(spr.img, b.x - half, b.y - half, spr.size, spr.size);
      }
    }
  }

  function drawShots() {
    const ss = state.shots;
    for (let i = 0; i < ss.count; i += 1) {
      const s = ss.items[i];
      ctx.drawImage(shotSprite, s.x - 12, s.y - 12, 24, 24);
    }
  }

  function drawItems() {
    const its = state.items;
    for (let i = 0; i < its.count; i += 1) {
      const it = its.items[i];
      const spr = itemSprites[it.kind];
      const size = it.kind === 2 ? 22 : 18;
      ctx.drawImage(spr, it.x - size / 2, it.y - size / 2, size, size);
    }
  }

  function drawParticles() {
    const ps = state.particles;
    for (let i = 0; i < ps.count; i += 1) {
      const p = ps.items[i];
      const t = 1 - p.age / p.life;
      const name = COLOR_NAMES[p.color] || "white";
      ctx.globalAlpha = t * (p.kind === 1 ? 0.9 : 0.8);
      ctx.fillStyle = PALETTE[name][0];
      const sz = p.size * t;
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    const p = state.player;
    if (p.dead) return;
    if (state.status !== "playing" && state.status !== "ready") return;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = blink ? 0.35 : 1;
    // engine flame (from original ship)
    ctx.fillStyle = "rgba(255,219,19,0.85)";
    ctx.beginPath();
    ctx.moveTo(-4, 12);
    ctx.lineTo(0, 20 + Math.random() * 6);
    ctx.lineTo(4, 12);
    ctx.closePath(); ctx.fill();
    // original green ship polygon
    ctx.fillStyle = "#3ecf8e";
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, 12);
    ctx.lineTo(0, 6);
    ctx.lineTo(-12, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(234,255,244,0.5)";
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(4, 6); ctx.lineTo(0, 3); ctx.lineTo(-4, 6);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    // focus: show hitbox + graze ring
    if (p.focus) {
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, Core.GRAZE_R, 0, Math.PI * 2); ctx.stroke();
      const t = performance.now() / 300;
      ctx.save();
      ctx.rotate(t);
      ctx.strokeStyle = "rgba(255,90,90,0.8)";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(0, 0, Core.PLAYER_HIT_R + 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff5a5a";
      ctx.beginPath(); ctx.arc(0, 0, Core.PLAYER_HIT_R - 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBomb() {
    if (state.bombTime <= 0) return;
    const t = 1 - state.bombTime / Core.BOMB_DURATION;
    const r = Core.BOMB_RADIUS * t;
    ctx.save();
    ctx.globalAlpha = 0.55 * (1 - t * 0.6);
    const g = ctx.createRadialGradient(state.bombX, state.bombY, r * 0.5, state.bombX, state.bombY, r);
    g.addColorStop(0, "rgba(180,255,210,0)");
    g.addColorStop(0.8, "rgba(180,255,210,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0.9)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(state.bombX, state.bombY, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(state.bombX, state.bombY, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  /* in-canvas side stats, Touhou style (bottom strip keeps field clear) */
  function drawSideHud() {
    const p = state.player;
    ctx.save();
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    const y = H - 14;
    ctx.fillStyle = "rgba(7,11,24,0.65)";
    ctx.fillRect(0, H - 26, W, 26);
    ctx.fillStyle = "#ff8a8a";
    ctx.fillText("Lives", 10, y);
    for (let i = 0; i < p.lives; i += 1) ctx.fillText("★", 46 + i * 13, y);
    ctx.fillStyle = "#8affc1";
    ctx.fillText("Bombs", 108, y);
    for (let i = 0; i < p.bombs; i += 1) ctx.fillText("★", 150 + i * 13, y);
    ctx.fillStyle = "#ffd94f";
    ctx.fillText("Power " + p.power.toFixed(2), 212, y);
    ctx.fillStyle = "#4fd8eb";
    ctx.fillText("Graze " + state.graze, 300, y);
    ctx.fillStyle = "#9fb4d8";
    ctx.fillText(Core.DIFFICULTIES[difficulty].label, 400, y);
    ctx.restore();
  }

  // pre-baked spell vignette overlay
  const vignetteSprite = (() => {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.72);
    grad.addColorStop(0, "rgba(40,0,60,0)");
    grad.addColorStop(1, "rgba(40,0,60,0.35)");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return c;
  })();

  function drawBanners(dt) {
    if (fx.vignette > 0 && state.boss && state.boss.spellActive) {
      ctx.drawImage(vignetteSprite, 0, 0);
    }
    if (fx.banner) {
      const b = fx.banner;
      b.age += dt;
      if (b.age > b.life) { fx.banner = null; }
      else {
        const t = b.age / b.life;
        const alpha = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "rgba(7,11,24,0.55)";
        ctx.fillRect(0, H * 0.38, W, 74);
        ctx.fillStyle = "#e8ecff";
        ctx.font = "bold 30px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.text, W / 2, H * 0.38 + 36);
        if (b.sub) {
          ctx.font = "14px 'Segoe UI', sans-serif";
          ctx.fillStyle = "#9fb4d8";
          ctx.fillText(b.sub, W / 2, H * 0.38 + 60);
        }
        ctx.restore();
      }
    }
    if (fx.spellBanner) {
      const b = fx.spellBanner;
      b.age += dt;
      if (b.age > b.life) { fx.spellBanner = null; }
      else {
        const t = b.age / b.life;
        const alpha = t < 0.12 ? t / 0.12 : t > 0.75 ? (1 - t) / 0.25 : 1;
        const slide = (1 - Math.min(1, b.age / 0.35)) * W;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(slide, 0);
        ctx.fillStyle = "rgba(60,0,80,0.5)";
        ctx.fillRect(0, H * 0.3, W, 46);
        ctx.strokeStyle = "rgba(255,106,213,0.8)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, H * 0.3); ctx.lineTo(W, H * 0.3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, H * 0.3 + 46); ctx.lineTo(W, H * 0.3 + 46); ctx.stroke();
        ctx.fillStyle = "#ffe0f6";
        ctx.font = "bold 21px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.name, W / 2, H * 0.3 + 30);
        ctx.restore();
      }
    }
    if (fx.flash > 0) {
      ctx.fillStyle = "rgba(" + fx.flashColor + "," + (fx.flash * 0.55) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (paused) {
      ctx.fillStyle = "rgba(7,11,24,0.4)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ---------- main loop ---------- */
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (fx.hitStop > 0) { fx.hitStop -= dt; dt *= 0.25; }

    if (!paused) {
      Core.updateGame(state, dt, buildInput(dt));
      consumeEvents();
    }
    refreshHud();

    // decay screen effects
    if (fx.shake > 0) {
      fx.shake = Math.max(0, fx.shake - dt * 26);
      fx.shakeX = (Math.random() - 0.5) * fx.shake;
      fx.shakeY = (Math.random() - 0.5) * fx.shake;
    } else { fx.shakeX = 0; fx.shakeY = 0; }
    if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt * 1.8);

    ctx.save();
    ctx.translate(fx.shakeX, fx.shakeY);
    drawBackground(paused ? 0 : dt);
    drawItems();
    drawEnemies();
    drawBoss();
    drawShots();
    drawPlayer();
    drawBullets();
    drawParticles();
    drawBomb();
    drawSideHud();
    drawBanners(paused ? 0 : dt);
    ctx.restore();

    raf = requestAnimationFrame(loop);
  }

  /* ---------- boot ---------- */
  bestEl.textContent = fmt(best);
  showOverlay("Meteor Dodge · Danmaku", "Enter the shower",
    "A bullet hell reimagining: dodge intricate patterns, graze for score, bomb when cornered, and capture the boss's spell cards. Arrows/WASD move · Shift focus · Z/Space fire · X bomb · Esc pause. Touch: drag to fly, second finger bombs.",
    "Start", true, false);
  refreshHud();
  last = performance.now();
  raf = requestAnimationFrame(loop);

  // expose a tiny hook for automated testing (read-only snapshot + dev helpers)
  window.MeteorGame = {
    state,
    start: startRun,
    setDifficulty(d) { if (Core.DIFFICULTIES[d]) { difficulty = d; renderDiff(); } }
  };
})();