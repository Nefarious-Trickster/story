import { THREE, E, clamp } from './engine.js';
import { A } from './assets.js';
import { MAP, rng, triMat } from './world.js';

// The Rows: a grid maze filling the band between the Basin and the rim.
// Walls sit on cell edges. h-walls run along x (between rows j and j+1), v-walls along z (between columns i and i+1).
const CELL = MAP.cell, N = Math.round(MAP.rim * 2 / CELL), O = -MAP.rim; // grid origin
const WALL_H = 40, WALL_T = 1.6;
export const ROWS = { N, CELL, O, walls: [], movers: [], grid: new Map(), lights: [] };
const cx = i => O + (i + 0.5) * CELL;
export const cellOf = (x, z) => [Math.floor((x - O) / CELL), Math.floor((z - O) / CELL)];
export const cellCenter = (i, j) => new THREE.Vector3(cx(i), 0, cx(j));
const inRows = (i, j) => { if (i < 0 || j < 0 || i >= N || j >= N) return false; const x = cx(i), z = cx(j); return Math.max(Math.abs(x), Math.abs(z)) > MAP.inner; };

function generate() {
  const r = rng(1234);
  // open[i][j] bitmask: 1 = east open, 2 = south(+z) open
  const open = new Uint8Array(N * N); const seen = new Uint8Array(N * N);
  const k = (i, j) => i * N + j;
  const nb = (i, j) => [[i + 1, j, 1, 0], [i - 1, j, 1, 1], [i, j + 1, 2, 0], [i, j - 1, 2, 1]];
  // iterative DFS
  let start = cellOf(MAP.gate.x, MAP.gate.z - 10);
  const stack = [start]; seen[k(...start)] = 1;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const opts = nb(i, j).filter(([a, b]) => inRows(a, b) && !seen[k(a, b)]);
    if (!opts.length) { stack.pop(); continue; }
    const [a, b, bit, back] = opts[Math.floor(r() * opts.length)];
    if (bit === 1) open[k(back ? a : i, j)] |= 1; else open[k(i, back ? b : j)] |= 2;
    seen[k(a, b)] = 1; stack.push([a, b]);
  }
  // rows cells not reached (other loops of the band) — run DFS from them too
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (inRows(i, j) && !seen[k(i, j)]) {
    const st = [[i, j]]; seen[k(i, j)] = 1;
    while (st.length) {
      const [a0, b0] = st[st.length - 1];
      const opts = nb(a0, b0).filter(([a, b]) => inRows(a, b) && !seen[k(a, b)]);
      if (!opts.length) { st.pop(); continue; }
      const [a, b, bit, back] = opts[Math.floor(r() * opts.length)];
      if (bit === 1) open[k(back ? a : a0, b0)] |= 1; else open[k(a0, back ? b : b0)] |= 2;
      seen[k(a, b)] = 1; st.push([a, b]);
    }
  }
  // loops: knock out ~12% of remaining interior walls
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
    if (!inRows(i, j)) continue;
    if (inRows(i + 1, j) && r() < 0.12) open[k(i, j)] |= 1;
    if (inRows(i, j + 1) && r() < 0.12) open[k(i, j)] |= 2;
  }
  // scripted openings: the Gate corridor and the salvage yard (a 3x3 clearing)
  const [gi, gj] = cellOf(MAP.gate.x, MAP.gate.z + 4);
  for (let j = gj - 1; j >= gj - 7; j--) open[k(gi, j)] |= 2; // corridor north from the gate (toward -z)
  open[k(gi, gj - 1)] |= 2;
  const [si, sj] = cellOf(MAP.salvage.x, MAP.salvage.z);
  for (let i = si - 1; i <= si + 1; i++) for (let j = sj - 1; j <= sj + 1; j++) { if (i < si + 1) open[k(i, j)] |= 1; if (j < sj + 1) open[k(i, j)] |= 2; }
  return { open, k, gate: [gi, gj] };
}

