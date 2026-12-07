import { THREE, E } from './engine.js';
import { A, prop } from './assets.js';
import { MAP, height, slope, COLLIDERS, pushOut, boxBlocks, boxClearFrac, buildTerrain, buildSky, scatter, buildRiver, triMat, rng, deadTree, bake } from './world.js';
import { buildRows, wallPush, wallBlocks, wallClearFrac } from './rows.js';
import { buildLowgate, townBlockers } from './lowgate.js';

export const SPOTS = {}; // named positions for scripting
export const LIGHTS = [];
const BLOCKERS = []; // meshes the cinematic camera must not sit inside

export function buildWorld(onStep = () => {}) {
  E.world = {
    height, slope,
    collide(p, r) { pushOut(p, r); wallPush(p, r); pushOut(p, r); wallPush(p, r); }, // twice: settles corners between two obstacles
    blocks: (a, b) => wallBlocks(a, b) || boxBlocks(a, b),
    camClear: (a, b) => Math.min(wallClearFrac(a, b), boxClearFrac(a, b)),
    blockers: BLOCKERS,
  };
  const sky = buildSky(); onStep(0.2);
  buildTerrain(); onStep(0.45);
  buildRiver(); scatter(); onStep(0.6);
  buildRows(); onStep(0.8);
  buildCamp(); buildSalvage(); buildTower(); buildLookout(); buildLowgate(); BLOCKERS.push(...townBlockers()); buildCamp2(); buildStranger();
  bake(E.scene, [BLOCKERS]); onStep(1);
  E.world.sky = sky;
  return E.world;
}

function place(obj, x, z, yaw = 0, y = null) { obj.position.set(x, y ?? height(x, z), z); obj.rotation.y = yaw; E.scene.add(obj); return obj; }
function P(name, x, z, yaw = 0, s = 1, col = 0) { const o = place(prop(name, s), x, z, yaw); if (col) COLLIDERS.push({ x, z, r: col }); return o; }
const canvasM = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide });

// A-frame canvas tent
function tent(x, z, yaw, w = 3, l = 3.6, h = 2.1, color = 0xb8a888) {
  const g = new THREE.Group();
  const shape = new THREE.BufferGeometry();
  const v = [-w / 2, 0, -l / 2, 0, h, -l / 2, w / 2, 0, -l / 2, -w / 2, 0, l / 2, 0, h, l / 2, w / 2, 0, l / 2];
  shape.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); shape.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4]); shape.computeVertexNormals();
  const m = new THREE.Mesh(shape, canvasM(color)); m.castShadow = m.receiveShadow = true; g.add(m);
  const back = new THREE.BufferGeometry(); back.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, -l / 2, w / 2, 0, -l / 2, 0, h, -l / 2], 3)); back.computeVertexNormals();
  g.add(new THREE.Mesh(back, canvasM(color * 0 + 0x9a8a70)));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h + 0.2), new THREE.MeshStandardMaterial({ color: 0x4a3a2a }));
  pole.position.set(0, (h + 0.2) / 2, l / 2 + 0.05); g.add(pole);
  place(g, x, z, yaw); COLLIDERS.push({ x, z, r: Math.min(w, l) * 0.55 });
  return g;
}

const _fp = new THREE.Vector3();
export function fire(x, z, shadow = true) {
  const g = new THREE.Group();
  const stones = new THREE.MeshStandardMaterial({ color: 0x6a6460, roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), stones); s.position.set(Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55); s.castShadow = true; g.add(s); }
  const logM = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 1 });
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), logM); l.rotation.z = Math.PI / 2 - 0.5; l.rotation.y = i * 1.6; l.position.y = 0.18; g.add(l); }
  // flame: additive quads that flicker
  const fm = new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flames = [];
  for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.8, 6, 1, true), fm.clone()); f.position.y = 0.45; g.add(f); flames.push(f); }
  const light = new THREE.PointLight(0xff8a3a, 30, 22, 1.6); light.position.y = 0.9; light.castShadow = shadow; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.002; g.add(light);
  LIGHTS.push(light);
  E.add(() => {
    const t = E.time;
    flames.forEach((f, i) => { const s = 0.7 + 0.35 * Math.sin(t * (7 + i) + i * 2) + 0.15 * Math.sin(t * 17 + i); f.scale.set(1 - i * 0.12, s, 1 - i * 0.12); f.rotation.y = t * (1 + i * 0.3); f.position.x = Math.sin(t * 3 + i) * 0.06; });
    light.intensity = (24 + 8 * Math.sin(t * 11) + 5 * Math.sin(t * 23)) * (E.fireMul ?? 1);
    // its shadow is six extra renders of the scene: only redraw it when the camera is close, every other frame
    if (shadow) { light.shadow.autoUpdate = false; if (E.camera.position.distanceToSquared(light.getWorldPosition(_fp)) < 40 * 40 && ((E.frame & 1) || E.renderEvery)) light.shadow.needsUpdate = true; }
  });
  place(g, x, z); COLLIDERS.push({ x, z, r: 0.8 });
  return g;
}

