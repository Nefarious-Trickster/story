// LOWGATE: the Basin's only town. Wood false-fronts with Company neon bolted on, one concrete Office,
// the Silver Spoke, a jail, a chapel, and the lift yard to the north-west.
import { THREE, E, V3 } from './engine.js';
import { A, prop } from './assets.js';
import { MAP, height, COLLIDERS, addBox, triMat, rng } from './world.js';

export const TOWN = { lights: [], windows: [], neon: [], spots: {}, doors: {} };
const ST = { z: 300, x0: -620, x1: -430, half: 10 }; // main street runs east-west
TOWN.street = ST;

let M; // shared materials
function mats() {
  if (M) return M;
  M = {
    wood: triMat(A.tex.brown_planks_05_d, 1 / 2.4, 0xc8a888),
    woodD: triMat(A.tex.brown_planks_05_d, 1 / 2.4, 0x8a6a52),
    woodP: triMat(A.tex.brown_planks_05_d, 1 / 2.4, 0xb8c0c0), // painted, weathered
    woodR: triMat(A.tex.brown_planks_05_d, 1 / 2.4, 0xc09078), // red-brown paint
    iron: triMat(A.tex.corrugated_iron_02_d, 1 / 3, 0xb8b0a8),
    conc: triMat(A.tex.concrete_slab_wall_d, 1 / 5, 0xd0ccc4),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x141a1e, roughness: 0.2, metalness: 0.4, emissive: 0xffb060, emissiveIntensity: 0 }),
    post: new THREE.MeshStandardMaterial({ color: 0x5a4434, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x5a5e62, roughness: 0.5, metalness: 0.7 }),
  };
  return M;
}
const BLOCK = [];
export function townBlockers() { return BLOCK; }

function box(w, h, d, m, x, y, z, parent, ry = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; parent.add(o); return o; }
function cyl(r, h, m, x, y, z, parent, seg = 8) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; }

