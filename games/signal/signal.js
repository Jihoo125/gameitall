const DIR_ORDER = ["up", "right", "down", "left"];
const OPPOSITE = {
  up: "down",
  right: "left",
  down: "up",
  left: "right",
};

const DIR_VECTORS = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

const TILE_PORTS = {
  source: ["right"],
  target: ["left"],
  line: ["left", "right"],
  corner: ["up", "right"],
  tee: ["up", "right", "down"],
  cross: ["up", "right", "down", "left"],
  dead: ["up"],
};

function normalizeRotation(rotation) {
  return ((rotation % 4) + 4) % 4;
}

function rotatePort(port, rotation) {
  const index = DIR_ORDER.indexOf(port);
  return DIR_ORDER[(index + normalizeRotation(rotation)) % DIR_ORDER.length];
}

function keyFor(x, y) {
  return `${x},${y}`;
}

const TILE_PERIOD = {
  source: 4,
  target: 4,
  line: 2,
  corner: 4,
  tee: 4,
  cross: 1,
  dead: 4,
};

const GENERATED_LEVEL_NAMES = [
  "Cold Start",
  "Mesh Relay",
  "Shard Router",
  "Nightly Build",
  "Packet Storm",
  "Idle Worker",
  "Race Condition",
  "Backpressure",
  "Zero Downtime",
  "Root Access",
  "Dark Fiber",
  "Final Deploy",
];

const GENERATED_LABELS = [
  "API",
  "DB",
  "LOGS",
  "CDN",
  "AUTH",
  "QUEUE",
  "CACHE",
  "JOBS",
  "STORE",
  "NODE",
  "EDGE",
  "DNS",
  "VAULT",
  "PROXY",
  "RELAY",
  "SYNC",
];

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

function rotationForPorts(type, ports) {
  for (let rot = 0; rot < 4; rot += 1) {
    const rotated = TILE_PORTS[type].map((port) => rotatePort(port, rot));
    if (rotated.length === ports.size && rotated.every((port) => ports.has(port))) {
      return rot;
    }
  }
  return 0;
}

function rotationDistance(type, from, to) {
  const period = TILE_PERIOD[type] || 4;
  let best = 4;
  for (let rot = to; rot < to + 4; rot += period) {
    const diff = normalizeRotation(rot - from);
    best = Math.min(best, diff, 4 - diff);
  }
  return best;
}

function minimumRotations(tiles, solvedRots) {
  return tiles.reduce((total, tile) => {
    if (tile.locked) return total;
    return total + rotationDistance(tile.type, tile.rot, solvedRots.get(tile.id));
  }, 0);
}

function wireTypeForPorts(ports) {
  if (ports.size >= 4) return "cross";
  if (ports.size === 3) return "tee";
  if (ports.size === 2) {
    const [a, b] = [...ports];
    return OPPOSITE[a] === b ? "line" : "corner";
  }
  return "dead";
}

function growNetwork(random, cols, rows, targetCount) {
  const sourceY = 1 + Math.floor(random() * (rows - 2));
  const cells = new Map();
  const source = { x: 0, y: sourceY, ports: new Set(["right"]), kind: "source" };
  cells.set(keyFor(source.x, source.y), source);
  const start = { x: 1, y: sourceY, ports: new Set(["left"]), kind: "wire" };
  cells.set(keyFor(start.x, start.y), start);

  let frontier = [];
  const addExpansions = (cell) => {
    DIR_ORDER.forEach((dir) => {
      if (!cell.ports.has(dir)) frontier.push({ cell, dir });
    });
  };
  addExpansions(start);

  let placedTargets = 0;
  let guard = 0;
  while (placedTargets < targetCount) {
    guard += 1;
    if (guard > 400) return null;

    frontier = frontier.filter(({ cell, dir }) => {
      if (cell.ports.size >= 3) return false;
      const vector = DIR_VECTORS[dir];
      const x = cell.x + vector.dx;
      const y = cell.y + vector.dy;
      return x >= 0 && x < cols && y >= 0 && y < rows && !cells.has(keyFor(x, y));
    });
    if (frontier.length === 0) return null;

    const pick = frontier[Math.floor(random() * frontier.length)];
    frontier = frontier.filter((item) => item !== pick);
    const vector = DIR_VECTORS[pick.dir];
    const x = pick.cell.x + vector.dx;
    const y = pick.cell.y + vector.dy;
    pick.cell.ports.add(pick.dir);

    const asTarget = random() < 0.35;
    const cell = { x, y, ports: new Set([OPPOSITE[pick.dir]]), kind: asTarget ? "target" : "wire" };
    cells.set(keyFor(x, y), cell);
    if (asTarget) {
      placedTargets += 1;
    } else {
      addExpansions(cell);
    }
  }

  return { cells, sourceY };
}

