const BUS_CAPACITY = 3;
const PASSENGER_PREVIEW = 24;

const COLOR_LABELS = {
  red: "Red",
  blue: "Blue",
  yellow: "Yellow",
  green: "Green",
  purple: "Purple",
  orange: "Orange",
  teal: "Teal",
  pink: "Pink",
};

const DIRS = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

const LEVELS = [
  {
    name: "Terminal 1",
    cols: 6,
    rows: 6,
    bayCount: 3,
    groups: ["red", "blue", "yellow", "green", "purple", "orange"],
    blockers: [{ x: 5, y: 3 }],
    buses: [
      { id: "red-1", color: "red", x: 0, y: 4, dir: "up" },
      { id: "yellow-1", color: "yellow", x: 2, y: 1, dir: "up" },
      { id: "blue-1", color: "blue", x: 5, y: 1, dir: "left" },
      { id: "purple-1", color: "purple", x: 3, y: 3, dir: "left" },
      { id: "green-1", color: "green", x: 3, y: 5, dir: "up" },
      { id: "orange-1", color: "orange", x: 5, y: 5, dir: "left" },
    ],
  },
  {
    name: "Rush Loop",
    cols: 7,
    rows: 6,
    bayCount: 3,
    groups: ["green", "red", "purple", "yellow", "blue", "orange", "teal", "pink"],
    blockers: [
      { x: 5, y: 0 },
      { x: 5, y: 4 },
    ],
    buses: [
      { id: "green-2", color: "green", x: 1, y: 5, dir: "up" },
      { id: "purple-2", color: "purple", x: 3, y: 2, dir: "up" },
      { id: "red-2", color: "red", x: 6, y: 2, dir: "left" },
      { id: "blue-2", color: "blue", x: 0, y: 3, dir: "right" },
      { id: "yellow-2", color: "yellow", x: 0, y: 0, dir: "down" },
      { id: "teal-2", color: "teal", x: 4, y: 5, dir: "up" },
      { id: "orange-2", color: "orange", x: 6, y: 5, dir: "left" },
      { id: "pink-2", color: "pink", x: 2, y: 0, dir: "down" },
    ],
  },
  {
    name: "Fever Yard",
    cols: 7,
    rows: 7,
    bayCount: 2,
    groups: ["blue", "orange", "red", "teal", "purple", "green", "yellow", "pink"],
    blockers: [
      { x: 5, y: 4 },
      { x: 2, y: 5 },
    ],
    buses: [
      { id: "blue-3", color: "blue", x: 0, y: 6, dir: "up" },
      { id: "red-3", color: "red", x: 4, y: 1, dir: "up" },
      { id: "orange-3", color: "orange", x: 6, y: 1, dir: "left" },
      { id: "purple-3", color: "purple", x: 1, y: 3, dir: "right" },
      { id: "teal-3", color: "teal", x: 1, y: 0, dir: "down" },
      { id: "yellow-3", color: "yellow", x: 3, y: 6, dir: "up" },
      { id: "green-3", color: "green", x: 6, y: 6, dir: "left" },
      { id: "pink-3", color: "pink", x: 2, y: 2, dir: "right" },
    ],
  },
  {
    name: "Night Depot",
    cols: 7,
    rows: 6,
    bayCount: 3,
    groups: ["red", "purple", "pink", "green", "orange", "teal", "blue", "yellow"],
    blockers: [
      { x: 5, y: 5 },
      { x: 4, y: 0 },
      { x: 3, y: 2 },
    ],
    buses: [
      { id: "red-4", color: "red", x: 2, y: 5, dir: "up" },
      { id: "purple-4", color: "purple", x: 2, y: 4, dir: "right" },
      { id: "pink-4", color: "pink", x: 5, y: 3, dir: "up" },
      { id: "green-4", color: "green", x: 1, y: 5, dir: "up" },
      { id: "orange-4", color: "orange", x: 6, y: 4, dir: "up" },
      { id: "teal-4", color: "teal", x: 0, y: 1, dir: "down" },
      { id: "blue-4", color: "blue", x: 1, y: 1, dir: "right" },
      { id: "yellow-4", color: "yellow", x: 2, y: 1, dir: "right" },
    ],
  },
  {
    name: "Cross Town",
    cols: 7,
    rows: 7,
    bayCount: 3,
    groups: ["purple", "yellow", "pink", "orange", "blue", "green", "red", "teal", "red"],
    blockers: [
      { x: 1, y: 3 },
      { x: 6, y: 6 },
      { x: 2, y: 1 },
      { x: 0, y: 5 },
    ],
    buses: [
      { id: "purple-5", color: "purple", x: 4, y: 3, dir: "down" },
      { id: "yellow-5", color: "yellow", x: 6, y: 1, dir: "right" },
      { id: "pink-5", color: "pink", x: 3, y: 3, dir: "down" },
      { id: "orange-5", color: "orange", x: 3, y: 6, dir: "down" },
      { id: "blue-5", color: "blue", x: 1, y: 4, dir: "down" },
      { id: "green-5", color: "green", x: 4, y: 1, dir: "right" },
      { id: "red-5", color: "red", x: 3, y: 0, dir: "left" },
      { id: "teal-5", color: "teal", x: 4, y: 4, dir: "left" },
      { id: "red-5b", color: "red", x: 6, y: 2, dir: "up" },
    ],
  },
  {
    name: "Switchback",
    cols: 8,
    rows: 7,
    bayCount: 2,
    groups: ["purple", "teal", "pink", "purple", "yellow", "red", "orange", "blue", "green", "red"],
    blockers: [
      { x: 6, y: 3 },
      { x: 6, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 5 },
    ],
    buses: [
      { id: "purple-6", color: "purple", x: 2, y: 3, dir: "left" },
      { id: "teal-6", color: "teal", x: 1, y: 3, dir: "left" },
      { id: "pink-6", color: "pink", x: 7, y: 3, dir: "down" },
      { id: "purple-6b", color: "purple", x: 4, y: 3, dir: "left" },
      { id: "yellow-6", color: "yellow", x: 0, y: 5, dir: "left" },
      { id: "red-6", color: "red", x: 1, y: 6, dir: "down" },
      { id: "orange-6", color: "orange", x: 3, y: 5, dir: "right" },
      { id: "blue-6", color: "blue", x: 4, y: 5, dir: "right" },
      { id: "green-6", color: "green", x: 7, y: 4, dir: "left" },
      { id: "red-6b", color: "red", x: 3, y: 0, dir: "left" },
    ],
  },
  {
    name: "Harbor Jam",
    cols: 8,
    rows: 7,
    bayCount: 2,
    groups: ["green", "red", "orange", "blue", "purple", "orange", "teal", "pink", "yellow", "blue"],
    blockers: [
      { x: 7, y: 3 },
      { x: 3, y: 3 },
      { x: 0, y: 6 },
      { x: 7, y: 1 },
      { x: 4, y: 3 },
      { x: 2, y: 6 },
    ],
    buses: [
      { id: "green-7", color: "green", x: 7, y: 5, dir: "left" },
      { id: "red-7", color: "red", x: 6, y: 5, dir: "left" },
      { id: "orange-7", color: "orange", x: 5, y: 3, dir: "up" },
      { id: "blue-7", color: "blue", x: 5, y: 4, dir: "down" },
      { id: "purple-7", color: "purple", x: 5, y: 2, dir: "up" },
      { id: "orange-7b", color: "orange", x: 3, y: 4, dir: "right" },
      { id: "teal-7", color: "teal", x: 2, y: 0, dir: "right" },
      { id: "pink-7", color: "pink", x: 1, y: 1, dir: "left" },
      { id: "yellow-7", color: "yellow", x: 4, y: 4, dir: "down" },
      { id: "blue-7b", color: "blue", x: 3, y: 5, dir: "down" },
    ],
  },
  {
    name: "Grand Central",
    cols: 8,
    rows: 8,
    bayCount: 2,
    groups: ["pink", "teal", "purple", "blue", "yellow", "red", "green", "teal", "purple", "orange", "green"],
    blockers: [
      { x: 5, y: 3 },
      { x: 0, y: 3 },
      { x: 1, y: 4 },
      { x: 0, y: 4 },
      { x: 2, y: 7 },
      { x: 7, y: 7 },
    ],
    buses: [
      { id: "pink-8", color: "pink", x: 6, y: 4, dir: "up" },
      { id: "teal-8", color: "teal", x: 6, y: 1, dir: "left" },
      { id: "purple-8", color: "purple", x: 3, y: 1, dir: "left" },
      { id: "blue-8", color: "blue", x: 1, y: 6, dir: "left" },
      { id: "yellow-8", color: "yellow", x: 3, y: 6, dir: "left" },
      { id: "red-8", color: "red", x: 1, y: 0, dir: "up" },
      { id: "green-8", color: "green", x: 0, y: 6, dir: "down" },
      { id: "teal-8b", color: "teal", x: 2, y: 3, dir: "up" },
      { id: "purple-8b", color: "purple", x: 5, y: 2, dir: "right" },
      { id: "orange-8", color: "orange", x: 7, y: 2, dir: "right" },
      { id: "green-8b", color: "green", x: 4, y: 7, dir: "down" },
    ],
  },
  {
    name: "Fever Finale",
    cols: 8,
    rows: 8,
    bayCount: 2,
    groups: ["red", "teal", "purple", "teal", "orange", "purple", "teal", "green", "red", "pink", "blue", "yellow"],
    blockers: [
      { x: 6, y: 2 },
      { x: 6, y: 0 },
      { x: 3, y: 5 },
      { x: 4, y: 2 },
      { x: 5, y: 6 },
      { x: 2, y: 4 },
      { x: 4, y: 6 },
    ],
    buses: [
      { id: "red-9", color: "red", x: 1, y: 4, dir: "left" },
      { id: "teal-9", color: "teal", x: 7, y: 3, dir: "left" },
      { id: "purple-9", color: "purple", x: 3, y: 2, dir: "up" },
      { id: "teal-9b", color: "teal", x: 3, y: 6, dir: "left" },
      { id: "orange-9", color: "orange", x: 0, y: 0, dir: "up" },
      { id: "purple-9b", color: "purple", x: 0, y: 3, dir: "up" },
      { id: "teal-9c", color: "teal", x: 7, y: 4, dir: "up" },
      { id: "green-9", color: "green", x: 2, y: 2, dir: "up" },
      { id: "red-9b", color: "red", x: 0, y: 4, dir: "up" },
      { id: "pink-9", color: "pink", x: 0, y: 5, dir: "down" },
      { id: "blue-9", color: "blue", x: 6, y: 3, dir: "down" },
      { id: "yellow-9", color: "yellow", x: 2, y: 0, dir: "left" },
    ],
  },
];

