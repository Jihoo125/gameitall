const SIZE = 8;
const BEST_KEY = "block-blast-best-score";

const COLORS = [
  "#2f80ed",
  "#16a39a",
  "#ff6b5c",
  "#f4b942",
  "#8f6be8",
  "#47b85c",
  "#e85d8f",
  "#f28c38",
];

const SHAPES = [
  { name: "Single", cells: [[0, 0]], weight: 3 },
  { name: "2 across", cells: [[0, 0], [0, 1]], weight: 5 },
  { name: "2 down", cells: [[0, 0], [1, 0]], weight: 5 },
  { name: "3 across", cells: [[0, 0], [0, 1], [0, 2]], weight: 5 },
  { name: "3 down", cells: [[0, 0], [1, 0], [2, 0]], weight: 5 },
  { name: "4 across", cells: [[0, 0], [0, 1], [0, 2], [0, 3]], weight: 3 },
  { name: "4 down", cells: [[0, 0], [1, 0], [2, 0], [3, 0]], weight: 3 },
  { name: "5 across", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], weight: 2 },
  { name: "5 down", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], weight: 2 },
  { name: "Square", cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weight: 5 },
  {
    name: "Big square",
    cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    weight: 1,
  },
  { name: "L", cells: [[0, 0], [1, 0], [2, 0], [2, 1]], weight: 4 },
  { name: "L mirrored", cells: [[0, 1], [1, 1], [2, 1], [2, 0]], weight: 4 },
  { name: "Corner", cells: [[0, 0], [0, 1], [1, 0], [2, 0]], weight: 4 },
  { name: "Corner mirrored", cells: [[0, 0], [0, 1], [1, 1], [2, 1]], weight: 4 },
  { name: "T", cells: [[0, 0], [0, 1], [0, 2], [1, 1]], weight: 3 },
  { name: "T sideways", cells: [[0, 1], [1, 0], [1, 1], [2, 1]], weight: 3 },
  { name: "S", cells: [[0, 1], [0, 2], [1, 0], [1, 1]], weight: 3 },
  { name: "Z", cells: [[0, 0], [0, 1], [1, 1], [1, 2]], weight: 3 },
  { name: "Stairs", cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], weight: 2 },
  { name: "Plus", cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], weight: 2 },
];

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

const boardEl = document.querySelector("#board");
const piecesEl = document.querySelector("#pieces");
const scoreEl = document.querySelector("#score");
const bestScoreEl = document.querySelector("#best-score");
const comboEl = document.querySelector("#combo");
const linesEl = document.querySelector("#lines");
const levelEl = document.querySelector("#level");
const messageEl = document.querySelector("#turn-message");
const statusPillEl = document.querySelector("#status-pill");
const pieceCountEl = document.querySelector("#piece-count");
const goalPanelEl = document.querySelector("#goal-panel");
const goalProgressEl = document.querySelector("#goal-progress");
const goalTotalEl = document.querySelector("#goal-total");
const goalFillEl = document.querySelector("#goal-fill");
const gameOverEl = document.querySelector("#game-over");
const finalScoreEl = document.querySelector("#final-score");

const cellEls = [];
const shapeBag = SHAPES.flatMap((shape) => Array.from({ length: shape.weight }, () => shape));

let state;
let selectedIndex = null;
let previewCells = [];
let dragging = null;
let ghostEl = null;

function makeEmptyBoard() {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => null));
}

function createState(mode = "classic") {
  return {
    mode,
    board: makeEmptyBoard(),
    pieces: [],
    score: 0,
    combo: 0,
    lines: 0,
    level: 1,
    goal: 8,
    goalProgress: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    animating: false,
    gameOver: false,
  };
}

function initBoard() {
  boardEl.innerHTML = "";
  cellEls.length = 0;

  for (let row = 0; row < SIZE; row += 1) {
    const rowEls = [];

    for (let col = 0; col < SIZE; col += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "board-cell";
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.setAttribute("aria-label", `Row ${row + 1}, column ${col + 1}`);
      boardEl.append(cell);
      rowEls.push(cell);
    }

    cellEls.push(rowEls);
  }
}

function startGame(mode = state?.mode || "classic") {
  state = createState(mode);
  selectedIndex = null;
  clearPreview();
  generatePieces();
  gameOverEl.hidden = true;
  statusPillEl.textContent = mode === "adventure" ? "Adventure" : "Classic";
  messageEl.textContent = "Ready";
  renderAll();
}

function generatePieces() {
  state.pieces = Array.from({ length: 3 }, (_, index) => makePiece(index));
}

