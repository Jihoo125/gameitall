const assert = require("node:assert/strict");
const {
  ANGLE_HIT_WINDOW,
  createGame,
  moveLane,
  updateGame,
} = require("./aurora-core.js");

function cloneGame(game) {
  return JSON.parse(JSON.stringify(game));
}

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

test("moveLane clamps the comet to the available orbit lanes", () => {
  const game = createGame({ seed: 3 });

  moveLane(game, -10);
  assert.equal(game.player.lane, 0);

  moveLane(game, 10);
  assert.equal(game.player.lane, game.lanes.length - 1);
});

test("updateGame collects a seed when the comet crosses its lane and angle", () => {
  const game = createGame({ seed: 7 });
  const seed = game.items.find((item) => item.type === "seed");

  game.player.lane = seed.lane;
  game.player.angle = seed.angle - ANGLE_HIT_WINDOW / 2;

  updateGame(game, 0.12);

  assert.equal(seed.collected, true);
  assert.equal(game.score, 120);
  assert.equal(game.combo, 1);
  assert.equal(game.collectedSeeds, 1);
  assert.equal(game.shields, 3);
});

test("updateGame spends a shield on hazard contact and gives brief invulnerability", () => {
  const game = createGame({ seed: 11 });
  const hazard = game.items.find((item) => item.type === "hazard");

  game.player.lane = hazard.lane;
  game.player.angle = hazard.angle - ANGLE_HIT_WINDOW / 2;

  updateGame(game, 0.12);
  assert.equal(hazard.collected, true);
  assert.equal(game.shields, 2);
  assert.equal(game.combo, 0);
  assert.ok(game.invulnerableUntil > game.time);

  const afterHit = cloneGame(game);
  const nextHazard = game.items.find((item) => item.type === "hazard" && !item.collected);
  nextHazard.lane = game.player.lane;
  nextHazard.angle = game.player.angle;

  updateGame(game, 0.01);
  assert.equal(game.shields, afterHit.shields);
});

test("updateGame advances to the next wave after all seeds are collected", () => {
  const game = createGame({ seed: 17 });

  game.items
    .filter((item) => item.type === "seed")
    .forEach((seed) => {
      seed.collected = true;
    });

  game.collectedSeeds = game.totalSeeds;
  updateGame(game, 0.1);

  assert.equal(game.wave, 2);
  assert.equal(game.collectedSeeds, 0);
  assert.equal(game.totalSeeds, 8);
  assert.equal(game.state, "playing");
  assert.ok(game.items.some((item) => item.type === "seed" && !item.collected));
});
