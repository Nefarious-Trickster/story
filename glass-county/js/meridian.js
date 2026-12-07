// MERIDIAN: the Company town outside the Rows, and the service tunnel that gets you there.
// Everything here sits outside the Basin terrain (|x| or |z| > 1150), where the ground is flat at y = 0
// except the elevated station. Interiors (the flat, the archive, a studio) are separate closed sets far off.
import { THREE, E, V3, AU, G, SKY, rand, clamp } from './sx.js';
import { A, prop } from './assets.js';
import { height, addBox, BOXES, COLLIDERS, triMat, rng, bake } from './world.js';
import { Actor } from './actor.js';
import { logo } from './paper.js';

export const OUT = { mode: null, built: false };   // mode: null (the Basin) | 'tunnel' | 'city' | 'inside'
export const SP = {};                               // named spots
export const CITY = { x0: -150, x1: 150, z0: -2800, z1: -2400 };
export const TUN = { x: 1500, z: 0 };
export const FLAT = { x: 2000, z: -2600 };
export const ARC = { x: 2000, z: -2300 };
export const STUDIO = { x: 2600, z: -3000 };
export const CAR = { x: 2600, z: -3300 }; // inside a carriage of the green line
const BLOCK = []; // camera blockers for this map
const LAMPS = []; // {p, c, i, d, on}: candidate light spots; a small pool of real lights is moved to the nearest
const CAMB = []; // boxes that keep the camera out

// ---------- ground ----------
// The station platform is the only raised ground: 8 m up, reached by a stair ramp from the avenue.
export const STATION = { x0: 0.6, x1: 6.4, z0: -2742, z1: -2690, sx0: 2.2, sx1: 4.8, sz: -2658, y: 8.8 };
function outH(x, z) {
  const S = STATION;
  if (x > S.x0 && x < S.x1) {
    if (z > S.z0 && z <= S.z1) return S.y;
    if (z > S.z1 && z < S.sz && x > S.sx0 && x < S.sx1) return S.y * (S.sz - z) / (S.sz - S.z1);
  }
  return 0;
}
function installHeight() {
  const base = E.world.height;
  E.world.height = (x, z) => (Math.abs(x) > 1150 || Math.abs(z) > 1150) ? outH(x, z) : base(x, z);
}