export function lantern(x, y, z) {
  const l = prop('wooden_lantern_01', 1); l.position.set(x, y, z); E.scene.add(l);
  const pl = new THREE.PointLight(0xffb060, 6, 10, 1.8); pl.position.set(x, y + 0.2, z); E.scene.add(pl); LIGHTS.push(pl);
  return l;
}

function wagon(x, z, yaw) {
  const g = new THREE.Group(); const wood = triMat(A.tex.brown_planks_05_d, 1 / 1.5, 0xa89a88);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 3.4), wood); bed.position.y = 1.0; g.add(bed);
  for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 3.4), wood); side.position.set(s * 0.78, 1.45, 0); g.add(side); }
  const wheelM = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  for (const [wx, wz, r] of [[-0.9, 1.1, 0.55], [0.9, 1.1, 0.55], [-0.9, -1.1, 0.7], [0.9, -1.1, 0.7]]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 18), wheelM); w.rotation.y = Math.PI / 2; w.position.set(wx, r, wz); g.add(w);
    for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, r * 2, 0.03), wheelM); sp.rotation.x = k * Math.PI / 6; sp.position.copy(w.position); g.add(sp); }
  }
  // canvas cover hoops
  const cg = new THREE.CylinderGeometry(0.86, 0.86, 3.2, 14, 1, true, -Math.PI / 2, Math.PI); cg.rotateX(-Math.PI / 2); // a half hoop over the bed, along its length
  const cover = new THREE.Mesh(cg, canvasM(0xc8bca0)); cover.position.y = 1.3; g.add(cover);
  const tong = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2), wheelM); tong.position.set(0, 0.6, 2.6); tong.rotation.x = 0.25; g.add(tong);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  place(g, x, z, yaw); COLLIDERS.push({ x, z, r: 1.6 }, { x: x + Math.sin(yaw) * 1.4, z: z + Math.cos(yaw) * 1.4, r: 1.0 }, { x: x - Math.sin(yaw) * 1.4, z: z - Math.cos(yaw) * 1.4, r: 1.0 });
  return g;
}

function shack(x, z, yaw, w = 5, d = 4, h = 2.6) { // Hettie's lean-to workshop: posts, corrugated roof, back wall
  const g = new THREE.Group(); const iron = triMat(A.tex.corrugated_iron_02_d, 1 / 2, 0xb8a898), wood = triMat(A.tex.brown_planks_05_d, 1 / 1.5, 0xa89a88);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.05, d + 0.6), iron); roof.position.set(0, h, 0); roof.rotation.x = 0.12; g.add(roof);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), wood); back.position.set(0, h / 2, -d / 2); g.add(back);
  for (const [px, pz] of [[-w / 2, d / 2], [w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14), wood); p.position.set(px, h / 2, pz); g.add(p); }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.08, 0.8), wood); bench.position.set(0, 0.9, -d / 2 + 0.5); g.add(bench);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.7), wood); l.position.set(s * w * 0.32, 0.45, -d / 2 + 0.5); g.add(l); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; BLOCKERS.push(o); } });
  place(g, x, z, yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw); COLLIDERS.push({ x: x - s * d / 2 * 0.9, z: z - c * d / 2 * 0.9, r: 0.8 });
  return g;
}

function hitch(x, z, yaw) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1 }); const g = new THREE.Group();
  for (const s of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), wood); p.position.set(s, 0.6, 0); g.add(p); }
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), wood); rail.rotation.z = Math.PI / 2; rail.position.y = 1.1; g.add(rail);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); place(g, x, z, yaw); return g;
}

