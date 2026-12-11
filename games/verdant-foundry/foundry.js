import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('[data-canvas]');
const stage = $('.foundry-stage');
const message = $('[data-message]');
const toast = $('[data-toast]');
const overlay = $('[data-overlay]');
const GRID = 22;
const HALF = GRID / 2;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#18231b');
scene.fog = new THREE.Fog('#18231b', 32, 65);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
scene.add(new THREE.HemisphereLight('#d8e6bf', '#283627', 2));
const sun = new THREE.DirectionalLight('#fff0cb', 3);
sun.position.set(-12, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: '#334433', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.13; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(GRID, GRID, '#8a9b70', '#60715d');
grid.position.y = -0.1; grid.material.transparent = true; grid.material.opacity = 0.24; scene.add(grid);
const world = new THREE.Group(); scene.add(world);
const machines = new THREE.Group(); scene.add(machines);
const decorations = new THREE.Group(); scene.add(decorations);
const cargoGroup = new THREE.Group(); scene.add(cargoGroup);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const deposits = new Set();
const buildings = new Map();
const cargo = [];
const keys = new Set();
const V3 = THREE.Vector3;
const key = (x, z) => `${x},${z}`;
const inside = (x, z) => x >= -HALF && x < HALF && z >= -HALF && z < HALF;
const dirs = [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }];
const step = (x, z, direction) => ({ x: x + dirs[direction].x, z: z + dirs[direction].z });
const material = (color, roughness = 0.78, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mats = {
  dark: material('#252d26'), green: material('#91b954'), greenLight: material('#d7f4a6'),
  ore: material('#b5754e', 0.8, 0.12), rock: material('#42473c'), belt: material('#53674b', 0.55, 0.08),
  metal: material('#8d9788', 0.38, 0.55), furnace: material('#403b35'), cargo: material('#f6c288', 0.3, 0.2),
  plate: material('#dfe4c7', 0.25, 0.5), wood: material('#765b3c'), launch: material('#58654b', 0.5),
  orange: material('#ff9a4e', 0.35, 0.15), white: material('#eff2dd'),
};

let tool = 'drill';
let beltDirection = 1;
let started = false;
let paused = false;
let won = false;
let ore = 0;
let plates = 0;
let lifetimeOre = 0;
let elapsed = 0;
let lastFrame = 0;
let toastTimer;
let pointerAction = null;
let zoom = 1;
let yaw = 0;
let pitch = 0.82;
const target = new V3(0, 0, 0);
const cameraRight = new V3();
const cameraForward = new V3();

function box(group, x, y, z, sx, sy, sz, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  return mesh;
}
function cylinder(group, x, y, z, radiusTop, radiusBottom, height, mat, sides = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides), mat);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  return mesh;
}
function updateCamera() {
  const distance = 27 / zoom;
  const horizontal = distance * Math.cos(pitch);
  camera.position.set(target.x + Math.sin(yaw) * horizontal, target.y + distance * Math.sin(pitch), target.z + Math.cos(yaw) * horizontal);
  camera.lookAt(target);
  cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
  cameraRight.y = 0; cameraRight.normalize();
  cameraForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}
