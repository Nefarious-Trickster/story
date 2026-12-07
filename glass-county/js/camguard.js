// Keeps cutscene cameras from being blocked by walls, rocks, trees and props.
// Runs after every scripted camera move (E.preRender). For shots framed on characters it checks
// the line from each nearby head to the camera; if something is in the way it first swings the
// camera around the subject to a clear angle (kept for the rest of the shot), and failing that
// pulls the camera in front of the obstruction.
import { THREE, E, V3 } from './engine.js';
import { ACTORS } from './actor.js';
import { HORSES } from './horse.js';

const ray = new THREE.Raycaster();
export const camGuard = { on: true, debug: null, rebuilds: 0, rebuildMs: 0 };
const tmpM = new THREE.Matrix4(), tmpMesh = new THREE.Mesh(), sph = new THREE.Sphere();
// Occluders live in a 2D grid of 8 m cells: entry = mesh (+ instance index), world bounding sphere.
const CS = 8;
let ents = [], grid = new Map(), insts = [], builtAt = -1e9, builtReal = -1e9, builtN = -1, stamp = new Uint32Array(0), stampN = 1;
const ck = (i, j) => i * 73856093 ^ j * 19349663;
function put(id, x, z, r) {
  for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) {
    const k = ck(i, j); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(id);
  }
}
function rebuild() {
  const t0 = performance.now(); camGuard.rebuilds++;
  const roots = new Set(); for (const a of ACTORS) roots.add(a.root); for (const h of HORSES) if (h.root) roots.add(h.root);
  ents = []; grid = new Map(); insts = [];
  E.scene.updateMatrixWorld();
  E.scene.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    for (let p = o; p; p = p.parent) if (roots.has(p) || p.userData.noOcclude) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.depthWrite === false || m.colorWrite === false) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const R = g.boundingSphere.radius; if (R > 300) return; // terrain, sky, rim walls
    if (o.isInstancedMesh) {
      if (R < 0.25) return; insts.push([o, o.instanceMatrix.version]);
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, tmpM); tmpM.premultiply(o.matrixWorld); sph.center.copy(g.boundingSphere.center).applyMatrix4(tmpM); sph.radius = R * tmpM.getMaxScaleOnAxis();
        const id = ents.length; ents.push({ o, i, x: sph.center.x, y: sph.center.y, z: sph.center.z, r: sph.radius }); put(id, sph.center.x, sph.center.z, sph.radius);
      }
    } else {
      sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (sph.radius < 0.3) return;
      const id = ents.length; ents.push({ o, i: -1, x: sph.center.x, y: sph.center.y, z: sph.center.z, r: sph.radius }); put(id, sph.center.x, sph.center.z, sph.radius);
    }
  });
  stamp = new Uint32Array(ents.length); builtAt = E.time; builtReal = performance.now(); camGuard.rebuildMs += builtReal - t0;
}
function fresh() {
  // the scene changed (props added or removed): rebuild, but not more than about once a second,
  // since tracers, dust and sparks come and go all the time
  const n = E.scene.children.length, since = performance.now() - builtReal;
  if (builtReal < 0 || builtAt > E.time || ((n !== builtN || E.time - builtAt > 20) && since > 1200)) { builtN = n; return rebuild(); }
  if (since > 300) for (const [o, v] of insts) if (o.instanceMatrix.version !== v) return rebuild(); // moving walls
}
const visible = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const hits = [];
// distance from `from` along the segment to the first obstruction (Infinity if clear)
export function hitDist(from, to) {
  fresh();
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz); if (len < 0.05) return Infinity;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  let best = Infinity;
  // ground between
  for (let i = 1; i <= 10; i++) { const k = i / 10; if (E.world.height(from.x + dx * k, from.z + dz * k) > from.y + dy * k - 0.08) { best = len * (i - 1) / 10; break; } }
  ray.set(from, V3(ux, uy, uz)); ray.near = 0.05;
  if (++stampN > 4e9) { stamp.fill(0); stampN = 1; }
  const steps = Math.max(1, Math.ceil(len / (CS * 0.5)));
  for (let s = 0; s <= steps; s++) {
    const k = s / steps, ci = Math.floor((from.x + dx * k) / CS), cj = Math.floor((from.z + dz * k) / CS);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const c = grid.get(ck(ci + di, cj + dj)); if (!c) continue;
      for (const id of c) {
        if (stamp[id] === stampN) continue; stamp[id] = stampN;
        const e = ents[id]; const cx = e.x - from.x, cy = e.y - from.y, cz = e.z - from.z;
        const along = cx * ux + cy * uy + cz * uz; if (along < -e.r || along > Math.min(best, len) + e.r) continue;
        const px = cx - ux * along, py = cy - uy * along, pz = cz - uz * along; if (px * px + py * py + pz * pz > e.r * e.r) continue;
        if (!visible(e.o)) continue;
        const o = e.o, m = Array.isArray(o.material) ? o.material[0] : o.material, side = m.side; m.side = THREE.DoubleSide; // a head inside a tent sees the wall from behind
        ray.far = Math.min(best, len); hits.length = 0;
        if (e.i < 0) o.raycast(ray, hits);
        else { o.getMatrixAt(e.i, tmpM); tmpMesh.geometry = o.geometry; tmpMesh.material = o.material; tmpMesh.matrixWorld.multiplyMatrices(o.matrixWorld, tmpM); tmpMesh.raycast(ray, hits); }
        m.side = side;
        for (const q of hits) if (q.distance < best) best = q.distance;
      }
    }
  }
  return best;
}

