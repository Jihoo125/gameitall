(function attachLanternLinesCore(root) {
  const SIZE = 5;
  const DIRECTIONS = ["n", "e", "s", "w"];
  const DELTAS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
  const OPPOSITE = { n: "s", e: "w", s: "n", w: "e" };

  const layout = [
    ["source", "straight", "straight", "straight", "lantern"],
    ["straight", "corner", "tee", "corner", "straight"],
    ["straight", "tee", "corner", "tee", "straight"],
    ["tee", "straight", "straight", "straight", "corner"],
    ["lantern", "corner", "tee", "corner", "lantern"],
  ];

  const ports = {
    source: ["e", "s"], lantern: ["w"], straight: ["n", "s"],
    corner: ["n", "e"], tee: ["n", "e", "w"],
  };

  function turn(direction, turns) {
    return DIRECTIONS[(DIRECTIONS.indexOf(direction) + turns + 4) % 4];
  }

  function connections(tile) {
    return ports[tile.type].map((direction) => turn(direction, tile.rotation));
  }

  function makeTile(type, x, y, rotation) {
    return { type, x, y, rotation, lit: type === "source" };
  }

  function createGame(seed) {
    const offset = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
    const tiles = layout.map((row, y) => row.map((type, x) => makeTile(type, x, y, type === "source" ? 0 : (x * 3 + y * 2 + offset) % 4)));
    return { size: SIZE, tiles, moves: 0, solved: false };
  }

  function rotateTile(game, x, y) {
    const tile = game.tiles[y] && game.tiles[y][x];
    if (!tile || tile.type === "source" || game.solved) return false;
    tile.rotation = (tile.rotation + 1) % 4;
    game.moves += 1;
    lightNetwork(game);
    return true;
  }

  function isConnected(game, tile, direction) {
    const [dx, dy] = DELTAS[direction];
    const neighbor = game.tiles[tile.y + dy] && game.tiles[tile.y + dy][tile.x + dx];
    return Boolean(neighbor && connections(neighbor).includes(OPPOSITE[direction]));
  }

  function lightNetwork(game) {
    game.tiles.flat().forEach((tile) => { tile.lit = tile.type === "source"; });
    const source = game.tiles[0][0];
    const queue = [source];
    const seen = new Set(["0,0"]);
    while (queue.length) {
      const tile = queue.shift();
      connections(tile).forEach((direction) => {
        if (!isConnected(game, tile, direction)) return;
        const [dx, dy] = DELTAS[direction];
        const neighbor = game.tiles[tile.y + dy][tile.x + dx];
        const key = `${neighbor.x},${neighbor.y}`;
        if (!seen.has(key)) { seen.add(key); neighbor.lit = true; queue.push(neighbor); }
      });
    }
    const lanterns = game.tiles.flat().filter((tile) => tile.type === "lantern");
    game.solved = lanterns.every((tile) => tile.lit);
    return game.solved;
  }

  const api = { SIZE, connections, createGame, lightNetwork, rotateTile, turn };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.LanternLinesCore = api;
})(typeof window !== "undefined" ? window : globalThis);
