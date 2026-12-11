/* TriPeaks Solitaire — clear 28 pyramid cards against the waste pile. */
const BEST_KEY = "gameitall-tri-peaks-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_NAMES = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
const RANK_LABEL = { 1: "A", 11: "J", 12: "Q", 13: "K" };

const els = {
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  streak: document.querySelector("[data-streak]"),
  remaining: document.querySelector("[data-remaining]"),
  best: document.querySelector("[data-best]"),
  board: document.querySelector("[data-board]"),
  stock: document.querySelector("[data-stock]"),
  stockCount: document.querySelector("[data-stock-count]"),
  waste: document.querySelector("[data-waste]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

/* Standard TriPeaks layout in half-card units: rows of 3, 6, 9, 10. */
const LAYOUT = [];
for (let p = 0; p < 3; p += 1) LAYOUT.push({ row: 0, x: 6 * p + 3 });
for (let p = 0; p < 3; p += 1) for (let k = 0; k < 2; k += 1) LAYOUT.push({ row: 1, x: 6 * p + 2 + 2 * k });
for (let p = 0; p < 3; p += 1) for (let k = 0; k < 3; k += 1) LAYOUT.push({ row: 2, x: 6 * p + 1 + 2 * k });
for (let i = 0; i < 10; i += 1) LAYOUT.push({ row: 3, x: 2 * i });

let cards = [];
let cardEls = [];
let stock = [];
let waste = [];
let score = 0;
let streak = 0;
let over = false;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  try { return Number(localStorage.getItem(BEST_KEY) || "0"); } catch { return 0; }
}

function saveBest(value) {
  try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage unavailable */ }
}

function rankLabel(rank) {
  return RANK_LABEL[rank] || String(rank);
}

function freshDeck() {
  const d = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) d.push({ rank, suit });
  }
  for (let i = d.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function adjacent(a, b) {
  const diff = (a - b + 13) % 13;
  return diff === 1 || diff === 12; // ace wraps K-A
}

function isUncovered(index) {
  return cards[index].children.every((child) => cards[child].removed);
}

function wasteTop() {
  return waste[waste.length - 1];
}

function isPlayable(index) {
  const card = cards[index];
  return !card.removed && isUncovered(index) && adjacent(card.rank, wasteTop().rank);
}

function anyPlayable() {
  return cards.some((card, i) => !card.removed && isPlayable(i));
}

function remainingCount() {
  return cards.filter((c) => !c.removed).length;
}

function fillFace(el, card) {
  el.innerHTML = "";
  el.classList.toggle("is-red", card.suit === "♥" || card.suit === "♦");
  for (const spot of ["top", "bottom"]) {
    const corner = document.createElement("span");
    corner.className = `tp-corner ${spot}`;
    corner.setAttribute("aria-hidden", "true");
    corner.innerHTML = `<span>${rankLabel(card.rank)}</span><span>${card.suit}</span>`;
    el.appendChild(corner);
  }
  const pip = document.createElement("span");
  pip.className = "tp-pip";
  pip.setAttribute("aria-hidden", "true");
  pip.textContent = card.suit;
  el.appendChild(pip);
}

function buildBoard() {
  els.board.innerHTML = "";
  cardEls = [];
  cards.forEach((card, index) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "tp-card";
    el.style.left = `${card.x * 5}%`;
    el.style.top = `${card.row * 24}%`;
    el.style.zIndex = String(4 - card.row);
    fillFace(el, card);
    el.addEventListener("click", () => playCard(index));
    els.board.appendChild(el);
    cardEls.push(el);
  });
}

