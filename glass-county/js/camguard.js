// Keeps cutscene cameras from being blocked by walls, rocks, trees and props.
// Runs after every scripted camera move (E.preRender). For shots framed on characters it checks
// the line from each nearby head to the camera; if something is in the way it first swings the
// camera around the subject to a clear angle (kept for the rest of the shot), and failing that
// pulls the camera in front of the obstruction.
import { THREE, E, V3 } from './engine.js';
import { ACTORS } from './actor.js';
import { HORSES } from './horse.js';

const ray = new THREE.Raycaster();
let list = [], inst = [], mats = [], builtAt = -1e9, builtN = -1;
const tmpM = new THREE.Matrix4(), tmpMesh = new THREE.Mesh(), sph = new THREE.Sphere();

function rebuild() {
  const roots = new Set(); for (const a of ACTORS) roots.add(a.root); for (const h of HORSES) if (h.root) roots.add(h.root);
  list = []; inst = []; let n = 0; const ms = new Set();
  E.scene.traverse(o => {
    n++;
    if (!o.isMesh || o.isSkinnedMesh) return;
    for (let p = o; p; p = p.parent) if (roots.has(p) || p.userData.noOcclude) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.depthWrite === false || m.colorWrite === false) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const R = g.boundingSphere.radius; if (R > 300) return; // terrain, sky, rim walls
    ms.add(m);
    if (o.isInstancedMesh) { if (R < 0.25) return; inst.push({ o, ver: -1, s: null }); }
    else { o.updateWorldMatrix(true, false); sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (sph.radius < 0.3) return; list.push(o); }
  });
  mats = [...ms]; builtN = n; builtAt = E.time;
}
const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
function instSpheres(e) {
  const o = e.o; if (e.ver === o.instanceMatrix.version && e.s) return e.s;
  const g = o.geometry, c = g.boundingSphere.center, R = g.boundingSphere.radius, s = new Float32Array(o.count * 4);
  o.updateWorldMatrix(true, false);
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, tmpM); tmpM.premultiply(o.matrixWorld);
    sph.center.copy(c).applyMatrix4(tmpM); sph.radius = R * tmpM.getMaxScaleOnAxis();
    s[i * 4] = sph.center.x; s[i * 4 + 1] = sph.center.y; s[i * 4 + 2] = sph.center.z; s[i * 4 + 3] = sph.radius;
  }
  e.s = s; e.ver = o.instanceMatrix.version; return s;
}
// distance from `from` along the segment to the first obstruction (Infinity if clear)
export function hitDist(from, to) {
  if (E.time - builtAt > 2 || builtAt > E.time) rebuild();
  // test both faces: a head inside a tent or doorway sees the wall from behind
  const sides = mats.map(m => m.side); for (const m of mats) m.side = THREE.DoubleSide;
  try { return hitDist0(from, to); } finally { mats.forEach((m, i) => { m.side = sides[i]; }); }
}
function hitDist0(from, to) {
  const d = to.clone().sub(from), len = d.length(); if (len < 0.05) return Infinity; d.divideScalar(len);
  let best = Infinity;
  // ground between
  for (let i = 1; i <= 10; i++) { const k = i / 10, x = from.x + d.x * len * k, z = from.z + d.z * len * k, y = from.y + d.y * len * k; if (E.world.height(x, z) > y - 0.08) { best = len * (i - 1) / 10; break; } }
  ray.set(from, d); ray.near = 0.05; ray.far = Math.min(best, len);
  const vis = list.filter(visible);
  const h = ray.intersectObjects(vis, false); if (h.length) best = Math.min(best, h[0].distance);
  // instanced props: cull by per-instance sphere, then exact test
  for (const e of inst) {
    if (!visible(e.o)) continue; const s = instSpheres(e), o = e.o;
    for (let i = 0; i < o.count; i++) {
      const cx = s[i * 4] - from.x, cy = s[i * 4 + 1] - from.y, cz = s[i * 4 + 2] - from.z, r = s[i * 4 + 3];
      const along = cx * d.x + cy * d.y + cz * d.z; if (along < -r || along > Math.min(best, len) + r) continue;
      const px = cx - d.x * along, py = cy - d.y * along, pz = cz - d.z * along; if (px * px + py * py + pz * pz > r * r) continue;
      o.getMatrixAt(i, tmpM); tmpMesh.geometry = o.geometry; tmpMesh.material = o.material; tmpMesh.matrixWorld.multiplyMatrices(o.matrixWorld, tmpM);
      ray.far = Math.min(best, len); const out = []; tmpMesh.raycast(ray, out);
      for (const q of out) if (q.distance < best) best = q.distance;
    }
  }
  return best;
}