function buildCamp() {
  const c = MAP.camp; const r = rng(31);
  SPOTS.campFire = new THREE.Vector3(c.x, 0, c.z);
  fire(c.x, c.z);
  // seating around the fire: logs and stools
  const logM = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 });
  const seats = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3, x = c.x + Math.cos(a) * 2.8, z = c.z + Math.sin(a) * 2.8;
    if (i % 2) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.6, 8), logM); l.rotation.z = Math.PI / 2; l.castShadow = true; place(l, x, z, -a + Math.PI / 2, height(x, z) + 0.22); }
    else P('folding_wooden_stool', x, z, -a + Math.PI / 2, 1);
    seats.push({ x, z, yaw: Math.atan2(c.x - x, c.z - z) });
  }
  SPOTS.seats = seats;
  // tents in an arc on the north side of the bowl
  SPOTS.tents = [];
  [[-16, -14, 0.5, 0xb8a888], [-6, -20, 0.1, 0xa89878], [6, -19, -0.2, 0xc0b090], [18, -10, -0.8, 0xb0a080], [-22, 2, 1.3, 0x9a8a70]].forEach(([dx, dz, yaw, col]) => {
    const t = tent(c.x + dx, c.z + dz, yaw + Math.PI, 3, 3.6, 2.1, col); SPOTS.tents.push(t.position.clone());
  });
  // Pruitt's tent: bigger, with a table and ledger
  tent(c.x - 2, c.z + 18, 0.2, 4.4, 5, 2.8, 0xd0c4a8);
  SPOTS.pruittTable = new THREE.Vector3(c.x - 1.5, 0, c.z + 13.5);
  P('wooden_picnic_table', c.x - 1.5, c.z + 13.5, 0.2, 1, 1.4);
  lantern(c.x - 1.2, height(c.x - 1.2, c.z + 13.5) + 0.78, c.z + 13.4);
  // Hettie's workshop (east side)
  SPOTS.workshopG = shack(c.x + 22, c.z + 8, -1.6);
  SPOTS.workshop = new THREE.Vector3(c.x + 19.5, 0, c.z + 8);
  P('portable_generator', c.x + 24, c.z + 12, -1.2, 1, 0.7); P('metal_toolbox', c.x + 23.2, c.z + 6.6, -1.6, 1);
  P('portable_searchlight', c.x + 20, c.z + 4.5, 2.4, 1, 0.5); P('metal_jerrycan', c.x + 24.5, c.z + 3.5, 0.3, 1);
  lantern(c.x + 22.5, height(c.x + 22.5, c.z + 8) + 2.4, c.z + 8);
  // cook area
  P('barrel_stove', c.x + 6, c.z - 6, 0.4, 1, 0.5); P('pot_enamel_01', c.x + 6, c.z - 5.2, 0, 1);
  P('wooden_barrels_01', c.x + 10, c.z - 8, 1.2, 1, 1.0); P('wooden_crate_01', c.x + 8.5, c.z - 9.5, 0.3, 1, 0.5);
  P('old_military_crate', c.x - 9, c.z + 6, 0.6, 1, 0.6); P('wooden_bucket_01', c.x - 8, c.z + 7.4, 0, 1);
  wagon(c.x - 14, c.z + 10, 1.1);
  SPOTS.wagon = new THREE.Vector3(c.x - 14, 0, c.z + 10);
  // horses' hitch rail (west)
  hitch(c.x - 20, c.z - 6, 1.4); SPOTS.hitch = new THREE.Vector3(c.x - 18.5, 0, c.z - 6.4);
  SPOTS.campEntry = new THREE.Vector3(MAP.canyon[MAP.canyon.length - 1][0], 0, MAP.canyon[MAP.canyon.length - 1][1]);
  // card table by the wagon
  P('wooden_crate_01', c.x - 9.5, c.z + 13, 0.2, 1.3, 0.6); SPOTS.cards = new THREE.Vector3(c.x - 9.5, 0, c.z + 13);
  lantern(c.x - 9.5, height(c.x - 9.5, c.z + 13) + 0.95, c.z + 13);
  // a few dead trees on the bowl rim for silhouette
  const treeM = new THREE.MeshStandardMaterial({ color: 0x4a3e34, roughness: 1 });
  for (let i = 0; i < 6; i++) { const a = r() * Math.PI * 2, d = 32 + r() * 14; const t = deadTree(r, treeM); place(t, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, r() * 6); }
}