function makePiece(slot) {
  const shapeTemplate = randomFrom(shapeBag);
  const shape = normalizeShape(shapeTemplate.cells);
  return {
    id: `${Date.now()}-${slot}-${Math.random().toString(16).slice(2)}`,
    name: shapeTemplate.name,
    cells: shape.cells,
    width: shape.width,
    height: shape.height,
    color: randomFrom(COLORS),
  };
}

function normalizeShape(cells) {
  const minRow = Math.min(...cells.map(([row]) => row));
  const minCol = Math.min(...cells.map(([, col]) => col));
  const normalized = cells.map(([row, col]) => [row - minRow, col - minCol]);
  const maxRow = Math.max(...normalized.map(([row]) => row));
  const maxCol = Math.max(...normalized.map(([, col]) => col));

  return {
    cells: normalized,
    width: maxCol + 1,
    height: maxRow + 1,
  };
}

function randomFrom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function renderAll() {
  renderBoard();
  renderPieces();
  renderStats();
}

function renderBoard() {
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const value = state.board[row][col];
      const cell = cellEls[row][col];
      cell.className = "board-cell";
      cell.style.removeProperty("--cell-color");

      if (value) {
        cell.classList.add("filled");
        cell.style.setProperty("--cell-color", value);
      }
    }
  }
}

function renderPieces() {
  piecesEl.innerHTML = "";

  state.pieces.forEach((piece, index) => {
    if (!piece) {
      const empty = document.createElement("div");
      empty.className = "empty-piece";
      empty.setAttribute("aria-hidden", "true");
      piecesEl.append(empty);
      return;
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "piece-button";
    button.dataset.index = index;
    button.setAttribute("aria-label", `${piece.name} piece`);

    if (selectedIndex === index) {
      button.classList.add("is-selected");
    }

    if (!canPlaceAnywhere(piece)) {
      button.classList.add("is-stuck");
    }

    button.append(createPieceGrid(piece));
    piecesEl.append(button);
  });

  const remaining = state.pieces.filter(Boolean).length;
  pieceCountEl.textContent = remaining;
}

function createPieceGrid(piece) {
  const grid = document.createElement("span");
  grid.className = "piece-grid";
  grid.style.setProperty("--cols", piece.width);
  grid.style.setProperty("--rows", piece.height);
  grid.style.setProperty("--piece-color", piece.color);

  piece.cells.forEach(([row, col]) => {
    const block = document.createElement("span");
    block.className = "piece-block";
    block.style.gridRowStart = row + 1;
    block.style.gridColumnStart = col + 1;
    grid.append(block);
  });

  return grid;
}

function renderStats() {
  scoreEl.textContent = state.score.toLocaleString("en-US");
  bestScoreEl.textContent = state.best.toLocaleString("en-US");
  comboEl.textContent = state.combo.toLocaleString("en-US");
  linesEl.textContent = state.lines.toLocaleString("en-US");
  levelEl.textContent = state.level.toLocaleString("en-US");

  const adventure = state.mode === "adventure";
  goalPanelEl.hidden = !adventure;

  if (adventure) {
    goalProgressEl.textContent = state.goalProgress;
    goalTotalEl.textContent = state.goal;
    goalFillEl.style.width = `${Math.min(100, (state.goalProgress / state.goal) * 100)}%`;
  }
}

function canPlace(piece, originRow, originCol) {
  return piece.cells.every(([row, col]) => {
    const nextRow = originRow + row;
    const nextCol = originCol + col;
    return (
      nextRow >= 0 &&
      nextRow < SIZE &&
      nextCol >= 0 &&
      nextCol < SIZE &&
      !state.board[nextRow][nextCol]
    );
  });
}

function canPlaceAnywhere(piece) {
  for (let row = 0; row <= SIZE - piece.height; row += 1) {
    for (let col = 0; col <= SIZE - piece.width; col += 1) {
      if (canPlace(piece, row, col)) {
        return true;
      }
    }
  }

  return false;
}

function placePiece(index, originRow, originCol) {
  const piece = state.pieces[index];

  if (!piece || state.animating || state.gameOver || !canPlace(piece, originRow, originCol)) {
    return false;
  }

  clearPreview();

  piece.cells.forEach(([row, col]) => {
    state.board[originRow + row][originCol + col] = piece.color;
  });

  state.pieces[index] = null;
  selectedIndex = null;

  const clearResult = getCompletedLines();
  const clearedLineCount = clearResult.rows.length + clearResult.cols.length;

  applyScore(piece.cells.length, clearedLineCount);
  sfx("tap");
  if (clearedLineCount > 0) {
    sfx("pop");
    if (state.combo > 1) sfx("score");
  }
  renderAll();

  if (clearResult.cells.length) {
    animateClear(clearResult.cells, () => finishTurn());
  } else {
    finishTurn();
  }

  return true;
}

function getCompletedLines() {
  const rows = [];
  const cols = [];
  const cellKeys = new Set();

  for (let row = 0; row < SIZE; row += 1) {
    if (state.board[row].every(Boolean)) {
      rows.push(row);
      for (let col = 0; col < SIZE; col += 1) {
        cellKeys.add(`${row},${col}`);
      }
    }
  }

  for (let col = 0; col < SIZE; col += 1) {
    let filled = true;

    for (let row = 0; row < SIZE; row += 1) {
      if (!state.board[row][col]) {
        filled = false;
        break;
      }
    }

    if (filled) {
      cols.push(col);
      for (let row = 0; row < SIZE; row += 1) {
        cellKeys.add(`${row},${col}`);
      }
    }
  }

  return {
    rows,
    cols,
    cells: Array.from(cellKeys).map((key) => key.split(",").map(Number)),
  };
}

function applyScore(blockCount, clearedLineCount) {
  state.score += blockCount * 10;

  if (clearedLineCount > 0) {
    state.combo += 1;
    state.lines += clearedLineCount;
    state.score += clearedLineCount * 120 * state.combo;
    state.score += Math.max(0, clearedLineCount - 1) * 90;

    if (state.mode === "adventure") {
      advanceAdventure(clearedLineCount);
    }

    const comboText = state.combo > 1 ? ` Combo x${state.combo}` : "";
    messageEl.textContent = `${clearedLineCount} ${clearedLineCount === 1 ? "line" : "lines"} cleared${comboText}`;
  } else {
    state.combo = 0;
    messageEl.textContent = "Nice!";
  }

  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem(BEST_KEY, String(state.best));
  }
}