function render() {
  cards.forEach((card, index) => {
    const el = cardEls[index];
    const uncovered = !card.removed && isUncovered(index);
    const playable = !card.removed && isPlayable(index);
    el.classList.toggle("is-removed", card.removed);
    el.classList.toggle("is-down", !card.removed && !uncovered);
    el.classList.toggle("is-playable", playable);
    el.disabled = card.removed || !uncovered;
    if (card.removed) {
      el.setAttribute("aria-label", "Cleared card");
    } else if (uncovered) {
      el.setAttribute("aria-label",
        `${rankLabel(card.rank)} of ${SUIT_NAMES[card.suit]}${playable ? ", playable" : ", not playable"}`);
    } else {
      el.setAttribute("aria-label", "Face-down covered card");
    }
  });
  const top = wasteTop();
  fillFace(els.waste, top);
  els.waste.setAttribute("aria-label", `Waste top: ${rankLabel(top.rank)} of ${SUIT_NAMES[top.suit]}`);
  els.stockCount.textContent = String(stock.length);
  els.stock.disabled = over || stock.length === 0;
  els.stock.setAttribute("aria-label", `Draw from stock, ${stock.length} cards left`);
  els.score.textContent = String(score);
  els.streak.textContent = String(streak);
  els.remaining.textContent = String(remainingCount());
  els.best.textContent = loadBest() > 0 ? String(loadBest()) : "—";
}

function playCard(index) {
  if (over) return;
  if (!isPlayable(index)) {
    if (!cards[index].removed && isUncovered(index)) {
      sfx("error");
      setStatus("That card must be one rank higher or lower than the waste.", "alert");
    }
    return;
  }
  const card = cards[index];
  card.removed = true;
  waste.push(card);
  streak += 1;
  const gained = 10 + 5 * (streak - 1);
  score += gained;
  sfx(streak >= 3 ? "score" : "match");
  render();
  if (remainingCount() === 0) {
    finish(true);
    return;
  }
  if (!anyPlayable()) {
    if (stock.length > 0) setStatus("No moves on the board — draw from the stock.", "alert");
    else finish(false);
    return;
  }
  setStatus(`+${gained} points. Streak ${streak} — keep the chain going!`, "good");
}

function drawStock() {
  if (over || stock.length === 0) return;
  waste.push(stock.pop());
  streak = 0;
  score = Math.max(0, score - 5);
  sfx("flip");
  render();
  if (!anyPlayable() && stock.length === 0) {
    finish(false);
    return;
  }
  setStatus(`Drew ${rankLabel(wasteTop().rank)}${wasteTop().suit}. −5 points, streak reset.`);
}

function finish(won) {
  over = true;
  const best = loadBest();
  const isNewBest = score > best;
  if (isNewBest) saveBest(score);
  render();
  sfx(won ? "win" : "lose");
  els.overlayKicker.textContent = won ? "Peaks cleared" : "Out of moves";
  els.overlayTitle.textContent = won ? "You cleared the peaks!" : "No moves left";
  els.overlayText.textContent = won
    ? `All 28 cards cleared for ${score} points${isNewBest ? " — a new best!" : ` (best: ${Math.max(best, score)})`}.`
    : `The stock is empty and nothing plays. You scored ${score} points${isNewBest ? " — still a new best!" : ` (best: ${Math.max(best, score)})`}.`;
  els.overlay.hidden = false;
  setStatus(won ? "Board cleared — brilliant run!" : "Stuck with an empty stock.", won ? "good" : "alert");
}

function newDeal() {
  const deck = freshDeck();
  const byPos = new Map();
  cards = LAYOUT.map((spot) => ({ ...spot, rank: 0, suit: "♠", removed: false, children: [] }));
  cards.forEach((card, index) => byPos.set(`${card.row},${card.x}`, index));
  cards.forEach((card) => {
    for (const dx of [-1, 1]) {
      const child = byPos.get(`${card.row + 1},${card.x + dx}`);
      if (child !== undefined) card.children.push(child);
    }
  });
  cards.forEach((card, index) => {
    const dealt = deck[index];
    card.rank = dealt.rank;
    card.suit = dealt.suit;
  });
  waste = [deck[28]];
  stock = deck.slice(29); // 23 cards
  score = 0;
  streak = 0;
  over = false;
  els.overlay.hidden = true;
  buildBoard();
  render();
  setStatus(`Waste shows ${rankLabel(wasteTop().rank)}${wasteTop().suit}. Play a rank above or below it.`);
}

els.stock.addEventListener("click", drawStock);
els.reset.addEventListener("click", () => { sfx("whoosh"); newDeal(); });
els.overlayStart.addEventListener("click", () => { sfx("whoosh"); newDeal(); });

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

newDeal();