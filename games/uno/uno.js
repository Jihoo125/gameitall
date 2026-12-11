/* Color Clash — UNO-style duel against a greedy CPU. */
const RECORD_KEY = "gameitall-uno-record";

const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

const COLORS = ["red", "yellow", "green", "blue"];
const COLOR_HEX = { red: "#dc2626", yellow: "#f59e0b", green: "#16a34a", blue: "#2563eb" };
const KIND_LABEL = { skip: "Skip", reverse: "Reverse", draw2: "Draw Two", wild: "Wild", wild4: "Wild Draw Four" };
const KIND_GLYPH = { skip: "⊘", reverse: "⇄", draw2: "+2", wild: "W", wild4: "+4" };

const els = {
  status: document.querySelector("[data-status]"),
  youCount: document.querySelector("[data-you-count]"),
  cpuCount: document.querySelector("[data-cpu-count]"),
  wins: document.querySelector("[data-wins]"),
  losses: document.querySelector("[data-losses]"),
  cpuHand: document.querySelector("[data-cpu-hand]"),
  hand: document.querySelector("[data-hand]"),
  deckPile: document.querySelector("[data-deck-pile]"),
  deckCount: document.querySelector("[data-deck-count]"),
  discard: document.querySelector("[data-discard]"),
  colorDot: document.querySelector("[data-color-dot]"),
  colorName: document.querySelector("[data-color-name]"),
  picker: document.querySelector("[data-picker]"),
  pass: document.querySelector("[data-pass]"),
  youUno: document.querySelector("[data-you-uno]"),
  cpuUno: document.querySelector("[data-cpu-uno]"),
  reset: document.querySelector("[data-reset]"),
  overlay: document.querySelector("[data-overlay]"),
  overlayKicker: document.querySelector("[data-overlay-kicker]"),
  overlayTitle: document.querySelector("[data-overlay-title]"),
  overlayText: document.querySelector("[data-overlay-text]"),
  overlayStart: document.querySelector("[data-overlay-start]"),
};
const pickButtons = Array.from(document.querySelectorAll("[data-pick-color]"));

let deck = [];
let discard = [];
let hands = { player: [], cpu: [] };
let currentColor = "red";
let turn = "player";
let awaitingColor = false;
let pendingWild = null;
let drewCard = null;
let over = false;
let gameId = 0;
let cpuTimer = null;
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