function say(text) { message.textContent = text; }
function notify(text) {
  toast.textContent = text; toast.classList.add('is-visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2100);
}
function updateHud() {
  $('[data-ore]').textContent = String(ore);
  $('[data-plates]').textContent = String(plates);
  $('[data-rate]').textContent = `${Math.round(lifetimeOre / Math.max(elapsed, 1) * 60)} / min`;
  $('[data-goal-text]').textContent = won ? 'SHIPMENT LAUNCHED' : `${Math.min(plates, 20)} / 20 plates`;
  $('[data-goal-bar]').style.width = `${won ? 100 : Math.min(plates / 20 * 100, 100)}%`;
  const day = Math.floor(elapsed / 90) + 1;
  $('[data-world-clock]').textContent = `DAY ${String(day).padStart(2, '0')} · ${String(Math.floor(elapsed % 60 / 60)).padStart(2, '0')}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
}

function createDeposit(cx, cz, seed, count) {
  for (let i = 0; i < count; i++) {
    const x = cx + Math.round(Math.sin(seed * 11 + i * 7) * 1.5);
    const z = cz + Math.round(Math.cos(seed * 9 + i * 5) * 1.5);
    if (!inside(x, z) || deposits.has(key(x, z))) continue;
    deposits.add(key(x, z));
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), i % 3 ? mats.ore : mats.rock);
    rock.position.set(x + 0.5, 0.18 + i % 3 * 0.035, z + 0.5);
    rock.scale.set(0.85 + i % 4 * 0.08, 0.78 + i % 3 * 0.12, 0.82);
    rock.rotation.set(i * 0.3, i * 1.7, i * 0.2); rock.castShadow = true; decorations.add(rock);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.orange);
    glint.position.set(x + 0.4, 0.47, z + 0.35); decorations.add(glint);
  }
}
function createTree(x, z, scale) {
  const tree = new THREE.Group(); tree.position.set(x + 0.5, 0, z + 0.5);
  cylinder(tree, 0, 0.32, 0, 0.09, 0.13, 0.64, mats.wood, 7);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), material((Math.abs(x * 3 + z * 7) % 2) ? '#506e45' : '#587b49'));
  crown.position.y = 0.83; crown.scale.set(0.95, 1.15, 0.9); crown.castShadow = true; tree.add(crown);
  tree.scale.setScalar(scale); decorations.add(tree);
}
function makeMap() {
  createDeposit(-6, -4, 1, 11); createDeposit(5, 5, 4, 10); createDeposit(7, -5, 7, 9); createDeposit(-6, 6, 9, 8);
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) {
    if (Math.abs(x) < 4 && Math.abs(z) < 4) continue;
    const n0 = Math.sin(x * 12.23 + z * 5.37) * 43758.5; const n = n0 - Math.floor(n0);
    if (n > 0.88 && !deposits.has(key(x, z))) createTree(x, z, 0.75 + n * 0.4);
  }
  const pad = new THREE.Group();
  box(pad, 0, 0.12, 0, 2.4, 0.22, 2.4, mats.launch); box(pad, 0, 0.28, 0, 0.75, 0.1, 0.75, mats.dark);
  for (let i = 0; i < 4; i++) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mats.green); const a = i * Math.PI / 2; lamp.position.set(Math.cos(a) * 0.95, 0.32, Math.sin(a) * 0.95); pad.add(lamp); }
  const beacon = cylinder(pad, 0, 0.61, 0, 0.13, 0.19, 0.55, mats.green, 8); beacon.name = 'beacon';
  pad.position.set(0.5, 0, 0.5); machines.add(pad);
}

function placeBuilding(x, z, kind, direction = 0) {
  const id = key(x, z);
  if (!inside(x, z) || buildings.has(id)) { notify('That tile is occupied or outside the build area.'); return false; }
  if (kind === 'drill' && !deposits.has(id)) { notify('Place drills directly on the orange iron rocks.'); return false; }
  if (Math.abs(x) < 2 && Math.abs(z) < 2) { notify('The launch pad needs to stay clear.'); return false; }

  const group = new THREE.Group(); group.position.set(x + 0.5, 0, z + 0.5);
  const building = { x, z, kind, direction, mesh: group, timer: 0 };
  if (kind === 'drill') {
    box(group, 0, 0.18, 0, 0.75, 0.3, 0.75, mats.dark);
    box(group, 0, 0.36, 0, 0.57, 0.12, 0.57, mats.green);
    cylinder(group, 0, 0.62, 0, 0.13, 0.2, 0.38, mats.metal);
    const arm = box(group, 0.28, 0.64, 0, 0.43, 0.08, 0.11, mats.orange); arm.name = 'drill-arm'; arm.rotation.y = 0.35;
  } else if (kind === 'belt') {
    box(group, 0, 0.08, 0, 0.96, 0.12, 0.96, mats.dark);
    box(group, 0, 0.16, 0, 0.72, 0.045, 0.68, mats.belt);
    for (const side of [-1, 1]) box(group, side * 0.39, 0.18, 0, 0.055, 0.12, 0.94, mats.metal);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 4), mats.greenLight);
    arrow.rotation.x = Math.PI / 2; arrow.rotation.z = direction * Math.PI / 2; arrow.position.set(0, 0.27, 0); arrow.name = 'belt-arrow'; group.add(arrow);
    for (let i = -1; i <= 1; i++) box(group, 0, 0.22, i * 0.19, 0.46, 0.025, 0.045, mats.metal);
  } else if (kind === 'smelter') {
    box(group, 0, 0.29, 0, 0.88, 0.55, 0.84, mats.furnace);
    box(group, 0, 0.59, 0, 0.62, 0.12, 0.58, mats.dark);
    box(group, 0, 0.18, 0.43, 0.38, 0.16, 0.12, mats.orange);
    const light = new THREE.PointLight('#ff8c43', 0.65, 2); light.position.set(0, 0.45, 0.48); group.add(light);
  }
  machines.add(group); buildings.set(id, building); return true;
}
function eraseBuilding(x, z) {
  const building = buildings.get(key(x, z));
  if (!building) { notify('No building on that tile.'); return; }
  machines.remove(building.mesh); buildings.delete(key(x, z));
  for (let i = cargo.length - 1; i >= 0; i--) if (cargo[i].x === x && cargo[i].z === z) { cargoGroup.remove(cargo[i].mesh); cargo.splice(i, 1); }
  notify('Building removed.');
}
function createCargo(x, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.23), mats.cargo);
  mesh.position.set(x + 0.5, 0.38, z + 0.5); mesh.castShadow = true; cargoGroup.add(mesh);
  cargo.push({ x, z, direction: buildings.get(key(x, z))?.direction ?? 0, progress: 0, mesh });
}
function outputBelt(drill) {
  for (let direction = 0; direction < 4; direction++) {
    const cell = step(drill.x, drill.z, direction);
    const belt = buildings.get(key(cell.x, cell.z));
    // Belt arrows point away from the drill and carry cargo toward the smelter.
    if (belt?.kind === 'belt' && belt.direction === direction) return belt;
  }
  return null;
}
function mine(drill) {
  const output = outputBelt(drill);
  if (output) createCargo(output.x, output.z);
  else ore += 1; // Drills have a simple output buffer if no belt is connected yet.
  lifetimeOre += 1;
}
function consumeCargo(item) {
  if (ore > 0) ore -= 1;
  plates += 1;
  cargoGroup.remove(item.mesh);
  const index = cargo.indexOf(item); if (index >= 0) cargo.splice(index, 1);
}
function tickCargo(dt) {
  for (let i = cargo.length - 1; i >= 0; i--) {
    const item = cargo[i];
    const belt = buildings.get(key(item.x, item.z));
    if (!belt || belt.kind !== 'belt') continue;
    item.direction = belt.direction;
    const next = step(item.x, item.z, item.direction);
    const destination = buildings.get(key(next.x, next.z));
    if (!destination || (destination.kind !== 'belt' && destination.kind !== 'smelter')) {
      item.progress = 0;
      item.mesh.position.set(item.x + 0.5, 0.38 + Math.sin(elapsed * 4 + i) * 0.025, item.z + 0.5);
      continue;
    }
    item.progress += dt * 0.9;
    const delta = dirs[item.direction];
    item.mesh.position.set(item.x + 0.5 + delta.x * item.progress, 0.38 + Math.sin(elapsed * 7 + i) * 0.025, item.z + 0.5 + delta.z * item.progress);
    if (item.progress < 1) continue;
    if (destination.kind === 'smelter') { consumeCargo(item); continue; }
    item.x = next.x; item.z = next.z; item.direction = destination.direction; item.progress = 0;
  }
}
function simulate(dt) {
  if (!started || paused) return;
  elapsed += dt;
  for (const building of buildings.values()) {
    if (building.kind === 'drill') {
      building.timer -= dt;
      if (building.timer <= 0) { building.timer += 1.25; mine(building); }
    } else if (building.kind === 'smelter') {
      // Buffered ore is a forgiving fallback; belts still visibly carry the main production flow.
      building.timer -= dt;
      if (building.timer <= 0 && ore > 0) { building.timer = 2.4; ore -= 1; plates += 1; }
    }
  }
  tickCargo(dt);
  if (plates >= 20 && !won) say('20 plates ready — click the launch pad in the center of the map.');
  updateHud();
}

function animate(time) {
  requestAnimationFrame(animate);
  const dt = Math.min((time - lastFrame) / 1000 || 0, 0.05); lastFrame = time;
  if (started && !paused) {
    const move = dt * (10 / zoom);
    if (keys.has('w') || keys.has('arrowup')) target.addScaledVector(cameraForward, move);
    if (keys.has('s') || keys.has('arrowdown')) target.addScaledVector(cameraForward, -move);
    if (keys.has('a') || keys.has('arrowleft')) target.addScaledVector(cameraRight, -move);
    if (keys.has('d') || keys.has('arrowright')) target.addScaledVector(cameraRight, move);
    if (keys.has('q')) yaw -= dt * 1.2;
    if (keys.has('e')) yaw += dt * 1.2;
    target.x = THREE.MathUtils.clamp(target.x, -15, 15); target.z = THREE.MathUtils.clamp(target.z, -15, 15);
    simulate(dt);
  }
  for (const b of buildings.values()) {
    if (b.kind === 'drill') { const arm = b.mesh.getObjectByName('drill-arm'); if (arm) arm.rotation.y = 0.35 + Math.sin(time * 0.004) * 0.45; }
    if (b.kind === 'smelter') { const light = b.mesh.children.find((part) => part.isPointLight); if (light) light.intensity = 0.45 + Math.sin(time * 0.008) * 0.2; }
  }
  updateCamera(); renderer.render(scene, camera);
}
function resize() {
  const width = stage.clientWidth; const height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
}
function pickCell(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(ground, false)[0];
  return hit ? [Math.floor(hit.point.x), Math.floor(hit.point.z)] : null;
}
function interact(x, z) {
  if (!inside(x, z)) return;
  if (Math.abs(x) < 2 && Math.abs(z) < 2) {
    if (plates < 20) { notify(`Launch pad needs ${20 - plates} more plate${20 - plates === 1 ? '' : 's'}.`); return; }
    plates -= 20; won = true; notify('Shipment launched! You built a working iron line.'); say('Shipment launched. Keep expanding your factory!'); updateHud(); return;
  }
  if (tool === 'remove') { eraseBuilding(x, z); return; }
  if (placeBuilding(x, z, tool, beltDirection)) notify(`${tool === 'belt' ? 'Conveyor' : tool[0].toUpperCase() + tool.slice(1)} placed.`);
}
function chooseTool(nextTool) {
  tool = nextTool;
  document.querySelectorAll('[data-tool]').forEach((button) => {
    const active = button.dataset.tool === tool; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active));
  });
  const label = { drill: 'DRILL MODE · Place on iron ore', belt: `BELT MODE · Flow ${['↑', '→', '↓', '←'][beltDirection]} · R to rotate`, smelter: 'SMELTER MODE · Place beside a belt', remove: 'REMOVE MODE · Click a building' }[tool];
  $('[data-stage-hint]').innerHTML = `${label} <span>·</span> Click to build`;
  if (started) say(label);
}

// A short click builds; dragging pans the target, right-drag orbits the view.
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointerdown', (event) => {
  pointerAction = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false, button: event.button };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!pointerAction || pointerAction.id !== event.pointerId) return;
  const dx = event.clientX - pointerAction.lastX; const dy = event.clientY - pointerAction.lastY;
  pointerAction.lastX = event.clientX; pointerAction.lastY = event.clientY;
  if (Math.hypot(event.clientX - pointerAction.x, event.clientY - pointerAction.y) > 5) pointerAction.moved = true;
  if (!pointerAction.moved) return;
  if (pointerAction.button === 2) {
    yaw -= dx * 0.006; pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.35, 1.35);
  } else {
    const scale = (27 / zoom) / Math.max(stage.clientHeight, 1) * 1.7;
    target.addScaledVector(cameraRight, -dx * scale);
    target.addScaledVector(cameraForward, dy * scale);
    target.x = THREE.MathUtils.clamp(target.x, -15, 15); target.z = THREE.MathUtils.clamp(target.z, -15, 15);
  }
});
canvas.addEventListener('pointerup', (event) => {
  if (!pointerAction || pointerAction.id !== event.pointerId) return;
  const action = pointerAction; pointerAction = null;
  if (!action.moved && action.button === 0) { const cell = pickCell(event); if (cell) interact(cell[0], cell[1]); }
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * (event.deltaY > 0 ? 0.9 : 1.1), 0.65, 1.8);
}, { passive: false });

document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => chooseTool(button.dataset.tool)));
$('[data-start]').addEventListener('click', () => { started = true; overlay.classList.add('is-hidden'); say('Find the orange iron rocks. Place a drill, then build belts toward a smelter.'); canvas.focus(); });
$('[data-reset]').addEventListener('click', () => {
  if (!confirm('Reset the factory and start over?')) return;
  for (const building of buildings.values()) machines.remove(building.mesh);
  buildings.clear(); for (const item of cargo) cargoGroup.remove(item.mesh); cargo.length = 0;
  ore = 0; plates = 0; lifetimeOre = 0; elapsed = 0; won = false; started = true; paused = false;
  updateHud(); chooseTool('drill'); say('Fresh start. Find an iron deposit and place a drill.'); overlay.classList.add('is-hidden');
});
$('[data-help]').addEventListener('click', () => { $('[data-help-dialog]').hidden = false; });
document.querySelectorAll('[data-close-help]').forEach((button) => button.addEventListener('click', () => { $('[data-help-dialog]').hidden = true; }));
$('[data-zoom-in]').addEventListener('click', () => { zoom = Math.min(1.8, zoom * 1.12); });
$('[data-zoom-out]').addEventListener('click', () => { zoom = Math.max(0.65, zoom / 1.12); });
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (k === '1') chooseTool('drill'); if (k === '2') chooseTool('belt'); if (k === '3') chooseTool('smelter'); if (k === 'x') chooseTool('remove');
  if (k === 'r' && tool === 'belt') { beltDirection = (beltDirection + 1) % 4; chooseTool('belt'); }
  if (k === 'escape') { $('[data-help-dialog]').hidden = true; chooseTool('drill'); }
  if (k === ' ' && started) { event.preventDefault(); paused = !paused; say(paused ? 'Paused. Press Space to resume.' : 'Simulation resumed.'); }
  if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); if (k.startsWith('arrow')) event.preventDefault(); }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

makeMap();
chooseTool('drill');
updateHud();
updateCamera();
resize();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(animate);
