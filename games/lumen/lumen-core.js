(function attachLumenCore(root) {
  const LANES = 4;
  const LEAD_TIME = 1.85;
  const PERFECT_WINDOW = 0.055;
  const GOOD_WINDOW = 0.105;
  const OK_WINDOW = 0.17;
  const MISS_WINDOW = 0.18;
  const SYNC_MAX = 100;
  const MISS_COST = 12;
  const MISFIRE_COST = 8;
  const INVULNERABLE_SECONDS = 0.28;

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

  function createChart(stage, seed, startTime = 0) {
    const random = createRandom(seed + stage * 104729);
    const count = Math.min(44, 16 + stage * 4);
    const interval = Math.max(0.4, 0.72 - stage * 0.035);
    const notes = [];
    let lastLane = -1;

    for (let index = 0; index < count; index += 1) {
      let lane = Math.floor(random() * LANES);

      if (lane === lastLane && random() < 0.68) {
        lane = (lane + 1 + Math.floor(random() * (LANES - 1))) % LANES;
      }

      const jitter = (random() - 0.5) * Math.min(0.08, interval * 0.16);
      const kind = index % 7 === 3 || random() > 0.86 ? "flare" : "pulse";

      notes.push({
        id: `stage-${stage}-note-${index}`,
        lane,
        hitTime: startTime + 1.2 + index * interval + jitter,
        kind,
        state: "pending",
        rating: "",
      });

      lastLane = lane;
    }

    return notes.sort((a, b) => a.hitTime - b.hitTime);
  }

  function createGame(options = {}) {
    const seed = Number.isFinite(options.seed) ? options.seed : Date.now();
    const stage = 1;
    const notes = createChart(stage, seed, 0);

    return {
      seed,
      state: "playing",
      time: 0,
      stage,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      misses: 0,
      sync: SYNC_MAX,
      invulnerableUntil: 0,
      totalNotes: notes.length,
      lastHitTime: notes[notes.length - 1].hitTime,
      notes,
      events: [
        {
          type: "start",
          detail: "Lumen lanes armed",
          time: 0,
          lane: -1,
        },
      ],
    };
  }

  function recordEvent(game, type, detail, lane = -1) {
    game.events.push({
      type,
      detail,
      time: game.time,
      lane,
    });
    game.events = game.events.slice(-64);
  }

  function ratingForDelta(delta) {
    const distance = Math.abs(delta);

    if (distance <= PERFECT_WINDOW) {
      return "perfect";
    }

    if (distance <= GOOD_WINDOW) {
      return "good";
    }

    if (distance <= OK_WINDOW) {
      return "ok";
    }

    return "";
  }

  function scoreForHit(rating, combo, kind) {
    const base = rating === "perfect" ? 150 : rating === "good" ? 105 : 70;
    const flareBonus = kind === "flare" ? 45 : 0;
    return base + flareBonus + Math.max(0, combo - 1) * 7;
  }

  function findTargetNote(game, lane) {
    let target = null;
    let targetDistance = Infinity;

    game.notes.forEach((note) => {
      if (note.state !== "pending" || note.lane !== lane) {
        return;
      }

      const distance = Math.abs(game.time - note.hitTime);

      if (distance <= OK_WINDOW && distance < targetDistance) {
        target = note;
        targetDistance = distance;
      }
    });

    return target;
  }

  function lose(game, detail) {
    game.state = "lost";
    game.sync = 0;
    game.combo = 0;
    recordEvent(game, "lost", detail);
  }

  function hitLane(game, lane) {
    if (game.state !== "playing") {
      return { hit: false, rating: "inactive", note: null };
    }

    const laneIndex = clamp(Math.trunc(lane), 0, LANES - 1);
    const note = findTargetNote(game, laneIndex);

    if (!note) {
      game.combo = 0;
      game.misses += 1;
      game.sync = clamp(game.sync - MISFIRE_COST, 0, SYNC_MAX);
      recordEvent(game, "misfire", `Lane ${laneIndex + 1} empty`, laneIndex);

      if (game.sync <= 0) {
        lose(game, "The lanes fell out of sync");
      }

      return { hit: false, rating: "empty", note: null };
    }

    const rating = ratingForDelta(game.time - note.hitTime);
    note.state = "hit";
    note.rating = rating;
    game.combo += 1;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    game.hits += 1;
    game.score += scoreForHit(rating, game.combo, note.kind);
    game.sync = clamp(game.sync + (rating === "perfect" ? 4 : rating === "good" ? 3 : 2), 0, SYNC_MAX);
    recordEvent(game, "hit", `${capitalize(rating)} lane ${laneIndex + 1}`, laneIndex);

    return { hit: true, rating, note };
  }

  function missExpiredNotes(game) {
    game.notes.forEach((note) => {
      if (note.state !== "pending" || game.time - note.hitTime <= MISS_WINDOW) {
        return;
      }

      note.state = "missed";
      game.combo = 0;
      game.misses += 1;
      game.sync = clamp(game.sync - MISS_COST, 0, SYNC_MAX);
      recordEvent(game, "miss", `Lane ${note.lane + 1} missed`, note.lane);
    });
  }

  function chartFinished(game) {
    return game.notes.every((note) => note.state !== "pending") && game.time > game.lastHitTime + 0.9;
  }

  function advanceStage(game) {
    game.stage += 1;
    game.combo = 0;
    game.sync = clamp(game.sync + 18, 0, SYNC_MAX);
    game.notes = createChart(game.stage, game.seed, game.time + 0.25);
    game.totalNotes = game.notes.length;
    game.lastHitTime = game.notes[game.notes.length - 1].hitTime;
    game.invulnerableUntil = game.time + INVULNERABLE_SECONDS;
    recordEvent(game, "stage", `Stage ${game.stage} armed`);
  }

  function updateGame(game, dt) {
    if (game.state !== "playing") {
      return game;
    }

    const step = clamp(Math.max(0, dt), 0, 0.12);
    game.time += step;
    game.sync = clamp(game.sync - step * (0.95 + game.stage * 0.18), 0, SYNC_MAX);
    missExpiredNotes(game);

    if (game.sync <= 0 && game.time >= game.invulnerableUntil) {
      lose(game, "The lanes fell out of sync");
      return game;
    }

    if (chartFinished(game)) {
      advanceStage(game);
    }

    return game;
  }

  function noteProgress(game, note) {
    const start = note.hitTime - LEAD_TIME;
    return clamp((game.time - start) / LEAD_TIME, 0, 1.18);
  }

  function pendingCount(game) {
    return game.notes.filter((note) => note.state === "pending").length;
  }

  function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  const api = {
    GOOD_WINDOW,
    INVULNERABLE_SECONDS,
    LANES,
    LEAD_TIME,
    MISS_COST,
    MISS_WINDOW,
    OK_WINDOW,
    PERFECT_WINDOW,
    SYNC_MAX,
    createChart,
    createGame,
    hitLane,
    noteProgress,
    pendingCount,
    ratingForDelta,
    updateGame,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.LumenCore = api;
})(typeof window !== "undefined" ? window : globalThis);
