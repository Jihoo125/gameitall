/* Video Poker — Jacks or Better, hold and draw against a paytable. */
const CREDITS_KEY = "gameitall-video-poker-credits";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_NAMES = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
const RANK_LABEL = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const PAYTABLE = [
  { id: "royal", name: "Royal Flush", mult: 250 },
  { id: "straight-flush", name: "Straight Flush", mult: 50 },
  { id: "four", name: "Four of a Kind", mult: 25 },
  { id: "full-house", name: "Full House", mult: 9 },
  { id: "flush", name: "Flush", mult: 6 },
  { id: "straight", name: "Straight", mult: 4 },
  { id: "three", name: "Three of a Kind", mult: 3 },
  { id: "two-pair", name: "Two Pair", mult: 2 },
  { id: "jacks", name: "Jacks or Better", mult: 1 },
];

const els = {
  status: document.querySelector("[data-status]"),
  credits: document.querySelector("[data-credits]"),
  betDisplay: document.querySelector("[data-bet-display]"),
  lastWin: document.querySelector("[data-last-win]"),
  hands: document.querySelector("[data-hands]"),
  hand: document.querySelector("[data-hand]"),
  deal: document.querySelector("[data-deal]"),
  draw: document.querySelector("[data-draw]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};
const betButtons = Array.from(document.querySelectorAll("[data-bet]"));
const payRows = Array.from(document.querySelectorAll("[data-pay]"));

let credits = 100;
let bet = 5;
let hands = 0;
let lastWin = 0;
let deck = [];
let hand = [];
let held = [false, false, false, false, false];
let phase = "idle"; // idle | hold | done

try {
  const raw = Number(localStorage.getItem(CREDITS_KEY));
  if (Number.isFinite(raw) && raw >= 0) credits = Math.floor(raw);
} catch { /* storage unavailable */ }

function saveCredits() {
  try { localStorage.setItem(CREDITS_KEY, String(credits)); } catch { /* storage unavailable */ }
}

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function rankLabel(rank) {
  return RANK_LABEL[rank] || String(rank);
}

function freshDeck() {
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

/* Evaluate a 5-card hand; returns the winning paytable entry or null. */
function evaluate(cards) {
  const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
  const counts = {};
  ranks.forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
  const groups = Object.values(counts).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);
  const unique = [...new Set(ranks)];
  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[4] - unique[0] === 4) straightHigh = unique[4];
    else if (unique.join(",") === "2,3,4,5,14") straightHigh = 5; // wheel A-2-3-4-5
  }
  if (isFlush && straightHigh === 14) return PAYTABLE[0]; // royal
  if (isFlush && straightHigh) return PAYTABLE[1];
  if (groups[0] === 4) return PAYTABLE[2];
  if (groups[0] === 3 && groups[1] === 2) return PAYTABLE[3];
  if (isFlush) return PAYTABLE[4];
  if (straightHigh) return PAYTABLE[5];
  if (groups[0] === 3) return PAYTABLE[6];
  if (groups[0] === 2 && groups[1] === 2) return PAYTABLE[7];
  if (groups[0] === 2) {
    const pairRank = Number(Object.keys(counts).find((r) => counts[r] === 2));
    if (pairRank >= 11) return PAYTABLE[8]; // jacks or better
  }
  return null;
}

function cardButton(card, index) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "vp-card";
  el.classList.toggle("is-red", card.suit === "♥" || card.suit === "♦");
  el.classList.toggle("is-held", held[index]);
  el.setAttribute("aria-pressed", String(held[index]));
  el.setAttribute("aria-label",
    `${rankLabel(card.rank)} of ${SUIT_NAMES[card.suit]}${held[index] ? ", held" : ", not held"}. Click to toggle hold.`);
  for (const spot of ["top", "bottom"]) {
    const corner = document.createElement("span");
    corner.className = `vp-corner ${spot}`;
    corner.setAttribute("aria-hidden", "true");
    corner.innerHTML = `<span>${rankLabel(card.rank)}</span><span>${card.suit}</span>`;
    el.appendChild(corner);
  }
  const pip = document.createElement("span");
  pip.className = "vp-pip";
  pip.setAttribute("aria-hidden", "true");
  pip.textContent = card.suit;
  el.appendChild(pip);
  if (held[index]) {
    const badge = document.createElement("span");
    badge.className = "vp-hold";
    badge.textContent = "HOLD";
    el.appendChild(badge);
  }
  el.addEventListener("click", () => toggleHold(index));
  return el;
}

