(function initFluxlineCore(global) {
  "use strict";

  const POLARITIES = ["cyan", "magenta", "amber"];
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };
  const GATES = {
    c: "cyan",
    m: "magenta",
    a: "amber",
  };
  const BASE_MAP = [
    "###########",
    "#S..F.c.~.#",
    "#.###.#.#.#",
    "#..m..#F..#",
    "#.#.#.###.#",
    "#F#..a..m.#",
    "#.~.##.#..#",
    "#c..F..a.O#",
    "###########",
  ];

  function cellKey(x, y) {
    return `${x},${y}`;
  }

  function cloneCollected(collected) {
    return Object.assign({}, collected);
  }

  function parseBoard(mapRows = BASE_MAP) {
    const cells = mapRows.map((row) => row.split(""));
    const fuses = [];
    let start = { x: 1, y: 1 };
    let relay = { x: 9, y: 7 };

    cells.forEach((row, y) => {
      row.forEach((tile, x) => {
        if (tile === "S") {
          start = { x, y };
          cells[y][x] = ".";
        }

        if (tile === "O") {
          relay = { x, y };
        }

        if (tile === "F") {
          fuses.push({ x, y });
        }
      });
    });

    return {
      cells,
      width: cells[0].length,
      height: cells.length,
      start,
      relay,
      fuses,
    };
  }

  function createGame() {
    const board = parseBoard();

    return {
      board,
      player: { x: board.start.x, y: board.start.y },
      polarityIndex: 0,
      collected: {},
      remaining: board.fuses.length,
      score: 0,
      energy: 100,
      moves: 0,
      phase: 1,
      elapsed: 0,
      surgeClock: 0,
      status: "playing",
      message: "Route the spark through matching gates.",
      lastEvent: "start",
    };
  }

  function copyState(state) {
    return {
      board: state.board,
      player: { x: state.player.x, y: state.player.y },
      polarityIndex: state.polarityIndex,
      collected: cloneCollected(state.collected),
      remaining: state.remaining,
      score: state.score,
      energy: state.energy,
      moves: state.moves,
      phase: state.phase,
      elapsed: state.elapsed,
      surgeClock: state.surgeClock,
      status: state.status,
      message: state.message,
      lastEvent: state.lastEvent,
    };
  }

  function currentPolarity(state) {
    return POLARITIES[state.polarityIndex];
  }

  function getTile(state, x, y) {
    if (y < 0 || y >= state.board.height || x < 0 || x >= state.board.width) {
      return "#";
    }

    return state.board.cells[y][x];
  }

  function isSurgeActive(state, x, y) {
    return getTile(state, x, y) === "~" && Math.floor(state.surgeClock / 1.3) % 2 === 0;
  }

  function setPolarity(state, polarity) {
    if (state.status !== "playing" || !POLARITIES.includes(polarity)) {
      return state;
    }

    const next = copyState(state);
    next.polarityIndex = POLARITIES.indexOf(polarity);
    next.message = `${capitalize(polarity)} polarity armed.`;
    next.lastEvent = "polarity";
    return next;
  }

  function cyclePolarity(state) {
    if (state.status !== "playing") {
      return state;
    }

    const nextIndex = (state.polarityIndex + 1) % POLARITIES.length;
    return setPolarity(state, POLARITIES[nextIndex]);
  }

  function canEnter(state, x, y) {
    const tile = getTile(state, x, y);

    if (tile === "#") {
      return { ok: false, reason: "Wall" };
    }

    if (GATES[tile] && GATES[tile] !== currentPolarity(state)) {
      return { ok: false, reason: `${capitalize(GATES[tile])} gate` };
    }

    if (tile === "O" && state.remaining > 0) {
      return { ok: false, reason: "Relay locked" };
    }

    return { ok: true, reason: "" };
  }

  function move(state, directionName) {
    if (state.status !== "playing" || !DIRECTIONS[directionName]) {
      return state;
    }

    const direction = DIRECTIONS[directionName];
    const x = state.player.x + direction.x;
    const y = state.player.y + direction.y;
    const entry = canEnter(state, x, y);
    const next = copyState(state);

    if (!entry.ok) {
      next.energy = Math.max(0, next.energy - 1.5);
      next.message = `${entry.reason} blocked the spark.`;
      next.lastEvent = "blocked";
      if (next.energy <= 0) {
        lose(next, "The spark fizzled against the board.");
      }
      return next;
    }

    const tile = getTile(state, x, y);
    next.player = { x, y };
    next.moves += 1;
    next.energy = Math.max(0, next.energy - 1);
    next.score += 3;
    next.message = "Spark advanced.";
    next.lastEvent = "move";

    if (GATES[tile]) {
      next.score += 18;
      next.message = `${capitalize(GATES[tile])} gate opened.`;
      next.lastEvent = "gate";
    }

    if (tile === "F") {
      const key = cellKey(x, y);
      if (!next.collected[key]) {
        next.collected[key] = true;
        next.remaining -= 1;
        next.score += 140 + Math.round(next.energy);
        next.phase = 1 + Math.floor((next.board.fuses.length - next.remaining) / 2);
        next.message = next.remaining === 0 ? "Final fuse live. Relay unlocked." : "Charge fuse captured.";
        next.lastEvent = "fuse";
      }
    }

    if (tile === "~") {
      if (isSurgeActive(state, x, y)) {
        next.energy = Math.max(0, next.energy - 18);
        next.message = "Active surge drained the spark.";
        next.lastEvent = "surge";
      } else {
        next.score += 12;
        next.message = "Surge lane crossed while quiet.";
        next.lastEvent = "quiet-surge";
      }
    }

    if (tile === "O") {
      next.score += 420 + Math.round(next.energy * 5);
      next.status = "won";
      next.message = "Relay complete.";
      next.lastEvent = "won";
    }

    if (next.energy <= 0 && next.status === "playing") {
      lose(next, "The spark ran out of energy.");
    }

    return next;
  }

  function tick(state, deltaSeconds) {
    if (state.status !== "playing") {
      return state;
    }

    const next = copyState(state);
    const delta = Math.max(0, Math.min(deltaSeconds, 0.2));
    next.elapsed += delta;
    next.surgeClock += delta;
    next.energy = Math.max(0, next.energy - delta * (0.42 + next.phase * 0.06));

    if (next.energy <= 0) {
      lose(next, "The spark faded before the relay closed.");
    }

    return next;
  }

  function lose(state, message) {
    state.status = "lost";
    state.energy = 0;
    state.message = message;
    state.lastEvent = "lost";
  }

  function restart() {
    return createGame();
  }

  function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  const api = {
    POLARITIES,
    DIRECTIONS,
    GATES,
    BASE_MAP,
    cellKey,
    canEnter,
    createGame,
    currentPolarity,
    cyclePolarity,
    getTile,
    isSurgeActive,
    move,
    parseBoard,
    restart,
    setPolarity,
    tick,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  global.FluxlineCore = api;
})(typeof window !== "undefined" ? window : globalThis);
