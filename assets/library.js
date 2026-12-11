const libraryControls = document.querySelector("[data-library-controls]");
const gameGrid = document.querySelector("[data-game-grid]");
const gameCards = Array.from(document.querySelectorAll("[data-game-card]"));
const filterButtons = Array.from(document.querySelectorAll("[data-game-filter]"));
const searchInput = document.querySelector("[data-game-search]");
const emptyState = document.querySelector("[data-empty-state]");

if (gameGrid && !gameGrid.querySelector('[data-game-slug="verdant-foundry"]')) {
  const card = document.createElement("a");
  card.className = "game-card library-card";
  card.href = "verdant-foundry/";
  card.setAttribute("aria-label", "Play Verdant Foundry");
  card.dataset.gameCard = "";
  card.dataset.gameSlug = "verdant-foundry";
  card.dataset.category = "arcade";
  card.innerHTML = `<span class="game-thumb" aria-hidden="true" style="background:linear-gradient(145deg,#17291d,#60734a);display:grid;place-items:center;font-size:42px;color:#d0f078">⛭</span><span class="game-card-body"><span class="game-tags" aria-label="Game tags"><span>Arcade</span><span>Built-in</span></span><span class="game-title">Verdant Foundry</span><span class="game-meta">Build a pixel factory: drill ore, run woodcutters and quarries, smelt steel, and research the Verdant Core.</span></span><span class="play-chip" aria-hidden="true">Play</span>`;
  gameGrid.prepend(card);
}
const cards = Array.from(document.querySelectorAll("[data-game-card]"));

if (libraryControls && cards.length > 0) {
  let activeFilter = "all";
  function normalize(value) { return value.trim().toLowerCase(); }
  function cardText(card) { return normalize(card.textContent || ""); }
  function updateLibrary() {
    const query = searchInput ? normalize(searchInput.value) : "";
    let visibleCount = 0;
    cards.forEach((card) => {
      const category = normalize(card.dataset.category || "");
      const matchesFilter = activeFilter === "all" || category === activeFilter;
      const matchesSearch = query === "" || cardText(card).includes(query);
      const isVisible = matchesFilter && matchesSearch;
      card.hidden = !isVisible;
      visibleCount += isVisible ? 1 : 0;
    });
    filterButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.gameFilter === activeFilter));
    });
    if (emptyState) emptyState.hidden = visibleCount > 0;
  }
  filterButtons.forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.gameFilter || "all";
    updateLibrary();
  }));
  if (searchInput) searchInput.addEventListener("input", updateLibrary);
  updateLibrary();
}
