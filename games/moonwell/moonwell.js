(function attachMoonwellRuntime() {
  const core = window.MoonwellCore;
  const scoreFormat = new Intl.NumberFormat("en-US");
  const moveVectors = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  };
  const keyMap = {
    ArrowUp: "up",
    w: "up",
    W: "up",
    ArrowDown: "down",
    s: "down",
    S: "down",
    ArrowLeft: "left",
    a: "left",
    A: "left",
    ArrowRight: "right",
    d: "right",
    D: "right",
  };

  const elements = {};
  const BEST_KEY = "gameitall-moonwell-best";
  let game;
  let best = loadBest();
  let newBest = false;
  let lastSeenEvent = null;
  let paused = false;
  let lastFrame = 0;

  const sfx = (name) => {
    if (window.GameSfx) window.GameSfx.play(name);
  };

  function loadBest() {
    try {
      const value = Number(localStorage.getItem(BEST_KEY));
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch {
      /* storage unavailable */
    }
  }

  function handleNewEvents() {
    const events = game.events;
    const seenIndex = lastSeenEvent ? events.indexOf(lastSeenEvent) : -1;
    const fresh = events.slice(seenIndex + 1);
    lastSeenEvent = events.length > 0 ? events[events.length - 1] : null;

    fresh.forEach((event) => {
      if (event.type === "well") {
        sfx("score");
        return;
      }

      if (event.type === "shadow") {
        sfx("error");
        return;
      }

      if (event.type === "phase") {
        sfx("match");
        return;
      }

      if (event.type === "lost") {
        sfx("lose");
        newBest = game.score > best;
        if (newBest) {
          best = game.score;
          saveBest(best);
        }
      }
    });
  }

  function $(selector) {
    return document.querySelector(selector);
  }

  function formatClock(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safe / 60);
    const rest = safe % 60;
    return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }

  function setText(element, value) {
    if (element) {
      element.textContent = value;
    }
  }

  function latestEvent() {
    return game.events.length > 0 ? game.events[game.events.length - 1] : null;
  }

  function statusText() {
    if (game.state === "lost") {
      return "The relay went dark. Restart to open a fresh constellation.";
    }

    if (paused) {
      return "Paused. Resume when the shadow pulses are readable.";
    }

    const event = latestEvent();
    if (event) {
      return event.detail;
    }

    if (game.energy < 30) {
      return "Energy is low. Reach a moonwell to refill the relay.";
    }

    return "Charge every moonwell before the relay fades.";
  }

  function updateHud() {
    const energy = Math.round(game.energy);

    setText(elements.phase, String(game.phase));
    setText(elements.wells, `${game.chargedWells}/${game.totalWells}`);
    setText(elements.score, scoreFormat.format(game.score));
    setText(elements.best, scoreFormat.format(best));
    setText(elements.energyLabel, `${energy}%`);
    setText(elements.state, game.state === "lost" ? "Dark" : paused ? "Paused" : "Live");
    setText(elements.status, statusText());
    setText(elements.clock, formatClock(game.time));

    if (elements.energyMeter) {
      elements.energyMeter.style.width = `${Math.max(0, Math.min(100, game.energy))}%`;
    }

    renderLog();
    updateOverlay();
  }

  function renderLog() {
    if (!elements.log) {
      return;
    }

    const entries = game.events.slice(-5).reverse();
    elements.log.innerHTML = "";

    if (entries.length === 0) {
      const item = document.createElement("p");
      item.textContent = "Moonwells glow when the relay enters their tile.";
      elements.log.appendChild(item);
      return;
    }

    entries.forEach((entry) => {
      const item = document.createElement("p");
      item.textContent = `${formatClock(entry.time)}  ${entry.detail}`;
      elements.log.appendChild(item);
    });
  }

  function showOverlay(mode) {
    if (!elements.overlay) {
      return;
    }

    const isLost = mode === "lost";
    elements.overlay.hidden = false;
    setText(elements.overlayKicker, isLost ? "Run ended" : "Relay paused");
    setText(elements.overlayTitle, isLost ? "The Moonwell Went Dark" : "Hold The Pattern");
    setText(
      elements.overlayText,
      isLost
        ? `Score ${scoreFormat.format(game.score)} across ${game.phase} phase${game.phase === 1 ? "" : "s"}.${newBest ? " New best!" : ""}`
        : "Shadow pulses keep drifting while the pattern waits for your next move."
    );
    setText(elements.overlayPrimary, isLost ? "Restart" : "Restart");
    setText(elements.overlaySecondary, "Resume");
    elements.overlaySecondary.hidden = isLost;
  }

  function hideOverlay() {
    if (elements.overlay) {
      elements.overlay.hidden = true;
    }
  }

  function updateOverlay() {
    if (game.state === "lost") {
      showOverlay("lost");
      return;
    }

    if (paused) {
      showOverlay("paused");
      return;
    }

    hideOverlay();
  }

  function boardMetrics() {
    const horizontal = 68;
    const vertical = 66;
    const hexRadius = 28;
    const oddOffset = 30;
    const boardWidth = (game.width - 1) * horizontal + oddOffset + hexRadius * 2;
    const boardHeight = (game.height - 1) * vertical + hexRadius * 2;

    return {
      horizontal,
      vertical,
      hexRadius,
      oddOffset,
      left: (elements.canvas.width - boardWidth) / 2 + hexRadius,
      top: (elements.canvas.height - boardHeight) / 2 + hexRadius + 12,
    };
  }

  function cellCenter(metrics, x, y) {
    return {
      x: metrics.left + x * metrics.horizontal + (y % 2 === 1 ? metrics.oddOffset : 0),
      y: metrics.top + y * metrics.vertical,
    };
  }

  function drawHex(ctx, x, y, radius) {
    ctx.beginPath();
    for (let index = 0; index < 6; index += 1) {
      const angle = Math.PI / 6 + (Math.PI * 2 * index) / 6;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (index === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
  }

  function drawBackground(ctx) {
    const gradient = ctx.createRadialGradient(280, 130, 40, 480, 310, 520);
    gradient.addColorStop(0, "rgba(110, 231, 246, 0.18)");
    gradient.addColorStop(0.52, "rgba(155, 135, 255, 0.09)");
    gradient.addColorStop(1, "rgba(7, 9, 14, 0.2)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, elements.canvas.width, elements.canvas.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
    for (let index = 0; index < 46; index += 1) {
      const x = (index * 83 + 37) % elements.canvas.width;
      const y = (index * 47 + 61) % elements.canvas.height;
      const size = index % 5 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBoard(ctx, metrics) {
    for (let y = 0; y < game.height; y += 1) {
      for (let x = 0; x < game.width; x += 1) {
        const center = cellCenter(metrics, x, y);
        const crater = core.isCrater(game, x, y);
        drawHex(ctx, center.x, center.y, metrics.hexRadius);
        ctx.fillStyle = crater ? "rgba(255, 107, 138, 0.12)" : "rgba(255, 255, 255, 0.07)";
        ctx.strokeStyle = crater ? "rgba(255, 107, 138, 0.3)" : "rgba(255, 255, 255, 0.15)";
        ctx.lineWidth = 1.4;
        ctx.fill();
        ctx.stroke();

        if (crater) {
          ctx.fillStyle = "rgba(255, 107, 138, 0.42)";
          ctx.beginPath();
          ctx.arc(center.x, center.y, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawWells(ctx, metrics) {
    game.wells.forEach((well) => {
      const center = cellCenter(metrics, well.x, well.y);
      const glow = well.charged ? "rgba(62, 207, 142, 0.62)" : "rgba(248, 193, 74, 0.54)";

      ctx.strokeStyle = glow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(center.x, center.y, 15, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = well.charged ? "#3ecf8e" : "#f8c14a";
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      drawHex(ctx, center.x, center.y, 9);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function drawShadows(ctx, metrics) {
    game.shadows.forEach((shadow) => {
      const center = cellCenter(metrics, shadow.x, shadow.y);
      const pulse = 1 + Math.sin(game.time * 5 + shadow.x) * 0.12;

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "rgba(255, 107, 138, 0.82)";
      ctx.shadowColor = "rgba(255, 107, 138, 0.62)";
      ctx.shadowBlur = 18;
      ctx.fillRect(-9 * pulse, -9 * pulse, 18 * pulse, 18 * pulse);
      ctx.restore();
      ctx.shadowBlur = 0;
    });
  }

  function drawPlayer(ctx, metrics) {
    const center = cellCenter(metrics, game.player.x, game.player.y);
    const safe = game.time < game.invulnerableUntil;

    ctx.strokeStyle = safe ? "rgba(255, 255, 255, 0.8)" : "rgba(110, 231, 246, 0.78)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#6ee7f6";
    ctx.shadowColor = "rgba(110, 231, 246, 0.76)";
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#111318";
    ctx.beginPath();
    ctx.arc(center.x + 4, center.y - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
    const canvas = elements.canvas;
    const ctx = canvas.getContext("2d");
    const metrics = boardMetrics();

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground(ctx);
    drawBoard(ctx, metrics);
    drawWells(ctx, metrics);
    drawShadows(ctx, metrics);
    drawPlayer(ctx, metrics);
  }

  function attemptMove(direction) {
    if (paused || game.state !== "playing") {
      return;
    }

    const vector = moveVectors[direction];
    if (!vector) {
      return;
    }

    const previous = { x: game.player.x, y: game.player.y };
    core.movePlayer(game, vector[0], vector[1]);
    if (game.player.x !== previous.x || game.player.y !== previous.y) {
      sfx("move");
    }
    handleNewEvents();
    updateHud();
    render();
  }

  function togglePause() {
    if (game.state === "lost") {
      return;
    }

    paused = !paused;
    updateHud();
  }

  function restart() {
    sfx("click");
    game = core.createGame({ seed: Date.now() });
    paused = false;
    newBest = false;
    lastSeenEvent = null;
    lastFrame = performance.now();
    hideOverlay();
    updateHud();
    render();
    elements.canvas.focus({ preventScroll: true });
  }

  function tick(timestamp) {
    if (!lastFrame) {
      lastFrame = timestamp;
    }

    const dt = Math.min(0.08, (timestamp - lastFrame) / 1000);
    lastFrame = timestamp;

    if (!paused && game.state === "playing") {
      core.updateGame(game, dt);
      handleNewEvents();
      updateHud();
    }

    render();
    requestAnimationFrame(tick);
  }

  function bindEvents() {
    document.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        togglePause();
        return;
      }

      if (event.key === "r" || event.key === "R") {
        restart();
        return;
      }

      const direction = keyMap[event.key];
      if (direction) {
        event.preventDefault();
        attemptMove(direction);
      }
    });

    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => attemptMove(button.dataset.move));
    });

    elements.pause.addEventListener("click", togglePause);
    elements.restart.addEventListener("click", restart);
    elements.overlayPrimary.addEventListener("click", restart);
    elements.overlaySecondary.addEventListener("click", togglePause);
    elements.canvas.addEventListener("pointerdown", () => {
      elements.canvas.focus({ preventScroll: true });
    });
  }

  function collectElements() {
    elements.canvas = $("[data-canvas]");
    elements.phase = $("[data-phase]");
    elements.wells = $("[data-wells]");
    elements.score = $("[data-score]");
    elements.best = $("[data-best]");
    elements.energyLabel = $("[data-energy-label]");
    elements.energyMeter = $("[data-energy-meter]");
    elements.state = $("[data-state]");
    elements.status = $("[data-status]");
    elements.clock = $("[data-clock]");
    elements.log = $("[data-log]");
    elements.pause = $("[data-pause]");
    elements.restart = $("[data-restart]");
    elements.overlay = $("[data-overlay]");
    elements.overlayKicker = $("[data-overlay-kicker]");
    elements.overlayTitle = $("[data-overlay-title]");
    elements.overlayText = $("[data-overlay-text]");
    elements.overlayPrimary = $("[data-overlay-primary]");
    elements.overlaySecondary = $("[data-overlay-secondary]");
  }

  document.addEventListener("DOMContentLoaded", () => {
    collectElements();
    const muteBtn = document.querySelector("[data-mute]");
    if (window.GameSfx) window.GameSfx.bindButton(muteBtn);
    game = core.createGame({ seed: Date.now() });
    bindEvents();
    updateHud();
    render();
    requestAnimationFrame(tick);
  });
})();
