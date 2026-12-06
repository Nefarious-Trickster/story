// CHAPTER IV: THE ROWS
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, turnTo, rideAlong, rideRoute, scene, chatter, cutIn, cutOut, Ally, waitNear, marker } from './sx.js';
import { MAP, height, addBox, BOXES, triMat, rng } from './world.js';
import { SPOTS, CAMP2, fire } from './places.js';
import { A } from './assets.js';
import { Shepherd } from './combat.js';
import { HORSES } from './horse.js';
import { BIKES } from './vehicles.js';
import { HERD } from './wildlife.js';
import { ROWS, route, removeWall, clearRect, wallAt, addMover, shiftRows, setBeacons, nearWalls, cellOf, cellKey } from './rows.js';
import { swarm, TICKERS } from './machines.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { notebook, logo } from './paper.js';

const CPS = ['plan', 'ride', 'rows1', 'night', 'rows2', 'nest', 'door', 'tunnel', 'out', 'home'];
let S, P, dime, mercy, mHorse, crew = {};
// the places this chapter uses, all on the west side of the Rows
const ENTRY = V3(-746, 0, -300);   // the Basin side of the fallen panel
const INSIDE = V3(-764, 0, -300);  // first cell inside
const YARD = { x0: -884, z0: 12, x1: -852, z1: 44, c: V3(-868, 0, 28) };   // where they sleep
const NEST = { x0: -980, z0: -100, x1: -916, z1: -36, c: V3(-948, 0, -68) }; // where the walkers park
const APRON = { x0: -1028, z0: -84, x1: -996, z1: -36, c: V3(-1014, 0, -60) };
const BAST = { x0: -1060, z0: -116, x1: -1028, z1: -20, top: 46 };          // the Company building set into the rim
const DOOR = V3(-1028, 0, -60);
const GUNS = { pruitt: ['Revolver_1'], cal: ['Shotgun_SawedOff', { scale: 0.85 }], mercy: ['SniperRifle_1', { scale: 0.7, rot: [0, Math.PI / 2, Math.PI / 2], pos: [0.12, 0.02, -0.02] }] };
let clockF = null;
function clock(to, dur) { if (clockF) E.remove(clockF); const a = SKY.tod; const rate = (to - a) / dur; clockF = E.add(dt => { SKY.tod += rate * dt; if ((rate > 0 && SKY.tod >= to) || (rate < 0 && SKY.tod <= to)) { SKY.tod = to; E.remove(clockF); clockF = null; } }); }
function stopClock() { if (clockF) { E.remove(clockF); clockF = null; } }
async function aside(fn) { const saved = [...P.interacts]; P.clearInteracts(); try { await fn(); } finally { P.clearInteracts(); P.interacts.push(...saved); } }
const inRect = (p, r, m = 0) => p.x > r.x0 - m && p.x < r.x1 + m && p.z > r.z0 - m && p.z < r.z1 + m;

export default async function chapter4(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp4 || 0;
  G.onPlayerDeath = onDeath;
  setup(cp);
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp4', i); unfollowAll(); if (LEAD) { LEAD.stop(); LEAD = null; } await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp4: 0 });
}
async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

// ======================================================================
// setup: cast, horses, and the west Rows made ready (the world is rebuilt fresh on every load)
function setup(cp) {
  mercy = CAST.mercy || npc('mercy', LOOK.mercy, 0, 0); mercy.root.visible = true; mercy.hold(null);
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'teo']) { if (!CAST[k]) npc(k, LOOK[k], 0, 0); CAST[k].root.visible = true; CAST[k].hold(null); }
  for (const k of ['ezra', 'gil', 'kett', 'ma']) if (CAST[k]) CAST[k].root.visible = false;
  const find = (n, o) => [...HORSES].find(h => h.name === n) || horse(o, 0, 0);
  mHorse = find('Pecos', { name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 });
  crew.pH = find('Ash', { name: 'Ash', coat: 'black', blanket: 0x2a2a3a });
  crew.cH = find('Penny', { name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a });
  crew.eH = find('Moth', { name: 'Moth', coat: 'dun', blanket: 0x4a5a3a });
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); if (h.name === 'horse' && h !== dime) { h.root.visible = false; h.setPos(MAP.camp.x - 60, MAP.camp.z - 60); } }
  BIKES.forEach(b => b.dispose && b.dispose()); [...HERD].forEach(s => s.dispose());
  CAMP2.g.visible = true; E.fireMul = 0.5;
  G.cover.length = 0;
  hitchAll();
  P.canShoot = true; P.draw(false);
  prepRows();
  if (cp >= CPS.indexOf('rows2') && cp <= CPS.indexOf('nest')) nestShepherds();
  if (cp >= CPS.indexOf('door') && cp <= CPS.indexOf('tunnel')) bayShepherds();
}
function hitchAll() { [dime, mHorse, crew.pH, crew.cH, crew.eH].forEach((h, i) => h.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z - 6 + i * 3, 1.7)); }
function seat(a, x, z, yaw) { a.setPos(x, z, yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = height(x, z) - 0.02; }
function seatLog(a, s, back = 0.32) { const b = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)); seat(a, s.x - b.x * back, s.z - b.z * back, s.yaw); }
// lumps of broken panel to sit on round the fire in the yard
const YS = [];
function rubbleSeats() {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 1, flatShading: true, map: A.tex.concrete_slab_wall_d });
  for (const [ang, r] of [[-0.9, 2.6], [0.5, 2.7], [2.1, 2.6], [2.9, 2.8], [-2.4, 2.7], [1.3, 2.9]]) {
    const x = YARD.c.x + Math.sin(ang) * r, z = YARD.c.z + Math.cos(ang) * r; const yaw = ang + Math.PI; // facing the fire
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.46, 0.6), m); g.position.set(x, height(x, z) + 0.2, z); g.rotation.y = yaw + 0.2; g.castShadow = g.receiveShadow = true; E.scene.add(g);
    YS.push({ x: x + Math.sin(yaw) * 0.05, z: z + Math.cos(yaw) * 0.05, yaw });
  }
}

// ---------- the west Rows ----------
let yardFire = null, decal = null;
function prepRows() {
  const w = wallAt(-756, ENTRY.z, false); if (w) removeWall(w); // the fallen panel
  clearRect(YARD.x0 + 1, YARD.z0 + 1, YARD.x1 - 1, YARD.z1 - 1);
  clearRect(NEST.x0 + 1, NEST.z0 + 1, NEST.x1 - 1, NEST.z1 - 1);
  clearRect(APRON.x0 - 1, APRON.z0 + 1, APRON.x1 - 1, APRON.z1 - 1);
  clearRect(BAST.x0 - 1, BAST.z0 - 1, BAST.x1 + 1, BAST.z1 + 1);
  for (let x = BAST.x0 + 8; x < BAST.x1; x += 16) for (let z = BAST.z0 + 8; z < BAST.z1; z += 16) ROWS.solid.add(cellKey(x, z));
  // the panel that came down, lying in the Basin grass
  const conc = triMat(A.tex.concrete_slab_wall_d, 1 / 9, 0x9a958c);
  for (const [dz, rx, ry] of [[-11, 0.12, 0.3], [12, -0.08, -0.25]]) { const s = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 7), conc); s.position.set(ENTRY.x + 6, height(ENTRY.x + 6, ENTRY.z + dz) + 0.6, ENTRY.z + dz); s.rotation.set(rx, ry, 0.05); s.castShadow = s.receiveShadow = true; E.scene.add(s); addBox(s.position.x, s.position.z, 7, 3.5, ry).top = 1.6; }
  buildBastion(); buildNest();
  yardFire = fire(YARD.c.x, YARD.c.z, false); yardFire.position.y = -60; // put out until they camp
  rubbleSeats();
}

// ---------- the Company building in the rim ----------
const BUILD = { doorM: null, door: null, doorBox: null, keyCv: null, keyTex: null, lights: [], strips: [] };
function canvasTex(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'); draw(ctx, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { t, cv, ctx }; }
function buildBastion() {
  const y0 = height(DOOR.x + 6, DOOR.z); BUILD.y0 = y0;
  const conc = triMat(A.tex.concrete_slab_wall_d, 1 / 9, 0x9a958c);
  const hid = new THREE.MeshBasicMaterial({ visible: false });
  const W = BAST.x1 - BAST.x0, D = BAST.z1 - BAST.z0, H = BAST.top;
  const shell = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [hid, conc, conc, conc, conc, conc]);
  shell.position.set((BAST.x0 + BAST.x1) / 2, y0 + H / 2 - 0.5, (BAST.z0 + BAST.z1) / 2); shell.castShadow = shell.receiveShadow = true; E.scene.add(shell);
  // east face, with the door hole (z -64..-56, 10 m tall)
  for (const [z0, z1, ya, yb] of [[BAST.z0, -64, 0, H], [-56, BAST.z1, 0, H], [-64, -56, 10, H]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, yb - ya, z1 - z0), conc); m.position.set(BAST.x1 - 0.5, y0 + (ya + yb) / 2 - 0.5, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; E.scene.add(m);
  }
  // stencils over the door and a hazard frame
  const sign = canvasTex(512, 128, (c, w, h) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(232,226,210,0.85)'; c.font = 'bold 68px Arial'; c.fillText('SERVICE  4', 70, 92); });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshStandardMaterial({ map: sign.t, transparent: true, roughness: 1 })); sm.rotation.y = Math.PI / 2; sm.position.set(BAST.x1 + 0.03, y0 + 12.6, -60); E.scene.add(sm);
  const haz = canvasTex(64, 512, (c, w, h) => { for (let y = -64; y < h + 64; y += 40) { c.fillStyle = '#d0a020'; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 40); c.lineTo(w, y + 60); c.lineTo(0, y + 20); c.fill(); } c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, w, h); });
  for (const z of [-64.6, -55.4]) { const hm = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 10.4), new THREE.MeshStandardMaterial({ map: haz.t, roughness: 0.8 })); hm.rotation.y = Math.PI / 2; hm.position.set(BAST.x1 + 0.02, y0 + 4.7, z); E.scene.add(hm); }
  // the door: a steel slab with the mark on it, slides up into the wall
  const mark = canvasTex(512, 640, (c, w, h) => {
    c.fillStyle = '#5a5e62'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '30,28,26' : '120,80,50'},${Math.random() * 0.08})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    for (let x = 64; x < w; x += 128) { c.fillStyle = 'rgba(20,20,20,0.35)'; c.fillRect(x, 0, 3, h); }
    c.fillStyle = 'rgba(215,210,196,0.9)'; c.beginPath(); c.arc(w / 2, h * 0.42, 150, 0, 7); c.fill();
    c.save(); c.globalAlpha = 0.95; logo(c, w / 2, h * 0.42, 120, 14); c.restore();
    c.fillStyle = 'rgba(215,210,196,0.85)'; c.font = 'bold 34px Arial'; c.fillText('HALVORSEN-TEAGUE', 96, h * 0.78);
    c.font = '22px Arial'; c.fillText('NO ENTRY  —  AUTHORIZED STAFF', 104, h * 0.84);
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6a6e72, metalness: 0.7, roughness: 0.45 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.5, 10, 8), [new THREE.MeshStandardMaterial({ map: mark.t, metalness: 0.5, roughness: 0.55 }), steel, steel, steel, steel, steel]);
  door.position.set(BAST.x1 - 0.3, y0 + 4.5, -60); door.castShadow = true; E.scene.add(door); BUILD.door = door;
  BUILD.doorBox = addBox(BAST.x1 - 0.3, -60, 0.4, 4); BUILD.doorBox.top = 10; BUILD.doorBox.cam = true;
  // keypad, with a little screen that shows what's typed
  const kp = canvasTex(128, 96, () => {}); BUILD.keyCv = kp.ctx; BUILD.keyTex = kp.t; keypad('', 0);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.34), [new THREE.MeshStandardMaterial({ map: kp.t, emissive: 0xffffff, emissiveMap: kp.t, emissiveIntensity: 0.6 }), steel, steel, steel, steel, steel]);
  pad.position.set(BAST.x1 + 0.08, y0 + 1.45, -54.6); E.scene.add(pad); BUILD.pad = pad;
  // inside: a service tunnel, 10 m wide and tall, that turns south to a bay
  const inM = new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: 0.95, side: THREE.DoubleSide, map: A.tex.concrete_slab_wall_d });
  const floorM = new THREE.MeshStandardMaterial({ color: 0x5a5852, roughness: 1, map: A.tex.concrete_slab_wall_d });
  const segs = [[-1028, -55, -1055, -55], [-1028, -65, -1045, -65], [-1055, -55, -1055, -96], [-1045, -65, -1045, -96], [-1058, -96, -1055, -96], [-1045, -96, -1032, -96], [-1058, -96, -1058, -114], [-1058, -114, -1032, -114], [-1032, -114, -1032, -96]];
  for (const [ax, az, bx, bz] of segs) { const L = Math.hypot(bx - ax, bz - az); const m = new THREE.Mesh(new THREE.PlaneGeometry(L, 10), inM); m.position.set((ax + bx) / 2, y0 + 5, (az + bz) / 2); m.rotation.y = Math.atan2(bz - az, bx - ax) * -1; m.receiveShadow = true; E.scene.add(m); }
  for (const [x0, z0, x1, z1] of [[-1055, -65, -1028, -55], [-1055, -96, -1045, -65], [-1058, -114, -1032, -96]]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), floorM); f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, y0 + 0.04, (z0 + z1) / 2); f.receiveShadow = true; E.scene.add(f);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), inM); c.rotation.x = Math.PI / 2; c.position.set((x0 + x1) / 2, y0 + 10, (z0 + z1) / 2); E.scene.add(c);
  }
  // strip lights along the walls at head height (this is the strip in Teo's drawing), dark until the door opens
  const stripM = new THREE.MeshBasicMaterial({ color: 0x1a1c1c }); BUILD.stripM = stripM;
  for (const [ax, az, bx, bz, nx, nz] of [[-1029, -55.1, -1054, -55.1, 0, -1], [-1029, -64.9, -1045, -64.9, 0, 1], [-1054.9, -56, -1054.9, -95, 1, 0], [-1045.1, -66, -1045.1, -95, -1, 0]]) {
    const L = Math.hypot(bx - ax, bz - az); const s = new THREE.Mesh(new THREE.BoxGeometry(nx ? 0.08 : L, 0.12, nx ? L : 0.08), stripM); s.position.set((ax + bx) / 2 + nx * 0.05, y0 + 2.2, (az + bz) / 2 + nz * 0.05); E.scene.add(s);
  }
  for (const [x, z] of [[-1040, -60], [-1048, -104]]) { const l = new THREE.PointLight(0xdfe8e0, 0, 26, 1.6); l.position.set(x, y0 + 8, z); E.scene.add(l); BUILD.lights.push(l); }
  // stencils inside
  const st = canvasTex(512, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(200,190,160,0.75)'; c.font = 'bold 54px Arial'; c.fillText('BAY 4   →', 40, 84); });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshStandardMaterial({ map: st.t, transparent: true, roughness: 1 })); sp.position.set(-1044, y0 + 4.2, -55.15); sp.rotation.y = Math.PI; E.scene.add(sp);
  const lg = canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); logo(c, 128, 128, 96, 10); });
  const lp = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ map: lg.t, transparent: true, roughness: 1, opacity: 0.8 })); lp.position.set(-1054.9, y0 + 5, -80); lp.rotation.y = Math.PI / 2; E.scene.add(lp);
  // solid parts of the building, for walking and for the camera
  for (const [x0, z0, x1, z1] of [[-1060, -55, -1028, -20], [-1045, -96, -1028, -65], [-1060, -96, -1055, -55], [-1032, -116, -1028, -96], [-1060, -116, -1028, -114], [-1060, -116, -1058, -96]]) {
    const b = addBox((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); b.top = H; b.cam = true;
  }
}
function keypad(txt, state) {
  const c = BUILD.keyCv; c.fillStyle = '#101412'; c.fillRect(0, 0, 128, 96);
  c.fillStyle = state < 0 ? '#ff4030' : state > 0 ? '#50ff80' : '#e0a040'; c.fillRect(8, 8, 112, 30);
  c.fillStyle = '#101412'; c.font = 'bold 26px monospace'; c.fillText(txt, 14, 32);
  c.fillStyle = '#3a403c'; for (let i = 0; i < 12; i++) c.fillRect(14 + (i % 4) * 26, 46 + Math.floor(i / 4) * 16, 20, 12);
  BUILD.keyTex.needsUpdate = true;
}

