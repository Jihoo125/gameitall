/* Codebreaker — classic Mastermind: crack a 4-peg code from 6 colors. */
(function () {
  "use strict";

  const COLORS = 6;
  const SLOTS = 4;
  const MAX_TRIES = 10;
  const BEST_KEY = "gameitall-mastermind-best";
  const RECORD_KEY = "gameitall-mastermind-record";
  const COLOR_NAMES = ["emerald", "red", "blue", "amber", "purple", "cyan"];

  const sfx = (n) => { if (window.GameSfx) window.GameSfx.play(n); };

  const els = {
    secret: document.querySelector("[data-secret]"),
    history: document.querySelector("[data-history]"),
    picker: document.querySelector("[data-picker]"),
    slots: document.querySelector("[data-slots]"),
    submit: document.querySelector("[data-submit]"),
    clear: document.querySelector("[data-clear]"),
    attempt: document.querySelector("[data-attempt]"),
    best: document.querySelector("[data-best]"),
    record: document.querySelector("[data-record]"),
    status: document.querySelector("[data-status]"),
    overlay: document.querySelector("[data-overlay]"),
    overlayKicker: document.querySelector("[data-overlay-kicker]"),
    overlayTitle: document.querySelector("[data-overlay-title]"),
    overlayText: document.querySelector("[data-overlay-text]"),
    overlayStart: document.querySelector("[data-overlay-start]"),
    reset: document.querySelector("[data-reset]"),
  };

  let secret = [];
  let guess = [];
  let tries = 0;
  let over = false;
  let record = { wins: 0, losses: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(RECORD_KEY) || "null");
    if (saved && typeof saved.wins === "number") record = saved;
  } catch { /* ignore */ }

  function setStatus(text, tone) {
    els.status.textContent = text;
    els.status.classList.toggle("is-good", tone === "good");
    els.status.classList.toggle("is-alert", tone === "alert");
  }

  function saveRecord() {
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* ignore */ }
  }

  function loadBest() {
    let raw = null;
    try { raw = localStorage.getItem(BEST_KEY); } catch { /* ignore */ }
    els.best.textContent = raw ? `${raw} guesses` : "—";
  }

  function updateHud() {
    els.attempt.textContent = `${tries} / ${MAX_TRIES}`;
    els.record.textContent = `${record.wins}W – ${record.losses}L`;
  }

  function pegEl(color) {
    const peg = document.createElement("span");
    peg.className = `mm-peg mm-c${color}`;
    return peg;
  }

  function buildPicker() {
    els.picker.innerHTML = "";
    for (let c = 0; c < COLORS; c += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mm-color mm-c${c}`;
      btn.dataset.key = String(c + 1);
      btn.setAttribute("aria-label", `Add ${COLOR_NAMES[c]} peg (key ${c + 1})`);
      btn.addEventListener("click", () => addColor(c));
      els.picker.appendChild(btn);
    }
  }

  const slotEls = [];
  function buildSlots() {
    els.slots.innerHTML = "";
    slotEls.length = 0;
    for (let i = 0; i < SLOTS; i += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mm-slot";
      btn.addEventListener("click", () => removeAt(i));
      els.slots.appendChild(btn);
      slotEls.push(btn);
    }
  }

  function renderSlots() {
    slotEls.forEach((btn, i) => {
      btn.innerHTML = "";
      const filled = i < guess.length;
      btn.classList.toggle("is-filled", filled);
      if (filled) {
        btn.appendChild(pegEl(guess[i]));
        btn.setAttribute("aria-label", `Slot ${i + 1}: ${COLOR_NAMES[guess[i]]}. Click to remove.`);
      } else {
        btn.setAttribute("aria-label", `Slot ${i + 1}: empty`);
      }
    });
    els.submit.disabled = over || guess.length !== SLOTS;
    els.clear.disabled = over || guess.length === 0;
  }

  function renderSecret(reveal) {
    els.secret.innerHTML = "";
    for (let i = 0; i < SLOTS; i += 1) {
      const cell = document.createElement("div");
      if (reveal) {
        cell.className = "mm-secret-peg";
        cell.style.borderStyle = "solid";
        cell.style.padding = "5px";
        cell.appendChild(pegEl(secret[i]));
        cell.setAttribute("aria-label", `Secret peg ${i + 1}: ${COLOR_NAMES[secret[i]]}`);
      } else {
        cell.className = "mm-secret-peg";
        cell.textContent = "?";
        cell.setAttribute("aria-label", `Secret peg ${i + 1}: hidden`);
      }
      els.secret.appendChild(cell);
    }
  }

  /* Black pegs: exact matches. White pegs: color matches minus exacts. */
  function scoreGuess(code, attempt) {
    let black = 0;
    const codeLeft = [];
    const guessLeft = [];
    for (let i = 0; i < SLOTS; i += 1) {
      if (attempt[i] === code[i]) black += 1;
      else { codeLeft.push(code[i]); guessLeft.push(attempt[i]); }
    }
    let white = 0;
    const pool = codeLeft.slice();
    for (const g of guessLeft) {
      const at = pool.indexOf(g);
      if (at >= 0) { white += 1; pool.splice(at, 1); }
    }
    return { black, white };
  }

  function addHistoryRow(attempt, result) {
    const row = document.createElement("div");
    row.className = "mm-row";
    const num = document.createElement("span");
    num.className = "mm-row-num";
    num.textContent = String(tries);
    const pegs = document.createElement("div");
    pegs.className = "mm-row-pegs";
    attempt.forEach((c) => pegs.appendChild(pegEl(c)));
    const fb = document.createElement("div");
    fb.className = "mm-feedback";
    fb.setAttribute("aria-label", `${result.black} black pegs, ${result.white} white pegs`);
    for (let i = 0; i < SLOTS; i += 1) {
      const key = document.createElement("span");
      key.className = "mm-key";
      if (i < result.black) key.classList.add("is-black");
      else if (i < result.black + result.white) key.classList.add("is-white");
      fb.appendChild(key);
    }
    row.append(num, pegs, fb);
    els.history.appendChild(row);
    els.history.scrollTop = els.history.scrollHeight;
  }

  function addColor(c) {
    if (over || guess.length >= SLOTS) return;
    guess.push(c);
    sfx("tap");
    renderSlots();
  }

  function removeLast() {
    if (over || guess.length === 0) return;
    guess.pop();
    sfx("move");
    renderSlots();
  }

  function removeAt(i) {
    if (over || i >= guess.length) return;
    guess.splice(i, 1);
    sfx("move");
    renderSlots();
  }

  function clearGuess() {
    if (over) return;
    guess = [];
    sfx("click");
    renderSlots();
  }

  function endGame(won) {
    over = true;
    renderSecret(true);
    renderSlots();
    if (won) {
      record.wins += 1;
      sfx("win");
      let best = Infinity;
      try { best = Number(localStorage.getItem(BEST_KEY)) || Infinity; } catch { /* ignore */ }
      let extra = "";
      if (tries < best) {
        try { localStorage.setItem(BEST_KEY, String(tries)); } catch { /* ignore */ }
        loadBest();
        extra = " A new best!";
      }
      setStatus(`Code cracked in ${tries} guesses!`, "good");
      els.overlayKicker.textContent = "Code cracked";
      els.overlayTitle.textContent = "You win!";
      els.overlayText.textContent = `You broke the code in ${tries} of ${MAX_TRIES} guesses.${extra}`;
    } else {
      record.losses += 1;
      sfx("lose");
      setStatus("Out of attempts — the code is revealed.", "alert");
      els.overlayKicker.textContent = "Code unbroken";
      els.overlayTitle.textContent = "Out of guesses";
      els.overlayText.textContent = "The secret code is shown above the history. Study the clues and try again.";
    }
    saveRecord();
    updateHud();
    window.setTimeout(() => { if (over) els.overlay.hidden = false; }, 700);
  }

  function submitGuess() {
    if (over) return;
    if (guess.length !== SLOTS) {
      sfx("error");
      setStatus("Fill all four slots before submitting.", "alert");
      return;
    }
    tries += 1;
    const result = scoreGuess(secret, guess);
    addHistoryRow(guess, result);
    guess = [];
    updateHud();
    renderSlots();
    if (result.black === SLOTS) { endGame(true); return; }
    if (tries >= MAX_TRIES) { endGame(false); return; }
    sfx(result.black > 0 ? "hit" : "flip");
    setStatus(`${result.black} black, ${result.white} white. ${MAX_TRIES - tries} guesses left.`, result.black > 0 ? "good" : "");
  }

  function newGame() {
    secret = Array.from({ length: SLOTS }, () => Math.floor(Math.random() * COLORS));
    guess = [];
    tries = 0;
    over = false;
    els.history.innerHTML = "";
    els.overlay.hidden = true;
    renderSecret(false);
    renderSlots();
    updateHud();
    setStatus("A new 4-peg code is hidden. Build your first guess.");
  }

  els.submit.addEventListener("click", submitGuess);
  els.clear.addEventListener("click", clearGuess);
  els.reset.addEventListener("click", () => { sfx("click"); newGame(); });
  els.overlayStart.addEventListener("click", () => { sfx("click"); newGame(); });

  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

  window.addEventListener("keydown", (event) => {
    if (over) return;
    const n = Number(event.key);
    if (n >= 1 && n <= COLORS) { addColor(n - 1); return; }
    if (event.key === "Backspace") { event.preventDefault(); removeLast(); return; }
    if (event.key === "Enter" && guess.length === SLOTS) {
      /* Let a focused button handle its own Enter click. */
      if (event.target && event.target.tagName === "BUTTON") return;
      event.preventDefault();
      submitGuess();
    }
  });

  buildPicker();
  buildSlots();
  loadBest();
  newGame();
})();