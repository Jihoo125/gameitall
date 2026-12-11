const assert = require("node:assert/strict");
const { connections, createGame, lightNetwork, rotateTile } = require("./lantern-lines-core.js");

function test(name, fn) { try { fn(); console.log(`ok - ${name}`); } catch (error) { console.error(`not ok - ${name}`); throw error; } }

test("rotating a corner changes its available ports", () => {
  const game = createGame(0); const tile = game.tiles[0][2];
  const before = connections(tile).join(""); rotateTile(game, 2, 0);
  assert.notEqual(connections(tile).join(""), before);
});
test("source tile cannot be rotated", () => {
  const game = createGame(1); assert.equal(rotateTile(game, 0, 0), false); assert.equal(game.moves, 0);
});
test("a deliberately connected board lights every lantern", () => {
  const game = createGame(0);
  game.tiles.flat().forEach((tile) => { tile.rotation = 0; });
  game.tiles[0][1].rotation = 1; game.tiles[0][2].rotation = 1; game.tiles[0][3].rotation = 1;
  game.tiles[1][0].rotation = 0; game.tiles[2][0].rotation = 0; game.tiles[3][0].rotation = 1;
  game.tiles[3][1].rotation = 1; game.tiles[3][2].rotation = 1; game.tiles[3][3].rotation = 1; game.tiles[3][4].rotation = 2;
  game.tiles[4][0].rotation = 1; game.tiles[4][4].rotation = 1;
  lightNetwork(game);
  assert.equal(game.solved, true);
});
