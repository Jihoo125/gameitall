(function initFluxlineGame() {
  "use strict";

  const Core = window.FluxlineCore;
  const canvas = document.querySelector("[data-canvas]");

  if (!Core || !canvas) {
    return;
  }

  const context = canvas.getContext("2d");
  const elements = {
    state: document.querySelector("[data-state]"),
    status: document.querySelector("[data-status]"),
    phase: document.querySelector("[data-phase]"),
    fuses: document.querySelector("[data-fuses]"),
    score: document.querySelector("[data-score]"),
    best: document.querySelector("[data-best]"),
    mute: document.querySelector("[data-mute]"),
    energyLabel: document.querySelector("[data-energy-label]"),
    energyMeter: document.querySelector("[data-energy-meter]"),
    polarityLabel: document.querySelector("[data-polarity-label]"),
    polarityButtons: Array.from(document.querySelectorAll("[data-polarity]")),
    moveButtons: Array.from(document.querySelectorAll("[data-move]")),
    pause: document.querySelector("[data-pause]"),
    restart: document.querySelector("[data-restart]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayPrimary: document.querySelector("[data-overlay-primary]"),
    overlaySecondary: document.querySelector("[data-overlay-secondary]"),
    clock: document.querySelector("[data-clock]"),
    log: document.querySelector("[data-log]"),
  };
  const colors = {
    cyan: "#3ecf8e",
    magenta: "#fb7185",
    amber: "#f8c14a",
    ink: "#171717",
    muted: "#707070",
    line: "#dfdfdf",
    panel: "#ffffff",
    night: "#1c1c1c",
    soft: "#fafafa",
  };
  const logs = [];
  const BEST_KEY = "gameitall-fluxline-best";
  const EVENT_SOUNDS = {
    move: "move",
    gate: "flip",
    fuse: "score",
    blocked: "error",
    surge: "error",
    "quiet-surge": "hit",
    polarity: "flip",
  };
  let state = Core.createGame();
  let best = loadBest();
  let newBest = false;
  let settledStatus = null;
  let paused = false;
  let lastFrame = performance.now();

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

  function settleRun() {
    if (state.status === "playing" || settledStatus === state.status) {
      return;
    }

    settledStatus = state.status;
    newBest = state.score > best;
    if (newBest) {
      best = state.score;
      saveBest(best);
    }
    sfx(state.status === "won" ? "win" : "lose");
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    render();
  }

  function dispatchMove(direction) {
    if (paused || state.status !== "playing") {
      return;
    }

    const previousEvent = state.lastEvent;
    state = Core.move(state, direction);
    const sound = EVENT_SOUNDS[state.lastEvent];
    if (sound) {
      sfx(sound);
    }
    if (state.lastEvent !== "move" || previousEvent !== state.lastEvent) {
      pushLog(state.message);
    }
    updateUi();
    render();
    canvas.focus({ preventScroll: true });
  }

  function dispatchPolarity(polarity) {
    if (paused || state.status !== "playing") {
      return;
    }

    state = Core.setPolarity(state, polarity);
    sfx("flip");
    pushLog(state.message);
    updateUi();
    render();
    canvas.focus({ preventScroll: true });
  }

  function restartGame() {
    sfx("click");
    state = Core.restart();
    paused = false;
    newBest = false;
    settledStatus = null;
    logs.length = 0;
    pushLog("Switchboard reset.");
    hideOverlay();
    updateUi();
    render();
    canvas.focus({ preventScroll: true });
  }

  function togglePause() {
    if (state.status !== "playing") {
      return;
    }

    paused = !paused;
    if (paused) {
      showOverlay("Paused", "Signal held", "Resume the switchboard when you are ready.");
    } else {
      hideOverlay();
    }
    updateUi();
  }

  function updateUi() {
    const energy = Math.max(0, Math.round(state.energy));
    const collected = state.board.fuses.length - state.remaining;
    const polarity = Core.currentPolarity(state);

    elements.state.textContent = state.status === "playing" && !paused ? "Live" : capitalize(state.status);
    elements.status.textContent = state.message;
    elements.phase.textContent = state.phase;
    elements.fuses.textContent = `${collected}/${state.board.fuses.length}`;
    elements.score.textContent = state.score.toLocaleString("en-US");
    elements.best.textContent = best.toLocaleString("en-US");
    elements.energyLabel.textContent = `${energy}%`;
    elements.energyMeter.style.width = `${energy}%`;
    elements.clock.textContent = formatTime(state.elapsed);
    elements.polarityLabel.textContent = capitalize(polarity);

    elements.polarityButtons.forEach((button) => {
      const isActive = button.dataset.polarity === polarity;
      button.setAttribute("aria-pressed", String(isActive));
    });

    settleRun();

    if (state.status === "won") {
      showOverlay("Relay closed", "Fluxline complete", `Score ${state.score.toLocaleString("en-US")} with ${energy}% energy left.${newBest ? " New best!" : ""}`);
    }

    if (state.status === "lost") {
      showOverlay("Spark lost", "Board went dark", `${state.message}${newBest ? " New best!" : ""}`);
    }
  }

  function render() {
    if (!context) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle = colors.soft;
    context.fillRect(0, 0, width, height);

    const board = state.board;
    const cellSize = Math.floor(Math.min((width - 40) / board.width, (height - 40) / board.height));
    const boardWidth = cellSize * board.width;
    const boardHeight = cellSize * board.height;
    const offsetX = Math.floor((width - boardWidth) / 2);
    const offsetY = Math.floor((height - boardHeight) / 2);

    drawBoardFrame(offsetX, offsetY, boardWidth, boardHeight);

    for (let y = 0; y < board.height; y += 1) {
      for (let x = 0; x < board.width; x += 1) {
        drawCell(x, y, offsetX, offsetY, cellSize);
      }
    }

    drawPlayer(offsetX, offsetY, cellSize);
  }

  function drawBoardFrame(x, y, width, height) {
    context.fillStyle = colors.panel;
    roundRect(x - 10, y - 10, width + 20, height + 20, 12);
    context.fill();
    context.strokeStyle = colors.line;
    context.lineWidth = 1;
    context.stroke();
  }

  function drawCell(x, y, offsetX, offsetY, size) {
    const tile = Core.getTile(state, x, y);
    const left = offsetX + x * size;
    const top = offsetY + y * size;
    const padding = Math.max(4, Math.floor(size * 0.1));
    const inner = size - padding * 2;

    context.strokeStyle = "#ededed";
    context.lineWidth = 1;
    context.strokeRect(left + 0.5, top + 0.5, size - 1, size - 1);

    if (tile === "#") {
      context.fillStyle = colors.night;
      roundRect(left + 3, top + 3, size - 6, size - 6, 8);
      context.fill();
      return;
    }

    if (tile === "F" && !state.collected[Core.cellKey(x, y)]) {
      drawFuse(left, top, size, padding, inner);
      return;
    }

    if (Core.GATES[tile]) {
      drawGate(tile, left, top, size, padding, inner);
      return;
    }

    if (tile === "~") {
      drawSurge(x, y, left, top, size, padding, inner);
      return;
    }

    if (tile === "O") {
      drawRelay(left, top, size, padding, inner);
    }
  }

  function drawFuse(left, top, size, padding, inner) {
    context.fillStyle = "rgba(62, 207, 142, 0.1)";
    roundRect(left + padding, top + padding, inner, inner, 8);
    context.fill();
    context.strokeStyle = colors.cyan;
    context.stroke();
    context.fillStyle = colors.cyan;
    context.beginPath();
    context.arc(left + size / 2, top + size / 2, size * 0.16, 0, Math.PI * 2);
    context.fill();
  }

  function drawGate(tile, left, top, size, padding, inner) {
    const polarity = Core.GATES[tile];
    const active = Core.currentPolarity(state) === polarity;

    context.fillStyle = active ? `${colors[polarity]}22` : "#f1f1f1";
    roundRect(left + padding, top + padding, inner, inner, 8);
    context.fill();
    context.strokeStyle = active ? colors[polarity] : "#c7c7c7";
    context.lineWidth = active ? 3 : 1;
    context.stroke();
    context.fillStyle = active ? colors[polarity] : colors.muted;
    context.font = "500 16px Inter, Arial, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(tile.toUpperCase(), left + size / 2, top + size / 2);
  }

  function drawSurge(x, y, left, top, size, padding, inner) {
    const active = Core.isSurgeActive(state, x, y);

    context.fillStyle = active ? "rgba(251, 113, 133, 0.16)" : "#f6f6f6";
    roundRect(left + padding, top + padding, inner, inner, 8);
    context.fill();
    context.strokeStyle = active ? colors.magenta : "#d4d4d4";
    context.stroke();
    context.beginPath();
    context.moveTo(left + size * 0.33, top + size * 0.28);
    context.lineTo(left + size * 0.52, top + size * 0.45);
    context.lineTo(left + size * 0.41, top + size * 0.45);
    context.lineTo(left + size * 0.67, top + size * 0.72);
    context.strokeStyle = active ? colors.magenta : colors.muted;
    context.lineWidth = 3;
    context.stroke();
  }

  function drawRelay(left, top, size, padding, inner) {
    const unlocked = state.remaining === 0;

    context.fillStyle = unlocked ? "rgba(248, 193, 74, 0.18)" : "#f4f4f4";
    roundRect(left + padding, top + padding, inner, inner, 8);
    context.fill();
    context.strokeStyle = unlocked ? colors.amber : "#c7c7c7";
    context.lineWidth = unlocked ? 3 : 1;
    context.stroke();
    context.fillStyle = unlocked ? colors.amber : colors.muted;
    context.beginPath();
    context.arc(left + size / 2, top + size / 2, size * 0.2, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayer(offsetX, offsetY, size) {
    const polarity = Core.currentPolarity(state);
    const x = offsetX + state.player.x * size + size / 2;
    const y = offsetY + state.player.y * size + size / 2;
    const pulse = Math.sin(performance.now() / 130) * 3;

    context.save();
    context.shadowColor = colors[polarity];
    context.shadowBlur = 18;
    context.fillStyle = colors[polarity];
    context.beginPath();
    context.arc(x, y, size * 0.24 + pulse, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = colors.ink;
    context.beginPath();
    context.arc(x, y, size * 0.08, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function roundRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function showOverlay(kicker, title, text) {
    elements.overlay.hidden = false;
    elements.overlayKicker.textContent = kicker;
    elements.overlayTitle.textContent = title;
    elements.overlayText.textContent = text;
    elements.overlaySecondary.hidden = state.status !== "playing";
  }

  function hideOverlay() {
    elements.overlay.hidden = true;
  }

  function pushLog(message) {
    logs.unshift({
      time: formatTime(state.elapsed),
      message,
    });

    if (logs.length > 5) {
      logs.length = 5;
    }

    elements.log.innerHTML = logs
      .map((entry) => `<p><span>${entry.time}</span>${entry.message}</p>`)
      .join("");
  }

  function formatTime(totalSeconds) {
    const total = Math.max(0, Math.floor(totalSeconds));
    const minutes = String(Math.floor(total / 60)).padStart(2, "0");
    const seconds = String(total % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function frame(now) {
    const delta = (now - lastFrame) / 1000;
    lastFrame = now;

    if (!paused && state.status === "playing") {
      const previousStatus = state.status;
      state = Core.tick(state, delta);
      if (previousStatus !== state.status) {
        pushLog(state.message);
      }
      updateUi();
    }

    render();
    requestAnimationFrame(frame);
  }

  elements.moveButtons.forEach((button) => {
    button.addEventListener("click", () => dispatchMove(button.dataset.move));
  });

  elements.polarityButtons.forEach((button) => {
    button.addEventListener("click", () => dispatchPolarity(button.dataset.polarity));
  });

  if (window.GameSfx) window.GameSfx.bindButton(elements.mute);

  elements.pause.addEventListener("click", togglePause);
  elements.restart.addEventListener("click", restartGame);
  elements.overlayPrimary.addEventListener("click", restartGame);
  elements.overlaySecondary.addEventListener("click", () => {
    paused = false;
    hideOverlay();
    updateUi();
    canvas.focus({ preventScroll: true });
  });

  window.addEventListener("keydown", (event) => {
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

    if (keyMap[event.key]) {
      event.preventDefault();
      dispatchMove(keyMap[event.key]);
    }

    if (event.key === " ") {
      event.preventDefault();
      state = Core.cyclePolarity(state);
      if (state.status === "playing") {
        sfx("flip");
      }
      pushLog(state.message);
      updateUi();
      render();
    }

    if (event.key === "Escape") {
      togglePause();
    }
  });

  window.addEventListener("resize", resizeCanvas);
  pushLog("Switchboard armed.");
  updateUi();
  resizeCanvas();
  requestAnimationFrame(frame);
})();