function buildSolvedLevel(index) {
  const random = seededRandom(90001 + index * 7919);
  const last = GENERATED_LEVEL_NAMES.length - 1;
  const ramp = index / last;
  const cols = 6 + Math.round(ramp * 3);
  const rows = 5 + Math.round(ramp * 3);
  const targetCount = 2 + Math.floor((index * 3) / last);
  const decoyCount = 1 + Math.floor(index / 3);

  let network = null;
  for (let attempt = 0; attempt < 60 && !network; attempt += 1) {
    network = growNetwork(random, cols, rows, targetCount);
  }
  if (!network) return null;

  const labels = shuffle(GENERATED_LABELS, random).slice(0, targetCount);
  const tiles = [];
  let targetIndex = 0;
  let wireIndex = 0;

  network.cells.forEach((cell) => {
    const type =
      cell.kind === "source" ? "source" : cell.kind === "target" ? "target" : wireTypeForPorts(cell.ports);
    const tile = { id: "", type, x: cell.x, y: cell.y, rot: rotationForPorts(type, cell.ports) };

    if (type === "source") {
      tile.id = `g${index}-src`;
      tile.locked = true;
      tile.label = "SRC";
    } else if (type === "target") {
      tile.id = `g${index}-t${targetIndex}`;
      tile.label = labels[targetIndex];
      targetIndex += 1;
    } else {
      tile.id = `g${index}-w${wireIndex}`;
      wireIndex += 1;
    }
    tiles.push(tile);
  });

  const emptyCells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!network.cells.has(keyFor(x, y))) emptyCells.push({ x, y });
    }
  }
  shuffle(emptyCells, random)
    .slice(0, decoyCount)
    .forEach((spot, decoyIndex) => {
      tiles.push({
        id: `g${index}-d${decoyIndex}`,
        type: random() < 0.5 ? "dead" : "corner",
        x: spot.x,
        y: spot.y,
        rot: Math.floor(random() * 4),
      });
    });

  return { name: GENERATED_LEVEL_NAMES[index], cols, rows, tiles };
}

function generateLevel(index) {
  const level = buildSolvedLevel(index);
  const random = seededRandom(90001 + index * 7919 + 104729);
  const solvedRots = new Map(level.tiles.map((tile) => [tile.id, tile.rot]));

  level.tiles.forEach((tile) => {
    if (tile.locked) return;
    tile.rot = normalizeRotation(tile.rot + Math.floor(random() * 4));
  });

  let minRot = minimumRotations(level.tiles, solvedRots);
  if (minRot === 0) {
    const tile = level.tiles.find((item) => !item.locked && (TILE_PERIOD[item.type] || 4) > 1);
    tile.rot = normalizeRotation(tile.rot + 1);
    minRot = minimumRotations(level.tiles, solvedRots);
  }

  const ramp = index / (GENERATED_LEVEL_NAMES.length - 1);
  const slack = Math.max(3, Math.ceil(minRot * (0.4 - 0.25 * ramp)));
  level.sync = minRot + slack;
  return level;
}