export function buildRows() {
  const { open, k, gate } = generate();
  const walls = ROWS.walls;
  const add = (x, z, alongX, tag) => { const w = { x, z, alongX, h: WALL_H, tag, idx: walls.length, base: new THREE.Vector3(x, 0, z) }; walls.push(w); ROWS.grid.set(`${alongX ? 'h' : 'v'}${Math.round(x)}_${Math.round(z)}`, w); return w; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const here = inRows(i, j);
    // east edge (v-wall at x = O + (i+1)*CELL)
    if (i < N - 1) { const there = inRows(i + 1, j); if ((here || there) && !(here && there && (open[k(i, j)] & 1))) { if (!(isGate(i, j, gate) || isGate(i + 1, j, gate)) || !(here !== there)) add(O + (i + 1) * CELL, cx(j), false); } }
    if (j < N - 1) { const there = inRows(i, j + 1); if ((here || there) && !(here && there && (open[k(i, j)] & 2))) { if (!((isGate(i, j, gate) || isGate(i, j + 1, gate)) && here !== there)) add(cx(i), O + (j + 1) * CELL, true); } }
  }
  // the rim: one continuous outer wall, taller
  const rimM = triMat(A.tex.concrete_slab_wall_d, 1 / 9, 0x9a958c);
  for (const [x, z, w, d] of [[0, -MAP.rim, MAP.rim * 2, 4], [0, MAP.rim, MAP.rim * 2, 4], [-MAP.rim, 0, 4, MAP.rim * 2], [MAP.rim, 0, 4, MAP.rim * 2]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 70, d), rimM); m.position.set(x, 35, z); m.castShadow = m.receiveShadow = true; E.scene.add(m);
  }
  // pick movers: about one wall in seven can slide one slot along its own axis
  const r = rng(99);
  for (const w of walls) {
    if (r() > 0.16) continue;
    if (Math.hypot(w.x - MAP.salvage.x, w.z - MAP.salvage.z) < 70 || (Math.abs(w.x - MAP.gate.x) < 30 && w.z > MAP.salvage.z && w.z < MAP.gate.z + 20)) continue;
    const step = CELL * (r() < 0.5 ? 1 : -1);
    const tx = w.x + (w.alongX ? step : 0), tz = w.z + (w.alongX ? 0 : step);
    if (Math.max(Math.abs(tx), Math.abs(tz)) < MAP.inner + CELL || Math.max(Math.abs(tx), Math.abs(tz)) > MAP.rim - CELL) continue;
    if (ROWS.grid.has(`${w.alongX ? 'h' : 'v'}${Math.round(tx)}_${Math.round(tz)}`)) continue;
    w.mover = { from: new THREE.Vector3(w.x, 0, w.z), to: new THREE.Vector3(tx, 0, tz), t: 0, goal: 0 }; ROWS.movers.push(w);
  }
  // render: one instanced mesh for all walls (+ a darker cap strip with beacons)
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = wallMat();
  const im = new THREE.InstancedMesh(geo, mat, walls.length + 48); im.castShadow = im.receiveShadow = true;
  ROWS.mesh = im; ROWS.m4 = new THREE.Matrix4(); ROWS.spare = walls.length;
  for (const w of walls) setWall(w);
  for (let i = walls.length; i < walls.length + 48; i++) im.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  ROWS.add = add;
  im.instanceMatrix.needsUpdate = true; E.scene.add(im);
  // beacon lights on top of every 3rd wall: small emissive boxes (instanced). They turn red at the bell.
  const bgeo = new THREE.BoxGeometry(0.5, 0.35, 0.5);
  ROWS.beaconMat = new THREE.MeshBasicMaterial({ color: 0x3ad0e0, fog: false });
  const bl = walls.filter((w, i) => i % 3 === 0);
  const bim = new THREE.InstancedMesh(bgeo, ROWS.beaconMat, bl.length);
  bl.forEach((w, i) => { ROWS.m4.makeTranslation(w.x, WALL_H + 0.2, w.z); bim.setMatrixAt(i, ROWS.m4); });
  E.scene.add(bim);
  // stencilled panel numbers would need textures; instead painted stripes near the base (company hazard band)
  E.add(updateMovers);
  return ROWS;
}
function wallMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xc8c0b4, roughness: 0.9, emissive: 0x000000 });
  m.onBeforeCompile = sh => {
    sh.uniforms.tT = { value: A.tex.concrete_slab_wall_d }; sh.uniforms.uStrip = ROWS.strip = { value: new THREE.Color(0x2ab8c8) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW2;varying vec3 vN2;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wp2=instanceMatrix*vec4(transformed,1.); vW2=(modelMatrix*wp2).xyz; vN2=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tT; uniform vec3 uStrip; varying vec3 vW2; varying vec3 vN2;
      float h1(float x){return fract(sin(x*127.1)*43758.5);}
      float vn1(float x){float i=floor(x),f=fract(x);return mix(h1(i),h1(i+1.),f*f*(3.-2.*f));}`)
      .replace('#include <map_fragment>', `
        vec3 an=abs(vN2); float along = an.x>an.z ? vW2.z : vW2.x; float y=vW2.y;
        vec2 uv = an.y>.5 ? vW2.xz : vec2(along, y);
        vec3 c = texture2D(tT, uv/6.).rgb;
        // cast panels: 4m wide, 5m tall; seams darker, each panel slightly different tone
        float px=floor(along/4.), py=floor(y/5.); float tone=.88+.2*h1(px*7.+py*13.);
        float sx=smoothstep(.0,.06,abs(fract(along/4.)-.5)*2.-.94), sy=smoothstep(.0,.05,abs(fract(y/5.)-.5)*2.-.95);
        c*=tone*(1.-.45*max(sx,sy));
        // grime near the base, rust streaks running down from bolts
        c*=mix(.55,1.,smoothstep(.0,4.,y));
        float st=vn1(along*1.7)*vn1(along*.31+3.); c=mix(c,c*vec3(.75,.5,.35),smoothstep(.55,.9,st)*smoothstep(40.,20.,y)*.8);
        // bolt rows
        c*=1.-.5*step(.97,1.-abs(fract(y/5.)-.12)*8.)*step(.8,fract(along/1.))*0.;
        diffuseColor.rgb*=c;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uStrip * (smoothstep(37.6,37.8,vW2.y)-smoothstep(38.1,38.3,vW2.y)) * step(an.y,.5) * 2.5;`);
  };
  return m;
}
function isGate(i, j, gate) { return i === gate[0] && j === gate[1]; }
function setWall(w) {
  const p = w.mover ? w.mover.from.clone().lerp(w.mover.to, ease(w.mover.t)) : w.base;
  w.x = p.x; w.z = p.z;
  ROWS.m4.compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion(), w.alongX ? new THREE.Vector3(CELL + WALL_T, w.h, WALL_T) : new THREE.Vector3(WALL_T, w.h, CELL + WALL_T));
  ROWS.mesh.setMatrixAt(w.idx, ROWS.m4);
}
const ease = t => t * t * (3 - 2 * t);
ROWS.moving = 0;
function updateMovers(dt) {
  let any = false, n = 0;
  for (const w of ROWS.movers) {
    const m = w.mover; if (m.t === m.goal) continue;
    m.t = m.goal > m.t ? Math.min(m.goal, m.t + dt / (m.dur || 14)) : Math.max(m.goal, m.t - dt / (m.dur || 14));
    setWall(w); any = true; n++;
  }
  if (any) ROWS.mesh.instanceMatrix.needsUpdate = true;
  ROWS.moving = n;
}
// the bell: walls within radius of a point start sliding (toggle). Returns count.
export function shiftRows(center, radius = 260, dur = 14) {
  let n = 0;
  for (const w of ROWS.movers) {
    if (Math.hypot(w.x - center.x, w.z - center.z) > radius) continue;
    w.mover.goal = w.mover.goal ? 0 : 1; w.mover.dur = dur * (0.8 + Math.random() * 0.5); n++;
  }
  return n;
}
// a scripted mover: wall slot at (x,z) slides to (tx,tz); creates the wall if missing
export function addMover(x, z, alongX, tx, tz, t = 0) {
  let w = ROWS.grid.get(`${alongX ? 'h' : 'v'}${Math.round(x)}_${Math.round(z)}`);
  if (w && w.mover) return w;
  if (!w) { w = ROWS.add(x, z, alongX); w.idx = ROWS.spare++; ROWS.walls.length = Math.max(ROWS.walls.length, 0); }
  w.mover = { from: new THREE.Vector3(x, 0, z), to: new THREE.Vector3(tx, 0, tz), t, goal: t }; ROWS.movers.push(w); setWall(w); ROWS.mesh.instanceMatrix.needsUpdate = true;
  return w;
}
export function setBeacons(color) { ROWS.beaconMat.color.set(color); if (ROWS.strip) ROWS.strip.value.set(color); }

// ---------- collision ----------
// push a circle (p, rad) out of nearby walls; returns true if hit
export function wallPush(p, rad) {
  { const m = Math.max(Math.abs(p.x), Math.abs(p.z)); if (m < MAP.inner - CELL * 2 || m > MAP.half + 40) return false; } // outside the Basin altogether (Meridian): no Rows
  let hit = false;
  const lim = MAP.rim - 3 - rad;
  if (p.x > lim) { p.x = lim; hit = true; } if (p.x < -lim) { p.x = -lim; hit = true; }
  if (p.z > lim) { p.z = lim; hit = true; } if (p.z < -lim) { p.z = -lim; hit = true; }
  for (const w of nearWalls(p.x, p.z, CELL * 1.6)) {
    const hx = w.alongX ? (CELL + WALL_T) / 2 : WALL_T / 2, hz = w.alongX ? WALL_T / 2 : (CELL + WALL_T) / 2;
    const dx = p.x - w.x, dz = p.z - w.z;
    const qx = clamp(dx, -hx, hx), qz = clamp(dz, -hz, hz);
    const ex = dx - qx, ez = dz - qz, d2 = ex * ex + ez * ez;
    if (d2 < rad * rad) {
      hit = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (rad - d) / d; p.x += ex * k; p.z += ez * k; }
      else { // centre inside the box: push out along the smaller axis
        const px = hx - Math.abs(dx) + rad, pz = hz - Math.abs(dz) + rad;
        if (px < pz) p.x += Math.sign(dx || 1) * px; else p.z += Math.sign(dz || 1) * pz;
      }
    }
  }
  return hit;
}
// walls near a point (static + movers)
export function nearWalls(x, z, R) {
  const out = []; const [ci, cj] = cellOf(x, z);
  for (let i = ci - 1; i <= ci + 2; i++) for (let j = cj - 1; j <= cj + 2; j++) {
    const ex = O + i * CELL, ez = O + j * CELL;
    const a = ROWS.grid.get(`v${Math.round(ex)}_${Math.round(cx(j))}`); if (a && !a.mover) out.push(a);
    const b = ROWS.grid.get(`h${Math.round(cx(i))}_${Math.round(ez)}`); if (b && !b.mover) out.push(b);
  }
  for (const w of ROWS.movers) if (Math.abs(w.x - x) < R + CELL && Math.abs(w.z - z) < R + CELL) out.push(w);
  return out;
}
// line of sight test through walls (2D, sampled)
export function wallBlocks(a, b) {
  if (Math.max(Math.abs(a.x), Math.abs(a.z), Math.abs(b.x), Math.abs(b.z)) < MAP.inner - CELL) return false;
  if (Math.min(Math.max(Math.abs(a.x), Math.abs(a.z)), Math.max(Math.abs(b.x), Math.abs(b.z))) > MAP.half + 40) return false;
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 2), p = new THREE.Vector3();
  for (let s = 1; s < n; s++) {
    p.lerpVectors(a, b, s / n); if (p.y > WALL_H) continue;
    const q = p.clone(); if (wallPush(q, 0.05)) return true;
  }
  return false;
}
// for camera: raycast-ish segment vs walls using the same sampling, returns fraction (1 = clear)
export function wallClearFrac(a, b) {
  const d = a.distanceTo(b), n = Math.max(2, Math.ceil(d / 0.5)), p = new THREE.Vector3();
  for (let s = 1; s <= n; s++) { p.lerpVectors(a, b, s / n); if (p.y > WALL_H) continue; const q = p.clone(); if (wallPush(q, 0.25)) return (s - 1) / n; }
  return 1;
}

// ---------- editing and route-finding (Chapter IV) ----------
// take a wall out of the maze for good (a fallen panel, a cleared yard)
export function removeWall(w) {
  if (w.gone) return; w.gone = true;
  ROWS.grid.delete(`${w.alongX ? 'h' : 'v'}${Math.round(w.base.x)}_${Math.round(w.base.z)}`);
  const i = ROWS.movers.indexOf(w); if (i >= 0) ROWS.movers.splice(i, 1); w.mover = null;
  ROWS.mesh.setMatrixAt(w.idx, new THREE.Matrix4().makeScale(0, 0, 0)); ROWS.mesh.instanceMatrix.needsUpdate = true;
}
// remove every wall whose centre lies inside the rectangle
export function clearRect(x0, z0, x1, z1) {
  let n = 0;
  for (const w of [...ROWS.grid.values(), ...ROWS.movers]) {
    if (w.gone) continue;
    const xs = [w.base.x, w.mover ? w.mover.to.x : w.base.x], zs = [w.base.z, w.mover ? w.mover.to.z : w.base.z];
    if (xs.some((x, k) => x > x0 && x < x1 && zs[k] > z0 && zs[k] < z1)) { removeWall(w); n++; }
  }
  return n;
}
export function wallAt(x, z, alongX) { return ROWS.grid.get(`${alongX ? 'h' : 'v'}${Math.round(x)}_${Math.round(z)}`); }
ROWS.solid = new Set(); // cells nothing can walk through (buildings set into the Rows)
// shortest walkable path between two points through the maze as it stands right now.
// Returns waypoints (cell centres at each turn), or null if the walls have closed it off.
export function route(from, to, o = {}) {
  const blocked = new Set();
  for (const w of ROWS.grid.values()) if (!w.mover && !w.gone) blocked.add(`${w.alongX ? 'h' : 'v'}${Math.round(w.x)}_${Math.round(w.z)}`);
  for (const w of ROWS.movers) {
    const m = w.mover; const at = [];
    if (m.t < 0.98 || m.goal < 0.5) at.push(m.from); if (m.t > 0.02 || m.goal > 0.5) at.push(m.to);
    for (const p of at) blocked.add(`${w.alongX ? 'h' : 'v'}${Math.round(p.x)}_${Math.round(p.z)}`);
  }
  const [si, sj] = cellOf(from.x, from.z), [ti, tj] = cellOf(to.x, to.z);
  const K = (i, j) => i * N + j; const prev = new Int32Array(N * N).fill(-1); prev[K(si, sj)] = K(si, sj);
  const q = [[si, sj]]; let found = false;
  const lim = o.box || [0, 0, N - 1, N - 1];
  for (let h = 0; h < q.length; h++) {
    const [i, j] = q[h]; if (i === ti && j === tj) { found = true; break; }
    const steps = [
      [i + 1, j, `v${Math.round(O + (i + 1) * CELL)}_${Math.round(cx(j))}`], [i - 1, j, `v${Math.round(O + i * CELL)}_${Math.round(cx(j))}`],
      [i, j + 1, `h${Math.round(cx(i))}_${Math.round(O + (j + 1) * CELL)}`], [i, j - 1, `h${Math.round(cx(i))}_${Math.round(O + j * CELL)}`]];
    for (const [a, b, key] of steps) {
      if (a < lim[0] || b < lim[1] || a > lim[2] || b > lim[3] || prev[K(a, b)] >= 0 || blocked.has(key) || ROWS.solid.has(K(a, b))) continue;
      prev[K(a, b)] = K(i, j); q.push([a, b]);
    }
  }
  if (!found) return null;
  const cells = []; let c = K(ti, tj); while (c !== K(si, sj)) { cells.push([Math.floor(c / N), c % N]); c = prev[c]; } cells.push([si, sj]); cells.reverse();
  // keep the corners only
  const out = [];
  for (let n = 1; n < cells.length; n++) {
    const last = n === cells.length - 1; const [a, b] = cells[n];
    if (last) { out.push([to.x, to.z]); break; }
    const [pa, pb] = cells[n - 1], [na, nb2] = cells[n + 1];
    if (a - pa !== na - a || b - pb !== nb2 - b) out.push([cx(a), cx(b)]);
  }
  return out;
}
export const cellKey = (x, z) => { const [i, j] = cellOf(x, z); return i * N + j; };
export { WALL_H };
