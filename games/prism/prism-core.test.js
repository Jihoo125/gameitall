const assert = require("node:assert/strict");
const {
  createGame,
  movePlayer,
  updateGame,
} = require("./prism-core.js");

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

test("movePlayer clamps the courier to the board and blocks walls", () => {
  const game = createGame({ seed: 3 });

  game.player.x = 0;
  game.player.y = 0;
  movePlayer(game, -1, 0);
  assert.equal(game.player.x, 0);

  const wall = game.blocks[0];
  game.player.x = wall.x;
  game.player.y = wall.y - 1;
  movePlayer(game, 0, 1);
  assert.equal(game.player.y, wall.y - 1);
});

test("movePlayer picks up a prism when the courier enters its cell", () => {
  const game = createGame({ seed: 7 });
  const prism = game.prisms[0];

  game.player.x = prism.x - 1;
  game.player.y = prism.y;

  movePlayer(game, 1, 0);

  assert.equal(prism.collected, true);
  assert.equal(game.carrying, 1);
  assert.equal(game.score, 45);
});

test("movePlayer unloads carried prisms at the gate", () => {
  const game = createGame({ seed: 11 });

  game.player.x = game.gate.x;
  game.player.y = game.gate.y - 1;
  game.carrying = 2;

  movePlayer(game, 0, 1);

  assert.equal(game.carrying, 0);
  assert.equal(game.delivered, 2);
  assert.equal(game.score, 180);
});

test("updateGame spends a battery on drone contact and grants invulnerability", () => {
  const game = createGame({ seed: 17 });
  const drone = game.drones[0];

  drone.x = game.player.x;
  drone.y = game.player.y;

  updateGame(game, 0.1);

  assert.equal(game.battery, 2);
  assert.ok(game.invulnerableUntil > game.time);

  updateGame(game, 0.1);
  assert.equal(game.battery, 2);
});

test("updateGame advances to the next district after every prism is delivered", () => {
  const game = createGame({ seed: 23 });

  game.prisms.forEach((prism) => {
    prism.collected = true;
  });
  game.delivered = game.totalPrisms;

  updateGame(game, 0.1);

  assert.equal(game.district, 2);
  assert.equal(game.delivered, 0);
  assert.equal(game.totalPrisms, 6);
  assert.equal(game.state, "playing");
  assert.ok(game.prisms.some((prism) => !prism.collected));
});