const LEVELS = [
  {
    name: "Warm Boot",
    cols: 5,
    rows: 5,
    sync: 18,
    tiles: [
      { id: "src", type: "source", x: 0, y: 2, rot: 0, locked: true, label: "SRC" },
      { id: "warm-line", type: "line", x: 1, y: 2, rot: 1 },
      { id: "warm-hub", type: "tee", x: 2, y: 2, rot: 0 },
      { id: "api-line", type: "line", x: 3, y: 2, rot: 1 },
      { id: "api", type: "target", x: 4, y: 2, rot: 1, label: "API" },
      { id: "fork", type: "tee", x: 2, y: 3, rot: 2 },
      { id: "cache-line", type: "line", x: 3, y: 3, rot: 1 },
      { id: "cache", type: "target", x: 4, y: 3, rot: 2, label: "CACHE" },
      { id: "db", type: "target", x: 2, y: 4, rot: 0, label: "DB" },
      { id: "decoy-a", type: "corner", x: 1, y: 1, rot: 0 },
    ],
  },
  {
    name: "Forked Query",
    cols: 6,
    rows: 5,
    sync: 26,
    tiles: [
      { id: "src", type: "source", x: 0, y: 2, rot: 0, locked: true, label: "SRC" },
      { id: "query-line", type: "line", x: 1, y: 2, rot: 1 },
      { id: "query-cross", type: "cross", x: 2, y: 2, rot: 0 },
      { id: "query-up", type: "corner", x: 2, y: 1, rot: 3 },
      { id: "api-a", type: "line", x: 3, y: 1, rot: 1 },
      { id: "api-b", type: "line", x: 4, y: 1, rot: 1 },
      { id: "api", type: "target", x: 5, y: 1, rot: 1, label: "API" },
      { id: "query-down", type: "corner", x: 2, y: 3, rot: 2 },
      { id: "queue-fork", type: "tee", x: 3, y: 3, rot: 0 },
      { id: "log-line", type: "line", x: 4, y: 3, rot: 1 },
      { id: "logs", type: "target", x: 5, y: 3, rot: 2, label: "LOGS" },
      { id: "queue", type: "target", x: 3, y: 4, rot: 3, label: "QUEUE" },
      { id: "decoy-b", type: "dead", x: 1, y: 0, rot: 2 },
      { id: "decoy-c", type: "corner", x: 4, y: 4, rot: 1 },
    ],
  },
  {
    name: "Edge Cache",
    cols: 7,
    rows: 6,
    sync: 40,
    tiles: [
      { id: "src", type: "source", x: 0, y: 3, rot: 0, locked: true, label: "SRC" },
      { id: "edge-a", type: "line", x: 1, y: 3, rot: 1 },
      { id: "edge-hub", type: "tee", x: 2, y: 3, rot: 1 },
      { id: "edge-main", type: "cross", x: 3, y: 3, rot: 0 },
      { id: "cdn-a", type: "line", x: 4, y: 3, rot: 1 },
      { id: "cdn-b", type: "line", x: 5, y: 3, rot: 1 },
      { id: "cdn", type: "target", x: 6, y: 3, rot: 2, label: "CDN" },
      { id: "auth-up", type: "line", x: 2, y: 2, rot: 0 },
      { id: "auth-turn", type: "corner", x: 2, y: 1, rot: 0 },
      { id: "auth-fork", type: "tee", x: 3, y: 1, rot: 2 },
      { id: "auth-line", type: "line", x: 4, y: 1, rot: 1 },
      { id: "auth", type: "target", x: 5, y: 1, rot: 1, label: "AUTH" },
      { id: "metrics", type: "target", x: 3, y: 2, rot: 3, label: "METRICS" },
      { id: "jobs-fork", type: "tee", x: 3, y: 4, rot: 3 },
      { id: "jobs-line", type: "line", x: 4, y: 4, rot: 1 },
      { id: "jobs", type: "target", x: 5, y: 4, rot: 2, label: "JOBS" },
      { id: "store", type: "target", x: 3, y: 5, rot: 0, label: "STORE" },
      { id: "decoy-d", type: "corner", x: 6, y: 0, rot: 2 },
      { id: "decoy-e", type: "dead", x: 0, y: 0, rot: 1 },
    ],
  },
];

for (let index = 0; index < GENERATED_LEVEL_NAMES.length; index += 1) {
  LEVELS.push(generateLevel(index));
}

const PROGRESS_KEY = "gameitall-signal-progress";

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

function loadProgress() {
  const fallback = { completed: [], current: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY));
    if (!raw || typeof raw !== "object") return fallback;
    const completed = Array.isArray(raw.completed)
      ? raw.completed.filter((index) => Number.isInteger(index) && index >= 0 && index < LEVELS.length)
      : [];
    const current =
      Number.isInteger(raw.current) && raw.current >= 0 && raw.current < LEVELS.length ? raw.current : 0;
    return { completed, current };
  } catch {
    /* storage unavailable or corrupt */
    return fallback;
  }
}

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* storage unavailable */
  }
}

let progress = loadProgress();

