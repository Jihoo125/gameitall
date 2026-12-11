const BEST_KEY = "gameitall-rps-best-streak";

const EMOJI = { rock: "✊", paper: "✋", scissors: "✌️" };
const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
const CHOICES = ["rock", "paper", "scissors"];

const els = {
  status: document.querySelector("[data-status]"),
  score: document.querySelector("[data-score]"),
  streak: document.querySelector("[data-streak]"),
  best: document.querySelector("[data-best]"),
  rounds: document.querySelector("[data-rounds]"),
  playerPick: document.querySelector("[data-player-pick]"),
  cpuPick: document.querySelector("[data-cpu-pick]"),
  reset: document.querySelector("[data-reset]"),
  resetScore: document.querySelector("[data-reset-score]"),
};

const choiceButtons = Array.from(document.querySelectorAll("[data-choice]"));
const sides = Array.from(document.querySelectorAll(".rps-side"));

const sfx = (name) => {
  if (window.GameSfx) window.GameSfx.play(name);
};

const muteBtn = document.querySelector("[data-mute]");
if (window.GameSfx) window.GameSfx.bindButton(muteBtn);

let score = 0;
let streak = 0;
let rounds = 0;

function setStatus(text, tone) {
  els.status.textContent = text;
  els.status.classList.toggle("is-good", tone === "good");
  els.status.classList.toggle("is-alert", tone === "alert");
}

function loadBest() {
  els.best.textContent = localStorage.getItem(BEST_KEY) || "0";
}

function updateHud() {
  els.score.textContent = String(score);
  els.streak.textContent = String(streak);
  els.rounds.textContent = String(rounds);
}

function play(playerChoice) {
  sfx("click");
  const cpuChoice = CHOICES[Math.floor(Math.random() * CHOICES.length)];
  rounds += 1;

  els.playerPick.textContent = EMOJI[playerChoice];
  els.cpuPick.textContent = EMOJI[cpuChoice];
  sides.forEach((side) => side.classList.remove("is-winner"));

  if (playerChoice === cpuChoice) {
    sfx("score");
    setStatus("Tie — go again.");
  } else if (BEATS[playerChoice] === cpuChoice) {
    streak += 1;
    const bonus = Math.min(streak, 5);
    score += 10 + bonus;
    sides[0].classList.add("is-winner");
    sfx("win");
    setStatus(`You win the round! +${10 + bonus} points.`, "good");
    const best = Number(localStorage.getItem(BEST_KEY) || "0");
    if (streak > best) {
      localStorage.setItem(BEST_KEY, String(streak));
      loadBest();
    }
  } else {
    streak = 0;
    score = Math.max(0, score - 5);
    sides[1].classList.add("is-winner");
    sfx("lose");
    setStatus(`Computer wins the round. ${EMOJI[cpuChoice]} beats ${EMOJI[playerChoice]}.`, "alert");
  }

  updateHud();
}

/* Fresh round: clears the arena only — score, streak and rounds are kept. */
function newRound() {
  els.playerPick.textContent = "❔";
  els.cpuPick.textContent = "❔";
  sides.forEach((side) => side.classList.remove("is-winner"));
  setStatus("Fresh round — make your pick.");
}

function resetScore() {
  score = 0;
  streak = 0;
  rounds = 0;
  updateHud();
  els.playerPick.textContent = "❔";
  els.cpuPick.textContent = "❔";
  sides.forEach((side) => side.classList.remove("is-winner"));
  setStatus("Score cleared. Make your pick.");
}

choiceButtons.forEach((button) => {
  button.addEventListener("click", () => play(button.dataset.choice));
});
els.reset.addEventListener("click", newRound);
els.resetScore.addEventListener("click", resetScore);

loadBest();
updateHud();
setStatus("Rock, paper, or scissors?");
