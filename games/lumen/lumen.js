(function attachLumenRuntime() {
  const core = window.LumenCore;
  const scoreFormat = new Intl.NumberFormat("en-US");
  const laneColors = ["#70e0ff", "#f8c14a", "#ff6b8a", "#6ee7a8"];
  const keyMap = {
    1: 0,
    2: 1,
    3: 2,
    4: 3,
    a: 0,
    A: 0,
    s: 1,
    S: 1,
    d: 2,
    D: 2,
    f: 3,
    F: 3,
    ArrowLeft: 0,
    ArrowDown: 1,
    ArrowUp: 2,
    ArrowRight: 3,
  };

  const elements = {};
  const BEST_KEY = "gameitall-lumen-best";
  let game;
  let best = loadBest();
  let newBest = false;
  let lastSeenEvent = null;
  let paused = false;
  let lastFrame = 0;
  let laneFlash = [0, 0, 0, 0];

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
      if (event.type === "hit") {
        sfx("hit");
        return;
      }

      if (event.type === "misfire" || event.type === "miss") {
        sfx("error");
        return;
      }

      if (event.type === "stage") {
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
      return "Sync dropped. Restart to rearm the lanes.";
    }

    if (paused) {
      return "Paused.";
    }

    const event = latestEvent();
    if (event && event.type !== "start") {
      return event.detail;
    }

    return "Lumen pulses are falling toward the rail.";
  }

  function updateHud() {
    const sync = Math.round(game.sync);
    const pending = core.pendingCount(game);

    setText(elements.stage, String(game.stage));
    setText(elements.combo, `Combo ${game.combo}`);
    setText(elements.score, scoreFormat.format(game.score));
    setText(elements.best, scoreFormat.format(best));
    setText(elements.syncLabel, `${sync}%`);
    setText(elements.hits, `${game.hits}/${game.totalNotes}`);
    setText(elements.misses, String(game.misses));
    setText(elements.state, game.state === "lost" ? "Dropped" : paused ? "Paused" : "Live");
    setText(elements.status, statusText());
    setText(elements.clock, formatClock(game.time));
    setText(elements.pending, String(pending));

    if (elements.syncMeter) {
      elements.syncMeter.style.width = `${Math.max(0, Math.min(100, game.sync))}%`;
    }

    updateLaneButtons();
    renderLog();
    updateOverlay();
  }

  function updateLaneButtons() {
    document.querySelectorAll("[data-lane]").forEach((button) => {
      const lane = Number(button.dataset.lane);
      button.style.setProperty("--lane-color", laneColors[lane]);
      button.classList.toggle("is-lit", laneFlash[lane] > game.time);
    });
  }

  function renderLog() {
    if (!elements.log) {
      return;
    }

    const entries = game.events.slice(-5).reverse();
    elements.log.innerHTML = "";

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
    setText(elements.overlayKicker, isLost ? "Run ended" : "Paused");
    setText(elements.overlayTitle, isLost ? "Lanes Out Of Sync" : "Pattern Held");
    setText(
      elements.overlayText,
      isLost
        ? `Score ${scoreFormat.format(game.score)} with a max combo of ${game.maxCombo}.${newBest ? " New best!" : ""}`
        : `Stage ${game.stage} is waiting with ${core.pendingCount(game)} pulses still live.`
    );
    setText(elements.overlayPrimary, "Restart");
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

  function laneMetrics(canvas) {
    const gutter = 96;
    const usable = canvas.width - gutter * 2;
    const laneWidth = usable / core.LANES;
    return {
      gutter,
      laneWidth,
      railY: canvas.height * 0.78,
      spawnY: 80,
      missY: canvas.height - 54,
    };
  }

  function laneCenter(metrics, lane) {
    return metrics.gutter + metrics.laneWidth * lane + metrics.laneWidth / 2;
  }

  function noteY(metrics, note) {
    if (game.time <= note.hitTime) {
      const progress = core.noteProgress(game, note);
      return metrics.spawnY + (metrics.railY - metrics.spawnY) * progress;
    }

    const missProgress = Math.min(1, (game.time - note.hitTime) / core.MISS_WINDOW);
    return metrics.railY + (metrics.missY - metrics.railY) * missProgress;
  }

  function drawBackground(ctx, canvas) {
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#10131a");
    gradient.addColorStop(0.45, "#171822");
    gradient.addColorStop(1, "#241827");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
    for (let index = 0; index < 64; index += 1) {
      const x = (index * 71 + 33) % canvas.width;
      const y = (index * 47 + 51) % canvas.height;
      const size = index % 9 === 0 ? 1.7 : 1;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLanes(ctx, canvas, metrics) {
    for (let lane = 0; lane < core.LANES; lane += 1) {
      const x = metrics.gutter + metrics.laneWidth * lane;
      const color = laneColors[lane];
      const lit = laneFlash[lane] > game.time;

      ctx.fillStyle = lit ? `${color}22` : "rgba(255, 255, 255, 0.045)";
      ctx.fillRect(x + 8, 52, metrics.laneWidth - 16, canvas.height - 96);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 8.5, 52.5, metrics.laneWidth - 17, canvas.height - 97);

      ctx.fillStyle = color;
      ctx.globalAlpha = lit ? 0.55 : 0.22;
      ctx.fillRect(x + 12, metrics.railY - 4, metrics.laneWidth - 24, 8);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = color;
      ctx.lineWidth = lit ? 4 : 2;
      ctx.beginPath();
      ctx.arc(laneCenter(metrics, lane), metrics.railY, 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
      ctx.font = "600 20px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(lane + 1), laneCenter(metrics, lane), metrics.railY);
    }
  }

  function drawNotes(ctx, metrics) {
    game.notes.forEach((note) => {
      if (note.state !== "pending") {
        return;
      }

      const y = noteY(metrics, note);

      if (y < 48 || y > metrics.missY + 18) {
        return;
      }

      const x = laneCenter(metrics, note.lane);
      const radius = note.kind === "flare" ? 18 : 14;
      const color = laneColors[note.lane];

      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = color;
      ctx.shadowBlur = note.kind === "flare" ? 24 : 16;
      ctx.fillStyle = color;

      if (note.kind === "flare") {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawBeatLine(ctx, canvas, metrics) {
    const pulse = 0.5 + Math.sin(game.time * 8) * 0.5;
    const comboGlow = Math.min(0.45, game.combo / 40);

    ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + pulse * 0.12 + comboGlow})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, metrics.railY);
    ctx.lineTo(canvas.width - 64, metrics.railY);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + comboGlow})`;
    ctx.fillRect(66, metrics.railY + 42, canvas.width - 132, 1);
  }

  function render() {
    const canvas = elements.canvas;
    const ctx = canvas.getContext("2d");
    const metrics = laneMetrics(canvas);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground(ctx, canvas);
    drawLanes(ctx, canvas, metrics);
    drawBeatLine(ctx, canvas, metrics);
    drawNotes(ctx, metrics);
  }

  function attemptLane(lane) {
    if (paused || game.state !== "playing") {
      return;
    }

    const result = core.hitLane(game, lane);
    handleNewEvents();
    laneFlash[lane] = game.time + (result.hit ? 0.16 : 0.08);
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
    laneFlash = [0, 0, 0, 0];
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

      const lane = keyMap[event.key];
      if (Number.isInteger(lane)) {
        event.preventDefault();
        attemptLane(lane);
      }
    });

    document.querySelectorAll("[data-lane]").forEach((button) => {
      button.addEventListener("click", () => attemptLane(Number(button.dataset.lane)));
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
    elements.stage = $("[data-stage]");
    elements.combo = $("[data-combo]");
    elements.score = $("[data-score]");
    elements.best = $("[data-best]");
    elements.syncLabel = $("[data-sync-label]");
    elements.syncMeter = $("[data-sync-meter]");
    elements.hits = $("[data-hits]");
    elements.misses = $("[data-misses]");
    elements.pending = $("[data-pending]");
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