function render(newIndexes) {
  els.hand.innerHTML = "";
  if (hand.length === 0) {
    for (let i = 0; i < 5; i += 1) {
      const slot = document.createElement("div");
      slot.className = "vp-card is-empty";
      slot.setAttribute("aria-hidden", "true");
      els.hand.appendChild(slot);
    }
  } else {
    hand.forEach((card, i) => {
      const el = cardButton(card, i);
      if (newIndexes && newIndexes.includes(i)) el.classList.add("is-new");
      els.hand.appendChild(el);
    });
  }
  els.credits.textContent = String(credits);
  els.betDisplay.textContent = String(bet);
  els.lastWin.textContent = String(lastWin);
  els.hands.textContent = String(hands);
  els.deal.disabled = phase === "hold";
  els.draw.disabled = phase !== "hold";
  betButtons.forEach((b) => {
    const value = Number(b.dataset.bet);
    b.classList.toggle("is-active", value === bet);
    b.disabled = phase === "hold";
    b.setAttribute("aria-pressed", String(value === bet));
  });
}

function highlightPay(id) {
  payRows.forEach((row) => row.classList.toggle("is-hit", row.dataset.pay === id));
}

function deal() {
  if (phase === "hold") return;
  if (credits <= 0) { showBroke(); return; }
  if (bet > credits) bet = credits;
  credits -= bet;
  saveCredits();
  deck = freshDeck();
  hand = [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
  held = [false, false, false, false, false];
  lastWin = 0;
  phase = "hold";
  els.overlay.hidden = true;
  highlightPay(null);
  sfx("flip");
  render([0, 1, 2, 3, 4]);
  setStatus(`Bet ${bet}. Click cards to hold, then draw.`);
}

function toggleHold(index) {
  if (phase !== "hold") return;
  held[index] = !held[index];
  sfx(held[index] ? "tap" : "move");
  render();
}

function draw() {
  if (phase !== "hold") return;
  const replaced = [];
  hand = hand.map((card, i) => {
    if (held[i]) return card;
    replaced.push(i);
    return deck.pop();
  });
  phase = "done";
  hands += 1;
  sfx("flip");
  const win = evaluate(hand);
  if (win) {
    lastWin = win.mult * bet;
    credits += lastWin;
    highlightPay(win.id);
    sfx(win.mult >= 25 ? "win" : "score");
    setStatus(`${win.name}! You win ${lastWin} credits.`, "good");
  } else {
    lastWin = 0;
    highlightPay(null);
    sfx("error");
    setStatus("No win. Deal again to try another hand.", "alert");
  }
  saveCredits();
  render(replaced);
  if (credits <= 0) window.setTimeout(showBroke, 900);
}

function showBroke() {
  els.overlayKicker.textContent = "Bankroll empty";
  els.overlayTitle.textContent = "Out of credits";
  els.overlayText.textContent = `You played ${hands} hands and ran dry. Restart with a fresh 100 credits?`;
  els.overlayStart.textContent = "Reset to 100";
  els.overlay.hidden = false;
  setStatus("Out of credits — reset to keep playing.", "alert");
}

function resetBankroll() {
  credits = 100;
  bet = 5;
  hands = 0;
  lastWin = 0;
  hand = [];
  held = [false, false, false, false, false];
  phase = "idle";
  saveCredits();
  els.overlay.hidden = true;
  els.overlayStart.textContent = "Play again";
  highlightPay(null);
  render();
  setStatus("Fresh bankroll: 100 credits. Place your bet and deal.");
}

els.deal.addEventListener("click", deal);
els.draw.addEventListener("click", draw);
els.reset.addEventListener("click", () => { sfx("whoosh"); resetBankroll(); });
els.overlayStart.addEventListener("click", () => { sfx("click"); resetBankroll(); });
betButtons.forEach((b) => {
  b.addEventListener("click", () => {
    if (phase === "hold") return;
    bet = Number(b.dataset.bet);
    sfx("click");
    render();
  });
});

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.key >= "1" && event.key <= "5") toggleHold(Number(event.key) - 1);
  if (event.key === "d" || event.key === "D") {
    if (phase === "hold") draw();
    else deal();
  }
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

render();
if (credits <= 0) showBroke();
else setStatus("Place your bet and deal. Jacks or Better pays even money.");