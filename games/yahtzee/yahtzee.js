/* Yahtzee Lite — 5 dice, 3 rolls, 10 turns, 10 categories. */
const BEST_KEY = "gameitall-yahtzee-best";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const DICE_GLYPHS = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const TURNS = 10;

const sumAll = (dice) => dice.reduce((a, b) => a + b, 0);
const countsOf = (dice) => {
  const counts = {};
  dice.forEach((d) => { counts[d] = (counts[d] || 0) + 1; });
  return counts;
};
const hasRun = (dice, length) => {
  const unique = [...new Set(dice)].sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < unique.length; i += 1) {
    run = unique[i] === unique[i - 1] + 1 ? run + 1 : 1;
    if (run >= length) return true;
  }
  return length <= 1;
};
const upperScore = (face) => (dice) => dice.filter((d) => d === face).reduce((a, b) => a + b, 0);

const CATEGORIES = [
  { id: "ones", name: "Ones", desc: "Sum of all 1s", score: upperScore(1) },
  { id: "twos", name: "Twos", desc: "Sum of all 2s", score: upperScore(2) },
  { id: "threes", name: "Threes", desc: "Sum of all 3s", score: upperScore(3) },
  { id: "fours", name: "Fours", desc: "Sum of all 4s", score: upperScore(4) },
  { id: "fives", name: "Fives", desc: "Sum of all 5s", score: upperScore(5) },
  { id: "sixes", name: "Sixes", desc: "Sum of all 6s", score: upperScore(6) },
  { id: "three", name: "Three of a Kind", desc: "Sum of all dice if 3+ match", score: (d) => (Math.max(...Object.values(countsOf(d))) >= 3 ? sumAll(d) : 0) },
  { id: "four", name: "Four of a Kind", desc: "Sum of all dice if 4+ match", score: (d) => (Math.max(...Object.values(countsOf(d))) >= 4 ? sumAll(d) : 0) },
  { id: "full", name: "Full House", desc: "Three + two · 25 pts", score: (d) => { const g = Object.values(countsOf(d)).sort(); return g.length === 2 && g[0] === 2 && g[1] === 3 ? 25 : 0; } },
  { id: "small", name: "Small Straight", desc: "Four in a row · 30 pts", score: (d) => (hasRun(d, 4) ? 30 : 0) },
  { id: "large", name: "Large Straight", desc: "Five in a row · 40 pts", score: (d) => (hasRun(d, 5) ? 40 : 0) },
  { id: "yahtzee", name: "Yahtzee", desc: "Five of a kind · 50 pts", score: (d) => (d.every((v) => v === d[0]) ? 50 : 0) },
  { id: "chance", name: "Chance", desc: "Sum of all dice", score: sumAll },
];
/* 13 categories defined, but a game uses exactly 10 turns — player picks any 10. */

const els = {
  status: document.querySelector("[data-status]"),
  turn: document.querySelector("[data-turn]"),
  rolls: document.querySelector("[data-rolls]"),
  total: document.querySelector("[data-total]"),
  best: document.querySelector("[data-best]"),
  dice: document.querySelector("[data-dice]"),
  roll: document.querySelector("[data-roll]"),
  scorecard: document.querySelector("[data-scorecard]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};

let dice = [0, 0, 0, 0, 0];
let held = [false, false, false, false, false];
let rollsUsed = 0;
let turn = 1;
let scores = {};
let over = false;
let dieEls = [];
let rowEls = {};
let totalEl = null;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  try { return Number(localStorage.getItem(BEST_KEY) || "0"); } catch { return 0; }
}

function totalScore() {
  return Object.values(scores).reduce((a, b) => a + b, 0);
}

function buildDice() {
  els.dice.innerHTML = "";
  dieEls = [];
  for (let i = 0; i < 5; i += 1) {
    const die = document.createElement("button");
    die.type = "button";
    die.className = "yz-die";
    die.addEventListener("click", () => toggleHold(i));
    els.dice.appendChild(die);
    dieEls.push(die);
  }
}

function buildScorecard() {
  els.scorecard.innerHTML = "";
  rowEls = {};
  CATEGORIES.forEach((cat) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "yz-row";
    row.innerHTML = `<span>${cat.name}<small>${cat.desc}</small></span><span class="yz-value">—</span>`;
    row.addEventListener("click", () => scoreCategory(cat.id));
    els.scorecard.appendChild(row);
    rowEls[cat.id] = row;
  });
  const totalRow = document.createElement("div");
  totalRow.className = "yz-total-row";
  totalRow.innerHTML = `<span>Total</span><span class="yz-value" data-total-row>0</span>`;
  els.scorecard.appendChild(totalRow);
  totalEl = totalRow.querySelector("[data-total-row]");
}

