(function attachMoonwellCore(root) {
  const BOARD_WIDTH = 9;
  const BOARD_HEIGHT = 7;
  const ENERGY_MAX = 100;
  const ENERGY_DRAIN_PER_SECOND = 6;
  const SHADOW_HIT = 12;
  const WELL_ENERGY = 12;
  const INVULNERABLE_SECONDS = 1.15;

  const BASE_CRATERS = [
    { x: 4, y: 1 },
    { x: 2, y: 3 },
    { x: 6, y: 3 },
    { x: 4, y: 5 },
  ];

  const EXTRA_CRATERS = [
    { x: 1, y: 5 },
    { x: 7, y: 1 },
  ];

  const WELL_POOL = [
    { x: 2, y: 1 },
    { x: 6, y: 1 },
    { x: 1, y: 4 },
    { x: 7, y: 4 },
    { x: 4, y: 6 },
    { x: 8, y: 2 },
    { x: 0, y: 5 },
    { x: 5, y: 0 },
  ];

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

  function createCraters(phase) {
    return BASE_CRATERS.concat(EXTRA_CRATERS.slice(0, Math.max(0, phase - 2)));
  }

  function isCrater(game, x, y) {
    return game.craters.some((crater) => crater.x === x && crater.y === y);
  }

  function isInsideBoard(x, y) {
    return x >= 0 && y >= 0 && x < BOARD_WIDTH && y < BOARD_HEIGHT;
  }

  function createWells(phase) {
    const count = Math.min(WELL_POOL.length, 4 + phase);

    return WELL_POOL.slice(0, count).map((well, index) => ({
      id: `well-${phase}-${index}`,
      x: well.x,
      y: well.y,
      charged: false,
    }));
  }

  function createShadows(phase, seed) {
    const random = createRandom(seed + phase * 7919);
    const patterns = [
      { x: 3, y: 2, dx: 1, dy: 0 },
      { x: 5, y: 4, dx: -1, dy: 0 },
      { x: 8, y: 6, dx: 0, dy: -1 },
      { x: 0, y: 0, dx: 0, dy: 1 },
      { x: 8, y: 0, dx: -1, dy: 0 },
    ];
    const count = Math.min(patterns.length, 2 + phase);

    return patterns.slice(0, count).map((shadow, index) => ({
      id: `shadow-${phase}-${index}`,
      x: shadow.x,
      y: shadow.y,
      dx: shadow.dx,
      dy: shadow.dy,
      drift: 0.4 + random() * 0.35,
      clock: 0,
    }));
  }

  function recordEvent(game, type, detail) {
    game.events.push({
      type,
      detail,
      time: game.time,
    });
    game.events = game.events.slice(-64);
  }

  function createGame(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : Date.now();
    const phase = 1;
    const wells = createWells(phase);

    return {
      seed,
      state: "playing",
      time: 0,
      phase,
      score: 0,
      energy: ENERGY_MAX,
      chargedWells: 0,
      totalWells: wells.length,
      invulnerableUntil: 0,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
      player: { x: 4, y: 3 },
      craters: createCraters(phase),
      wells,
      shadows: createShadows(phase, seed),
      events: [],
    };
  }

  function chargeCurrentWell(game) {
    const well = game.wells.find((item) => !item.charged && sameCell(item, game.player));

    if (!well) {
      return false;
    }

    well.charged = true;
    game.chargedWells += 1;
    game.score += 90 + Math.max(0, game.phase - 1) * 20;
    game.energy = Math.min(ENERGY_MAX, game.energy + WELL_ENERGY);
    recordEvent(game, "well", `Moonwell ${game.chargedWells}/${game.totalWells} charged`);
    return true;
  }

  function movePlayer(game, dx, dy) {
    if (game.state !== "playing") {
      return game.player;
    }

    const nextX = clamp(game.player.x + Math.sign(dx), 0, BOARD_WIDTH - 1);
    const nextY = clamp(game.player.y + Math.sign(dy), 0, BOARD_HEIGHT - 1);

    if (!isCrater(game, nextX, nextY)) {
      game.player.x = nextX;
      game.player.y = nextY;
      chargeCurrentWell(game);
      resolveShadowContact(game);
    }

    return game.player;
  }

  function moveShadow(game, shadow) {
    let nextX = shadow.x + shadow.dx;
    let nextY = shadow.y + shadow.dy;

    if (!isInsideBoard(nextX, nextY) || isCrater(game, nextX, nextY)) {
      shadow.dx *= -1;
      shadow.dy *= -1;
      nextX = shadow.x + shadow.dx;
      nextY = shadow.y + shadow.dy;
    }

    if (isInsideBoard(nextX, nextY) && !isCrater(game, nextX, nextY)) {
      shadow.x = nextX;
      shadow.y = nextY;
    }
  }

  function resolveShadowContact(game) {
    if (game.time < game.invulnerableUntil) {
      return false;
    }

    const hit = game.shadows.some((shadow) => sameCell(shadow, game.player));

    if (!hit) {
      return false;
    }

    game.energy = Math.max(0, game.energy - SHADOW_HIT);
    game.invulnerableUntil = game.time + INVULNERABLE_SECONDS;
    recordEvent(game, "shadow", "Shadow pulse drained the relay");

    if (game.energy <= 0) {
      game.state = "lost";
      recordEvent(game, "lost", "The relay went dark");
    }

    return true;
  }

  function advancePhase(game) {
    game.phase += 1;
    game.player = { x: 4, y: 3 };
    game.craters = createCraters(game.phase);
    game.wells = createWells(game.phase);
    game.shadows = createShadows(game.phase, game.seed);
    game.totalWells = game.wells.length;
    game.chargedWells = 0;
    game.energy = Math.min(ENERGY_MAX, game.energy + 18);
    game.invulnerableUntil = 0;
    game.state = "playing";
    recordEvent(game, "phase", `Phase ${game.phase} opened`);
  }

  function updateGame(game, dt) {
    if (game.state !== "playing") {
      return game;
    }

    if (game.chargedWells >= game.totalWells) {
      advancePhase(game);
      return game;
    }

    const step = Math.max(0, dt);
    game.time += step;
    game.energy = Math.max(0, game.energy - ENERGY_DRAIN_PER_SECOND * step);

    if (game.energy <= 0) {
      game.state = "lost";
      recordEvent(game, "lost", "The relay ran out of energy");
      return game;
    }

    resolveShadowContact(game);

    game.shadows.forEach((shadow) => {
      shadow.clock += step;

      while (shadow.clock >= shadow.drift) {
        moveShadow(game, shadow);
        shadow.clock -= shadow.drift;
      }
    });

    resolveShadowContact(game);

    if (game.state === "playing" && game.chargedWells >= game.totalWells) {
      advancePhase(game);
    }

    return game;
  }

  const api = {
    BOARD_HEIGHT,
    BOARD_WIDTH,
    ENERGY_DRAIN_PER_SECOND,
    ENERGY_MAX,
    INVULNERABLE_SECONDS,
    SHADOW_HIT,
    WELL_ENERGY,
    createGame,
    isCrater,
    movePlayer,
    updateGame,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.MoonwellCore = api;
})(typeof window !== "undefined" ? window : globalThis);