const PROGRESS_KEY = "gameitall-traffic-progress";

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

function loadProgress() {
  const fallback = { completed: [], unlocked: 1, current: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY));
    if (!raw || typeof raw !== "object") return fallback;
    const completed = Array.isArray(raw.completed)
      ? raw.completed.filter((index) => Number.isInteger(index) && index >= 0 && index < LEVELS.length)
      : [];
    const highestCleared = completed.length ? Math.max(...completed) : -1;
    const unlocked = Math.min(
      LEVELS.length,
      Math.max(highestCleared + 2, Number.isInteger(raw.unlocked) ? raw.unlocked : 1)
    );
    const current =
      Number.isInteger(raw.current) && raw.current >= 0 && raw.current < unlocked ? raw.current : 0;
    return { completed, unlocked, current };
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
  bays: document.querySelector("[data-bays]"),
  boarded: document.querySelector("[data-boarded]"),
  bayCount: document.querySelector("[data-bay-count]"),
  frontColor: document.querySelector("[data-front-color]"),
  levelName: document.querySelector("[data-level-name]"),
  levelTabs: document.querySelector("[data-level-tabs]"),
  moves: document.querySelector("[data-moves]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayRestart: document.querySelector("[data-overlay-restart]"),
  overlayNext: document.querySelector("[data-overlay-next]"),
  passengerQueue: document.querySelector("[data-passenger-queue]"),
  restart: document.querySelector("[data-restart]"),
  status: document.querySelector("[data-status]"),
  undo: document.querySelector("[data-undo]"),
};