// ---------- the walkers' yard: slabs to hide behind ----------
const SLABS = [];
function buildNest() {
  const conc = triMat(A.tex.concrete_slab_wall_d, 1 / 9, 0x8a857c); const r = rng(404);
  const spots = [[-968, -88, 0], [-958, -76, 1.57], [-944, -90, 0.3], [-930, -80, 1.4], [-966, -60, 1.5], [-950, -56, 0.1], [-936, -64, 1.7], [-926, -48, 0.2], [-958, -44, 1.2], [-942, -40, 0], [-972, -46, 0.4], [-924, -94, 1.1]];
  for (const [x, z, yaw] of spots) {
    const h = 2.6 + r() * 1.2, L = 4 + r() * 2.5; const m = new THREE.Mesh(new THREE.BoxGeometry(L, h, 0.9), conc);
    m.position.set(x, height(x, z) + h / 2 - 0.2, z); m.rotation.set(0, yaw, (r() - 0.5) * 0.06); m.castShadow = m.receiveShadow = true; E.scene.add(m);
    const b = addBox(x, z, 0.5, L / 2, yaw + Math.PI / 2); b.top = h; SLABS.push(b);
  }
  // charging posts the walkers stand over
  const postM = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: 0.6, roughness: 0.5 });
  for (const [x, z] of [[-962, -70], [-936, -56], [-944, -84]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3, 8), postM); p.position.set(x, height(x, z) + 1.5, z); p.castShadow = true; E.scene.add(p); }
}
let nestSh = [], baySh = [];
function nestShepherds() {
  if (nestSh.length) return;
  nestSh = [new Shepherd(-962, -66, 0.4), new Shepherd(-934, -52, -1.8), new Shepherd(-946, -86, 1.2)];
  nestSh[0].patrol = [V3(-966, 0, -50), V3(-966, 0, -92), V3(-950, 0, -70)];
  nestSh[1].patrol = [V3(-922, 0, -88), V3(-930, 0, -44), V3(-944, 0, -48)];
  nestSh[2].patrol = null; // stands over its post and looks around
}
function bayShepherds() {
  if (baySh.length) return;
  baySh = [new Shepherd(-1052, -106, 0), new Shepherd(-1038, -106, 0)];
  baySh.forEach(s => { s.lensMat.color.set(0x220806); s.sleep = true; s.spot.intensity = 0; s.cone.visible = false; });
}
function wake(sh) { sh.sleep = false; sh.spot.intensity = 300; sh.cone.visible = true; }
function disposeShepherds(list) { list.forEach(s => s.dispose()); list.length = 0; }