function advanceAdventure(clearedLineCount) {
  state.goalProgress += clearedLineCount;

  while (state.goalProgress >= state.goal) {
    state.goalProgress -= state.goal;
    state.level += 1;
    state.goal = 7 + state.level * 2;
    state.score += 250 + state.level * 60;
    messageEl.textContent = `Level ${state.level}`;
    sfx("win");
  }
}

function animateClear(cells, done) {
  state.animating = true;

  cells.forEach(([row, col]) => {
    cellEls[row][col].classList.add("clearing");
  });

  window.setTimeout(() => {
    cells.forEach(([row, col]) => {
      state.board[row][col] = null;
    });

    state.animating = false;
    renderBoard();
    done();
  }, 220);
}

function finishTurn() {
  if (state.pieces.every((piece) => !piece)) {
    generatePieces();
    messageEl.textContent = "New blocks";
  }

  renderAll();

  if (!hasAnyMove()) {
    endGame();
  }
}

function hasAnyMove() {
  return state.pieces.some((piece) => piece && canPlaceAnywhere(piece));
}

function endGame() {
  state.gameOver = true;
  clearPreview();
  finalScoreEl.textContent = state.score.toLocaleString("en-US");
  gameOverEl.hidden = false;
  messageEl.textContent = "Game over";
  sfx("lose");
}

function setPreview(piece, originRow, originCol, valid) {
  clearPreview();

  piece.cells.forEach(([row, col]) => {
    const nextRow = originRow + row;
    const nextCol = originCol + col;

    if (nextRow < 0 || nextRow >= SIZE || nextCol < 0 || nextCol >= SIZE) {
      return;
    }

    const cell = cellEls[nextRow][nextCol];
    cell.classList.add(valid ? "preview" : "blocked");
    previewCells.push(cell);
  });
}

function clearPreview() {
  previewCells.forEach((cell) => {
    cell.classList.remove("preview", "blocked");
  });
  previewCells = [];
}

function getOriginFromPoint(clientX, clientY, piece) {
  const first = cellEls[0][0].getBoundingClientRect();
  const second = cellEls[0][1].getBoundingClientRect();
  const lower = cellEls[1][0].getBoundingClientRect();
  const stepX = second.left - first.left;
  const stepY = lower.top - first.top;
  const colFloat = (clientX - first.left) / stepX;
  const rowFloat = (clientY - first.top) / stepY;

  return {
    row: Math.round(rowFloat - piece.height / 2),
    col: Math.round(colFloat - piece.width / 2),
  };
}

