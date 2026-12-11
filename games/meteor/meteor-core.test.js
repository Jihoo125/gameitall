/* Node tests for meteor-core.js — run: node meteor-core.test.js */
const assert = require("node:assert/strict");
const Core = require("./meteor-core.js");

const {
  W, H, PLAYER_HIT_R, GRAZE_R, START_LIVES, START_BOMBS, MAX_BULLETS,
  DIFFICULTIES, createGame, startGame, updateGame, spawnBullet, emitPattern,
  Patterns, spawnEnemy, useBomb, doContinue, playerHit, damageBoss, startBoss,
  poolAlloc, poolRelease, makePool, bulletFactory
} = Core;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

const NO_INPUT = {};
function fresh(difficulty, seed) {
  const s = createGame({ difficulty: difficulty || "normal", seed: seed == null ? 42 : seed });
  startGame(s);
  s.stage = []; // isolate: no timeline spawns unless a test wants them
  s.stageIndex = 0;
  return s;
}
function tick(s, seconds, input) {
  const step = 1 / 60;
  for (let t = 0; t < seconds; t += step) updateGame(s, step, input || NO_INPUT);
}

/* ---------- pools ---------- */

test("pool alloc/release reuses slots and respects capacity", () => {
  const pool = makePool(3, bulletFactory);
  const a = poolAlloc(pool);
  const b = poolAlloc(pool);
  const c = poolAlloc(pool);
  assert.equal(pool.count, 3);
  assert.equal(poolAlloc(pool), null);
  poolRelease(pool, 0);
  assert.equal(pool.count, 2);
  assert.equal(a.active, false);
  const d = poolAlloc(pool);
  assert.equal(d, a, "released slot is reused");
  assert.ok(b.active && c.active && d.active);
});

test("bullet pool caps at MAX_BULLETS without throwing", () => {
  const s = fresh();
  for (let i = 0; i < MAX_BULLETS + 500; i += 1) {
    spawnBullet(s, 100, 100, i * 0.01, 50, { life: 999 });
  }
  assert.equal(s.bullets.count, MAX_BULLETS);
});

/* ---------- patterns ---------- */

test("ring emits evenly spaced full-circle bullets", () => {
  const s = fresh();
  const n = Patterns.ring(s, 200, 200, { count: 8, speed: 100, scaled: false });
  assert.equal(n, 8);
  const angles = [];
  for (let i = 0; i < s.bullets.count; i += 1) angles.push(s.bullets.items[i].angle);
  angles.sort((x, y) => x - y);
  for (let i = 1; i < angles.length; i += 1) {
    assert.ok(Math.abs(angles[i] - angles[i - 1] - Math.PI / 4) < 1e-9);
  }
});

test("fan spreads symmetrically around base angle", () => {
  const s = fresh();
  emitPattern(s, 200, 200, { count: 5, spread: 1.0, angle: Math.PI / 2, speed: 100, scaled: false });
  const angles = [];
  for (let i = 0; i < s.bullets.count; i += 1) angles.push(s.bullets.items[i].angle);
  angles.sort((x, y) => x - y);
  assert.ok(Math.abs(angles[0] - (Math.PI / 2 - 0.5)) < 1e-9);
  assert.ok(Math.abs(angles[4] - (Math.PI / 2 + 0.5)) < 1e-9);
});

test("aimed pattern targets the player position", () => {
  const s = fresh();
  s.player.x = 200; s.player.y = 500;
  Patterns.aimed(s, 200, 100, { count: 1, speed: 100, scaled: false });
  const b = s.bullets.items[0];
  assert.ok(Math.abs(b.angle - Math.PI / 2) < 1e-9, "straight down at player below");
});

test("rings option creates concentric speed layers", () => {
  const s = fresh();
  Patterns.ring(s, 200, 200, { count: 4, rings: 3, ringStep: 30, speed: 100, scaled: false });
  assert.equal(s.bullets.count, 12);
  const speeds = new Set();
  for (let i = 0; i < s.bullets.count; i += 1) speeds.add(Math.round(s.bullets.items[i].speed));
  assert.deepEqual([...speeds].sort((a, b) => a - b), [100, 130, 160]);
});

test("difficulty scales bullet speed and density", () => {
  const easy = fresh("easy");
  const lunatic = fresh("lunatic");
  spawnBullet(easy, 100, 100, 0, 100);
  spawnBullet(lunatic, 100, 100, 0, 100);
  assert.ok(Math.abs(easy.bullets.items[0].speed - 75) < 1e-9);
  assert.ok(Math.abs(lunatic.bullets.items[0].speed - 135) < 1e-9);
  const ne = Patterns.ring(easy, 100, 100, { count: 10, speed: 100 });
  const nl = Patterns.ring(lunatic, 100, 100, { count: 10, speed: 100 });
  assert.equal(ne, 6);
  assert.equal(nl, 15);
});

