'use strict';
/* Verdant Foundry — UI wiring, input, game loop, persistence. */
window.VF = window.VF || {};
(() => {
  const D = VF.DATA;
  const SAVE_KEY = 'verdant-foundry-save-v2';
  const $ = (s) => document.querySelector(s);

  let world, sim, render;
  let paused = false, speed = 1, acc = 0, lastTime = 0;
  let tool = null, dir = 0;
  let dragging = null; // {mode:'pan'|'build'|'remove', ...}
  const pointers = new Map(); // active touch/mouse pointers for pinch zoom
  let pinch = null;
  let lastPlacedKey = null;
  let toastTimer = null;
  let uiTimer = 0;

  const canvas = $('#world');
  const hintBar = $('#hint-bar');

  /* ---------- boot / persistence ---------- */
  function newWorld(seed) {
    world = new VF.World(seed);
    sim = new VF.Sim(world);
    afterLoad();
    toast('A new wilderness awaits. Gather wood and stone to begin.');
  }

  function afterLoad() {
    render = new VF.Render(canvas, world, sim);
    render.resize();
    render.cam.x = world.size / 2; render.cam.y = world.size / 2;
    render.tool = null; render.dir = 0;
    tool = null; dir = 0;
    buildToolbar();
    refreshInventory();
    refreshResearchChip();
    closeInspector();
    closeSide();
    updateToolInfo();
  }

  function saveGame(silent) {
    try {
      const payload = { seed: world.seed, world: world.diffs(), sim: sim.diff(), cam: { x: render.cam.x, y: render.cam.y, zoom: render.cam.zoom }, savedAt: Date.now() };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      if (!silent) toast('Game saved.');
      return true;
    } catch (err) {
      if (!silent) toast('Save failed: storage unavailable.');
      return false;
    }
  }

  function loadGame(silent) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { if (!silent) toast('No saved game found.'); return false; }
      const payload = JSON.parse(raw);
      world = new VF.World(payload.seed);
      world.applyDiffs(payload.world);
      sim = new VF.Sim(world, payload.sim);
      sim.rebuildGrid();
      afterLoad();
      if (payload.cam) Object.assign(render.cam, payload.cam);
      if (!silent) toast('Game loaded.');
      return true;
    } catch (err) {
      if (!silent) toast('Load failed: save corrupted.');
      return false;
    }
  }

  /* ---------- toast ---------- */
  function toast(text, ms) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 3200);
  }

  /* ---------- toolbar ---------- */
  function buildToolbar() {
    const bar = $('#toolbar');
    bar.innerHTML = '';
    const mk = (id, label, icon, key, cost) => {
      const b = document.createElement('button');
      b.className = 'tool-btn';
      b.dataset.tool = id;
      b.title = label + (cost ? ' — ' + cost : '');
      b.innerHTML = `<img alt="" src="${icon}"><span class="t-label">${label}</span>${key ? `<kbd>${key}</kbd>` : ''}`;
      b.addEventListener('click', () => selectTool(tool === id ? null : id));
      bar.appendChild(b);
      return b;
    };
    // item-style icons for buildings: render building sprite to data URL
    const buildingIcon = (type) => {
      const c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      const g = c.getContext('2d');
      const src = document.createElement('canvas');
      // reuse renderer sprite via a temp render? simplest: draw from VF internal cache through a mini render
      return VF.buildingIconURL(type);
    };
    mk('belt', 'Belt', buildingIcon('belt'), '1', '1 iron plate → 2');
    mk('under', 'Underground', buildingIcon('under'), '2', '4 iron + 2 brick → 2');
    mk('inserter', 'Inserter', buildingIcon('inserter'), '3', '3 iron plates');
    mk('drill', 'Drill', buildingIcon('drill'), '4', '6 iron plates');
    mk('woodcutter', 'Woodcutter', buildingIcon('woodcutter'), '', '4 iron + 2 wood');
    mk('quarry', 'Quarry', buildingIcon('quarry'), '', '6 iron + 4 stone');
    mk('furnace', 'Furnace', buildingIcon('furnace'), '5', '6 stone');
    mk('assembler', 'Assembler', buildingIcon('assembler'), '6', '8 iron + 4 copper');
    mk('bio', 'Bio-processor', buildingIcon('bio'), '7', '4 iron + 4 stone');
    mk('chest', 'Chest', buildingIcon('chest'), '8', '4 wood');
    mk('lab', 'Lab', buildingIcon('lab'), '9', '8 iron + 4 copper');
    mk('pump', 'Pump', buildingIcon('pump'), '0', '4 iron plates');
    mk('solar', 'Solar', buildingIcon('solar'), '', '4 iron + 2 copper');
    mk('wind', 'Wind', buildingIcon('wind'), '', '6 iron + 2 copper');
    mk('biogen', 'Bio-generator', buildingIcon('biogen'), '', '4 steel + 6 brick');
    mk('remove', 'Remove', 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="4" fill="#3a2424"/><path d="M9 9l14 14M23 9L9 23" stroke="#e05a5a" stroke-width="3.5" stroke-linecap="round"/></svg>'), 'X', 'refund materials');
  }

  function selectTool(id) {
    if (id && D.BUILDINGS[id] && D.BUILDINGS[id].tech && !sim.done[D.BUILDINGS[id].tech]) {
      toast('Research "' + D.TECHS[D.BUILDINGS[id].tech].name + '" to unlock the ' + D.BUILDINGS[id].name.toLowerCase() + '.');
      openResearch();
      return;
    }
    tool = id;
    render.tool = id;
    closeInspector();
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('is-active', b.dataset.tool === id));
    updateToolInfo();
    canvas.focus();
  }

  function updateToolInfo() {
    const name = $('#tool-name'), cost = $('#tool-cost');
    if (!tool) { name.textContent = 'Hand — click to gather / inspect'; cost.textContent = ''; }
    else if (tool === 'remove') { name.textContent = 'Remove building'; cost.textContent = 'materials refunded'; }
    else {
      const b = D.BUILDINGS[tool];
      name.textContent = b.name + (b.yield ? ' (×' + b.yield + ' per craft)' : '');
      cost.textContent = Object.entries(b.cost).map(([i, n]) => n + ' ' + D.ITEMS[i].name.toLowerCase()).join(' + ');
    }
    hintBar.textContent = tool && tool !== 'remove' ? 'Click to place · drag to paint belts · R rotates · Esc cancels' : '';
  }

  /* ---------- inventory ---------- */
  const INV_ORDER = ['wood', 'stone', 'coal', 'iron-ore', 'copper-ore', 'iron-plate', 'copper-plate', 'steel-plate', 'brick', 'biomass', 'water', 'wire', 'circuit', 'pack-botany', 'pack-industry', 'pack-eco'];

  function refreshInventory() {
    const inv = $('#inventory');
    inv.innerHTML = '';
    for (const item of INV_ORDER) {
      const n = sim.inv[item] || 0;
      if (n <= 0) continue;
      const el = document.createElement('div');
      el.className = 'inv-item';
      el.title = D.ITEMS[item].name + ': ' + n;
      el.innerHTML = `<img alt="${D.ITEMS[item].name}" src="${VF.itemIconURL(item)}"><span>${n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n}</span>`;
      inv.appendChild(el);
    }
    // building stock (crafted items placed from inventory)
    for (const [type, b] of Object.entries(D.BUILDINGS)) {
      const n = sim.inv[type] || 0;
      if (n <= 0) continue;
      const el = document.createElement('div');
      el.className = 'inv-item inv-building';
      el.title = b.name + ' ×' + n + ' — click to build';
      el.innerHTML = `<img alt="${b.name}" src="${VF.buildingIconURL(type)}"><span>${n}</span>`;
      el.addEventListener('click', () => selectTool(type));
      inv.appendChild(el);
    }
    // craft buttons for buildings
    const craft = document.createElement('button');
    craft.className = 'craft-btn';
    craft.textContent = '⚒ Craft';
    craft.title = 'Open crafting panel';
    craft.addEventListener('click', openCraft);
    inv.appendChild(craft);
  }

  /* ---------- crafting panel ---------- */
  function openCraft() {
    const body = $('#side-body');
    $('#side-title').textContent = 'Hand crafting';
    body.innerHTML = '';
    for (const [type, b] of Object.entries(D.BUILDINGS)) {
      if (b.tech && !sim.done[b.tech]) continue;
      const row = document.createElement('div');
      row.className = 'craft-row';
      const costs = Object.entries(b.cost).map(([i, n]) => {
        const have = sim.inv[i] || 0;
        return `<span class="${have >= n ? 'ok' : 'bad'}">${n} ${D.ITEMS[i].name}</span>`;
      }).join(' + ');
      row.innerHTML = `<img alt="" src="${VF.buildingIconURL(type)}"><div class="craft-info"><b>${b.name}${b.yield ? ' ×' + b.yield : ''}</b><small>${costs}</small><small class="dim">${b.desc}</small></div>`;
      const btn = document.createElement('button');
      btn.textContent = 'Craft';
      btn.disabled = !sim.canCraft(type);
      btn.addEventListener('click', () => {
        if (!sim.payCost(type)) return;
        sim.inv[type] = (sim.inv[type] || 0) + (b.yield || 1);
        sfx('score');
        refreshInventory(); openCraft();
        toast('Crafted ' + b.name + (b.yield ? ' ×' + b.yield : '') + '.');
      });
      row.appendChild(btn);
      body.appendChild(row);
    }
    $('#side-panel').hidden = false;
  }

  function closeSide() { $('#side-panel').hidden = true; }

  /* ---------- inspector ---------- */
  const STATUS_TEXT = {
    working: 'Working', idle: 'Idle', 'no-power': 'No power', 'no-fuel': 'No fuel',
    blocked: 'Output blocked', depleted: 'Deposit depleted', 'no-packs': 'Needs science packs',
    'no-trees': 'No trees in range', 'no-rocks': 'No rocks in range',
  };

  const sfx = (name) => { if (window.GameSfx) window.GameSfx.play(name); };

  function openInspector(e) {
    render.selected = e;
    const panel = $('#inspector');
    panel.hidden = false;
    refreshInspector();
  }

  function closeInspector() {
    $('#inspector').hidden = true;
    if (render) render.selected = null;
  }

  function refreshInspector() {
    const e = render && render.selected;
    if (!e || !sim.entities.includes(e)) { closeInspector(); return; }
    const b = D.BUILDINGS[e.type];
    $('#insp-title').textContent = b.name;
    const body = $('#insp-body');
    body.innerHTML = '';

    const status = document.createElement('p');
    status.className = 'insp-status st-' + (e.status || 'idle');
    status.textContent = STATUS_TEXT[e.status] || e.status || 'Idle';
    body.appendChild(status);

    const desc = document.createElement('p');
    desc.className = 'dim';
    desc.textContent = b.desc;
    body.appendChild(desc);

    // recipe picker
    if (e.type === 'assembler' || e.type === 'bio') {
      const label = document.createElement('p');
      label.className = 'insp-label';
      label.textContent = 'Recipe';
      body.appendChild(label);
      const picker = document.createElement('div');
      picker.className = 'recipe-list';
      for (const [id, r] of Object.entries(D.RECIPES)) {
        if (r.machine !== (e.type === 'bio' ? 'bio' : 'assembler')) continue;
        if (r.tech && !sim.done[r.tech]) continue;
        const btn = document.createElement('button');
        btn.className = 'recipe-btn' + (e.recipe === id ? ' is-active' : '');
        const outItem = Object.keys(r.out)[0];
        btn.innerHTML = `<img alt="" src="${VF.itemIconURL(outItem)}"><span>${r.name}</span><small>${Object.entries(r.in).map(([i, n]) => n + ' ' + D.ITEMS[i].name).join(' + ')}</small>`;
        btn.addEventListener('click', () => {
          // refund buffered inputs that no longer fit
          const nr = D.RECIPES[id];
          for (const [item, n] of Object.entries(e.in)) {
            if (n > 0 && !nr.in[item]) { sim.inv[item] = (sim.inv[item] || 0) + n; e.in[item] = 0; }
          }
          e.recipe = id; e.craft = false; e.prog = 0;
          refreshInventory(); refreshInspector();
        });
        picker.appendChild(btn);
      }
      body.appendChild(picker);
    }

    if (e.type === 'under') {
      const p = document.createElement('p');
      p.className = 'dim';
      p.textContent = e.pair ? (e.mode === 'in' ? 'Entry — linked to exit.' : 'Exit — linked to entry.') : 'Unlinked. Place a matching mouth in line (up to 4 tiles).';
      body.appendChild(p);
      const flip = document.createElement('button');
      flip.textContent = 'Reverse direction';
      flip.addEventListener('click', () => { sim.setUnderMode(e, e.mode === 'in' ? 'out' : 'in'); refreshInspector(); });
      body.appendChild(flip);
    }

    if (e.type === 'drill') {
      const i = world.idx(e.x, e.y);
      const p = document.createElement('p');
      p.className = 'dim';
      p.textContent = 'Deposit: ' + (world.rich[i] > 0 ? world.rich[i] + ' ore remaining' : 'depleted');
      body.appendChild(p);
    }

    if (e.type === 'woodcutter' || e.type === 'quarry') {
      const r = e.type === 'woodcutter' ? D.WOOD_RADIUS : D.QUARRY_RADIUS;
      let trees = 0, saplings = 0, rocks = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = e.x + dx, y = e.y + dy;
        if (!world.inside(x, y)) continue;
        const i = world.idx(x, y);
        if (world.trees.has(i)) trees++;
        if (world.saplings.has(i)) saplings++;
        if (world.rocks.has(i)) rocks++;
      }
      const p = document.createElement('p');
      p.className = 'dim';
      p.textContent = e.type === 'woodcutter'
        ? `Range ${r} tiles: ${trees} mature tree${trees === 1 ? '' : 's'} · ${saplings} sapling${saplings === 1 ? '' : 's'} growing. Felled trees regrow.`
        : `Range ${r} tiles: ${rocks} rock${rocks === 1 ? '' : 's'} left. Rocks do not regrow.`;
      body.appendChild(p);
    }

    // buffers
    const showBuf = (title, map) => {
      const entries = Object.entries(map).filter(([, n]) => n > 0);
      if (!entries.length) return;
      const label = document.createElement('p');
      label.className = 'insp-label';
      label.textContent = title;
      body.appendChild(label);
      const row = document.createElement('div');
      row.className = 'buf-row';
      for (const [item, n] of entries) {
        row.innerHTML += `<span class="buf-item" title="${D.ITEMS[item].name}"><img alt="" src="${VF.itemIconURL(item)}">${n}</span>`;
      }
      body.appendChild(row);
    };
    showBuf('Input', e.in);
    showBuf('Output', e.out);
    if (e.type === 'belt' || (e.type === 'under' && e.mode === 'out')) {
      const counts = {};
      for (const it of e.items) counts[it.item] = (counts[it.item] || 0) + 1;
      showBuf('On belt', counts);
    }
    if (e.fuel > 0) {
      const p = document.createElement('p');
      p.className = 'dim';
      p.textContent = 'Fuel: ' + (D.ITEMS[e.fuelItem] ? D.ITEMS[e.fuelItem].name + ' · ' : '') + e.fuel.toFixed(1) + 's of burn left';
      body.appendChild(p);
    }
    if (e.craft || e.prog > 0) {
      const track = document.createElement('div');
      track.className = 'pm-track insp-track';
      track.innerHTML = `<i style="width:${Math.min(100, e.prog * 100).toFixed(0)}%"></i>`;
      body.appendChild(track);
    }

    // chest take-all
    if (e.type === 'chest') {
      const take = document.createElement('button');
      take.textContent = 'Take all';
      take.addEventListener('click', () => {
        for (const [item, n] of Object.entries(e.in)) if (n > 0) { sim.inv[item] = (sim.inv[item] || 0) + n; e.in[item] = 0; }
        refreshInventory(); refreshInspector();
      });
      body.appendChild(take);
    }

    // manual feed for labs & machines (quality of life: insert from inventory)
    if (['lab', 'furnace', 'biogen', 'assembler', 'bio'].includes(e.type)) {
      const label = document.createElement('p');
      label.className = 'insp-label';
      label.textContent = 'Insert from inventory';
      body.appendChild(label);
      const row = document.createElement('div');
      row.className = 'buf-row';
      let any = false;
      for (const item of INV_ORDER) {
        if ((sim.inv[item] || 0) <= 0) continue;
        const btn = document.createElement('button');
        btn.className = 'feed-btn';
        btn.title = 'Insert 5 ' + D.ITEMS[item].name;
        btn.innerHTML = `<img alt="" src="${VF.itemIconURL(item)}">`;
        btn.addEventListener('click', () => {
          let moved = 0;
          for (let k = 0; k < 5 && (sim.inv[item] || 0) > 0; k++) {
            if (sim.accept(e, item)) { sim.inv[item]--; moved++; } else break;
          }
          if (!moved) toast(D.ITEMS[item].name + ' does not fit here.');
          refreshInventory(); refreshInspector();
        });
        row.appendChild(btn);
        any = true;
      }
      if (!any) row.innerHTML = '<span class="dim">Inventory empty</span>';
      body.appendChild(row);
    }

    const rm = document.createElement('button');
    rm.className = 'danger';
    rm.textContent = 'Remove (refund)';
    rm.addEventListener('click', () => { sim.remove(e); closeInspector(); refreshInventory(); });
    body.appendChild(rm);
  }

  /* ---------- research panel ---------- */
  function openResearch() {
    $('#side-title').textContent = 'Research tree';
    const body = $('#side-body');
    body.innerHTML = '';
    const tiers = {};
    for (const [id, t] of Object.entries(D.TECHS)) (tiers[t.tier] = tiers[t.tier] || []).push([id, t]);
    for (const tier of Object.keys(tiers).sort((a, b) => a - b)) {
      const head = document.createElement('p');
      head.className = 'insp-label';
      head.textContent = 'Tier ' + (+tier + 1);
      body.appendChild(head);
      for (const [id, t] of tiers[tier]) {
        const unlocked = t.prereq.every(p => sim.done[p]);
        const done = !!sim.done[id];
        const active = sim.research.id === id;
        const card = document.createElement('div');
        card.className = 'tech-card' + (done ? ' done' : active ? ' active' : !unlocked ? ' locked' : '');
        const packIcon = VF.itemIconURL(t.pack);
        card.innerHTML = `<div class="tech-head"><img alt="" src="${packIcon}"><b>${t.name}</b><span class="tech-cost">${t.cost} × ${D.ITEMS[t.pack].name}</span></div>
          <small>${t.desc}</small>
          ${t.prereq.length ? `<small class="dim">Requires: ${t.prereq.map(p => D.TECHS[p].name).join(', ')}</small>` : ''}`;
        if (done) card.innerHTML += '<span class="tech-state">✓ Researched</span>';
        else if (active) {
          const pct = Math.floor(sim.research.progress / t.cost * 100);
          card.innerHTML += `<div class="pm-track"><i style="width:${pct}%"></i></div><span class="tech-state">${sim.research.progress} / ${t.cost} packs</span>`;
        } else if (unlocked) {
          const btn = document.createElement('button');
          btn.textContent = 'Research';
          btn.addEventListener('click', () => {
            if (sim.startResearch(id)) { toast('Researching ' + t.name + '. Feed ' + D.ITEMS[t.pack].name.toLowerCase() + 's into labs.'); openResearch(); refreshResearchChip(); }
          });
          card.appendChild(btn);
        } else card.innerHTML += '<span class="tech-state">Locked</span>';
        body.appendChild(card);
      }
    }
    $('#side-panel').hidden = false;
  }

  function refreshResearchChip() {
    const id = sim.research.id;
    const name = $('#research-name'), bar = $('#research-bar');
    if (!id) { name.textContent = 'No research — press T'; bar.style.width = '0%'; return; }
    const t = D.TECHS[id];
    name.textContent = t.name + ' ' + sim.research.progress + '/' + t.cost;
    bar.style.width = Math.min(100, sim.research.progress / t.cost * 100) + '%';
  }

  /* ---------- stats panel ---------- */
  function openStats() {
    $('#side-title').textContent = 'Production (per minute)';
    const body = $('#side-body');
    body.innerHTML = '';
    const rows = [];
    for (const item of INV_ORDER) {
      const rate = sim.ratePerMin(item);
      const total = sim.produced[item] || 0;
      if (rate > 0 || total > 0) rows.push([item, rate, total]);
    }
    if (!rows.length) body.innerHTML = '<p class="dim">Nothing produced yet. Place a drill on ore to start.</p>';
    const max = Math.max(1, ...rows.map(r => r[1]));
    for (const [item, rate, total] of rows) {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `<img alt="" src="${VF.itemIconURL(item)}"><span class="stat-name">${D.ITEMS[item].name}</span><div class="pm-track"><i style="width:${(rate / max * 100).toFixed(1)}%"></i></div><b>${rate.toFixed(1)}/m</b><small class="dim">${total} total</small>`;
      body.appendChild(row);
    }
    const power = document.createElement('p');
    power.className = 'dim';
    power.textContent = `Power: ${sim.power.gen.toFixed(0)} kW generated / ${sim.power.demand.toFixed(0)} kW demanded · satisfaction ${(sim.power.sat * 100).toFixed(0)}%`;
    body.appendChild(power);
    const counts = {};
    for (const e of sim.entities) counts[e.type] = (counts[e.type] || 0) + 1;
    const line = document.createElement('p');
    line.className = 'dim';
    line.textContent = 'Buildings: ' + Object.entries(counts).map(([t, n]) => n + ' ' + D.BUILDINGS[t].name.toLowerCase()).join(', ');
    body.appendChild(line);
    $('#side-panel').hidden = false;
  }

  /* ---------- input ---------- */
  const keys = new Set();
  const HOTKEYS = { '1': 'belt', '2': 'under', '3': 'inserter', '4': 'drill', '5': 'furnace', '6': 'assembler', '7': 'bio', '8': 'chest', '9': 'lab', '0': 'pump' };

  function tileFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const p = render.screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
    return { x: Math.floor(p.x), y: Math.floor(p.y) };
  }

  function tryPlace(x, y, isDrag) {
    if (tool === 'remove') {
      const e = sim.at(x, y);
      if (e) { sim.remove(e); render.burst(x, y, '#e05a5a'); sfx('pop'); refreshInventory(); }
      return;
    }
    if (!tool) return;
    // painting over an existing belt re-orients it to the drag direction (free)
    if (isDrag && tool === 'belt') {
      const cur = sim.at(x, y);
      if (cur && cur.type === 'belt') { cur.dir = dir; lastPlacedKey = x + ',' + y; return; }
    }
    const key = x + ',' + y;
    if (isDrag && key === lastPlacedKey) return;
    const res = sim.place(tool, x, y, dir);
    if (res.ok) {
      lastPlacedKey = key;
      if (!res.rotated) { render.burst(x, y, '#7cc24a'); sfx('click'); }
      refreshInventory();
    } else if (!isDrag) {
      toast(res.why);
    }
  }

  function handClick(x, y) {
    const e = sim.at(x, y);
    if (e) { openInspector(e); return; }
    const got = world.gather(x, y);
    if (got) {
      sim.give(got.item, got.count);
      render.burst(x, y, D.ITEMS[got.item].color);
      sfx('tap');
      toast('+' + got.count + ' ' + D.ITEMS[got.item].name, 1200);
      refreshInventory();
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (ev) => {
    canvas.focus();
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      // second finger: switch to pinch zoom/pan, cancel any drag
      const [a, b] = [...pointers.values()];
      dragging = null;
      const rect = canvas.getBoundingClientRect();
      const midX = (a.x + b.x) / 2 - rect.left, midY = (a.y + b.y) / 2 - rect.top;
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: render.cam.zoom, world: render.screenToWorld(midX, midY) };
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
    const t = tileFromEvent(ev);
    if (ev.button === 2) {
      if (tool) { selectTool(null); return; }
      dragging = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, cx: render.cam.x, cy: render.cam.y };
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
    if (ev.button === 1 || (ev.button === 0 && !tool)) {
      if (ev.button === 0 && !tool) {
        // left click with no tool: gather/inspect, but drag pans
        dragging = { mode: 'hand', sx: ev.clientX, sy: ev.clientY, cx: render.cam.x, cy: render.cam.y, moved: false, tile: t };
      } else {
        dragging = { mode: 'pan', sx: ev.clientX, sy: ev.clientY, cx: render.cam.x, cy: render.cam.y };
      }
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
    if (ev.button === 0) {
      const paintable = tool === 'belt' || tool === 'under';
      dragging = { mode: 'build', tile: t, start: t, placedStart: !paintable };
      lastPlacedKey = null;
      if (!paintable) tryPlace(t.x, t.y, false);
      canvas.setPointerCapture(ev.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const rect = canvas.getBoundingClientRect();
      const midX = (a.x + b.x) / 2 - rect.left, midY = (a.y + b.y) / 2 - rect.top;
      render.cam.zoom = Math.max(0.4, Math.min(3, pinch.zoom * dist / pinch.dist));
      const s = 32 * render.cam.zoom;
      render.cam.x = pinch.world.x - (midX - render.vw / 2) / s;
      render.cam.y = pinch.world.y - (midY - render.vh / 2) / s;
      return;
    }
    const t = tileFromEvent(ev);
    render.hover = t;
    if (!dragging) return;
    if (dragging.mode === 'pan' || dragging.mode === 'hand') {
      const dx = ev.clientX - dragging.sx, dy = ev.clientY - dragging.sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) dragging.moved = true;
      if (dragging.mode === 'pan' || dragging.moved) {
        const s = 32 * render.cam.zoom;
        render.cam.x = dragging.cx - dx / s;
        render.cam.y = dragging.cy - dy / s;
      }
    } else if (dragging.mode === 'build' && (tool === 'belt' || tool === 'under' || tool === 'remove')) {
      const prev = dragging.tile;
      if (t.x !== prev.x || t.y !== prev.y) {
        // first movement: orient the starting belt along the drag, then place it
        if (!dragging.placedStart) {
          dir = dirFromDelta(Math.sign(t.x - dragging.start.x), Math.sign(t.y - dragging.start.y), dir);
          render.dir = dir;
          tryPlace(dragging.start.x, dragging.start.y, false);
          dragging.placedStart = true;
        }
        let px = prev.x, py = prev.y;
        while (px !== t.x || py !== t.y) {
          const ddx = Math.sign(t.x - px), ddy = Math.sign(t.y - py);
          const nx = ddx !== 0 ? px + ddx : px;
          const ny = ddx !== 0 ? py : py + ddy;
          if (tool === 'belt' || tool === 'under') {
            dir = dirFromDelta(nx - px, ny - py, dir);
            render.dir = dir;
          }
          px = nx; py = ny;
          tryPlace(px, py, true);
        }
        dragging.tile = { x: px, y: py };
      }
    }
  });

  function dirFromDelta(dx, dy, fallback) {
    if (dx > 0) return 0; if (dy > 0) return 1; if (dx < 0) return 2; if (dy < 0) return 3;
    return fallback;
  }

  canvas.addEventListener('pointerup', (ev) => {
    pointers.delete(ev.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; return; }
    if (dragging && dragging.mode === 'hand' && !dragging.moved) {
      handClick(dragging.tile.x, dragging.tile.y);
    }
    if (dragging && dragging.mode === 'build' && !dragging.placedStart) {
      tryPlace(dragging.start.x, dragging.start.y, false);
    }
    dragging = null;
    lastPlacedKey = null;
  });

  canvas.addEventListener('pointercancel', (ev) => {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinch = null;
    dragging = null;
  });

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const before = render.screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
    const factor = ev.deltaY > 0 ? 0.88 : 1.14;
    render.cam.zoom = Math.max(0.4, Math.min(3, render.cam.zoom * factor));
    const after = render.screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
    render.cam.x += before.x - after.x;
    render.cam.y += before.y - after.y;
  }, { passive: false });

  $('#minimap').addEventListener('pointerdown', (ev) => {
    const rect = ev.target.getBoundingClientRect();
    render.cam.x = (ev.clientX - rect.left) / rect.width * world.size;
    render.cam.y = (ev.clientY - rect.top) / rect.height * world.size;
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA') return;
    const k = ev.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); ev.preventDefault(); return; }
    if (k === 'r') { dir = (dir + 1) % 4; render.dir = dir; return; }
    if (k === 'x') { selectTool(tool === 'remove' ? null : 'remove'); return; }
    if (k === 'escape') { selectTool(null); closeInspector(); closeSide(); $('#help-modal').hidden = true; return; }
    if (k === 'q') {
      const t = render.hover;
      if (t) { const e = sim.at(t.x, t.y); if (e) selectTool(e.type); }
      return;
    }
    if (k === ' ') { togglePause(); ev.preventDefault(); return; }
    if (k === 't') { !$('#side-panel').hidden && $('#side-title').textContent === 'Research tree' ? closeSide() : openResearch(); return; }
    if (k === 'p') { $('#side-title').textContent === 'Production (per minute)' && !$('#side-panel').hidden ? closeSide() : openStats(); return; }
    if (k === 'h' || k === 'f1') { $('#help-modal').hidden = !$('#help-modal').hidden; ev.preventDefault(); return; }
    if (HOTKEYS[k]) { selectTool(HOTKEYS[k]); return; }
  });
  window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  function togglePause() {
    paused = !paused;
    $('#btn-pause').textContent = paused ? '▶' : '⏸';
    $('#btn-pause').classList.toggle('is-paused', paused);
    hintBar.textContent = paused ? 'PAUSED — press Space to resume' : (tool && tool !== 'remove' ? 'Click to place · drag to paint belts · R rotates · Esc cancels' : '');
  }

  $('#btn-pause').addEventListener('click', togglePause);
  document.querySelectorAll('.speed-btn').forEach(b => b.addEventListener('click', () => {
    speed = +b.dataset.speed;
    document.querySelectorAll('.speed-btn').forEach(x => x.classList.toggle('is-active', x === b));
  }));
  $('#btn-research').addEventListener('click', openResearch);
  $('#btn-stats').addEventListener('click', openStats);
  $('#btn-help').addEventListener('click', () => { $('#help-modal').hidden = false; });
  $('#help-close').addEventListener('click', () => { $('#help-modal').hidden = true; });
  $('#help-start').addEventListener('click', () => { $('#help-modal').hidden = true; canvas.focus(); });
  $('#btn-save').addEventListener('click', () => saveGame(false));
  $('#btn-load').addEventListener('click', () => loadGame(false));
  $('#btn-new').addEventListener('click', () => {
    if (confirm('Generate a new world? Unsaved progress will be lost.')) {
      newWorld((Math.random() * 0xffffffff) >>> 0);
      saveGame(true);
    }
  });
  $('#insp-close').addEventListener('click', closeInspector);
  $('#side-close').addEventListener('click', closeSide);
  $('#research-chip').addEventListener('click', openResearch);
  $('#victory-continue').addEventListener('click', () => { $('#victory').hidden = true; });
  window.addEventListener('resize', () => render.resize());
  window.addEventListener('beforeunload', () => saveGame(true));
  setInterval(() => saveGame(true), 30000);

  /* ---------- events from sim ---------- */
  function drainEvents() {
    for (const ev of sim.events) {
      if (ev.t === 'tech') {
        toast('Research complete: ' + D.TECHS[ev.id].name + '!', 5000);
        sfx('win');
        refreshResearchChip(); buildToolbar(); refreshInventory();
        if (!$('#side-panel').hidden && $('#side-title').textContent === 'Research tree') openResearch();
      } else if (ev.t === 'victory') {
        $('#victory').hidden = false;
        sfx('win');
        saveGame(true);
      } else if (ev.t === 'chop') {
        render.burst(ev.x, ev.y, '#8a5a33');
      } else if (ev.t === 'break') {
        render.burst(ev.x, ev.y, '#b9b2a0');
      } else if (ev.t === 'pack') {
        refreshResearchChip();
        if (!$('#side-panel').hidden && $('#side-title').textContent === 'Research tree') {
          // cheap progress refresh without rebuilding focus
          const active = $('#side-body .tech-card.active .pm-track i');
          const t = D.TECHS[ev.id];
          if (active && t) active.style.width = Math.min(100, sim.research.progress / t.cost * 100) + '%';
        }
      }
    }
    sim.events.length = 0;
  }

  /* ---------- main loop ---------- */
  const STEP = 1 / 30;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastTime) / 1000 || 0);
    lastTime = now;

    // camera keys
    const sp = 160 * dt / render.cam.zoom;
    if (keys.has('w') || keys.has('arrowup')) render.cam.y -= sp;
    if (keys.has('s') || keys.has('arrowdown')) render.cam.y += sp;
    if (keys.has('a') || keys.has('arrowleft')) render.cam.x -= sp;
    if (keys.has('d') || keys.has('arrowright')) render.cam.x += sp;
    render.cam.x = Math.max(0, Math.min(world.size, render.cam.x));
    render.cam.y = Math.max(0, Math.min(world.size, render.cam.y));

    if (!paused) {
      acc += dt * speed;
      let n = 0;
      while (acc >= STEP && n < 12) { sim.step(STEP); acc -= STEP; n++; }
      if (n >= 12) acc = 0;
    }
    drainEvents();
    render.draw(dt);
    render.drawMinimap($('#minimap'));

    uiTimer += dt;
    if (uiTimer > 0.25) {
      uiTimer = 0;
      refreshTopbar();
      refreshInventory();
      if (!$('#inspector').hidden) refreshInspector();
      if (!$('#side-panel').hidden && $('#side-title').textContent === 'Production (per minute)') openStats();
      if (!$('#side-panel').hidden && $('#side-title').textContent === 'Research tree') refreshResearchChip();
    }
  }

  function refreshTopbar() {
    const day = Math.floor(sim.time / D.DAY_LEN) + 1;
    const phase = (sim.time % D.DAY_LEN) / D.DAY_LEN;
    const hours = Math.floor(phase * 24 + 6) % 24;
    const mins = Math.floor((phase * 24 + 6) % 1 * 60);
    $('#day-text').textContent = `Day ${day} · ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    $('#day-icon').textContent = sim.power.day ? '☀' : '☾';
    const p = sim.power;
    const ratio = p.demand > 0 ? Math.min(1, p.gen / p.demand) : 1;
    $('#power-bar').style.width = (ratio * 100) + '%';
    $('#power-bar').className = ratio >= 0.999 ? 'ok' : ratio > 0.5 ? 'warn' : 'bad';
    $('#power-text').textContent = `${p.gen.toFixed(0)} / ${p.demand.toFixed(0)} kW`;
    refreshResearchChip();
  }

  /* ---------- start ---------- */
  if (window.GameSfx) window.GameSfx.bindButton($('#btn-mute'));
  if (!loadGame(true)) {
    newWorld((Math.random() * 0xffffffff) >>> 0);
    $('#help-modal').hidden = false;
  } else {
    toast('Welcome back — save loaded.');
  }

  // debug/test handle
  VF.debug = { get world() { return world; }, get sim() { return sim; }, get render() { return render; }, selectTool, saveGame, loadGame, newWorld, toast };
  requestAnimationFrame(frame);
})();