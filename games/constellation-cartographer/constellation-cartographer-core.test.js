const assert = require("node:assert/strict");
const core = require("./constellation-cartographer-core.js");

function test(name, fn) { try { fn(); console.log(`ok - ${name}`); } catch (error) { console.error(`not ok - ${name}`); throw error; } }

test("a correct path completes the current constellation", () => {
  const game = core.createGame();
  core.currentMap(game).order.forEach((star) => core.selectStar(game, star));
  assert.equal(game.complete, true);
  assert.equal(game.path.length, 5);
});

test("a wrong star clears progress and records a mistake", () => {
  const game = core.createGame();
  core.selectStar(game, 0);
  const result = core.selectStar(game, 3);
  assert.equal(result.type, "mistake");
  assert.deepEqual(game.path, []);
  assert.equal(game.mistakes, 1);
});

test("nextMap wraps after the final map and resets state", () => {
  const game = core.createGame();
  game.mapIndex = core.MAPS.length - 1;
  game.path = [0, 1];
  game.complete = true;
  core.nextMap(game);
  assert.equal(game.mapIndex, 0);
  assert.equal(game.path.length, 0);
  assert.equal(game.complete, false);
});