function buildDeck() {
  const d = [];
  let id = 0;
  for (const color of COLORS) {
    d.push({ id: id += 1, color, kind: "number", value: 0 });
    for (let value = 1; value <= 9; value += 1) {
      d.push({ id: id += 1, color, kind: "number", value });
      d.push({ id: id += 1, color, kind: "number", value });
    }
    for (const kind of ["skip", "reverse", "draw2"]) {
      d.push({ id: id += 1, color, kind });
      d.push({ id: id += 1, color, kind });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    d.push({ id: id += 1, color: "wild", kind: "wild" });
    d.push({ id: id += 1, color: "wild", kind: "wild4" });
  }
  for (let i = d.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function cardName(card) {
  const color = card.color === "wild" ? "" : card.color[0].toUpperCase() + card.color.slice(1) + " ";
  return card.kind === "number" ? `${color}${card.value}` : `${color}${KIND_LABEL[card.kind]}`.trim();
}

function topCard() {
  return discard[discard.length - 1];
}

function canPlay(card) {
  const top = topCard();
  if (card.color === "wild") return true;
  if (card.color === currentColor) return true;
  if (card.kind === "number" && top.kind === "number" && card.value === top.value) return true;
  return card.kind !== "number" && card.kind === top.kind;
}

function playableIn(hand) {
  return hand.filter((card) => canPlay(card));
}

function drawOne() {
  if (deck.length === 0) {
    const top = discard.pop();
    deck = discard;
    discard = [top];
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  return deck.pop() || null;
}

function drawCards(who, count) {
  for (let i = 0; i < count; i += 1) {
    const card = drawOne();
    if (!card) break;
    hands[who].push(card);
  }
}

function cardEl(card, asButton) {
  const el = document.createElement(asButton ? "button" : "div");
  if (asButton) el.type = "button";
  el.className = `uno-card ${card.color === "wild" ? "uno-wild" : `uno-${card.color}`}`;
  const glyph = card.kind === "number" ? String(card.value) : KIND_GLYPH[card.kind];
  el.innerHTML =
    `<span class="uno-corner" aria-hidden="true">${glyph}</span>` +
    `<span class="uno-glyph" aria-hidden="true">${glyph}</span>` +
    `<span class="uno-corner bottom" aria-hidden="true">${glyph}</span>`;
  el.setAttribute("aria-label", cardName(card));
  return el;
}

function render() {
  els.cpuHand.innerHTML = "";
  const shown = Math.min(hands.cpu.length, 12);
  for (let i = 0; i < shown; i += 1) {
    const back = document.createElement("div");
    back.className = "uno-card uno-back";
    back.setAttribute("aria-hidden", "true");
    els.cpuHand.appendChild(back);
  }
  els.cpuHand.setAttribute("aria-label", `CPU has ${hands.cpu.length} cards`);

  els.discard.innerHTML = "";
  els.discard.appendChild(cardEl(topCard(), false));
  els.colorDot.style.background = COLOR_HEX[currentColor];
  els.colorName.textContent = currentColor[0].toUpperCase() + currentColor.slice(1);
  els.deckCount.textContent = String(deck.length);

  els.hand.innerHTML = "";
  const myTurn = turn === "player" && !over && !awaitingColor;
  const noPlayable = playableIn(hands.player).length === 0;
  hands.player.forEach((card) => {
    const el = cardEl(card, true);
    const playable = myTurn && (drewCard ? card.id === drewCard.id : canPlay(card));
    el.classList.toggle("is-playable", playable);
    el.disabled = !playable;
    el.setAttribute("aria-label", `${cardName(card)}${playable ? ", playable" : ""}`);
    el.addEventListener("click", () => playerPlay(card));
    els.hand.appendChild(el);
  });

  els.deckPile.disabled = !myTurn || Boolean(drewCard) || !noPlayable;
  els.pass.hidden = !(myTurn && drewCard);
  els.picker.hidden = !awaitingColor;
  els.youUno.hidden = hands.player.length !== 1;
  els.cpuUno.hidden = hands.cpu.length !== 1;
  els.youCount.textContent = String(hands.player.length);
  els.cpuCount.textContent = String(hands.cpu.length);
  els.wins.textContent = String(record.wins);
  els.losses.textContent = String(record.losses);
}

function playerPlay(card) {
  if (turn !== "player" || over || awaitingColor) return;
  if (drewCard && card.id !== drewCard.id) return;
  if (!canPlay(card)) return;
  hands.player = hands.player.filter((c) => c.id !== card.id);
  discard.push(card);
  drewCard = null;
  sfx("flip");
  if (hands.player.length === 0) { finish("player"); return; }
  if (card.color === "wild") {
    awaitingColor = true;
    pendingWild = card;
    render();
    setStatus("Wild played — choose the next color.");
    return;
  }
  currentColor = card.color;
  resolveEffect(card, "player");
}

function pickColor(color) {
  if (!awaitingColor) return;
  awaitingColor = false;
  currentColor = color;
  sfx("click");
  const card = pendingWild;
  pendingWild = null;
  resolveEffect(card, "player");
}

function resolveEffect(card, who) {
  const opp = who === "player" ? "cpu" : "player";
  const oppName = opp === "player" ? "You" : "CPU";
  let again = false;
  let note = "";
  if (card.kind === "skip" || card.kind === "reverse") {
    again = true;
    note = `${oppName} skipped${opp === "player" ? " — CPU goes again" : " — go again"}!`;
  } else if (card.kind === "draw2") {
    drawCards(opp, 2);
    again = true;
    note = `${oppName} draw${opp === "player" ? "" : "s"} 2 and lose${opp === "player" ? "" : "s"} the turn.`;
  } else if (card.kind === "wild4") {
    drawCards(opp, 4);
    again = true;
    note = `${oppName} draw${opp === "player" ? "" : "s"} 4 and lose${opp === "player" ? "" : "s"} the turn.`;
  }
  render();
  if (who === "player") {
    if (again) {
      sfx("hit");
      setStatus(note, "good");
    } else {
      startCpuTurn();
    }
  } else if (again) {
    sfx("hit");
    setStatus(note, "alert");
    scheduleCpu(900);
  } else {
    startPlayerTurn();
  }
}

function playerDraw() {
  if (turn !== "player" || over || awaitingColor || drewCard) return;
  if (playableIn(hands.player).length > 0) {
    sfx("error");
    setStatus("You have a playable card — play it first.", "alert");
    return;
  }
  const card = drawOne();
  if (!card) { startCpuTurn(); return; }
  hands.player.push(card);
  sfx("flip");
  if (canPlay(card)) {
    drewCard = card;
    render();
    setStatus(`You drew ${cardName(card)} — play it or pass.`, "good");
  } else {
    render();
    setStatus(`Drew ${cardName(card)} — not playable. CPU's turn.`);
    startCpuTurn(900);
  }
}

function passTurn() {
  if (turn !== "player" || !drewCard || over) return;
  drewCard = null;
  sfx("click");
  startCpuTurn();
}

function startPlayerTurn() {
  turn = "player";
  drewCard = null;
  render();
  if (playableIn(hands.player).length === 0) setStatus("Your turn — no match, draw from the deck.");
  else setStatus("Your turn — play a highlighted card.");
}

function startCpuTurn(delay = 800) {
  turn = "cpu";
  render();
  setStatus("CPU is thinking…");
  scheduleCpu(delay);
}

function scheduleCpu(delay) {
  if (cpuTimer) window.clearTimeout(cpuTimer);
  const id = gameId;
  cpuTimer = window.setTimeout(() => {
    cpuTimer = null;
    if (id === gameId) cpuStep();
  }, delay);
}

function cpuScore(card) {
  const playerLow = hands.player.length <= 3;
  let score;
  if (card.kind === "wild4") score = playerLow ? 100 : 15;
  else if (card.kind === "draw2") score = playerLow ? 90 : 45;
  else if (card.kind === "skip" || card.kind === "reverse") score = playerLow ? 80 : 40;
  else if (card.kind === "wild") score = playerLow ? 55 : 8;
  else score = 50 + card.value;
  if (card.color !== "wild") {
    score += hands.cpu.filter((c) => c.color === card.color).length * 2;
  }
  return score + Math.random();
}

function bestCpuColor() {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  hands.cpu.forEach((c) => { if (c.color !== "wild") counts[c.color] += 1; });
  let best = COLORS[Math.floor(Math.random() * 4)];
  COLORS.forEach((c) => { if (counts[c] > counts[best]) best = c; });
  return best;
}

function cpuStep() {
  if (over || turn !== "cpu") return;
  let options = playableIn(hands.cpu);
  if (options.length === 0) {
    const card = drawOne();
    if (card) {
      hands.cpu.push(card);
      sfx("flip");
      if (canPlay(card)) options = [card];
    }
    if (options.length === 0) {
      render();
      setStatus("CPU drew a card and passed.");
      startPlayerTurn();
      return;
    }
  }
  const scoreMap = new Map();
  const card = options.reduce((a, b) => {
    if (!scoreMap.has(a.id)) scoreMap.set(a.id, cpuScore(a));
    if (!scoreMap.has(b.id)) scoreMap.set(b.id, cpuScore(b));
    return scoreMap.get(b.id) > scoreMap.get(a.id) ? b : a;
  });
  hands.cpu = hands.cpu.filter((c) => c.id !== card.id);
  discard.push(card);
  sfx("flip");
  if (hands.cpu.length === 0) { finish("cpu"); return; }
  currentColor = card.color === "wild" ? bestCpuColor() : card.color;
  render();
  setStatus(`CPU played ${cardName(card)}${card.color === "wild" ? ` and chose ${currentColor}` : ""}.`);
  resolveEffect(card, "cpu");
}

function finish(winner) {
  over = true;
  if (cpuTimer) window.clearTimeout(cpuTimer);
  cpuTimer = null;
  if (winner === "player") record.wins += 1;
  else record.losses += 1;
  saveRecord();
  render();
  sfx(winner === "player" ? "win" : "lose");
  els.overlayKicker.textContent = winner === "player" ? "Hand emptied" : "CPU emptied its hand";
  els.overlayTitle.textContent = winner === "player" ? "You win!" : "CPU wins";
  els.overlayText.textContent = winner === "player"
    ? `You shed every card. Record: ${record.wins} wins, ${record.losses} losses.`
    : `The CPU went out first. Record: ${record.wins} wins, ${record.losses} losses.`;
  els.overlay.hidden = false;
  setStatus(winner === "player" ? "You went out — victory!" : "CPU went out first.", winner === "player" ? "good" : "alert");
}

function newGame() {
  gameId += 1;
  if (cpuTimer) window.clearTimeout(cpuTimer);
  cpuTimer = null;
  deck = buildDeck();
  hands = { player: [], cpu: [] };
  drawCards("player", 7);
  drawCards("cpu", 7);
  let start = deck.pop();
  while (start.kind !== "number") {
    deck.unshift(start);
    start = deck.pop();
  }
  discard = [start];
  currentColor = start.color;
  turn = "player";
  awaitingColor = false;
  pendingWild = null;
  drewCard = null;
  over = false;
  els.overlay.hidden = true;
  render();
  setStatus(`Opening card: ${cardName(start)}. Your turn — match color or number.`);
}

els.deckPile.addEventListener("click", playerDraw);
els.pass.addEventListener("click", passTurn);
pickButtons.forEach((b) => b.addEventListener("click", () => pickColor(b.dataset.pickColor)));
els.reset.addEventListener("click", () => { sfx("whoosh"); newGame(); });
els.overlayStart.addEventListener("click", () => { sfx("whoosh"); newGame(); });

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

newGame();