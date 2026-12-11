(() => {
  const core = window.ConstellationCartographerCore;
  const field = document.querySelector("[data-field]");
  const status = document.querySelector("[data-status]");
  const mapNumber = document.querySelector("[data-map]");
  const mapTotal = document.querySelector("[data-map-total]");
  const mapName = document.querySelector("[data-map-name]");
  const mistakes = document.querySelector("[data-mistakes]");
  const best = document.querySelector("[data-best]");
  const overlay = document.querySelector("[data-overlay]");
  const completeCopy = document.querySelector("[data-complete-copy]");
  const reset = document.querySelector("[data-reset]");
  const next = document.querySelector("[data-next]");
  const proceed = document.querySelector("[data-continue]");
  const storageKey = "gameitall-constellation-best";
  const sfx = (name) => { if (window.GameSfx) window.GameSfx.play(name); };
  const muteBtn = document.querySelector("[data-mute]");
  if (window.GameSfx) window.GameSfx.bindButton(muteBtn);
  function loadBestTimes() {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey));
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const times = {};
        Object.entries(raw).forEach(([mapId, seconds]) => { if (Number.isFinite(seconds) && seconds > 0) times[mapId] = seconds; });
        return times;
      }
    } catch { /* storage unavailable or legacy whole-session value */ }
    return {};
  }
  let game = core.createGame();
  let startedAt = performance.now();
  let sessionStart = performance.now();
  let bestTimes = loadBestTimes();

  function line(points) { return points.map((point) => `${point[0]},${point[1]}`).join(" "); }
  function render() {
    const map = core.currentMap(game);
    const pathPoints = game.path.map((index) => map.stars[index]);
    field.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="trail" points="${line(pathPoints)}"></polyline></svg>`;
    map.stars.forEach((star, index) => {
      const button = document.createElement("button");
      const position = game.path.indexOf(index);
      const step = map.order.indexOf(index) + 1;
      button.type = "button"; button.className = `star${position >= 0 ? " is-traced" : ""}`;
      button.style.left = `${star[0]}%`; button.style.top = `${star[1]}%`;
      button.dataset.star = index;
      button.setAttribute("aria-label", `Star ${index + 1}, step ${step}${position >= 0 ? ", traced" : ""}`);
      button.innerHTML = `<span>${step}</span>`;
      field.append(button);
    });
    mapNumber.textContent = game.mapIndex + 1; mapName.textContent = `Map: ${map.name}`;
    if (mapTotal) mapTotal.textContent = core.MAPS.length;
    const mapBest = bestTimes[map.name];
    mistakes.textContent = game.mistakes; best.textContent = mapBest ? `${mapBest}s` : "—";
    overlay.hidden = !game.complete;
  }
  function resetMap() { core.resetMap(game); startedAt = performance.now(); status.textContent = "The stars settle back into place. Begin again at the star marked 1."; render(); }
  function advance() { core.nextMap(game); startedAt = performance.now(); status.textContent = "A fresh map waits. Trace the path in order."; render(); }
  field.addEventListener("click", (event) => {
    const star = event.target.closest("[data-star]"); if (!star) return;
    const result = core.selectStar(game, Number(star.dataset.star));
    if (result.type === "mistake") { sfx("error"); status.textContent = "That star is out of sequence. The path has cleared—try again."; }
    if (result.type === "progress") { sfx("tap"); status.textContent = "The line is holding. Find the next glint."; }
    if (result.type === "complete") {
      sfx("win");
      if (game.mapIndex === core.MAPS.length - 1) sfx("score");
      const seconds = Math.max(1, Math.round((performance.now() - startedAt) / 1000));
      const total = Math.max(1, Math.round((performance.now() - sessionStart) / 1000));
      const map = core.currentMap(game);
      const previous = bestTimes[map.name];
      const newBest = !previous || seconds < previous;
      if (newBest) {
        bestTimes[map.name] = seconds;
        try { localStorage.setItem(storageKey, JSON.stringify(bestTimes)); } catch { /* storage unavailable */ }
      }
      status.textContent = newBest ? `New best! ${map.name} charted in ${seconds} seconds.` : `${map.name} charted in ${seconds} seconds.`;
      completeCopy.textContent = `${map.name} is charted. This expedition: ${total} seconds.`;
    }
    render();
  });
  reset.addEventListener("click", resetMap); next.addEventListener("click", advance); proceed.addEventListener("click", advance);
  render();
})();
