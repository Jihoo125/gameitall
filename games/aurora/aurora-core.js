(function attachAuroraCore(root) {
  const TAU = Math.PI * 2;
  const ANGLE_HIT_WINDOW = 0.25;
  const PLAYER_SPEED = 1.4;
  const INVULNERABLE_SECONDS = 1.25;

  function createRandom(seed) {
    let value = seed >>> 0;

    return function random() {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function wrapAngle(angle) {
    return ((angle % TAU) + TAU) % TAU;
  }

  function angleDistance(a, b) {
    const diff = Math.abs(wrapAngle(a) - wrapAngle(b));
    return Math.min(diff, TAU - diff);
  }

  function createWaveItems(wave, seed) {
    const random = createRandom(seed + wave * 9973);
    const seedCount = 4 + wave * 2;
    const hazardCount = 2 + wave;
    const items = [];

    for (let index = 0; index < seedCount; index += 1) {
      items.push({
        id: `seed-${wave}-${index}`,
        type: "seed",
        lane: index % 3,
        angle: wrapAngle((index / seedCount) * TAU + random() * 0.22),
        collected: false,
      });
    }

    for (let index = 0; index < hazardCount; index += 1) {
      const lane = (index + 1) % 3;
      let angle = wrapAngle(((index + 0.5) / hazardCount) * TAU + random() * 0.18);
      let attempts = 0;

      while (
        attempts < 8 &&
        items.some((item) => item.lane === lane && angleDistance(item.angle, angle) < ANGLE_HIT_WINDOW * 2)
      ) {
        angle = wrapAngle(angle + 0.37 + random() * 0.2);
        attempts += 1;
      }

      items.push({
        id: `hazard-${wave}-${index}`,
        type: "hazard",
        lane,
        angle,
        collected: false,
      });
    }

    return items.sort((a, b) => a.angle - b.angle);
  }

  function countSeeds(items) {
    return items.filter((item) => item.type === "seed").length;
  }

  function createGame(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : Date.now();
    const wave = 1;
    const items = createWaveItems(wave, seed);

    return {
      seed,
      state: "playing",
      time: 0,
      wave,
      score: 0,
      combo: 0,
      shields: 3,
      collectedSeeds: 0,
      totalSeeds: countSeeds(items),
      invulnerableUntil: 0,
      lanes: [128, 188, 248],
      player: {
        angle: 0,
        lane: 1,
        targetLane: 1,
      },
      items,
      events: [],
    };
  }

  function moveLane(game, delta) {
    const nextLane = Math.max(0, Math.min(game.lanes.length - 1, game.player.lane + delta));
    game.player.lane = nextLane;
    game.player.targetLane = nextLane;
    return nextLane;
  }

  function setLane(game, lane) {
    const nextLane = Math.max(0, Math.min(game.lanes.length - 1, lane));
    game.player.lane = nextLane;
    game.player.targetLane = nextLane;
    return nextLane;
  }

  function recordEvent(game, type, item) {
    game.events.push({
      type,
      itemId: item ? item.id : "",
      time: game.time,
      lane: item ? item.lane : game.player.lane,
      angle: item ? item.angle : game.player.angle,
    });
    game.events = game.events.slice(-64);
  }

  function collectSeed(game, item) {
    item.collected = true;
    game.combo += 1;
    game.score += 120 + Math.max(0, game.combo - 1) * 25;
    game.collectedSeeds += 1;
    recordEvent(game, "seed", item);
  }

  function hitHazard(game, item) {
    item.collected = true;
    game.combo = 0;

    if (game.time >= game.invulnerableUntil) {
      game.shields -= 1;
      game.invulnerableUntil = game.time + INVULNERABLE_SECONDS;
      recordEvent(game, "hazard", item);
    }

    if (game.shields <= 0) {
      game.state = "lost";
      recordEvent(game, "lost", item);
    }
  }

  function advanceWave(game) {
    game.wave += 1;
    game.collectedSeeds = 0;
    game.combo = 0;
    game.invulnerableUntil = 0;
    game.items = createWaveItems(game.wave, game.seed);
    game.totalSeeds = countSeeds(game.items);
    game.state = "playing";
    recordEvent(game, "wave", null);
  }

  function updateGame(game, dt) {
    if (game.state !== "playing") {
      return game;
    }

    game.time += Math.max(0, dt);
    game.player.angle = wrapAngle(game.player.angle + PLAYER_SPEED * Math.max(0, dt));

    game.items.forEach((item) => {
      if (item.collected || item.lane !== game.player.lane) {
        return;
      }

      if (angleDistance(game.player.angle, item.angle) > ANGLE_HIT_WINDOW) {
        return;
      }

      if (item.type === "seed") {
        collectSeed(game, item);
      } else {
        hitHazard(game, item);
      }
    });

    if (game.state === "playing" && game.collectedSeeds >= game.totalSeeds) {
      advanceWave(game);
    }

    return game;
  }

  const api = {
    ANGLE_HIT_WINDOW,
    INVULNERABLE_SECONDS,
    PLAYER_SPEED,
    TAU,
    angleDistance,
    createGame,
    moveLane,
    setLane,
    updateGame,
    wrapAngle,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.AuroraCore = api;
})(typeof window !== "undefined" ? window : globalThis);
