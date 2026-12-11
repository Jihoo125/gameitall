(function attachPrismCore(root) {
  const BOARD_WIDTH = 11;
  const BOARD_HEIGHT = 9;
  const DRONE_STEP_SECONDS = 0.42;
  const INVULNERABLE_SECONDS = 1.25;

  function createRandom(seed) {
    let value = seed >>> 0;

    return function random() {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function createBlocks(district) {
    const blocks = [
      { x: 4, y: 3 },
      { x: 6, y: 3 },
      { x: 2, y: 5 },
      { x: 8, y: 5 },
      { x: 5, y: 1 },
    ];

    if (district >= 2) {
      blocks.push({ x: 3, y: 2 }, { x: 7, y: 6 });
    }

    if (district >= 4) {
      blocks.push({ x: 1, y: 3 }, { x: 9, y: 3 });
    }

    return blocks;
  }

  function isInsideBoard(x, y) {
    return x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT;
  }

  function isBlocked(game, x, y) {
    return game.blocks.some((block) => block.x === x && block.y === y);
  }

  function isOpenCell(game, x, y) {
    return isInsideBoard(x, y) && !isBlocked(game, x, y) && !(x === game.gate.x && y === game.gate.y);
  }

  function createPrisms(game, district, seed) {
    const random = createRandom(seed + district * 811);
    const targetCount = 4 + district;
    const candidates = [
      { x: 2, y: 1 },
      { x: 8, y: 1 },
      { x: 1, y: 4 },
      { x: 9, y: 4 },
      { x: 3, y: 7 },
      { x: 7, y: 7 },
      { x: 5, y: 5 },
      { x: 2, y: 7 },
      { x: 8, y: 7 },
      { x: 1, y: 1 },
      { x: 9, y: 1 },
      { x: 5, y: 6 },
    ].filter((cell) => isOpenCell(game, cell.x, cell.y));

    const offset = Math.floor(random() * candidates.length);
    const prisms = [];

    for (let index = 0; index < targetCount; index += 1) {
      const cell = candidates[(offset + index * 3) % candidates.length];
      prisms.push({
        id: `prism-${district}-${index}`,
        x: cell.x,
        y: cell.y,
        collected: false,
      });
    }

    return prisms;
  }

  function createDrones(game, district) {
    const baseDrones = [
      { id: `drone-${district}-0`, x: 1, y: 2, axis: "x", direction: 1 },
      { id: `drone-${district}-1`, x: 9, y: 6, axis: "x", direction: -1 },
      { id: `drone-${district}-2`, x: 5, y: 4, axis: "y", direction: 1 },
      { id: `drone-${district}-3`, x: 1, y: 7, axis: "x", direction: 1 },
    ];
    const droneCount = Math.min(baseDrones.length, 2 + Math.floor(district / 2));

    return baseDrones.slice(0, droneCount).filter((drone) => isOpenCell(game, drone.x, drone.y));
  }

  function countPrisms(prisms) {
    return prisms.length;
  }

  function recordEvent(game, type, detail) {
    game.events.push({
      type,
      detail: detail || "",
      time: game.time,
    });
    game.events = game.events.slice(-64);
  }

  function createDistrict(game, district) {
    game.blocks = createBlocks(district);
    game.prisms = createPrisms(game, district, game.seed);
    game.drones = createDrones(game, district);
    game.totalPrisms = countPrisms(game.prisms);
  }

  function createGame(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : Date.now();
    const game = {
      seed,
      state: "playing",
      time: 0,
      district: 1,
      score: 0,
      battery: 3,
      carrying: 0,
      delivered: 0,
      totalPrisms: 0,
      invulnerableUntil: 0,
      droneClock: 0,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
      gate: { x: 5, y: 8 },
      player: { x: 5, y: 8 },
      blocks: [],
      prisms: [],
      drones: [],
      events: [],
    };

    createDistrict(game, game.district);
    return game;
  }

  function collectPrism(game) {
    const prism = game.prisms.find((item) => !item.collected && sameCell(item, game.player));

    if (!prism) {
      return false;
    }

    prism.collected = true;
    game.carrying += 1;
    game.score += 45;
    recordEvent(game, "pickup", "Prism secured");
    return true;
  }

  function unloadAtGate(game) {
    if (!sameCell(game.player, game.gate) || game.carrying <= 0) {
      return false;
    }

    game.delivered += game.carrying;
    game.score += game.carrying * 90;
    recordEvent(game, "delivery", `${game.carrying} delivered`);
    game.carrying = 0;
    return true;
  }

  function resolvePlayerCell(game) {
    collectPrism(game);
    unloadAtGate(game);
  }

  function movePlayer(game, dx, dy) {
    if (game.state !== "playing") {
      return game.player;
    }

    const nextX = clamp(game.player.x + Math.sign(dx), 0, BOARD_WIDTH - 1);
    const nextY = clamp(game.player.y + Math.sign(dy), 0, BOARD_HEIGHT - 1);

    if (!isBlocked(game, nextX, nextY)) {
      game.player.x = nextX;
      game.player.y = nextY;
      resolvePlayerCell(game);
    }

    return game.player;
  }

  function hitDrone(game, drone) {
    if (game.time < game.invulnerableUntil) {
      return;
    }

    game.battery -= 1;
    game.carrying = Math.max(0, game.carrying - 1);
    game.invulnerableUntil = game.time + INVULNERABLE_SECONDS;
    recordEvent(game, "hit", `${drone.id} contact`);

    if (game.battery <= 0) {
      game.state = "lost";
      recordEvent(game, "lost", "Battery empty");
    }
  }

  function resolveDroneCollisions(game) {
    game.drones.forEach((drone) => {
      if (sameCell(drone, game.player)) {
        hitDrone(game, drone);
      }
    });
  }

  function moveDrone(game, drone) {
    const dx = drone.axis === "x" ? drone.direction : 0;
    const dy = drone.axis === "y" ? drone.direction : 0;
    const nextX = drone.x + dx;
    const nextY = drone.y + dy;

    if (!isOpenCell(game, nextX, nextY)) {
      drone.direction *= -1;
      return;
    }

    drone.x = nextX;
    drone.y = nextY;
  }

  function advanceDistrict(game) {
    game.district += 1;
    game.delivered = 0;
    game.carrying = 0;
    game.droneClock = 0;
    game.invulnerableUntil = 0;
    game.battery = Math.min(4, game.battery + 1);
    createDistrict(game, game.district);
    game.player.x = game.gate.x;
    game.player.y = game.gate.y;
    game.state = "playing";
    recordEvent(game, "district", `District ${game.district}`);
  }

  function updateGame(game, dt) {
    if (game.state !== "playing") {
      return game;
    }

    const step = Math.max(0, dt);
    game.time += step;
    resolveDroneCollisions(game);

    game.droneClock += step;
    while (game.droneClock >= DRONE_STEP_SECONDS) {
      game.drones.forEach((drone) => moveDrone(game, drone));
      game.droneClock -= DRONE_STEP_SECONDS;
    }

    resolveDroneCollisions(game);

    if (game.state === "playing" && game.delivered >= game.totalPrisms) {
      advanceDistrict(game);
    }

    return game;
  }

  const api = {
    BOARD_HEIGHT,
    BOARD_WIDTH,
    DRONE_STEP_SECONDS,
    INVULNERABLE_SECONDS,
    createGame,
    isBlocked,
    movePlayer,
    updateGame,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.PrismCore = api;
})(typeof window !== "undefined" ? window : globalThis);