const els = {
  board: document.querySelector("[data-board]"),
  levelTabs: document.querySelector("[data-level-tabs]"),
  levelName: document.querySelector("[data-level-name]"),
  moves: document.querySelector("[data-moves]"),
  sync: document.querySelector("[data-sync]"),
  links: document.querySelector("[data-links]"),
  status: document.querySelector("[data-status]"),
  targetCount: document.querySelector("[data-target-count]"),
  targetList: document.querySelector("[data-target-list]"),
  traceState: document.querySelector("[data-trace-state]"),
  log: document.querySelector("[data-log]"),
  undo: document.querySelector("[data-undo]"),
  pulse: document.querySelector("[data-pulse]"),
  restart: document.querySelector("[data-restart]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayRestart: document.querySelector("[data-overlay-restart]"),
  overlayNext: document.querySelector("[data-overlay-next]"),
};

let state = null;
let history = [];
let flashPowered = false;
let flashTimer = 0;

function createElement(tag, className = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

function portsFor(tile) {
  const basePorts = TILE_PORTS[tile.type] || [];
  return basePorts.map((port) => rotatePort(port, tile.rotation));
}

function cloneTiles(tiles) {
  return tiles.map((tile) => ({
    ...tile,
    rotation: normalizeRotation(tile.rotation ?? tile.rot ?? 0),
  }));
}

function currentLevel() {
  return LEVELS[state.levelIndex];
}

function tileAddress(tile) {
  return `r${tile.y + 1}c${tile.x + 1}`;
}

function createState(levelIndex) {
  const level = LEVELS[levelIndex];

  return {
    levelIndex,
    moves: 0,
    sync: level.sync,
    tiles: cloneTiles(level.tiles),
    connected: new Set(),
    connectedTargets: new Set(),
    completed: false,
    failed: false,
    status: "Sweep ready",
    statusTone: "",
    log: [
      { tag: "boot", text: `/levels/${level.name.toLowerCase().replace(/\s+/g, "-")}` },
      { tag: "sync", text: `${level.sync} rotation budget` },
    ],
  };
}

function getTileMap() {
  const map = new Map();
  state.tiles.forEach((tile) => {
    map.set(keyFor(tile.x, tile.y), tile);
  });
  return map;
}

function getTargets() {
  return state.tiles.filter((tile) => tile.type === "target");
}

function getSource() {
  return state.tiles.find((tile) => tile.type === "source");
}

function traceSignal() {
  const source = getSource();
  const tileMap = getTileMap();
  const connected = new Set();
  const connectedTargets = new Set();

  if (!source) {
    return { connected, connectedTargets };
  }

  const queue = [source];
  connected.add(source.id);

  while (queue.length > 0) {
    const tile = queue.shift();
    const ports = portsFor(tile);

    if (tile.type === "target") {
      connectedTargets.add(tile.id);
    }

    ports.forEach((direction) => {
      const vector = DIR_VECTORS[direction];
      const neighbor = tileMap.get(keyFor(tile.x + vector.dx, tile.y + vector.dy));

      if (!neighbor || connected.has(neighbor.id)) {
        return;
      }

      if (!portsFor(neighbor).includes(OPPOSITE[direction])) {
        return;
      }

      connected.add(neighbor.id);
      queue.push(neighbor);
    });
  }

  return { connected, connectedTargets };
}

function setStatus(message, tone = "") {
  state.status = message;
  state.statusTone = tone;
}

function addLog(tag, text) {
  state.log = [{ tag, text }, ...state.log].slice(0, 6);
}

function evaluate() {
  const previousCompleted = state.completed;
  const previousFailed = state.failed;
  const result = traceSignal();
  const targets = getTargets();

  state.connected = result.connected;
  state.connectedTargets = result.connectedTargets;
  state.completed = targets.length > 0 && targets.every((target) => result.connectedTargets.has(target.id));
  state.failed = !state.completed && state.sync <= 0;

  if (state.completed) {
    setStatus("All endpoints synced", "good");
    if (!previousCompleted) {
      addLog("link", "all endpoints synced");
      sfx("score");
      sfx("win");
      if (!progress.completed.includes(state.levelIndex)) {
        progress.completed.push(state.levelIndex);
        saveProgress();
      }
    }
    return;
  }

  if (state.failed) {
    setStatus("Sync dropped", "alert");
    if (!previousFailed) {
      addLog("drop", "rotation budget empty");
      sfx("error");
    }
    return;
  }

  if (state.connectedTargets.size > 0) {
    setStatus("Trace holding", "good");
  } else {
    setStatus("Trace open", "");
  }
}

function saveHistory() {
  history.push({
    moves: state.moves,
    sync: state.sync,
    tiles: cloneTiles(state.tiles),
    log: state.log.map((line) => ({ ...line })),
  });
}

function restoreHistory() {
  const snapshot = history.pop();
  if (!snapshot) return;

  state.moves = snapshot.moves;
  state.sync = snapshot.sync;
  state.tiles = cloneTiles(snapshot.tiles);
  state.log = snapshot.log.map((line) => ({ ...line }));
  state.completed = false;
  state.failed = false;
  addLog("undo", "rotation restored");
  evaluate();
  setStatus("Rotation undone", "");
  render();
}

function rotateTile(tileId, delta = 1) {
  if (state.completed || state.failed) return;

  const tile = state.tiles.find((item) => item.id === tileId);
  if (!tile || tile.locked) {
    setStatus("Anchor locked", "");
    renderStatusOnly();
    return;
  }

  saveHistory();
  tile.rotation = normalizeRotation(tile.rotation + delta);
  state.moves += 1;
  state.sync -= 1;
  sfx("move");
  addLog(delta > 0 ? "rot" : "rev", `${tileAddress(tile)} ${delta > 0 ? "+90" : "-90"}`);
  evaluate();
  render();
}

function loadLevel(levelIndex) {
  state = createState(levelIndex);
  history = [];
  flashPowered = false;
  window.clearTimeout(flashTimer);
  progress.current = levelIndex;
  saveProgress();
  evaluate();
  setStatus("Sweep ready", "");
  render();
}

function renderLevelTabs() {
  els.levelTabs.innerHTML = "";

  LEVELS.forEach((level, index) => {
    const button = createElement("button", "signal-level");
    const isComplete = progress.completed.includes(index);
    button.type = "button";
    button.textContent = String(index + 1);
    button.dataset.level = String(index);
    button.title = level.name;
    button.setAttribute("aria-label", isComplete ? `${level.name} (cleared)` : level.name);
    button.classList.toggle("is-active", index === state.levelIndex);
    button.classList.toggle("is-complete", isComplete);
    els.levelTabs.append(button);
  });
}

function renderTargets() {
  const targets = getTargets();
  els.targetList.innerHTML = "";
  els.targetCount.textContent = `${state.connectedTargets.size}/${targets.length}`;

  targets.forEach((target) => {
    const item = createElement("div", "target-item");
    const isLinked = state.connectedTargets.has(target.id);
    item.classList.toggle("is-linked", isLinked);

    const label = createElement("span");
    label.textContent = target.label || target.id;

    const stateLabel = createElement("strong");
    stateLabel.textContent = isLinked ? "Linked" : "Open";

    item.append(label, stateLabel);
    els.targetList.append(item);
  });
}

function renderLog() {
  els.log.innerHTML = "";

  state.log.forEach((line) => {
    const row = createElement("div", "signal-log-line");
    const tag = createElement("span");
    const text = document.createElement("code");
    tag.textContent = line.tag;
    text.textContent = line.text;
    row.append(tag, text);
    els.log.append(row);
  });
}

function renderBoard() {
  const level = currentLevel();
  const tileMap = getTileMap();

  els.board.innerHTML = "";
  els.board.style.setProperty("--cols", level.cols);
  els.board.style.setProperty("--rows", level.rows);

  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      const cell = createElement("div", "signal-cell");
      const tile = tileMap.get(keyFor(x, y));

      if (!tile) {
        cell.classList.add("is-empty");
        els.board.append(cell);
        continue;
      }

      const button = createElement("button", `signal-tile is-${tile.type}`);
      const isPowered = state.connected.has(tile.id);
      const ports = portsFor(tile);
      const tileName = tile.type === "target" ? `Endpoint ${tile.label || tile.id}` : `${tile.type} tile`;

      button.type = "button";
      button.dataset.tileId = tile.id;
      button.dataset.x = String(tile.x);
      button.dataset.y = String(tile.y);
      button.setAttribute("aria-label", `${tileName}, row ${tile.y + 1}, column ${tile.x + 1}`);
      button.setAttribute("aria-disabled", tile.locked ? "true" : "false");
      button.classList.toggle("is-powered", isPowered);
      button.classList.toggle("is-locked", Boolean(tile.locked));
      button.classList.toggle("is-target", tile.type === "target");
      button.classList.toggle("is-source", tile.type === "source");
      button.classList.toggle("is-flash", flashPowered && isPowered);

      ports.forEach((port) => {
        button.append(createElement("span", `signal-link ${port}`));
      });

      const core = createElement("span", "signal-core");
      button.append(core);

      if (tile.label) {
        const label = createElement("span", "signal-label");
        label.textContent = tile.label.slice(0, 5);
        button.append(label);
      }

      const hidden = createElement("span", "sr-only");
      hidden.textContent = "Rotate";
      button.append(hidden);

      cell.append(button);
      els.board.append(cell);
    }
  }
}

