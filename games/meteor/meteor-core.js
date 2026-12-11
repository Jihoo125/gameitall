/* Meteor Dodge — danmaku core simulation.
 * Pure logic, no DOM. Shared by the browser shell (window.MeteorCore)
 * and node tests (module.exports), following the aurora-core pattern.
 */
(function attachMeteorCore(root) {
  "use strict";

  const TAU = Math.PI * 2;
  const W = 480, H = 600;
  const STEP = 1 / 120;               // fixed substep for determinism
  const MAX_BULLETS = 2200;
  const MAX_SHOTS = 96;
  const MAX_PARTICLES = 420;
  const MAX_ENEMIES = 40;
  const MAX_ITEMS = 60;

  const PLAYER_SPEED = 265;
  const FOCUS_SPEED = 112;
  const PLAYER_HIT_R = 2.5;           // tiny hitbox vs ~14px visual ship
  const GRAZE_R = 24;
  const FIRE_INTERVAL = 0.085;
  const SHOT_SPEED = 620;
  const SHOT_DAMAGE = 4;
  const INVULN_TIME = 2.5;
  const DEATHBOMB_WINDOW = 0.14;      // seconds to bomb after being hit
  const BOMB_DURATION = 1.1;
  const BOMB_RADIUS = 300;
  const START_LIVES = 3;
  const START_BOMBS = 3;
  const MAX_CONTINUES = 3;
  const GRAZE_SCORE = 500;

  const DIFFICULTIES = {
    easy:    { label: "Easy",    speed: 0.75, density: 0.6, rate: 0.75, hp: 0.7 },
    normal:  { label: "Normal",  speed: 1.0,  density: 1.0, rate: 1.0,  hp: 1.0 },
    hard:    { label: "Hard",    speed: 1.18, density: 1.25, rate: 1.2, hp: 1.25 },
    lunatic: { label: "Lunatic", speed: 1.35, density: 1.5, rate: 1.45, hp: 1.5 }
  };
  const DIFF_ORDER = ["easy", "normal", "hard", "lunatic"];

  /* Bullet appearance ids: shape + palette index, resolved by the renderer. */
  const COLORS = ["red", "pink", "purple", "blue", "cyan", "green", "yellow", "orange", "white"];
  const SHAPES = ["orb", "rice", "ring", "bigorb", "kunai", "star"];

  function createRandom(seed) {
    let value = seed >>> 0;
    return function random() {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  /* ---------- object pools ---------- */

  function makePool(size, factory) {
    const items = new Array(size);
    for (let i = 0; i < size; i += 1) { items[i] = factory(); items[i].active = false; }
    return { items, count: 0, size };
  }

  function poolAlloc(pool) {
    if (pool.count >= pool.size) return null;
    const item = pool.items[pool.count];
    pool.count += 1;
    item.active = true;
    return item;
  }

  function poolRelease(pool, index) {
    const last = pool.count - 1;
    const item = pool.items[index];
    item.active = false;
    pool.items[index] = pool.items[last];
    pool.items[last] = item;
    pool.count = last;
  }

  function poolClear(pool) {
    for (let i = 0; i < pool.count; i += 1) pool.items[i].active = false;
    pool.count = 0;
  }

  function bulletFactory() {
    return { active: false, x: 0, y: 0, vx: 0, vy: 0, speed: 0, angle: 0, accel: 0, turn: 0,
      maxSpeed: 0, minSpeed: 0, r: 4, shape: 0, color: 0, age: 0, life: 0, grazed: false,
      waveAmp: 0, waveFreq: 0, baseAngle: 0, spin: 0, delay: 0, scoreOnClear: true };
  }
  function shotFactory() {
    return { active: false, x: 0, y: 0, vx: 0, vy: 0, damage: SHOT_DAMAGE, homing: false };
  }
  function particleFactory() {
    return { active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, size: 0, color: 0, kind: 0 };
  }
  function enemyFactory() {
    return { active: false, kind: "", x: 0, y: 0, vx: 0, vy: 0, r: 12, hp: 1, maxHp: 1,
      age: 0, spin: 0, seed: 0, score: 0, powerDrop: 0, bigDrop: 0,
      path: null, pathT: 0, fireTimer: 0, fireIndex: 0, attacks: null, exitY: 0, flash: 0 };
  }
  function itemFactory() {
    return { active: false, x: 0, y: 0, vy: 0, kind: 0 }; // 0 power, 1 point, 2 big power
  }

  /* ---------- bullet spawning & patterns ---------- */

  function spawnBullet(state, x, y, angle, speed, opts) {
    const b = poolAlloc(state.bullets);
    if (!b) return null;
    const d = state.diff;
    const o = opts || {};
    b.x = x; b.y = y;
    b.angle = angle;
    b.baseAngle = angle;
    b.speed = speed * (o.raw ? 1 : d.speed);
    b.vx = Math.cos(angle) * b.speed;
    b.vy = Math.sin(angle) * b.speed;
    b.accel = (o.accel || 0) * d.speed;
    b.turn = o.turn || 0;
    b.maxSpeed = (o.maxSpeed || 0) * d.speed;
    b.minSpeed = (o.minSpeed || 0) * d.speed;
    b.r = o.r || 4;
    b.shape = o.shape != null ? o.shape : 0;
    b.color = o.color != null ? o.color : 0;
    b.age = 0;
    b.life = o.life || 14;
    b.grazed = false;
    b.waveAmp = o.waveAmp || 0;
    b.waveFreq = o.waveFreq || 0;
    b.spin = o.spin || 0;
    b.delay = o.delay || 0;
    b.scoreOnClear = o.scoreOnClear !== false;
    return b;
  }

  function aimAngle(state, x, y) {
    return Math.atan2(state.player.y - y, state.player.x - x);
  }

  /* Scale a count by difficulty density, always at least 1. */
  function dCount(state, n) {
    return Math.max(1, Math.round(n * state.diff.density));
  }

  /* Modular pattern primitives. Every spec supports:
   * count, spread (rad, full fan width), angle | aimed, speed, speedVar,
   * accel, turn, maxSpeed, minSpeed, r, shape, color, life, waveAmp/Freq,
   * rings (concentric speed steps), ringStep, delay, jitter (angle noise).
   * Returns number of bullets emitted. */
  function emitPattern(state, x, y, spec) {
    const rng = state.rng;
    const count = spec.scaled === false ? (spec.count || 1) : dCount(state, spec.count || 1);
    const rings = spec.rings || 1;
    const base = spec.aimed ? aimAngle(state, x, y) : (spec.angle != null ? spec.angle : Math.PI / 2);
    const spread = spec.spread != null ? spec.spread : (spec.full ? TAU : 0);
    const jitter = spec.jitter || 0;
    let emitted = 0;
    for (let ring = 0; ring < rings; ring += 1) {
      const ringSpeed = (spec.speed || 120) + ring * (spec.ringStep || 26);
      const ringOffset = ring * (spec.ringTwist || 0);
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0.5 : i / (spec.full ? count : count - 1);
        let a = base + (t - 0.5) * spread + ringOffset;
        if (spec.full && count > 1) a = base + (i / count) * TAU + ringOffset;
        if (jitter) a += (rng() - 0.5) * jitter;
        const sp = ringSpeed + (spec.speedVar ? (rng() - 0.5) * spec.speedVar : 0);
        const b = spawnBullet(state, x, y, a, sp, spec);
        if (b) {
          if (spec.delayStep) b.delay = ring * spec.delayStep;
          emitted += 1;
        }
      }
    }
    return emitted;
  }

  /* Convenience wrappers used by attack data. */
  const Patterns = {
    ring(state, x, y, spec) {
      return emitPattern(state, x, y, Object.assign({ full: true, spread: TAU }, spec));
    },
    fan(state, x, y, spec) {
      return emitPattern(state, x, y, spec);
    },
    aimed(state, x, y, spec) {
      return emitPattern(state, x, y, Object.assign({ aimed: true }, spec));
    },
    spiral(state, x, y, spec) {
      // one arm tick; caller advances spec.angle by rotationStep each fire
      return emitPattern(state, x, y, spec);
    },
    rain(state, spec) {
      // random meteors/bullets from the top edge
      const rng = state.rng;
      const n = dCount(state, spec.count || 1);
      let emitted = 0;
      for (let i = 0; i < n; i += 1) {
        const x = 20 + rng() * (W - 40);
        const a = Math.PI / 2 + (rng() - 0.5) * (spec.spread || 0.5);
        const sp = (spec.speed || 130) + (rng() - 0.5) * (spec.speedVar || 60);
        if (spawnBullet(state, x, -12, a, sp, spec)) emitted += 1;
      }
      return emitted;
    }
  };

  /* ---------- attack scheduler ----------
   * An attack = list of tracks: { every, delay, times, fn(state, src, track) }.
   * src is the firing enemy/boss (has x, y). Tracks loop while the attack runs. */

  function runTracks(state, src, tracks, dt) {
    for (const tr of tracks) {
      if (tr.done) continue;
      tr.timer = (tr.timer == null ? -(tr.delay || 0) : tr.timer) + dt * state.diff.rate;
      if (tr.timer >= (tr.every || 1)) {
        tr.timer -= (tr.every || 1);
        tr.n = (tr.n || 0) + 1;
        tr.fn(state, src, tr);
        if (tr.times && tr.n >= tr.times) tr.done = true;
      }
    }
  }

  function freshTracks(defs) {
    return defs.map((d) => Object.assign({}, d, { timer: null, n: 0, done: false }));
  }

  /* ---------- particles / effects ---------- */

  function burst(state, x, y, color, n, speed, kind) {
    for (let i = 0; i < n; i += 1) {
      const p = poolAlloc(state.particles);
      if (!p) return;
      const a = state.rng() * TAU;
      const sp = speed * (0.3 + state.rng() * 0.7);
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.age = 0; p.life = 0.35 + state.rng() * 0.4;
      p.size = 2 + state.rng() * 3;
      p.color = color; p.kind = kind || 0;
    }
  }

  function addEvent(state, type, data) {
    // events consumed by the shell each frame (sound, shake, banners)
    if (state.events.length < 40) state.events.push(Object.assign({ type }, data));
  }

  /* ---------- stage script ---------- */

  function fairyAttackSet(tier) {
    // small enemies: simple aimed shots / small fans
    return [
      { every: tier === 0 ? 1.6 : 1.2, delay: 0.4, fn(s, e) {
          Patterns.aimed(s, e.x, e.y, { count: tier === 0 ? 1 : 3, spread: 0.35, speed: 150 + tier * 25, shape: 0, color: tier === 0 ? 3 : 1, r: 4 });
          addEvent(s, "enemyShot");
        } }
    ];
  }

  function weaverAttackSet(variant) {
    if (variant === 0) {
      return [
        { every: 1.5, delay: 0.5, fn(s, e) {
            Patterns.ring(s, e.x, e.y, { count: 10, speed: 110, shape: 0, color: 4, r: 4, angle: e.spin });
            e.spin += 0.35;
            addEvent(s, "enemyShot");
          } }
      ];
    }
    return [
      { every: 0.55, delay: 0.5, fn(s, e) {
          Patterns.fan(s, e.x, e.y, { count: 2, spread: 0.22, aimed: true, speed: 175, shape: 1, color: 6, r: 3.5 });
          addEvent(s, "enemyShot");
        } }
    ];
  }

  /* Wave spawns: paths are simple parametric moves evaluated per-frame. */
  function spawnEnemy(state, kind, x, y, opts) {
    const e = poolAlloc(state.enemies);
    if (!e) return null;
    const o = opts || {};
    const d = state.diff;
    e.kind = kind;
    e.x = x; e.y = y;
    e.vx = o.vx || 0; e.vy = o.vy || 0;
    e.age = 0; e.spin = state.rng() * TAU;
    e.seed = state.rng() * 1000;
    e.path = o.path || null; e.pathT = 0;
    e.fireTimer = 0; e.fireIndex = 0;
    e.flash = 0;
    e.exitY = o.exitY || H + 60;
    if (kind === "fairy") {
      e.r = 11; e.hp = e.maxHp = Math.round(14 * d.hp); e.score = 320;
      e.powerDrop = state.rng() < 0.35 ? 1 : 0;
      e.attacks = freshTracks(fairyAttackSet(o.tier || 0));
    } else if (kind === "weaver") {
      e.r = 15; e.hp = e.maxHp = Math.round(60 * d.hp); e.score = 1200;
      e.powerDrop = 1; e.bigDrop = state.rng() < 0.3 ? 1 : 0;
      e.attacks = freshTracks(weaverAttackSet(o.variant || 0));
    } else if (kind === "meteor") {
      e.r = o.r || 12; e.hp = e.maxHp = Math.round(e.r * 1.6 * d.hp); e.score = 150;
      e.powerDrop = state.rng() < 0.12 ? 1 : 0;
      e.attacks = null; // meteors are hazards, not shooters
    }
    return e;
  }

  /* The stage timeline: array of { at, fn } executed once when stageTime passes. */
  function buildStage() {
    const events = [];
    function at(t, fn) { events.push({ at: t, fn, done: false }); }

    function fairyLine(t, side, n, tier) {
      at(t, (s) => {
        for (let i = 0; i < n; i += 1) {
          const x = side < 0 ? 60 + i * 26 : W - 60 - i * 26;
          spawnEnemy(s, "fairy", x, -20 - i * 34, {
            tier,
            path: { type: "swoop", dir: side, holdY: 130 + (i % 3) * 30, hold: 2.6 }
          });
        }
      });
    }
    function meteorShower(t, n, big) {
      at(t, (s) => {
        for (let i = 0; i < n; i += 1) {
          spawnEnemy(s, "meteor", 20 + s.rng() * (W - 40), -20 - s.rng() * 160, {
            r: big ? 14 + s.rng() * 10 : 8 + s.rng() * 7,
            vy: 90 + s.rng() * 80, vx: (s.rng() - 0.5) * 50
          });
        }
      });
    }
    function weavers(t, n, variant) {
      at(t, (s) => {
        for (let i = 0; i < n; i += 1) {
          spawnEnemy(s, "weaver", W * (i + 1) / (n + 1), -30 - i * 50, {
            variant,
            path: { type: "swoop", dir: i % 2 ? 1 : -1, holdY: 110 + i * 24, hold: 4.5 }
          });
        }
      });
    }

    // --- opening: gentle meteors + first fairies (identity preserved) ---
    meteorShower(1, 5, false);
    meteorShower(4, 6, false);
    fairyLine(6, -1, 5, 0);
    fairyLine(9, 1, 5, 0);
    meteorShower(11, 7, false);
    fairyLine(13, -1, 6, 1);
    fairyLine(15.5, 1, 6, 1);
    meteorShower(17, 6, true);
    weavers(19, 2, 0);
    fairyLine(23, -1, 6, 1);
    fairyLine(24.5, 1, 6, 1);
    meteorShower(26, 8, true);
    weavers(29, 2, 1);
    fairyLine(32, -1, 7, 1);
    fairyLine(33.5, 1, 7, 1);
    meteorShower(35, 8, true);
    weavers(38, 3, 0);
    fairyLine(41, -1, 7, 1);
    fairyLine(42.5, 1, 7, 1);
    meteorShower(44, 9, true);
    weavers(47, 2, 1);
    fairyLine(50, -1, 8, 1);
    fairyLine(51.5, 1, 8, 1);

    // --- mid-boss at ~56s ---
    at(56, (s) => startBoss(s, "mid"));

    // --- second half (times relative; boss gate holds timeline) ---
    at(60, (s) => { s.stageSection = 2; addEvent(s, "section", { text: "Stage 1 — Second Half" }); });
    fairyLine(62, -1, 7, 1);
    fairyLine(63.5, 1, 7, 1);
    weavers(66, 3, 1);
    meteorShower(68, 9, true);
    fairyLine(71, -1, 8, 1);
    fairyLine(72.5, 1, 8, 1);
    weavers(75, 3, 0);
    meteorShower(77, 10, true);
    fairyLine(80, -1, 8, 1);
    fairyLine(81.5, 1, 8, 1);
    weavers(84, 4, 1);
    meteorShower(86, 10, true);
    fairyLine(89, -1, 8, 1);
    fairyLine(90.5, 1, 8, 1);
    weavers(93, 3, 0);
    meteorShower(95, 10, true);

    // --- final boss at ~100s ---
    at(100, (s) => startBoss(s, "final"));

    return events;
  }

  /* ---------- bosses ---------- */

  function bossPhases(which) {
    if (which === "mid") {
      return [
        { name: "", spell: false, hp: 700, time: 32, move: "hover", tracks: [
            { every: 0.9, fn(s, b) {
                Patterns.ring(s, b.x, b.y, { count: 14, speed: 120, angle: b.spin, shape: 0, color: 3, r: 4 });
                b.spin += 0.22;
              } },
            { every: 1.7, delay: 0.6, fn(s, b) {
                Patterns.aimed(s, b.x, b.y, { count: 5, spread: 0.5, speed: 200, shape: 1, color: 1, r: 3.5 });
                addEvent(s, "enemyShot");
              } }
          ] },
        { name: "Star Sign「Falling Star Ring」", spell: true, hp: 950, time: 38, move: "sway", tracks: [
            { every: 1.15, fn(s, b) {
                Patterns.ring(s, b.x, b.y, { count: 18, rings: 2, ringStep: 34, ringTwist: 0.17, speed: 105, angle: b.spin, shape: 2, color: 6, r: 4.5 });
                b.spin += 0.13;
                addEvent(s, "spellTick");
              } },
            { every: 2.3, delay: 1, fn(s, b) {
                Patterns.aimed(s, b.x, b.y, { count: 3, spread: 0.3, speed: 235, shape: 1, color: 0, r: 3.5 });
              } }
          ] }
      ];
    }
    return [
      { name: "", spell: false, hp: 850, time: 30, move: "hover", tracks: [
          { every: 0.62, fn(s, b) {
              // twin spiral arms
              Patterns.spiral(s, b.x, b.y, { count: 3, spread: 0.5, angle: b.spin, speed: 150, shape: 0, color: 2, r: 4 });
              Patterns.spiral(s, b.x, b.y, { count: 3, spread: 0.5, angle: -b.spin + Math.PI, speed: 150, shape: 0, color: 4, r: 4 });
              b.spin += 0.19;
            } },
          { every: 2.1, delay: 0.8, fn(s, b) {
              Patterns.aimed(s, b.x, b.y, { count: 7, spread: 0.7, speed: 210, shape: 1, color: 0, r: 3.5 });
              addEvent(s, "enemyShot");
            } }
        ] },
      { name: "Comet Sign「Spiral Meteor Rain」", spell: true, hp: 1100, time: 42, move: "sway", tracks: [
          { every: 0.16, fn(s, b) {
              // dense rotating streams + falling star rain
              Patterns.spiral(s, b.x, b.y, { count: 3, spread: 0.2, angle: b.spin * 2.4, speed: 150, shape: 1, color: 5, r: 3.5 });
              Patterns.spiral(s, b.x, b.y, { count: 3, spread: 0.2, angle: -b.spin * 2.4 + Math.PI, speed: 150, shape: 1, color: 2, r: 3.5 });
              b.spin += 0.05;
            } },
          { every: 0.85, delay: 0.4, fn(s, b) {
              Patterns.rain(s, { count: 4, speed: 150, speedVar: 70, spread: 0.4, shape: 5, color: 6, r: 5, spin: 3 });
              addEvent(s, "spellTick");
            } },
          { every: 3.2, delay: 2, fn(s, b) {
              Patterns.aimed(s, b.x, b.y, { count: 5, spread: 0.45, speed: 240, shape: 4, color: 0, r: 4.5 });
            } }
        ] },
      { name: "Storm Sign「Overlapping Waves」", spell: true, hp: 1250, time: 44, move: "teleport", tracks: [
          { every: 1.05, fn(s, b) {
              // sinusoidal wave walls from both shoulders
              Patterns.fan(s, b.x - 40, b.y, { count: 9, spread: 1.1, angle: Math.PI / 2, speed: 130, waveAmp: 46, waveFreq: 3.1, shape: 0, color: 3, r: 4 });
              Patterns.fan(s, b.x + 40, b.y, { count: 9, spread: 1.1, angle: Math.PI / 2, speed: 130, waveAmp: -46, waveFreq: 3.1, shape: 0, color: 1, r: 4 });
              addEvent(s, "spellTick");
            } },
          { every: 1.9, delay: 0.9, fn(s, b) {
              Patterns.ring(s, b.x, b.y, { count: 12, speed: 95, accel: 60, maxSpeed: 230, angle: b.spin, shape: 2, color: 7, r: 4.5 });
              b.spin += 0.4;
            } },
          { every: 2.6, delay: 1.4, fn(s, b) {
              Patterns.aimed(s, b.x, b.y, { count: 3, spread: 0.24, speed: 260, shape: 1, color: 6, r: 3.5 });
            } }
        ] },
      { name: "Finale「Lunatic Meteor Shower」", spell: true, hp: 1500, time: 50, move: "sway", tracks: [
          { every: 0.14, fn(s, b) {
              // counter-rotating double spiral, 3 arms each side
              for (let arm = 0; arm < 3; arm += 1) {
                const off = arm * (TAU / 3);
                Patterns.spiral(s, b.x, b.y, { count: 2, spread: 0.12, angle: b.spin * 3 + off, speed: 150, shape: 1, color: 0, r: 3.5 });
                Patterns.spiral(s, b.x, b.y, { count: 2, spread: 0.12, angle: -b.spin * 3 + 1.3 + off, speed: 150, shape: 1, color: 2, r: 3.5 });
              }
              b.spin += 0.045;
            } },
          { every: 1.35, delay: 0.7, fn(s, b) {
              Patterns.ring(s, b.x, b.y, { count: 16, rings: 2, ringStep: 40, ringTwist: 0.2, speed: 100, accel: 34, maxSpeed: 210, angle: b.spin, shape: 2, color: 6, r: 4.5 });
              addEvent(s, "spellTick");
            } },
          { every: 0.75, delay: 0.3, fn(s, b) {
              Patterns.rain(s, { count: 3, speed: 170, speedVar: 90, spread: 0.5, shape: 5, color: 7, r: 5, spin: 4 });
            } },
          { every: 2.8, delay: 1.8, fn(s, b) {
              Patterns.aimed(s, b.x, b.y, { count: 7, spread: 0.6, speed: 255, shape: 4, color: 4, r: 4.5 });
              addEvent(s, "enemyShot");
            } }
        ] }
    ];
  }

  function startBoss(state, which) {
    const phases = bossPhases(which);
    const d = state.diff;
    state.boss = {
      which,
      name: which === "mid" ? "Asteroid Warden" : "Shower Core",
      x: W / 2, y: -60, targetY: 110,
      r: which === "mid" ? 24 : 30,
      phases,
      phase: 0,
      hp: Math.round(phases[0].hp * d.hp),
      maxHp: Math.round(phases[0].hp * d.hp),
      timer: phases[0].time,
      tracks: freshTracks(phases[0].tracks),
      spin: 0,
      age: 0,
      entering: true,
      moveT: 0,
      moveAnchorX: W / 2,
      invuln: 0,
      flash: 0,
      spellActive: phases[0].spell,
      spellClean: true,
      defeated: false
    };
    state.stagePaused = true; // timeline waits for the boss
    addEvent(state, "bossEnter", { name: state.boss.name });
    if (phases[0].spell) announceSpell(state);
  }

  function announceSpell(state) {
    const b = state.boss;
    addEvent(state, "spell", { name: b.phases[b.phase].name });
    b.spellActive = true;
    b.spellClean = true;
  }

  function clearBulletsToScore(state, awardScore) {
    const bl = state.bullets;
    for (let i = bl.count - 1; i >= 0; i -= 1) {
      const b = bl.items[i];
      if (awardScore && b.scoreOnClear) {
        state.score += 10;
        spawnItem(state, b.x, b.y, 1);
      }
      burst(state, b.x, b.y, b.color, 1, 40, 1);
      poolRelease(bl, i);
    }
  }

  function nextPhase(state) {
    const b = state.boss;
    const wasSpell = b.phases[b.phase].spell;
    if (wasSpell && b.spellClean) {
      const bonus = Math.round(30000 * (b.phase + 1) * state.diff.rate);
      state.score += bonus;
      addEvent(state, "spellCapture", { name: b.phases[b.phase].name, bonus });
    } else if (wasSpell) {
      addEvent(state, "spellBonus", { name: b.phases[b.phase].name });
    }
    clearBulletsToScore(state, true);
    burst(state, b.x, b.y, 8, 26, 0);
    addEvent(state, "phaseBreak", { x: b.x, y: b.y });
    b.phase += 1;
    if (b.phase >= b.phases.length) {
      defeatBoss(state);
      return;
    }
    const ph = b.phases[b.phase];
    b.hp = b.maxHp = Math.round(ph.hp * state.diff.hp);
    b.timer = ph.time;
    b.tracks = freshTracks(ph.tracks);
    b.invuln = 1.2;
    b.spellActive = false;
    b.moveT = 0;
    b.moveAnchorX = W / 2;
    if (ph.spell) announceSpell(state);
    else addEvent(state, "bossPhase", { index: b.phase });
  }

  function defeatBoss(state) {
    const b = state.boss;
    const bonus = b.which === "mid" ? 20000 : 100000;
    state.score += Math.round(bonus * state.diff.rate);
    burst(state, b.x, b.y, 8, 40, 0);
    burst(state, b.x, b.y, 6, 30, 0);
    addEvent(state, "bossDown", { which: b.which, x: b.x, y: b.y });
    clearBulletsToScore(state, true);
    // drop a shower of power/point items
    for (let i = 0; i < 14; i += 1) {
      spawnItem(state, b.x + (state.rng() - 0.5) * 120, b.y + (state.rng() - 0.5) * 60, i % 3 === 0 ? 2 : 1);
    }
    state.boss = null;
    state.stagePaused = false;
    if (b.which === "final") {
      state.status = "victory";
      state.score += Math.round((state.player.lives * 30000 + state.player.bombs * 10000) * state.diff.rate);
      addEvent(state, "victory");
    }
  }

  function updateBoss(state, dt) {
    const b = state.boss;
    if (!b) return;
    b.age += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.invuln > 0) b.invuln -= dt;

    if (b.entering) {
      b.y += (b.targetY - b.y) * Math.min(1, dt * 2.2);
      if (b.targetY - b.y < 2) { b.y = b.targetY; b.entering = false; }
      return;
    }

    const ph = b.phases[b.phase];
    b.moveT += dt;
    if (ph.move === "hover") {
      b.x += (W / 2 + Math.sin(b.moveT * 0.7) * 60 - b.x) * dt * 1.6;
      b.y += (b.targetY + Math.sin(b.moveT * 1.1) * 12 - b.y) * dt * 1.6;
    } else if (ph.move === "sway") {
      b.x += (W / 2 + Math.sin(b.moveT * 0.55) * 130 - b.x) * dt * 1.8;
      b.y += (b.targetY + Math.sin(b.moveT * 0.9) * 20 - b.y) * dt * 1.8;
    } else if (ph.move === "teleport") {
      if (b.moveT > 4.2) {
        b.moveT = 0;
        b.moveAnchorX = 90 + state.rng() * (W - 180);
        addEvent(state, "bossTeleport", { x: b.x, y: b.y });
        burst(state, b.x, b.y, 2, 14, 1);
      }
      b.x += (b.moveAnchorX - b.x) * Math.min(1, dt * 5);
      b.y += (b.targetY - b.y) * Math.min(1, dt * 5);
    }

    b.timer -= dt;
    if (b.timer <= 0) { nextPhase(state); return; }
    runTracks(state, b, b.tracks, dt);
  }

  function damageBoss(state, dmg) {
    const b = state.boss;
    if (!b || b.entering || b.invuln > 0) return;
    b.hp -= dmg;
    b.flash = 0.06;
    if (b.hp <= 0) nextPhase(state);
  }

  /* ---------- items ---------- */

  function spawnItem(state, x, y, kind) {
    const it = poolAlloc(state.items);
    if (!it) return;
    it.x = Math.max(12, Math.min(W - 12, x));
    it.y = y;
    it.vy = -60;
    it.kind = kind;
  }

  function collectItem(state, it) {
    const p = state.player;
    if (it.kind === 0) {
      if (p.power < 4) { p.power = Math.min(4, p.power + 0.25); addEvent(state, "powerUp"); }
      else state.score += 500;
    } else if (it.kind === 2) {
      if (p.power < 4) { p.power = Math.min(4, p.power + 1); addEvent(state, "powerUp"); }
      else state.score += 2000;
    } else {
      state.score += 100 + Math.round((1 - Math.max(0, p.y) / H) * 400);
    }
    addEvent(state, "itemGet", { kind: it.kind });
  }

  /* ---------- player ---------- */

  function resetPlayer(state, full) {
    const p = state.player;
    p.x = W / 2; p.y = H - 60;
    p.invuln = INVULN_TIME;
    p.dead = false;
    p.deathTimer = 0;
    p.fireTimer = 0;
    if (full) {
      p.lives = START_LIVES;
      p.bombs = START_BOMBS;
      p.power = 1;
    }
  }

  function playerHit(state) {
    const p = state.player;
    if (p.invuln > 0 || p.dead || state.bombTime > 0) return;
    p.dead = true;
    p.deathTimer = DEATHBOMB_WINDOW;
    if (state.boss && state.boss.spellActive) state.boss.spellClean = false;
    addEvent(state, "playerHit", { x: p.x, y: p.y });
  }

  function resolveDeath(state) {
    const p = state.player;
    burst(state, p.x, p.y, 0, 30, 0);
    addEvent(state, "playerDeath", { x: p.x, y: p.y });
    clearBulletsToScore(state, false);
    p.lives -= 1;
    p.power = Math.max(1, p.power - 1);
    if (p.lives <= 0) {
      p.lives = 0;
      p.dead = false;
      if (state.continues < MAX_CONTINUES) {
        state.status = "continue";
        addEvent(state, "continuePrompt");
      } else {
        state.status = "gameover";
        addEvent(state, "gameover");
      }
      return;
    }
    // respawn with full bombs (Touhou rule)
    p.bombs = START_BOMBS;
    resetPlayer(state, false);
  }

  function useBomb(state) {
    const p = state.player;
    if (state.status !== "playing" || state.bombTime > 0) return false;
    if (p.dead) {
      // deathbomb: cancel the death
      if (p.bombs <= 0) return false;
      p.bombs -= 1;
      p.dead = false;
      p.deathTimer = 0;
      addEvent(state, "deathbomb");
    } else {
      if (p.bombs <= 0 || p.invuln > INVULN_TIME - 0.3) return false;
      p.bombs -= 1;
    }
    state.bombTime = BOMB_DURATION;
    state.bombX = p.x;
    state.bombY = p.y;
    p.invuln = Math.max(p.invuln, BOMB_DURATION + 0.6);
    if (state.boss && state.boss.spellActive) state.boss.spellClean = false;
    addEvent(state, "bomb", { x: p.x, y: p.y });
    return true;
  }

  function doContinue(state) {
    if (state.status !== "continue") return;
    state.continues += 1;
    state.usedContinue = true;
    state.status = "playing";
    resetPlayer(state, true);
    clearBulletsToScore(state, false);
    addEvent(state, "continued");
  }

  function firePlayer(state) {
    const p = state.player;
    const lvl = Math.floor(p.power);
    const streams = 2 + Math.min(2, lvl - 1); // 2..4 streams
    const focus = p.focus;
    const spread = focus ? 0.03 : 0.1;
    for (let i = 0; i < streams; i += 1) {
      const s = poolAlloc(state.shots);
      if (!s) break;
      const t = streams === 1 ? 0 : i / (streams - 1) - 0.5;
      // inner pair fires straight (guaranteed center hit); outer pair angles out
      const inner = i === Math.floor((streams - 1) / 2) || i === Math.ceil((streams - 1) / 2);
      const a = -Math.PI / 2 + (inner ? 0 : t * spread * streams);
      s.x = p.x + (inner ? t * 4 : t * (focus ? 8 : 16));
      s.y = p.y - 12;
      s.vx = Math.cos(a) * SHOT_SPEED;
      s.vy = Math.sin(a) * SHOT_SPEED;
      s.damage = SHOT_DAMAGE;
    }
    addEvent(state, "playerShot");
  }

  /* ---------- creation ---------- */

  function createGame(opts) {
    const o = opts || {};
    const diffKey = DIFFICULTIES[o.difficulty] ? o.difficulty : "normal";
    const state = {
      W, H,
      difficulty: diffKey,
      diff: DIFFICULTIES[diffKey],
      rng: createRandom(o.seed != null ? o.seed : (Date.now() & 0xffffffff)),
      status: "ready",           // ready | playing | continue | gameover | victory
      time: 0,                   // total run time
      stageTime: 0,              // timeline clock (pauses during bosses)
      stagePaused: false,
      stageSection: 1,
      stage: buildStage(),
      stageIndex: 0,
      score: 0,
      graze: 0,
      continues: 0,
      usedContinue: false,
      bombTime: 0, bombX: 0, bombY: 0,
      accumulator: 0,
      events: [],
      player: {
        x: W / 2, y: H - 60, focus: false,
        lives: START_LIVES, bombs: START_BOMBS, power: 1,
        invuln: 0, dead: false, deathTimer: 0, fireTimer: 0
      },
      boss: null,
      bullets: makePool(MAX_BULLETS, bulletFactory),
      shots: makePool(MAX_SHOTS, shotFactory),
      particles: makePool(MAX_PARTICLES, particleFactory),
      enemies: makePool(MAX_ENEMIES, enemyFactory),
      items: makePool(MAX_ITEMS, itemFactory)
    };
    return state;
  }

  function startGame(state) {
    state.status = "playing";
    state.time = 0;
    state.stageTime = 0;
    state.stageIndex = 0;
    state.stageSection = 1;
    state.score = 0;
    state.graze = 0;
    state.continues = 0;
    state.usedContinue = false;
    state.bombTime = 0;
    state.boss = null;
    state.stagePaused = false;
    state.stage = buildStage();
    poolClear(state.bullets);
    poolClear(state.shots);
    poolClear(state.particles);
    poolClear(state.enemies);
    poolClear(state.items);
    resetPlayer(state, true);
    state.player.invuln = 1;
    addEvent(state, "start");
  }

  /* ---------- per-substep update ---------- */

  function updateEnemies(state, dt) {
    const es = state.enemies;
    for (let i = es.count - 1; i >= 0; i -= 1) {
      const e = es.items[i];
      e.age += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.kind === "meteor") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.spin += dt * 2;
        if (e.y - e.r > H + 30 || e.x < -60 || e.x > W + 60) poolRelease(es, i);
        continue;
      }
      const path = e.path;
      if (path && path.type === "swoop") {
        e.pathT += dt;
        if (e.pathT < 1.1) {
          // descend to hold position
          e.y += (path.holdY - e.y) * Math.min(1, dt * 3);
          e.x += path.dir * 30 * dt;
        } else if (e.pathT < 1.1 + path.hold) {
          e.x += Math.sin(e.age * 1.4 + e.seed) * 26 * dt;
        } else {
          // exit downward-ish
          e.y += 150 * dt;
          e.x += path.dir * 60 * dt;
        }
      } else {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      }
      if (e.attacks && e.y > 0 && e.y < H - 80) runTracks(state, e, e.attacks, dt);
      if (e.y - e.r > H + 40 || e.x < -70 || e.x > W + 70) poolRelease(es, i);
    }
  }

  function killEnemy(state, index) {
    const es = state.enemies;
    const e = es.items[index];
    state.score += e.score;
    burst(state, e.x, e.y, e.kind === "meteor" ? 7 : 5, e.kind === "meteor" ? 12 : 16, 130, 0);
    addEvent(state, "enemyDown", { kind: e.kind, x: e.x, y: e.y });
    for (let k = 0; k < e.powerDrop; k += 1) spawnItem(state, e.x, e.y, 0);
    for (let k = 0; k < e.bigDrop; k += 1) spawnItem(state, e.x, e.y, 2);
    if (e.kind !== "meteor" && state.rng() < 0.5) spawnItem(state, e.x, e.y, 1);
    poolRelease(es, index);
  }

  function updateShots(state, dt) {
    const ss = state.shots;
    const es = state.enemies;
    for (let i = ss.count - 1; i >= 0; i -= 1) {
      const s = ss.items[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -20 || s.x < -20 || s.x > W + 20) { poolRelease(ss, i); continue; }
      let hit = false;
      // boss first
      const b = state.boss;
      if (b && !b.entering && b.invuln <= 0) {
        const dx = s.x - b.x, dy = s.y - b.y;
        if (dx * dx + dy * dy < (b.r + 6) * (b.r + 6)) {
          damageBoss(state, s.damage);
          state.score += 10;
          hit = true;
        }
      }
      if (!hit) {
        for (let j = es.count - 1; j >= 0; j -= 1) {
          const e = es.items[j];
          const dx = s.x - e.x, dy = s.y - e.y;
          const rr = e.r + 5;
          if (dx * dx + dy * dy < rr * rr) {
            e.hp -= s.damage;
            e.flash = 0.05;
            state.score += 10;
            if (e.hp <= 0) killEnemy(state, j);
            hit = true;
            break;
          }
        }
      }
      if (hit) poolRelease(ss, i);
    }
  }

  function updateBullets(state, dt) {
    const bl = state.bullets;
    const p = state.player;
    const bombR = state.bombTime > 0 ? BOMB_RADIUS * (1 - state.bombTime / BOMB_DURATION) : 0;
    const canGraze = state.status === "playing" && !p.dead;
    const hitR = PLAYER_HIT_R;
    for (let i = bl.count - 1; i >= 0; i -= 1) {
      const b = bl.items[i];
      if (b.delay > 0) { b.delay -= dt; continue; }
      b.age += dt;
      if (b.age > b.life) { poolRelease(bl, i); continue; }
      if (b.turn) b.angle += b.turn * dt;
      if (b.accel) {
        b.speed += b.accel * dt;
        if (b.maxSpeed && b.speed > b.maxSpeed) b.speed = b.maxSpeed;
        if (b.minSpeed && b.speed < b.minSpeed) b.speed = b.minSpeed;
      }
      if (b.turn || b.accel) {
        b.vx = Math.cos(b.angle) * b.speed;
        b.vy = Math.sin(b.angle) * b.speed;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.waveAmp) {
        // perpendicular sinusoidal drift
        const w = Math.cos(b.age * b.waveFreq) * b.waveAmp * dt;
        b.x += -Math.sin(b.baseAngle) * w * b.waveFreq;
        b.y += Math.cos(b.baseAngle) * w * b.waveFreq;
      }
      if (b.spin) b.baseAngle += 0; // spin only affects rendering
      if (b.x < -30 || b.x > W + 30 || b.y < -40 || b.y > H + 30) { poolRelease(bl, i); continue; }
      // bomb clears bullets inside the expanding ring
      if (bombR > 0) {
        const dx = b.x - state.bombX, dy = b.y - state.bombY;
        if (dx * dx + dy * dy < bombR * bombR) {
          if (b.scoreOnClear) { state.score += 10; }
          burst(state, b.x, b.y, b.color, 1, 50, 1);
          poolRelease(bl, i);
          continue;
        }
      }
      if (!canGraze) continue;
      const dx = b.x - p.x, dy = b.y - p.y;
      const d2 = dx * dx + dy * dy;
      const rr = b.r + hitR;
      if (d2 < rr * rr) {
        if (p.invuln <= 0) {
          playerHit(state);
          poolRelease(bl, i);
          continue;
        }
      } else if (!b.grazed && p.invuln <= 0) {
        const gr = b.r + GRAZE_R;
        if (d2 < gr * gr) {
          b.grazed = true;
          state.graze += 1;
          state.score += GRAZE_SCORE;
          burst(state, p.x + dx * 0.5, p.y + dy * 0.5, 8, 2, 60, 1);
          addEvent(state, "graze");
        }
      }
    }
  }

  function updateItems(state, dt) {
    const its = state.items;
    const p = state.player;
    const magnet = p.y < H * 0.28 || state.bombTime > 0; // top-of-screen autocollect line
    for (let i = its.count - 1; i >= 0; i -= 1) {
      const it = its.items[i];
      it.vy = Math.min(it.vy + 220 * dt, 140);
      if (magnet && !p.dead) {
        const dx = p.x - it.x, dy = p.y - it.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        it.x += (dx / d) * 420 * dt;
        it.y += (dy / d) * 420 * dt;
      } else {
        it.y += it.vy * dt;
      }
      if (it.y > H + 20) { poolRelease(its, i); continue; }
      if (!p.dead) {
        const dx = it.x - p.x, dy = it.y - p.y;
        if (dx * dx + dy * dy < 20 * 20) {
          collectItem(state, it);
          poolRelease(its, i);
        }
      }
    }
  }

  function updateParticles(state, dt) {
    const ps = state.particles;
    for (let i = ps.count - 1; i >= 0; i -= 1) {
      const p = ps.items[i];
      p.age += dt;
      if (p.age > p.life) { poolRelease(ps, i); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.4 * dt;
      p.vy *= 1 - 2.4 * dt;
    }
  }

  function substep(state, dt, input) {
    const p = state.player;
    state.time += dt;

    // stage timeline (held during boss fights)
    if (!state.stagePaused) {
      state.stageTime += dt;
      while (state.stageIndex < state.stage.length && state.stage[state.stageIndex].at <= state.stageTime) {
        state.stage[state.stageIndex].fn(state);
        state.stageIndex += 1;
      }
    }

    // player movement
    if (!p.dead) {
      p.focus = !!input.focus;
      const speed = (p.focus ? FOCUS_SPEED : PLAYER_SPEED);
      let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (input.dx != null) { mx = input.dx; my = input.dy || 0; }
      if (mx && my) { const inv = Math.SQRT1_2; mx *= inv; my *= inv; }
      p.x += mx * speed * dt;
      p.y += my * speed * dt;
      p.x = Math.max(10, Math.min(W - 10, p.x));
      p.y = Math.max(16, Math.min(H - 12, p.y));
      if (p.invuln > 0) p.invuln -= dt;
      // continuous fire
      if (input.shoot) {
        p.fireTimer -= dt;
        if (p.fireTimer <= 0) {
          p.fireTimer = FIRE_INTERVAL;
          firePlayer(state);
        }
      } else {
        p.fireTimer = 0;
      }
    } else {
      p.deathTimer -= dt;
      if (p.deathTimer <= 0) resolveDeath(state);
    }

    if (state.bombTime > 0) {
      state.bombTime -= dt;
      // bomb damages enemies & boss continuously
      const bombR = BOMB_RADIUS * (1 - Math.max(0, state.bombTime) / BOMB_DURATION);
      const es = state.enemies;
      for (let j = es.count - 1; j >= 0; j -= 1) {
        const e = es.items[j];
        const dx = e.x - state.bombX, dy = e.y - state.bombY;
        if (dx * dx + dy * dy < bombR * bombR) {
          e.hp -= 90 * dt;
          e.flash = 0.05;
          if (e.hp <= 0) killEnemy(state, j);
        }
      }
      const b = state.boss;
      if (b && !b.entering) {
        const dx = b.x - state.bombX, dy = b.y - state.bombY;
        if (dx * dx + dy * dy < (bombR + b.r) * (bombR + b.r)) damageBoss(state, 130 * dt);
      }
    }

    updateEnemies(state, dt);
    updateBoss(state, dt);
    updateShots(state, dt);
    updateBullets(state, dt);
    updateItems(state, dt);
    updateParticles(state, dt);

    // enemy body collision (meteors ram you)
    if (!p.dead && p.invuln <= 0 && state.bombTime <= 0) {
      const es = state.enemies;
      for (let j = 0; j < es.count; j += 1) {
        const e = es.items[j];
        const dx = e.x - p.x, dy = e.y - p.y;
        const rr = e.r * 0.8 + PLAYER_HIT_R;
        if (dx * dx + dy * dy < rr * rr) { playerHit(state); break; }
      }
    }
  }

  /* Fixed-timestep wrapper. input: {left,right,up,down,focus,shoot,dx?,dy?} */
  function updateGame(state, dt, input) {
    if (state.status !== "playing") {
      // still animate particles/effects on end screens
      state.accumulator = 0;
      updateParticles(state, Math.min(dt, 0.05));
      return state;
    }
    state.accumulator += Math.min(dt, 0.1);
    const inp = input || {};
    let guard = 0;
    while (state.accumulator >= STEP && guard < 24) {
      substep(state, STEP, inp);
      state.accumulator -= STEP;
      guard += 1;
      if (state.status !== "playing") { state.accumulator = 0; break; }
    }
    return state;
  }

  const api = {
    W, H, STEP, TAU,
    MAX_BULLETS, MAX_SHOTS, MAX_ENEMIES,
    PLAYER_SPEED, FOCUS_SPEED, PLAYER_HIT_R, GRAZE_R,
    INVULN_TIME, DEATHBOMB_WINDOW, BOMB_DURATION, BOMB_RADIUS,
    START_LIVES, START_BOMBS, MAX_CONTINUES, GRAZE_SCORE,
    DIFFICULTIES, DIFF_ORDER, COLORS, SHAPES,
    createRandom, createGame, startGame, updateGame,
    spawnBullet, emitPattern, Patterns, spawnEnemy, spawnItem,
    useBomb, doContinue, playerHit, damageBoss, startBoss,
    clearBulletsToScore, poolAlloc, poolRelease, poolClear,
    makePool, bulletFactory
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.MeteorCore = api;
})(typeof window !== "undefined" ? window : globalThis);