/* Arrows — Puzzle Escape.
 * Ported to GameItAll as a fully static, self-contained game.
 * Endless stages from a seeded generator: every arrow is placed only where an
 * escape path exists at placement time, so removing arrows in reverse
 * placement order always solves the stage.
 */
"use strict";

const DIRS = {
  up: { dr: -1, dc: 0, rot: "0deg", exitX: "0", exitY: "-145%" },
  right: { dr: 0, dc: 1, rot: "90deg", exitX: "145%", exitY: "0" },
  down: { dr: 1, dc: 0, rot: "180deg", exitX: "0", exitY: "145%" },
  left: { dr: 0, dc: -1, rot: "270deg", exitX: "-145%", exitY: "0" },
};

const DIRECTIONS = Object.keys(DIRS);
const COLORS = {
  up: "#2f765f",
  right: "#4b6f9f",
  down: "#d36b4b",
  left: "#b9872d",
};

const LEVEL_TITLES = [
  "Quiet Exit",
  "Tangled Walk",
  "Crossing Breaths",
  "Narrow Corridor",
  "Final Alignment",
  "Glass Garden",
  "Slow Wave",
  "Vivid Maze",
];

const LEVEL_FLAVORS = [
  "Read the paths that run straight to the edge first.",
  "Arrows in the middle wait until their neighbors clear out.",
  "Arrows sharing a row or column lock each other's doors.",
  "Empty one side and a long lane opens on the other.",
  "The order you untangle things sets the rhythm of the whole puzzle.",
  "The empty space one move ahead matters more than the answer you see now.",
  "Clear the short paths first and the long ones open quietly.",
  "Look at paths before directions — imagine collisions in reverse.",
];

const CLEARED_KEY = "gameitall-arrows-cleared";
const LEVEL_KEY = "gameitall-arrows-level";
const MAX_REASONABLE_LEVEL = 9999;
const MAX_STORED_CLEARS = 500;
const MAX_GRID_SIZE = 15;

const board = document.querySelector("#board");
const levelLabel = document.querySelector("#levelLabel");
const remainingLabel = document.querySelector("#remainingLabel");
const movesLabel = document.querySelector("#movesLabel");
const levelName = document.querySelector("#levelName");
const levelFlavor = document.querySelector("#levelFlavor");
const levelStrip = document.querySelector("#levelStrip");
const completePanel = document.querySelector("#completePanel");
const completeText = document.querySelector("#completeText");
const hintBtn = document.querySelector("#hintBtn");
const resetBtn = document.querySelector("#resetBtn");
const undoBtn = document.querySelector("#undoBtn");
const nextBtn = document.querySelector("#nextBtn");
const prevLevelBtn = document.querySelector("#prevLevelBtn");
const nextLevelBtn = document.querySelector("#nextLevelBtn");
const resetDialog = document.querySelector("#resetDialog");
const restartStageBtn = document.querySelector("#restartStageBtn");
const resetAllBtn = document.querySelector("#resetAllBtn");
const statusLine = document.querySelector("[data-status]");

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

let cleared = new Set(readClearedLevels());
let maxUnlocked = Math.min(getContiguousUnlocked(cleared), MAX_REASONABLE_LEVEL);
let currentLevel = Math.min(readStoredNumber(LEVEL_KEY), maxUnlocked);
let level = createLevel(currentLevel);
let active = [];
let history = [];
let moves = 0;

function setStatus(text, tone) {
  if (!statusLine) return;
  statusLine.textContent = text;
  statusLine.classList.toggle("is-good", tone === "good");
  statusLine.classList.toggle("is-alert", tone === "alert");
}

