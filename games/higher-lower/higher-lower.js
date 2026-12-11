/* Higher or Lower — guess the next card, build a streak. */
const BEST_KEY = "gameitall-higher-lower-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const SUITS = ["♠", "♥", "♦", "♣"];
const SUIT_NAMES = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
const RANK_LABEL = { 11: "J", 12: "Q", 13: "K", 14: "A" };

const els = {
  status: document.querySelector("[data-status]"),
  streak: document.querySelector("[data-streak]"),
  score: document.querySelector("[data-score]"),
  best: document.querySelector("[data-best]"),
  deck: document.querySelector("[data-deck]"),
  current: document.querySelector("[data-current]"),
  next: document.querySelector("[data-next]"),
  higher: document.querySelector("[data-higher]"),
  lower: document.querySelector("[data-lower]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

let deck = [];
let current = null;
let streak = 0;
let score = 0;
let busy = false;
let over = false;
let revealTimer = null;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || "0");
  } catch {
    return 0;
  }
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
    for (let rank = 2; rank <= 14; rank += 1) d.push({ rank, suit });
  }
  for (let i = d.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function drawCard() {
  if (deck.length === 0) {
    deck = freshDeck();
    setStatus("Deck exhausted — reshuffling a fresh 52.");
  }
  return deck.pop();
}

function renderCard(el, card) {
  el.innerHTML = "";
  el.classList.remove("is-back");
  el.classList.toggle("is-red", card.suit === "♥" || card.suit === "♦");
  const label = `${rankLabel(card.rank)}${card.suit}`;
  for (const spot of ["top", "bottom"]) {
    const corner = document.createElement("span");
    corner.className = `hl-corner ${spot}`;
    corner.setAttribute("aria-hidden", "true");
    corner.innerHTML = `<span>${rankLabel(card.rank)}</span><span>${card.suit}</span>`;
    el.appendChild(corner);
  }
  const pip = document.createElement("span");
  pip.className = "hl-pip";
  pip.setAttribute("aria-hidden", "true");
  pip.textContent = card.suit;
  el.appendChild(pip);
  el.setAttribute("aria-label", `${rankLabel(card.rank)} of ${SUIT_NAMES[card.suit]}`);
  el.classList.remove("is-pop");
  void el.offsetWidth;
  el.classList.add("is-pop");
  return label;
}

function renderBack(el) {
  el.innerHTML = "";
  el.classList.remove("is-red", "is-pop");
  el.classList.add("is-back");
  el.setAttribute("aria-label", "Face-down next card");
}

function updateHud() {
  els.streak.textContent = String(streak);
  els.score.textContent = String(score);
  els.best.textContent = String(loadBest());
  els.deck.textContent = String(deck.length);
  els.higher.disabled = busy || over;
  els.lower.disabled = busy || over;
}

function newGame() {
  if (revealTimer) window.clearTimeout(revealTimer);
  revealTimer = null;
  deck = freshDeck();
  streak = 0;
  score = 0;
  busy = false;
  over = false;
  current = drawCard();
  renderCard(els.current, current);
  renderBack(els.next);
  els.overlay.hidden = true;
  updateHud();
  setStatus(`Current card: ${rankLabel(current.rank)}${current.suit}. Higher or lower?`);
}

function guess(direction) {
  if (busy || over) return;
  busy = true;
  sfx("click");
  const next = drawCard();
  renderCard(els.next, next);
  sfx("flip");
  updateHud();

  revealTimer = window.setTimeout(() => {
    revealTimer = null;
    const diff = next.rank - current.rank;
    if (diff === 0) {
      sfx("tap");
      setStatus(`Tie — both ${rankLabel(next.rank)}. Push, streak stays at ${streak}.`);
    } else if ((direction === "higher" && diff > 0) || (direction === "lower" && diff < 0)) {
      streak += 1;
      score += streak;
      sfx(streak >= 5 ? "score" : "match");
      const best = loadBest();
      if (streak > best) saveBest(streak);
      setStatus(`Correct! ${rankLabel(next.rank)}${next.suit} — streak ${streak}, +${streak} points.`, "good");
    } else {
      gameOver(next, direction);
      return;
    }
    current = next;
    renderCard(els.current, current);
    renderBack(els.next);
    busy = false;
    updateHud();
  }, 700);
}

function gameOver(next, direction) {
  over = true;
  busy = false;
  sfx("lose");
  const best = loadBest();
  const isNewBest = streak > best;
  if (isNewBest) saveBest(streak);
  const wanted = direction === "higher" ? "higher" : "lower";
  els.overlayKicker.textContent = "Streak broken";
  els.overlayTitle.textContent = "Game over";
  els.overlayText.textContent =
    `You called ${wanted}, but ${rankLabel(next.rank)}${next.suit} followed ${rankLabel(current.rank)}${current.suit}. ` +
    `Final streak: ${streak} · Score: ${score} · Best streak: ${Math.max(best, streak)}` +
    (isNewBest ? " — a new best!" : ".");
  els.overlay.hidden = false;
  setStatus(`Wrong — the run ends at streak ${streak}.`, "alert");
  updateHud();
}

els.higher.addEventListener("click", () => guess("higher"));
els.lower.addEventListener("click", () => guess("lower"));
els.reset.addEventListener("click", () => { sfx("whoosh"); newGame(); });
els.overlayStart.addEventListener("click", () => { sfx("whoosh"); newGame(); });

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === "h") guess("higher");
  if (key === "l") guess("lower");
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

newGame();