// is the line from a subject point to the camera clear, with a little room around the lens?
export function clearTo(h, c) { const d = c.distanceTo(h); if (d < 0.05) return true; const past = c.clone().sub(h).multiplyScalar((d + 0.3) / d).add(h); return hitDist(h, past) >= d + 0.25; }
// ---- the guard ----
let key = 0; export function newShot() { key++; }
const G = { key: -1, base: V3(), out: V3(1e9, 0, 0), rot: 0, lift: 0, pull: 0 };

function rotAbout(p, c, a, lift) { const dx = p.x - c.x, dz = p.z - c.z, cs = Math.cos(a), sn = Math.sin(a); return V3(c.x + dx * cs + dz * sn, p.y + lift, c.z - dx * sn + dz * cs); }

export function guard(look) {
  if (!camGuard.on || E.camMode !== 'cine') { G.key = -1; return; }
  const cam = E.camera.position;
  if (G.key !== key) { G.key = key; G.rot = 0; G.lift = 0; G.pull = 0; G.searchAt = 0; G.base.copy(cam); }
  else if (!cam.equals(G.out)) G.base.copy(cam); // the shot moved the camera this frame
  // subjects: heads of visible characters near what the camera is looking at
  const heads = [], subj = new Set();
  for (const a of ACTORS) {
    if (!a.root.visible || !a.headPos) continue; const h = a.headPos();
    if (Math.hypot(h.x - look.x, h.z - look.z) < 3.2 && Math.abs(h.y - look.y) < 2.6 && h.distanceTo(G.base) > 0.6) { heads.push(h); subj.add(a); }
  }
  // only ordinary character framing: not long-lens or scope views of distant people
  const far = G.base.distanceTo(look); // long shots: only the faces need a clear line, not the whole frame
  if (!heads.length || E.camera.fov < 18 || far > 45) { G.out.copy(cam); return; }
  heads.sort((p, q) => p.distanceTo(look) - q.distanceTo(look));
  // nothing moved since last frame: keep last answer
  let sig = G.base.x * 7.1 + G.base.y * 3.3 + G.base.z * 5.7 + look.x * 1.9 + look.y * 2.3 + look.z * 4.1; for (const h of heads) sig += Math.round(h.x * 12) * 1.3 + Math.round(h.y * 12) * 2.9 + Math.round(h.z * 12) * 3.7;
  if (sig === G.sig && G.sigKey === key) { if (G.out.distanceToSquared(cam) > 1e-8) { cam.copy(G.out); E.camera.lookAt(look); } return; }
  G.sig = sig; G.sigKey = key;
  const centre = heads[0];
  const pts = [centre, centre.clone().add(V3(0, -0.55, 0)), ...heads.slice(1, 4)];
  // people who aren't in the shot but stand between the camera and the speaker
  const others = []; for (const a of ACTORS) if (a.root.visible && !subj.has(a) && a.pos.distanceTo(centre) < 16) others.push(a.pos);
  const horses = []; for (const h of HORSES) if (h.root && h.root.visible && h.pos.distanceTo(centre) < 16 && !(h.rider && subj.has(h.rider))) horses.push([h.pos, h.forward()]);
  const byst = c => {
    for (let i = 1; i < 10; i++) {
      const k = i / 10, x = centre.x + (c.x - centre.x) * k, y = centre.y + (c.y - centre.y) * k, z = centre.z + (c.z - centre.z) * k;
      for (const p of others) if (Math.hypot(x - p.x, z - p.z) < 0.4 && y > p.y && y < p.y + 1.9) return true;
      for (const [p, f] of horses) { const dx = x - p.x, dz = z - p.z, al = Math.max(-1.1, Math.min(1.6, dx * f.x + dz * f.z)); if (Math.hypot(dx - f.x * al, dz - f.z * al) < 0.5 && y > p.y + 0.4 && y < p.y + 2.2) return true; }
    }
    return false;
  };
  // and the middle of the frame around the main subject (left, right, above)
  const frame = c => { const f = centre.clone().sub(c); const d = f.length(); f.divideScalar(d); const r = V3(f.z, 0, -f.x).normalize(); const w = d * Math.tan(E.camera.fov * Math.PI / 360) * 0.55;
    return [centre.clone().addScaledVector(r, w * 1.4), centre.clone().addScaledVector(r, -w * 1.4), centre.clone().add(V3(0, w, 0))]; };
  const test = c => ({ clear: !byst(c) && pts.every(h => clearTo(h, c)) && (far > 14 || frame(c).every(q => clearTo(q, c))) });
  let c = rotAbout(G.base, centre, G.rot, G.lift); let r = test(c);
  const now = performance.now();
  if (!r.clear && now - (G.searchAt || 0) > 500) {
    G.searchAt = now;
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