// ======================================================================
// on foot in the Rows: Pruitt leads, the others walk the player's own path
const TR = { pts: [], base: 0, f: null };
function trailReset(behind = 10) {
  TR.pts = []; TR.base = 0; const b = P.a.forward().multiplyScalar(-1);
  for (let d = behind; d >= 0; d -= 0.8) TR.pts.push(P.a.pos.clone().addScaledVector(b, d));
  if (!TR.f) TR.f = E.add(() => { const p = P.a.pos, l = TR.pts[TR.pts.length - 1]; if (Math.hypot(p.x - l.x, p.z - l.z) > 0.8) { TR.pts.push(p.clone()); if (TR.pts.length > 900) { TR.pts.shift(); TR.base++; } } });
}
const FOL = new Map();
function follow(a, back) {
  unfollow(a); a.walking = false;
  let k = TR.base, bd = 1e9; TR.pts.forEach((p, i) => { const d = a.dist(p); if (d < bd) { bd = d; k = TR.base + i; } });
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || a.walking) return;
    if (!TR.pts.length) return; const last = TR.base + TR.pts.length - 1; if (k < TR.base) k = TR.base; if (k > last) k = last;
    const tgt = TR.pts[k - TR.base]; const d = a.dist(tgt);
    const left = (last - k) * 0.8 + d;
    if (left <= back) { a.face(P.a.pos, 4, dt); const cr = P.crouch ? 'Crouch_Idle_Loop' : 'Idle_Loop'; a.playLower(cr, { fade: 0.3 }); a.playUpper(cr, { fade: 0.3 }); return; }
    if (d < 0.6 && k < last) { k++; return; }
    const spd = left > back + 10 ? 5.0 : left > back + 3 ? 3.2 : P.crouch ? 1.4 : 1.5;
    const anim = P.crouch && spd < 4 ? 'Crouch_Fwd_Loop' : spd > 4 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop';
    const ts = anim === 'Sprint_Loop' ? spd / 3.6 : anim === 'Jog_Fwd_Loop' ? spd / 2.7 : anim === 'Walk_Loop' ? spd / 1.05 : 1;
    a.face(tgt, 8, dt); a.playLower(anim, { speed: ts }); a.playUpper(anim, { speed: ts });
    const fw = a.forward(); const st = Math.min(d, (anim === 'Crouch_Fwd_Loop' ? Math.min(spd, 1.6) : spd) * dt);
    a.pos.x += fw.x * st; a.pos.z += fw.z * st; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z);
  });
  FOL.set(a, f);
}
function unfollow(a) { const f = FOL.get(a); if (f) { E.remove(f); FOL.delete(a); } }
function unfollowAll() { for (const a of [...FOL.keys()]) unfollow(a); }
function party(keys = ['mercy', 'teo', 'cal']) { keys.forEach((k, i) => follow(CAST[k], 2.6 + i * 2.2)); }
// the leader walks waypoints, and waits if the player falls behind
function lead(a, pts, o = {}) {
  let i = 0; a.walking = false;
  const ctl = { pause: false, waiting: false, done: false, set(p) { pts = p; i = 0; ctl.done = false; }, stop() { E.remove(f); } };
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || ctl.pause || a.walking) return;
    const t = pts[i];
    if (!t) { if (!ctl.done) { ctl.done = true; a.play('Idle_Loop', { fade: 0.3 }); } a.face(P.a.pos, 4, dt); return; }
    const tv = V3(t[0], 0, t[1]); const pd = a.dist(P.a.pos);
    const behind = V3(P.a.pos.x - a.pos.x, 0, P.a.pos.z - a.pos.z).dot(V3(tv.x - a.pos.x, 0, tv.z - a.pos.z)) < 0;
    if ((pd > (o.wait ?? 16) && behind) || (ctl.waiting && pd > 8 && behind)) { ctl.waiting = true; a.face(P.a.pos, 5, dt); a.playLower('Idle_Loop', { fade: 0.3 }); a.playUpper('Idle_Loop', { fade: 0.3 }); return; }
    ctl.waiting = false;
    const d = a.dist(tv); if (d < 0.8) { i++; return; }
    const s = o.speed ?? 3.0; const an = P.crouch && o.sneak ? 'Crouch_Fwd_Loop' : s > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop'; const ts = an === 'Jog_Fwd_Loop' ? s / 2.7 : an === 'Walk_Loop' ? s / 1.05 : 1;
    a.face(tv, 7, dt); a.playLower(an, { speed: ts }); a.playUpper(an, { speed: ts });
    const fw = a.forward(); const st = Math.min(d, (an === 'Crouch_Fwd_Loop' ? 1.5 : s) * dt); a.pos.x += fw.x * st; a.pos.z += fw.z * st; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z);
  });
  return ctl;
}
// a stretch of maze: Pruitt leads, things happen at distances walked (so detours don't break them)
let LEAD = null;
async function trek(dest, o = {}) {
  const pr = CAST.pruitt;
  let pts = route(pr.pos, dest) || [[dest.x, dest.z]];
  LEAD = lead(pr, pts, o);
  const setVia = () => { const p = route(P.a.pos, dest); window.__via = p ? p.slice(0, -1) : null; };
  setVia(); window.__goal = dest;
  C.obj(o.obj || 'Follow Pruitt');
  let odo = 0, last = P.a.pos.clone(); const evs = [...(o.events || [])].sort((a, b) => a.at - b.at); let busy = false;
  const ctx = { reroute() { const np = route(pr.pos, dest); if (np) LEAD.set(np); setVia(); }, dest };
  const tick = E.add(() => {
    const p = P.a.pos; odo += Math.min(2, Math.hypot(p.x - last.x, p.z - last.z)); last.copy(p);
    if (!busy && evs.length && odo >= evs[0].at && E.camMode === 'follow') { const ev = evs.shift(); busy = true; Promise.resolve(ev.fn(ctx)).finally(() => { busy = false; }); }
  });
  await E.until(() => Math.hypot(P.a.pos.x - dest.x, P.a.pos.z - dest.z) < (o.r ?? 10) && !busy);
  E.remove(tick); LEAD.stop(); LEAD = null; window.__via = null; window.__goal = null; C.obj(null);
  for (const ev of evs) if (ev.must) await ev.fn(ctx); // anything that has to happen even if they ran past it
}
// a point some distance ahead of the player along the current route to dest
function ahead(dest, dist) {
  const pts = route(P.a.pos, dest); if (!pts) return null;
  let p = V3(P.a.pos.x, 0, P.a.pos.z), left = dist;
  for (const q of pts) { const v = V3(q[0], 0, q[1]); const d = p.distanceTo(v); if (d >= left) return p.addScaledVector(v.sub(p).normalize(), left); left -= d; p = v; }
  return p;
}
// Tickers: the party stops and fights, then walks on
async function tickers(groups, o = {}) {
  const ts = []; for (const [p, n] of groups) if (p) ts.push(...swarm(n, p.x, p.z, { alert: o.alert }));
  if (!ts.length) return;
  let more = !o.then;
  if (o.then) E.wait(o.then.t).then(() => { for (const [p, n] of o.then.g) if (p) ts.push(...swarm(n, p.x, p.z, { alert: true })); more = true; });
  await E.until(() => ts.some(t => t.alert) || !ts.some(t => t.alive));
  const fighters = ['pruitt', 'mercy', 'cal'].map(k => { const a = CAST[k]; unfollow(a); a.walking = false; a.hold(...GUNS[k]); return new Ally(a, { acc: k === 'mercy' ? 0.6 : 0.45, dmg: 40 }); });
  if (LEAD) LEAD.pause = true;
  unfollow(CAST.teo); CAST.teo.play('Crouch_Idle_Loop', { fade: 0.2 });
  AU.setMood('combat'); P.draw(true);
  await E.until(() => more && !ts.some(t => t.alive));
  fighters.forEach(f => f.stop()); AU.setMood(o.mood || 'rows');
  await E.wait(1.2);
  ['pruitt', 'mercy', 'cal'].forEach(k => CAST[k].hold(null));
  party(); if (LEAD) LEAD.pause = false;
  ts.forEach(t => { TICKERS.delete(t); });
}
// the wall that slides across in the daytime: block the route a little way ahead and make them go round
function blockAhead(dest, minAhead = 24, maxAhead = 80) {
  const pts = route(P.a.pos, dest); if (!pts) return null;
  // walk the corner list into cells, then try edges in range until one leaves a way round
  const cells = []; let p = [P.a.pos.x, P.a.pos.z];
  for (const q of pts) { const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 16)); for (let s = 1; s <= n; s++) cells.push([p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n]); p = q; }
  let acc = 0, prev = [P.a.pos.x, P.a.pos.z];
  for (let m = 0; m < cells.length - 1; m++) {
    acc += Math.hypot(cells[m][0] - prev[0], cells[m][1] - prev[1]); prev = cells[m];
    if (acc < minAhead) continue; if (acc > maxAhead) break;
    const [ai, aj] = cellOf(cells[m][0], cells[m][1]), [bi, bj] = cellOf(cells[m + 1][0], cells[m + 1][1]);
    if (Math.abs(ai - bi) + Math.abs(aj - bj) !== 1) continue;
    const O = ROWS.O, Cc = ROWS.CELL; let x, z, alongX;
    if (ai !== bi) { x = O + Math.max(ai, bi) * Cc; z = O + (aj + 0.5) * Cc; alongX = false; } else { x = O + (ai + 0.5) * Cc; z = O + Math.max(aj, bj) * Cc; alongX = true; }
    if (Math.max(Math.abs(x), Math.abs(z)) < MAP.inner + 20) continue;
    for (const s of [1, -1]) {
      const fx = alongX ? x + s * Cc : x, fz = alongX ? z : z + s * Cc;
      const ew = wallAt(fx, fz, alongX); if (!ew || ew.mover || ew.gone) continue; // a real wall next door slides over
      const w = addMover(fx, fz, alongX, x, z, 0); w.mover.goal = 1; w.mover.dur = 9;
      const alt = route(P.a.pos, dest);
      if (alt) return w;
      w.mover.goal = 0; w.mover.t = 0; // would wall them in: undo
    }
  }
  return null;
}
async function talk(a, lines) {
  await cutIn();
  const seated = /Sitting/.test(a.layers?.L?.name || ''); if (!seated) a.play('Idle_Loop', { fade: 0.25 }); // stop work and stand up to talk
  a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  const key = Object.keys(CAST).find(k => CAST[k] === a && k !== 'jody');
  await scene(lines.map(l => typeof l === 'function' ? l : [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
function stand(a, x, z, look, anim = 'Idle_Loop') { a.setPos(x, z); a.faceNow(look); a.play(anim, { fade: 0.1 }); a.walking = false; }

// ======================================================================
const SECTIONS = {
  // ---------------- River Bend, morning: Pruitt's idea ----------------
  async plan(first) {
    const c = MAP.camp2; const pr = CAST.pruitt, cal = CAST.cal, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo;
    SKY.tod = 8.1; AU.setMood('none'); stopClock();
    const fc = V3(c.x, 0, c.z);
    stand(pr, c.x - 0.4, c.z - 3.1, fc); stand(mercy, c.x + 2.7, c.z - 1.6, fc, 'Idle_FoldArms_Loop'); stand(het, c.x + 2.9, c.z + 1.5, fc, 'Idle_FoldArms_Loop');
    stand(cal, c.x - 3.0, c.z - 1.2, fc); stand(lou, c.x - 2.4, c.z + 2.4, fc);
    seatLog(teo, SPOTS.c2Seats[1]); P.a.setPos(c.x + 0.9, c.z + 3.2, Math.PI); P.a.faceNow(fc); P.draw(false);
    await cutIn();
    await C.card('CHAPTER IV', 'The Rows', '', 3.2);
    C.shot({ from: V3(c.x + 16, height(c.x + 16, c.z - 14) + 5, c.z - 14), to: V3(c.x + 12, height(c.x + 12, c.z - 10) + 3.4, c.z - 10), look: V3(c.x, 1, c.z), dur: 9, fov: 44 });
    await C.fade(0, 2.2); AU.setMood('camp');
    await E.wait(4);
    await scene([
      ['pruitt', 'Okay. So. Everybody look at this a second.', { to: 'mercy', shot: 'two', cam: { dist: 5 } }],
      ['cal', 'It\'s the kid\'s drawing.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'It\'s Teo\'s drawing, yeah.', { to: 'cal', shot: 'close' }],
    ]);
    await notebook([0], [
      [0, ['pruitt', 'See the light? Along the wall here. It\'s low. Like, head height.']],
      [0, ['mercy', 'So?']],
      [0, ['pruitt', 'So the lights in the Rows are up top. This is inside something. Company building.']],
    ]);
    await scene([
      ['mercy', 'There\'s no buildings in the Rows.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'There\'s one or two. West side, out by the rim.', { to: 'mercy' }],
      ['hettie', 'How do you know that?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'I been around, Het.', { to: 'hettie', shot: 'ots' }],
    ]);
    await notebook([2], [
      [2, ['pruitt', 'And this one\'s the Company mark. He drew it about thirty times.']],
      [2, ['teo', 'Thirty-one.']],
      [2, ['pruitt', 'Thirty-one.']],
    ]);
    await scene([
      ['pruitt', 'Kid\'s been somewhere. Somewhere with Company walls. And I think it\'s in there.', { to: 'hettie', shot: 'close' }],
      ['hettie', 'In the Rows.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Yeah.', { to: 'hettie', shot: 'keep', dur: 1.2 }],
      ['hettie', 'No. Abel, no. He\'s thirteen.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'He\'s the one who\'s been there. I can\'t take the drawing and leave the kid, he\'s gotta tell us what\'s what.', { to: 'hettie', shot: 'ots' }],
      ['teo', 'I don\'t know what\'s what. I just drew it.', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 } }],
      ['hettie', 'See?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Two days. In, find it, out. Me, Mercy, Marsh, Cal, the kid.', { to: 'hettie', shot: 'two', cam: { dist: 4.5 } }],
      ['cal', 'Me?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'You.', { to: 'cal', shot: 'keep', dur: 1.2 }],
      ['cal', 'Yeah. Okay.', { to: 'pruitt', shot: 'close' }],
      ['mercy', 'And if it\'s nothing?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Then it\'s nothing and we went for a walk.', { to: 'mercy' }],
      ['hettie', 'I\'m not sewing anybody back together. I\'m saying it now.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Okay.', { to: 'hettie', shot: 'keep', dur: 1.2 }],
      ['hettie', 'I will. But I\'m saying it.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Lou, you ride out with us and bring the horses back. Tomorrow night you come out again and light a fire on the flat so we can find you.', { to: 'lou', shot: 'close' }],
      ['lou', 'Tomorrow night.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Tomorrow night. Okay. Get your stuff.', { to: 'lou', shot: 'two', cam: { dist: 5 } }],
    ]);
    // scatter to their jobs
    stand(pr, SPOTS.c2Hitch.x - 2, SPOTS.c2Hitch.z + 1, crew.pH.pos);
    stand(mercy, SPOTS.c2Tents[1].x + 1.6, SPOTS.c2Tents[1].z + 2.4, SPOTS.c2Tents[1], 'PickUp_Table');
    het.setPos(SPOTS.c2Wagon.x + 2, SPOTS.c2Wagon.z - 1.6, 0); het.play('PickUp_Table');
    lou.setPos(c.x + 1.6, c.z + 1.4); lou.faceNow(fc); lou.play('Farm_Harvest');
    stand(cal, crew.eH.pos.x - 3.2, crew.eH.pos.z + 0.6, crew.eH.pos);
    seatLog(teo, SPOTS.c2Seats[2]);
    await cutOut();
    C.hint('Get ready. Talk to the others before you go.', 5);
    let ready = false;
    const add = (pos, label, fn, cond) => P.addInteract({ pos, r: 2.6, label, once: true, cond, fn: () => aside(fn) });
    add(het.pos, 'Talk to Hettie', hettiePrep);
    add(lou.pos, 'Talk to Lou', louPrep);
    add(mercy.pos, 'Talk to Mercy', mercyPrep);
    add(cal.pos, 'Talk to Cal', calPrep);
    add(teo.pos, 'Talk to Teo', teoPrep);
    add(dime.pos, 'Brush Dime', brushDime);
    P.addInteract({ pos: pr.pos, r: 2.8, label: 'Tell Pruitt you\'re ready', once: true, fn: () => { ready = true; } });
    await E.until(() => ready);
    P.clearInteracts();
  },

  // ---------------- across the Basin to the fallen panel ----------------
  async ride(first) {
    const c = MAP.camp2; const pr = CAST.pruitt, cal = CAST.cal, lou = CAST.lou, teo = CAST.teo;
    if (first) SKY.tod = 9.0;
    await cutIn(); await C.fade(1, 0.6);
    const ex = V3(c.x - 8, 0, c.z - 10);
    const calH = S.flags.calMoth ? crew.eH : crew.cH, louH = S.flags.calMoth ? crew.cH : crew.eH;
    dime.setPos(ex.x, ex.z, -2.2); P.mounted || P.mount(dime);
    mHorse.setPos(ex.x + 3, ex.z + 2, -2.2); mHorse.rider || mHorse.mount(mercy); mHorse.carry(teo);
    crew.pH.setPos(ex.x - 1, ex.z - 3, -2.2); crew.pH.rider || crew.pH.mount(pr);
    calH.setPos(ex.x + 2, ex.z + 5, -2.2); calH.rider || calH.mount(cal);
    louH.setPos(ex.x - 2, ex.z + 6, -2.2); louH.rider || louH.mount(lou);
    CAST.hettie.setPos(c.x + 4, c.z - 6); CAST.hettie.faceNow(dime.pos); CAST.hettie.play('Idle_FoldArms_Loop');
    AU.setMood('ride'); clock(10.2, 260);
    await C.fade(0, 1);
    await cutOut();
    C.obj('Ride west with the crew');
    const legs = [[-260, 20], [-470, -150], [-640, -260], [ENTRY.x + 22, ENTRY.z]];
    const stops = [rideAlong(mHorse, P, 1, 3), rideAlong(crew.pH, P, -1, 3.5), rideAlong(calH, P, -2, 8), rideAlong(louH, P, 2, 9)];
    let li = 0, rm = marker(V3(legs[0][0], 0, legs[0][1]));
    const tick = E.add(() => { const p = dime.pos; const L = legs[li]; if (Math.hypot(p.x - L[0], p.z - L[1]) < 26 && li < legs.length - 1) { li++; rm(); rm = marker(V3(legs[li][0], 0, legs[li][1])); } });
    window.__via = legs.slice(0, -1).map(v => v.slice());
    const talks = [
      [['teo', 'How far is it?'], ['jody', 'Bit.'], ['teo', 'How far\'s a bit?'], ['mercy', 'Hour.'], ['teo', 'That\'s more than a bit.']],
      [['lou', 'Abel. If you\'re not back tomorrow night, what do I do?'], ['pruitt', 'Come back the next night.'], ['lou', 'And if you\'re not back then?'], ['pruitt', 'Then, I don\'t know. Go tell Het.'], ['lou', 'Okay.']],
      [['cal', 'You ever been all the way out to the rim? Like touched it?'], ['pruitt', 'Once or twice.'], ['cal', 'What\'s it like?'], ['pruitt', 'It\'s a wall, Cal. It\'s a real big wall.']],
      S.flags.calMoth ? [['cal', 'She\'s doing good. Moth. She keeps up.'], ['jody', 'Yeah, she\'s good.']] : [['lou', 'Penny keeps biting Moth.'], ['cal', 'She does that.']],
    ];
    let ti = 0; const tt = E.add(() => { if (ti < talks.length && !C._talking && li >= ti) { C._talking = true; chatter(talks[ti++]).then(() => C._talking = false); } });
    await waitNear(V3(ENTRY.x + 22, 0, ENTRY.z), 16);
    E.remove(tick); E.remove(tt); rm(); C.obj(null); window.__via = null;
    await E.until(() => !C._talking);
    stops.forEach(s => s());
    // the fallen panel
    await cutIn();
    P.autoRide = () => ({ speed: 0, turn: 0 }); await E.until(() => dime.speed < 0.6); P.autoRide = null;
    stopClock(); SKY.tod = Math.max(SKY.tod, 10.2);
    const hx = ENTRY.x + 16, hz = ENTRY.z;
    for (const h of [dime, mHorse, crew.pH, calH]) { if (h.rider) h.dismount(); h.carry(null); }
    if (P.mounted) P.dismount();
    dime.setPos(hx + 2, hz + 3, -1.57); mHorse.setPos(hx + 3, hz - 1, -1.57); crew.pH.setPos(hx + 5, hz + 6, -1.57); calH.setPos(hx + 6, hz - 4, -1.57); louH.setPos(hx + 7, hz + 1, -1.57);
    stand(pr, hx - 6, hz + 0.6, INSIDE); stand(mercy, hx - 4.6, hz - 1.6, INSIDE); stand(cal, hx - 3.4, hz + 2.2, INSIDE); stand(teo, hx - 4, hz + 0.4, INSIDE);
    P.a.setPos(hx - 3, hz - 0.6, -Math.PI / 2);
    C.shot({ from: V3(ENTRY.x - 10, height(ENTRY.x - 10, ENTRY.z - 8) + 2.2, ENTRY.z - 8), to: V3(ENTRY.x - 9, height(ENTRY.x - 9, ENTRY.z - 6) + 5, ENTRY.z - 6), look: V3(hx - 4, 2, hz), dur: 7, fov: 46 });
    await E.wait(3);
    await scene([
      ['teo', 'Oh.', { to: 'mercy', shot: 'close', cam: { dist: 1.6 }, dur: 1.4 }],
      ['teo', 'They\'re really big.', { to: 'mercy' }],
      ['mercy', 'Yeah.', { to: 'teo', shot: 'close' }],
      ['pruitt', 'Okay. From here we walk.', { to: 'jody', shot: 'two', cam: { dist: 4.4 } }],
      ['lou', 'Tomorrow night. Fire on the flat.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Tomorrow night.', { to: 'lou', shot: 'ots' }],
    ]);
    if (S.flags.dimeBrushed) {
      C.shot({ from: () => dime.pos.clone().add(V3(-2.4, 1.6, 2)), look: () => dime.pos.clone().add(V3(0, 1.5, 0)), dur: 3, fov: 36 });
      P.a.setPos(dime.pos.x - 1.2, dime.pos.z + 0.4); P.a.faceNow(dime.pos); P.a.once('Interact', { upperOnly: true });
      await scene([['jody', 'Back tomorrow.', { shot: 'keep' }]]);
    }
    // Lou takes the horses home
    louH.rider || louH.mount(lou);
    const back = [[-640, -250], [-300, 0], [c.x, c.z]];
    rideRoute(louH, back, { speed: 5 });
    const tails = [dime, mHorse, crew.pH, calH].map((h, i) => rideAlong(h, louH, i % 2 ? 1 : -1, 3 + i * 2.5));
    setTimeout(() => { tails.forEach(s => s()); }, 60000);
    await E.wait(2);
    await cutOut();
  },

  // ---------------- day one ----------------
  async rows1(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal;
    if (first) { SKY.tod = 10.3; }
    [P.a, pr, mercy, cal, teo].forEach(a => a.root.visible = true);
    for (const h of HORSES) h.stopDriver = true; await E.wait(0.1); for (const h of HORSES) { h.stopDriver = false; if (h.rider) h.dismount(); h.speed = 0; }
    hitchAll(); CAST.lou.setPos(MAP.camp2.x + 2, MAP.camp2.z + 2);
    P.a.setPos(INSIDE.x + 6, INSIDE.z, -Math.PI / 2);
    pr.setPos(INSIDE.x - 2, INSIDE.z + 0.5, -Math.PI / 2); mercy.setPos(INSIDE.x + 9, INSIDE.z - 1); cal.setPos(INSIDE.x + 12, INSIDE.z + 1); teo.setPos(INSIDE.x + 10.5, INSIDE.z + 0.2);
    trailReset(14); party();
    AU.setMood('rows'); clock(18.6, 520);
    C.hint('Stay with Pruitt. The Rows all look the same.', 5);
    let decalAt = null;
    await trek(YARD.c, {
      r: 12,
      events: [
        { at: 30, fn: () => chatter([['teo', 'What are the lights on top for?'], ['pruitt', 'So they can see where the walls are, I guess.'], ['teo', 'Who\'s they?'], ['pruitt', 'The Company, Teo.']]) },
        { at: 95, fn: () => chatter([['cal', 'Is it always this quiet?'], ['mercy', 'In the day, yeah.'], ['cal', 'What about at night?'], ['mercy', 'Cal.'], ['cal', 'I\'m just asking.']]) },
        { at: 150, fn: async ctx => {
          const w = blockAhead(ctx.dest, 22, 90); if (!w) return;
          AU.grind(true, 0.8); E.shake = 0.25;
          await cutIn();
          const mid = w.mover.to.clone(); const from = P.a.pos.clone().lerp(mid, 0.4); from.y = height(from.x, from.z) + 2.2;
          C.shot({ from, look: mid.clone().setY(height(mid.x, mid.z) + 8), dur: 6, fov: 50 });
          await E.wait(4.2); AU.grind(false);
          await scene([
            ['cal', 'Was that the bell? I didn\'t hear a bell.', { to: 'pruitt', shot: 'close' }],
            ['pruitt', 'No bell.', { to: 'cal', shot: 'close' }],
            ['mercy', 'So why\'s it moving?', { to: 'pruitt', shot: 'close' }],
            ['pruitt', 'They do that sometimes. Not a lot. Okay, we go round.', { to: 'mercy' }],
          ]);
          await cutOut(); ctx.reroute();
        } },
        { at: 240, fn: () => chatter([['teo', 'Wait. Wait, that\'s—'], ['jody', 'What?'], ['teo', 'No. Never mind. It looked like something.']]) },
        { at: 300, fn: async ctx => {
          chatter([['teo', 'What\'s that noise?'], ['pruitt', 'Everybody stop.']]);
          const a = ahead(ctx.dest, 34); await tickers([[a, 5]]);
          await chatter([['cal', 'What were those?'], ['pruitt', 'Tickers. They\'re Company too. Old ones.'], ['cal', 'Are there more?'], ['pruitt', 'Usually, yeah.'], ['mercy', 'Great.']]);
          ctx.reroute();
        } },
        { at: 400, must: true, fn: async ctx => { decalAt = await logoWall(ctx.dest); } },
      ],
    });
    // the yard, at dusk
    await cutIn(); stopClock(); SKY.tod = Math.max(SKY.tod, 18.6);
    unfollowAll();
    C.shot({ from: V3(YARD.c.x + 10, height(YARD.c.x, YARD.c.z) + 9, YARD.c.z - 12), look: YARD.c.clone().setY(1), dur: 6, fov: 50 });
    await scene([
      ['pruitt', 'Here. We stop here. The yards don\'t move.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'You sure?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Pretty sure.', { to: 'mercy', shot: 'keep' }],
    ]);
  },

  // ---------------- night in the yard ----------------
  async night(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal; const fc = YARD.c;
    if (!first) await C.fade(1, 0.8); else await cutIn();
    SKY.tod = 20.4; E.fireMul = 1; yardFire.position.set(fc.x, height(fc.x, fc.z), fc.z);
    AU.setMood('camp');
    seatLog(mercy, YS[1], 0.1); seatLog(cal, YS[3], 0.1); seatLog(teo, YS[4], 0.1);
    seat(pr, fc.x + 9, fc.z + 11, -2.4); pr.root.position.y = height(fc.x + 9, fc.z + 11) - 0.42; pr.root.visible = true; // on the ground, back to the wall
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.3), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.9 })); book.position.set(fc.x + 8.6, height(fc.x, fc.z) + 0.5, fc.z + 10.6); book.rotation.y = -2.4; E.scene.add(book);
    P.a.setPos(fc.x + 1, fc.z - 2.6, 0); P.a.faceNow(fc); P.draw(false);
    C.shot({ from: V3(fc.x - 6, height(fc.x, fc.z) + 2.6, fc.z - 7), look: fc.clone().setY(height(fc.x, fc.z) + 0.8), dur: 6, fov: 46 });
    await C.fade(0, 1.6);
    await E.wait(2.5);
    await cutOut();
    C.hint('Night. Pruitt\'s sitting by himself with his book.', 5);
    let sleep = false;
    const add = (pos, label, fn) => P.addInteract({ pos, r: 2.4, label, once: true, fn: () => aside(fn) });
    add(mercy.pos, 'Sit with Mercy', mercyNight);
    add(cal.pos, 'Talk to Cal and Teo', calTeoNight);
    add(pr.pos, 'Watch Pruitt', watchPruitt);
    P.addInteract({ pos: V3(fc.x + 1, 0, fc.z - 1.8), r: 2.2, label: 'Sit by the fire and sleep', once: true, fn: () => { sleep = true; } });
    await E.until(() => sleep);
    P.clearInteracts();
    // the bell
    await cutIn(); SKY.tod = 22.0;
    seatLog(P.a, YS[0], 0.1);
    C.shot({ from: V3(fc.x + 4, height(fc.x, fc.z) + 1.4, fc.z - 4), look: fc.clone().setY(height(fc.x, fc.z) + 1.2), dur: 5, fov: 44 });
    await E.wait(2); AU.bell(0.7); await E.wait(1.4);
    await scene([
      ['teo', 'Is that—', { to: 'mercy', shot: 'close', dur: 1.2 }],
      ['pruitt', 'That\'s the bell. Stay by the fire. Everybody stay put.', { who: 'Pruitt', shot: 'keep' }],
    ]);
    setBeacons(0xff3a20); AU.grind(true, 1); E.shake = 0.35;
    shiftRows(fc, 150, 16);
    C.shot({ from: V3(fc.x - 2, height(fc.x, fc.z) + 1.2, fc.z + 2), to: V3(fc.x - 2, height(fc.x, fc.z) + 2.4, fc.z + 2), look: V3(fc.x - 30, 34, fc.z + 22), dur: 8, fov: 56 });
    await E.wait(3);
    await scene([
      ['teo', 'Is it gonna squash us?', { to: 'mercy', shot: 'close' }],
      ['mercy', 'No. They don\'t move the yards.', { to: 'teo', shot: 'close' }],
      ['teo', 'Why?', { to: 'mercy' }],
      ['mercy', 'I don\'t know, Teo. They just don\'t.', { to: 'teo' }],
    ]);
    await E.until(() => !ROWS.moving, 30); AU.grind(false); setBeacons(0x3ad0e0);
    // something else comes with the dark
    await E.wait(1.2);
    await scene([['cal', 'You hear that?', { to: 'jody', shot: 'close' }]]);
    ['mercy', 'cal', 'teo', 'pruitt'].forEach(k => { CAST[k].play('Idle_Loop', { fade: 0.2 }); CAST[k].root.position.y = height(CAST[k].pos.x, CAST[k].pos.z); });
    P.a.play('Idle_Loop'); P.a.root.position.y = height(P.a.pos.x, P.a.pos.z);
    await cutOut(); P.draw(true);
    const r1 = route(fc, NEST.c), r2 = route(fc, INSIDE);
    const g1 = r1 ? V3(r1[Math.min(1, r1.length - 1)][0], 0, r1[Math.min(1, r1.length - 1)][1]) : V3(fc.x - 30, 0, fc.z);
    const g2 = r2 ? V3(r2[Math.min(1, r2.length - 1)][0], 0, r2[Math.min(1, r2.length - 1)][1]) : V3(fc.x + 30, 0, fc.z);
    trailReset(6);
    C.obj('Hold the yard');
    await tickers([[g1, 4], [g2, 4]], { alert: true, mood: 'camp', then: { t: 9, g: [[g1, 3]] } });
    C.obj(null); unfollowAll();
    await cutIn();
    stand(pr, fc.x + 2, fc.z - 2, fc); stand(cal, fc.x - 1.8, fc.z - 1.4, fc); stand(mercy, fc.x + 2.4, fc.z + 1.2, fc); stand(teo, fc.x - 1.2, fc.z + 2.2, fc, 'Crouch_Idle_Loop');
    P.a.setPos(fc.x + 0.6, fc.z - 2.8, 0); P.a.faceNow(fc);
    await scene([
      ['pruitt', 'Okay. Anybody get bit?', { to: 'cal', shot: 'two', cam: { dist: 4 } }],
      ['cal', 'Me. A little. It\'s fine.', { to: 'pruitt', shot: 'close' }],
      ['mercy', 'Let me see.', { to: 'cal', shot: 'close' }],
      ['cal', 'It\'s fine, Mercy.', { to: 'mercy' }],
      ['pruitt', 'Two on watch. Rest of you sleep.', { to: 'jody', shot: 'close' }],
    ]);
    await C.fade(1, 2.2);
    book.parent && E.scene.remove(book);
  },

  // ---------------- day two, to the walkers' yard ----------------
  async rows2(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal; const fc = YARD.c;
    await C.fade(1, 0.01);
    SKY.tod = 7.6; E.fireMul = 0.3; yardFire.position.set(fc.x, height(fc.x, fc.z), fc.z);
    if (!route(fc, NEST.c)) { shiftRows(fc, 150, 0.5); await E.until(() => !ROWS.moving, 5); } // if last night closed the way on, put it back (rare)
    nestShepherds();
    [P.a, pr, mercy, cal, teo].forEach(a => { a.root.visible = true; a.root.position.y = height(a.pos.x, a.pos.z); });
    const r = route(fc, NEST.c); const d0 = r ? V3(r[0][0], 0, r[0][1]) : V3(fc.x - 10, 0, fc.z);
    P.a.setPos(fc.x + 1, fc.z - 2); P.a.faceNow(d0); pr.setPos(fc.x - 1, fc.z - 3); mercy.setPos(fc.x + 2, fc.z + 1); cal.setPos(fc.x + 3, fc.z - 1); teo.setPos(fc.x + 1.5, fc.z + 2);
    P.draw(false); AU.setMood('rows'); clock(11.4, 420);
    await cutIn();
    C.shot({ from: V3(fc.x + 6, height(fc.x, fc.z) + 1.8, fc.z + 6), look: () => cal.headPos(), dur: 4, fov: 40 });
    await C.fade(0, 1.6);
    stand(cal, fc.x + 3, fc.z - 1, fc); cal.once('Consume', { upperOnly: true });
    await scene([
      ['cal', 'My arm\'s all purple.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'Told you.', { to: 'cal', shot: 'close' }],
      ['cal', 'You didn\'t tell me anything. You said let me see.', { to: 'mercy' }],
    ]);
    await cutOut();
    trailReset(8); party(); yardFire.position.y = -60;
    const edge = nestEdge(fc);
    await trek(edge, {
      r: 6,
      events: [
        { at: 40, fn: () => chatter([['teo', 'I think I dreamed about here.'], ['jody', 'Yeah?'], ['teo', 'There was a lady with a badge. On a string.'], ['jody', 'What\'d it say?'], ['teo', 'I couldn\'t read it. It was a dream.']]) },
        { at: 130, fn: () => chatter([['mercy', 'Marsh.'], ['jody', 'Yeah?'], ['mercy', 'Nothing. Your boot\'s untied.'], ['jody', 'It\'s been untied for a year.'], ['mercy', 'Okay, well, now I told you.']]) },
      ],
    });
  },

  // ---------------- the walkers' yard ----------------
  async nest(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal;
    nestShepherds(); unfollowAll(); stopClock(); if (SKY.tod < 10.5) SKY.tod = 10.5;
    const edge = nestEdge(YARD.c);
    const inward = V3(NEST.c.x - edge.x, 0, NEST.c.z - edge.z).normalize();
    // everyone at the edge, low
    await cutIn();
    const side = V3(-inward.z, 0, inward.x);
    P.a.setPos(edge.x - inward.x * 2, edge.z - inward.z * 2); P.a.faceNow(NEST.c); P.crouch = true;
    const put = (a, f, s) => { a.setPos(edge.x - inward.x * f + side.x * s, edge.z - inward.z * f + side.z * s); a.faceNow(NEST.c); a.play('Crouch_Idle_Loop', { fade: 0.1 }); a.walking = false; };
    put(pr, 1, 1.6); put(mercy, 3.2, -1.4); put(cal, 4.2, 1.2); put(teo, 4.6, -0.2);
    const near = nestSh.reduce((a, b) => (a.pos.distanceTo(edge) < b.pos.distanceTo(edge) ? a : b));
    C.shot({ from: () => pr.headPos().add(side.clone().multiplyScalar(0.8)).add(V3(0, 0.2, 0)), look: () => near.head(), dur: 6, fov: 34 });
    AU.setMood('tension');
    await E.wait(3.5);
    await scene([
      ['pruitt', 'Down. Get down.', { to: 'jody', shot: 'close' }],
      ['cal', 'Oh no. Oh, no no no.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Cal. Quiet.', { to: 'cal', shot: 'keep' }],
      ['mercy', 'Three.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'They park here. Charge up, or whatever they do.', { to: 'mercy', shot: 'close' }],
      ['jody', 'We go round?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'There\'s no round. Not after last night. It\'s through.', { to: 'jody', shot: 'close' }],
      ['pruitt', 'Low and slow. Stay behind the slabs. If one looks at you, don\'t run. Get behind something.', { to: 'jody' }],
    ]);
    await cutOut();
    C.hint('Stay crouched (C). Keep slabs between you and the lights. If one comes for you, break its line of sight.', 9);
    const exit = nestExit(edge);
    const rm = marker(exit, 0xe8b878);
    trailReset(6); party(['pruitt', 'mercy', 'teo', 'cal']);
    window.__goal = exit; const via = route(P.a.pos, exit); window.__via = via ? via.slice(0, -1) : null;
    C.obj('Get through the yard');
    const watch = stealth();
    await E.until(() => Math.hypot(P.a.pos.x - exit.x, P.a.pos.z - exit.z) < 5);
    rm(); watch(); window.__goal = null; window.__via = null; C.obj(null);
    AU.setMood('rows');
    await E.wait(1.5);
    await chatter([['cal', 'I think I\'m gonna throw up.'], ['mercy', 'Do it quiet.']]);
  },

  // ---------------- the door ----------------
  async door(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal;
    if (first) { SKY.tod = 11.2; const ex = nestExit(nestEdge(YARD.c)); P.a.setPos(ex.x, ex.z); pr.setPos(ex.x - 2, ex.z); mercy.setPos(ex.x + 2, ex.z); cal.setPos(ex.x + 3, ex.z + 2); teo.setPos(ex.x + 1, ex.z + 2); }
    bayShepherds(); disposeShepherds(nestSh);
    P.crouch = false; trailReset(8); party();
    AU.setMood('rows'); clock(12.2, 200);
    await trek(V3(APRON.c.x + 4, 0, APRON.c.z), { r: 9 });
    stopClock();
    await cutIn();
    const y0 = BUILD.y0;
    stand(P.a, -1012, -60, DOOR); stand(pr, -1016, -62.5, DOOR); stand(mercy, -1012, -64, DOOR); stand(cal, -1009, -58, DOOR); stand(teo, -1011, -61.5, DOOR);
    C.shot({ from: V3(-1004, y0 + 1.2, -66), to: V3(-1006, y0 + 2.4, -64), look: V3(-1028, y0 + 7, -60), dur: 8, fov: 48 });
    await E.wait(4);
    await scene([
      ['teo', 'That\'s mine.', { to: 'mercy', shot: 'close', cam: { dist: 1.6 } }],
      ['mercy', 'What?', { to: 'teo', shot: 'close' }],
      ['teo', 'The thing. My drawing.', { to: 'mercy' }],
    ]);
    await notebook([2], [[2, ['teo', 'See? It\'s the same.']]]);
    await scene([
      ['mercy', 'Abel.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Yeah. I see it.', { to: 'mercy', shot: 'close' }],
      async () => { walkTo(pr, -1027.2, -55.2, { face: V3(-1030, 0, -54.6) }); walkTo(cal, -1024, -57, { face: BUILD.pad.position }); await E.wait(2.4); },
      ['cal', 'It\'s got numbers. Like a— a lock thing.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Yeah. Let me try something.', { to: 'cal', shot: 'close' }],
    ]);
    // first go
    const padP = BUILD.pad.position;
    C.shot({ from: padP.clone().add(V3(1.1, 0.25, 0.4)), look: padP.clone(), dur: 6, fov: 30 });
    const type = async code => { for (let i = 1; i <= 4; i++) { keypad(code.slice(0, i).split('').join(' '), 0); AU.click(); pr.once('Interact', { upperOnly: true, speed: 2 }); await E.wait(0.42); } };
    await type('1234'); keypad('1 2 3 4', -1); AU.dry(); await E.wait(0.8);
    await scene([
      ['cal', 'Did you just do one two three four?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'People are lazy, Cal.', { to: 'cal', shot: 'close' }],
    ]);
    keypad('', 0);
    // second go: he doesn't look at the pad
    C.shot({ from: () => pr.headPos().add(V3(1.0, 0.05, -0.9)), look: () => pr.headPos(), dur: 3, fov: 30 });
    pr.lookAt(cal, 1);
    await type('0611'); keypad('0 6 1 1', 1); AU.mark();
    C.shot({ from: padP.clone().add(V3(1.1, 0.25, 0.4)), look: padP.clone(), dur: 2, fov: 30 });
    await E.wait(1.4);
    pr.lookAt(null, 0);
    await scene([
      ['mercy', 'What\'d you put?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'My birthday. Or the day I decided was my birthday.', { to: 'mercy', shot: 'close' }],
    ]);
    const opts = []; if (S.flags.sawDigits) opts.push('That\'s the number in your book.'); opts.push('Lucky.'); opts.push('(Say nothing)');
    const k = opts[await C.choice(null, opts, 10, opts.length - 1)];
    if (k.startsWith('That\'s')) {
      S.flags.askedCode = true;
      await scene([
        ['jody', 'That\'s the number in your book.', { to: 'pruitt', shot: 'ots' }],
        ['pruitt', 'Hm?', { to: 'jody', shot: 'close', dur: 1.2 }],
        ['jody', 'In the back. Of the ledger.', { to: 'pruitt' }],
        ['pruitt', 'Oh. Yeah, I write it all over. I\'m old, Marsh. I forget it.', { to: 'jody', shot: 'close' }],
        async () => { C.close(mercy, { at: P.a, dist: 1.7 }); mercy.lookAt(P.a, 1); await E.wait(2.2); },
      ]);
    } else if (k === 'Lucky.') {
      await scene([['jody', 'Lucky.', { to: 'pruitt', shot: 'ots' }], ['pruitt', 'Yeah, well. I\'m due.', { to: 'jody', shot: 'close' }]]);
    }
    // it opens
    AU.grind(true, 0.6); E.shake = 0.2;
    if (BUILD.doorBox) { BOXES.splice(BOXES.indexOf(BUILD.doorBox), 1); BUILD.doorBox = null; }
    C.shot({ from: V3(-1008, y0 + 1.4, -63), to: V3(-1010, y0 + 1.7, -62), look: V3(-1028, y0 + 4, -60), dur: 7, fov: 44 });
    const d0 = BUILD.door.position.y; let t = 0;
    await new Promise(res => { const f = E.add(dt => { t += dt / 5; BUILD.door.position.y = d0 + 9.6 * Math.min(1, t * t * (3 - 2 * t)); if (t >= 1) { E.remove(f); res(); } }); });
    AU.grind(false);
    await E.wait(0.6); tunnelLights(true);
    await E.wait(1.2);
    await scene([['cal', 'Oh, it\'s got lights.', { to: 'pruitt', shot: 'close' }], ['pruitt', 'Okay. Stay close.', { to: 'jody', shot: 'close' }]]);
    await cutOut();
  },

  // ---------------- inside ----------------
  async tunnel(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal;
    if (first) { SKY.tod = 12.4; BUILD.door.position.y = BUILD.y0 + 14.1; if (BUILD.doorBox) { BOXES.splice(BOXES.indexOf(BUILD.doorBox), 1); BUILD.doorBox = null; } tunnelLights(true); stand(P.a, -1012, -60, DOOR); stand(pr, -1016, -62.5, DOOR); stand(mercy, -1012, -64, DOOR); stand(cal, -1009, -58, DOOR); stand(teo, -1011, -61.5, DOOR); }
    bayShepherds();
    AU.setMood('tension');
    trailReset(8); party();
    const L = lead(pr, [[-1024, -60], [-1050, -60], [-1050, -86]], { speed: 1.6 });
    window.__via = [[-1036, -60], [-1050, -60]]; window.__goal = V3(-1050, 0, -84);
    C.obj('Go in');
    let said = false;
    const chat = E.add(() => { if (!said && P.a.pos.x < -1034) { said = true; chatter([['teo', 'I\'ve been here.'], ['mercy', 'Here here?'], ['teo', 'No. Somewhere like it. It smells the same.'], ['mercy', 'Smells like what?'], ['teo', 'Like a hospital.']]); } });
    await E.until(() => P.a.pos.x < -1044 && P.a.pos.z < -72);
    E.remove(chat); L.stop(); unfollowAll(); window.__via = null; window.__goal = null; C.obj(null);
    // the bay
    await cutIn();
    const y0 = BUILD.y0;
    stand(pr, -1050, -88, V3(-1045, 0, -106)); stand(P.a, -1048, -86, V3(-1045, 0, -106)); stand(mercy, -1052, -84, V3(-1045, 0, -106)); stand(cal, -1047, -83, V3(-1045, 0, -106)); stand(teo, -1050, -81, V3(-1045, 0, -106));
    C.shot({ from: V3(-1053, y0 + 1.7, -84), to: V3(-1052, y0 + 1.9, -86), look: V3(-1045, y0 + 5, -106), dur: 7, fov: 44 });
    await E.wait(3);
    await scene([['cal', 'Are those—', { to: 'pruitt', shot: 'close', dur: 1.2 }], ['pruitt', 'Back up. Slow.', { to: 'cal', shot: 'close' }]]);
    // they wake
    AU.scan(8); wake(baySh[0]); C.shot({ from: V3(-1049, y0 + 1.2, -92), look: () => baySh[0].head(), dur: 3, fov: 38 }); await E.wait(1.6);
    AU.scan(8); wake(baySh[1]); await E.wait(1.0);
    cal.hold(...GUNS.cal);
    await scene([['cal', 'I got it, I got it—', { to: 'pruitt', shot: 'close', dur: 1.1 }]]);
    cal.once('Pistol_Shoot', { upperOnly: true, fade: 0.05 }); AU.shot('shotgun', 3); E.shake = 0.2;
    baySh[0].target = cal; baySh[0].chase = true; baySh[0].chaseSpeed = 8; baySh[0].speed = 7; baySh[0].stopAt = 2.5;
    C.shot({ from: V3(-1053, y0 + 2.4, -80), look: () => cal.headPos(), dur: 3, fov: 50 });
    await E.until(() => cal.dist(baySh[0].pos) < 5.5, 4.5);
    baySh[0].chase = false; baySh[0].target = null; baySh[0].speed = 0;
    AU.stomp(2); AU.punch(); E.shake = 0.5; cal.hold(null);
    cal.play('Hit_Knockback', { loop: false, fade: 0.05 }); const kb = V3(cal.pos.x - baySh[0].pos.x, 0, cal.pos.z - baySh[0].pos.z).normalize();
    let kt = 0; await new Promise(res => { const f = E.add(dt => { kt += dt; cal.pos.addScaledVector(kb, dt * 5 * Math.max(0, 1 - kt)); E.world.collide(cal.pos, 0.3); if (kt > 1) { E.remove(f); res(); } }); });
    cal.play('LayToIdle', { loop: false, fade: 0.1, speed: 0 });
    await scene([['mercy', 'Cal!', { to: 'cal', shot: 'close' }]]);
    // Pruitt and Mercy get him up; the player covers them
    await C.fade(1, 0.4);
    stand(P.a, -1050, -66, V3(-1050, 0, -100));
    pr.setPos(-1046, -60); mercy.setPos(-1048, -59); cal.setPos(-1047, -58); teo.setPos(-1044, -59.5);
    cal.play('Zombie_Walk_Fwd_Loop');
    baySh.forEach(s => { s.pos.set(s.pos.x, s.pos.y, Math.min(s.pos.z, -96)); s.target = null; s.chase = false; s.speed = 0; });
    await C.fade(0, 0.3);
    await scene([['pruitt', 'Go! Out, go!', { who: 'Pruitt', shot: 'keep' }]]);
    await cutOut();
    await escape();
  },

  // ---------------- out ----------------
  async out(first) {
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal, lou = CAST.lou;
    disposeShepherds(baySh);
    if (first) { SKY.tod = 13.2; }
    await C.fade(1, 1.6);
    tunnelLights(false); stopClock();
    // Cal, on the ground, after
    let p = ESC.stop; if (!p) { const r = route(APRON.c, YARD.c); p = r && r.length > 2 ? V3(r[2][0], 0, r[2][1]) : APRON.c.clone(); }
    await cutIn();
    cal.setPos(p.x, p.z, 0); cal.play('LayToIdle', { loop: false, fade: 0, speed: 0 }); cal.root.position.y = height(p.x, p.z);
    stand(P.a, p.x + 0.9, p.z + 0.6, cal.pos, 'Crouch_Idle_Loop'); stand(mercy, p.x - 1, p.z + 1, cal.pos, 'Crouch_Idle_Loop'); stand(pr, p.x + 1.2, p.z - 2.2, cal.pos); stand(teo, p.x - 2.6, p.z - 1.4, cal.pos);
    SKY.tod = 13.4;
    C.shot({ from: V3(p.x + 2.4, height(p.x, p.z) + 1.5, p.z + 2.2), look: V3(p.x, height(p.x, p.z) + 0.4, p.z), dur: 6, fov: 40 });
    await C.fade(0, 1.2);
    await scene([
      ['cal', 'I\'m okay. I\'m— it\'s my leg. It\'s my leg.', { to: 'jody', shot: 'close', cam: { dist: 1.4 } }],
      ['mercy', 'Don\'t look at it.', { to: 'cal', shot: 'close' }],
      ['cal', 'Is it bad?', { to: 'mercy' }],
    ]);
    if (S.flags.bandages) {
      S.flags.calPatched = true;
      P.a.play('Fixing_Kneeling', { fade: 0.2 });
      await scene([
        ['jody', 'Hold still. Hettie gave me stuff.', { to: 'cal', shot: 'ots' }],
        ['cal', 'Is it bad, Marsh?', { to: 'jody', shot: 'close', cam: { dist: 1.4 } }],
        ['jody', 'It\'s okay. Hold still.', { to: 'cal', shot: 'ots' }],
      ]);
    } else {
      await scene([['mercy', 'It\'s okay. It\'s— hold it, press here. Press.', { to: 'cal', shot: 'close' }]]);
    }
    await scene([
      ['pruitt', 'That bell. It doesn\'t ring in the day.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'Well, it did.', { to: 'pruitt', shot: 'close' }],
      ['teo', 'Did we make it ring?', { to: 'pruitt', shot: 'close', cam: { dist: 1.6 } }],
      ['pruitt', 'No. No, Teo.', { to: 'teo', shot: 'close' }],
      ['pruitt', 'Come on. We gotta carry him.', { to: 'jody', shot: 'two', cam: { dist: 4 } }],
    ]);
    await C.fade(1, 2.6);
    // evening, at the fallen panel; Lou's fire
    SKY.tod = 19.2; E.fireMul = 1;
    const fx0 = ENTRY.x + 26, fz0 = ENTRY.z + 6; yardFire.position.set(fx0, height(fx0, fz0), fz0);
    const louH = S.flags.calMoth ? crew.cH : crew.eH;
    [dime, mHorse, crew.pH, crew.cH, crew.eH].forEach((h, i) => { h.root.visible = true; h.stopDriver = false; h.setPos(fx0 + 6, fz0 - 6 + i * 3, 1.6); });
    stand(lou, fx0 + 2, fz0 + 1.4, V3(ENTRY.x, 0, ENTRY.z));
    stand(pr, ENTRY.x + 4, ENTRY.z, V3(fx0, 0, fz0)); stand(P.a, ENTRY.x + 2, ENTRY.z + 1.4, V3(fx0, 0, fz0)); stand(mercy, ENTRY.x + 2.4, ENTRY.z - 1.2, V3(fx0, 0, fz0)); stand(teo, ENTRY.x, ENTRY.z - 0.4, V3(fx0, 0, fz0));
    cal.setPos(ENTRY.x + 3, ENTRY.z + 0.2); cal.faceNow(V3(fx0, 0, fz0)); cal.play('Zombie_Walk_Fwd_Loop', { speed: 0.6 });
    C.shot({ from: V3(fx0 + 4, height(fx0, fz0) + 1.8, fz0 + 6), look: V3(ENTRY.x + 2, height(ENTRY.x, ENTRY.z) + 1.4, ENTRY.z), dur: 7, fov: 42 });
    walkTo(cal, fx0 - 2, fz0, { speed: 0.9, anim: 'Zombie_Walk_Fwd_Loop' }); walkTo(pr, fx0 - 1, fz0 - 1.5, { speed: 0.6 }); walkTo(P.a, fx0 - 2.6, fz0 + 1.4, { speed: 0.6 });
    await C.fade(0, 1.6);
    await E.wait(2.5);
    await scene([
      ['lou', 'Oh no. What happened?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Get him on a horse.', { to: 'lou', shot: 'close' }],
    ]);
    await C.fade(1, 2);
    yardFire.position.y = -60;
  },

  // ---------------- River Bend, late ----------------
  async home(first) {
    const c = MAP.camp2; const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal, het = CAST.hettie, lou = CAST.lou;
    await C.fade(1, 0.01); await cutIn();
    SKY.tod = 22.6; E.fireMul = 1; hitchAll(); stopClock();
    [dime, mHorse, crew.pH, crew.cH, crew.eH].forEach(h => { if (h.rider) h.dismount(); h.carry(null); });
    const t0 = SPOTS.c2Tents[1];
    cal.setPos(t0.x + 1.2, t0.z + 2.4, 0.4); cal.play('LayToIdle', { loop: false, fade: 0, speed: 0 }); cal.root.position.y = height(t0.x, t0.z);
    stand(het, t0.x + 2.1, t0.z + 2.6, cal.pos, 'Fixing_Kneeling');
    stand(P.a, t0.x + 3.6, t0.z + 4.4, cal.pos); stand(mercy, t0.x + 0.4, t0.z + 4.6, cal.pos, 'Idle_FoldArms_Loop');
    seatLog(pr, SPOTS.c2Seats[0]); seatLog(teo, SPOTS.c2Seats[3]); stand(lou, c.x + 2.2, c.z + 2.2, V3(c.x, 0, c.z));
    C.shot({ from: V3(t0.x + 4, height(t0.x, t0.z) + 1.4, t0.z + 4.6), look: V3(t0.x + 1.4, height(t0.x, t0.z) + 0.5, t0.z + 2.4), dur: 7, fov: 38 });
    AU.setMood('none');
    await C.fade(0, 2);
    await E.wait(2);
    await scene([
      ['hettie', 'Hold still, Carl.', { to: 'cal', shot: 'close' }],
      ['cal', '…Cal.', { to: 'hettie', shot: 'close', cam: { dist: 1.3 }, dur: 1.8 }],
      ['hettie', 'Yeah. Okay. Hold still.', { to: 'cal', shot: 'close' }],
    ]);
    if (S.flags.calPatched) await scene([['hettie', 'Who wrapped this?', { to: 'jody', shot: 'close' }], ['jody', 'Me.', { to: 'hettie', shot: 'ots' }], ['hettie', 'Okay. Good. That\'s good.', { to: 'jody', shot: 'close' }]]);
    else await scene([['hettie', 'Nobody had anything? Not one bandage?', { to: 'mercy', shot: 'close' }], ['mercy', 'No.', { to: 'hettie', shot: 'close', dur: 1.2 }]]);
    // Mercy, away from the others
    stand(mercy, c.x + 9, c.z + 6, V3(c.x, 0, c.z)); stand(P.a, c.x + 8, c.z + 7.2, mercy.pos);
    mercy.faceNow(P.a.pos);
    C.two(mercy, P.a, { dist: 3.6 });
    await E.wait(1.4);
    if (S.flags.askedCode) {
      await scene([
        ['mercy', 'That wasn\'t his birthday.', { to: 'jody', shot: 'close' }],
        ['jody', 'I know.', { to: 'mercy', shot: 'ots' }],
        ['mercy', 'Okay. Just so you know I know.', { to: 'jody', shot: 'close' }],
      ]);
    } else if (S.flags.mercyDoubt) {
      await scene([
        ['mercy', 'Two seconds, Marsh. He looked at that drawing for two seconds.', { to: 'jody', shot: 'close' }],
        ['jody', 'Yeah.', { to: 'mercy', shot: 'ots' }],
        ['mercy', 'And then he knew the door.', { to: 'jody', shot: 'close' }],
      ]);
    } else {
      await scene([
        ['mercy', 'You okay?', { to: 'jody', shot: 'close' }],
        ['jody', 'Yeah. You?', { to: 'mercy', shot: 'ots' }],
        ['mercy', 'No. Not really.', { to: 'jody', shot: 'close' }],
      ]);
    }
    C.close(pr, { dist: 2.2 });
    await E.wait(3.5);
    await C.fade(1, 2.5);
    await C.card('', 'END OF CHAPTER IV', '', 4);
    SAVE.set({ chapter: 4, cp4: 0 });
    await C.fade(0, 0.1); C.letterbox(false);
    document.getElementById('menu').classList.remove('off');
    document.querySelector('#menu .tag').textContent = 'Chapter V is being built. Thanks for playing this far.';
    document.getElementById('play').textContent = 'Start over'; document.getElementById('cont').style.display = 'none';
    await new Promise(() => {});
  },
};

// ======================================================================
// camp talk before they leave
async function hettiePrep() {
  S.flags.bandages = true;
  await talk(CAST.hettie, [
    ['hettie', 'Here. Bandages. They\'re clean, I boiled \'em.'],
    ['jody', 'Thanks.'],
    ['hettie', 'And keep an eye on Carl.'],
    ['jody', 'Cal.'],
    ['hettie', 'Yeah, him. He\'s been weird since Ezra. He keeps saying sorry to Moth.'],
    ['jody', 'To the horse?'],
    ['hettie', 'To the horse. So keep an eye on him.'],
  ]);
  C.toast('Bandages', 2.5);
}
async function louPrep() {
  S.flags.louWeek = true;
  await talk(CAST.lou, [
    ['lou', 'You going in the deep part?'],
    ['jody', 'Pruitt says two days.'],
    ['lou', 'Huh.'],
    ['jody', 'What?'],
    ['lou', 'No, nothing. He went out there once. By himself. Before Hettie, so. Long time.'],
    ['jody', 'And?'],
    ['lou', 'And he was gone like a week. Came back real skinny. Didn\'t talk for a while, which, you know. Pruitt.'],
    ['jody', 'What\'d he find?'],
    ['lou', 'He said nothing. Said it was all walls.'],
    ['lou', 'Anyway. Fire tomorrow night. Don\'t be late, I\'m not sitting out there all night.'],
  ]);
}
async function mercyPrep() {
  S.flags.mercyDoubt = true;
  await talk(mercy, [
    ['mercy', 'You bringing the long one or the short one?'],
    ['jody', 'Short. It\'s all corners in there.'],
    ['mercy', 'Yeah.'],
    ['mercy', 'He looked at the drawing for like two seconds.'],
    ['jody', 'Pruitt?'],
    ['mercy', 'Two seconds and he knew where it was. I looked at it for an hour last night. It\'s a hallway.'],
    ['jody', 'He\'s been in there more than us.'],
    ['mercy', 'Yeah. I know. I\'m just saying.'],
  ]);
}
async function calPrep() {
  const cal = CAST.cal;
  await cutIn();
  const away = V3(cal.pos.x - crew.eH.pos.x, 0, cal.pos.z - crew.eH.pos.z).normalize(); // step off from the horse so the camera has room
  P.a.setPos(cal.pos.x + away.x * 1.7 + away.z * 0.4, cal.pos.z + away.z * 1.7 - away.x * 0.4); cal.faceNow(P.a.pos); P.a.faceNow(cal.pos);
  await scene([
    ['cal', 'I\'m gonna be good in there. Like, careful.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'cal', shot: 'ots' }],
    ['cal', 'Because last time I wasn\'t, and— I don\'t know. I\'m just gonna be careful.', { to: 'jody', shot: 'close' }],
    ['jody', 'Cal, it wasn\'t you.', { to: 'cal', shot: 'ots' }],
    ['cal', 'Yeah, people keep saying that.', { to: 'jody', shot: 'close' }],
    ['cal', 'Can I take Moth? To the edge. I think she\'d want to go with somebody.', { to: 'jody' }],
  ]);
  const k = await C.choice(null, ['Sure, take her.', 'Ask Pruitt.'], 0);
  if (k === 0) { S.flags.calMoth = true; S.flags.calTrust = (S.flags.calTrust || 0) + 1; await scene([['jody', 'Sure, take her.', { to: 'cal', shot: 'ots' }], ['cal', 'Okay. Thanks. Thanks, Marsh.', { to: 'jody', shot: 'close' }]]); }
  else await scene([['jody', 'Ask Pruitt.', { to: 'cal', shot: 'ots' }], ['cal', 'Yeah. No, yeah, you\'re right.', { to: 'jody', shot: 'close' }]]);
  await cutOut();
}
async function teoPrep() {
  S.flags.teoAsked = true;
  await talk(CAST.teo, [
    ['teo', 'Are there bathrooms in there?'],
    ['jody', 'No.'],
    ['teo', 'So where do you go?'],
    ['jody', 'You find a corner.'],
    ['teo', 'Is it scary?'],
    ['jody', 'Bits of it.'],
    ['teo', 'Which bits?'],
    ['jody', 'I\'ll tell you when we get to them.'],
  ]);
}
async function brushDime() {
  S.flags.dimeBrushed = true;
  await cutIn(); P.a.setPos(dime.pos.x - 1.1, dime.pos.z + 0.5); P.a.faceNow(dime.pos);
  C.shot({ from: dime.pos.clone().add(V3(-2.2, 1.5, 2.4)), look: dime.pos.clone().add(V3(0, 1.3, 0)), dur: 5, fov: 38 });
  P.a.play('Farm_Harvest', { fade: 0.2 }); AU.snort();
  await E.wait(3.2); P.a.play('Idle_Loop', { fade: 0.3 });
  await cutOut();
}

// ---------- the night in the yard ----------
async function mercyNight() {
  await cutIn(); const fc = YARD.c;
  seatLog(P.a, YS[2], 0.1);
  C.two(mercy, P.a, { fov: 42 });
  await E.wait(1.2);
  await scene([
    ['mercy', 'Hey.', { to: 'jody', shot: 'keep' }],
    ['jody', 'Hey.', { to: 'mercy', shot: 'keep' }],
    ['mercy', 'You think there\'s anything? Out there.', { to: 'jody', shot: 'close' }],
    ['jody', 'Maybe.', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'I keep thinking about the hands. In his book. The lady\'s hands.', { to: 'jody', shot: 'close' }],
    ['jody', 'His mom?', { to: 'mercy' }],
    ['mercy', 'I don\'t know. Maybe. He did the ring real careful.', { to: 'jody' }],
    ['mercy', 'If it\'s a door, Marsh. Like if it\'s actually a door out.', { to: 'jody', shot: 'close' }],
    ['jody', 'Then we go through it.', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'Yeah? Just like that?', { to: 'jody', shot: 'close' }],
    ['jody', 'I don\'t know. I guess.', { to: 'mercy' }],
    ['mercy', 'Okay.', { to: 'jody', shot: 'keep', dur: 1.4 }],
  ]);
  P.a.play('Idle_Loop', { fade: 0.3 }); P.a.root.position.y = height(P.a.pos.x, P.a.pos.z);
  await cutOut();
}
async function calTeoNight() {
  const cal = CAST.cal, teo = CAST.teo; const fc = YARD.c;
  await cutIn(); { const ang = 3.4, r = 2.9; P.a.setPos(fc.x + Math.sin(ang) * r, fc.z + Math.cos(ang) * r); P.a.faceNow(fc); P.a.play('Crouch_Idle_Loop', { fade: 0.1 }); P.a.root.position.y = height(P.a.pos.x, P.a.pos.z); }
  C.two(cal, teo, { fov: 42 });
  await E.wait(1);
  await scene([
    ['teo', 'Cal says there\'s a guy who lives in here.', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
    ['cal', 'I said people say.', { to: 'teo', shot: 'close' }],
    ['teo', 'A guy with no face.', { to: 'jody' }],
    ['cal', 'I didn\'t say no face. I said nobody\'s seen his face.', { to: 'teo' }],
    ['jody', 'Cal.', { to: 'cal', shot: 'ots' }],
    ['cal', 'What? It\'s a story.', { to: 'jody', shot: 'close' }],
    ['teo', 'Is it true?', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
    ['jody', 'No.', { to: 'teo', shot: 'ots' }],
    ['teo', 'How do you know?', { to: 'jody' }],
    ['jody', 'I\'ve been in here a lot. Never met him.', { to: 'teo' }],
    ['teo', 'Maybe he doesn\'t like you.', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
    ['cal', 'Ha.', { to: 'teo', shot: 'close', dur: 1 }],
  ]);
  P.a.play('Idle_Loop', { fade: 0.3 }); P.a.root.position.y = height(P.a.pos.x, P.a.pos.z);
  await cutOut();
}
async function watchPruitt() {
  const pr = CAST.pruitt; const fc = YARD.c;
  await cutIn();
  P.a.setPos(fc.x + 4.6, fc.z + 4.4); P.a.faceNow(pr.pos);
  C.shot({ from: () => P.a.headPos().add(V3(0.4, 0.1, -0.3)), look: () => pr.headPos().add(V3(0, -0.5, 0)), dur: 5, fov: 26 });
  await E.wait(2.6);
  S.flags.sawDigits = true;
  await notebook([4, 5], [
    [4, ['pruitt', 'Walt. Dale. Ezra.']],
    [5, ['pruitt', 'Mm.']],
  ]);
  C.close(pr, { at: P.a, dist: 1.8 }); pr.lookAt(P.a, 1);
  await scene([
    ['pruitt', 'You need something, Marsh?', { to: 'jody', shot: 'keep' }],
    ['jody', 'No. Just— nothing.', { to: 'pruitt', shot: 'ots' }],
    ['pruitt', 'Get some sleep.', { to: 'jody', shot: 'close' }],
  ]);
  pr.lookAt(null, 0);
  await cutOut();
}

// ---------- maze bits ----------
// a Company stencil on a wall beside the route, a little way ahead; Teo knows it
async function logoWall(dest) {
  const a = ahead(dest, 14) || P.a.pos.clone();
  let best = null, bd = 1e9;
  for (const w of nearWalls(a.x, a.z, 20)) { if (w.mover) continue; const d = Math.hypot(w.x - a.x, w.z - a.z); if (d < bd) { bd = d; best = w; } }
  if (!best) return null;
  const w = best; const sg = w.alongX ? Math.sign(a.z - w.z) || 1 : Math.sign(a.x - w.x) || 1;
  const lg = canvasTex(512, 512, (c, W, H) => { c.clearRect(0, 0, W, H); c.globalAlpha = 0.85; logo(c, W / 2, H * 0.42, 150, 16); c.fillStyle = 'rgba(30,28,26,0.85)'; c.font = 'bold 64px Arial'; c.fillText('W - 14', W / 2 - 110, H * 0.86); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ map: lg.t, transparent: true, roughness: 1 }));
  const along = w.alongX ? clamp(a.x, w.x - 5, w.x + 5) : clamp(a.z, w.z - 5, w.z + 5);
  if (w.alongX) { m.position.set(along, height(along, w.z) + 3.2, w.z + sg * 0.82); m.rotation.y = sg > 0 ? 0 : Math.PI; }
  else { m.position.set(w.x + sg * 0.82, height(w.x, along) + 3.2, along); m.rotation.y = sg > 0 ? Math.PI / 2 : -Math.PI / 2; }
  E.scene.add(m); decal = m;
  await E.until(() => P.a.pos.distanceTo(m.position) < 12, 60);
  await chatter([['teo', 'That\'s it. That\'s the thing. My thing.'], ['pruitt', 'Yeah. See? We\'re getting close.'], ['mercy', 'Close to what?'], ['pruitt', 'Whatever it is, Merce.']]);
  return m.position.clone();
}
// where the route from the yard first reaches the walkers' yard (a few metres short of it)
function nestEdge(from) {
  const pts = route(from, NEST.c) || [[NEST.c.x, NEST.c.z]]; let p = V3(from.x, 0, from.z);
  for (const q of pts) { const v = V3(q[0], 0, q[1]); const n = Math.ceil(p.distanceTo(v)); for (let s = 0; s <= n; s++) { const t = p.clone().lerp(v, s / n); if (inRect(t, NEST, 0)) return t.addScaledVector(v.clone().sub(p).normalize(), -8); } p = v; }
  return V3(NEST.x1 + 8, 0, NEST.c.z);
}
// where the way on to the door leaves the walkers' yard
function nestExit(edge) {
  const pts = route(NEST.c, APRON.c) || [[APRON.c.x, APRON.c.z]]; let p = NEST.c.clone(); let lastIn = NEST.c.clone();
  for (const q of pts) { const v = V3(q[0], 0, q[1]); const n = Math.ceil(p.distanceTo(v)); for (let s = 0; s <= n; s++) { const t = p.clone().lerp(v, s / n); if (inRect(t, NEST, 0)) lastIn = t; else return t.addScaledVector(v.clone().sub(p).normalize(), 6); } p = v; }
  return lastIn;
}
// the walkers watch the yard: see you, come for you, lose you
function stealth() {
  const st = nestSh.map(s => ({ s, sus: 0, lost: 0, pi: 0, home: s.pos.clone(), hunting: false }));
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return;
    const eye = P.a.pos.clone().add(V3(0, P.crouch ? 0.95 : 1.6, 0));
    for (const o of st) {
      const s = o.s; const d = Math.hypot(eye.x - s.pos.x, eye.z - s.pos.z);
      const sees = (s.sees(eye) && d < (P.crouch ? 24 : 44)) || d < (P.crouch ? 4.5 : 9);
      if (!o.hunting) {
        o.sus = clamp(o.sus + (sees ? dt * (P.crouch ? 1.1 : 2.4) * (d < 14 ? 2 : 1) : -dt * 0.5), 0, 1.2);
        s.lensMat.color.setHSL(0.02, 1, 0.4 + o.sus * 0.25);
        if (o.sus > 0.45 && !o.pinged) { o.pinged = true; AU.scan(d); }
        if (o.sus < 0.2) o.pinged = false;
        if (o.sus >= 1) { o.hunting = true; o.lost = 0; s.chase = true; s.target = P.a; s.chaseSpeed = 4.7; s.stopAt = 0.5; AU.scan(d); AU.setMood('combat'); C.hint('It\'s seen you. Get out of its sight.', 3); }
        else if (s.patrol) { s.chase = false; const t = s.patrol[o.pi]; s.target = t; s.walkSpeed = 2.0; s.stopAt = 2; if (Math.hypot(t.x - s.pos.x, t.z - s.pos.z) < 3) o.pi = (o.pi + 1) % s.patrol.length; }
        else { s.target = null; }
      } else {
        if (sees) o.lost = 0; else o.lost += dt;
        if (d < 3.4 && P.alive) { AU.stomp(1); E.shake = 0.6; P.damage(999, V3(eye.x - s.pos.x, 0, eye.z - s.pos.z).normalize(), 'body', s); }
        if (o.lost > 4.5) { o.hunting = false; o.sus = 0.3; s.chase = false; s.target = s.patrol ? s.patrol[o.pi] : o.home; if (!st.some(x => x.hunting)) AU.setMood('tension'); }
      }
    }
  });
  return () => { E.remove(f); nestSh.forEach(s => { s.target = null; s.chase = false; }); };
}
// the run out of the building and back into the maze; the bell rings in the daytime and a wall cuts them off
const ESC = { stop: null };
async function escape() {
  const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal;
  const back = route(V3(-1014, 0, -60), YARD.c) || [[-990, -60]];
  // fine cells along the way back, to find a wall slot about 50 m from the door
  const cells = []; let p = [-1014, -60];
  for (const q of back) { const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 16)); for (let s = 1; s <= n; s++) cells.push([p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n]); p = q; }
  let acc = 0, prev = [-1014, -60], slot = null, beyond = null;
  for (let m = 0; m < cells.length - 1 && !slot; m++) {
    acc += Math.hypot(cells[m][0] - prev[0], cells[m][1] - prev[1]); prev = cells[m];
    if (acc < 40 || inRect(V3(cells[m][0], 0, cells[m][1]), APRON, 2)) continue;
    const [ai, aj] = cellOf(cells[m][0], cells[m][1]), [bi, bj] = cellOf(cells[m + 1][0], cells[m + 1][1]);
    if (Math.abs(ai - bi) + Math.abs(aj - bj) !== 1) continue;
    const O = ROWS.O, Cc = ROWS.CELL; let x, z, alongX;
    if (ai !== bi) { x = O + Math.max(ai, bi) * Cc; z = O + (aj + 0.5) * Cc; alongX = false; } else { x = O + (ai + 0.5) * Cc; z = O + Math.max(aj, bj) * Cc; alongX = true; }
    for (const s of [1, -1]) { const fx = alongX ? x + s * Cc : x, fz = alongX ? z : z + s * Cc; const ew = wallAt(fx, fz, alongX); if (ew && !ew.mover && !ew.gone) { slot = { fx, fz, x, z, alongX }; beyond = V3(cells[m + 1][0], 0, cells[m + 1][1]); break; } }
  }
  if (!slot) { slot = null; beyond = V3(back[back.length - 1][0], 0, back[back.length - 1][1]); }
  const run = route(P.a.pos, beyond) || [[beyond.x, beyond.z]];
  // the others are ahead of Jody, hauling Cal
  const ahead2 = [[-1036, -60], [-1020, -60], ...(route(V3(-1014, 0, -60), beyond) || [[beyond.x, beyond.z]]).map(q => q.slice())];
  const drag = (a, off, spd, anim) => { let i = 0; const f = E.add(dt => { if (E.camMode !== 'follow') return; const t = ahead2[i]; if (!t) { a.play(a === cal ? 'Crouch_Idle_Loop' : 'Idle_Loop', { fade: 0.2 }); E.remove(f); return; } const tv = V3(t[0] + off, 0, t[1] + off); if (a.dist(tv) < 1.2) { i++; return; } a.face(tv, 8, dt); a.playLower(anim, { speed: anim === 'Sprint_Loop' ? spd / 3.6 : 1.2 }); a.playUpper(anim, { speed: anim === 'Sprint_Loop' ? spd / 3.6 : 1.2 }); const fw = a.forward(); a.pos.x += fw.x * spd * dt; a.pos.z += fw.z * spd * dt; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z); }); return () => E.remove(f); };
  const drags = [drag(pr, 0.8, 5.0, 'Sprint_Loop'), drag(mercy, -0.8, 5.0, 'Sprint_Loop'), drag(cal, 0, 4.8, 'Zombie_Walk_Fwd_Loop'), drag(teo, 0.4, 5.2, 'Sprint_Loop')];
  // the walkers come after Jody
  baySh.forEach((s, i) => { s.chase = true; s.target = P.a; s.stopAt = 0.5; s.chaseSpeed = 4.4; });
  AU.setMood('combat');
  C.obj('Run'); const rm = marker(beyond);
  window.__via = run.slice(0, -1); window.__goal = beyond;
  let shut = false;
  const f = E.add(dt => {
    for (const s of baySh) {
      const d = Math.hypot(P.a.pos.x - s.pos.x, P.a.pos.z - s.pos.z);
      // walk her own path rather than straight through the walls
      if (d > 9 || E.world.blocks(s.head(), P.a.headPos())) { let bi = 0, bd = 1e9; const n = TR.pts.length; for (let i = Math.max(0, n - 160); i < n; i++) { const q = TR.pts[i]; const dd = Math.hypot(q.x - s.pos.x, q.z - s.pos.z); if (dd < bd) { bd = dd; bi = i; } } s.target = TR.pts[Math.min(n - 1, bi + 4)]; } else s.target = P.a;
      s.chaseSpeed = d < 9 ? 4.2 : d > 20 ? 6.0 : 5.0;  // close behind, never quite on her
      if (d < 3.2 && P.alive && !shut) { AU.stomp(1); E.shake = 0.6; P.damage(999, V3(P.a.pos.x - s.pos.x, 0, P.a.pos.z - s.pos.z).normalize(), 'body', s); }
    }
  });
  // the bell, in the middle of the day
  await E.until(() => P.a.pos.x > -1000 || Math.hypot(P.a.pos.x - beyond.x, P.a.pos.z - beyond.z) < 40);
  AU.bell(0.8); setBeacons(0xff3a20);
  chatter([['mercy', 'That\'s the bell!'], ['pruitt', 'Keep going!']]);
  let w = null;
  if (slot) w = addMover(slot.fx, slot.fz, slot.alongX, slot.x, slot.z, 0);
  await waitNear(beyond, 6);
  if (w) { w.mover.goal = 1; w.mover.dur = 2.4; AU.grind(true, 1); }
  shut = true; E.remove(f);
  baySh.forEach(s => { s.chase = false; s.target = null; s.want = 0; });
  await E.wait(2.6); AU.grind(false); AU.stomp(4); E.shake = 0.5; await E.wait(0.7); AU.stomp(5); E.shake = 0.3;
  rm(); C.obj(null); window.__via = null; window.__goal = null; drags.forEach(d => d());
  setBeacons(0x3ad0e0); AU.setMood('none');
  ESC.stop = beyond.clone();
  baySh.forEach(s => s.dispose()); baySh.length = 0;
  await E.wait(1.5);
}
function tunnelLights(on) {
  BUILD.stripM.color.set(on ? 0xe8f0e8 : 0x1a1c1c);
  BUILD.lights.forEach(l => { l.intensity = on ? 40 : 0; });
}
