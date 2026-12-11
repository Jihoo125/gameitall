(() => {
  const core = window.LanternLinesCore;
  const board = document.querySelector("[data-board]");
  const moves = document.querySelector("[data-moves]");
  const lights = document.querySelector("[data-lights]");
  const status = document.querySelector("[data-status]");
  const reset = document.querySelector("[data-reset]");
  const overlay = document.querySelector("[data-overlay]");
  const playAgain = document.querySelector("[data-play-again]");
  const bestEl = document.querySelector("[data-best]");
  const bestKey = "gameitall-lantern-lines-best";
  const sfx = (name) => { if (window.GameSfx) window.GameSfx.play(name); };
  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);
  let bestMoves = Number(localStorage.getItem(bestKey)) || 0;
  let game;
  let seed = 1;

  function symbol(tile) {
    const connected = core.connections(tile);
    const pieces = { source: "✦", lantern: "✧", straight: "│", corner: "└", tee: "┴" };
    const character = pieces[tile.type];
    if (tile.type === "source" || tile.type === "lantern") return character;
    const rotation = connected.includes("n") && connected.includes("s") ? 0 : connected.includes("e") && connected.includes("w") ? 1 : connected.includes("n") && connected.includes("e") ? 0 : connected.includes("e") && connected.includes("s") ? 1 : connected.includes("s") && connected.includes("w") ? 2 : 3;
    return `<span style="transform:rotate(${rotation * 90}deg)">${character}</span>`;
  }
  function render() {
    board.innerHTML = "";
    let glowing = 0;
    game.tiles.flat().forEach((tile) => {
      if (tile.type === "lantern" && tile.lit) glowing += 1;
      const button = document.createElement("button");
      button.type = "button"; button.className = `tile tile-${tile.type}${tile.lit ? " is-lit" : ""}`;
      button.dataset.x = tile.x; button.dataset.y = tile.y;
      button.setAttribute("aria-label", `${tile.type} at row ${tile.y + 1}, column ${tile.x + 1}${tile.lit ? ", lit" : ""}`);
      button.innerHTML = symbol(tile); board.append(button);
    });
    moves.textContent = String(game.moves); lights.textContent = `${glowing}/3`;
    bestEl.textContent = bestMoves ? String(bestMoves) : "—";
    status.textContent = game.solved ? "Every lantern is glowing." : "Rotate tiles to carry the glow to every lantern.";
    overlay.hidden = !game.solved;
  }
  function start() { game = core.createGame(seed++); core.lightNetwork(game); render(); }
  board.addEventListener("click", (event) => {
    const button = event.target.closest("button"); if (!button) return;
    const wasSolved = game.solved;
    const rotated = core.rotateTile(game, Number(button.dataset.x), Number(button.dataset.y));
    if (rotated) sfx("move");
    let newBest = false;
    if (!wasSolved && game.solved) {
      sfx("win");
      if (!bestMoves || game.moves < bestMoves) {
        bestMoves = game.moves; newBest = true;
        try { localStorage.setItem(bestKey, String(bestMoves)); } catch { /* storage unavailable */ }
      }
    }
    render();
    if (newBest) status.textContent = `New best! Every lantern is glowing in ${game.moves} moves.`;
  });
  board.addEventListener("keydown", (event) => { if (!event.target.matches("button")) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.target.click(); } });
  reset.addEventListener("click", start); playAgain.addEventListener("click", start); start();
})();