function render() {
  dice.forEach((value, i) => {
    const el = dieEls[i];
    el.textContent = value ? DICE_GLYPHS[value - 1] : "·";
    el.classList.toggle("is-held", held[i]);
    el.disabled = over || rollsUsed === 0 || rollsUsed >= 3;
    el.setAttribute("aria-pressed", String(held[i]));
    el.setAttribute("aria-label", value
      ? `Die ${i + 1}: ${value}${held[i] ? ", held" : ""}. Click to ${held[i] ? "release" : "hold"}.`
      : `Die ${i + 1}: not rolled yet.`);
    const tag = el.querySelector(".yz-hold-tag");
    if (held[i] && !tag) {
      const badge = document.createElement("span");
      badge.className = "yz-hold-tag";
      badge.textContent = "HOLD";
      el.appendChild(badge);
    } else if (!held[i] && tag) {
      tag.remove();
    }
  });
  els.roll.disabled = over || rollsUsed >= 3;
  els.roll.textContent = rollsUsed === 0 ? "Roll" : `Roll (${3 - rollsUsed} left)`;
  els.turn.textContent = `${Math.min(turn, TURNS)} / ${TURNS}`;
  els.rolls.textContent = String(3 - rollsUsed);
  els.total.textContent = String(totalScore());
  els.best.textContent = loadBest() > 0 ? String(loadBest()) : "—";
  totalEl.textContent = String(totalScore());

  CATEGORIES.forEach((cat) => {
    const row = rowEls[cat.id];
    const valueEl = row.querySelector(".yz-value");
    const used = Object.prototype.hasOwnProperty.call(scores, cat.id);
    row.classList.toggle("is-used", used);
    row.classList.toggle("is-zero", used && scores[cat.id] === 0);
    row.classList.toggle("is-available", !used && rollsUsed > 0 && !over);
    row.disabled = used || rollsUsed === 0 || over;
    if (used) {
      valueEl.textContent = String(scores[cat.id]);
      row.setAttribute("aria-label", `${cat.name}: scored ${scores[cat.id]} points.`);
    } else if (rollsUsed > 0 && !over) {
      const preview = cat.score(dice);
      valueEl.textContent = String(preview);
      row.setAttribute("aria-label", `${cat.name}: would score ${preview} points. Click to take it.`);
    } else {
      valueEl.textContent = "—";
      row.setAttribute("aria-label", `${cat.name}: roll first to score here.`);
    }
  });
}

function roll() {
  if (over || rollsUsed >= 3) return;
  dice = dice.map((value, i) => (held[i] ? value : 1 + Math.floor(Math.random() * 6)));
  rollsUsed += 1;
  sfx("whoosh");
  dieEls.forEach((el, i) => {
    if (!held[i]) {
      el.classList.remove("is-rolling");
      void el.offsetWidth;
      el.classList.add("is-rolling");
    }
  });
  render();
  if (rollsUsed >= 3) setStatus("Last roll done — pick a scoring category.", "alert");
  else setStatus("Hold dice you like, roll again, or take a category now.");
}

function toggleHold(index) {
  if (over || rollsUsed === 0 || rollsUsed >= 3) return;
  held[index] = !held[index];
  sfx(held[index] ? "tap" : "move");
  render();
}

function scoreCategory(id) {
  if (over || rollsUsed === 0 || Object.prototype.hasOwnProperty.call(scores, id)) return;
  const cat = CATEGORIES.find((c) => c.id === id);
  const value = cat.score(dice);
  scores[id] = value;
  sfx(value > 0 ? "score" : "error");
  if (value >= 40) sfx("win");
  turn += 1;
  if (turn > TURNS) {
    finish();
    return;
  }
  rollsUsed = 0;
  held = [false, false, false, false, false];
  render();
  setStatus(`${cat.name} scored ${value}. Turn ${turn}: roll the dice.`, value > 0 ? "good" : "alert");
}

function finish() {
  over = true;
  const total = totalScore();
  const best = loadBest();
  const isNewBest = total > best;
  if (isNewBest) {
    try { localStorage.setItem(BEST_KEY, String(total)); } catch { /* storage unavailable */ }
  }
  render();
  sfx(isNewBest ? "win" : "score");
  els.overlayKicker.textContent = "All ten turns played";
  els.overlayTitle.textContent = `Final score: ${total}`;
  els.overlayText.textContent = isNewBest
    ? `A new personal best! Previous best was ${best}.`
    : `Best total so far: ${Math.max(best, total)}. Can you beat it?`;
  els.overlay.hidden = false;
  setStatus(`Game complete — ${total} points.`, "good");
}

function newGame() {
  dice = [0, 0, 0, 0, 0];
  held = [false, false, false, false, false];
  rollsUsed = 0;
  turn = 1;
  scores = {};
  over = false;
  els.overlay.hidden = true;
  render();
  setStatus("Turn 1: roll the dice to begin.");
}

els.roll.addEventListener("click", roll);
els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.key === "r" || event.key === "R") roll();
  if (event.key >= "1" && event.key <= "5") toggleHold(Number(event.key) - 1);
});

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

buildDice();
buildScorecard();
newGame();