function isPointInsideBoard(clientX, clientY) {
  const rect = boardEl.getBoundingClientRect();
  return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
}

function startDrag(event, pieceButton) {
  if (state.animating || state.gameOver) {
    return;
  }

  const index = Number(pieceButton.dataset.index);
  const piece = state.pieces[index];

  if (!piece) {
    return;
  }

  event.preventDefault();
  sfx("tap");
  selectedIndex = index;
  dragging = {
    index,
    piece,
    startX: event.clientX,
    startY: event.clientY,
    moved: false,
    origin: null,
    valid: false,
  };

  renderPieces();
  ghostEl = pieceButton.cloneNode(true);
  ghostEl.classList.add("drag-ghost");
  document.body.append(ghostEl);
  updateDrag(event);

  window.addEventListener("pointermove", updateDrag);
  window.addEventListener("pointerup", stopDrag, { once: true });
  window.addEventListener("pointercancel", cancelDrag, { once: true });
}

function updateDrag(event) {
  if (!dragging) {
    return;
  }

  const distance = Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY);
  dragging.moved = dragging.moved || distance > 6;

  if (ghostEl) {
    ghostEl.style.left = `${event.clientX}px`;
    ghostEl.style.top = `${event.clientY}px`;

    const grid = ghostEl.querySelector(".piece-grid");
    if (grid) {
      const boardCellSize = cellEls[0][0].getBoundingClientRect().width;
      grid.style.setProperty("--piece-cell", `${Math.min(46, Math.max(24, boardCellSize))}px`);
    }
  }

  if (isPointInsideBoard(event.clientX, event.clientY)) {
    const origin = getOriginFromPoint(event.clientX, event.clientY, dragging.piece);
    const valid = canPlace(dragging.piece, origin.row, origin.col);
    dragging.origin = origin;
    dragging.valid = valid;
    setPreview(dragging.piece, origin.row, origin.col, valid);
  } else {
    dragging.origin = null;
    dragging.valid = false;
    clearPreview();
  }
}

function stopDrag() {
  if (!dragging) {
    return;
  }

  const { index, origin, valid, moved } = dragging;
  cleanupDrag();

  if (valid && origin) {
    placePiece(index, origin.row, origin.col);
    return;
  }

  if (!moved) {
    selectedIndex = index;
    renderPieces();
  }
}

function cancelDrag() {
  cleanupDrag();
  renderPieces();
}

function cleanupDrag() {
  window.removeEventListener("pointermove", updateDrag);
  clearPreview();

  if (ghostEl) {
    ghostEl.remove();
    ghostEl = null;
  }

  dragging = null;
}

function handleBoardMove(event) {
  if (selectedIndex === null || state.animating || state.gameOver || dragging) {
    return;
  }

  const piece = state.pieces[selectedIndex];

  if (!piece || !isPointInsideBoard(event.clientX, event.clientY)) {
    clearPreview();
    return;
  }

  const target = event.target.closest(".board-cell");

  if (!target) {
    clearPreview();
    return;
  }

  const row = Number(target.dataset.row);
  const col = Number(target.dataset.col);
  setPreview(piece, row, col, canPlace(piece, row, col));
}

function handleBoardLeave() {
  if (!dragging) {
    clearPreview();
  }
}

function handleBoardClick(event) {
  if (selectedIndex === null || state.animating || state.gameOver || dragging) {
    return;
  }

  const piece = state.pieces[selectedIndex];
  const target = event.target.closest(".board-cell");

  if (!piece || !target) {
    return;
  }

  const row = Number(target.dataset.row);
  const col = Number(target.dataset.col);
  placePiece(selectedIndex, row, col);
}

piecesEl.addEventListener("pointerdown", (event) => {
  const pieceButton = event.target.closest(".piece-button");

  if (pieceButton) {
    startDrag(event, pieceButton);
  }
});

boardEl.addEventListener("pointermove", handleBoardMove);
boardEl.addEventListener("pointerleave", handleBoardLeave);
boardEl.addEventListener("click", handleBoardClick);

document.querySelector("#new-game").addEventListener("click", () => startGame());
document.querySelector("#restart-top").addEventListener("click", () => startGame());
document.querySelector("#play-again").addEventListener("click", () => startGame());

document.querySelectorAll(".mode-button").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;

    document.querySelectorAll(".mode-button").forEach((modeButton) => {
      const active = modeButton === button;
      modeButton.classList.toggle("is-active", active);
      modeButton.setAttribute("aria-selected", String(active));
    });

    startGame(mode);
  });
});

initBoard();
startGame("classic");
