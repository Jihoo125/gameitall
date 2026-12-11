'use strict';
/* Verdant Foundry — real-time factory simulation: belts, machines, power, research. */
window.VF = window.VF || {};
(() => {
  const D = VF.DATA;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // E S W N

  // harvest offsets, nearest-first
  const ringOffsets = (r) => {
    const out = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push([dx, dy]);
    out.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
    return out;
  };
  const WOOD_RING = ringOffsets(D.WOOD_RADIUS);
  const QUARRY_RING = ringOffsets(D.QUARRY_RADIUS);

  VF.Sim = class Sim {
    constructor(world, diff) {
      this.world = world;
      this.inv = Object.assign({}, D.START_INV);
      this.done = {};
      this.research = { id: null, progress: 0 };
      this.time = 0;
      this.entities = [];
      this.grid = new Map();
      this.events = [];
      this.produced = {};                 // lifetime production counts
      this.ring = [];                     // per-second production snapshots
      this._acc = {};
      this._sec = 0;
      this.power = { gen: 0, demand: 0, sat: 1, day: true };
      this.victory = false;
      this.nextId = 1;
      if (diff) this.loadDiff(diff);
      this.rebuildGrid();
    }

    /* ---------- entities ---------- */
    key(x, y) { return y * this.world.size + x; }
    at(x, y) { return this.grid.get(this.key(x, y)); }

    rebuildGrid() {
      this.grid.clear();
      for (const e of this.entities) if (!e.ghost) this.grid.set(this.key(e.x, e.y), e);
    }

    newEntity(type, x, y, dir) {
      const e = { id: this.nextId++, type, x, y, dir: dir || 0, recipe: null, in: {}, out: {}, fuel: 0, fuelMax: 0, prog: 0, craft: false, items: [], pair: null, phase: 0, hold: null, holdT: 0, status: 'idle', depleted: false };
      const b = D.BUILDINGS[type];
      if (b.kind === 'under') e.mode = 'in';
      if (b.kind === 'assembler') e.recipe = 'pack-botany';
      if (b.kind === 'bio') e.recipe = 'biomass';
      return e;
    }

    /* ---------- placement ---------- */
    canPlace(type, x, y, ignoreEntity) {
      const w = this.world, b = D.BUILDINGS[type];
      if (b.tech && !this.done[b.tech]) return { ok: false, why: 'Research ' + D.TECHS[b.tech].name + ' first' };
      const cur = this.at(x, y);
      if (cur && cur !== ignoreEntity) {
        // Belts can be re-oriented / upgraded in place by clicking with the belt tool.
        if (type === 'belt' && cur.type === 'belt') return { ok: true, rotate: true };
        if (type === 'under' && cur.type === 'under') return { ok: true, rotate: true };
        return { ok: false, why: 'Tile occupied' };
      }
      return w.canPlace(type, x, y);
    }

    payCost(type) {
      const b = D.BUILDINGS[type];
      for (const [item, n] of Object.entries(b.cost)) if ((this.inv[item] || 0) < n) return false;
      for (const [item, n] of Object.entries(b.cost)) this.inv[item] -= n;
      return true;
    }

    canAfford(type) { return (this.inv[type] || 0) > 0; }

    canCraft(type) {
      const b = D.BUILDINGS[type];
      return Object.entries(b.cost).every(([item, n]) => (this.inv[item] || 0) >= n);
    }

    place(type, x, y, dir, free) {
      const chk = this.canPlace(type, x, y);
      if (!chk.ok) return { ok: false, why: chk.why };
      if (chk.rotate) {
        const cur = this.at(x, y);
        cur.dir = (cur.dir + 1) % 4;
        if (cur.type === 'under') {
          if (cur.pair) { const p = this.entities.find(o => o.id === cur.pair); if (p) p.pair = null; cur.pair = null; }
          this.autoLinkUnder(cur);
        }
        return { ok: true, entity: cur, rotated: true };
      }
      if (!free) {
        if ((this.inv[type] || 0) < 1) return { ok: false, why: 'No ' + D.BUILDINGS[type].name.toLowerCase() + ' in stock — craft one first' };
        this.inv[type]--;
      }
      const e = this.newEntity(type, x, y, dir);
      this.entities.push(e);
      this.grid.set(this.key(x, y), e);
      if (type === 'under') this.autoLinkUnder(e);
      this.events.push({ t: 'place', x, y });
      return { ok: true, entity: e };
    }

    autoLinkUnder(e) {
      const [dx, dy] = DIRS[e.dir];
      // mouth ahead: e feeds it
      for (let d = 1; d <= D.UNDER_RANGE; d++) {
        const o = this.at(e.x + dx * d, e.y + dy * d);
        if (!o || o.type !== 'under') continue;
        if (!o.pair && o.dir === e.dir) { this.linkUnder(e, o); return; }
        break;
      }
      // mouth behind: it feeds e
      for (let d = 1; d <= D.UNDER_RANGE; d++) {
        const o = this.at(e.x - dx * d, e.y - dy * d);
        if (!o || o.type !== 'under') continue;
        if (!o.pair && o.dir === e.dir) { this.linkUnder(o, e); return; }
        break;
      }
    }

    linkUnder(a, b) { // a = entry, b = exit
      if (a.pair) { const p = this.entities.find(e => e.id === a.pair); if (p) p.pair = null; }
      if (b.pair) { const p = this.entities.find(e => e.id === b.pair); if (p) p.pair = null; }
      const dx = b.x - a.x, dy = b.y - a.y;
      const valid = (dx === 0) !== (dy === 0) && Math.abs(dx + dy) <= D.UNDER_RANGE && DIRS[a.dir][0] === Math.sign(dx) && DIRS[a.dir][1] === Math.sign(dy);
      if (!valid) { a.pair = null; b.pair = null; return; }
      a.mode = 'in'; b.mode = 'out';
      a.pair = b.id; b.pair = a.id;
    }

    setUnderMode(e, mode) {
      // flip entry/exit by reversing direction and re-pairing
      if (e.pair) { const p = this.entities.find(o => o.id === e.pair); if (p) p.pair = null; e.pair = null; }
      e.dir = (e.dir + 2) % 4;
      this.autoLinkUnder(e);
      e.mode = mode;
    }

    refund(e) {
      this.inv[e.type] = (this.inv[e.type] || 0) + 1;
      const stash = (map) => { for (const [item, n] of Object.entries(map)) if (n) this.inv[item] = (this.inv[item] || 0) + n; };
      stash(e.in); stash(e.out);
      if (e.hold) this.inv[e.hold.item] = (this.inv[e.hold.item] || 0) + 1;
      for (const it of e.items) this.inv[it.item] = (this.inv[it.item] || 0) + 1;
      if (e.fuel > 0 && e.fuelItem) this.inv[e.fuelItem] = (this.inv[e.fuelItem] || 0) + Math.ceil(e.fuel / e.fuelMax);
    }

    remove(e) {
      this.refund(e);
      if (e.pair) { const p = this.entities.find(o => o.id === e.pair); if (p) p.pair = null; }
      this.entities.splice(this.entities.indexOf(e), 1);
      this.grid.delete(this.key(e.x, e.y));
      this.events.push({ t: 'remove', x: e.x, y: e.y });
    }

    /* ---------- inventory transfer ---------- */
    give(item, n) { this.inv[item] = (this.inv[item] || 0) + n; this.count(item, n); }

    count(item, n) {
      this.produced[item] = (this.produced[item] || 0) + n;
      this._acc[item] = (this._acc[item] || 0) + n;
    }

    acceptBeltItems(e, item) {
      if (e.items.length >= 4) return false;
      const tail = e.items.length ? e.items[e.items.length - 1].p : 1;
      if (tail < D.BELT_GAP) return false;
      e.items.push({ item, p: 0 });
      return true;
    }

    /* Machine/belt/chest accepts an item pushed by an adjacent producer. */
    accept(e, item) {
      if (!e) return false;
      switch (e.type) {
        case 'belt': return this.acceptBeltItems(e, item);
        case 'under': {
          if (e.mode === 'out') return this.acceptBeltItems(e, item);
          if (!e.pair) return false;
          const exit = this.entities.find(o => o.id === e.pair);
          return exit ? this.accept(exit, item) : false;
        }
        case 'chest': {
          const total = Object.values(e.in).reduce((a, b) => a + b, 0);
          if (total >= D.CHEST_CAP) return false;
          e.in[item] = (e.in[item] || 0) + 1;
          return true;
        }
        case 'furnace': {
          if (D.FUELS[item]) {
            if ((e.in[item] || 0) >= 5) return false;
            e.in[item] = (e.in[item] || 0) + 1;
            return true;
          }
          const r = this.furnaceRecipe(e, item);
          if (!r) return false;
          if ((e.in[item] || 0) >= r.in[item] * 3) return false;
          e.in[item] = (e.in[item] || 0) + 1;
          return true;
        }
        case 'assembler': case 'bio': {
          const r = D.RECIPES[e.recipe];
          if (!r || !r.in[item]) return false;
          if ((e.in[item] || 0) >= r.in[item] * 3) return false;
          e.in[item] = (e.in[item] || 0) + 1;
          return true;
        }
        case 'biogen': {
          if (!D.GEN_FUELS[item]) return false;
          if ((e.in[item] || 0) >= 5) return false;
          e.in[item] = (e.in[item] || 0) + 1;
          return true;
        }
        case 'lab': {
          const tech = this.research.id ? D.TECHS[this.research.id] : null;
          if (!tech || tech.pack !== item) return false;
          if ((e.in[item] || 0) >= 4) return false;
          e.in[item] = (e.in[item] || 0) + 1;
          return true;
        }
        default: return false;
      }
    }

    furnaceRecipe(e, item) {
      // auto-select recipe from the ingredient offered
      for (const [id, r] of Object.entries(D.RECIPES)) {
        if (r.machine !== 'furnace' || r.in[item] === undefined) continue;
        if (r.tech && !this.done[r.tech]) continue;
        if (!e.recipe || !D.RECIPES[e.recipe].in[item]) {
          if (e.recipe && Object.values(e.in).some(n => n > 0) && !D.RECIPES[e.recipe].in[item]) continue;
          return r;
        }
        return r;
      }
      return null;
    }

    /* ---------- belts ---------- */
    beltSpeed() { return D.BELT_SPEED * (this.done['fast-belts'] ? 2 : 1); }

    tickBelts(dt) {
      const speed = this.beltSpeed() * dt;
      for (const e of this.entities) {
        if (e.type !== 'belt' && !(e.type === 'under' && e.mode === 'out')) continue;
        const items = e.items;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const cap = i === 0 ? 1 : items[i - 1].p - D.BELT_GAP;
          it.p = Math.min(it.p + speed, cap);
        }
        // head item tries to leave
        while (items.length && items[0].p >= 1) {
          const [dx, dy] = DIRS[e.dir];
          const next = this.at(e.x + dx, e.y + dy);
          if (next && this.accept(next, items[0].item)) items.shift();
          else break;
        }
      }
    }

    /* ---------- inserters ---------- */
    inserterSource(e) {
      const [dx, dy] = DIRS[e.dir];
      return this.at(e.x - dx, e.y - dy);
    }
    inserterTarget(e) {
      const [dx, dy] = DIRS[e.dir];
      return this.at(e.x + dx, e.y + dy);
    }

    pullFrom(src, filter) {
      if (!src) return null;
      if (src.type === 'belt' || (src.type === 'under' && src.mode === 'out')) {
        for (let i = src.items.length - 1; i >= 0; i--) {
          const it = src.items[i];
          if (it.p >= 0.45 && (!filter || filter(it.item))) { src.items.splice(i, 1); return it.item; }
        }
        return null;
      }
      if (src.type === 'under') return null;
      const pool = (src.type === 'chest') ? src.in : src.out;
      for (const [item, n] of Object.entries(pool)) {
        if (n > 0 && (!filter || filter(item))) { pool[item] = n - 1; return item; }
      }
      return null;
    }

    tickInserters(dt, sat) {
      for (const e of this.entities) {
        if (e.type !== 'inserter') continue;
        const target = this.inserterTarget(e);
        if (!e.hold) {
          const src = this.inserterSource(e);
          const item = this.pullFrom(src, (it) => this.accept(target, it));
          if (item) { e.hold = { item }; e.holdT = 0; }
          e.status = item ? 'working' : 'idle';
        }
        if (e.hold) {
          e.holdT += dt * 1.6 * sat;
          e.status = 'working';
          if (e.holdT >= 1) {
            if (this.accept(target, e.hold.item)) { e.hold = null; e.holdT = 0; }
            else { e.holdT = 1; e.status = 'blocked'; }
          }
        }
      }
    }

    /* ---------- machines ---------- */
    pushOut(e) {
      // machines eject finished goods to the tile they face
      const [dx, dy] = DIRS[e.dir];
      const next = this.at(e.x + dx, e.y + dy);
      if (!next) return;
      for (const [item, n] of Object.entries(e.out)) {
        if (n > 0 && this.accept(next, item)) { e.out[item] = n - 1; return true; }
      }
      return false;
    }

    recipeReady(e, r) {
      for (const [item, n] of Object.entries(r.in)) if ((e.in[item] || 0) < n) return false;
      for (const [item, n] of Object.entries(r.out)) if ((e.out[item] || 0) + n > 8) return false;
      return true;
    }

    startCraft(e, r) {
      for (const [item, n] of Object.entries(r.in)) e.in[item] -= n;
      e.craft = true; e.prog = 0;
    }

    finishCraft(e, r) {
      for (const [item, n] of Object.entries(r.out)) { e.out[item] = (e.out[item] || 0) + n; this.count(item, n); }
      e.craft = false; e.prog = 0;
    }

    tickMachines(dt, sat) {
      for (const e of this.entities) {
        switch (e.type) {
          case 'drill': {
            if (e.depleted) { e.status = 'depleted'; break; }
            const ore = this.world.ore[this.key(e.x, e.y)];
            if (!ore || this.world.rich[this.key(e.x, e.y)] <= 0) { e.depleted = true; e.status = 'depleted'; break; }
            const total = Object.values(e.out).reduce((a, b) => a + b, 0);
            if (total < 4) {
              e.prog += dt * 0.9 * sat;
              e.status = sat > 0.05 ? 'working' : 'no-power';
              if (e.prog >= 1) {
                e.prog -= 1;
                const item = this.world.mineOre(e.x, e.y);
                if (item) { e.out[item] = (e.out[item] || 0) + 1; this.count(item, 1); }
              }
            } else e.status = 'blocked';
            this.pushOut(e);
            break;
          }
          case 'pump': {
            const total = Object.values(e.out).reduce((a, b) => a + b, 0);
            if (total < 4) {
              e.prog += dt * 1.1 * sat;
              e.status = sat > 0.05 ? 'working' : 'no-power';
              if (e.prog >= 1) { e.prog -= 1; e.out.water = (e.out.water || 0) + 1; this.count('water', 1); }
            } else e.status = 'blocked';
            this.pushOut(e);
            break;
          }
          case 'woodcutter': {
            const total = Object.values(e.out).reduce((a, b) => a + b, 0);
            if (total >= 4) { e.status = 'blocked'; this.pushOut(e); break; }
            let target = null;
            for (const [dx, dy] of WOOD_RING) {
              const x = e.x + dx, y = e.y + dy;
              if (this.world.inside(x, y) && this.world.trees.has(this.world.idx(x, y))) { target = { x, y }; break; }
            }
            if (!target) { e.status = 'no-trees'; e.prog = 0; this.pushOut(e); break; }
            e.prog += dt * 0.5 * sat;
            e.status = sat > 0.05 ? 'working' : 'no-power';
            if (e.prog >= 1) {
              e.prog -= 1;
              const n = this.world.chopTree(target.x, target.y);
              if (n) {
                e.out.wood = (e.out.wood || 0) + n;
                this.count('wood', n);
                this.events.push({ t: 'chop', x: target.x, y: target.y });
              }
            }
            this.pushOut(e);
            break;
          }
          case 'quarry': {
            const total = Object.values(e.out).reduce((a, b) => a + b, 0);
            if (total >= 4) { e.status = 'blocked'; this.pushOut(e); break; }
            let target = null;
            for (const [dx, dy] of QUARRY_RING) {
              const x = e.x + dx, y = e.y + dy;
              if (this.world.inside(x, y) && this.world.rocks.has(this.world.idx(x, y))) { target = { x, y }; break; }
            }
            if (!target) { e.status = 'no-rocks'; e.prog = 0; this.pushOut(e); break; }
            e.prog += dt * 0.4 * sat;
            e.status = sat > 0.05 ? 'working' : 'no-power';
            if (e.prog >= 1) {
              e.prog -= 1;
              const n = this.world.breakRock(target.x, target.y);
              if (n) {
                e.out.stone = (e.out.stone || 0) + n;
                this.count('stone', n);
                this.events.push({ t: 'break', x: target.x, y: target.y });
              }
            }
            this.pushOut(e);
            break;
          }
          case 'furnace': {
            let r = e.recipe ? D.RECIPES[e.recipe] : null;
            if (!e.craft) {
              if (!r || !this.recipeReady(e, r)) {
                r = null;
                for (const [item, n] of Object.entries(e.in)) {
                  if (n > 0 && !D.FUELS[item]) { const cand = this.furnaceRecipe(e, item); if (cand && this.recipeReady(e, cand)) { r = cand; break; } }
                }
              }
              if (r && e.fuel <= 0) {
                for (const f of Object.keys(D.FUELS)) if ((e.in[f] || 0) > 0) {
                  e.in[f]--; e.fuelItem = f; e.fuelMax = D.FUELS[f]; e.fuel += D.FUELS[f]; break;
                }
              }
              if (r && e.fuel > 0) { e.recipe = Object.keys(D.RECIPES).find(k => D.RECIPES[k] === r); this.startCraft(e, r); }
            }
            if (e.craft) {
              if (e.fuel <= 0) {
                // grab fuel from buffer
                let took = null;
                for (const f of Object.keys(D.FUELS)) if ((e.in[f] || 0) > 0) { took = f; break; }
                if (took) { e.in[took]--; e.fuelItem = took; e.fuelMax = D.FUELS[took]; e.fuel += D.FUELS[took]; }
              }
              if (e.fuel > 0) {
                e.fuel -= dt;
                e.prog += dt / r.time;
                e.status = 'working';
                if (e.prog >= 1) this.finishCraft(e, r);
              } else e.status = 'no-fuel';
            } else {
              const hasInput = Object.entries(e.in).some(([it, n]) => n > 0 && !D.FUELS[it]);
              e.status = e.fuel <= 0 && hasInput ? 'no-fuel' : 'idle';
            }
            this.pushOut(e);
            break;
          }
          case 'assembler': case 'bio': {
            const r = D.RECIPES[e.recipe];
            if (!r) { e.status = 'idle'; break; }
            if (!e.craft && this.recipeReady(e, r)) this.startCraft(e, r);
            if (e.craft) {
              e.prog += (dt / r.time) * sat;
              e.status = sat > 0.05 ? 'working' : 'no-power';
              if (e.prog >= 1) this.finishCraft(e, r);
            } else {
              const outFull = Object.entries(r.out).some(([it, n]) => (e.out[it] || 0) + n > 8);
              e.status = outFull ? 'blocked' : 'idle';
            }
            this.pushOut(e);
            break;
          }
          case 'lab': {
            const tech = this.research.id ? D.TECHS[this.research.id] : null;
            if (!tech) { e.status = 'idle'; break; }
            if ((e.in[tech.pack] || 0) > 0) {
              e.prog += dt * 0.5 * sat;   // 2s per pack
              e.status = sat > 0.05 ? 'working' : 'no-power';
              if (e.prog >= 1) {
                e.prog -= 1; e.in[tech.pack]--;
                this.research.progress++;
                this.events.push({ t: 'pack', id: this.research.id });
                if (this.research.progress >= tech.cost) this.completeTech(this.research.id);
              }
            } else e.status = 'no-packs';
            break;
          }
          case 'biogen': {
            if (e.fuel <= 0) {
              for (const f of Object.keys(D.GEN_FUELS)) if ((e.in[f] || 0) > 0) {
                e.in[f]--; e.fuelItem = f; e.fuelMax = D.GEN_FUELS[f]; e.fuel += D.GEN_FUELS[f]; break;
              }
            }
            if (e.fuel > 0) { e.fuel = Math.max(0, e.fuel - dt); e.status = 'working'; }
            else e.status = 'no-fuel';
            break;
          }
          default: break;
        }
      }
    }

    /* ---------- power ---------- */
    tickPower() {
      const phase = (this.time % D.DAY_LEN) / D.DAY_LEN;
      const day = phase < D.DAY_PORTION;
      let gen = 0, demand = 0;
      for (const e of this.entities) {
        const b = D.BUILDINGS[e.type];
        if (b.gen) {
          if (e.type === 'solar') { if (day) gen += b.gen * (this.done['solar-arrays'] ? 2 : 1); }
          else if (e.type === 'biogen') { if (e.fuel > 0) gen += b.gen; }
          else gen += b.gen;
        }
        if (b.power) demand += b.power;
      }
      const sat = demand > 0 ? Math.min(1, gen / demand) : 1;
      this.power = { gen, demand, sat, day };
      return sat;
    }

    /* ---------- research ---------- */
    startResearch(id) {
      const t = D.TECHS[id];
      if (!t || this.done[id]) return false;
      if (!t.prereq.every(p => this.done[p])) return false;
      this.research = { id, progress: 0 };
      return true;
    }

    completeTech(id) {
      this.done[id] = true;
      this.research = { id: null, progress: 0 };
      this.events.push({ t: 'tech', id });
      if (id === 'verdant-core') { this.victory = true; this.events.push({ t: 'victory' }); }
    }

    /* ---------- forestry ---------- */
    tickForest(dt) {
      const w = this.world, S = w.size;
      for (const [i, s] of w.saplings) {
        s.age += dt;
        if (s.age >= D.SAPLING_TIME) w.matureSapling(i % S, Math.floor(i / S));
      }
      this._grow = (this._grow || 0) + dt;
      if (this._grow < D.REGROW_EVERY) return;
      this._grow -= D.REGROW_EVERY;
      if (w.saplings.size >= D.SAPLING_CAP) return;
      const cleared = [...w.cleared];
      if (!cleared.length) return;
      let planted = 0;
      for (let tries = 0; tries < 12 && planted < 3; tries++) {
        const i = cleared[Math.floor(Math.random() * cleared.length)];
        if (w.trees.has(i) || w.rocks.has(i) || w.saplings.has(i)) continue;
        if (w.tiles[i] !== 0 || w.ore[i] || this.grid.has(i)) continue;
        const x = i % S, y = Math.floor(i / S);
        let near = false;
        for (let dy = -2; dy <= 2 && !near; dy++) {
          for (let dx = -2; dx <= 2 && !near; dx++) {
            if (w.trees.has(w.idx(x + dx, y + dy))) near = true;
          }
        }
        if (!near) continue;
        w.plantSapling(x, y);
        planted++;
      }
    }

    /* ---------- main step ---------- */
    step(dt) {
      this.time += dt;
      const sat = this.tickPower();
      this.tickBelts(dt);
      this.tickInserters(dt, sat);
      this.tickMachines(dt, sat);
      this.tickForest(dt);
      this._sec += dt;
      if (this._sec >= 1) {
        this._sec -= 1;
        this.ring.push(this._acc);
        if (this.ring.length > 60) this.ring.shift();
        this._acc = {};
      }
    }

    ratePerMin(item) {
      let sum = 0;
      for (const bucket of this.ring) sum += bucket[item] || 0;
      return this.ring.length ? sum * 60 / this.ring.length : 0;
    }

    /* ---------- persistence ---------- */
    diff() {
      return {
        inv: this.inv, done: this.done, research: this.research, time: this.time,
        produced: this.produced, victory: this.victory,
        entities: this.entities.map(e => ({
          id: e.id, type: e.type, x: e.x, y: e.y, dir: e.dir, recipe: e.recipe, in: e.in, out: e.out,
          fuel: e.fuel, fuelMax: e.fuelMax, fuelItem: e.fuelItem, prog: e.prog, craft: e.craft,
          items: e.items, pair: e.pair, mode: e.mode, hold: e.hold, holdT: e.holdT, depleted: e.depleted,
        })),
      };
    }

    loadDiff(d) {
      this.inv = Object.assign({}, d.inv);
      this.done = Object.assign({}, d.done);
      this.research = Object.assign({ id: null, progress: 0 }, d.research);
      this.time = d.time || 0;
      this.produced = Object.assign({}, d.produced);
      this.victory = !!d.victory;
      this.entities = [];
      const idMap = new Map();
      for (const s of d.entities || []) {
        const e = this.newEntity(s.type, s.x, s.y, s.dir);
        idMap.set(s.id ?? e.id, e.id);
        Object.assign(e, s, { id: e.id });
        this.entities.push(e);
      }
      for (const e of this.entities) if (e.pair != null) e.pair = idMap.get(e.pair) ?? null;
    }
  };
})();