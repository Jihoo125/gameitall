/* Word Rescue — hangman with a friendly on-screen keyboard. */
(function () {
  "use strict";
  const wordEl = document.querySelector("[data-word]");
  const keysEl = document.querySelector("[data-keys]");
  const newButton = document.querySelector("[data-new]");
  const overlay = document.querySelector("[data-overlay]");
  const oTitle = document.querySelector("[data-overlay-title]");
  const oText = document.querySelector("[data-overlay-text]");
  const oStart = document.querySelector("[data-overlay-start]");
  const streakEl = document.querySelector("[data-streak]");
  const bestEl = document.querySelector("[data-best]");
  const livesEl = document.querySelector("[data-lives]");
  const statusEl = document.querySelector("[data-status]");

  const WORDS = ("planet garden rocket puzzle bridge forest silver window castle button market pocket winter summer " +
    "orange banana coffee camera castle planet bridge rocket jungle wizard knight dragon pirate treasure compass " +
    "lantern mirror candle velvet marble copper cobalt quartz crystal prism orbit comet meteor nebula galaxy " +
    "harbor meadow canyon desert island lagoon glacier volcano summit tunnel ladder anchor beacon signal " +
    "rhythm melody tempo chorus violin trumpet guitar cymbal sonnet fable legend myth saga novel poem " +
    "basket pillow blanket curtain carpet drawer kettle teapot whisk spatula griddle pepper garlic onion " +
    "falcon sparrow otter badger beaver ferret walrus jaguar panther coyote buffalo hamster").split(/\s+/);
  const MAX_LIVES = 6;
  const BEST_KEY = "gameitall-hangman-best";

  let word = "", guessed = new Set(), lives = MAX_LIVES, done = false;
  let streak = 0, best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  const keyEls = {};

  function buildUi() {
    "abcdefghijklmnopqrstuvwxyz".split("").forEach((letter) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hm-key";
      btn.textContent = letter.toUpperCase();
      btn.setAttribute("aria-label", "Guess letter " + letter.toUpperCase());
      btn.addEventListener("click", () => guess(letter));
      keysEl.appendChild(btn);
      keyEls[letter] = btn;
    });
  }

  function setStatus(t, tone) {
    statusEl.textContent = t;
    statusEl.classList.toggle("is-good", tone === "good");
    statusEl.classList.toggle("is-alert", tone === "alert");
  }

  function render() {
    wordEl.innerHTML = "";
    word.split("").forEach((ch) => {
      const slot = document.createElement("span");
      slot.className = "hm-slot";
      const revealed = guessed.has(ch) || done;
      slot.textContent = revealed ? ch.toUpperCase() : "";
      slot.classList.toggle("is-open", revealed);
      if (done && !guessed.has(ch)) slot.classList.add("is-missed");
      wordEl.appendChild(slot);
    });
    Object.entries(keyEls).forEach(([letter, btn]) => {
      const used = guessed.has(letter);
      btn.disabled = used || done;
      btn.classList.toggle("is-hit", used && word.includes(letter));
      btn.classList.toggle("is-miss", used && !word.includes(letter));
    });
    streakEl.textContent = String(streak);
    bestEl.textContent = String(best);
    livesEl.textContent = "❤".repeat(lives) || "0";
  }

  function newWord() {
    word = WORDS[Math.floor(Math.random() * WORDS.length)];
    guessed = new Set();
    lives = MAX_LIVES;
    done = false;
    overlay.hidden = true;
    setStatus("Guess a letter to start the rescue.", "");
    render();
  }

  function guess(letter) {
    if (done || guessed.has(letter)) return;
    guessed.add(letter);
    if (word.includes(letter)) {
      window.GameSfx && GameSfx.play("tap");
      const remaining = word.split("").filter((ch) => !guessed.has(ch)).length;
      if (remaining === 0) {
        done = true;
        streak += 1;
        if (streak > best) {
          best = streak;
          try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
        }
        window.GameSfx && GameSfx.play("win");
        setStatus("Rescued " + word.toUpperCase() + "!", "good");
        oTitle.textContent = "Word rescued!";
        oText.textContent = word.toUpperCase() + " with " + lives + " live" + (lives === 1 ? "" : "s") + " to spare. Streak: " + streak + ".";
        setTimeout(() => { if (done) overlay.hidden = false; }, 600);
      } else {
        setStatus(remaining + " letter" + (remaining === 1 ? "" : "s") + " left.", "good");
      }
    } else {
      lives -= 1;
      window.GameSfx && GameSfx.play("error");
      if (lives <= 0) {
        done = true;
        streak = 0;
        window.GameSfx && GameSfx.play("lose");
        setStatus("Out of lives. It was " + word.toUpperCase() + ".", "alert");
        oTitle.textContent = "Word lost";
        oText.textContent = "The word was " + word.toUpperCase() + ". Your streak resets, but the next word is waiting.";
        setTimeout(() => { if (done) overlay.hidden = false; }, 600);
      } else {
        setStatus("No " + letter.toUpperCase() + ". " + lives + " live" + (lives === 1 ? "" : "s") + " left.", "alert");
      }
    }
    render();
  }

  document.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k.length === 1 && k >= "a" && k <= "z") guess(k);
  });
  newButton.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); streak = 0; newWord(); });
  oStart.addEventListener("click", () => { window.GameSfx && GameSfx.play("click"); newWord(); });
  window.GameSfx && GameSfx.bindButton(document.querySelector("[data-mute]"));
  buildUi();
  newWord();
})();