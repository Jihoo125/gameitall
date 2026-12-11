/* Twenty One — blackjack vs the dealer, 10 chips a hand. */
(function () {
  "use strict";
  const dealerEl = document.querySelector("[data-dealer]");
  const playerEl = document.querySelector("[data-player]");
  const dealerTotalEl = document.querySelector("[data-dealer-total]");
  const playerTotalEl = document.querySelector("[data-player-total]");
  const hitButton = document.querySelector("[data-hit]");
  const standButton = document.querySelector("[data-stand]");
  const newButton = document.querySelector("[data-new]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const chipsEl = document.querySelector("[data-chips]");
  const winsEl = document.querySelector("[data-wins]");
  const lossesEl = document.querySelector("[data-losses]");
  const statusEl = document.querySelector("[data-status]");

  const BET = 10;
  const STORE_KEY = "gameitall-blackjack-stats";
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  let deck = [], dealer = [], player = [];
  let phase = "idle"; // idle | player | dealer | done
  let chips = 100, wins = 0, losses = 0;
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (s && typeof s.chips === "number") { chips = s.chips; wins = s.wins; losses = s.losses; }
  } catch {}

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ chips, wins, losses })); } catch {}
  }

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function freshDeck() {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) d.push({ r, s });
    for (let i = d.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  function handValue(hand) {
    let total = 0, aces = 0;
    for (const c of hand) {
      if (c.r === "A") { aces += 1; total += 11; }
      else if (c.r === "J" || c.r === "Q" || c.r === "K") total += 10;
      else total += Number(c.r);
    }
    while (total > 21 && aces > 0) { total -= 10; aces -= 1; }
    return total;
  }

  function cardEl(card, hidden) {
    const el = document.createElement("span");
    el.className = "bj-card" + (hidden ? " is-hidden" : "") + ((card.s === "♥" || card.s === "♦") ? " is-red" : "");
    el.textContent = hidden ? "" : card.r + card.s;
    el.setAttribute("aria-label", hidden ? "Face-down card" : card.r + " of " + (card.s === "♠" ? "spades" : card.s === "♥" ? "hearts" : card.s === "♦" ? "diamonds" : "clubs"));
    return el;
  }

  function render() {
    dealerEl.innerHTML = "";
    playerEl.innerHTML = "";
    dealer.forEach((c, i) => dealerEl.appendChild(cardEl(c, phase === "player" && i === 1)));
    player.forEach((c) => playerEl.appendChild(cardEl(c, false)));
    dealerTotalEl.textContent = phase === "player" && dealer.length ? "(" + handValue([dealer[0]]) + "+?)" : dealer.length ? "(" + handValue(dealer) + ")" : "";
    playerTotalEl.textContent = player.length ? "(" + handValue(player) + ")" : "";
    chipsEl.textContent = String(chips);
    winsEl.textContent = String(wins);
    lossesEl.textContent = String(losses);
    hitButton.disabled = phase !== "player";
    standButton.disabled = phase !== "player";
    newButton.disabled = phase === "player" || phase === "dealer";
  }

  function deal() {
    if (phase === "player" || phase === "dealer") return;
    if (chips < BET) {
      chips = 100;
      setStatus("Fresh stack: 100 chips on the house.", "good");
    }
    chips -= BET;
    deck = freshDeck();
    player = [deck.pop(), deck.pop()];
    dealer = [deck.pop(), deck.pop()];
    phase = "player";
    overlay.hidden = true;
    window.GameSfx && GameSfx.play("flip");
    const pv = handValue(player), dv = handValue(dealer);
    if (pv === 21 || dv === 21) {
      phase = "dealer";
      render();
      setTimeout(() => settle(pv === 21, dv === 21), 600);
      return;
    }
    setStatus("Your move: hit or stand. Bet " + BET + " chips.", "");
    render();
  }

  function hit() {
    if (phase !== "player") return;
    player.push(deck.pop());
    window.GameSfx && GameSfx.play("flip");
    const v = handValue(player);
    if (v > 21) {
      phase = "dealer";
      render();
      setTimeout(() => finish("bust"), 500);
    } else if (v === 21) {
      stand();
    } else {
      setStatus("You have " + v + ". Hit or stand?", "");
      render();
    }
  }

  function stand() {
    if (phase !== "player") return;
    phase = "dealer";
    setStatus("Dealer plays...", "");
    render();
    const step = () => {
      if (handValue(dealer) < 17) {
        dealer.push(deck.pop());
        window.GameSfx && GameSfx.play("flip");
        render();
        setTimeout(step, 550);
      } else {
        settle(false, false);
      }
    };
    setTimeout(step, 550);
  }

  function settle(playerBJ, dealerBJ) {
    if (playerBJ && dealerBJ) return finish("push");
    if (playerBJ) return finish("blackjack");
    if (dealerBJ) return finish("dealerbj");
    const pv = handValue(player), dv = handValue(dealer);
    if (dv > 21) return finish("dealerbust");
    if (pv > dv) return finish("win");
    if (pv < dv) return finish("lose");
    return finish("push");
  }

  function finish(result) {
    phase = "done";
    let title, text, tone;
    if (result === "blackjack") {
      chips += BET + 15; wins += 1;
      title = "Blackjack!"; text = "Natural 21 pays 15 chips on top of your bet."; tone = "good";
      window.GameSfx && GameSfx.play("win");
    } else if (result === "win" || result === "dealerbust") {
      chips += BET * 2; wins += 1;
      title = "You win!"; text = result === "dealerbust" ? "The dealer busted. You take the pot." : "Your hand beats the dealer. You take the pot."; tone = "good";
      window.GameSfx && GameSfx.play("win");
    } else if (result === "push") {
      chips += BET;
      title = "Push"; text = "Same total. Your bet comes back."; tone = "";
      window.GameSfx && GameSfx.play("flip");
    } else {
      losses += 1;
      title = result === "bust" ? "Bust!" : result === "dealerbj" ? "Dealer blackjack" : "Dealer wins";
      text = result === "bust" ? "Over 21. The house keeps your bet." : result === "dealerbj" ? "The dealer had a natural 21." : "The dealer's hand was closer to 21."; tone = "alert";
      window.GameSfx && GameSfx.play("lose");
    }
    setStatus(title + " " + text, tone);
    save();
    render();
    oTitle.textContent = title;
    oText.textContent = text + " Chips: " + chips + ".";
    setTimeout(() => { if (phase === "done") overlay.hidden = false; }, 900);
  }

  hitButton.addEventListener("click", hit);
  standButton.addEventListener("click", stand);
  newButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); deal(); });
  oStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); deal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") hit();
    if (e.key === "s" || e.key === "S") stand();
  });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  render();
  deal();
})();