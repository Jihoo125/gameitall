'use strict';
/* Verdant Foundry — pixel-art canvas renderer. */
window.VF = window.VF || {};
(() => {
  const D = VF.DATA;
  const T = 32; // native tile pixels
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const ORE_COLORS = { 1: ['#9db4c8', '#5f7891'], 2: ['#d98a4a', '#8f5427'], 3: ['#b9b2a0', '#7d766a'], 4: ['#3a4048', '#181c22'] };

  const spriteCache = new Map();
  function makeSprite(name, draw) {
    if (spriteCache.has(name)) return spriteCache.get(name);
    const c = document.createElement('canvas');
    c.width = T; c.height = T;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    draw(g);
    spriteCache.set(name, c);
    return c;
  }

  const px = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

  /* ---------- item icons (12x12 drawn centered) ---------- */
  function drawItemIcon(g, item, cx, cy, s) {
    const it = D.ITEMS[item];
    if (!it) return;
    const u = s / 12;
    const P = (x, y, w, h, col) => px(g, cx + (x - 6) * u, cy + (y - 6) * u, w * u, h * u, col);
    switch (it.kind) {
      case 'ore':
        P(2, 5, 8, 5, it.dark); P(3, 3, 6, 4, it.color); P(4, 2, 3, 2, it.color);
        P(5, 4, 2, 2, '#ffffff55'); P(3, 7, 2, 2, '#00000033');
        break;
      case 'stone':
        P(2, 4, 8, 6, it.dark); P(3, 3, 7, 5, it.color); P(4, 4, 2, 2, '#ffffff44');
        break;
      case 'coal':
        P(2, 4, 8, 6, it.dark); P(3, 3, 6, 5, it.color); P(4, 4, 2, 1, '#5a626e'); P(7, 6, 2, 2, '#5a626e');
        break;
      case 'log':
        P(1, 4, 10, 5, it.dark); P(2, 4, 8, 4, it.color); P(2, 4, 2, 4, '#c99a63'); P(3, 5, 1, 2, it.dark);
        break;
      case 'drop':
        P(5, 1, 2, 2, it.color); P(4, 3, 4, 3, it.color); P(3, 5, 6, 4, it.color); P(3, 8, 6, 2, it.dark); P(4, 5, 2, 2, '#ffffff66');
        break;
      case 'leaf':
        P(3, 2, 6, 3, it.color); P(2, 4, 8, 4, it.color); P(4, 8, 4, 2, it.dark); P(5, 3, 1, 6, it.dark); P(4, 3, 2, 1, '#ffffff55');
        break;
      case 'plate':
        P(2, 3, 8, 6, it.dark); P(2, 3, 8, 4, it.color); P(3, 4, 6, 1, '#ffffff55'); P(2, 7, 8, 2, it.dark);
        break;
      case 'brick':
        P(1, 3, 10, 6, it.dark); P(1, 3, 10, 5, it.color); P(5, 3, 1, 2, it.dark); P(3, 6, 1, 3, it.dark); P(8, 6, 1, 3, it.dark);
        break;
      case 'wire':
        g.strokeStyle = it.color; g.lineWidth = Math.max(1, 1.5 * u);
        g.beginPath();
        g.arc(cx, cy, 3.5 * u, 0.4, 5.2); g.stroke();
        g.beginPath(); g.arc(cx + u, cy - u, 2 * u, 2.5, 7.5); g.stroke();
        break;
      case 'circuit':
        P(2, 2, 8, 8, it.dark); P(3, 3, 6, 6, it.color); P(4, 4, 4, 4, '#1d3b28');
        P(1, 4, 1, 1, '#e0c060'); P(1, 7, 1, 1, '#e0c060'); P(10, 4, 1, 1, '#e0c060'); P(10, 7, 1, 1, '#e0c060');
        P(5, 5, 2, 2, '#e0c060');
        break;
      case 'flask':
        P(4, 1, 4, 2, '#c8ccd0'); P(5, 3, 2, 2, '#c8ccd0'); P(3, 5, 6, 5, '#dfe5ea');
        P(4, 6, 4, 3, it.color); P(4, 8, 4, 1, it.dark); P(4, 5, 1, 2, '#ffffff88');
        break;
    }
  }

  VF.drawItemIcon = drawItemIcon;
  VF.itemIconURL = (item) => {
    const c = makeSprite('item-' + item, (g) => drawItemIcon(g, item, 16, 16, 26));
    return c.toDataURL();
  };

  VF.buildingIconURL = (type) => buildingSprite(type).toDataURL();

  /* ---------- terrain ---------- */
  const GRASS = ['#3d6b35', '#417038', '#3a6632', '#44753b'];
  const GRASS_DARK = ['#35602e', '#396531', '#325c2b', '#3c6a34'];

  function drawGrass(g, x, y, h1, h2) {
    const base = GRASS[Math.floor(h1 * 4)];
    px(g, x, y, T, T, base);
    const n = Math.floor(h2 * 5);
    for (let i = 0; i < n; i++) {
      const gx = Math.floor(((h1 * 7 + i * 0.31) % 1) * 28);
      const gy = Math.floor(((h2 * 13 + i * 0.57) % 1) * 28);
      px(g, x + gx, y + gy, 2, 2, GRASS_DARK[(i + Math.floor(h1 * 4)) % 4]);
    }
    if (h1 > 0.86) { px(g, x + 8 + h2 * 12, y + 10 + h1 * 8, 2, 2, '#c8e07a'); }
  }

  function drawWater(g, x, y, h1, time, edge) {
    px(g, x, y, T, T, '#2b6a94');
    px(g, x, y, T, T, h1 > 0.5 ? '#2e709c' : '#2a6690');
    const ph = Math.floor(time * 2 + h1 * 8) % 4;
    px(g, x + 4 + ph * 2, y + 8 + h1 * 10, 8, 2, '#4a90bc');
    px(g, x + 16 - ph, y + 20 - h1 * 6, 6, 2, '#4a90bc');
    if (edge.n) px(g, x, y, T, 3, '#5ba3c9');
    if (edge.s) px(g, x, y + T - 3, T, 3, '#1d4d6e');
    if (edge.w) px(g, x, y, 3, T, '#5ba3c9');
    if (edge.e) px(g, x + T - 3, y, 3, T, '#1d4d6e');
  }

  function drawSand(g, x, y, h1) {
    px(g, x, y, T, T, h1 > 0.5 ? '#c9b98a' : '#c2b283');
    px(g, x + h1 * 20, y + 6, 3, 2, '#b0a071');
    px(g, x + 4, y + 18 + h1 * 6, 2, 2, '#b0a071');
  }

  function drawOre(g, x, y, type, h1, rich) {
    const [c1, c2] = ORE_COLORS[type];
    const alpha = rich > 0 ? 1 : 0.35;
    g.globalAlpha = alpha;
    const spots = [[4, 6], [16, 4], [22, 14], [8, 20], [18, 22]];
    const n = 3 + Math.floor(h1 * 3);
    for (let i = 0; i < n; i++) {
      const [ox, oy] = spots[(i + Math.floor(h1 * 5)) % 5];
      px(g, x + ox, y + oy, 6, 5, c2);
      px(g, x + ox + 1, y + oy, 4, 3, c1);
      px(g, x + ox + 1, y + oy, 2, 1, '#ffffff44');
    }
    g.globalAlpha = 1;
  }

  const treeSprite = (v) => makeSprite('tree' + v, (g) => {
    px(g, 14, 22, 4, 8, '#5c3a1e');
    px(g, 13, 24, 6, 2, '#4a2e16');
    if (v === 0) { // round broadleaf
      px(g, 6, 6, 20, 16, '#2c5a28'); px(g, 8, 4, 16, 14, '#377033'); px(g, 10, 6, 10, 8, '#468a3e');
      px(g, 11, 7, 4, 3, '#5aa54c'); px(g, 18, 12, 3, 3, '#2c5a28');
    } else if (v === 1) { // pine
      px(g, 14, 2, 4, 4, '#2c5a28'); px(g, 10, 6, 12, 5, '#316430'); px(g, 7, 11, 18, 6, '#377033'); px(g, 5, 17, 22, 6, '#2c5a28');
      px(g, 12, 7, 4, 2, '#468a3e'); px(g, 9, 13, 5, 2, '#468a3e');
    } else { // lush tall
      px(g, 8, 2, 16, 20, '#2f6130'); px(g, 6, 8, 20, 10, '#3b7a38'); px(g, 10, 4, 10, 12, '#4c9245');
      px(g, 12, 5, 4, 4, '#63b153'); px(g, 18, 14, 4, 4, '#2f6130');
    }
    px(g, 8, 28, 16, 2, '#00000030');
  });

  const rockSprite = (v) => makeSprite('rock' + v, (g) => {
    if (v === 0) {
      px(g, 6, 14, 20, 12, '#6e6a60'); px(g, 8, 10, 14, 10, '#8a857a'); px(g, 10, 11, 6, 4, '#a5a094');
    } else {
      px(g, 4, 16, 12, 10, '#6e6a60'); px(g, 16, 12, 12, 14, '#8a857a'); px(g, 18, 13, 6, 5, '#a5a094'); px(g, 6, 17, 5, 4, '#a5a094');
    }
    px(g, 4, 27, 24, 2, '#00000030');
  });

  const saplingSprite = (v) => makeSprite('sapling' + v, (g) => {
    px(g, 14, 20, 3, 8, '#5c3a1e');
    px(g, 10, 14, 11, 7, v === 1 ? '#316430' : '#3b7a38');
    px(g, 12, 11, 7, 5, '#4c9245');
    px(g, 13, 12, 3, 2, '#63b153');
    px(g, 11, 27, 9, 2, '#00000025');
  });

  /* ---------- building sprites (dir 0 = east, rotated at draw) ---------- */
  function base(g, col, edge) {
    px(g, 2, 2, 28, 28, edge);
    px(g, 3, 3, 26, 26, col);
    px(g, 3, 3, 26, 3, '#ffffff18');
    px(g, 3, 26, 26, 3, '#00000030');
  }

  const buildingSprite = (type, variant) => makeSprite('b-' + type + '-' + (variant || 0), (g) => {
    switch (type) {
      case 'drill':
        base(g, '#7a5c2e', '#4a3818');
        px(g, 6, 6, 20, 20, '#8f6f3a'); px(g, 8, 8, 16, 16, '#6b5226');
        px(g, 12, 10, 8, 12, '#3a3f45'); px(g, 14, 8, 4, 4, '#565e66');
        px(g, 24, 12, 6, 8, '#565e66'); px(g, 28, 14, 4, 4, '#8a939c'); // output chute east
        px(g, 6, 24, 20, 3, '#c8a24a');
        break;
      case 'woodcutter':
        base(g, '#5c4a2e', '#3a2e18');
        px(g, 5, 8, 18, 18, '#7a6238'); px(g, 7, 10, 14, 14, '#5c4a2a');
        px(g, 4, 4, 20, 5, '#3f6b35'); px(g, 6, 2, 16, 3, '#4c8143'); // mossy roof
        px(g, 10, 14, 8, 10, '#3a2e18'); px(g, 12, 16, 4, 8, '#241c10'); // doorway
        px(g, 24, 12, 6, 8, '#565e66'); // output chute east
        px(g, 20, 18, 7, 7, '#8a939c'); px(g, 22, 20, 3, 3, '#565e66'); // saw blade hint
        break;
      case 'quarry':
        base(g, '#5f5a50', '#3a362e');
        px(g, 5, 6, 20, 12, '#7d766a'); px(g, 7, 8, 16, 8, '#4a453c'); // hopper
        px(g, 9, 18, 12, 8, '#6e6a60'); px(g, 11, 20, 8, 4, '#2e2b26'); // crusher
        px(g, 24, 12, 6, 8, '#565e66'); // output chute east
        px(g, 6, 24, 6, 4, '#8a857a'); px(g, 14, 26, 5, 3, '#8a857a'); // rubble
        break;
      case 'furnace':
        base(g, '#6e6259', '#443c35');
        px(g, 6, 4, 20, 24, '#7d7166'); px(g, 8, 6, 16, 8, '#5a5049');
        px(g, 10, 16, 12, 10, '#2a2018'); px(g, 12, 18, 8, 6, '#1a120c');
        px(g, 24, 12, 6, 8, '#565e66'); // output east
        px(g, 8, 2, 6, 4, '#565e66'); // chimney
        break;
      case 'assembler':
        base(g, '#3f6b52', '#274434');
        px(g, 6, 6, 20, 20, '#4c8163'); px(g, 9, 9, 14, 14, '#2e4f3c');
        px(g, 12, 12, 8, 8, '#79c98e'); px(g, 14, 14, 4, 4, '#2e4f3c');
        px(g, 24, 12, 6, 8, '#565e66');
        px(g, 4, 4, 4, 4, '#c8e07a');
        break;
      case 'bio':
        base(g, '#4a7a3a', '#2e4d24');
        px(g, 7, 7, 18, 18, '#5c9448');
        px(g, 10, 10, 12, 12, '#a8d8b0'); px(g, 12, 12, 8, 8, '#6fbf4a');
        px(g, 14, 13, 3, 3, '#9fe07a');
        px(g, 24, 12, 6, 8, '#565e66');
        px(g, 4, 24, 6, 4, '#8a5a33'); // wood intake hint
        break;
      case 'chest':
        base(g, '#8a5a33', '#5c3a1e');
        px(g, 5, 8, 22, 16, '#a06c3e'); px(g, 5, 8, 22, 4, '#b5804d');
        px(g, 5, 15, 22, 2, '#5c3a1e'); px(g, 14, 13, 4, 6, '#e0c060');
        break;
      case 'lab':
        base(g, '#5a5a72', '#38384a');
        px(g, 6, 6, 20, 20, '#6e6e8a');
        px(g, 9, 9, 6, 10, '#dfe5ea'); px(g, 10, 13, 4, 5, '#7cc24a');
        px(g, 17, 9, 6, 10, '#dfe5ea'); px(g, 18, 13, 4, 5, '#4aa3e0');
        px(g, 8, 22, 16, 3, '#38384a');
        px(g, 24, 12, 4, 8, '#565e66');
        break;
      case 'inserter':
        px(g, 8, 8, 16, 16, '#4a4f55'); px(g, 10, 10, 12, 12, '#6b737b');
        px(g, 13, 13, 6, 6, '#e0c060');
        break;
      case 'pump':
        base(g, '#3f5a72', '#273a4a');
        px(g, 8, 8, 16, 16, '#4c6e8a'); px(g, 11, 11, 10, 10, '#2a4a66');
        px(g, 13, 13, 6, 6, '#4aa3e0');
        px(g, 24, 12, 6, 8, '#565e66');
        break;
      case 'solar':
        base(g, '#2e3a4a', '#1c242e');
        px(g, 5, 5, 22, 22, '#3a5a8a');
        for (let i = 0; i < 3; i++) { px(g, 5, 5 + i * 8, 22, 1, '#1c242e'); px(g, 5 + i * 8, 5, 1, 22, '#1c242e'); }
        px(g, 6, 6, 6, 6, '#5a8ac0'); px(g, 14, 14, 5, 5, '#5a8ac0');
        break;
      case 'wind':
        px(g, 14, 10, 4, 20, '#c8ccd0'); px(g, 12, 28, 8, 3, '#8a939c');
        px(g, 13, 8, 6, 6, '#e8ecef');
        break;
      case 'biogen':
        base(g, '#3f6b35', '#274420');
        px(g, 6, 6, 20, 20, '#4c8143'); px(g, 9, 9, 14, 14, '#2e4f28');
        px(g, 12, 12, 8, 8, '#6fbf4a'); px(g, 14, 10, 4, 4, '#9fe07a');
        px(g, 6, 2, 5, 5, '#565e66');
        break;
      case 'under':
        base(g, '#5a5248', '#38322c');
        px(g, 6, 10, 20, 12, '#2a2620');
        px(g, 8, 12, 16, 8, '#171410');
        px(g, 24, 12, 6, 8, '#565e66');
        break;
    }
  });

  const beltSprite = (corner) => makeSprite('belt-' + corner, (g) => {
    // corner: 'straight' | 'left' | 'right' — flow east, entry from west (or south/north for corners)
    px(g, 0, 4, 32, 24, '#3a3f45');
    px(g, 0, 6, 32, 20, '#4a5058');
    px(g, 0, 4, 32, 2, '#6b737b'); px(g, 0, 26, 32, 2, '#2a2e33');
    if (corner === 'straight') {
      px(g, 0, 8, 32, 16, '#565e66');
    } else if (corner === 'left') { // entry from south (dir+1 side), exit east
      px(g, 4, 8, 28, 16, '#565e66'); px(g, 4, 24, 16, 8, '#565e66'); px(g, 4, 8, 16, 24, '#565e66');
    } else {
      px(g, 4, 8, 28, 16, '#565e66'); px(g, 4, 0, 16, 8, '#565e66'); px(g, 4, 0, 16, 24, '#565e66');
    }
  });

  /* ---------- renderer ---------- */
  VF.Render = class Render {
    constructor(canvas, world, sim) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.world = world;
      this.sim = sim;
      this.cam = { x: world.size / 2, y: world.size / 2, zoom: 1 };
      this.hover = null;         // {x,y}
      this.tool = null;          // selected build type or 'remove'
      this.dir = 0;
      this.selected = null;      // entity being inspected
      this.beltAnim = 0;
      this.minimapVersion = -1;
      this.minimap = document.createElement('canvas');
      this.minimap.width = world.size; this.minimap.height = world.size;
      this.particles = [];
    }

    resize() {
      const r = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(r.width * dpr);
      this.canvas.height = Math.floor(r.height * dpr);
      this.canvas.style.width = r.width + 'px';
      this.canvas.style.height = r.height + 'px';
      this.dpr = dpr;
      this.vw = r.width; this.vh = r.height;
    }

    screenToWorld(sx, sy) {
      const s = T * this.cam.zoom;
      return { x: (sx - this.vw / 2) / s + this.cam.x, y: (sy - this.vh / 2) / s + this.cam.y };
    }
    worldToScreen(wx, wy) {
      const s = T * this.cam.zoom;
      return { x: (wx - this.cam.x) * s + this.vw / 2, y: (wy - this.cam.y) * s + this.vh / 2 };
    }

    burst(x, y, col) {
      for (let i = 0; i < 6; i++) {
        this.particles.push({ x: x + 0.5, y: y + 0.5, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2 - 1, life: 0.5, col });
      }
    }

    draw(dt) {
      const g = this.ctx, w = this.world, sim = this.sim;
      this.beltAnim += dt * sim.beltSpeed();
      const dpr = this.dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#141d14';
      g.fillRect(0, 0, this.vw, this.vh);
      const s = T * this.cam.zoom;
      const x0 = Math.floor(this.cam.x - this.vw / 2 / s) - 1;
      const y0 = Math.floor(this.cam.y - this.vh / 2 / s) - 1;
      const x1 = Math.ceil(this.cam.x + this.vw / 2 / s) + 1;
      const y1 = Math.ceil(this.cam.y + this.vh / 2 / s) + 1;
      const ox = this.vw / 2 - this.cam.x * s;
      const oy = this.vh / 2 - this.cam.y * s;
      const time = sim.time;

      // terrain
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!w.inside(x, y)) continue;
          const sx = Math.round(ox + x * s), sy = Math.round(oy + y * s);
          const i = w.idx(x, y);
          const h1 = w.hash(x, y, 7), h2 = w.hash(x, y, 8);
          const tile = w.tiles[i];
          g.save();
          g.translate(sx, sy);
          g.scale(s / T, s / T);
          if (tile === 1) {
            drawWater(g, 0, 0, h1, time, { n: w.tileAt(x, y - 1) !== 1, s: w.tileAt(x, y + 1) !== 1, w: w.tileAt(x - 1, y) !== 1, e: w.tileAt(x + 1, y) !== 1 });
          } else if (tile === 2) drawSand(g, 0, 0, h1);
          else {
            drawGrass(g, 0, 0, h1, h2);
            if (w.ore[i]) drawOre(g, 0, 0, w.ore[i], h1, w.rich[i]);
          }
          g.restore();
        }
      }

      // grid overlay while building
      if (this.tool && this.tool !== 'remove' && this.cam.zoom > 0.5) {
        g.strokeStyle = 'rgba(255,255,255,0.06)';
        g.lineWidth = 1;
        g.beginPath();
        for (let x = x0; x <= x1; x++) { const sx = Math.round(ox + x * s) + 0.5; g.moveTo(sx, Math.max(0, oy)); g.lineTo(sx, Math.min(this.vh, oy + w.size * s)); }
        for (let y = y0; y <= y1; y++) { const sy = Math.round(oy + y * s) + 0.5; g.moveTo(Math.max(0, ox), sy); g.lineTo(Math.min(this.vw, ox + w.size * s), sy); }
        g.stroke();
      }

      // entities (two passes: ground machines, then trees on top edges? keep single pass + trees after for depth)
      const drawList = [];
      for (const e of sim.entities) {
        if (e.x < x0 - 1 || e.x > x1 + 1 || e.y < y0 - 1 || e.y > y1 + 1) continue;
        drawList.push(e);
      }
      for (const e of drawList) this.drawEntity(g, e, ox, oy, s, time);

      // trees, saplings & rocks
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!w.inside(x, y)) continue;
        const i = w.idx(x, y);
        const tv = w.trees.get(i), rv = w.rocks.get(i), sv = w.saplings.get(i);
        if (tv === undefined && rv === undefined && sv === undefined) continue;
        const sx = Math.round(ox + x * s), sy = Math.round(oy + y * s);
        const sprite = tv !== undefined ? treeSprite(tv) : rv !== undefined ? rockSprite(rv) : saplingSprite(sv.v);
        g.drawImage(sprite, sx, sy, Math.ceil(s), Math.ceil(s));
      }

      // particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3 * dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, p.life * 2);
        g.fillStyle = p.col;
        g.fillRect(ox + p.x * s - 2, oy + p.y * s - 2, 4, 4);
        g.globalAlpha = 1;
      }

      // hover ghost / highlight
      if (this.hover) this.drawHover(g, ox, oy, s);

      // selection ring
      if (this.selected && sim.entities.includes(this.selected)) {
        const e = this.selected;
        g.strokeStyle = '#c8f169';
        g.lineWidth = 2;
        g.strokeRect(ox + e.x * s + 1, oy + e.y * s + 1, s - 2, s - 2);
      }

      // night tint
      const phase = (time % D.DAY_LEN) / D.DAY_LEN;
      let dark = 0;
      if (phase > D.DAY_PORTION) {
        const np = (phase - D.DAY_PORTION) / (1 - D.DAY_PORTION);
        dark = Math.sin(np * Math.PI) * 0.38;
      }
      if (dark > 0.01) {
        g.fillStyle = `rgba(8,12,30,${dark.toFixed(3)})`;
        g.fillRect(0, 0, this.vw, this.vh);
      }
    }

    beltCorner(e) {
      const [dx, dy] = DIRS[e.dir];
      const prev = this.sim.at(e.x - dx, e.y - dy);
      if (prev && (prev.type === 'belt' || (prev.type === 'under' && prev.mode === 'out')) && prev.dir !== e.dir) {
        // prev flows into our side
        const rel = (prev.dir - e.dir + 4) % 4;
        if (rel === 1) return 'left';
        if (rel === 3) return 'right';
      }
      return 'straight';
    }

    itemPos(e, it) {
      // position along belt incl. corner entry
      const corner = e.type === 'belt' ? this.beltCorner(e) : 'straight';
      const [dx, dy] = DIRS[e.dir];
      const cx = e.x + 0.5, cy = e.y + 0.5;
      if (corner === 'straight' || it.p >= 0.5) {
        return { x: cx + dx * (it.p - 0.5), y: cy + dy * (it.p - 0.5) };
      }
      // entering from side: first half curves in
      const rel = corner === 'left' ? 1 : 3;
      const [sx, sy] = DIRS[(e.dir + rel) % 4];
      const t = it.p * 2; // 0..1 across first half
      return { x: cx + sx * 0.5 * (1 - t), y: cy + sy * 0.5 * (1 - t) };
    }

    drawEntity(g, e, ox, oy, s, time) {
      const sx = ox + e.x * s, sy = oy + e.y * s;
      const sim = this.sim;
      g.save();
      g.translate(sx + s / 2, sy + s / 2);
      if (e.type === 'belt' || e.type === 'under') {
        g.rotate(e.dir * Math.PI / 2);
        g.translate(-s / 2, -s / 2);
        if (e.type === 'belt') {
          g.drawImage(beltSprite(this.beltCorner(e)), 0, 0, s, s);
          // animated chevrons
          const off = (this.beltAnim % 0.5) * 2 * s / 2;
          g.fillStyle = '#c8b458';
          for (let k = -1; k < 3; k++) {
            const cxp = ((k * 0.5 * s + off * 0.5) % (s * 1.5) + s * 1.5) % (s * 1.5) - s * 0.25;
            if (cxp < 2 || cxp > s - 6) continue;
            g.beginPath();
            g.moveTo(cxp, s * 0.32); g.lineTo(cxp + s * 0.12, s * 0.5); g.lineTo(cxp, s * 0.68);
            g.lineTo(cxp + s * 0.05, s * 0.5); g.closePath(); g.fill();
          }
        } else {
          g.drawImage(buildingSprite('under'), 0, 0, s, s);
          g.fillStyle = e.mode === 'in' ? '#e0a040' : '#7cc24a';
          g.fillRect(s * 0.28, s * 0.42, s * 0.44, s * 0.16);
          if (e.pair) {
            g.fillStyle = '#c8f169';
            g.fillRect(s * 0.44, s * 0.1, s * 0.12, s * 0.12);
          }
        }
      } else if (e.type === 'wind') {
        g.drawImage(buildingSprite('wind'), -s / 2, -s / 2, s, s);
        const ang = time * 2.2 + e.id;
        g.strokeStyle = '#e8ecef'; g.lineWidth = Math.max(1.5, s * 0.06);
        for (let b = 0; b < 3; b++) {
          const a = ang + b * Math.PI * 2 / 3;
          g.beginPath(); g.moveTo(0, -s * 0.12);
          g.lineTo(Math.cos(a) * s * 0.34, -s * 0.12 + Math.sin(a) * s * 0.34); g.stroke();
        }
      } else if (e.type === 'inserter') {
        g.rotate(e.dir * Math.PI / 2);
        g.drawImage(buildingSprite('inserter'), -s / 2, -s / 2, s, s);
        // arm swings from back (-x) to front (+x)
        const t = e.hold ? e.holdT : 0;
        const ang = Math.PI - t * Math.PI; // pi = back, 0 = front
        const ax = Math.cos(ang) * s * 0.38, ay = Math.sin(ang) * s * 0.05;
        g.strokeStyle = '#e0c060'; g.lineWidth = Math.max(2, s * 0.09);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(ax, ay); g.stroke();
        if (e.hold) drawItemIcon(g, e.hold.item, ax, ay, s * 0.34);
      } else {
        g.rotate(e.dir * Math.PI / 2);
        g.drawImage(buildingSprite(e.type), -s / 2, -s / 2, s, s);
        // furnace fire glow
        if (e.type === 'furnace' && e.craft && e.fuel > 0) {
          const fl = 0.6 + 0.4 * Math.sin(time * 9 + e.id);
          g.fillStyle = `rgba(255,${140 + Math.floor(fl * 60)},40,${(0.55 + fl * 0.35).toFixed(2)})`;
          g.fillRect(-s * 0.16, s * 0.06, s * 0.32, s * 0.2);
        }
        if (e.type === 'bio' && e.craft) {
          const b = (Math.sin(time * 3 + e.id) + 1) / 2;
          g.fillStyle = 'rgba(200,255,180,0.5)';
          g.fillRect(-s * 0.06, -s * 0.05 - b * s * 0.12, s * 0.08, s * 0.08);
        }
        if (e.type === 'drill' && e.status === 'working') {
          const b = Math.sin(time * 12 + e.id) * s * 0.04;
          g.fillStyle = '#8a939c';
          g.fillRect(-s * 0.08, -s * 0.15 + b, s * 0.16, s * 0.2);
        }
        if (e.type === 'woodcutter' && e.status === 'working') {
          // spinning saw blade
          const ang = time * 10 + e.id;
          g.save();
          g.translate(s * 0.22, s * 0.22);
          g.rotate(ang);
          g.strokeStyle = '#c8ccd0'; g.lineWidth = Math.max(1.5, s * 0.05);
          g.beginPath(); g.arc(0, 0, s * 0.13, 0, Math.PI * 2); g.stroke();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2;
            g.beginPath(); g.moveTo(Math.cos(a) * s * 0.13, Math.sin(a) * s * 0.13);
            g.lineTo(Math.cos(a) * s * 0.19, Math.sin(a) * s * 0.19); g.stroke();
          }
          g.restore();
        }
        if (e.type === 'quarry' && e.status === 'working') {
          const b = Math.abs(Math.sin(time * 8 + e.id)) * s * 0.06;
          g.fillStyle = '#a5a094';
          g.fillRect(-s * 0.1, -s * 0.02 - b, s * 0.2, s * 0.14);
        }
        if (e.type === 'lab' && e.status === 'working') {
          g.fillStyle = `rgba(124,194,74,${0.4 + 0.3 * Math.sin(time * 5)})`;
          g.fillRect(-s * 0.22, -s * 0.02, s * 0.12, s * 0.14);
        }
        // progress bar
        if (e.craft || (e.type === 'drill' && e.prog > 0.02) || (e.type === 'pump' && e.prog > 0.02) || (e.type === 'lab' && e.prog > 0.02) || (e.type === 'woodcutter' && e.prog > 0.02) || (e.type === 'quarry' && e.prog > 0.02)) {
          const p = Math.min(1, e.prog);
          g.fillStyle = '#00000088'; g.fillRect(-s * 0.4, s * 0.36, s * 0.8, s * 0.1);
          g.fillStyle = '#c8f169'; g.fillRect(-s * 0.4, s * 0.36, s * 0.8 * p, s * 0.1);
        }
        // fuel bar
        if ((e.type === 'furnace' || e.type === 'biogen') && e.fuelMax > 0) {
          g.fillStyle = '#00000088'; g.fillRect(-s * 0.4, -s * 0.46, s * 0.8, s * 0.08);
          g.fillStyle = '#e0a040'; g.fillRect(-s * 0.4, -s * 0.46, s * 0.8 * Math.max(0, Math.min(1, e.fuel / 24)), s * 0.08);
        }
      }
      g.restore();

      // items on belts (unrotated space)
      if (e.type === 'belt' || (e.type === 'under' && e.mode === 'out')) {
        for (const it of e.items) {
          const pos = this.itemPos(e, it);
          drawItemIcon(g, it.item, ox + pos.x * s, oy + pos.y * s, s * 0.42);
        }
      }

      // status dot
      if (this.cam.zoom > 0.55 && e.type !== 'belt' && e.type !== 'under' && e.type !== 'chest' && e.type !== 'solar' && e.type !== 'wind') {
        const col = e.status === 'working' ? '#7cc24a' : e.status === 'no-power' ? '#e05a5a' : e.status === 'no-fuel' ? '#e0a040' : e.status === 'blocked' || e.status === 'depleted' || e.status === 'no-trees' || e.status === 'no-rocks' ? '#e0a040' : e.status === 'no-packs' ? '#4aa3e0' : '#6b737b';
        g.fillStyle = col;
        g.fillRect(sx + s - Math.max(4, s * 0.16), sy + 2, Math.max(3, s * 0.12), Math.max(3, s * 0.12));
      }
    }

    drawHover(g, ox, oy, s) {
      const { x, y } = this.hover;
      const sim = this.sim;
      const sx = ox + x * s, sy = oy + y * s;
      if (this.tool === 'remove') {
        const e = sim.at(x, y);
        g.strokeStyle = e ? '#e05a5a' : 'rgba(255,255,255,0.25)';
        g.lineWidth = 2;
        g.strokeRect(sx + 1, sy + 1, s - 2, s - 2);
        if (e) { g.fillStyle = 'rgba(224,90,90,0.25)'; g.fillRect(sx, sy, s, s); }
        return;
      }
      if (!this.tool) {
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 1.5;
        g.strokeRect(sx + 1, sy + 1, s - 2, s - 2);
        return;
      }
      const chk = sim.canPlace(this.tool, x, y);
      const afford = sim.canAfford(this.tool);
      const ok = chk.ok && afford;
      g.globalAlpha = 0.65;
      if (this.tool === 'belt') {
        g.save();
        g.translate(sx + s / 2, sy + s / 2); g.rotate(this.dir * Math.PI / 2); g.translate(-s / 2, -s / 2);
        g.drawImage(beltSprite('straight'), 0, 0, s, s);
        g.restore();
      } else if (this.tool === 'inserter') {
        g.save();
        g.translate(sx + s / 2, sy + s / 2); g.rotate(this.dir * Math.PI / 2);
        g.drawImage(buildingSprite('inserter'), -s / 2, -s / 2, s, s);
        g.strokeStyle = '#e0c060'; g.lineWidth = Math.max(2, s * 0.09);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.38, 0); g.stroke();
        g.restore();
        // source/target markers
        const [dx, dy] = DIRS[this.dir];
        g.fillStyle = 'rgba(124,194,74,0.3)'; g.fillRect(ox + (x + dx) * s, oy + (y + dy) * s, s, s);
        g.fillStyle = 'rgba(74,163,224,0.3)'; g.fillRect(ox + (x - dx) * s, oy + (y - dy) * s, s, s);
      } else {
        g.save();
        g.translate(sx + s / 2, sy + s / 2); g.rotate(this.dir * Math.PI / 2);
        g.drawImage(buildingSprite(this.tool), -s / 2, -s / 2, s, s);
        g.restore();
        if (['drill', 'furnace', 'assembler', 'bio', 'pump', 'lab', 'woodcutter', 'quarry'].includes(this.tool)) {
          const [dx, dy] = DIRS[this.dir];
          g.fillStyle = 'rgba(124,194,74,0.3)';
          g.fillRect(ox + (x + dx) * s, oy + (y + dy) * s, s, s);
        }
        if (this.tool === 'woodcutter' || this.tool === 'quarry') {
          const r = this.tool === 'woodcutter' ? D.WOOD_RADIUS : D.QUARRY_RADIUS;
          g.fillStyle = 'rgba(124,194,74,0.12)';
          g.fillRect(ox + (x - r) * s, oy + (y - r) * s, s * (r * 2 + 1), s * (r * 2 + 1));
          g.strokeStyle = 'rgba(200,241,105,0.35)';
          g.lineWidth = 1;
          g.strokeRect(ox + (x - r) * s + 0.5, oy + (y - r) * s + 0.5, s * (r * 2 + 1) - 1, s * (r * 2 + 1) - 1);
        }
      }
      g.globalAlpha = 1;
      g.strokeStyle = ok ? '#7cc24a' : '#e05a5a';
      g.lineWidth = 2;
      g.strokeRect(sx + 1, sy + 1, s - 2, s - 2);
      this.hoverWhy = ok ? null : (!afford ? 'Not enough resources' : chk.why);
    }

    drawMinimap(mmCanvas) {
      const w = this.world;
      if (this.minimapVersion !== w.version) {
        this.minimapVersion = w.version;
        const g = this.minimap.getContext('2d');
        const img = g.createImageData(w.size, w.size);
        for (let i = 0; i < w.size * w.size; i++) {
          let r = 61, gg = 107, b = 53;
          if (w.tiles[i] === 1) { r = 43; gg = 106; b = 148; }
          else if (w.tiles[i] === 2) { r = 201; gg = 185; b = 138; }
          else if (w.ore[i]) {
            const c = ORE_COLORS[w.ore[i]][0];
            r = parseInt(c.slice(1, 3), 16); gg = parseInt(c.slice(3, 5), 16); b = parseInt(c.slice(5, 7), 16);
          } else if (w.trees.has(i)) { r = 34; gg = 74; b = 32; }
          else if (w.saplings.has(i)) { r = 61; gg = 122; b = 52; }
          img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      }
      const mg = mmCanvas.getContext('2d');
      mg.imageSmoothingEnabled = false;
      mg.drawImage(this.minimap, 0, 0, mmCanvas.width, mmCanvas.height);
      const scale = mmCanvas.width / w.size;
      for (const e of this.sim.entities) {
        mg.fillStyle = e.type === 'belt' || e.type === 'under' ? '#8a939c' : '#c8f169';
        mg.fillRect(e.x * scale, e.y * scale, Math.max(1.5, scale), Math.max(1.5, scale));
      }
      const vw = this.vw / (T * this.cam.zoom) * scale, vh = this.vh / (T * this.cam.zoom) * scale;
      mg.strokeStyle = '#ffffff';
      mg.lineWidth = 1;
      mg.strokeRect(this.cam.x * scale - vw / 2, this.cam.y * scale - vh / 2, vw, vh);
    }
  };
})();