function renderOverlay() {
  if (!state.completed && !state.failed) {
    els.overlay.hidden = true;
    return;
  }

  els.overlay.hidden = false;

  if (state.completed) {
    const isLastLevel = state.levelIndex === LEVELS.length - 1;
    els.overlayKicker.textContent = "Linked";
    els.overlayTitle.textContent = isLastLevel ? "Network swept" : "Route synced";
    els.overlayText.textContent = `${state.moves} rotations with ${state.sync} sync remaining.`;
    els.overlayNext.textContent = isLastLevel ? "Level 1" : "Next";
    return;
  }

  els.overlayKicker.textContent = "Dropped";
  els.overlayTitle.textContent = "Sync exhausted";
  els.overlayText.textContent = "Restart the level or undo the last rotation.";
  els.overlayNext.textContent = "Restart";
}

function renderStatusOnly() {
  els.status.textContent = state.status;
  els.status.classList.toggle("is-good", state.statusTone === "good");
  els.status.classList.toggle("is-alert", state.statusTone === "alert");
}

function render() {
  const targets = getTargets();
  const traceLabel = state.completed ? "Synced" : state.failed ? "Dropped" : "Tracing";

  els.levelName.textContent = `${state.levelIndex + 1} · ${currentLevel().name}`;
  els.moves.textContent = String(state.moves);
  els.sync.textContent = String(Math.max(state.sync, 0));
  els.links.textContent = `${state.connectedTargets.size}/${targets.length}`;
  els.traceState.textContent = traceLabel;
  els.undo.disabled = history.length === 0;

  renderStatusOnly();
  renderLevelTabs();
  renderTargets();
  renderLog();
  renderBoard();
  renderOverlay();
}