// painted or neon sign on a canvas texture
function signTex(text, o = {}) {
  const c = document.createElement('canvas'); c.width = o.w || 1024; c.height = o.h || 192; const g = c.getContext('2d');
  if (o.neon) { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }
  else { g.fillStyle = o.bg || '#2c2018'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = o.fg || '#e0cca0'; g.lineWidth = 10; g.strokeRect(16, 16, c.width - 32, c.height - 32); }
  g.font = o.font || `bold ${Math.floor(c.height * 0.5)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.neon) { g.shadowColor = o.fg; g.shadowBlur = 24; }
  g.fillStyle = o.fg || '#e0cca0'; g.fillText(text, c.width / 2, c.height / 2 + 4);
  if (o.sub) { g.font = `${Math.floor(c.height * 0.2)}px Georgia, serif`; g.fillText(o.sub, c.width / 2, c.height * 0.84); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function sign(parent, text, w, h, x, y, z, o = {}) {
  const t = signTex(text, { ...o, w: 1024, h: Math.round(1024 * h / w) });
  const m = o.neon ? new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) })
    : new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); parent.add(p);
  if (o.neon) TOWN.neon.push(m);
  return p;
}
function neonBar(parent, color, len, x, y, z, vertical = false, ry = 0) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), toneMapped: false });
  const b = new THREE.Mesh(vertical ? new THREE.BoxGeometry(0.07, len, 0.07) : new THREE.BoxGeometry(len, 0.07, 0.07), m); b.position.set(x, y, z); b.rotation.y = ry; parent.add(b);
  TOWN.neon.push(m); return b;
}
function windowPane(parent, w, h, x, y, z) {
  const m = mats().glass; const p = box(w, h, 0.06, m, x, y, z, parent); p.castShadow = false; // one shared pane material: they all light up together
  box(w + 0.16, 0.1, 0.12, mats().woodD, x, y - h / 2, z, parent); if (!TOWN.windows.includes(m)) TOWN.windows.push(m); return p;
}

// a false-front shop: facade faces local +z. side: 1 = south side of the street (faces north/+z), -1 = north side
function shop(o) {
  const m = mats(); const g = new THREE.Group();
  const { w, d = 12, h = 4.2, front = 1.8 } = o; const wm = o.mat || m.wood;
  box(w, h, d, wm, 0, h / 2, 0, g);
  // roof slopes back
  const roof = box(w + 0.3, 0.16, d + 0.4, m.iron, 0, h + 0.25, -0.2, g); roof.rotation.x = -0.06;
  // false front and its trim
  const fh = h + front; box(w + 0.4, fh, 0.3, wm, 0, fh / 2, d / 2 + 0.15, g);
  box(w + 0.7, 0.24, 0.5, m.woodD, 0, fh + 0.1, d / 2 + 0.2, g);
  // porch: roof on posts, boardwalk
  const pd = 2.8;
  box(w + 0.2, 0.12, pd + 0.2, m.iron, 0, 3.15, d / 2 + pd / 2 + 0.25, g).rotation.x = 0.1;
  for (const px of [-w / 2 + 0.3, -w / 6, w / 6, w / 2 - 0.3]) if (Math.abs(px) > 0.9 || w < 9) cyl(0.09, 3.1, m.post, px, 1.55, d / 2 + pd + 0.1, g);
  box(w + 0.2, 0.14, pd + 0.4, m.woodD, 0, 0.07, d / 2 + pd / 2 + 0.2, g).castShadow = false;
  // hitching rail
  if (o.rail !== false) { box(w * 0.5, 0.08, 0.08, m.post, 0, 0.95, d / 2 + pd + 1.2, g); for (const px of [-w * 0.25, w * 0.25]) cyl(0.06, 1, m.post, px, 0.5, d / 2 + pd + 1.2, g); }
  // door and windows
  const fz = d / 2 + 0.32;
  if (o.door !== false) { box(1.3, 2.4, 0.1, m.dark, o.doorX ?? 0, 1.2, fz, g); }
  const nw = Math.max(1, Math.floor((w - 2) / 3.2)); for (let i = 0; i < nw; i++) { const wx = -w / 2 + (i + 0.5) * w / nw; if (Math.abs(wx - (o.doorX ?? 0)) < 1.4) continue; windowPane(g, 1.4, 1.5, wx, 1.7, fz); }
  if (o.two) for (let i = 0; i < nw + 1; i++) windowPane(g, 1.1, 1.3, -w / 2 + (i + 0.5) * w / (nw + 1), h - 1.4, fz);
  // painted sign on the false front
  if (o.sign) sign(g, o.sign, Math.min(w - 0.8, 9), 1.15, 0, h + front * 0.45, fz - 0.15, { fg: o.fg, bg: o.bg, sub: o.sub });
  // the Company's neon, bolted on later
  if (o.neon) {
    neonBar(g, o.neon, w + 0.3, 0, fh + 0.28, d / 2 + 0.5); neonBar(g, o.neon, fh, -w / 2 - 0.25, fh / 2, d / 2 + 0.5, true); neonBar(g, o.neon, fh, w / 2 + 0.25, fh / 2, d / 2 + 0.5, true);
  }
  if (o.neonSign) sign(g, o.neonSign, 3.2, 0.9, o.neonX ?? (w / 2 - 2), 3.65, d / 2 + pd + 0.3, { neon: true, fg: o.neonCol || '#ff4fb0', font: 'bold 120px "Arial Narrow", Arial, sans-serif' });
  return finish(g, o, w, d);
}
function finish(g, o, w, d) {
  const yaw = o.side > 0 ? 0 : Math.PI; // south side faces +z (north), north side faces -z
  const z = ST.z - o.side * (ST.half + 2.8 + 0.4 + d / 2);
  g.position.set(o.x, height(o.x, z) - 0.05, z); g.rotation.y = yaw; E.scene.add(g);
  g.traverse(c => { if (c.isMesh && c.geometry.type === 'BoxGeometry' && c.castShadow) BLOCK.push(c); });
  if (!o.hollow) addBox(o.x, z, w / 2 + 0.2, d / 2 + 0.3, yaw);
  // posts and rail as small round colliders, so you can walk the boardwalk
  return { g, x: o.x, z, yaw, w, d, door: V3(o.x, 0, ST.z - o.side * (ST.half + 0.6)), front: V3(o.x, 0, ST.z - o.side * ST.half) };
}

// ---------- the Silver Spoke: a two-storey saloon you can walk into ----------
function saloon(x) {
  const m = mats(); const g = new THREE.Group(); const w = 16, d = 16, h = 8.2, side = -1;
  const t = 0.3; const wm = m.woodR;
  // shell: back, sides, front with a door gap
  box(w, h, t, wm, 0, h / 2, -d / 2, g); box(t, h, d, wm, -w / 2, h / 2, 0, g); box(t, h, d, wm, w / 2, h / 2, 0, g);
  const gap = 2.4; const fw = (w - gap) / 2;
  box(fw, h, t, wm, -(gap / 2 + fw / 2), h / 2, d / 2, g); box(fw, h, t, wm, gap / 2 + fw / 2, h / 2, d / 2, g); box(gap, h - 3, t, wm, 0, 3 + (h - 3) / 2, d / 2, g);
  // batwing doors
  for (const s of [-1, 1]) { const dw = box(1.1, 1.3, 0.06, m.woodD, s * 0.6, 1.5, d / 2 + 0.05, g); dw.name = 'batwing'; }
  // floors, ceiling, upper floor
  box(w, 0.1, d, m.woodD, 0, 0.05, 0, g).castShadow = false;
  box(w, 0.2, d, m.wood, 0, 4.1, 0, g);
  box(w + 0.4, 0.2, d + 0.4, m.iron, 0, h + 0.1, 0, g);
  // false front, balcony, signs
  box(w + 0.4, h + 2, 0.3, wm, 0, (h + 2) / 2, d / 2 + 0.15, g).position.y = (h + 2) / 2;
  // cut the door hole visually: dark plane behind the gap is the interior, so the false front only covers above 3m
  g.children[g.children.length - 1].geometry = new THREE.BoxGeometry(w + 0.4, h + 2 - 3.4, 0.3); g.children[g.children.length - 1].position.y = 3.4 + (h + 2 - 3.4) / 2;
  box(w, 0.2, 2.6, m.woodD, 0, 4.0, d / 2 + 1.5, g); for (const px of [-w / 2 + 0.3, -2.4, 2.4, w / 2 - 0.3]) cyl(0.1, 4, m.post, px, 2, d / 2 + 2.7, g);
  for (let i = 0; i < 17; i++) cyl(0.03, 1, m.post, -w / 2 + 0.2 + i * (w - 0.4) / 16, 4.6, d / 2 + 2.75, g, 5);
  box(w, 0.08, 0.08, m.post, 0, 5.1, d / 2 + 2.75, g);
  box(w + 0.2, 0.14, 3, m.woodD, 0, 0.07, d / 2 + 1.5, g);
  sign(g, 'SILVER SPOKE', 10, 1.6, 0, h + 0.9, d / 2 + 0.32, { bg: '#1e2a2c', fg: '#e8dcc0', sub: 'DRINK · ROOMS · CARDS' });
  sign(g, 'OPEN', 2.2, 0.8, 4.6, 3.2, d / 2 + 0.34, { neon: true, fg: '#ff5a3a', font: 'bold 150px Arial, sans-serif' });
  neonBar(g, 0x40e0ff, w + 0.4, 0, h + 2.15, d / 2 + 0.45); neonBar(g, 0xff40a0, w + 0.2, 0, 4.25, d / 2 + 2.8);
  for (const s of [-1, 1]) { windowPane(g, 2, 1.6, s * 5, 1.8, d / 2 + 0.2); for (const k of [2.2, 5.8]) windowPane(g, 1.2, 1.5, s * k, 6, d / 2 + 0.2); }
  // ---- inside ----
  const bar = box(1, 1.1, 9, m.woodD, -w / 2 + 3.2, 0.55, -1, g); box(1.3, 0.08, 9.2, m.wood, -w / 2 + 3.2, 1.12, -1, g);
  box(0.5, 3, 10, m.woodD, -w / 2 + 0.5, 1.5, -1, g); // back shelves
  const bottleM = [0x3a6a3a, 0x8a5a2a, 0x2a3a6a, 0x9a8a6a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
  const r = rng(7);
  for (let i = 0; i < 36; i++) { const b = cyl(0.045, 0.28, bottleM[i % 4], -w / 2 + 0.6, 1.3 + Math.floor(i / 12) * 0.7, -5.5 + (i % 12) * 0.85 + r() * 0.2, g, 6); b.castShadow = false; }
  for (const [tx, tz] of [[1.5, -4], [5, -4], [1.5, 1], [5, 1], [3.2, 5]]) {
    cyl(0.75, 0.06, m.wood, tx, 0.78, tz, g, 12); cyl(0.08, 0.76, m.post, tx, 0.38, tz, g);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; box(0.42, 0.06, 0.42, m.woodD, tx + Math.sin(a) * 1.05, 0.46, tz + Math.cos(a) * 1.05, g, a); }
  }
  box(1.6, 1.3, 0.7, m.dark, w / 2 - 1.2, 0.65, -6.5, g); // piano
  box(3, 0.2, 1.2, m.wood, w / 2 - 2.6, 2.2, -d / 2 + 1, g); // stairs landing (decor)
  for (let i = 0; i < 10; i++) box(1.2, 0.2, 0.32, m.woodD, w / 2 - 0.8, 0.2 + i * 0.4, -d / 2 + 4.6 - i * 0.32, g);
  sign(g, 'NO CREDIT', 2.4, 0.6, -w / 2 + 0.8, 2.9, -1, { neon: true, fg: '#40e0ff', font: 'bold 130px Arial, sans-serif' }).rotation.y = Math.PI / 2;
  const L1 = new THREE.PointLight(0xffb070, 0, 14, 1.4); L1.position.set(0, 3.4, -1); g.add(L1); TOWN.lights.push({ l: L1, i: 18, inside: true });
  // place it
  const z = ST.z - side * (ST.half + 2.8 + 0.4 + d / 2);
  g.position.set(x, height(x, z) - 0.05, z); g.rotation.y = Math.PI; E.scene.add(g);
  g.traverse(c => { if (c.isMesh && c.castShadow && c.geometry.type === 'BoxGeometry') BLOCK.push(c); });
  // walls as boxes (world frame: the building is turned 180°, so local +z is world -z)
  const wz = l => z - l; // local z -> world z
  addBox(x, wz(-d / 2), w / 2, 0.25, 0); addBox(x - w / 2, z, 0.25, d / 2, 0); addBox(x + w / 2, z, 0.25, d / 2, 0);
  addBox(x + (gap / 2 + fw / 2), wz(d / 2), fw / 2, 0.25, 0); addBox(x - (gap / 2 + fw / 2), wz(d / 2), fw / 2, 0.25, 0);
  addBox(x + (w / 2 - 3.2), wz(-1), 0.55, 4.6, 0); addBox(x + (w / 2 - 0.5), wz(-1), 0.3, 5, 0);
  for (const [tx, tz] of [[1.5, -4], [5, -4], [1.5, 1], [5, 1], [3.2, 5]]) COLLIDERS.push({ x: x - tx, z: wz(tz), r: 0.85 });
  COLLIDERS.push({ x: x - (w / 2 - 1.2), z: wz(-6.5), r: 0.8 });
  TOWN.saloon = { x, z, w, d, door: V3(x, 0, wz(d / 2 + 1.2)), inside: V3(x, 0, z + 2), bar: V3(x + (w / 2 - 4.4), 0, wz(-1)), barTender: V3(x + (w / 2 - 2.2), 0, wz(-1)), tables: [[1.5, -4], [5, -4], [1.5, 1], [5, 1], [3.2, 5]].map(([a, b]) => V3(x - a, 0, wz(b))) };
  TOWN.saloon.isInside = p => Math.abs(p.x - x) < w / 2 && Math.abs(p.z - z) < d / 2;
}

// ---------- the Company Office ----------
function office(x) {
  const m = mats(); const g = new THREE.Group(); const w = 18, d = 14, h = 8, side = -1;
  box(w, h, d, m.conc, 0, h / 2, 0, g);
  box(w + 0.6, 0.6, d + 0.6, m.steel, 0, h + 0.3, 0, g);
  // glass front, lit cold
  const gm = new THREE.MeshStandardMaterial({ color: 0x0e1418, roughness: 0.1, metalness: 0.5, emissive: 0x9ad8e8, emissiveIntensity: 0.35 }); TOWN.officeGlass = gm;
  box(8, 3, 0.12, gm, 0, 1.7, d / 2 + 0.05, g); box(8.4, 0.25, 0.4, m.steel, 0, 3.3, d / 2 + 0.15, g);
  box(w, 0.25, 3.6, m.steel, 0, 4, d / 2 + 1.8, g); for (const px of [-w / 2 + 0.4, w / 2 - 0.4]) box(0.25, 4, 0.25, m.steel, px, 2, d / 2 + 3.4, g);
  box(w + 1, 0.4, 4.6, m.conc, 0, 0.1, d / 2 + 2.2, g).castShadow = false;
  // the screen
  const sc = signTex('HALVORSEN-TEAGUE', { w: 1024, h: 384, neon: true, fg: '#7ae8ff', sub: 'COMPANY OFFICE · LOWGATE · SCRIP · CLAIMS · RATIONS' });
  const scm = new THREE.MeshBasicMaterial({ map: sc, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) }); TOWN.neon.push(scm);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), scm); s.position.set(0, 6.1, d / 2 + 0.05); g.add(s);
  box(9.4, 3.8, 0.2, m.steel, 0, 6.1, d / 2 - 0.06, g);
  // floodlight on a pole
  box(0.3, 9, 0.3, m.steel, w / 2 + 1.5, 4.5, d / 2 + 2, g);
  const z = ST.z - side * (ST.half + 0.6 + d / 2 + 3.6);
  g.position.set(x, height(x, z) - 0.05, z); g.rotation.y = Math.PI; E.scene.add(g);
  g.traverse(c => { if (c.isMesh && c.castShadow && c.geometry.type === 'BoxGeometry') BLOCK.push(c); });
  addBox(x, z, w / 2, d / 2, 0);
  TOWN.office = { x, z, door: V3(x, 0, z - d / 2 - 1.6) };
  const L = new THREE.PointLight(0xa8e0ff, 0, 22, 1.3); L.position.set(x - (w / 2 + 1.5), 9, z - (d / 2 + 2.5)); E.scene.add(L); TOWN.lights.push({ l: L, i: 40 });
}

// ---------- chapel at the west end of the street ----------
function chapel(x, z) {
  const m = mats(); const g = new THREE.Group(); const w = 9, d = 16, h = 5;
  box(w, h, d, m.woodP, 0, h / 2, 0, g);
  const roofGeo = new THREE.BufferGeometry(); // gable prism along z
  const hw = w / 2 + 0.4, rh = 3.4, hd = d / 2 + 0.4;
  const v = [-hw, h, -hd, hw, h, -hd, 0, h + rh, -hd, -hw, h, hd, hw, h, hd, 0, h + rh, hd];
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  roofGeo.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]); roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, m.iron); roof.castShadow = true; g.add(roof);
  // steeple over the door
  box(3, 6, 3, m.woodP, 0, h + 3, d / 2 - 1.5, g); const sp = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.5, 4), m.iron); sp.position.set(0, h + 8.2, d / 2 - 1.5); sp.rotation.y = Math.PI / 4; sp.castShadow = true; g.add(sp);
  box(1.6, 2.8, 0.12, m.dark, 0, 1.4, d / 2 + 0.05, g);
  for (const s of [-1, 1]) for (const k of [-4, 0, 4]) windowPane(g, 0.12, 1.8, s * (w / 2 + 0.03), 2.4, k).rotation.y = Math.PI / 2;
  box(3.2, 0.4, 2, m.woodD, 0, 0.2, d / 2 + 1, g);
  sign(g, 'ALL ARE WELCOME', 3.2, 0.5, 0, 3.4, d / 2 + 0.1, { bg: '#e8e0d0', fg: '#3a2a20' });
  g.position.set(x, height(x, z) - 0.05, z); g.rotation.y = Math.PI / 2; E.scene.add(g); // door faces east (+x), down the street
  g.traverse(c => { if (c.isMesh && c.castShadow && c.geometry.type === 'BoxGeometry') BLOCK.push(c); });
  addBox(x, z, w / 2, d / 2, Math.PI / 2);
  TOWN.chapel = { x, z, door: V3(x + d / 2 + 1.6, 0, z) };
}

// ---------- the lift yard below the tower ----------
function liftYard() {
  const m = mats(); const t = MAP.tower; const g = new THREE.Group();
  // fenced square with a gate facing the town road (south-east)
  const R = 34; const fm = new THREE.MeshStandardMaterial({ color: 0x6a6e72, roughness: 0.6, metalness: 0.6, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  // south fence has the gate (toward town); the north fence has a breach where the posts have rotted
  for (const [ax, az, bx, bz] of [[-R, -R, 4, -R], [16, -R, R, -R], [R, -R, R, R], [-R, -R, -R, R], [-R, R, -14, R], [-6, R, R, R]]) {
    const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > 0.5;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(len, 3), fm); f.position.set((ax + bx) / 2, 1.5, (az + bz) / 2); f.rotation.y = alongX ? 0 : Math.PI / 2; g.add(f);
    const n = Math.max(1, Math.floor(len / 4)); for (let i = 0; i <= n; i++) { const k = i / n; cyl(0.07, 3.2, m.steel, ax + (bx - ax) * k, 1.6, az + (bz - az) * k, g, 6); }
    const b = addBox(t.x + (ax + bx) / 2, t.z + (az + bz) / 2, alongX ? len / 2 : 0.2, alongX ? 0.2 : len / 2, 0); b.lowOnly = true;
  }
  // landing platform (the Chute drops onto this), stacked crates, a guard shack, floodlights
  box(20, 0.6, 20, m.conc, 0, 0.3, 0, g).castShadow = false;
  const plat = new THREE.Group(); g.add(plat);
  box(10.6, 0.5, 10.6, m.steel, 0, 0, 0, plat); for (const [px, pz] of [[-5.1, -5.1], [5.1, -5.1], [-5.1, 5.1], [5.1, 5.1]]) box(0.3, 2.4, 0.3, m.steel, px, 1.2, pz, plat);
  plat.position.y = 0.85; TOWN.liftPlat = plat;
  box(5, 3, 4, m.iron, R - 6, 1.5, -R + 5, g); windowPane(g, 1.2, 1, R - 6, 1.8, -R + 7.05);
  for (const [px, pz] of [[-R + 2, -R + 2], [R - 2, R - 2], [-R + 2, R - 2]]) { box(0.3, 10, 0.3, m.steel, px, 5, pz, g); box(1.2, 0.6, 0.8, m.steel, px, 10, pz, g); }
  g.position.set(t.x, height(t.x, t.z), t.z); E.scene.add(g);
  for (const [px, pz] of [[R - 6, -R + 5]]) addBox(t.x + px, t.z + pz, 2.5, 2, 0);
  const L = new THREE.PointLight(0xe8f0ff, 0, 60, 1.1); L.position.set(t.x, 14, t.z); E.scene.add(L); TOWN.lights.push({ l: L, i: 0, yard: true });
  TOWN.yard = { x: t.x, z: t.z, R, gate: V3(t.x + 10, 0, t.z - R - 2), breach: V3(t.x - 10, 0, t.z + R + 1.5), shack: V3(t.x + R - 6, 0, t.z - R + 5) };
}

// ---------- string lights and power poles down the street ----------
function streetLights() {
  const m = mats();
  const poles = []; for (let x = ST.x0 + 14; x <= ST.x1 - 6; x += 18) for (const s of [-1, 1]) poles.push(V3(x + (s > 0 ? 9 : 0), 0, ST.z + s * (ST.half - 0.5)));
  const bulbs = [];
  for (const p of poles) { const y0 = height(p.x, p.z); cyl(0.12, 7, m.post, p.x, y0 + 3.5, p.z, E.scene, 6); box(1.4, 0.12, 0.12, m.post, p.x, y0 + 6.6, p.z, E.scene); COLLIDERS.push({ x: p.x, z: p.z, r: 0.25 }); }
  // zigzag strings across the street, sagging
  const wire = new THREE.LineBasicMaterial({ color: 0x1a1612 });
  const north = poles.filter(p => p.z > ST.z), south = poles.filter(p => p.z < ST.z);
  for (let i = 0; i < Math.min(north.length, south.length); i++) for (const [a, b] of [[north[i], south[i]], [south[i], north[i + 1]]]) {
    if (!a || !b) continue; const pts = []; const ya = height(a.x, a.z) + 6.5, yb = height(b.x, b.z) + 6.5;
    for (let k = 0; k <= 16; k++) { const t = k / 16; const p = a.clone().lerp(b, t); p.y = ya + (yb - ya) * t - Math.sin(t * Math.PI) * 1.1; pts.push(p); if (k % 2 === 1) bulbs.push(p.clone().add(V3(0, -0.12, 0))); }
    E.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
  }
  const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(1), toneMapped: false }); TOWN.bulbs = bm;
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), bm, bulbs.length); const m4 = new THREE.Matrix4();
  bulbs.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4); }); E.scene.add(im);
  // two warm pools of light on the street
  for (const x of [-560, -490]) { const L = new THREE.PointLight(0xffb870, 0, 26, 1.3); L.position.set(x, height(x, ST.z) + 6, ST.z); E.scene.add(L); TOWN.lights.push({ l: L, i: 26 }); }
}

// back lots: shacks, houses with gable roofs, fences and washing lines
function shack(x, z, yaw, w, d, h, mat) {
  const m = mats(); const g = new THREE.Group();
  box(w, h, d, mat, 0, h / 2, 0, g);
  const rg = new THREE.BufferGeometry(); const hw = w / 2 + 0.3, rh = Math.min(2.2, w * 0.3), hd = d / 2 + 0.3;
  rg.setAttribute('position', new THREE.Float32BufferAttribute([-hw, h, -hd, hw, h, -hd, 0, h + rh, -hd, -hw, h, hd, hw, h, hd, 0, h + rh, hd], 3));
  rg.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4]); rg.computeVertexNormals();
  const roof = new THREE.Mesh(rg, m.iron); roof.castShadow = true; g.add(roof); m.iron.side = THREE.DoubleSide;
  box(1, 2, 0.08, m.dark, w * 0.2, 1, d / 2 + 0.04, g); windowPane(g, 0.9, 0.8, -w * 0.25, 1.5, d / 2 + 0.04);
  if (w > 5) { const ch = box(0.5, 2, 0.5, m.conc, w / 2 - 0.6, h + 1, -d / 4, g); ch.castShadow = true; }
  g.position.set(x, height(x, z) - 0.05, z); g.rotation.y = yaw; E.scene.add(g);
  g.traverse(c => { if (c.isMesh && c.castShadow && c.geometry.type === 'BoxGeometry') BLOCK.push(c); });
  addBox(x, z, w / 2, d / 2, yaw);
}
function backLots() {
  const m = mats(); const r = rng(77); const mm = [m.wood, m.woodD, m.woodP, m.woodR, m.iron];
  const taken = [[-522, 330, 14], [-470, 336, 6], [-500, 334, 4]];
  for (const side of [-1, 1]) for (let x = ST.x0 + 6; x < ST.x1 + 8; x += 7 + r() * 6) {
    for (const row of [0, 1]) {
      const zc = ST.z - side * (36 + row * 16 + r() * 6); if (r() < 0.25) continue;
      if (taken.some(([tx, tz, tr]) => Math.hypot(x - tx, zc - tz) < tr + 5)) continue;
      const w = 4 + r() * 4, d = 4 + r() * 3; const yaw = (side > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.3;
      shack(x + (r() - 0.5) * 3, zc, yaw, w, d, 2.6 + r() * 0.8, mm[Math.floor(r() * mm.length)]);
      taken.push([x, zc, Math.max(w, d) / 2 + 1]);
      if (r() < 0.4) { // washing line
        const a = V3(x - 3, 0, zc + side * -4), b = V3(x + 3, 0, zc + side * -4);
        for (const p of [a, b]) cyl(0.05, 2.2, m.post, p.x, height(p.x, p.z) + 1.1, p.z, E.scene, 5);
        const cols = [0xd8d0c0, 0x8a6a5a, 0x5a7a8a, 0xc8b890];
        for (let k = 0; k < 4; k++) { const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshStandardMaterial({ color: cols[k], side: THREE.DoubleSide, roughness: 1 })); cl.position.set(a.x + 1 + k * 1.2, height(a.x, a.z) + 1.7, a.z); E.scene.add(cl); }
      }
    }
  }
  // corral behind the livery
  const cx = -604, cz = ST.z + 40; const rails = [];
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; rails.push(V3(cx + Math.cos(a) * 12, 0, cz + Math.sin(a) * 9)); }
  rails.forEach((p, i) => { const q = rails[(i + 1) % rails.length]; cyl(0.08, 1.4, m.post, p.x, height(p.x, p.z) + 0.7, p.z, E.scene, 5); if (i === 5) return;
    const L = p.distanceTo(q); for (const y of [0.6, 1.2]) { const b = box(L, 0.08, 0.08, m.post, (p.x + q.x) / 2, height(p.x, p.z) + y, (p.z + q.z) / 2, E.scene); b.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x); }
    COLLIDERS.push({ x: p.x, z: p.z, r: 0.35 }); });
  TOWN.corral = V3(cx, 0, cz);
}

export function buildLowgate() {
  const m = mats();
  // north side (faces south, side -1)
  const N = [
    { x: -604, w: 14, sign: 'LIVERY', mat: m.woodD, door: false, sub: 'FEED · STALLS · SHOES' },
    { x: -584, w: 10, sign: 'DRY GOODS', mat: m.woodP },
    { x: -496, w: 10, sign: 'BATHS', mat: m.wood, neonSign: 'HOT', neonCol: '#ff7a3a' },
    { x: -480, w: 10, sign: 'ASSAY', mat: m.woodP, neon: 0x40e0ff },
    { x: -464, w: 9, mat: m.woodD, front: 0.8 },
    { x: -448, w: 10, sign: 'GUNSMITH', mat: m.wood, sub: 'REPAIRS · SHELLS' },
  ];
  // south side (faces north, side 1)
  const S = [
    { x: -600, w: 12, sign: 'SMITHY', mat: m.woodD },
    { x: -585, w: 9, sign: 'BARBER', mat: m.woodP, neonSign: 'SHAVE', neonCol: '#40e0ff' },
    { x: -568, w: 11, sign: 'SHERIFF', mat: m.wood, sub: 'LOWGATE · COMPANY PEACE OFFICE', fg: '#f0e0b0' },
    { x: -548, w: 14, sign: 'HOTEL MERIDIAN', mat: m.woodR, two: true, h: 7, front: 1.2, neon: 0xff40a0 },
    { x: -527, w: 10, sign: 'NOODLES', mat: m.woodP, neonSign: '麺 OPEN', neonCol: '#ff4f6a' },
    { x: -510, w: 11, sign: 'COMPANY STORE', mat: m.iron, neon: 0x7ae8ff, sub: 'SCRIP ONLY' },
    { x: -492, w: 9, mat: m.woodD, front: 0.8 },
    { x: -476, w: 10, sign: 'DOCTOR', mat: m.woodP, sub: 'TEETH PULLED' },
    { x: -458, w: 12, sign: 'FEED & SEED', mat: m.wood },
  ];
  for (const o of N) { o.side = -1; const r = shop(o); if (o.sign) TOWN.doors[o.sign] = r.door; }
  for (const o of S) { o.side = 1; const r = shop(o); if (o.sign) TOWN.doors[o.sign] = r.door; }
  saloon(-552); office(-522); chapel(-634, ST.z); liftYard(); streetLights(); backLots();
  // water tower and generator shed behind the north row
  const wt = new THREE.Group(); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) cyl(0.18, 9, m.post, a, 4.5, b, wt, 6);
  cyl(3, 4, m.woodD, 0, 11, 0, wt, 16); const cap = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.6, 16), m.iron); cap.position.y = 13.8; wt.add(cap);
  wt.position.set(-470, height(-470, 336), 336); E.scene.add(wt); COLLIDERS.push({ x: -470, z: 336, r: 3 });
  const gen = prop('portable_generator', 1.4); gen.position.set(-500, height(-500, 334), 334); E.scene.add(gen);
  // street clutter
  const r = rng(31);
  for (let i = 0; i < 26; i++) {
    const x = ST.x0 + 20 + r() * (ST.x1 - ST.x0 - 30), s = r() < 0.5 ? 1 : -1, z = ST.z + s * (ST.half + 0.4 + r() * 0.6);
    const n = ['wooden_barrels_01', 'wooden_crate_01', 'old_military_crate', 'metal_jerrycan', 'wooden_bucket_01'][i % 5];
    const o = prop(n, n === 'metal_jerrycan' || n === 'wooden_bucket_01' ? 1 : 1.1); o.position.set(x, height(x, z), z); o.rotation.y = r() * 6; E.scene.add(o);
    if (n !== 'wooden_bucket_01') COLLIDERS.push({ x, z, r: 0.5 });
  }
  // town lights follow the time of day
  E.add(() => {
    const night = E.nightK ?? 0; const cp = E.camera.position; const near = Math.hypot(cp.x - MAP.lowgate.x, cp.z - MAP.lowgate.z) < 420 || Math.hypot(cp.x - MAP.tower.x, cp.z - MAP.tower.z) < 300;
    for (const L of TOWN.lights) L.l.intensity = near ? (L.yard ? (TOWN.yardOn ? 70 : 0) : L.i * Math.max(0.15, night)) : 0;
    for (const w of TOWN.windows) w.emissiveIntensity = 0.1 + 0.75 * night;
    TOWN.bulbs.color.setRGB(1, 0.75, 0.44).multiplyScalar(0.2 + 2.4 * night);
  });
  TOWN.spots = {
    entryEast: V3(ST.x1 + 10, 0, ST.z), streetMid: V3(-535, 0, ST.z), office: TOWN.office.door, saloonDoor: TOWN.saloon.door, sheriff: TOWN.doors.SHERIFF,
    chapel: TOWN.chapel.door, yardGate: TOWN.yard.gate, livery: TOWN.doors.LIVERY,
  };
  return TOWN;
}