let state = null;
let history = [];

function makeQueue(groups) {
  return groups.flatMap((color) => Array(BUS_CAPACITY).fill(color));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createState(levelIndex) {
  const level = LEVELS[levelIndex];

  return {
    levelIndex,
    moves: 0,
    boarded: 0,
    buses: clone(level.buses),
    bays: Array(level.bayCount).fill(null),
    queue: makeQueue(level.groups),
    completed: false,
    locked: false,
    status: "Ready",
    statusTone: "",
  };
}

function saveHistory() {
  history.push(
    clone({
      moves: state.moves,
      boarded: state.boarded,
      buses: state.buses,
      bays: state.bays,
      queue: state.queue,
      completed: state.completed,
      locked: state.locked,
      status: state.status,
      statusTone: state.statusTone,
    })
  );
}

function restoreHistory() {
  const previous = history.pop();
  if (!previous) return;

  Object.assign(state, previous);
  setStatus("Move undone", "");
  render();
}

function setStatus(message, tone = "") {
  state.status = message;
  state.statusTone = tone;

  if (!els.status) return;
  els.status.textContent = message;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function colorName(color) {
  return COLOR_LABELS[color] || color;
}

function colorClass(color) {
  return `color-${color}`;
}

function cellKey(x, y) {
  return `${x},${y}`;
}

function getOccupied(excludedBusId = "") {
  const level = LEVELS[state.levelIndex];
  const occupied = new Set(level.blockers.map((blocker) => cellKey(blocker.x, blocker.y)));

  state.buses.forEach((bus) => {
    if (bus.id !== excludedBusId) {
      occupied.add(cellKey(bus.x, bus.y));
    }
  });

  return occupied;
}

function pathIsClear(bus) {
  const level = LEVELS[state.levelIndex];
  const dir = DIRS[bus.dir];
  const occupied = getOccupied(bus.id);

  let x = bus.x + dir.dx;
  let y = bus.y + dir.dy;

  while (x >= 0 && x < level.cols && y >= 0 && y < level.rows) {
    if (occupied.has(cellKey(x, y))) {
      return false;
    }

    x += dir.dx;
    y += dir.dy;
  }

  return true;
}

function canAcceptBus(color) {
  const front = state.queue[0];
  return front === color || state.bays.some((slot) => !slot);
}

function boardBus(bus) {
  let count = 0;

  while (state.queue[0] === bus.color && count < BUS_CAPACITY) {
    state.queue.shift();
    state.boarded += 1;
    count += 1;
  }

  if (count > 0) {
    setStatus(`${colorName(bus.color)} bus boarded`, "good");
  }
}

function settleBays() {
  let changed = true;

  while (changed && state.queue.length > 0) {
    changed = false;
    const front = state.queue[0];
    const bayIndex = state.bays.findIndex((bus) => bus && bus.color === front);

    if (bayIndex >= 0) {
      const bus = state.bays[bayIndex];
      state.bays[bayIndex] = null;
      boardBus(bus);
      changed = true;
    }
  }
}

function checkEndState() {
  const allBaysEmpty = state.bays.every((slot) => !slot);

  if (state.queue.length === 0 && state.buses.length === 0 && allBaysEmpty) {
    state.completed = true;
    setStatus("Terminal clear", "good");
    sfx("win");
    if (!progress.completed.includes(state.levelIndex)) {
      progress.completed.push(state.levelIndex);
    }
    progress.unlocked = Math.min(LEVELS.length, Math.max(progress.unlocked, state.levelIndex + 2));
    saveProgress();
    return;
  }

  const hasMove = state.buses.some((bus) => pathIsClear(bus) && canAcceptBus(bus.color));
  if (!hasMove && state.queue.length > 0) {
    state.locked = true;
    setStatus("Traffic locked", "alert");
    sfx("error");
  }
}

function flashBus(busId) {
  const button = els.board.querySelector(`[data-bus-id="${busId}"]`);
  if (!button) return;

  button.classList.remove("is-blocked");
  window.requestAnimationFrame(() => {
    button.classList.add("is-blocked");
  });
}

function moveBus(busId) {
  if (state.completed || state.locked) return;

  const bus = state.buses.find((item) => item.id === busId);
  if (!bus) return;

  if (!pathIsClear(bus)) {
    setStatus("Path blocked", "alert");
    sfx("error");
    flashBus(bus.id);
    return;
  }

  if (!canAcceptBus(bus.color)) {
    setStatus("Bay full", "alert");
    sfx("error");
    flashBus(bus.id);
    return;
  }

  saveHistory();
  sfx("move");

  state.buses = state.buses.filter((item) => item.id !== bus.id);
  state.moves += 1;

  if (state.queue[0] === bus.color) {
    boardBus(bus);
  } else {
    const emptyBay = state.bays.findIndex((slot) => !slot);
    state.bays[emptyBay] = {
      id: bus.id,
      color: bus.color,
      dir: bus.dir,
    };
    setStatus(`${colorName(bus.color)} bus waiting`, "");
  }

  settleBays();
  checkEndState();
  render();
}

function createElement(tag, className = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

function renderLevelTabs() {
  els.levelTabs.innerHTML = "";

  LEVELS.forEach((level, index) => {
    const button = createElement("button", "level-tab");
    const isUnlocked = index < progress.unlocked;
    const isComplete = progress.completed.includes(index);
    button.type = "button";
    button.textContent = `${index + 1}`;
    button.setAttribute(
      "aria-label",
      isUnlocked ? (isComplete ? `${level.name} (cleared)` : level.name) : `${level.name} (locked)`
    );
    button.dataset.level = String(index);
    button.disabled = !isUnlocked;
    button.classList.toggle("is-active", index === state.levelIndex);
    button.classList.toggle("is-complete", isComplete);
    els.levelTabs.append(button);
  });
}

function renderQueue() {
  els.passengerQueue.innerHTML = "";

  const visible = state.queue.slice(0, PASSENGER_PREVIEW);

  visible.forEach((color, index) => {
    const passenger = createElement("span", `passenger ${colorClass(color)}`);
    passenger.title = `${colorName(color)} passenger`;
    passenger.setAttribute("aria-label", `${index + 1}: ${colorName(color)}`);
    els.passengerQueue.append(passenger);
  });

  if (state.queue.length > PASSENGER_PREVIEW) {
    const more = createElement("span", "passenger-more");
    more.textContent = `+${state.queue.length - PASSENGER_PREVIEW}`;
    els.passengerQueue.append(more);
  }
}

function renderBays() {
  els.bays.innerHTML = "";
  els.bays.style.gridTemplateColumns = `repeat(${state.bays.length}, minmax(0, 1fr))`;

  state.bays.forEach((bus, index) => {
    const slot = createElement("div", "bay-slot");
    slot.setAttribute("aria-label", bus ? `${colorName(bus.color)} bus waiting` : "Empty bay");

    if (bus) {
      const miniBus = createElement("span", `bay-bus ${colorClass(bus.color)}`);
      miniBus.append(createElement("span", "bay-window"));
      slot.append(miniBus);
    }

    els.bays.append(slot);
  });
}

function renderBoard() {
  const level = LEVELS[state.levelIndex];
  els.board.innerHTML = "";
  els.board.style.setProperty("--cols", level.cols);
  els.board.style.setProperty("--rows", level.rows);

  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      const cell = createElement("span", "traffic-cell");
      cell.style.gridColumn = String(x + 1);
      cell.style.gridRow = String(y + 1);
      els.board.append(cell);
    }
  }

  level.blockers.forEach((blocker) => {
    const barrier = createElement("span", "traffic-blocker");
    barrier.style.gridColumn = String(blocker.x + 1);
    barrier.style.gridRow = String(blocker.y + 1);
    barrier.setAttribute("aria-hidden", "true");
    els.board.append(barrier);
  });

  state.buses.forEach((bus) => {
    const button = createElement("button", `bus ${colorClass(bus.color)}`);
    button.type = "button";
    button.dataset.busId = bus.id;
    button.dataset.dir = bus.dir;
    button.dataset.x = String(bus.x);
    button.dataset.y = String(bus.y);
    button.style.gridColumn = String(bus.x + 1);
    button.style.gridRow = String(bus.y + 1);
    button.setAttribute("aria-label", `${colorName(bus.color)} bus`);
    button.append(createElement("span", "bus-window"));
    button.append(createElement("span", "bus-arrow"));
    button.append(createElement("span", "bus-wheels"));
    els.board.append(button);
  });
}

function renderOverlay() {
  if (!state.completed && !state.locked) {
    els.overlay.hidden = true;
    return;
  }

  els.overlay.hidden = false;

  if (state.completed) {
    const isLastLevel = state.levelIndex === LEVELS.length - 1;
    els.overlayKicker.textContent = "Clear";
    els.overlayTitle.textContent = isLastLevel ? "Fever cleared" : "Terminal cleared";
    els.overlayText.textContent = `${state.moves} moves, ${state.boarded} passengers boarded.`;
    els.overlayNext.textContent = isLastLevel ? "Level 1" : "Next";
    els.overlayNext.disabled = false;
    return;
  }

  els.overlayKicker.textContent = "Jam";
  els.overlayTitle.textContent = "Traffic locked";
  els.overlayText.textContent = "Use undo or restart the level.";
  els.overlayNext.textContent = "Restart";
  els.overlayNext.disabled = false;
}

function render() {
  const level = LEVELS[state.levelIndex];
  const totalPassengers = makeQueue(level.groups).length;
  const front = state.queue[0];
  const occupiedBays = state.bays.filter(Boolean).length;

  els.levelName.textContent = `${state.levelIndex + 1} · ${level.name}`;
  els.moves.textContent = String(state.moves);
  els.boarded.textContent = `${state.boarded}/${totalPassengers}`;
  els.bayCount.textContent = `${occupiedBays}/${state.bays.length}`;
  els.frontColor.textContent = front ? colorName(front) : "Done";
  els.status.textContent = state.status;
  els.status.classList.toggle("is-good", state.statusTone === "good");
  els.status.classList.toggle("is-alert", state.statusTone === "alert");
  els.undo.disabled = history.length === 0;

  renderLevelTabs();
  renderQueue();
  renderBays();
  renderBoard();
  renderOverlay();
}

function loadLevel(levelIndex) {
  state = createState(levelIndex);
  history = [];
  progress.current = levelIndex;
  saveProgress();
  render();
}

els.board.addEventListener("click", (event) => {
  const button = event.target.closest("[data-bus-id]");
  if (!button) return;
  moveBus(button.dataset.busId);
});

els.board.addEventListener("keydown", (event) => {
  const button = event.target.closest("[data-bus-id]");
  if (!button) return;

  const arrows = {
    ArrowUp: [0, -1],
    ArrowRight: [1, 0],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
  };
  const delta = arrows[event.key];
  if (!delta) return;
  event.preventDefault();

  const x = Number(button.dataset.x);
  const y = Number(button.dataset.y);
  let nearest = null;
  let nearestScore = Infinity;

  els.board.querySelectorAll("[data-bus-id]").forEach((candidate) => {
    const dx = Number(candidate.dataset.x) - x;
    const dy = Number(candidate.dataset.y) - y;
    const forward = dx * delta[0] + dy * delta[1];
    if (forward <= 0) return;
    const sideways = Math.abs(dx * delta[1] - dy * delta[0]);
    const score = forward + sideways * 2;
    if (score < nearestScore) {
      nearestScore = score;
      nearest = candidate;
    }
  });

  if (nearest) nearest.focus();
});

els.levelTabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-level]");
  if (!button) return;
  sfx("click");
  loadLevel(Number(button.dataset.level));
});

els.restart.addEventListener("click", () => {
  loadLevel(state.levelIndex);
});

els.undo.addEventListener("click", restoreHistory);

els.overlayRestart.addEventListener("click", () => {
  loadLevel(state.levelIndex);
});

els.overlayNext.addEventListener("click", () => {
  if (state.locked) {
    loadLevel(state.levelIndex);
    return;
  }

  const nextLevel = (state.levelIndex + 1) % LEVELS.length;
  loadLevel(nextLevel);
});

loadLevel(progress.current);