function readStoredNumber(key) {
  const value = Number(localStorage.getItem(key) || 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function readClearedLevels() {
  try {
    const levels = JSON.parse(localStorage.getItem(CLEARED_KEY) || "[]");
    if (!Array.isArray(levels)) return [];
    return levels
      .filter((item) => Number.isInteger(item) && item >= 0 && item <= MAX_REASONABLE_LEVEL)
      .slice(-MAX_STORED_CLEARS);
  } catch {
    localStorage.removeItem(CLEARED_KEY);
    return [];
  }
}

function getContiguousUnlocked(levels) {
  let levelIndex = 0;
  while (levels.has(levelIndex) && levelIndex < MAX_REASONABLE_LEVEL) {
    levelIndex += 1;
  }
  return levelIndex;
}

/* ---------- seeded stage generation ---------- */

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

function createLevel(index) {
  const random = seededRandom(12043 + index * 7919);
  const size = Math.min(MAX_GRID_SIZE, 4 + Math.floor(index / 50));
  const density = Math.min(0.62, 0.42 + index * 0.012);
  const targetCount = Math.min(size * size - 2, Math.round(size * size * density));
  const arrows = [];
  const maxAttempts = targetCount * 80;

  for (let attempt = 0; arrows.length < targetCount && attempt < maxAttempts; attempt += 1) {
    const row = Math.floor(random() * size);
    const col = Math.floor(random() * size);
    if (arrows.some((arrow) => arrow.row === row && arrow.col === col)) continue;

    const validDirections = shuffle(DIRECTIONS, random).filter((dir) =>
      pathIsClear({ row, col, dir }, arrows, size)
    );

    if (validDirections.length === 0) continue;
    arrows.push({ id: arrows.length, row, col, dir: validDirections[0] });
  }

  return {
    number: index + 1,
    name: LEVEL_TITLES[index % LEVEL_TITLES.length],
    flavor: LEVEL_FLAVORS[index % LEVEL_FLAVORS.length],
    size,
    arrows: arrows.map((arrow, id) => ({ ...arrow, id })),
  };
}

function pathIsClear(arrow, arrows, size) {
  const dir = DIRS[arrow.dir];
  let row = arrow.row + dir.dr;
  let col = arrow.col + dir.dc;

  while (row >= 0 && row < size && col >= 0 && col < size) {
    if (arrows.some((item) => item.row === row && item.col === col)) {
      return false;
    }
    row += dir.dr;
    col += dir.dc;
  }

  return true;
}

function cloneArrows(arrows) {
  return arrows.map((arrow) => ({ ...arrow }));
}

/* ---------- flow ---------- */

function startLevel(index) {
  currentLevel = Math.min(Math.max(0, index), maxUnlocked);
  level = createLevel(currentLevel);
  active = cloneArrows(level.arrows);
  history = [];
  moves = 0;
  completePanel.hidden = true;
  localStorage.setItem(LEVEL_KEY, String(currentLevel));
  render();
  setStatus(`Stage ${level.number} — clear every arrow.`, "");
}

function render() {
  board.innerHTML = "";
  board.style.gridTemplateColumns = `repeat(${level.size}, minmax(0, 1fr))`;
  board.style.gridTemplateRows = `repeat(${level.size}, minmax(0, 1fr))`;

  for (let row = 0; row < level.size; row += 1) {
    for (let col = 0; col < level.size; col += 1) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const arrow = active.find((item) => item.row === row && item.col === col);

      if (arrow) {
        const button = document.createElement("button");
        button.className = "arrow";
        button.type = "button";
        button.dataset.id = String(arrow.id);
        button.style.setProperty("--rotate", DIRS[arrow.dir].rot);
        button.style.setProperty("--arrow-color", COLORS[arrow.dir]);
        button.style.setProperty("--exit-x", DIRS[arrow.dir].exitX);
        button.style.setProperty("--exit-y", DIRS[arrow.dir].exitY);
        button.setAttribute("aria-label", `Row ${row + 1}, column ${col + 1}, pointing ${directionLabel(arrow.dir)}`);
        button.addEventListener("click", () => tryRemove(arrow.id));
        cell.append(button);
      }

      board.append(cell);
    }
  }

  levelLabel.textContent = String(level.number);
  remainingLabel.textContent = String(active.length);
  movesLabel.textContent = String(moves);
  levelName.textContent = level.name;
  levelFlavor.textContent = level.flavor;
  undoBtn.disabled = history.length === 0;
  prevLevelBtn.disabled = currentLevel === 0;
  nextLevelBtn.disabled = currentLevel >= maxUnlocked;
  renderLevelStrip();
}

function renderLevelStrip() {
  levelStrip.innerHTML = "";
  const start = Math.max(0, currentLevel - 2);
  const end = start + 10;

  for (let index = start; index < end; index += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "level-dot";
    button.textContent = String(index + 1);
    button.setAttribute("aria-label", `Stage ${index + 1}`);
    button.disabled = index > maxUnlocked;
    if (index > maxUnlocked) button.title = "Clear the previous stage to unlock";
    if (index === currentLevel) button.classList.add("is-active");
    if (index > maxUnlocked) button.classList.add("is-locked");
    if (cleared.has(index)) button.classList.add("is-cleared");
    button.addEventListener("click", () => startLevel(index));
    levelStrip.append(button);
  }
}

function directionLabel(dir) {
  return { up: "up", right: "right", down: "down", left: "left" }[dir];
}

function tryRemove(id) {
  const arrow = active.find((item) => item.id === id);
  if (!arrow) return;

  const button = board.querySelector(`[data-id="${id}"]`);
  if (button && button.classList.contains("is-leaving")) return;
  if (!canEscape(arrow)) {
    bump(button);
    sfx("error");
    setStatus("Blocked — another arrow is in the way.", "alert");
    return;
  }

  history.push({ active: cloneArrows(active), moves });
  moves += 1;
  if (button) button.classList.add("is-leaving");
  sfx("tap");

  window.setTimeout(() => {
    active = active.filter((item) => item.id !== id);
    if (active.length === 0) {
      completeLevel();
    }
    render();
  }, 160);
}

function canEscape(arrow) {
  return pathIsClear(arrow, active, level.size);
}

function bump(button) {
  if (!button) return;
  button.classList.remove("is-blocked");
  void button.offsetWidth;
  button.classList.add("is-blocked");
}

function showHint() {
  board.querySelectorAll(".arrow").forEach((button) => button.classList.remove("is-hint"));
  const candidate = active.find((arrow) => canEscape(arrow));
  if (!candidate) return;

  const button = board.querySelector(`[data-id="${candidate.id}"]`);
  if (button) button.classList.add("is-hint");
  sfx("click");
  setStatus("Hint: the highlighted arrow can escape right now.", "good");
  window.setTimeout(() => {
    if (button) button.classList.remove("is-hint");
  }, 1200);
}

function undo() {
  const previous = history.pop();
  if (!previous) return;
  active = cloneArrows(previous.active);
  moves = previous.moves;
  completePanel.hidden = true;
  sfx("move");
  render();
  setStatus("Move undone.", "");
}

function completeLevel() {
  cleared.add(currentLevel);
  maxUnlocked = getContiguousUnlocked(cleared);
  saveProgress();
  completeText.textContent = `Stage ${level.number} solved in ${moves} ${moves === 1 ? "move" : "moves"}.`;
  completePanel.hidden = false;
  sfx("win");
  setStatus(`Stage ${level.number} complete!`, "good");
}

function saveProgress() {
  const clearedLevels = [...cleared].sort((a, b) => a - b).slice(-MAX_STORED_CLEARS);
  localStorage.setItem(CLEARED_KEY, JSON.stringify(clearedLevels));
  localStorage.setItem(LEVEL_KEY, String(currentLevel));
}

function openResetDialog() {
  resetDialog.showModal();
}

function restartCurrentStage() {
  resetDialog.close();
  startLevel(currentLevel);
}

function resetAllProgress() {
  const confirmed = window.confirm("Reset all progress? Cleared stages and unlocks will be erased.");
  if (!confirmed) return;
  resetDialog.close();
  cleared = new Set();
  maxUnlocked = 0;
  currentLevel = 0;
  localStorage.removeItem(CLEARED_KEY);
  localStorage.removeItem(LEVEL_KEY);
  startLevel(0);
}

/* ---------- wiring ---------- */

hintBtn.addEventListener("click", showHint);
resetBtn.addEventListener("click", openResetDialog);
restartStageBtn.addEventListener("click", restartCurrentStage);
resetAllBtn.addEventListener("click", resetAllProgress);
undoBtn.addEventListener("click", undo);
nextBtn.addEventListener("click", () => startLevel(currentLevel + 1));
prevLevelBtn.addEventListener("click", () => startLevel(currentLevel - 1));
nextLevelBtn.addEventListener("click", () => startLevel(currentLevel + 1));

window.addEventListener("keydown", (event) => {
  if (event.repeat || resetDialog.open) return;
  const key = event.key.toLowerCase();
  if (key === "h") {
    event.preventDefault();
    showHint();
  } else if (key === "u" || key === "z") {
    event.preventDefault();
    undo();
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

startLevel(currentLevel);