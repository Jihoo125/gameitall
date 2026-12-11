(function initPrismCourier() {
  const core = window.PrismCore;

  if (!core) {
    return;
  }

  const canvas = document.querySelector("[data-canvas]");
  const context = canvas ? canvas.getContext("2d") : null;
  const elements = {
    battery: document.querySelector("[data-battery]"),
    best: document.querySelector("[data-best]"),
    cargo: document.querySelector("[data-cargo]"),
    district: document.querySelector("[data-district]"),
    gateState: document.querySelector("[data-gate-state]"),
    log: document.querySelector("[data-log]"),
    meter: document.querySelector("[data-prism-meter]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayPrimary: document.querySelector("[data-overlay-primary]"),
    overlaySecondary: document.querySelector("[data-overlay-secondary]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    pause: document.querySelector("[data-pause]"),
    prisms: document.querySelector("[data-prisms]"),
    restart: document.querySelector("[data-restart]"),
    score: document.querySelector("[data-score]"),
    state: document.querySelector("[data-state]"),
    status: document.querySelector("[data-status]"),
  };

  if (!canvas || !context) {
    return;
  }

  const MOVE_BY_ACTION = {
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
  };

  const KEY_ACTIONS = {
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    a: "left",
    d: "right",
    s: "down",
    w: "up",
  };

  let game = core.createGame();
  let paused = false;
  let lastFrame = performance.now();
  let boardMetrics = null;
  const BEST_KEY = "gameitall-prism-best";
  let best = loadBest();
  let newBest = false;
  let lastSeenEvent = null;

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
      if (event.type === "pickup") {
        sfx("hit");
        return;
      }

      if (event.type === "delivery") {
        sfx("score");
        return;
      }

      if (event.type === "hit") {
        sfx("error");
        return;
      }

      if (event.type === "district") {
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

  function setText(element, value) {
    if (element) {
      element.textContent = value;
    }
  }

  function formatScore(value) {
    return new Intl.NumberFormat("en-US").format(value);
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const nextRadius = Math.min(radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.moveTo(x + nextRadius, y);
    ctx.lineTo(x + width - nextRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + nextRadius);
    ctx.lineTo(x + width, y + height - nextRadius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - nextRadius, y + height);
    ctx.lineTo(x + nextRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - nextRadius);
    ctx.lineTo(x, y + nextRadius);
    ctx.quadraticCurveTo(x, y, x + nextRadius, y);
    ctx.closePath();
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, rect.width || 990);
    const height = Math.max(260, rect.height || 650);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextWidth = Math.round(width * dpr);
    const nextHeight = Math.round(height * dpr);

    if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
      canvas.width = nextWidth;
      canvas.height = nextHeight;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  function getBoardMetrics(width, height) {
    const margin = width < 560 ? 16 : 30;
    const tile = Math.floor(
      Math.min((width - margin * 2) / game.width, (height - margin * 2) / game.height),
    );
    const boardWidth = tile * game.width;
    const boardHeight = tile * game.height;

    return {
      boardHeight,
      boardWidth,
      offsetX: (width - boardWidth) / 2,
      offsetY: (height - boardHeight) / 2,
      tile,
    };
  }

  function cellCenter(metrics, x, y) {
    return {
      x: metrics.offsetX + x * metrics.tile + metrics.tile / 2,
      y: metrics.offsetY + y * metrics.tile + metrics.tile / 2,
    };
  }

  function drawBoardBackground(metrics) {
    const { boardHeight, boardWidth, offsetX, offsetY, tile } = metrics;

    context.fillStyle = "#15161d";
    roundRect(context, offsetX - 10, offsetY - 10, boardWidth + 20, boardHeight + 20, 18);
    context.fill();

    context.strokeStyle = "rgba(255, 255, 255, 0.08)";
    context.lineWidth = 1;

    for (let x = 0; x <= game.width; x += 1) {
      const lineX = offsetX + x * tile;
      context.beginPath();
      context.moveTo(lineX, offsetY);
      context.lineTo(lineX, offsetY + boardHeight);
      context.stroke();
    }

    for (let y = 0; y <= game.height; y += 1) {
      const lineY = offsetY + y * tile;
      context.beginPath();
      context.moveTo(offsetX, lineY);
      context.lineTo(offsetX + boardWidth, lineY);
      context.stroke();
    }
  }

  function drawGate(metrics) {
    const center = cellCenter(metrics, game.gate.x, game.gate.y);
    const size = metrics.tile * 0.72;

    context.save();
    context.translate(center.x, center.y);
    context.fillStyle = "rgba(34, 211, 238, 0.16)";
    context.strokeStyle = "#22d3ee";
    context.lineWidth = 3;
    roundRect(context, -size / 2, -size / 2, size, size, 8);
    context.fill();
    context.stroke();
    context.strokeStyle = "rgba(248, 193, 74, 0.85)";
    context.beginPath();
    context.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawBlocks(metrics) {
    game.blocks.forEach((block) => {
      const x = metrics.offsetX + block.x * metrics.tile + metrics.tile * 0.14;
      const y = metrics.offsetY + block.y * metrics.tile + metrics.tile * 0.14;
      const size = metrics.tile * 0.72;

      context.fillStyle = "rgba(255, 255, 255, 0.12)";
      context.strokeStyle = "rgba(255, 255, 255, 0.22)";
      context.lineWidth = 1;
      roundRect(context, x, y, size, size, 8);
      context.fill();
      context.stroke();

      context.strokeStyle = "rgba(255, 255, 255, 0.16)";
      for (let line = -size; line < size; line += 12) {
        context.beginPath();
        context.moveTo(x + line, y + size);
        context.lineTo(x + line + size, y);
        context.stroke();
      }
    });
  }

  function drawPrisms(metrics) {
    game.prisms.forEach((prism) => {
      if (prism.collected) {
        return;
      }

      const center = cellCenter(metrics, prism.x, prism.y);
      const size = metrics.tile * 0.28;

      context.save();
      context.translate(center.x, center.y);
      context.rotate(Math.PI / 4);
      context.fillStyle = "#f8c14a";
      context.shadowColor = "rgba(248, 193, 74, 0.6)";
      context.shadowBlur = 18;
      roundRect(context, -size, -size, size * 2, size * 2, 5);
      context.fill();
      context.restore();
    });
  }

  function drawDrones(metrics) {
    game.drones.forEach((drone) => {
      const center = cellCenter(metrics, drone.x, drone.y);
      const radius = metrics.tile * 0.26;

      context.save();
      context.translate(center.x, center.y);
      context.fillStyle = "#fb7185";
      context.shadowColor = "rgba(251, 113, 133, 0.46)";
      context.shadowBlur = 16;
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = "#15161d";
      context.fillRect(-radius * 0.45, -2, radius * 0.9, 4);
      context.restore();
    });
  }

  function drawPlayer(metrics) {
    const center = cellCenter(metrics, game.player.x, game.player.y);
    const size = metrics.tile * 0.48;
    const invulnerable = game.time < game.invulnerableUntil;

    context.save();
    context.translate(center.x, center.y);
    context.globalAlpha = invulnerable && Math.floor(game.time * 12) % 2 === 0 ? 0.48 : 1;
    context.fillStyle = "#22d3ee";
    context.shadowColor = "rgba(34, 211, 238, 0.56)";
    context.shadowBlur = 18;
    roundRect(context, -size / 2, -size / 2, size, size, 9);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = "#15161d";
    context.fillRect(-size * 0.2, -size * 0.06, size * 0.4, size * 0.12);

    if (game.carrying > 0) {
      context.fillStyle = "#f8c14a";
      context.beginPath();
      context.arc(size * 0.38, -size * 0.35, Math.max(4, size * 0.18), 0, Math.PI * 2);
      context.fill();
    }

    context.restore();
  }

  function draw() {
    const size = resizeCanvas();
    boardMetrics = getBoardMetrics(size.width, size.height);

    context.clearRect(0, 0, size.width, size.height);

    const gradient = context.createLinearGradient(0, 0, size.width, size.height);
    gradient.addColorStop(0, "#15161d");
    gradient.addColorStop(0.52, "#202431");
    gradient.addColorStop(1, "#2a2033");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size.width, size.height);

    drawBoardBackground(boardMetrics);
    drawGate(boardMetrics);
    drawBlocks(boardMetrics);
    drawPrisms(boardMetrics);
    drawDrones(boardMetrics);
    drawPlayer(boardMetrics);
  }

  function eventText(event) {
    if (event.type === "pickup") {
      return "Prism secured";
    }

    if (event.type === "delivery") {
      return event.detail;
    }

    if (event.type === "hit") {
      return "Drone contact";
    }

    if (event.type === "district") {
      return event.detail;
    }

    if (event.type === "lost") {
      return "Battery empty";
    }

    return event.detail || event.type;
  }

  function updateLog() {
    if (!elements.log) {
      return;
    }

    const events = game.events.slice(-5).reverse();
    elements.log.innerHTML = "";

    if (events.length === 0) {
      const line = document.createElement("div");
      line.className = "prism-log-line";
      line.innerHTML = "<span>00</span><code>Awaiting first pickup</code>";
      elements.log.append(line);
      return;
    }

    events.forEach((event) => {
      const line = document.createElement("div");
      line.className = "prism-log-line";

      const time = document.createElement("span");
      time.textContent = String(Math.floor(event.time)).padStart(2, "0");

      const code = document.createElement("code");
      code.textContent = eventText(event);

      line.append(time, code);
      elements.log.append(line);
    });
  }

  function updateOverlay() {
    if (!elements.overlay) {
      return;
    }

    const lost = game.state === "lost";

    if (!paused && !lost) {
      elements.overlay.hidden = true;
      return;
    }

    elements.overlay.hidden = false;
    setText(elements.overlayKicker, lost ? "Run ended" : "Paused");
    setText(elements.overlayTitle, lost ? "Battery drained" : "Courier holding");
    setText(
      elements.overlayText,
      lost
        ? `Score ${formatScore(game.score)}.${newBest ? " New best!" : ""} Restart the route and keep more distance from patrol drones.`
        : "Resume when the next delivery path is clear.",
    );

    if (elements.overlaySecondary) {
      elements.overlaySecondary.hidden = lost;
    }
  }

  function updateHud() {
    const deliveredLabel = `${game.delivered}/${game.totalPrisms}`;
    const progress = game.totalPrisms > 0 ? (game.delivered / game.totalPrisms) * 100 : 0;
    const status = game.state === "lost"
      ? "Battery empty. Restart the route."
      : game.carrying > 0
        ? "Cargo loaded. Return to the south gate."
        : "Collect prisms, then unload at the gate.";

    setText(elements.battery, String(game.battery));
    setText(elements.cargo, String(game.carrying));
    setText(elements.district, String(game.district));
    setText(elements.gateState, game.carrying > 0 ? "Unload" : "Open");
    setText(elements.prisms, deliveredLabel);
    setText(elements.score, formatScore(game.score));
    setText(elements.best, formatScore(best));
    setText(elements.state, game.state === "lost" ? "Lost" : paused ? "Paused" : "Live");
    setText(elements.status, status);

    if (elements.status) {
      elements.status.classList.toggle("is-alert", game.state === "lost");
      elements.status.classList.toggle("is-good", game.carrying > 0 && game.state === "playing");
    }

    if (elements.meter) {
      elements.meter.style.width = `${progress}%`;
    }

    updateLog();
    updateOverlay();
  }

  function restart() {
    sfx("click");
    game = core.createGame({ seed: Date.now() });
    paused = false;
    newBest = false;
    lastSeenEvent = null;
    lastFrame = performance.now();
    canvas.focus({ preventScroll: true });
    updateHud();
    draw();
  }

  function togglePause() {
    if (game.state === "lost") {
      return;
    }

    paused = !paused;
    lastFrame = performance.now();
    updateHud();
  }

  function move(action) {
    const vector = MOVE_BY_ACTION[action];

    if (!vector || paused || game.state !== "playing") {
      return;
    }

    const previous = { x: game.player.x, y: game.player.y };
    core.movePlayer(game, vector[0], vector[1]);
    if (game.player.x !== previous.x || game.player.y !== previous.y) {
      sfx("move");
    }
    handleNewEvents();
    updateHud();
    draw();
  }

  function handleCanvasPointer(event) {
    if (!boardMetrics || paused || game.state !== "playing") {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const cellX = Math.floor((x - boardMetrics.offsetX) / boardMetrics.tile);
    const cellY = Math.floor((y - boardMetrics.offsetY) / boardMetrics.tile);

    if (cellX < 0 || cellY < 0 || cellX >= game.width || cellY >= game.height) {
      return;
    }

    const dx = cellX - game.player.x;
    const dy = cellY - game.player.y;

    if (Math.abs(dx) > Math.abs(dy)) {
      move(dx > 0 ? "right" : "left");
    } else if (dy !== 0) {
      move(dy > 0 ? "down" : "up");
    }
  }

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  document.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => move(button.dataset.move));
  });

  if (elements.restart) {
    elements.restart.addEventListener("click", restart);
  }

  if (elements.pause) {
    elements.pause.addEventListener("click", togglePause);
  }

  if (elements.overlayPrimary) {
    elements.overlayPrimary.addEventListener("click", restart);
  }

  if (elements.overlaySecondary) {
    elements.overlaySecondary.addEventListener("click", togglePause);
  }

  canvas.addEventListener("pointerdown", handleCanvasPointer);
  canvas.addEventListener("focus", draw);

  window.addEventListener("keydown", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const action = KEY_ACTIONS[key];

    if (action) {
      event.preventDefault();
      move(action);
      return;
    }

    if (key === " " || key === "p") {
      event.preventDefault();
      togglePause();
      return;
    }

    if (key === "r") {
      event.preventDefault();
      restart();
    }
  });

  function loop(now) {
    const dt = Math.min(0.08, (now - lastFrame) / 1000);
    lastFrame = now;

    if (!paused && game.state === "playing") {
      core.updateGame(game, dt);
      handleNewEvents();
    }

    updateHud();
    draw();
    requestAnimationFrame(loop);
  }

  updateHud();
  draw();
  canvas.focus({ preventScroll: true });
  requestAnimationFrame(loop);
})();
