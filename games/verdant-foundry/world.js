'use strict';
/* Verdant Foundry — deterministic world generation and resource layer. */
window.VF = window.VF || {};

VF.World = class World {
  constructor(seed) {
    this.size = 192;
    this.seed = seed >>> 0;
    this.tiles = new Uint8Array(this.size * this.size);   // 0 grass, 1 water, 2 sand
    this.ore = new Uint8Array(this.size * this.size);     // 0 none, 1 iron, 2 copper, 3 stone, 4 coal
    this.rich = new Uint16Array(this.size * this.size);
    this.trees = new Map();   // idx -> variant 0..2
    this.rocks = new Map();   // idx -> variant 0..1
    this.saplings = new Map(); // idx -> { v, age } — regrowing forest
    this.cleared = new Set(); // removed trees/rocks (save diff)
    this.mined = new Map();   // idx -> remaining richness (save diff)
    this.version = 0;         // bump when minimap base must redraw
    this.generate();
  }

  idx(x, y) { return y * this.size + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.size && y < this.size; }

  hash(ix, iy, salt) {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(this.seed + salt, 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  noise(x, y, scale, salt) {
    const fx = x / scale, fy = y / scale;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = this.hash(ix, iy, salt), b = this.hash(ix + 1, iy, salt);
    const c = this.hash(ix, iy + 1, salt), d = this.hash(ix + 1, iy + 1, salt);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }

  rngFactory(salt) {
    let s = (this.seed + salt * 7919) >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  generate() {
    const S = this.size, cx = S >> 1, cy = S >> 1;
    const rng = this.rngFactory(1);

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = this.idx(x, y);
        const elev = this.noise(x, y, 26, 0) * 0.65 + this.noise(x, y, 9, 1) * 0.35;
        if (elev < 0.335) this.tiles[i] = 1;
        else if (elev < 0.375) this.tiles[i] = 2;
        const moist = this.noise(x + 500, y + 500, 21, 2);
        if (this.tiles[i] === 0) {
          const distSpawn = Math.hypot(x - cx, y - cy);
          if (distSpawn > 6 && moist > 0.5 && rng() < 0.55) this.trees.set(i, Math.floor(rng() * 3));
          else if (distSpawn > 5 && rng() < 0.012) this.rocks.set(i, Math.floor(rng() * 2));
        }
      }
    }

    // Ore blobs: random walks scattered across the map.
    const blob = (type, sx, sy, steps, base, salt) => {
      const r = this.rngFactory(salt);
      let x = sx, y = sy;
      for (let s = 0; s < steps; s++) {
        const rad = 1 + Math.floor(r() * 2);
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad + 0.5) continue;
          const px = x + dx, py = y + dy;
          if (!this.inside(px, py)) continue;
          const i = this.idx(px, py);
          if (this.tiles[i] === 1) continue;
          this.tiles[i] = 0;
          this.ore[i] = type;
          this.rich[i] = Math.max(this.rich[i], Math.floor(base + r() * 400));
          this.trees.delete(i); this.rocks.delete(i);
        }
        x += Math.floor(r() * 3) - 1; y += Math.floor(r() * 3) - 1;
        x = Math.max(2, Math.min(S - 3, x)); y = Math.max(2, Math.min(S - 3, y));
      }
    };
    for (let type = 1; type <= 4; type++) {
      for (let b = 0; b < 6; b++) {
        blob(type, 8 + Math.floor(rng() * (S - 16)), 8 + Math.floor(rng() * (S - 16)),
          40 + Math.floor(rng() * 50), type <= 2 ? 600 : 450, 10 + type * 10 + b);
      }
    }
    // Guaranteed starter patches near spawn.
    blob(1, cx + 10, cy - 6, 34, 900, 101);  // iron NE
    blob(2, cx + 9, cy + 8, 30, 800, 102);   // copper SE
    blob(3, cx - 11, cy + 3, 26, 700, 103);  // stone W
    blob(4, cx - 4, cy - 12, 30, 800, 104);  // coal N

    // Starter pond south of spawn.
    const px = cx + 2, py = cy + 13;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.hypot(dx, dy);
      const x = px + dx, y = py + dy;
      if (!this.inside(x, y)) continue;
      const i = this.idx(x, y);
      this.trees.delete(i); this.rocks.delete(i); this.ore[i] = 0; this.rich[i] = 0;
      if (d <= 2.6) this.tiles[i] = 1;
      else if (d <= 3.6) this.tiles[i] = 2;
      else this.tiles[i] = 0;
    }

    // Clear the spawn circle.
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      if (Math.hypot(dx, dy) > 5) continue;
      const x = cx + dx, y = cy + dy;
      if (!this.inside(x, y)) continue;
      const i = this.idx(x, y);
      this.tiles[i] = 0; this.ore[i] = 0; this.rich[i] = 0;
      if (Math.hypot(dx, dy) > 3.5) { this.trees.delete(i); this.rocks.delete(i); }
      else { this.trees.delete(i); this.rocks.delete(i); }
    }
    this.version++;
  }

  applyDiffs(diffs) {
    if (!diffs) return;
    for (const i of diffs.cleared || []) { this.cleared.add(i); this.trees.delete(i); this.rocks.delete(i); this.saplings.delete(i); }
    for (const [i, r] of diffs.mined || []) { this.mined.set(i, r); this.rich[i] = r; }
    for (const [i, s] of diffs.saplings || []) { this.saplings.set(i, { v: s.v, age: s.age }); this.trees.delete(i); this.cleared.add(i); }
    this.version++;
  }

  diffs() {
    return { cleared: [...this.cleared], mined: [...this.mined.entries()], saplings: [...this.saplings.entries()].map(([i, s]) => [i, { v: s.v, age: s.age }]) };
  }

  treeAt(x, y) { return this.trees.get(this.idx(x, y)); }
  rockAt(x, y) { return this.rocks.get(this.idx(x, y)); }
  oreAt(x, y) { return this.inside(x, y) ? this.ore[this.idx(x, y)] : 0; }
  tileAt(x, y) { return this.inside(x, y) ? this.tiles[this.idx(x, y)] : 1; }

  /* Hand gathering. Returns {item, count} or null. */
  gather(x, y) {
    if (!this.inside(x, y)) return null;
    const i = this.idx(x, y);
    if (this.trees.has(i)) {
      this.trees.delete(i); this.cleared.add(i); this.version++;
      return { item: 'wood', count: 2 + Math.floor(this.hash(x, y, 55) * 2) };
    }
    if (this.saplings.has(i)) {
      this.saplings.delete(i); this.cleared.add(i); this.version++;
      return { item: 'wood', count: 1 };
    }
    if (this.rocks.has(i)) {
      this.rocks.delete(i); this.cleared.add(i); this.version++;
      return { item: 'stone', count: 2 + Math.floor(this.hash(x, y, 56) * 2) };
    }
    if (this.ore[i] && this.rich[i] > 0) {
      this.rich[i]--; this.mined.set(i, this.rich[i]);
      return { item: VF.DATA.ORE_ITEMS[this.ore[i]], count: 1 };
    }
    return null;
  }

  /* Machine harvesting: trees and rocks only, no ore. */
  chopTree(x, y) {
    const i = this.idx(x, y);
    if (!this.trees.has(i)) return 0;
    this.trees.delete(i); this.cleared.add(i); this.version++;
    return 2 + Math.floor(this.hash(x, y, 55) * 2);
  }

  breakRock(x, y) {
    const i = this.idx(x, y);
    if (!this.rocks.has(i)) return 0;
    this.rocks.delete(i); this.cleared.add(i); this.version++;
    return 2 + Math.floor(this.hash(x, y, 56) * 2);
  }

  plantSapling(x, y) {
    const i = this.idx(x, y);
    this.saplings.set(i, { v: Math.floor(this.hash(x, y, 57) * 3), age: 0 });
    this.cleared.add(i);
    this.version++;
  }

  matureSapling(x, y) {
    const i = this.idx(x, y);
    const s = this.saplings.get(i);
    if (!s) return;
    this.saplings.delete(i);
    this.trees.set(i, s.v);
    this.cleared.delete(i);
    this.version++;
  }

  mineOre(x, y) {
    const i = this.idx(x, y);
    if (!this.ore[i] || this.rich[i] <= 0) return null;
    this.rich[i]--; this.mined.set(i, this.rich[i]);
    if (this.rich[i] === 0) this.version++;
    return VF.DATA.ORE_ITEMS[this.ore[i]];
  }

  canPlace(type, x, y) {
    if (!this.inside(x, y)) return { ok: false, why: 'Out of bounds' };
    const i = this.idx(x, y);
    if (type === 'drill') {
      if (!this.ore[i]) return { ok: false, why: 'Drills must sit on an ore deposit' };
      if (this.rich[i] <= 0) return { ok: false, why: 'This deposit is depleted' };
    } else if (type === 'pump') {
      if (this.tiles[i] !== 1) return { ok: false, why: 'Pumps must sit on water' };
    } else {
      if (this.tiles[i] === 1) return { ok: false, why: 'Cannot build on water' };
      if (this.trees.has(i)) return { ok: false, why: 'Clear the tree first (click it)' };
      if (this.rocks.has(i)) return { ok: false, why: 'Clear the rock first (click it)' };
    }
    return { ok: true };
  }
};