// is the line from a subject point to the camera clear, with a little room around the lens?
export function clearTo(h, c) { const d = c.distanceTo(h); if (d < 0.05) return true; const past = c.clone().sub(h).multiplyScalar((d + 0.3) / d).add(h); return hitDist(h, past) >= d + 0.25; }
// ---- the guard ----
let key = 0; export function newShot() { key++; }
const G = { key: -1, base: V3(), out: V3(1e9, 0, 0), rot: 0, lift: 0, pull: 0 };
export const camGuard = { on: true, debug: null };
function rotAbout(p, c, a, lift) { const dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(a), sn = Math.sin(a); return V3(c.x + dx * cs + dz * sn, p.y + lift, c.z - dx * sn + dz * cs); }

export function guard(look) {
  if (!camGuard.on || E.camMode !== 'cine') { G.key = -1; return; }
  const cam = E.camera.position;
  if (G.key !== key) { G.key = key; G.rot = 0; G.lift = 0; G.pull = 0; G.base.copy(cam); }
  else if (!cam.equals(G.out)) G.base.copy(cam); // the shot moved the camera this frame
  // subjects: heads of visible characters near what the camera is looking at
  const heads = [];
  for (const a of ACTORS) {
    if (!a.root.visible || !a.headPos) continue; const h = a.headPos();
    if (Math.hypot(h.x - look.x, h.z - look.z) < 3.2 && Math.abs(h.y - look.y) < 2.6 && h.distanceTo(G.base) > 0.6) heads.push(h);
  }
  // only ordinary character framing: not long-lens or scope views of distant people
  if (!heads.length || E.camera.fov < 18 || G.base.distanceTo(look) > 14) { G.out.copy(cam); return; }
  heads.sort((p, q) => p.distanceTo(look) - q.distanceTo(look));
  // nothing moved since last frame: keep last answer
  let sig = G.base.x * 7.1 + G.base.y * 3.3 + G.base.z * 5.7 + look.x * 1.9 + look.y * 2.3 + look.z * 4.1; for (const h of heads) sig += Math.round(h.x * 12) * 1.3 + Math.round(h.y * 12) * 2.9 + Math.round(h.z * 12) * 3.7;
  if (sig === G.sig && G.sigKey === key) { if (G.out.distanceToSquared(cam) > 1e-8) { cam.copy(G.out); E.camera.lookAt(look); } return; }
  G.sig = sig; G.sigKey = key;
  const centre = heads[0];
  const pts = heads.flatMap(h => [h, h.clone().add(V3(0, -0.55, 0))]);
  // and the middle of the frame around the main subject (left, right, above)
  const frame = c => { const f = centre.clone().sub(c); const d = f.length(); f.divideScalar(d); const r = V3(f.z, 0, -f.x).normalize(); const w = d * Math.tan(E.camera.fov * Math.PI / 360) * 0.55;
    return [centre.clone().addScaledVector(r, w * 1.4), centre.clone().addScaledVector(r, -w * 1.4), centre.clone().add(V3(0, w, 0))]; };
  const test = c => ({ clear: pts.every(h => clearTo(h, c)) && frame(c).every(q => clearTo(q, c)) });
  let c = rotAbout(G.base, centre, G.rot, G.lift); let r = test(c);
  if (!r.clear) {
    // swing round the subject (and up) to the nearest clear angle; keep it for the rest of the shot
    let found = null;
    for (const lift of [0, 0.5, 1.1]) {
      for (const a of [0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, Math.PI]) {
        const q = rotAbout(G.base, centre, a, lift); const gy = E.world.height(q.x, q.z) + 0.4; if (q.y < gy) q.y = gy;
        if (test(q).clear) { found = [a, lift]; break; }
      }
      if (found) break;
    }
    if (found) { G.rot = found[0]; G.lift = found[1]; c = rotAbout(G.base, centre, G.rot, G.lift); r = { clear: true }; }
    else if (G.rot || G.lift) { G.rot = 0; G.lift = 0; c = G.base.clone(); r = test(c); }
  }
  if (!r.clear) {
    // last resort: pull in front of whatever is in the way of the main subject
    const dist = centre.distanceTo(c), h = hitDist(centre, c.clone().sub(centre).multiplyScalar((dist + 0.3) / dist).add(centre));
    if (h < dist + 0.25) c = centre.clone().lerp(c, Math.max(0.7, h - 0.35) / dist);
  }
  const gy = E.world.height(c.x, c.z) + 0.3; if (c.y < gy) c.y = gy;
  if (c.distanceToSquared(cam) > 1e-8) { cam.copy(c); E.camera.lookAt(look); }
  G.out.copy(cam);
  if (camGuard.debug) camGuard.debug({ rot: G.rot, lift: G.lift, clear: r.clear, heads: heads.length });
}