// The fallen wall in the Rows: a 40 m slab that came down across the yard, broken in two, with its machinery exposed
function buildSalvage() {
  const s = MAP.salvage; const conc = triMat(A.tex.concrete_slab_wall_d, 1 / 7, 0xa8a298);
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.BoxGeometry(1.6, 18, 16), conc); a.position.set(0, 3.2, -5); a.rotation.set(1.35, 0, 0.1); g.add(a);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 14, 16), conc); b.position.set(1.2, 1.6, 9); b.rotation.set(1.5, 0.3, -0.2); g.add(b);
  // the wall's light strip came down with it, still half alive
  const stripM = new THREE.MeshStandardMaterial({ color: 0x0a1a1c, emissive: 0x2ab8c8, emissiveIntensity: 2.5 });
  const sa = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 15.6), stripM); sa.position.set(0, 7.6, 0); a.add(sa);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 15.6), stripM); sb.position.set(0, -5.8, 0); b.add(sb);
  const glow = new THREE.PointLight(0x40d0e0, 0, 16, 1.5); glow.position.set(0, 3, 1); g.add(glow);
  // panel seams cut across both slabs so they read as pieces of the Rows, not loose concrete
  const seamM = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 1 });
  for (const [m, len] of [[a, 18], [b, 14]]) {
    for (let y = -len / 2 + 5; y < len / 2; y += 5) { const sm = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 15.7), seamM); sm.position.y = y; m.add(sm); }
    for (let z = -6; z <= 6; z += 4) { const sm = new THREE.Mesh(new THREE.BoxGeometry(1.64, len - 0.2, 0.12), seamM); sm.position.z = z; m.add(sm); }
  }
  let fl = 0; E.add(dt => { fl -= dt; if (fl <= 0) { fl = Math.random() < 0.15 ? 0.05 + Math.random() * 0.12 : 0.4 + Math.random() * 2.2; const on = fl > 0.3 ? 1 : 0.15; stripM.emissiveIntensity = 2.5 * on; glow.intensity = 9 * on; } });
  // exposed track machinery
  const metal = new THREE.MeshStandardMaterial({ color: 0x5a5c60, metalness: 0.8, roughness: 0.45 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, metalness: 0.4, roughness: 0.8 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 30), rust); rail.position.set(-2.4, 0.25, 2); rail.rotation.y = 0.05; g.add(rail);
  for (let i = 0; i < 4; i++) { const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.4, 16), metal); gear.rotation.z = Math.PI / 2; gear.position.set(-1.6, 0.9, -8 + i * 5); g.add(gear); }
  const housing = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2.6), metal); housing.position.set(3, 0.8, -1); housing.rotation.y = 0.4; g.add(housing);
  // rebar sticking out of the break
  const reb = new THREE.MeshStandardMaterial({ color: 0x5a3a28, roughness: 0.9 });
  for (let i = 0; i < 12; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5 + (i % 3) * 0.6), reb); r.position.set(-0.6 + (i % 4) * 0.4, 1.2 + (i % 3) * 0.3, 2.6 + (i % 2) * 0.3); r.rotation.set(1.2 + (i % 5) * 0.1, 0, (i % 4 - 1.5) * 0.3); g.add(r); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; BLOCKERS.push(o); } });
  place(g, s.x, s.z, 0.2, 0);
  COLLIDERS.push({ x: s.x, z: s.z - 5, r: 2.2 }, { x: s.x + 0.6, z: s.z, r: 2.0 }, { x: s.x + 1.2, z: s.z + 6, r: 2.0 }, { x: s.x + 3.4, z: s.z - 1, r: 1.4 });
  // salvage pickups (spots the story script turns into interactables)
  SPOTS.parts = [
    new THREE.Vector3(s.x + 3.6, 0, s.z + 0.8), // servo housing
    new THREE.Vector3(s.x - 2.6, 0, s.z - 9), // copper spool near the gears
    new THREE.Vector3(s.x + 2.6, 0, s.z + 11), // battery cell at the far break
  ];
  // the scavengers' cover: crates and a cart in the yard
  P('old_military_crate', s.x - 6, s.z + 4, 0.4, 1.4, 0.8); P('wooden_crate_01', s.x - 6.8, s.z + 5.6, 1.0, 1.3, 0.7);
  P('wooden_barrels_01', s.x + 7, s.z - 6, 0.2, 1, 1.0); P('metal_jerrycan', s.x + 6, s.z - 4.6, 0.8, 1);
  SPOTS.cover = [new THREE.Vector3(s.x - 6, 0, s.z + 2.8), new THREE.Vector3(s.x + 7, 0, s.z - 4.6), new THREE.Vector3(s.x + 2.4, 0, s.z - 1)];
}