test("acceleration and maxSpeed clamp work", () => {
  const s = fresh();
  spawnBullet(s, 240, 100, Math.PI / 2, 50, { accel: 200, maxSpeed: 150, life: 99 });
  tick(s, 2);
  const b = s.bullets.items[0];
  assert.ok(b.speed <= 150 + 1e-6, "capped at maxSpeed");
  assert.ok(b.speed > 100, "accelerated");
});

test("turn rotates trajectory", () => {
  const s = fresh();
  spawnBullet(s, 240, 300, 0, 100, { turn: 1.0, life: 99 });
  tick(s, 1);
  const b = s.bullets.items[0];
  assert.ok(Math.abs(b.angle - 1.0) < 0.02);
});

test("bullets expire by lifetime and offscreen", () => {
  const s = fresh();
  spawnBullet(s, 240, 300, 0, 10, { life: 0.5 });
  spawnBullet(s, 470, 300, 0, 500, { life: 99 });
  tick(s, 1.2);
  assert.equal(s.bullets.count, 0);
});

/* ---------- player ---------- */

test("8-directional movement is normalized and focus slows", () => {
  const s = fresh();
  s.player.x = 240; s.player.y = 300;
  tick(s, 0.5, { right: true });
  const straight = s.player.x - 240;
  s.player.x = 240; s.player.y = 300;
  tick(s, 0.5, { right: true, up: true });
  const diag = s.player.x - 240;
  assert.ok(Math.abs(diag - straight * Math.SQRT1_2) < 2, "diagonal normalized");
  s.player.x = 240;
  tick(s, 0.5, { right: true, focus: true });
  const focused = s.player.x - 240;
  assert.ok(focused < straight * 0.6, "focus is slower");
});

test("player is clamped to the playfield", () => {
  const s = fresh();
  tick(s, 5, { left: true, up: true });
  assert.ok(s.player.x >= 10 && s.player.y >= 16);
});

test("continuous fire spawns shots while held", () => {
  const s = fresh();
  tick(s, 0.5, { shoot: true });
  assert.ok(s.shots.count > 0);
  const before = s.score;
  assert.ok(before >= 0);
});

test("hitbox is much smaller than graze radius", () => {
  assert.ok(PLAYER_HIT_R < 4);
  assert.ok(GRAZE_R > PLAYER_HIT_R * 5);
});

test("bullet inside hitbox kills; bullet at graze range only grazes", () => {
  const s = fresh();
  s.player.invuln = 0;
  s.player.x = 240; s.player.y = 300;
  // graze-range bullet moving away so it never reaches the hitbox
  spawnBullet(s, 240 + PLAYER_HIT_R + 10, 300, 0, 200, { r: 4, life: 99 });
  tick(s, 0.05);
  assert.equal(s.graze, 1);
  assert.equal(s.player.dead, false);
  // now a direct hit
  spawnBullet(s, 240, 300 - 8, Math.PI / 2, 300, { r: 4, life: 99 });
  tick(s, 0.1);
  assert.ok(s.player.dead || s.player.lives < START_LIVES, "player was hit");
});

test("graze counts each bullet only once", () => {
  const s = fresh();
  s.player.invuln = 0;
  s.player.x = 240; s.player.y = 300;
  spawnBullet(s, 255, 300, Math.PI / 2, 1, { r: 4, life: 99 }); // sits in graze band
  tick(s, 1.0);
  assert.equal(s.graze, 1);
});

test("death resolves after deathbomb window: life lost, bullets cleared, invuln granted", () => {
  const s = fresh();
  s.player.invuln = 0;
  playerHit(s);
  assert.equal(s.player.dead, true);
  spawnBullet(s, 100, 100, 1, 50, { life: 99 });
  tick(s, 0.3);
  assert.equal(s.player.lives, START_LIVES - 1);
  assert.equal(s.bullets.count, 0);
  assert.ok(s.player.invuln > 1);
  assert.equal(s.player.dead, false);
});

test("deathbomb cancels death and spends a bomb", () => {
  const s = fresh();
  s.player.invuln = 0;
  playerHit(s);
  assert.ok(useBomb(s));
  assert.equal(s.player.dead, false);
  assert.equal(s.player.bombs, START_BOMBS - 1);
  assert.equal(s.player.lives, START_LIVES);
  assert.ok(s.bombTime > 0);
});

