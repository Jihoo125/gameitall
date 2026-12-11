/* Card Snap — reflex duel: slap matching ranks before the CPU does. */
const RECORD_KEY = "gameitall-snap-record";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_NAMES = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
const RANK_LABEL = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const ROUND_SECONDS = 90;

const els = {
  status: document.querySelector("[data-status]"),
  you: document.querySelector("[data-you]"),
  cpu: document.querySelector("[data-cpu]"),
  snaps: document.querySelector("[data-snaps]"),
  time: document.querySelector("[data-time]"),
  playerPile: document.querySelector("[data-player-pile]"),
  cpuPile: document.querySelector("[data-cpu-pile]"),
  playerDeck: document.querySelector("[data-player-deck]"),
  cpuDeck: document.querySelector("[data-cpu-deck]"),
  flash: document.querySelector("[data-flash]"),
  snap: document.querySelector("[data-snap]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

let playerDeck = [];
let cpuDeck = [];
let playerPile = [];
let cpuPile = [];
let flipTurn = "player";
let matchActive = false;
let flips = 0;
let snapsWon = 0;
let timeLeft = ROUND_SECONDS;
let over = false;
let gameId = 0;
let flipTimer = null;
let cpuTimer = null;
let clockId = null;
let record = { wins: 0, losses: 0 };

try {
  const raw = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
  if (raw && typeof raw.wins === "number") record = { wins: raw.wins, losses: raw.losses || 0 };
} catch { /* storage unavailable */ }

function saveRecord() {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* storage unavailable */ }
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function rankLabel(rank) {
  return RANK_LABEL[rank] || String(rank);
}

function shuffledDeck() {
  const d = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank += 1) d.push({ rank, suit });
  }
  for (let i = d.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function shuffleInto(pile) {
  for (let i = pile.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
  return pile;
}

function playerTotal() {
  return playerDeck.length + playerPile.length;
}

function cpuTotal() {
  return cpuDeck.length + cpuPile.length;
}

function renderPile(el, pile) {
  el.innerHTML = "";
  const card = document.createElement("div");
  if (pile.length === 0) {
    card.className = "snap-card is-empty";
    card.setAttribute("aria-label", "Empty pile");
  } else {
    const top = pile[pile.length - 1];
    card.className = "snap-card is-flip";
    card.classList.toggle("is-red", top.suit === "♥" || top.suit === "♦");
    card.setAttribute("aria-label", `${rankLabel(top.rank)} of ${SUIT_NAMES[top.suit]}`);
    for (const spot of ["top", "bottom"]) {
      const corner = document.createElement("span");
      corner.className = `snap-corner ${spot}`;
      corner.setAttribute("aria-hidden", "true");
      corner.innerHTML = `<span>${rankLabel(top.rank)}</span><span>${top.suit}</span>`;
      card.appendChild(corner);
    }
    const pip = document.createElement("span");
    pip.className = "snap-pip";
    pip.setAttribute("aria-hidden", "true");
    pip.textContent = top.suit;
    card.appendChild(pip);
  }
  el.appendChild(card);
}

function render() {
  renderPile(els.playerPile, playerPile);
  renderPile(els.cpuPile, cpuPile);
  els.playerDeck.textContent = `${playerDeck.length} in deck`;
  els.cpuDeck.textContent = `${cpuDeck.length} in deck`;
  els.you.textContent = String(playerTotal());
  els.cpu.textContent = String(cpuTotal());
  els.snaps.textContent = String(snapsWon);
  els.time.textContent = `${timeLeft}s`;
  els.flash.classList.toggle("is-live", matchActive);
}

function clearTimers() {
  if (flipTimer) window.clearTimeout(flipTimer);
  if (cpuTimer) window.clearTimeout(cpuTimer);
  if (clockId) window.clearInterval(clockId);
  flipTimer = null;
  cpuTimer = null;
  clockId = null;
}

function scheduleFlip(delay) {
  if (flipTimer) window.clearTimeout(flipTimer);
  const id = gameId;
  flipTimer = window.setTimeout(() => {
    flipTimer = null;
    if (id === gameId && !over) flipStep();
  }, delay);
}

function flipInterval() {
  return Math.max(650, 1200 - flips * 10);
}

function flipStep() {
  if (over) return;
  const isPlayer = flipTurn === "player";
  let deck = isPlayer ? playerDeck : cpuDeck;
  let pile = isPlayer ? playerPile : cpuPile;
  if (deck.length === 0) {
    if (pile.length === 0) {
      finish(isPlayer ? "cpu" : "player");
      return;
    }
    deck = shuffleInto(pile.splice(0));
    if (isPlayer) playerDeck = deck;
    else cpuDeck = deck;
  }
  pile.push(deck.pop());
  flips += 1;
  flipTurn = isPlayer ? "cpu" : "player";
  sfx("flip");
  render();

  const pTop = playerPile[playerPile.length - 1];
  const cTop = cpuPile[cpuPile.length - 1];
  if (pTop && cTop && pTop.rank === cTop.rank) {
    matchActive = true;
    render();
    sfx("tick");
    setStatus(`MATCH! Both show ${rankLabel(pTop.rank)} — SNAP now!`, "good");
    const id = gameId;
    cpuTimer = window.setTimeout(() => {
      cpuTimer = null;
      if (id === gameId && !over && matchActive) cpuSnap();
    }, 450 + Math.floor(Math.random() * 301));
  } else {
    scheduleFlip(flipInterval());
  }
}

function collectPiles(winner) {
  const won = playerPile.length + cpuPile.length;
  const deck = winner === "player" ? playerDeck : cpuDeck;
  deck.push(...playerPile, ...cpuPile);
  playerPile = [];
  cpuPile = [];
  matchActive = false;
  if (cpuTimer) window.clearTimeout(cpuTimer);
  cpuTimer = null;
  return won;
}

function playerSnap() {
  if (over) return;
  if (matchActive) {
    const won = collectPiles("player");
    snapsWon += 1;
    sfx("score");
    render();
    setStatus(`SNAP! You beat the CPU and take ${won} cards.`, "good");
    if (playerTotal() === 52) { finish("player"); return; }
    scheduleFlip(900);
  } else {
    if (flipTimer) window.clearTimeout(flipTimer);
    flipTimer = null;
    let lost = 0;
    while (lost < 5 && playerTotal() > 0) {
      const card = playerPile.length > 0 ? playerPile.pop() : playerDeck.pop();
      cpuPile.push(card);
      lost += 1;
    }
    sfx("error");
    render();
    setStatus(`False snap! You hand ${lost} cards to the CPU.`, "alert");
    if (playerTotal() === 0) { finish("cpu"); return; }
    scheduleFlip(900);
  }
}

function cpuSnap() {
  if (over || !matchActive) return;
  const won = collectPiles("cpu");
  sfx("hit");
  render();
  setStatus(`CPU snapped first and takes ${won} cards.`, "alert");
  if (cpuTotal() === 52) { finish("cpu"); return; }
  scheduleFlip(900);
}

function finish(winner) {
  over = true;
  clearTimers();
  matchActive = false;
  if (winner === "player") record.wins += 1;
  else if (winner === "cpu") record.losses += 1;
  saveRecord();
  render();
  sfx(winner === "player" ? "win" : winner === "cpu" ? "lose" : "score");
  els.overlayKicker.textContent = winner === "tie" ? "Time up" : "Round over";
  els.overlayTitle.textContent = winner === "player" ? "You win!" : winner === "cpu" ? "CPU wins" : "Dead heat";
  els.overlayText.textContent =
    `Cards: you ${playerTotal()} — CPU ${cpuTotal()}. Snaps won: ${snapsWon}. ` +
    `Record: ${record.wins} wins, ${record.losses} losses.`;
  els.overlay.hidden = false;
  setStatus(winner === "player" ? "You took the round!" : winner === "cpu" ? "The CPU took the round." : "A tie — nobody blinks.",
    winner === "player" ? "good" : winner === "cpu" ? "alert" : "");
}

function newGame() {
  gameId += 1;
  clearTimers();
  const deck = shuffledDeck();
  playerDeck = deck.slice(0, 26);
  cpuDeck = deck.slice(26);
  playerPile = [];
  cpuPile = [];
  flipTurn = "player";
  matchActive = false;
  flips = 0;
  snapsWon = 0;
  timeLeft = ROUND_SECONDS;
  over = false;
  els.overlay.hidden = true;
  render();
  setStatus("Watch the piles — SNAP when the ranks match. The pace speeds up!");
  const id = gameId;
  clockId = window.setInterval(() => {
    if (id !== gameId || over) return;
    timeLeft -= 1;
    els.time.textContent = `${timeLeft}s`;
    if (timeLeft <= 10 && timeLeft > 0) sfx("tick");
    if (timeLeft <= 0) {
      const winner = playerTotal() > cpuTotal() ? "player" : cpuTotal() > playerTotal() ? "cpu" : "tie";
      finish(winner);
    }
  }, 1000);
  scheduleFlip(1000);
}

els.snap.addEventListener("click", playerSnap);
els.reset.addEventListener("click", () => { sfx("whoosh"); newGame(); });
els.overlayStart.addEventListener("click", () => { sfx("whoosh"); newGame(); });

window.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    playerSnap();
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

newGame();