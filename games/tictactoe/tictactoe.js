const RECORD_KEY = "gameitall-tictactoe-record";

const els = {
  board: document.querySelector("[data-board]"),
  status: document.querySelector("[data-status]"),
  wins: document.querySelector("[data-wins]"),
  losses: document.querySelector("[data-losses]"),
  draws: document.querySelector("[data-draws]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
  reset: document.querySelector("[data-reset]"),
  resetScore: document.querySelector("[data-reset-score]"),
};

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

let board = Array(9).fill("");
let cells = [];
let playing = false;
let score = { wins: 0, losses: 0, draws: 0 };
let aiTimerId = 0;
let roundToken = 0;

function loadRecord() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (raw && Number.isFinite(raw.wins) && Number.isFinite(raw.losses) && Number.isFinite(raw.draws)) {
      score = { wins: raw.wins, losses: raw.losses, draws: raw.draws };
    }
  } catch {
    /* corrupted record — start fresh */
  }
}

function saveRecord() {
  localStorage.setItem(RECORD_KEY, JSON.stringify(score));
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function updateHud() {
  els.wins.textContent = score.wins;
  els.losses.textContent = score.losses;
  els.draws.textContent = score.draws;
}

function buildBoard() {
  els.board.innerHTML = "";
  cells = [];
  for (let i = 0; i < 9; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "ttt-cell";
    cell.setAttribute("aria-label", `Cell ${i + 1} of 9`);
    cell.addEventListener("click", () => playerMove(i));
    els.board.appendChild(cell);
    cells.push(cell);
  }
}

function winnerOf(b) {
  for (const line of LINES) {
    const [a, m, c] = line;
    if (b[a] && b[a] === b[m] && b[a] === b[c]) {
      return { mark: b[a], line };
    }
  }
  if (b.every(Boolean)) return { mark: "draw", line: null };
  return null;
}

function findLineMove(b, mark) {
  for (const line of LINES) {
    const values = line.map((i) => b[i]);
    if (values.filter((v) => v === mark).length === 2 && values.includes("")) {
      return line[values.indexOf("")];
    }
  }
  return -1;
}

function aiMove(token) {
  if (!playing || token !== roundToken) return;
  const empty = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (empty.length === 0) return;

  let pick = findLineMove(board, "O");
  if (pick < 0) pick = findLineMove(board, "X");
  if (pick < 0 && board[4] === "") pick = 4;
  if (pick < 0) {
    const corners = [0, 2, 6, 8].filter((i) => board[i] === "");
    if (corners.length > 0) {
      pick = corners[Math.floor(Math.random() * corners.length)];
    }
  }
  if (pick < 0) pick = empty[Math.floor(Math.random() * empty.length)];

  board[pick] = "O";
  cells[pick].textContent = "O";
  cells[pick].classList.add("is-o");
  sfx("hit");
  settle();
}

function playerMove(i) {
  if (!playing || board[i] !== "") return;
  board[i] = "X";
  cells[i].textContent = "X";
  cells[i].classList.add("is-x");
  sfx("tap");
  if (settle()) return;
  setStatus("Computer is thinking…");
  const token = roundToken;
  aiTimerId = window.setTimeout(() => aiMove(token), 260);
}

function settle() {
  const result = winnerOf(board);
  if (!result) return false;
  playing = false;
  if (result.line) {
    result.line.forEach((i) => cells[i].classList.add("is-win"));
  }
  if (result.mark === "X") {
    score.wins += 1;
    sfx("win");
    endRound("Round over", "You win!", "Three in a row — nicely played.", "good");
  } else if (result.mark === "O") {
    score.losses += 1;
    sfx("lose");
    endRound("Round over", "Computer wins", "The computer found a line. Try another opening.", "alert");
  } else {
    score.draws += 1;
    sfx("score");
    endRound("Round over", "Draw", "Every cell is filled with no line.");
  }
  updateHud();
  saveRecord();
  return true;
}

function endRound(kicker, title, text, tone) {
  els.overlayKicker.textContent = kicker;
  els.overlayTitle.textContent = title;
  els.overlayText.textContent = text;
  els.overlay.hidden = false;
  setStatus(title, tone);
}

function reset() {
  window.clearTimeout(aiTimerId);
  aiTimerId = 0;
  roundToken += 1;
  board = Array(9).fill("");
  cells.forEach((cell) => {
    cell.textContent = "";
    cell.classList.remove("is-x", "is-o", "is-win");
  });
  playing = true;
  els.overlay.hidden = true;
  setStatus("Your move — you are X.");
}

function resetScore() {
  score = { wins: 0, losses: 0, draws: 0 };
  updateHud();
  saveRecord();
  setStatus("Score cleared.");
}

els.reset.addEventListener("click", reset);
els.resetScore.addEventListener("click", resetScore);
els.overlayStart.addEventListener("click", reset);

buildBoard();
loadRecord();
updateHud();
reset();