function buildTower() { // the lift tower ("the Chute"), visible across the Basin; lights blink
  const t = MAP.tower; const g = new THREE.Group(); const steel = new THREE.MeshStandardMaterial({ color: 0x4a4c50, metalness: 0.7, roughness: 0.5 });
  const H = 140;
  for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(1, H, 1), steel); l.position.set(x, H / 2, z); g.add(l); }
  for (let y = 8; y < H; y += 10) for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 17), steel); b.position.y = y; b.rotation.set(0.6, r, 0); g.add(b); }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), steel); cab.position.y = H + 4; g.add(cab);
  const lm = new THREE.MeshBasicMaterial({ color: 0xff2a1a, fog: false });
  const lights = []; for (const y of [40, 80, 120, H + 9]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), lm); l.position.set(6.5, y, 6.5); g.add(l); lights.push(l); }
  E.add(() => { const on = Math.sin(E.time * 2.4) > 0.6; lights.forEach(l => l.visible = on); });
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  place(g, t.x, t.z); for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) COLLIDERS.push({ x: t.x + x, z: t.z + z, r: 0.9 });
}
function buildLookout() {
  SPOTS.start = new THREE.Vector3(MAP.lookout.x + 60, 0, MAP.lookout.z - 96);
}

// River Bend: the crew's second camp. Built hidden; Chapter III shows it when they arrive.
export const CAMP2 = { g: null, fire: null };
function buildCamp2() {
  const c = MAP.camp2; const g = new THREE.Group(); E.scene.add(g); CAMP2.g = g;
  const addTo = o => { E.scene.remove(o); g.add(o); return o; };
  const f = addTo(fire(c.x, c.z, false)); CAMP2.fire = f;
  SPOTS.c2Fire = new THREE.Vector3(c.x, 0, c.z);
  SPOTS.c2Tents = [];
  [[-12, -8, 0.4, 0xb8a888], [-3, -13, 0.0, 0xa89878], [8, -11, -0.4, 0xc0b090]].forEach(([dx, dz, yaw, col]) => { const t = addTo(tent(c.x + dx, c.z + dz, yaw + Math.PI, 3, 3.6, 2.1, col)); SPOTS.c2Tents.push(t.position.clone()); });
  addTo(wagon(c.x - 10, c.z + 8, 0.9)); SPOTS.c2Wagon = new THREE.Vector3(c.x - 10, 0, c.z + 8);
  addTo(hitch(c.x + 14, c.z + 2, 1.7)); SPOTS.c2Hitch = new THREE.Vector3(c.x + 12.6, 0, c.z + 2.2);
  for (const [n, dx, dz, yaw] of [['wooden_crate_01', -7, 10.5, 0.3], ['old_military_crate', -6, 6.5, 1.2], ['wooden_barrels_01', 4, 9, 0.4], ['metal_toolbox', 6, 7, 2.1], ['wooden_bucket_01', 2.4, -1.8, 0]]) {
    const o = prop(n, 1); o.position.set(c.x + dx, height(c.x + dx, c.z + dz), c.z + dz); o.rotation.y = yaw; g.add(o);
  }
  // logs to sit on
  const logM = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 }); SPOTS.c2Seats = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.6, x = c.x + Math.cos(a) * 2.8, z = c.z + Math.sin(a) * 2.8; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.5, 8), logM); l.rotation.z = Math.PI / 2; l.rotation.y = -a + Math.PI / 2; l.position.set(x, height(x, z) + 0.22, z); l.castShadow = true; g.add(l); SPOTS.c2Seats.push({ x, z, yaw: Math.atan2(c.x - x, c.z - z) }); }
  g.visible = false;
}
// a stranger's camp down by the river: small tent, fire, a line in the water
function buildStranger() {
  const s = MAP.stranger; const g = new THREE.Group(); E.scene.add(g); SPOTS.strangerG = g;
  const addTo = o => { E.scene.remove(o); g.add(o); return o; };
  addTo(fire(s.x, s.z, false));
  addTo(tent(s.x - 4, s.z + 3, 2.6, 2.4, 3, 1.7, 0x6a7a6a));
  const st = prop('folding_wooden_stool', 1); const sx = s.x + 1.2, sz = s.z - 6; st.position.set(sx, height(sx, sz), sz); g.add(st); SPOTS.strangerSeat = new THREE.Vector3(sx, 0, sz);
  const pot = prop('pot_enamel_01', 1); pot.position.set(s.x + 0.6, height(s.x + 0.6, s.z) + 0.05, s.z + 0.5); g.add(pot);
  // the rod: a long thin pole out over the water with a line hanging off it
  const rodM = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.8 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 3.2, 6), rodM); rod.position.set(sx + 0.6, height(sx, sz) + 1.1, sz - 1.3); rod.rotation.x = -1.05; g.add(rod);
  const tip = new THREE.Vector3(sx + 0.6, height(sx, sz) + 1.95, sz - 2.75); const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([tip, new THREE.Vector3(tip.x, height(tip.x, tip.z - 1) - 0.2, tip.z - 1)]), new THREE.LineBasicMaterial({ color: 0xd0d0c8 })); g.add(line);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.visible = false;
}