// ---------- materials ----------
const M = {};
function canvas(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); draw(c, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function windowTex(seed, warm) {
  const r = rng(seed); const cols = 8, rows = 16, W = 512, H = 1024, cw = W / cols, rh = H / rows;
  const lit = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) lit.push(r() < 0.34 ? (r() < 0.7 ? (warm ? '#ffd29a' : '#cfe4ff') : r() < 0.5 ? '#9ab8ff' : '#ffeedd') : null);
  const map = canvas(W, H, (c) => {
    c.fillStyle = warm ? '#4a4440' : '#3a3e46'; c.fillRect(0, 0, W, H);
    for (let k = 0; k < 4000; k++) { c.fillStyle = `rgba(0,0,0,${r() * 0.12})`; c.fillRect(r() * W, r() * H, 3, 3); }
    c.fillStyle = 'rgba(0,0,0,.25)'; for (let j = 0; j < rows; j++) c.fillRect(0, j * rh + rh - 5, W, 5);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { c.fillStyle = '#14161a'; c.fillRect(i * cw + 10, j * rh + 12, cw - 20, rh - 26); c.fillStyle = 'rgba(160,170,190,.08)'; c.fillRect(i * cw + 10, j * rh + 12, (cw - 20) / 2, rh - 26); }
  });
  const em = canvas(W, H, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    lit.forEach((col, n) => { if (!col) return; const i = n % cols, j = Math.floor(n / cols); c.fillStyle = col; c.globalAlpha = 0.55 + r() * 0.45; c.fillRect(i * cw + 10, j * rh + 12, cw - 20, rh - 26); if (r() < 0.4) { c.fillStyle = '#000'; c.globalAlpha = 0.6; c.fillRect(i * cw + 10 + r() * 20, j * rh + 12, 10 + r() * 20, rh - 26); } }); c.globalAlpha = 1;
  });
  for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.75, metalness: 0.1 });
}
function shopTex(seed) {
  const r = rng(seed);
  const map = canvas(512, 128, (c, W, H) => {
    c.fillStyle = '#26262a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const x = i * 128; c.fillStyle = ['#ffe0b0', '#b8e0ff', '#ffc0d8', '#e8ffd0'][Math.floor(r() * 4)]; c.globalAlpha = r() < 0.25 ? 0.1 : 0.85; c.fillRect(x + 10, 36, 108, 80); c.globalAlpha = 1; c.fillStyle = '#111'; c.fillRect(x + 62, 36, 4, 80); c.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 4; k++) c.fillRect(x + 14 + r() * 90, 70 + r() * 30, 10 + r() * 20, 40); }
    c.fillStyle = '#111'; c.fillRect(0, 0, W, 30);
  });
  map.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 });
}
function mats() {
  if (M.done) return M; M.done = true;
  const cN = A.tex.concrete_slab_wall_n;
  M.road = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.32, metalness: 0.15, normalMap: cN, normalScale: new THREE.Vector2(0.5, 0.5) });
  M.road.normalMap = cN.clone(); M.road.normalMap.wrapS = M.road.normalMap.wrapT = THREE.RepeatWrapping; M.road.normalMap.repeat.set(120, 120); M.road.normalMap.needsUpdate = true;
  M.walk = triMat(A.tex.concrete_slab_wall_d, 1 / 3, 0x4a4a4e); M.walk.roughness = 0.45;
  M.line = new THREE.MeshStandardMaterial({ color: 0x8a8670, roughness: 0.4 });
  M.win = [windowTex(11, true), windowTex(23, false), windowTex(37, true), windowTex(41, false)];
  M.shop = [shopTex(5), shopTex(9), shopTex(13)];
  M.roof = new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.9 });
  M.steel = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.7, roughness: 0.45 });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.7, metalness: 0.3 });
  M.conc = triMat(A.tex.concrete_slab_wall_d, 1 / 6, 0x8a867c);
  M.concDark = triMat(A.tex.concrete_slab_wall_d, 1 / 6, 0x4a4844);
  M.tile = triMat(A.tex.concrete_slab_wall_d, 1 / 2, 0x6a6c6a);
  M.plaster = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.95 });
  M.plasterDark = new THREE.MeshStandardMaterial({ color: 0x6a665e, roughness: 0.95 });
  M.wood = triMat(A.tex.brown_planks_05_d, 1 / 1.5, 0x9a8a78);
  M.floor = triMat(A.tex.brown_planks_05_d, 1 / 1.2, 0x7a6a58);
  M.cloth = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 1 });
  M.paperM = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 1 });
  M.card = new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 1 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.55 });
  M.water = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.86 });
  M.strip = new THREE.MeshBasicMaterial({ color: 0x1a1c1c });
  M.red = new THREE.MeshBasicMaterial({ color: 0x5a0a08 });
  M.lampHead = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd8a8).multiplyScalar(1.6) });
  M.rail = new THREE.MeshStandardMaterial({ color: 0x4a4440, metalness: 0.8, roughness: 0.4 });
  M.rust = triMat(A.tex.corrugated_iron_02_d, 1 / 3, 0x7a5a44);
  return M;
}
function box(w, h, d, mat, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (o.yaw) m.rotation.y = o.yaw;
  m.castShadow = o.cast ?? false; m.receiveShadow = o.recv ?? true; (o.parent || E.scene).add(m); if (o.block) BLOCK.push(m); return m;
}
// a solid the player and the camera can't pass: a box mesh plus its collision box
function solid(x0, z0, x1, z1, y0, y1, mat, o = {}) {
  const m = mat ? box(x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o) : null;
  const b = addBox((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); b.top = y1 - y0 + (o.topExtra ?? 0); if (o.cam !== false) { b.cam = true; CAMB.push(b); }
  if (m) m.userData.box = b;
  return m || b;
}
// a building with windows: UVs scaled so a window is a window whatever the size
function tower(x0, z0, x1, z1, h, mat) {
  const w = x1 - x0, d = z1 - z0; const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const sc = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]]; // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; if (f === 2 || f === 3) uv.setXY(i, 0.01, 0.004); else uv.setXY(i, uv.getX(i) * sc[f][0] / 32, uv.getY(i) * sc[f][1] / 56 + 0.0001); }
  const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); m.receiveShadow = true; E.scene.add(m); BLOCK.push(m);
  const b = addBox((x0 + x1) / 2, (z0 + z1) / 2, w / 2, d / 2); b.top = h; b.cam = true; CAMB.push(b);
  return m;
}
// emissive sign with text, drawn on a canvas
function sign(text, x, y, z, yaw, o = {}) {
  const fg = o.color || '#ff4a9a', W = o.w || 512, H = o.h || 128;
  const t = canvas(W, H, (c) => {
    c.fillStyle = o.bg || 'rgba(0,0,0,0)'; c.fillRect(0, 0, W, H);
    if (o.frame) { c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12); }
    c.font = o.font || `bold ${Math.floor(H * 0.55)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = fg; c.shadowBlur = 18; c.fillStyle = fg; c.fillText(text, W / 2, H / 2 + (o.dy || 0));
    if (o.sub) { c.font = `${Math.floor(H * 0.16)}px Arial`; c.shadowBlur = 6; c.fillText(o.sub, W / 2, H * 0.84); }
    if (o.logo) logo(c, H * 0.55, H / 2, H * 0.32, 4);
  });
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: !o.bg, color: new THREE.Color(1, 1, 1).multiplyScalar(o.bright ?? 1.6), fog: o.fog ?? true, side: THREE.DoubleSide, depthWrite: !!o.bg });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.sw || 4, (o.sw || 4) * H / W), mat); m.position.set(x, y, z); m.rotation.y = yaw; E.scene.add(m);
  if (o.lamp !== false) LAMPS.push({ p: V3(x + Math.sin(yaw) * 1.5, Math.max(2.5, y - 1), z + Math.cos(yaw) * 1.5), c: new THREE.Color(fg), i: o.li ?? 14, d: o.ld ?? 14, on: true, zone: o.zone || 'city' });
  return m;
}
function lamp(p, c, i = 20, d = 18, zone = 'city', on = true) { const L = { p: p.clone(), c: new THREE.Color(c), i, d, on, zone }; LAMPS.push(L); return L; }

// ---------- the light pool ----------
const POOL = [];
function makePool(n = 7) {
  for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); l.position.set(0, -50, 0); E.scene.add(l); POOL.push(l); }
  OUT.torch = new THREE.PointLight(0xffe2b0, 0, 16, 1.5); E.scene.add(OUT.torch); // Jody's lamp
}
let poolT = 0; const _cand = [];
function poolUpdate(dt) {
  torchUpdate();
  if (!OUT.mode) { for (const l of POOL) l.intensity = 0; return; }
  poolT -= dt; const c = E.camera.position, f = E.focus || c;
  if (poolT <= 0) {
    poolT = 0.15; _cand.length = 0;
    for (const L of LAMPS) { if (!L.on || (L.zone !== OUT.mode && L.zone !== OUT.sub)) continue; const d = Math.min(L.p.distanceToSquared(c), L.p.distanceToSquared(f)); if (d < 70 * 70) _cand.push([d, L]); }
    _cand.sort((a, b) => a[0] - b[0]);
    POOL.forEach((l, i) => { const L = _cand[i] && _cand[i][1]; if (!L) { l.intensity = 0; return; } l.position.copy(L.p); l.color.copy(L.c); l.distance = L.d; l.userData.L = L; });
  }
  for (const l of POOL) { const L = l.userData.L; if (!L || !_cand.some(x => x[1] === L)) { l.intensity = 0; continue; } l.intensity = L.i * (L.flicker ? (Math.random() < 0.08 ? 0.2 : 1) : 1); }
}
// Jody's lamp: on in the dark places
function torchUpdate() {
  const P = G.player; if (P && OUT.torchOn) { const a = P.a; const k = E.camMode === 'cine' ? 1.6 : 1.1; OUT.torch.position.set(a.pos.x + Math.sin(a.yaw) * k - Math.cos(a.yaw) * 0.3, a.pos.y + 1.55, a.pos.z + Math.cos(a.yaw) * k + Math.sin(a.yaw) * 0.3); OUT.torch.intensity = (E.camMode === 'cine' ? 3.5 : 6.5) * (0.95 + Math.random() * 0.05); } else OUT.torch.intensity = 0;
}

// ---------- atmosphere per place ----------
const ATMO = {
  tunnel: { fog: 0x060708, dens: 0.045, hemi: [0x3a4048, 0x101010, 0.12], sun: 0, hor: 0x060708, zen: 0x020203 },
  city: { fog: 0x2c2836, dens: 0.0105, hemi: [0x7a7aa8, 0x4a3c50, 1.65], sun: 0.25, hor: 0x3a3244, zen: 0x08080e },
  inside: { fog: 0x0e0f12, dens: 0.012, hemi: [0x8a8c90, 0x302c2a, 0.42], sun: 0, hor: 0x0e0f12, zen: 0x050506 },
};
function atmoUpdate() {
  const a = ATMO[OUT.mode]; if (!a) return; const S = E.world.sky; if (!S) return;
  S.fog.color.set(a.fog); S.fog.density = a.dens * (OUT.fogK ?? 1);
  S.hemi.color.set(a.hemi[0]); S.hemi.groundColor.set(a.hemi[1]); S.hemi.intensity = a.hemi[2] * (OUT.hemiK ?? 1);
  S.sun.intensity = a.sun; S.sun.color.set(0x8a9ac0);
  const u = S.skyMat.uniforms; u.uHor.value.set(a.hor); u.uZen.value.set(a.zen); u.uNight.value = 0; u.uCity.value = 0; S.moon.visible = false;
}
export function setMode(m, sub = null) {
  OUT.mode = m; OUT.sub = sub; if (G.player) G.player.noHorse = !!m;
  if (m === 'city') { E.bloom.strength = 0.75; E.bloom.threshold = 0.82; AU.rain(1); AU.windAmt = 0.02; }
  else if (m) { E.bloom.strength = 0.45; E.bloom.threshold = 0.86; AU.rain(m === 'inside' ? 0.25 : 0.1); AU.windAmt = 0.01; }
  else { E.bloom.strength = 0.35; E.bloom.threshold = 0.9; AU.rain(0); AU.windAmt = 0.05; }
  RAIN.mesh && (RAIN.mesh.visible = m === 'city');
  regions(!!m);
}
// only one world draws at a time: the Basin's meshes and lamps go dark while she's outside, and the reverse
function regions(out) {
  if (!OUT.basin || OUT.out === out) return; OUT.out = out;
  if (out) { OUT.hid = OUT.basin.filter(o => o.visible); for (const o of OUT.hid) o.visible = false; }
  else if (OUT.hid) { for (const o of OUT.hid) o.visible = true; OUT.hid = null; }
  for (const o of OUT.objs) o.visible = out;
}
function splitWorld(before) {
  const skinned = o => { let s = false; o.traverse(c => { if (c.isSkinnedMesh) s = true; }); return s; };
  const W = E.world.sky || {};
  OUT.basin = [...before].filter(o => o !== E.camera && o !== W.dome && o !== W.moon && o !== W.sun && o !== (W.sun && W.sun.target) && o !== RAIN.mesh && !POOL.includes(o) && o !== OUT.torch && !o.userData.keep
    && !(o.isDirectionalLight || o.isHemisphereLight) && (o.isLight || (o.frustumCulled !== false && !o.isSprite && !o.isPoints && !skinned(o))));
  OUT.objs = E.scene.children.filter(o => !before.has(o) && !o.isLight);
  OUT.out = null; regions(!!OUT.mode);
}

// ---------- rain ----------
const RAIN = { mesh: null, n: 2600, pos: null, vel: 23 };
function buildRain() {
  const n = RAIN.n, g = new THREE.BufferGeometry(), p = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { const x = rand(-25, 25), y = rand(0, 24), z = rand(-25, 25); p.set([x, y, z, x + 0.06, y + 0.55, z + 0.03], i * 6); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); RAIN.pos = p;
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa8c0, transparent: true, opacity: 0.32, depthWrite: false }));
  m.frustumCulled = false; m.visible = false; E.scene.add(m); RAIN.mesh = m;
}
const _rc = V3();
function rainUpdate(dt) {
  if (!RAIN.mesh || !RAIN.mesh.visible) return;
  const c = E.camera.position, p = RAIN.pos, n = RAIN.n, dy = RAIN.vel * Math.min(dt, 0.05);
  if (!_rc.lengthSq() || _rc.distanceTo(c) > 30) { _rc.copy(c); }
  for (let i = 0; i < n; i++) {
    const k = i * 6; let x = p[k], y = p[k + 1] - dy, z = p[k + 2];
    // keep the drops in a box round the camera
    if (x - c.x > 25) x -= 50; else if (x - c.x < -25) x += 50;
    if (z - c.z > 25) z -= 50; else if (z - c.z < -25) z += 50;
    if (y < E.world.height(x, z) || y < c.y - 14) y += 24 + Math.random() * 2;
    p[k] = x; p[k + 1] = y; p[k + 2] = z; p[k + 3] = x + 0.06; p[k + 4] = y + 0.55; p[k + 5] = z + 0.03;
  }
  RAIN.mesh.geometry.attributes.position.needsUpdate = true;
}

// ---------- the elevated train ----------
export const TRAIN = { g: null, z: -3000, dir: 1, wait: 30, speed: 19, hold: null, sndT: 0 };
const TRACK_X = -1.5;
function buildTrain() {
  const g = new THREE.Group(); const body = new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.6, roughness: 0.35 });
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8f0ff).multiplyScalar(1.3) });
  const band = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40e070).multiplyScalar(1.4) }); // the green line
  for (let i = 0; i < 4; i++) {
    const z = i * 18.4; const c = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.1, 17.6), body); c.position.set(0, 1.55, z); c.castShadow = true; g.add(c);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 15.4), win); w.position.set(s * 1.52, 2.0, z); g.add(w); const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 17.6), band); b.position.set(s * 1.52, 1.1, z); g.add(b); }
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2d8).multiplyScalar(2) })); head.position.set(0, 1.0, -8.9); g.add(head);
  g.position.set(TRACK_X, 8.85, -3000); E.scene.add(g); TRAIN.g = g;
  TRAIN.lamp = lamp(V3(TRACK_X, 10, -3000), 0xd8f0ff, 26, 22, 'city');
}
function trainUpdate(dt) {
  const T = TRAIN; if (!T.g || OUT.mode !== 'city') return;
  if (T.hold) { // scripted: ease to a stop at hold.z, then wait to be released
    const d = T.hold.z - T.z; const v = clamp(d * 0.35, -T.speed, T.speed); T.z += (Math.abs(d) < 0.05 ? d : v * dt);
  } else if (T.wait > 0) { T.wait -= dt; return; }
  else { T.z += T.dir * T.speed * dt; if (T.z > -2250 || T.z < -3000) { T.dir *= -1; T.z = clamp(T.z, -3000, -2250); T.wait = rand(35, 60); } }
  T.g.position.z = T.z - 27.6; T.lamp.p.set(TRACK_X, 10, T.z);
  T.sndT -= dt; const cam = E.camera.position, d = Math.hypot(cam.x - TRACK_X, cam.z - T.z);
  if (T.sndT <= 0 && d < 160 && (T.hold ? Math.abs(T.hold.z - T.z) > 0.3 : true)) { T.sndT = 0.35; AU.train(d, clamp((TRACK_X - cam.x) / 30, -1, 1)); }
}

// ---------- pedestrians ----------
const WALKERS = [];
const CITYLOOK = i => {
  const base = (i % 2 ? LOOKM : LOOKF)(i);
  const coats = [0x2a2c34, 0x3a3030, 0x1e2a30, 0x4a4a4e, 0x5a2a2a, 0x2a3a2e, 0x6a6058, 0x202024];
  return { ...base, name: '', tint: { ...base.tint, Body: coats[i % coats.length], Arms: coats[(i + 3) % coats.length], Legs: [0x1e2028, 0x2a2a30, 0x3a3436][i % 3], Feet: 0x18181a, Head_Hood: coats[i % coats.length] } };
};
let LOOKM = null, LOOKF = null;
export function walkers(LOOK, lanes, n = 14) {
  LOOKM = LOOK.townM; LOOKF = LOOK.townF;
  for (let i = 0; i < n; i++) {
    const ln = lanes[i % lanes.length]; const a = new Actor(CITYLOOK(i + 3)); const t = rand(0, 1);
    const w = { a, ln, t, dir: i % 2 ? 1 : -1, spd: rand(1.1, 1.5), panic: 0 };
    a.setPos(ln[0] + (ln[2] - ln[0]) * t, ln[1] + (ln[3] - ln[1]) * t); WALKERS.push(w);
  }
  return WALKERS;
}
function walkersUpdate(dt) {
  if (!WALKERS.length) return; const P = G.player; const vis = OUT.mode === 'city';
  for (const w of WALKERS) {
    w.a.root.visible = vis; if (!vis) continue;
    const [x0, z0, x1, z1] = w.ln; const L = Math.hypot(x1 - x0, z1 - z0) || 1;
    const scared = P && P.armed && P.a.dist(w.a) < 14 && E.camMode === 'follow';
    if (scared) w.panic = 6; w.panic -= dt;
    let dir = w.dir, spd = w.spd;
    if (w.panic > 0 && P) { const ax = (x1 - x0) / L, az = (z1 - z0) / L; const away = (w.a.pos.x - P.a.pos.x) * ax + (w.a.pos.z - P.a.pos.z) * az; dir = away >= 0 ? 1 : -1; spd = 4.2; }
    w.t += dir * spd * dt / L; if (w.t > 1) { w.t = 1; w.dir = -1; } if (w.t < 0) { w.t = 0; w.dir = 1; }
    // a little sideways step round the player
    let ox = 0, oz = 0; if (P) { const dx = w.a.pos.x - P.a.pos.x, dz = w.a.pos.z - P.a.pos.z, dd = Math.hypot(dx, dz); if (dd < 1.4 && dd > 0.01) { ox = dx / dd * (1.4 - dd); oz = dz / dd * (1.4 - dd); } }
    const x = x0 + (x1 - x0) * w.t + (w.off || 0) * (z1 - z0) / L, z = z0 + (z1 - z0) * w.t - (w.off || 0) * (x1 - x0) / L;
    w.off = clamp((w.off || 0) + (ox * (z1 - z0) - oz * (x1 - x0)) / L * dt * 3, -1.2, 1.2) * (1 - dt * 0.3);
    w.a.root.position.set(x, 0, z); w.a.setYaw(Math.atan2((x1 - x0) * dir, (z1 - z0) * dir));
    const an = spd > 3 ? 'Sprint_Loop' : 'Walk_Loop'; w.a.play(an, { speed: spd > 3 ? spd / 3.6 : spd / 1.05 });
    w.a._locoAt = E.time;
  }
}
export function clearWalkers() { WALKERS.forEach(w => w.a.dispose()); WALKERS.length = 0; }

// ======================================================================
// The service tunnel: from the bay shutter to the shaft under Meridian.
// ======================================================================
export const TN = {}; // tunnel parts the chapter drives
function buildTunnel() {
  const m = mats(); const T = TUN; const H = 6.5;
  // stretches: [x0, z0, x1, z1] (floor rectangles), all joined
  const RECTS = [[1496, -4, 1644, 4], [1636, -172, 1644, 4], [1600, -172, 1644, -164]];
  for (const [x0, z0, x1, z1] of RECTS) {
    box(x1 - x0, 0.2, z1 - z0, m.concDark, (x0 + x1) / 2, -0.1, (z0 + z1) / 2);
    box(x1 - x0, 0.3, z1 - z0, m.conc, (x0 + x1) / 2, H + 0.15, (z0 + z1) / 2);
  }
  // walls round the outside of the floor plan (outline: A west-east, B north, C back west to the shaft)
  const t = 1.2;
  const WALLS = [[1496 - t, -4 - t, 1636, -4], [1636 - t, -164, 1636, -4], [1600 - t, -164, 1636, -164 + t], [1600 - t, -172 - t, 1600, -164 + t], [1600 - t, -172 - t, 1644 + t, -172],
    [1644, -172 - t, 1644 + t, -131], [1644, -127, 1644 + t, 4 + t], [1496 - t, 4, 1644 + t, 4 + t], [1496 - t, -4 - t, 1496, 4 + t]];
  for (const [x0, z0, x1, z1] of WALLS) solid(x0, z0, x1, z1, 0, H, m.conc, { recv: true });
  // breaker room: through a door in the east wall of the north stretch
  TN.breakerRoom = { x0: 1644, z0: -134, x1: 1652, z1: -124 };
  {
    box(1.2, H - 3, 4, m.conc, 1644.6, 3 + (H - 3) / 2, -129); // over the door
    box(9.2, 0.2, 10, m.concDark, 1648.6, -0.1, -129); box(9.2, 0.3, 10, m.conc, 1648.6, 3.65, -129);
    solid(1645.2, -135.2, 1653.2, -134, 0, 3.5, m.conc); solid(1645.2, -124, 1653.2, -122.8, 0, 3.5, m.conc); solid(1652, -134, 1653.2, -124, 0, 3.5, m.conc);
    box(0.3, 1.6, 2.4, m.steel, 1651.7, 1.4, -129); TN.breaker = V3(1650.6, 0, -129);
    TN.lever = box(0.12, 0.6, 0.12, m.red, 1651.45, 1.8, -128.4);
    lamp(V3(1648, 3, -129), 0xff3020, 6, 9, 'tunnel').flicker = true;
  }
  // rails and sleepers along the first stretch
  for (const z of [-0.8, 0.8]) box(150, 0.12, 0.1, m.rail, 1570, 0.06, z);
  for (let x = 1498; x < 1642; x += 1.4) box(0.3, 0.08, 2.4, m.wood, x, 0.02, 0);
  // cable trays and a pipe run high on the walls
  for (const z of [-3.6, 3.6]) { box(140, 0.1, 0.5, m.steel, 1568, 4.6, z); box(140, 0.24, 0.24, m.rust, 1568, 5.4, z * 0.98); }
  for (const x of [-3.6, 3.6]) { box(0.5, 0.1, 170, m.steel, 1640 + x, 4.6, -84); box(0.24, 0.24, 170, m.rust, 1640 + x * 0.98, 5.4, -84); }
  // dead strip lights at head height (they come on with the breaker, north of the flood)
  TN.strip = new THREE.MeshBasicMaterial({ color: 0x1a1c1c });
  for (const z of [-3.95, 3.95]) box(140, 0.12, 0.06, M.strip, 1568, 2.2, z);
  for (const x of [-3.95, 3.95]) box(0.06, 0.12, 170, TN.strip, 1640 + x, 2.2, -84);
  TN.lights = [];
  for (let z = -100; z > -172; z -= 16) TN.lights.push(lamp(V3(1640, 5.6, z), 0xdfe8e0, 26, 22, 'tunnel', false));
  TN.lights.push(lamp(V3(1620, 5.6, -168), 0xdfe8e0, 26, 22, 'tunnel', false));
  // emergency lamps, red, every 30 m: what little light there is before the breaker
  for (const x of [1510, 1545, 1590, 1625]) { box(0.3, 0.2, 0.15, m.red, x, 4.2, -3.9); lamp(V3(x, 4, -3.2), 0xff2a18, 3.2, 10, 'tunnel'); }
  for (const z of [-20, -60, -110]) { box(0.15, 0.2, 0.3, m.red, 1636.1, 4.2, z); lamp(V3(1636.8, 4, z), 0xff2a18, 3.2, 10, 'tunnel'); }
  // stencils
  const st = (txt, x, z, yaw, w = 6, col = 'rgba(200,190,160,0.8)') => { const tx = canvas(512, 128, (c, W, H2) => { c.clearRect(0, 0, W, H2); c.fillStyle = col; c.font = 'bold 54px Arial'; c.fillText(txt, 20, 84); }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 1 })); p.position.set(x, 3.2, z); p.rotation.y = yaw; E.scene.add(p); return p; };
  st('SERVICE 4', 1506, 3.9, Math.PI, 5); st('MERIDIAN  6.2 km  →', 1526, -3.9, 0, 7);
  st('MERIDIAN  2 km  ↑', 1636.1, -14, Math.PI / 2, 6.5); st('BREAKER 4-N  →', 1636.1, -118, Math.PI / 2, 6); st('SHAFT 9  ←', 1625, -171.9, 0, 5);
  { const lg = canvas(256, 256, (c, W) => { c.clearRect(0, 0, W, W); logo(c, 128, 128, 96, 10); }); const lp = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ map: lg, transparent: true, roughness: 1, opacity: 0.75 })); lp.position.set(1643.9, 3.4, -60); lp.rotation.y = -Math.PI / 2; E.scene.add(lp); }
  SP.tStart = V3(1499, 0, 0); SP.tCorner = V3(1640, 0, 0); SP.tShaft = V3(1604, 0, -168);
  // the dead maintenance tram, filling most of the tunnel: get past along the north side
  { const g = new THREE.Group(); const paint = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.7, metalness: 0.3 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 4.4), paint); b.position.set(0, 1.9, 0); g.add(b);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 4.0), m.dark); cab.position.set(6.6, 2.6, 0); g.add(cab);
    const winM = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.1, metalness: 0.5 }); const w = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 3.4), winM); w.position.set(8.02, 2.6, 0); g.add(w);
    for (const x of [-5.5, 5.5]) for (const z of [-1.6, 1.6]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14), m.steel); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.42, z); g.add(wh); }
    g.position.set(1569, 0, -1.4); g.rotation.z = 0.025; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); E.scene.add(g); BLOCK.push(b);
    const bx = addBox(1569, -1.4, 8, 2.2); bx.top = 3.6; bx.cam = true; CAMB.push(bx);
    const sl = st('H-T MAINT 22', 1569, 0.82, 0, 4, 'rgba(30,26,20,0.85)'); sl.position.y = 2.4;
    lamp(V3(1577.5, 2.4, 1.0), 0xff6020, 2.4, 6, 'tunnel').flicker = true; // a cab light still on, just
    TN.clip = V3(1576, 0, 1.6); // the clipboard hanging off the cab
    const clip = box(0.05, 0.4, 0.3, M.paperM, 1577.1, 1.9, 0.85); clip.rotation.y = 0.2;
  }
  // crates and junk along the way
  for (const [x, z, yaw] of [[1520, 2.6, 0.3], [1600, -2.9, 1.2], [1638, -30, 0.2], [1641.8, -95, 0.9], [1638, -150, 0.1]]) { const p = prop('old_military_crate', 1); p.position.set(x, 0, z); p.rotation.y = yaw; E.scene.add(p); COLLIDERS.push({ x, z, r: 0.6 }); }
  for (const [x, z] of [[1545, 3.2], [1641.5, -140.5]]) { const p = prop('metal_jerrycan', 1); p.position.set(x, 0, z); E.scene.add(p); }
  // the flood: the floor's sunk here and the water's knee-deep
  TN.flood = { z0: -96, z1: -30 };
  { const w = new THREE.Mesh(new THREE.PlaneGeometry(8, 66), M.water); w.rotation.x = -Math.PI / 2; w.position.set(1640, 0.5, -63); E.scene.add(w); TN.water = w; }
  // Ticker nest past the flood: chewed cable, scraps
  for (let i = 0; i < 18; i++) { const c = box(rand(0.2, 0.8), 0.06, rand(0.1, 0.3), m.dark, 1640 + rand(-3, 3), 0.03, -112 + rand(-8, 8)); c.rotation.y = rand(0, 3); }
  // the grate across the north stretch, down until the breaker's thrown
  { const g = new THREE.Group(); for (let x = -3.8; x <= 3.8; x += 0.38) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.4, 0.08), m.steel); b.position.set(x, 3.2, 0); g.add(b); } for (const y of [0.4, 2.4, 4.4, 6.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(8, 0.14, 0.14), m.steel); b.position.set(0, y, 0); g.add(b); }
    g.position.set(1640, 0, -141); E.scene.add(g); TN.grate = g; TN.grateBox = addBox(1640, -141, 4, 0.3); TN.grateBox.top = 6.4; }
  // the shaft: a round hole in the ceiling at the west end, a ladder, and rain coming down it
  { const sx = 1603, sz = -168; const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.4, 20, 1, true), m.steel); ring.position.set(sx, H + 0.1, sz); E.scene.add(ring);
    for (let y = 0.3; y < H; y += 0.35) box(0.9, 0.05, 0.05, m.steel, sx, y, sz - 1.05);
    for (const x of [-0.45, 0.45]) box(0.06, H, 0.06, m.steel, sx + x, H / 2, sz - 1.1);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.25, H, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x8a7aa8, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(sx, H / 2, sz); E.scene.add(beam);
    lamp(V3(sx, H - 0.5, sz), 0xb080ff, 8, 9, 'tunnel'); SP.ladder = V3(sx, 0, sz - 0.4);
    const drip = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 60 }, (_, i) => { const x = sx + rand(-0.9, 0.9), z = sz + rand(-0.9, 0.9), y = rand(0, H); return [x, y, z, x, y + 0.4, z]; }).flat(), 3)), new THREE.LineBasicMaterial({ color: 0x8a90a8, transparent: true, opacity: 0.4 }));
    E.scene.add(drip); TN.drip = drip; }
}
export function tunnelPower(on) {
  TN.strip.color.set(on ? 0xe8f0e8 : 0x1a1c1c); TN.lights.forEach(L => L.on = on); TN.lever.position.y = on ? 1.2 : 1.8;
}
export function inFlood(p) { return p.x > 1635 && p.x < 1645 && p.z > TN.flood.z0 && p.z < TN.flood.z1; }
function dripUpdate(dt) { if (!TN.drip || OUT.mode !== 'tunnel') return; const a = TN.drip.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) { let y = a.getY(i) - dt * 14; if (y < 0) y += 6.5; a.setY(i, y); a.setY(i + 1, y + 0.4); } a.needsUpdate = true; }

// ======================================================================
// The city
// ======================================================================
export const AV = { x: 0, w: 18 }; // the avenue, under the train
const XS = [[-74, 12], [0, 18], [74, 12]];           // north-south streets: [x, width]
const ZS = [[-2440, 12], [-2520, 12], [-2600, 14], [-2680, 12], [-2760, 16]]; // east-west streets
export const SPOTS6 = SP;
function buildCity() {
  const m = mats(); const r = rng(606);
  // ground: one wet plane, then sidewalks
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), m.road); g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -2600); g.receiveShadow = true; E.scene.add(g); }
  const xb = [], zb = []; // block extents between streets
  const xe = [CITY.x0, ...XS.flatMap(([x, w]) => [x - w / 2 - 3, x + w / 2 + 3]), CITY.x1];
  const ze = [CITY.z0, ...[...ZS].sort((a, b) => a[0] - b[0]).flatMap(([z, w]) => [z - w / 2 - 3, z + w / 2 + 3]), CITY.z1];
  for (let i = 0; i < xe.length; i += 2) xb.push([xe[i], xe[i + 1]]);
  for (let i = 0; i < ze.length; i += 2) zb.push([ze[i], ze[i + 1]]);
  // sidewalks: a slab under every block, a curb's height
  for (const [x0, x1] of xb) for (const [z0, z1] of zb) box(x1 - x0 + 6, 0.12, z1 - z0 + 6, m.walk, (x0 + x1) / 2, 0.06, (z0 + z1) / 2);
  // lane lines
  for (const [x] of XS) for (let z = CITY.z0; z < CITY.z1; z += 9) box(0.15, 0.02, 4, m.line, x + (x === 0 ? 4.5 : 0), 0.011, z);
  for (const [z] of ZS) for (let x = CITY.x0; x < CITY.x1; x += 9) box(4, 0.02, 0.15, m.line, x, 0.011, z);
  // the edges of the playable town: tall blocks all round
  const special = [];
  // fill each block with towers, leaving the lots the story needs
  const reserved = [
    { x0: -68, z0: -2434, x1: -15, z1: -2400, what: 'alley' },     // the alley with the drain (south-west block)
    { x0: -140, z0: -2594, x1: -83, z1: -2526, what: 'ferrer' },   // Teo's street, west of W1
    { x0: 12, z0: -2752, x1: 65, z1: -2686, what: 'ht' },          // the Halvorsen-Teague tower
    { x0: -65, z0: -2594, x1: -12, z1: -2526, what: 'market' },    // a block with the stalls in front
  ];
  for (const [x0, x1] of xb) for (const [z0, z1] of zb) {
    const res = reserved.find(R => R.x0 < x1 && R.x1 > x0 && R.z0 < z1 && R.z1 > z0);
    if (res && res.what === 'ht') { special.push([x0, z0, x1, z1, res]); continue; }
    if (res && res.what === 'alley') { tower(x0 + 0.3, z0 + 0.3, -38.5, z1, 24, m.win[0]); tower(-32.5, z0 + 0.3, x1 - 0.3, z1, 46, m.win[3]); continue; } // a 6 m alley between two buildings, x -38.5..-32.5
    // split into 2-3 lots along the longer side
    const lots = []; const long = (x1 - x0) > (z1 - z0); const n = 2 + Math.floor(r() * 2); let a = 0;
    for (let i = 0; i < n; i++) { const b = i === n - 1 ? 1 : a + (1 / n) * (0.8 + r() * 0.4); lots.push(long ? [x0 + (x1 - x0) * a, z0, x0 + (x1 - x0) * b, z1] : [x0, z0 + (z1 - z0) * a, x1, z0 + (z1 - z0) * b]); a = b; }
    for (const [lx0, lz0, lx1, lz1] of lots) {
      const h = res && res.what === 'ferrer' ? 16 + r() * 4 : 20 + r() * r() * 110; const mat = m.win[Math.floor(r() * 4)];
      tower(lx0 + 0.3, lz0 + 0.3, lx1 - 0.3, lz1 - 0.3, h, mat);
      // shopfronts on lots that face a street, ground floor
      for (const [fx, fz, yaw, L] of [[(lx0 + lx1) / 2, lz1 + 0.02, 0, lx1 - lx0], [(lx0 + lx1) / 2, lz0 - 0.02, Math.PI, lx1 - lx0], [lx1 + 0.02, (lz0 + lz1) / 2, Math.PI / 2, lz1 - lz0], [lx0 - 0.02, (lz0 + lz1) / 2, -Math.PI / 2, lz1 - lz0]]) {
        const onEdge = (yaw === 0 && Math.abs(lz1 - z1) < 1) || (yaw === Math.PI && Math.abs(lz0 - z0) < 1) || (yaw === Math.PI / 2 && Math.abs(lx1 - x1) < 1) || (yaw === -Math.PI / 2 && Math.abs(lx0 - x0) < 1);
        if (!onEdge || r() < 0.3 || (res && res.what === 'ferrer')) continue;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(L - 1.2, 3.4), m.shop[Math.floor(r() * 3)]);
        pane.geometry.attributes.uv.array.forEach((_, i, arr) => { if (i % 2 === 0) arr[i] *= (L - 1.2) / 12; });
        pane.position.set(fx + Math.sin(yaw) * 0.05, 1.9, fz + Math.cos(yaw) * 0.05); pane.rotation.y = yaw; E.scene.add(pane);
        // an awning
        const aw = box(L - 1.2, 0.08, 1.4, m.roof, fx + Math.sin(yaw) * 0.7, 3.8, fz + Math.cos(yaw) * 0.7, { yaw, cast: true });
      }
    }
  }
  // street lamps along the avenue and the cross streets
  const pole = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.5 });
  const lampAt = (x, z, yaw) => { box(0.16, 6, 0.16, pole, x, 3, z); const arm = box(0.1, 0.1, 1.6, pole, x + Math.sin(yaw) * 0.8, 6, z + Math.cos(yaw) * 0.8, { yaw }); const h = box(0.5, 0.12, 0.3, m.lampHead, x + Math.sin(yaw) * 1.6, 5.94, z + Math.cos(yaw) * 1.6, { yaw }); lamp(V3(x + Math.sin(yaw) * 1.6, 5.4, z + Math.cos(yaw) * 1.6), 0xffc890, 22, 20); COLLIDERS.push({ x, z, r: 0.2 }); };
  for (let z = CITY.z1 - 20; z > CITY.z0 + 10; z -= 26) { lampAt(-AV.w / 2 - 0.35, z, Math.PI / 2); lampAt(AV.w / 2 + 0.35, z + 13, -Math.PI / 2); }
  for (const [x] of [XS[0], XS[2]]) for (let z = CITY.z1 - 30; z > CITY.z0 + 10; z -= 34) lampAt(x + 6.8, z, -Math.PI / 2);
  // the elevated line: a deck on pillars down the middle of the avenue
  for (let z = CITY.z1 + 60; z > CITY.z0 - 60; z -= 24) { if (z < STATION.z0 - 2 || z > STATION.z1 + 2) { box(1.0, 8.0, 1.0, m.conc, TRACK_X, 4.0, z, { cast: true, block: true }); COLLIDERS.push({ x: TRACK_X, z, r: 0.75 }); } }
  box(3.6, 0.7, 760, m.concDark, TRACK_X, 8.35, -2600, { cast: true });
  for (const x of [-0.75, 0.75]) box(0.12, 0.14, 760, m.rail, TRACK_X + x, 8.77, -2600);
  buildStation(); buildTrain();
  // big signs: the Company tower's name, high up, through the weather
  for (const [x0, z0, x1, z1] of special) buildHT(x0, z0, x1, z1);
  buildAlley(); buildMarket(); buildFerrerFront();
  { const nx = -11.45, nz = -2506; solid(nx - 0.55, nz - 1.4, nx + 0.55, nz + 1.4, 0, 2.4, M.dark, { cam: false }); box(1.5, 0.1, 3.2, m.roof, nx, 2.5, nz);
    sign('NEWS', nx + 0.57, 2.1, nz, Math.PI / 2, { color: '#ffe8a0', sw: 1.2, w: 256, h: 96, bg: '#302010', bright: 1, li: 8, ld: 8 });
    const hd = canvas(512, 256, (c, w, h) => { c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 40px Georgia'; c.fillText('CLEAN SLATE', 24, 62); c.fillText('"WINDING DOWN"', 24, 112); c.font = '22px Georgia'; c.fillText('H-T silent on what happens to residents', 24, 160); c.font = 'bold 18px Arial'; c.fillText('THE MERIDIAN LEDGER', 24, 228); });
    const hp = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshStandardMaterial({ map: hd, roughness: 0.9, emissive: 0xffffff, emissiveMap: hd, emissiveIntensity: 0.25 })); hp.position.set(nx + 0.57, 1.2, nz + 0.6); hp.rotation.y = Math.PI / 2; E.scene.add(hp);
    SP.news = V3(nx + 1.5, 0, nz + 0.6); }
  // neon up and down the avenue
  const NEON = [['NOODLES', '#ff6a3a'], ['PHARMACY 24', '#40ffa0'], ['HOTEL', '#ff3a7a'], ['KARAOKE', '#c060ff'], ['PAWN · CASH', '#ffd040'], ['LAUNDRY', '#60c0ff'], ['BAR', '#ff3040'], ['REPAIRS', '#40e0ff'], ['CLINIC', '#a0ffb0'], ['OPEN', '#ff4060']];
  let k = 0; for (let z = CITY.z1 - 34; z > CITY.z0 + 20; z -= 19) {
    const side = k % 2 ? 1 : -1; const [t, c] = NEON[k % NEON.length]; k++;
    if (Math.abs(z + 2600) < 8 || Math.abs(z + 2520) < 8 || Math.abs(z + 2680) < 8 || Math.abs(z + 2440) < 8 || Math.abs(z + 2760) < 10) continue;
    sign(t, side * (AV.w / 2 + 3.2), 6 + r() * 6, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, { color: c, sw: 4.5 + r() * 2, li: 10 });
  }
  // billboards
  sign('HALVORSEN-TEAGUE', -AV.w / 2 - 3.1, 22, -2640, Math.PI / 2, { color: '#e8f0ff', sw: 16, logo: true, sub: 'WATER · POWER · PEACE OF MIND', bg: '#10141c', bright: 1.3, li: 0, lamp: false });
  sign('CLEAN SLATE', AV.w / 2 + 3.1, 18, -2470, -Math.PI / 2, { color: '#ffffff', sw: 12, sub: 'A SECOND CHANCE. ASK YOUR PUBLIC DEFENDER.', bg: '#1a3a5a', bright: 1.2, li: 0, lamp: false });
  sign('MERIDIAN', AV.w / 2 + 3.1, 30, -2560, -Math.PI / 2, { color: '#ff6ab0', sw: 14, font: 'italic bold 70px Georgia', li: 0, lamp: false });
  // boundaries: the town goes on, but not for us
  for (const [x0, z0, x1, z1] of [[CITY.x0 - 10, CITY.z0 - 10, CITY.x1 + 10, CITY.z0], [CITY.x0 - 10, CITY.z1, CITY.x1 + 10, CITY.z1 + 10], [CITY.x0 - 10, CITY.z0, CITY.x0, CITY.z1], [CITY.x1, CITY.z0, CITY.x1 + 10, CITY.z1]]) solid(x0, z0, x1, z1, 0, 60, m.roof, { cam: false });
  // the avenue runs on past both ends of town: a wall of fog and a barrier
  // parked cars
  for (const [x, z, yaw, col] of [[-7.4, -2492, 0, 0x6a1a1a], [-7.4, -2532, Math.PI, 0x1a2a3a], [7.4, -2470, 0, 0x2a2a2a], [7.4, -2630, Math.PI, 0x5a5a5e], [-7.4, -2650, 0, 0x2a3a2a], [-68.5, -2480, 0, 0x3a2a1a], [-68.5, -2610, Math.PI, 0x1a1a1a], [79.5, -2560, 0, 0x4a2a3a]]) car(x, z, yaw, col);
  SP.cityLamps = LAMPS.filter(L => L.zone === 'city').length;
}
function car(x, z, yaw, col) {
  const g = new THREE.Group(); const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.6, roughness: 0.3 }); const glass = new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.7, roughness: 0.08 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.7, 4.4), paint); b.position.y = 0.62; g.add(b);
  const c = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.3), glass); c.position.set(0, 1.2, -0.2); g.add(c);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 1.9), paint); roof.position.set(0, 1.5, -0.25); g.add(roof);
  for (const sx of [-0.85, 0.85]) for (const sz of [-1.4, 1.4]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), M.dark); w.rotation.z = Math.PI / 2; w.position.set(sx, 0.34, sz); g.add(w); }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2020).multiplyScalar(0.6) })); tl.position.set(0, 0.8, -2.21); g.add(tl);
  g.position.set(x, 0, z); g.rotation.y = yaw; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); E.scene.add(g); BLOCK.push(b);
  const bx = addBox(x, z, 0.95, 2.25, yaw); bx.top = 1.5;
}
function buildStation() {
  const m = mats(), S = STATION;
  // platform deck and its underside, a canopy, rails round the edge
  box(S.x1 - S.x0, 0.5, S.z1 - S.z0, m.concDark, (S.x0 + S.x1) / 2, S.y - 0.25, (S.z0 + S.z1) / 2, { cast: true });
  const L = S.sz - S.z1; const ramp = new THREE.Mesh(new THREE.BoxGeometry(S.sx1 - S.sx0, 0.4, Math.hypot(L, S.y)), m.concDark); ramp.position.set((S.sx0 + S.sx1) / 2, S.y / 2 - 0.2, (S.z1 + S.sz) / 2); ramp.rotation.x = -Math.atan2(S.y, L); ramp.castShadow = true; E.scene.add(ramp);
  for (let i = 0; i < 24; i++) { const k = i / 24, z = S.z1 + L * k; box(S.sx1 - S.sx0, 0.06, 0.12, m.steel, (S.sx0 + S.sx1) / 2, S.y * (1 - k) + 0.02, z); }
  for (const z of [-2738, -2716, -2694]) for (const x of [S.x0 + 0.4, S.x1 - 0.4]) { box(0.3, S.y, 0.3, m.steel, x, S.y / 2, z, { cast: true }); COLLIDERS.push({ x, z, r: 0.25 }); }
  box(S.x1 - S.x0 + 1.4, 0.15, S.z1 - S.z0, m.roof, (S.x0 + S.x1) / 2 - 0.5, S.y + 3.6, (S.z0 + S.z1) / 2, { cast: true });
  for (const z of [-2740, -2716, -2692]) box(0.12, 3.6, 0.12, m.steel, S.x1 - 0.2, S.y + 1.8, z);
  // the edge you'd fall off: a rail along the outside, and the walls that keep street-level walkers from popping up
  box(0.06, 1.1, S.z1 - S.z0, m.steel, S.x1 - 0.05, S.y + 0.55, (S.z0 + S.z1) / 2);
  solid(S.x1, S.z0, S.x1 + 0.3, S.z1, 0, S.y + 1.1, null, { cam: false });
  solid(S.x0 - 0.3, S.z0 - 0.3, S.x1 + 0.3, S.z0, 0, S.y + 1.1, null, { cam: false });
  solid(S.x0 - 0.3, S.z0, S.x0, S.z1, 0, S.y, null, { cam: false }); // the track side: a drop to the rails, and you'd hit the deck from below
  solid(S.x0, S.z1, S.sx0, S.z1 + 0.3, 0, S.y + 1.1, null, { cam: false }); solid(S.sx1, S.z1, S.x1, S.z1 + 0.3, 0, S.y + 1.1, null, { cam: false });
  solid(S.sx0 - 0.25, S.z1, S.sx0, S.sz - 1, 0, 1.2, null, { cam: false }); solid(S.sx1, S.z1, S.sx1 + 0.25, S.sz - 1, 0, 1.2, null, { cam: false });
  for (const x of [S.sx0 - 0.1, S.sx1 + 0.1]) { const rl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, Math.hypot(L, S.y)), m.steel); rl.position.set(x, S.y / 2 + 1.0, (S.z1 + S.sz) / 2); rl.rotation.x = -Math.atan2(S.y, L); E.scene.add(rl); }
  sign('CENTRAL', S.x1 - 0.2, S.y + 2.8, -2716, -Math.PI / 2, { color: '#40e070', sw: 4, bg: '#0a1a10', bright: 1.3, zone: 'city', li: 12 });
  sign('M', (S.sx0 + S.sx1) / 2, 4.2, S.sz + 0.5, 0, { color: '#40e070', sw: 1.2, w: 128, h: 128, frame: true, bg: '#0a1a10', li: 8 });
  for (const z of [-2734, -2712, -2696]) lamp(V3(S.x0 + 3, S.y + 3.2, z), 0xe0f0ff, 16, 14);
  SP.platform = V3(3.6, 0, -2712); SP.stairFoot = V3(3.5, 0, -2655);
}
function buildHT(x0, z0, x1, z1) {
  const m = mats();
  const glassT = new THREE.MeshStandardMaterial({ color: 0x0e1418, metalness: 0.8, roughness: 0.15, emissive: 0x0a1420, emissiveIntensity: 0.4 });
  // a plaza in front (street side, west), the tower set back
  const tx0 = x0 + 12, tz0 = z0 + 6, tx1 = x1 - 2, tz1 = z1 - 6;
  const t = tower(tx0, tz0, tx1, tz1, 160, glassT);
  // vertical light fins
  const fin = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9ad8ff).multiplyScalar(1.3), fog: false });
  for (let k = 0; k <= 6; k++) { const z = tz0 + (tz1 - tz0) * k / 6; box(0.15, 160, 0.15, fin, tx0 - 0.1, 80, z); }
  sign('HALVORSEN-TEAGUE', tx0 - 0.3, 120, (tz0 + tz1) / 2, -Math.PI / 2, { color: '#e8f4ff', sw: 40, logo: true, fog: false, bright: 1.6, lamp: false });
  // the lobby: lit glass at street level, doors that won't open for us
  const lobT = canvas(512, 128, (c, W, H) => { // a lit lobby seen through glass: ceiling strip, columns, a desk
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c8d4dc'); g.addColorStop(0.12, '#6a7880'); g.addColorStop(0.7, '#3a4248'); g.addColorStop(1, '#22282c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#e8f0f4'; c.fillRect(0, 6, W, 5);
    for (let x = 20; x < W; x += 64) { c.fillStyle = '#1a2024'; c.fillRect(x, 12, 9, H); c.fillStyle = '#56626a'; c.fillRect(x + 9, 12, 2, H); }
    c.fillStyle = '#14181a'; c.fillRect(200, 84, 110, 44); c.fillStyle = '#8a9aa2'; c.fillRect(200, 84, 110, 3);
    c.fillStyle = 'rgba(255,255,255,0.08)'; for (let x = 0; x < W; x += 32) c.fillRect(x, 0, 1, H);
  });
  lobT.wrapS = THREE.RepeatWrapping; lobT.repeat.set(Math.max(1, Math.round((tz1 - tz0 - 4) / 18)), 1);
  const lob = new THREE.Mesh(new THREE.PlaneGeometry(tz1 - tz0 - 4, 5), new THREE.MeshBasicMaterial({ map: lobT, color: new THREE.Color(1, 1, 1).multiplyScalar(0.62) })); lob.position.set(tx0 - 0.08, 2.6, (tz0 + tz1) / 2); lob.rotation.y = -Math.PI / 2; E.scene.add(lob);
  lamp(V3(tx0 - 3, 3, (tz0 + tz1) / 2), 0xd8e8f0, 30, 22);
  // the loading dock, round the north side on the cross street
  const dx = tx0 + 18, dz = tz0 - 0.1;
  const door = box(6, 4.4, 0.2, m.rust, dx, 2.2, dz - 0.05, { cast: true }); SP.dockDoor = V3(dx, 0, dz - 2.2);
  box(7, 0.14, 3, m.conc, dx, 0.07, dz - 1.5); // the dock apron
  sign('DOCK 2', dx, 5.2, dz - 0.2, Math.PI, { color: '#ffb040', sw: 2.4, li: 14, bg: '#201408', bright: 1.2 });
  const badge = box(0.25, 0.35, 0.08, new THREE.MeshBasicMaterial({ color: 0xff3020 }), dx + 3.6, 1.4, dz - 0.2); SP.reader = badge;
  SP.plaza = V3(x0 + 6, 0, (z0 + z1) / 2); SP.htFront = V3(tx0 - 6, 0, (tz0 + tz1) / 2);
  // planters and benches on the plaza to hide behind
  for (const [px, pz] of [[x0 + 4, z0 + 12], [x0 + 4, z1 - 12], [x0 + 8, (z0 + z1) / 2 - 8], [x0 + 8, (z0 + z1) / 2 + 8]]) solid(px - 1.6, pz - 1.6, px + 1.6, pz + 1.6, 0, 0.9, m.concDark, { cam: false });
  // security cameras on poles watching the plaza (dressing)
}
function buildAlley() {
  const m = mats();
  // the drain: a grate in the alley floor, near the dead end
  const dx = -35.5, dz = -2416; SP.drain = V3(dx, 0, dz);
  const gr = box(1.4, 0.05, 1.4, m.steel, dx, 0.03, dz); gr.receiveShadow = true;
  for (let k = -0.6; k <= 0.6; k += 0.2) box(1.3, 0.06, 0.05, m.dark, dx, 0.06, dz + k);
  solid(-38.5, CITY.z1 - 6, -32.5, CITY.z1, 0, 30, m.concDark); // the dead end
  // bins, a fire escape, wet cardboard
  for (const [x, z] of [[-37.4, -2420], [-33.8, -2426]]) { const b = box(1.1, 1.3, 1.6, M.dark, x, 0.65, z, { cast: true }); const bb = addBox(x, z, 0.55, 0.8); bb.top = 1.3; }
  for (let y = 4; y < 14; y += 3.5) { box(1.2, 0.08, 4, m.steel, -37.9, y, -2424); box(0.05, 1, 4, m.steel, -37.3, y + 0.5, -2424); }
  sign('NO PARKING', -32.6, 2.4, -2422, -Math.PI / 2, { color: '#ff3a3a', sw: 1.4, w: 256, h: 64, bg: '#202020', bright: 0.8, li: 0, lamp: false });
  lamp(V3(-35.5, 5, -2428), 0xff7ab8, 8, 12); lamp(V3(-35.5, 4, -2410), 0x80a0ff, 5, 10);
  sign('ROSALIND\'S', -32.7, 4.8, -2430, -Math.PI / 2, { color: '#ff7ab8', sw: 3, li: 10 });
  SP.alleyMouth = V3(-35.5, 0, -2437);
}
// stalls under the train at the market street
function buildMarket() {
  const m = mats(); SP.stalls = [];
  const canvasM = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide });
  for (const [x, z, yaw, txt, col] of [[-5.2, -2586, -Math.PI / 2, 'NOODLES', '#ff8a3a'], [-5.2, -2575, -Math.PI / 2, 'COFFEE · TEA', '#ffd040'], [-5.2, -2564, -Math.PI / 2, 'PHONES · FIX', '#40e0ff'], [2.2, -2584, Math.PI / 2, 'DUMPLINGS', '#ff4a6a']]) {
    const f = V3(Math.sin(yaw), 0, Math.cos(yaw));
    box(1.0, 1.05, 3.6, m.wood, x, 0.52, z, { yaw: 0, cast: true }); const bx = addBox(x, z, 0.5, 1.8); bx.top = 1.05;
    box(2.8, 0.06, 4.2, canvasM([0x6a2a2a, 0x2a4a5a, 0x5a5a2a, 0x3a2a4a][SP.stalls.length]), x - f.x * 0.6, 2.7, z, { cast: true });
    for (const s of [-1.9, 1.9]) box(0.07, 2.7, 0.07, m.steel, x + f.x * 0.6, 1.35, z + s);
    sign(txt, x + f.x * 0.55, 2.45, z, yaw, { color: col, sw: 2.6, li: 14, ld: 10 });
    const pot = prop('pot_enamel_01', 1); pot.position.set(x, 1.05, z + 0.6); E.scene.add(pot);
    for (const s of [-1, 0, 1]) { const st = prop('folding_wooden_stool', 1); st.position.set(x + f.x * 1.3, 0.12, z + s * 1.1); E.scene.add(st); }
    SP.stalls.push({ p: V3(x + f.x * 1.6, 0, z), yaw, name: txt });
  }
  // steam off the noodle pot
  const steam = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false })); steam.position.set(-5.2, 2.2, -2585.4); E.scene.add(steam); OUT.steam = steam;
}
// Teo's street: a low walk-up, a buzzer panel, a door with Company tape on the flat's window
function buildFerrerFront() {
  const m = mats();
  const fx = -83.2, fz = -2560; SP.ferrerDoor = V3(fx + 1.4, 0, fz);
  box(0.2, 3.2, 2.2, M.dark, fx - 0.05, 1.6, fz, { cast: true });
  box(0.4, 0.3, 3.4, m.conc, fx + 0.3, 0.15, fz);
  sign('14', fx + 0.12, 3.7, fz, Math.PI / 2, { color: '#ffe8c0', sw: 0.8, w: 128, h: 96, bg: '#202020', bright: 0.9, li: 6, ld: 6 });
  const panel = canvas(128, 256, (c, W, H) => { c.fillStyle = '#9a9690'; c.fillRect(0, 0, W, H); c.font = 'bold 13px Arial'; ['1A  OSEI', '1B  FERRER', '2A  KOWALCZYK', '2B  —', '3A  NAKASHIMA', '3B  DIAZ', '4A  —', '4B  HOLM'].forEach((t, i) => { c.fillStyle = '#e8e4d8'; c.fillRect(10, 14 + i * 29, 108, 22); c.fillStyle = '#2a2a2a'; c.fillText(t, 16, 30 + i * 29); c.fillStyle = '#5a5650'; c.beginPath(); c.arc(108, 25 + i * 29, 5, 0, 7); c.fill(); }); });
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.6), new THREE.MeshStandardMaterial({ map: panel, roughness: 0.6 })); pm.position.set(fx + 0.06, 1.45, fz + 1.4); pm.rotation.y = Math.PI / 2; E.scene.add(pm);
  // the flat's front window, taped, dark
  const tape = canvas(256, 128, (c, W, H) => { c.fillStyle = '#0a0c10'; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); for (const a of [-0.35, 0.3]) { c.rotate(a); c.fillStyle = '#e8c020'; c.fillRect(-160, -9, 320, 18); c.fillStyle = '#1a1a1a'; c.font = 'bold 11px Arial'; c.fillText('H-T PROPERTY · DO NOT ENTER · H-T PROPERTY', -150, 4); c.rotate(-a); } c.restore(); });
  const tw = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: tape, roughness: 0.3 })); tw.position.set(fx + 0.05, 1.8, fz - 4.5); tw.rotation.y = Math.PI / 2; E.scene.add(tw);
  lamp(V3(fx + 1.6, 3.2, fz), 0xffb070, 10, 10);
  SP.buzzer = V3(fx + 0.8, 0, fz + 1.4);
}

// ======================================================================
// Interiors: the Ferrer flat, the archive under the tower, and a room somewhere for Okafor.
// ======================================================================
function room(x0, z0, x1, z1, h, wallM, floorM, o = {}) {
  box(x1 - x0, 0.1, z1 - z0, floorM, (x0 + x1) / 2, -0.05, (z0 + z1) / 2);
  box(x1 - x0, 0.1, z1 - z0, o.ceil || M.plasterDark, (x0 + x1) / 2, h + 0.05, (z0 + z1) / 2);
}
function wall(x0, z0, x1, z1, h, mat, o = {}) { const t = 0.2; const hx = Math.abs(x1 - x0) < 0.01; return solid(hx ? x0 - t / 2 : Math.min(x0, x1), hx ? Math.min(z0, z1) : z0 - t / 2, hx ? x0 + t / 2 : Math.max(x0, x1), hx ? Math.max(z0, z1) : z0 + t / 2, 0, h, mat, o); }
// a wall along x or z with gaps: gaps are [from, to] along its length
function wallG(x0, z0, x1, z1, h, mat, gaps = [], o = {}) {
  const hx = Math.abs(x1 - x0) < 0.01; const a0 = hx ? Math.min(z0, z1) : Math.min(x0, x1), a1 = hx ? Math.max(z0, z1) : Math.max(x0, x1);
  let a = a0; for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > a) hx ? wall(x0, a, x0, g0, h, mat, o) : wall(a, z0, g0, z0, h, mat, o); if (o.lintel !== false) { const L = g1 - g0; hx ? box(0.2, h - 2.2, L, mat, x0, (h + 2.2) / 2, (g0 + g1) / 2) : box(L, h - 2.2, 0.2, mat, (g0 + g1) / 2, (h + 2.2) / 2, z0); } a = g1; }
  if (a < a1) hx ? wall(x0, a, x0, a1, h, mat, o) : wall(a, z0, a1, z0, h, mat, o);
}
export const FL = {};
function buildFlat() {
  const m = mats(), X = FLAT.x, Z = FLAT.z, H = 2.7;
  // plan (x east, z south): hall at the door, living room and kitchen open, Teo's room, her room, a bathroom
  room(X - 6, Z - 8, X + 6, Z + 4, H, m.plaster, m.floor);
  wallG(X - 6, Z - 8, X - 6, Z + 4, H, m.plaster, [[Z - 2.6, Z - 0.6]]); wall(X + 6, Z - 8, X + 6, Z + 4, H, m.plaster);
  wallG(X - 6, Z + 4, X + 6, Z + 4, H, m.plaster, [[X + 3.6, X + 4.6]]); // the front door, south-east
  wall(X - 6, Z - 8, X + 6, Z - 8, H, m.plaster);
  wall(X - 1, Z - 8, X - 1, Z - 3, H, m.plaster); // Teo's room (north-west) | her room (north-east)
  wallG(X - 6, Z - 3, X + 6, Z - 3, H, m.plaster, [[X - 3.2, X - 2.3], [X + 2.2, X + 3.1]]); // the bedrooms' doors
  // the living-room window on the west wall: a sill, blinds, the neon outside coming through them
  box(0.2, 1.0, 2, m.plaster, X - 6, 0.5, Z - 1.6); { const b = addBox(X - 6, Z - 1.6, 0.1, 1); b.top = H; }
  const blinds = canvas(128, 128, (c, W) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, W); for (let y = 0; y < W; y += 8) { c.fillStyle = '#ff7ab8'; c.globalAlpha = 0.5; c.fillRect(0, y, W, 4); } });
  const bw = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshBasicMaterial({ map: blinds, color: 0xffffff })); bw.position.set(X - 5.92, 1.6, Z - 1.6); bw.rotation.y = Math.PI / 2; E.scene.add(bw);
  lamp(V3(X - 5.2, 1.7, Z - 1.6), 0xff6ab0, 5, 8, 'inside'); lamp(V3(X + 4.1, 2.2, Z + 3.4), 0xffb070, 3, 6, 'inside');
  // living room: a sofa, a low table, a lamp that doesn't work, boxes the Company left
  solid(X - 5.5, Z + 0.2, X - 3.4, Z + 3.6, 0, 0.45, m.cloth, { cam: false });
  box(0.4, 0.6, 3.4, m.cloth, X - 5.5, 0.75, Z + 1.9); FL.sofa = V3(X - 4.3, 0, Z + 1.4);
  solid(X - 2.6, Z + 1.2, X - 1.2, Z + 2.6, 0, 0.42, m.wood, { cam: false });
  FL.boxes = [];
  for (const [x, z, y] of [[X + 0.6, Z + 2.8, 0], [X + 1.3, Z + 2.9, 0], [X + 0.9, Z + 2.8, 0.5], [X + 4.8, Z - 0.6, 0]]) { const b = box(0.7, 0.5, 0.5, m.card, x, y + 0.25, z, { cast: true }); FL.boxes.push(b); }
  COLLIDERS.push({ x: X + 1.0, z: Z + 2.85, r: 0.7 });
  // the kitchen along the east wall: counter, cupboard, fridge
  solid(X + 5.3, Z - 2.8, X + 6, Z + 0.8, 0, 0.92, m.wood, { cam: false });
  box(0.6, 0.7, 3.6, m.wood, X + 5.7, 1.9, Z - 1.0); FL.cupboard = V3(X + 4.9, 0, Z - 1.6);
  const fr = solid(X + 5.2, Z + 1.0, X + 6, Z + 1.8, 0, 1.9, new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.4 }), { cam: false }); FL.fridge = V3(X + 4.7, 0, Z + 1.4);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshStandardMaterial({ color: 0xc8b8a0 })); photo.position.set(X + 5.19, 1.4, Z + 1.4); photo.rotation.y = -Math.PI / 2; E.scene.add(photo);
  // Teo's room: a bed, drawings on the wall
  solid(X - 5.9, Z - 7.9, X - 4.2, Z - 5.8, 0, 0.5, m.cloth, { cam: false }); FL.teoWall = V3(X - 3.2, 0, Z - 6.8);
  for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), M.paperM); d.position.set(X - 4 + i * 0.4, 1.4 + (i % 2) * 0.3, Z - 7.89); E.scene.add(d); }
  // her room: a desk with its drawers out, a bed stripped
  solid(X + 3.6, Z - 7.9, X + 5.9, Z - 6.4, 0, 0.5, m.cloth, { cam: false });
  solid(X + 0.2, Z - 7.9, X + 1.8, Z - 7.2, 0, 0.76, m.wood, { cam: false }); FL.desk = V3(X + 1.0, 0, Z - 6.6);
  for (const [x, y] of [[X + 0.5, 0.2], [X + 1.4, 0.2], [X + 0.7, 0.05]]) { const d = box(0.45, 0.14, 0.4, m.wood, x, y, Z - 6.8, { cast: true }); d.rotation.y = rand(-0.4, 0.4); }
  for (let i = 0; i < 10; i++) { const p = box(0.21, 0.004, 0.29, M.paperM, X + rand(-0.5, 2.5), 0.01, Z - rand(4, 7)); p.rotation.y = rand(0, 3); }
  FL.door = V3(X + 4.1, 0, Z + 3.2); FL.spawn = V3(X + 4.1, 0, Z + 2.6);
}
export const AR = {};
function buildArchive() {
  const m = mats(), X = ARC.x, Z = ARC.z;
  const wallM = triMat(A.tex.concrete_slab_wall_d, 1 / 5, 0x8a8a86), floorM = triMat(A.tex.concrete_slab_wall_d, 1 / 3, 0x5a5a58);
  // dock bay: x 0..20, z 0..-16 (h 6)
  room(X, Z - 16, X + 20, Z, 6, wallM, floorM);
  wall(X, Z - 16, X, Z, 6, wallM); wall(X + 20, Z - 16, X + 20, Z, 6, wallM); wall(X, Z, X + 20, Z, 6, wallM);
  wallG(X, Z - 16, X + 20, Z - 16, 6, wallM, [[X + 8.5, X + 11.5]]);
  for (const [x, z] of [[X + 3, Z - 4], [X + 4.6, Z - 4.2], [X + 3.4, Z - 6], [X + 16, Z - 10], [X + 16.2, Z - 12]]) { const p = prop('wooden_crate_01', 1.4); p.position.set(x, 0, z); E.scene.add(p); COLLIDERS.push({ x, z, r: 0.8 }); }
  solid(X + 12, Z - 6, X + 15, Z - 3, 0, 1.5, M.dark); // a forklift, near enough
  AR.dockIn = V3(X + 10, 0, Z - 1.5);
  const roll = box(6, 4.4, 0.2, m.rust, X + 10, 2.2, Z - 0.15);
  lamp(V3(X + 10, 5.5, Z - 8), 0xe0e8f0, 16, 18, 'inside');
  // a desk with a screen: the dock guard
  solid(X + 1, Z - 14, X + 3.4, Z - 13.2, 0, 0.8, m.wood, { cam: false }); AR.dockDesk = V3(X + 2.2, 0, Z - 12.6);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x80c0ff).multiplyScalar(0.8) })); scr.position.set(X + 2.2, 1.1, Z - 13.55); E.scene.add(scr);
  // corridor north: x 8..12, z -16..-46 (h 3.2), a security office off it to the east
  room(X + 8, Z - 46, X + 12, Z - 16, 3.2, wallM, floorM);
  wall(X + 8, Z - 46, X + 8, Z - 16, 3.2, wallM);
  wallG(X + 12, Z - 46, X + 12, Z - 16, 3.2, wallM, [[Z - 30, Z - 28.6]]);
  room(X + 12, Z - 34, X + 20, Z - 24, 3.2, wallM, floorM); wall(X + 20, Z - 34, X + 20, Z - 24, 3.2, wallM); wall(X + 12, Z - 34, X + 20, Z - 34, 3.2, wallM); wall(X + 12, Z - 24, X + 20, Z - 24, 3.2, wallM);
  for (const z of [-20, -36, -44]) lamp(V3(X + 10, 3, Z + z), 0xe8f0f8, 9, 10, 'inside');
  lamp(V3(X + 16, 3, Z - 29), 0x80b0ff, 8, 9, 'inside');
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x70a8ff).multiplyScalar(0.7) })); s.position.set(X + 15 + i, 1.4, Z - 33.85); E.scene.add(s); }
  solid(X + 14, Z - 33.8, X + 18.5, Z - 33, 0, 0.8, m.wood, { cam: false }); AR.office = V3(X + 16, 0, Z - 31.5);
  // the records hall: x -10..30, z -46..-86 (h 7): long rows of shelving
  room(X - 10, Z - 86, X + 30, Z - 46, 7, wallM, floorM);
  wallG(X - 10, Z - 46, X + 30, Z - 46, 7, wallM, [[X + 8, X + 12]]);
  wallG(X - 10, Z - 86, X - 10, Z - 46, 7, wallM, [[Z - 70, Z - 66]]); // the west stairs door
  wall(X + 30, Z - 86, X + 30, Z - 46, 7, wallM);
  wallG(X - 10, Z - 86, X + 30, Z - 86, 7, wallM, [[X + 4.5, X + 6.5]]); // into room 14
  const shelfM = new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.5, roughness: 0.6 });
  const boxM = [new THREE.MeshStandardMaterial({ color: 0x9a8a6a, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x7a7058, roughness: 1 })];
  AR.aisles = [];
  for (let k = 0; k < 6; k++) {
    const z = Z - 52 - k * 5.6; const xa = X - 4, xb = X + 26;
    solid(xa, z - 0.6, xb, z + 0.6, 0, 5.2, shelfM, { cam: true });
    for (let y = 0.4; y < 5; y += 1.15) { box(xb - xa - 0.2, 0.05, 1.18, shelfM, (xa + xb) / 2, y - 0.05, z); for (const s of [-1, 1]) { const bm = new THREE.Mesh(new THREE.BoxGeometry(xb - xa - 0.6, 0.62, 0.42), boxM[(k + (s > 0 ? 1 : 0)) % 2]); bm.position.set((xa + xb) / 2, y + 0.31, z + s * 0.32); bm.receiveShadow = true; E.scene.add(bm); } }
    AR.aisles.push(z - 2.8);
  }
  for (let k = 0; k < 4; k++) for (const x of [X - 2, X + 12, X + 28]) lamp(V3(x, 6.4, Z - 49 - k * 11), 0xd8e0e8, 7, 12, 'inside');
  // room 14: cabinets, a terminal, the big screen on the north wall
  room(X - 2, Z - 98, X + 14, Z - 86, 3.4, wallM, floorM);
  wall(X - 2, Z - 98, X - 2, Z - 86, 3.4, wallM); wall(X + 14, Z - 98, X + 14, Z - 86, 3.4, wallM); wall(X - 2, Z - 98, X + 14, Z - 98, 3.4, wallM);
  const cab = new THREE.MeshStandardMaterial({ color: 0x5a6058, metalness: 0.5, roughness: 0.5 });
  AR.cabs = [];
  for (let i = 0; i < 8; i++) { const x = X - 1.2 + i * 0.9; solid(x - 0.42, Z - 97.9, x + 0.42, Z - 97.2, 0, 1.4, cab, { cam: false }); AR.cabs.push(V3(x, 0, Z - 96.6)); }
  for (let i = 0; i < 6; i++) { const z = Z - 95.5 + i * 1.3; solid(X + 13.3, z - 0.6, X + 13.95, z + 0.6, 0, 1.4, cab, { cam: false }); }
  AR.file = AR.cabs[5]; AR.cabLabel = sign('CS / EMB.', X - 1.2 + 5 * 0.9, 1.25, Z - 97.18, 0, { color: '#2a2a2a', sw: 0.5, w: 256, h: 64, bg: '#d8d4c8', bright: 0.8, lamp: false, li: 0 });
  solid(X + 5, Z - 92.5, X + 8.6, Z - 91.6, 0, 0.78, m.wood, { cam: false }); AR.desk = V3(X + 6.8, 0, Z - 90.8);
  const term = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.34), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x60ff90).multiplyScalar(0.6) })); term.position.set(X + 6.8, 1.12, Z - 92.0); term.rotation.x = -0.15; E.scene.add(term);
  AR.screenAt = V3(X + 9.5, 1.9, Z - 97.85);
  lamp(V3(X + 6, 3, Z - 92), 0xd8e0e8, 6, 9, 'inside'); AR.roomLamp = LAMPS[LAMPS.length - 1];
  AR.westDoor = V3(X - 9, 0, Z - 68); AR.hallIn = V3(X + 10, 0, Z - 48); AR.room = V3(X + 5.5, 0, Z - 88);
  for (const p of [[X + 30, Z - 60], [X + 30, Z - 76], [X + 10, Z - 30]]) lamp(V3(p[0] - 1, 4, p[1]), 0xff3020, 22, 18, 'inside', false); // alarm beacons, dark until needed
  AR.alarmLamps = LAMPS.slice(-3);
  // the east stairs: a door in the east wall of the corridor, where the trouble comes from
  AR.eastIn = V3(X + 10, 0, Z - 40);
}
// The screen in room 14 shows a second camera, pointed at a room somewhere else.
export const SCR = { rt: null, cam: null, on: false, mesh: null, t: 0 };
function buildStudio() {
  const m = mats(), X = STUDIO.x, Z = STUDIO.z;
  room(X - 4, Z - 4, X + 4, Z + 4, 3, m.plaster, m.floor, { ceil: m.plaster });
  for (const [a, b, c, d] of [[X - 4, Z - 4, X + 4, Z - 4], [X - 4, Z + 4, X + 4, Z + 4], [X - 4, Z - 4, X - 4, Z + 4], [X + 4, Z - 4, X + 4, Z + 4]]) wall(a, b, c, d, 3, m.plaster, { cam: false });
  box(1.8, 0.06, 0.9, m.wood, X, 0.76, Z - 0.6); box(0.06, 0.74, 0.8, m.dark, X - 0.8, 0.37, Z - 0.6); box(0.06, 0.74, 0.8, m.dark, X + 0.8, 0.37, Z - 0.6);
  // a window behind her: the city, out of focus
  const city = canvas(256, 128, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0a18'); g.addColorStop(1, '#2a1a30'); c.fillStyle = g; c.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { c.fillStyle = ['#ffd8a0', '#a0c8ff', '#ff80b0'][i % 3]; c.globalAlpha = Math.random() * 0.7; const s = 2 + Math.random() * 4; c.beginPath(); c.arc(Math.random() * W, H * 0.3 + Math.random() * H * 0.7, s, 0, 7); c.fill(); } });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: city })); win.position.set(X, 1.7, Z - 3.95); E.scene.add(win);
  const sh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.4), m.wood); sh.position.set(X + 2.8, 1.1, Z - 3.7); E.scene.add(sh);
  lamp(V3(X - 0.6, 1.4, Z - 0.2), 0xffd8b0, 7, 6, 'studio'); lamp(V3(X + 1.5, 2.6, Z + 2), 0xb0c8ff, 5, 8, 'studio');
  SP.okafor = V3(X, 0, Z - 1.55); SP.studioCam = V3(X + 0.15, 1.18, Z + 0.25);
  box(0.55, 0.08, 0.55, m.dark, X, 0.46, Z - 1.55); box(0.55, 0.7, 0.08, m.dark, X, 0.85, Z - 1.85); // her chair
  SCR.rt = new THREE.WebGLRenderTarget(512, 288, { colorSpace: THREE.SRGBColorSpace });
  SCR.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 30); SCR.cam.position.copy(SP.studioCam); SCR.cam.lookAt(X, 1.08, Z - 1.55);
  const scrM = new THREE.MeshBasicMaterial({ map: SCR.rt.texture, color: 0x101418, toneMapped: false });
  SCR.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), scrM); SCR.mesh.position.copy(AR.screenAt); E.scene.add(SCR.mesh);
  const bezel = box(3.4, 2.0, 0.08, M.dark, AR.screenAt.x, AR.screenAt.y, AR.screenAt.z - 0.06);
  SCR.lamp = lamp(V3(AR.screenAt.x, AR.screenAt.y, AR.screenAt.z + 1.5), 0x9ab8d8, 0, 8, 'inside');
}
export function screen(on) { SCR.on = on; SCR.mesh.material.color.set(on ? 0xffffff : 0x101418); SCR.lamp.i = on ? 7 : 0; }
// the studio camera renders into the screen a few times a second; the studio lights are lit only for that
function screenUpdate(dt) {
  if (!SCR.on || OUT.mode !== 'inside') return; SCR.t -= dt; if (SCR.t > 0) return; SCR.t = 1 / 20;
  const r = E.renderer, keep = r.getRenderTarget(), sub = OUT.sub, fogD = E.scene.fog.density;
  // borrow the pool for the studio's two lamps
  const st = LAMPS.filter(L => L.zone === 'studio'); const saved = POOL.slice(0, 2).map(l => [l.position.clone(), l.color.clone(), l.intensity, l.distance]);
  st.forEach((L, i) => { const l = POOL[i]; l.position.copy(L.p); l.color.copy(L.c); l.intensity = L.i; l.distance = L.d; });
  E.scene.fog.density = 0.002;
  const sau = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  r.setRenderTarget(SCR.rt); r.render(E.scene, SCR.cam); r.setRenderTarget(keep);
  r.shadowMap.autoUpdate = sau; E.scene.fog.density = fogD;
  saved.forEach(([p, c, i, d], k) => { const l = POOL[k]; l.position.copy(p); l.color.copy(c); l.intensity = i; l.distance = d; });
}

// inside a carriage: seats down both sides, poles, the city going past the windows
export const CR = {};
function buildCarriage() {
  const m = mats(), X = CAR.x, Z = CAR.z, W = 2.9, L = 18, H = 2.3;
  const shell = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.5, metalness: 0.2 });
  room(X - W / 2, Z - L / 2, X + W / 2, Z + L / 2, H, shell, triMat(A.tex.concrete_slab_wall_d, 1 / 2, 0x3a3c40), { ceil: shell });
  for (const s of [-1, 1]) { solid(X + s * W / 2 - (s > 0 ? 0 : 0.2), Z - L / 2, X + s * W / 2 + (s > 0 ? 0.2 : 0), Z + L / 2, 0, H, null, { cam: false }); box(0.1, 0.85, L, shell, X + s * (W / 2 + 0.05), 0.42, Z); box(0.1, 0.5, L, shell, X + s * (W / 2 + 0.05), H - 0.25, Z); }
  for (const z of [-1, 1]) wall(X - W / 2, Z + z * L / 2, X + W / 2, Z + z * L / 2, H, shell, { cam: false });
  const seat = new THREE.MeshStandardMaterial({ color: 0x2a4a3a, roughness: 0.8 });
  for (const s of [-1, 1]) for (const z of [-6, -2.6, 2.6, 6]) { solid(X + s * 1.15 - 0.3, Z + z - 1.4, X + s * 1.15 + 0.3, Z + z + 1.4, 0, 0.46, seat, { cam: false }); box(0.12, 0.6, 2.8, seat, X + s * 1.42, 0.76, Z + z); }
  for (const z of [-4.3, 0, 4.3]) box(0.05, H, 0.05, m.steel, X, H / 2, Z + z);
  // windows: a strip each side that the lights stream along
  CR.streak = canvas(512, 64, (c, w, h) => { c.fillStyle = '#05060a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { c.fillStyle = ['#ffd8a0', '#a0c8ff', '#ff80c0', '#80ffb0', '#ffffff'][i % 5]; c.globalAlpha = 0.25 + Math.random() * 0.6; c.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 90, 1 + Math.random() * 3); } });
  CR.streak.wrapS = THREE.RepeatWrapping; CR.streak.repeat.set(2, 1);
  const wm = new THREE.MeshBasicMaterial({ map: CR.streak, color: new THREE.Color(1, 1, 1).multiplyScalar(1.2) });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(L - 1, 0.95), wm); w.position.set(X + s * (W / 2 + 0.04), 1.32, Z); w.rotation.y = -s * Math.PI / 2; E.scene.add(w); }
  for (const z of [-7, -2, 3, 7.5]) lamp(V3(X, H - 0.15, Z + z), 0xe8f0f0, 5, 6, 'train');
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf0f4ff).multiplyScalar(1.1) }); box(0.25, 0.03, L - 1, strip, X, H - 0.02, Z);
  CR.seats = { jody: V3(X - 1.1, 0, Z - 2.0), teo: V3(X - 1.1, 0, Z - 3.1), rhodes: V3(X + 1.1, 0, Z - 2.6), stand: V3(X, 0, Z + 1) };
  CR.doorL = V3(X - W / 2 + 0.3, 0, Z + 4.3);
}
// a still of somebody's face, for a file photo
export function snapFace(a, w = 200, h = 250) {
  const cam = new THREE.PerspectiveCamera(20, w / h, 0.05, 20); const head = a.headPos();
  const f = a.forward(); cam.position.set(head.x + f.x * 1.6, head.y - 0.05, head.z + f.z * 1.6); cam.lookAt(head.x, head.y - 0.1, head.z);
  const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace }); const r = E.renderer, keep = r.getRenderTarget();
  const bg = E.scene.background, fog = E.scene.fog; E.scene.background = new THREE.Color(0x8a9298); E.scene.fog = null;
  const sau = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  r.setRenderTarget(rt); r.render(E.scene, cam); r.setRenderTarget(keep); E.scene.background = bg; E.scene.fog = fog; r.shadowMap.autoUpdate = sau;
  const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'); const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4; const g = px[s] * 0.3 + px[s + 1] * 0.59 + px[s + 2] * 0.11; img.data[d] = g * 1.02; img.data[d + 1] = g; img.data[d + 2] = g * 0.96; img.data[d + 3] = 255; }
  ctx.putImageData(img, 0, 0); return cv;
}

// ======================================================================
export function buildOutside() {
  if (OUT.built) return OUT; OUT.built = true;
  mats(); installHeight(); makePool(); buildRain();
  const before = new Set(E.scene.children);
  buildTunnel(); buildCity(); buildFlat(); buildArchive(); buildStudio(); buildCarriage();
  // merge the static boxes we just made (but not the ones the chapter moves)
  for (const o of [TN.grate, TN.lever]) o && (o.userData.keep = true);
  bake(E.scene, [BLOCK], new Set(E.scene.children.filter(o => !before.has(o))));
  E.world.blockers.push(...BLOCK);
  splitWorld(before);
  E.add(dt => { atmoUpdate(); poolUpdate(dt); rainUpdate(dt); trainUpdate(dt); walkersUpdate(dt); dripUpdate(dt); screenUpdate(dt); if (OUT.steam) OUT.steam.material.opacity = 0.05 + 0.03 * Math.sin(E.time * 2); if (OUT.sub === 'train' && CR.streak) CR.streak.offset.x += dt * (CR.speed ?? 0.6); });
  return OUT;
}
export { LAMPS, lamp, sign };
