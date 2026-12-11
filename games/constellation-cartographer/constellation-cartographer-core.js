(function attachConstellationCore(root) {
  const MAPS = [
    { name: "Kite", stars: [[18, 72], [43, 25], [72, 48], [56, 82], [29, 90]], order: [0, 1, 2, 3, 4] },
    { name: "Harbor", stars: [[15, 76], [34, 48], [57, 59], [74, 25], [88, 72]], order: [0, 1, 2, 3, 4] },
    { name: "Crown", stars: [[13, 73], [28, 31], [47, 61], [64, 22], [84, 70]], order: [0, 1, 2, 3, 4] },
    { name: "Drift", stars: [[15, 40], [35, 22], [51, 53], [71, 34], [89, 68], [61, 82]], order: [0, 1, 2, 3, 4, 5] },
    { name: "Lantern", stars: [[17, 74], [28, 30], [51, 16], [76, 35], [86, 75], [52, 90]], order: [0, 1, 2, 3, 4, 5] },
    { name: "Voyager", stars: [[11, 62], [29, 18], [48, 47], [69, 15], [91, 55], [71, 86], [38, 82]], order: [0, 1, 2, 3, 4, 5, 6] },
    { name: "Compass", stars: [[50, 10], [66, 26], [82, 46], [50, 88], [34, 66], [18, 46], [50, 46]], order: [3, 0, 6, 2, 5, 1, 4] },
    { name: "Sextant", stars: [[50, 12], [35, 42], [65, 42], [20, 70], [80, 70], [30, 86], [50, 92], [70, 86]], order: [6, 5, 3, 1, 0, 2, 4, 7] },
    { name: "Meridian", stars: [[20, 84], [28, 60], [40, 38], [56, 20], [76, 12], [80, 44]], order: [5, 2, 4, 0, 3, 1] },
    { name: "Anchorage", stars: [[50, 12], [28, 34], [72, 34], [50, 52], [24, 72], [50, 84], [76, 72]], order: [0, 3, 5, 4, 1, 2, 6] },
    { name: "Zephyr", stars: [[14, 26], [38, 18], [62, 26], [86, 18], [22, 54], [46, 46], [70, 54], [34, 82], [58, 74]], order: [3, 1, 4, 6, 0, 8, 2, 5, 7] },
    { name: "Polaris", stars: [[84, 16], [66, 30], [52, 46], [40, 62], [22, 56], [16, 78], [38, 84], [62, 78]], order: [4, 5, 6, 3, 7, 2, 1, 0] },
  ];

  function createGame() {
    return { mapIndex: 0, path: [], mistakes: 0, complete: false };
  }

  function currentMap(game) {
    return MAPS[game.mapIndex];
  }

  function selectStar(game, starIndex) {
    if (game.complete) return { type: "locked" };
    const map = currentMap(game);
    const expected = map.order[game.path.length];
    if (starIndex !== expected) {
      game.mistakes += 1;
      game.path = [];
      return { type: "mistake", expected };
    }
    game.path.push(starIndex);
    if (game.path.length === map.order.length) {
      game.complete = true;
      return { type: "complete" };
    }
    return { type: "progress" };
  }

  function resetMap(game) {
    game.path = [];
    game.mistakes = 0;
    game.complete = false;
  }

  function nextMap(game) {
    game.mapIndex = (game.mapIndex + 1) % MAPS.length;
    resetMap(game);
  }

  const api = { MAPS, createGame, currentMap, selectStar, resetMap, nextMap };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ConstellationCartographerCore = api;
})(typeof window !== "undefined" ? window : globalThis);