test("invulnerability prevents repeated hits", () => {
  const s = fresh();
  s.player.invuln = 0;
  playerHit(s);
  tick(s, 0.3); // resolve
  const lives = s.player.lives;
  playerHit(s); // still invulnerable
  assert.equal(s.player.dead, false);
  assert.equal(s.player.lives, lives);
});

test("bomb clears bullets within expanding radius and grants i-frames", () => {
  const s = fresh();
  s.player.invuln = 0;
  s.player.x = 240; s.player.y = 300;
  for (let i = 0; i < 30; i += 1) spawnBullet(s, 240 + (i % 6) * 10 - 25, 300 + Math.floor(i / 6) * 10 - 20, 1, 5, { life: 99 });
  assert.ok(useBomb(s));
  tick(s, 1.3);
  assert.equal(s.bullets.count, 0);
  assert.ok(s.player.invuln > 0);
  assert.equal(s.player.bombs, START_BOMBS - 1);
});

test("no bombs left means no bomb", () => {
  const s = fresh();
  s.player.bombs = 0;
  s.player.invuln = 0;
  assert.equal(useBomb(s), false);
});

/* ---------- enemies ---------- */

test("fairy fires aimed bullets on its track schedule", () => {
  const s = fresh();
  spawnEnemy(s, "fairy", 240, 120, { tier: 0, path: { type: "swoop", dir: 1, holdY: 120, hold: 5 } });
  tick(s, 2.5);
  assert.ok(s.bullets.count > 0, "fairy shot at player");
});

test("player shots kill enemies and award score + drops", () => {
  const s = fresh();
  const e = spawnEnemy(s, "fairy", 240, 200, { tier: 0 });
  e.attacks = null;
  e.path = null;
  const scoreBefore = s.score;
  s.player.x = 240; s.player.y = 400;
  tick(s, 2.5, { shoot: true });
  assert.equal(s.enemies.count, 0, "enemy destroyed");
  assert.ok(s.score > scoreBefore);
});

test("meteors drift downward and despawn offscreen", () => {
  const s = fresh();
  spawnEnemy(s, "meteor", 240, 590, { vy: 200, r: 10 });
  tick(s, 1);
  assert.equal(s.enemies.count, 0);
});

/* ---------- bosses ---------- */

test("boss enters, becomes vulnerable, and takes damage", () => {
  const s = fresh();
  startBoss(s, "mid");
  assert.ok(s.boss.entering);
  assert.ok(s.stagePaused);
  tick(s, 3);
  assert.equal(s.boss.entering, false);
  const hp = s.boss.hp;
  damageBoss(s, 50);
  assert.equal(s.boss.hp, hp - 50);
});

test("boss phase advances on HP depletion with bullet clear", () => {
  const s = fresh();
  startBoss(s, "mid");
  tick(s, 3);
  spawnBullet(s, 100, 100, 1, 50, { life: 99 });
  damageBoss(s, s.boss.hp + 1);
  assert.equal(s.boss.phase, 1);
  assert.equal(s.bullets.count, 0);
  assert.ok(s.boss.phases[1].spell);
  assert.ok(s.boss.invuln > 0);
  assert.ok(s.events.some((e) => e.type === "spell"));
});

test("boss phase advances on timeout", () => {
  const s = fresh();
  startBoss(s, "mid");
  tick(s, 3);
  s.boss.timer = 0.05;
  tick(s, 0.2);
  assert.equal(s.boss.phase, 1);
});

test("spell capture bonus requires clean spell (no bomb/death)", () => {
  const clean = fresh();
  startBoss(clean, "mid");
  tick(clean, 3);
  damageBoss(clean, clean.boss.hp + 1); // phase 0 non-spell -> phase 1 spell
  clean.boss.invuln = 0; // skip transition grace for the test
  const scoreBefore = clean.score;
  damageBoss(clean, clean.boss.hp + 1); // capture spell cleanly
  assert.ok(clean.score - scoreBefore >= 30000, "capture bonus awarded");

  const dirty = fresh();
  startBoss(dirty, "mid");
  tick(dirty, 3);
  damageBoss(dirty, dirty.boss.hp + 1);
  dirty.boss.invuln = 0;
  useBomb(dirty); // dirties the spell
  const dBefore = dirty.score;
  damageBoss(dirty, dirty.boss.hp + 1);
  assert.ok(dirty.score - dBefore < 30000, "no capture bonus after bomb");
});

