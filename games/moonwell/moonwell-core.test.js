const assert = require("node:assert/strict");
const {
  createGame,
  movePlayer,
  updateGame,
} = require("./moonwell-core.js");

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

test("movePlayer clamps the relay to the board and keeps it out of craters", () => {
  const game = createGame({ seed: 4 });

  game.player.x = 0;
  game.player.y = 0;
  movePlayer(game, -1, 0);
  assert.equal(game.player.x, 0);
  assert.equal(game.player.y, 0);

  const crater = game.craters[0];
  game.player.x = crater.x;
  game.player.y = crater.y - 1;
  movePlayer(game, 0, 1);
  assert.equal(game.player.x, crater.x);
  assert.equal(game.player.y, crater.y - 1);
});

test("movePlayer charges a moonwell and rewards energy when the relay enters it", () => {
  const game = createGame({ seed: 8 });
  const well = game.wells[0];

  game.player.x = well.x - 1;
  game.player.y = well.y;
  game.energy = 58;

  movePlayer(game, 1, 0);

  assert.equal(well.charged, true);
  assert.equal(game.chargedWells, 1);
  assert.equal(game.score, 90);
  assert.equal(game.energy, 70);
  assert.equal(game.events[game.events.length - 1].type, "well");
});

test("updateGame drains energy and shadow contact causes a cooldown hit", () => {
  const game = createGame({ seed: 12 });
  const shadow = game.shadows[0];

  game.player.x = shadow.x;
  game.player.y = shadow.y;
  game.energy = 50;

  updateGame(game, 0.5);

  assert.equal(game.energy, 35);
  assert.ok(game.invulnerableUntil > game.time);
  assert.equal(game.events[game.events.length - 1].type, "shadow");

  const energyAfterHit = game.energy;
  updateGame(game, 0.1);
  assert.ok(game.energy < energyAfterHit);
  assert.ok(game.energy > energyAfterHit - 6);
});

test("updateGame advances to a harder phase after every moonwell is charged", () => {
  const game = createGame({ seed: 21 });

  game.wells.forEach((well) => {
    well.charged = true;
  });
  game.chargedWells = game.totalWells;

  updateGame(game, 0.1);

  assert.equal(game.phase, 2);
  assert.equal(game.state, "playing");
  assert.equal(game.chargedWells, 0);
  assert.equal(game.totalWells, 6);
  assert.ok(game.shadows.length > 2);
});