function focusTileFrom(button, dx, dy) {
  const level = currentLevel();
  let x = Number(button.dataset.x) + dx;
  let y = Number(button.dataset.y) + dy;

  while (x >= 0 && x < level.cols && y >= 0 && y < level.rows) {
    const next = els.board.querySelector(`[data-x="${x}"][data-y="${y}"]`);
    if (next) {
      next.focus();
      return;
    }

    x += dx;
    y += dy;
  }
}

function pulseScan() {
  flashPowered = true;
  addLog("scan", `${state.connected.size} active nodes`);
  render();

  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashPowered = false;
    render();
  }, 620);
}

els.board.addEventListener("click", (event) => {
  const button = event.target.closest("[data-tile-id]");
  if (!button) return;
  rotateTile(button.dataset.tileId, 1);
});

els.board.addEventListener("contextmenu", (event) => {
  const button = event.target.closest("[data-tile-id]");
  if (!button) return;
  event.preventDefault();
  rotateTile(button.dataset.tileId, -1);
});

els.board.addEventListener("keydown", (event) => {
  const button = event.target.closest("[data-tile-id]");
  if (!button) return;

  if (event.key === "Enter" || event.key === " " || event.key.toLowerCase() === "e") {
    event.preventDefault();
    rotateTile(button.dataset.tileId, 1);
    return;
  }

  if (event.key.toLowerCase() === "q") {
    event.preventDefault();
    rotateTile(button.dataset.tileId, -1);
    return;
  }

  const moves = {
    ArrowUp: [0, -1],
    ArrowRight: [1, 0],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
  };

  if (moves[event.key]) {
    event.preventDefault();
    focusTileFrom(button, moves[event.key][0], moves[event.key][1]);
  }
});

els.levelTabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-level]");
  if (!button) return;
  sfx("click");
  loadLevel(Number(button.dataset.level));
});

els.undo.addEventListener("click", restoreHistory);
els.pulse.addEventListener("click", pulseScan);
els.restart.addEventListener("click", () => loadLevel(state.levelIndex));
els.overlayRestart.addEventListener("click", () => loadLevel(state.levelIndex));
els.overlayNext.addEventListener("click", () => {
  if (state.failed) {
    loadLevel(state.levelIndex);
    return;
  }

  loadLevel((state.levelIndex + 1) % LEVELS.length);
});

loadLevel(progress.current);