test("final boss defeat triggers victory and unpauses stage", () => {
  const s = fresh();
  startBoss(s, "final");
  tick(s, 3);
  for (let i = 0; i < 4; i += 1) {
    s.boss.invuln = 0;
    damageBoss(s, s.boss.hp + 1);
    if (!s.boss) break;
  }
  assert.equal(s.status, "victory");
  assert.equal(s.boss, null);
  assert.ok(s.events.some((e) => e.type === "victory"));
});

test("final boss has 4 phases with escalating HP and named spells", () => {
  const s = fresh();
  startBoss(s, "final");
  const ph = s.boss.phases;
  assert.equal(ph.length, 4);
  for (let i = 1; i < ph.length; i += 1) assert.ok(ph[i].hp > ph[i - 1].hp);
  assert.ok(ph[1].spell && ph[2].spell && ph[3].spell);
  assert.ok(ph[3].name.includes("Lunatic"));
});

test("boss attacks actually emit dense patterns", () => {
  const s = fresh("lunatic");
  startBoss(s, "final");
  tick(s, 3); // finish entrance
  s.boss.phase = 3;
  const ph = s.boss.phases[3];
  s.boss.hp = s.boss.maxHp = ph.hp;
  s.boss.timer = ph.time;
  s.boss.tracks = ph.tracks.map((d) => Object.assign({}, d, { timer: null, n: 0, done: false }));
  s.player.invuln = 999;
  tick(s, 6);
  assert.ok(s.bullets.count > 300, `expected dense pattern, got ${s.bullets.count}`);
});

/* ---------- lives / continues / game over ---------- */

test("losing all lives offers continue, then game over after limit", () => {
  const s = fresh();
  for (let i = 0; i < START_LIVES; i += 1) {
    s.player.invuln = 0;
    playerHit(s);
    tick(s, 0.3);
  }
  assert.equal(s.status, "continue");
  doContinue(s);
  assert.equal(s.status, "playing");
  assert.equal(s.player.lives, START_LIVES);
  assert.equal(s.continues, 1);
  assert.ok(s.usedContinue);
  // burn through remaining continues
  while (s.status !== "gameover") {
    for (let i = 0; i < START_LIVES; i += 1) {
      s.player.invuln = 0;
      playerHit(s);
      tick(s, 0.3);
      if (s.status !== "playing") break;
    }
    if (s.status === "continue") doContinue(s);
  }
  assert.equal(s.continues, Core.MAX_CONTINUES);
  assert.equal(s.status, "gameover");
});

/* ---------- items & power ---------- */

test("power items raise power up to 4 and convert to score at max", () => {
  const s = fresh();
  s.player.x = 240; s.player.y = 300;
  for (let i = 0; i < 20; i += 1) Core.spawnItem(s, 240, 295, 0);
  tick(s, 0.3);
  assert.equal(s.player.power, 4);
  const score = s.score;
  Core.spawnItem(s, 240, 295, 0);
  tick(s, 0.3);
  assert.ok(s.score > score);
});

/* ---------- stage flow & determinism ---------- */

test("full stage timeline runs to final boss and victory (scripted play)", () => {
  const s = createGame({ difficulty: "easy", seed: 7 });
  startGame(s);
  s.player.invuln = 1e9; // invincible observer
  let sawMid = false, sawFinal = false;
  for (let t = 0; t < 400 && s.status === "playing"; t += 1 / 60) {
    updateGame(s, 1 / 60, { shoot: true });
    if (s.boss) {
      if (s.boss.which === "mid") sawMid = true;
      if (s.boss.which === "final") sawFinal = true;
      if (!s.boss.entering) {
        s.boss.invuln = 0;
        damageBoss(s, 400); // fast-forward boss HP each frame
      }
    }
  }
  assert.ok(sawMid, "mid-boss appeared");
  assert.ok(sawFinal, "final boss appeared");
  assert.equal(s.status, "victory");
});

test("same seed produces identical simulation", () => {
  function run() {
    const s = createGame({ difficulty: "normal", seed: 99 });
    startGame(s);
    s.player.invuln = 1e9;
    for (let t = 0; t < 30; t += 1 / 60) updateGame(s, 1 / 60, { shoot: true, right: t % 4 < 2 });
    return { score: s.score, bullets: s.bullets.count, enemies: s.enemies.count, x: s.player.x, graze: s.graze };
  }
  assert.deepEqual(run(), run());
});

test("updateGame is safe on non-playing states", () => {
  const s = fresh();
  s.status = "gameover";
  updateGame(s, 0.016, {});
  s.status = "victory";
  updateGame(s, 0.016, {});
  assert.ok(true);
});

console.log(`\n${passed} tests passed`);