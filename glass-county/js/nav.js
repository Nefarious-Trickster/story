// Navigation for scripted and AI characters: grid A* around buildings, walls and rocks,
// plus a mover that replans when blocked and hops free if it is truly wedged.
import { E, V3 } from './engine.js';
import { BOXES, COLLIDERS } from './world.js';
import { wallPush } from './rows.js';

// ---- spatial hash of static obstacles (rebuilt when obstacles are added) ----
const HC = 8; let hash = new Map(), nb = -1, nc = -1;
const hk = (i, j) => i * 100003 + j;
function rebuild() {
  hash = new Map(); nb = BOXES.length; nc = COLLIDERS.length;
  const put = (o, x, z, R) => {
    for (let i = Math.floor((x - R) / HC); i <= Math.floor((x + R) / HC); i++)
      for (let j = Math.floor((z - R) / HC); j <= Math.floor((z + R) / HC); j++) {
        const k = hk(i, j); let c = hash.get(k); if (!c) hash.set(k, c = []); c.push(o);
      }
  };
  for (const b of BOXES) put(b, b.x, b.z, b.R + 1);
  for (const c of COLLIDERS) put(c, c.x, c.z, c.r + 1);
}
const tmp = V3();
// is a body of radius r able to stand at x,z?
export function free(x, z, r = 0.35) {
  if (nb !== BOXES.length || nc !== COLLIDERS.length) rebuild();
  const cell = hash.get(hk(Math.floor(x / HC), Math.floor(z / HC)));
  if (cell) for (const o of cell) {
    if (o.hw !== undefined) {
      if (o.lowOnly) continue;
      const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > (o.R + r) * (o.R + r)) continue;
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
      if (Math.abs(lx) < o.hw + r && Math.abs(lz) < o.hd + r) return false;
    } else {
      const dx = x - o.x, dz = z - o.z, R = o.r + r; if (dx * dx + dz * dz < R * R) return false;
    }
  }
  tmp.set(x, 0, z); return !wallPush(tmp, r);
}
export function clearLine(ax, az, bx, bz, r = 0.35) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.3));
  for (let i = 1; i <= n; i++) { const k = i / n; if (!free(ax + (bx - ax) * k, az + (bz - az) * k, r)) return false; }
  return true;
}

// ---- A* on a local grid; returns [[x,z],...] ending at the goal (or nearest free spot), or null ----
export function findPath(ax, az, bx, bz, r = 0.35) {
  if (clearLine(ax, az, bx, bz, r)) return [[bx, bz]];
  const dist = Math.hypot(bx - ax, bz - az); if (dist > 220) return null;
  const C = dist > 70 ? 1.2 : dist > 25 ? 0.8 : 0.5, M = Math.min(45, 10 + dist * 0.6);
  const x0 = Math.min(ax, bx) - M, z0 = Math.min(az, bz) - M;
  const W = Math.ceil((Math.abs(bx - ax) + 2 * M) / C) + 1, H = Math.ceil((Math.abs(bz - az) + 2 * M) / C) + 1;
  const N = W * H; const st = new Int8Array(N); // 0 unknown, 1 free, 2 blocked
  const ok = i => { if (!st[i]) st[i] = free(x0 + (i % W) * C, z0 + Math.floor(i / W) * C, r + 0.05) ? 1 : 2; return st[i] === 1; };
  const idx = (x, z) => Math.max(0, Math.min(H - 1, Math.round((z - z0) / C))) * W + Math.max(0, Math.min(W - 1, Math.round((x - x0) / C)));
  const s = idx(ax, az); let g = idx(bx, bz);
  if (!ok(g)) { // nearest free cell to the goal
    let best = -1, bd = 1e9; const gi = g % W, gj = Math.floor(g / W);
    for (let rr = 1; rr < 12 && best < 0; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
      const i = gi + di, j = gj + dj; if (i < 0 || j < 0 || i >= W || j >= H) continue; const k = j * W + i;
      if (ok(k)) { const d = di * di + dj * dj; if (d < bd) { bd = d; best = k; } }
    }
    if (best < 0) return null; g = best;
  }
  const gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const gx = g % W, gz = Math.floor(g / W);
  const hf = k => { const dx = Math.abs(k % W - gx), dz = Math.abs(Math.floor(k / W) - gz); return (dx + dz + (1.4142 - 2) * Math.min(dx, dz)); };
  const heap = []; const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
  gs[s] = 0; push(s, hf(s)); let n = 0, found = false;
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (heap.length && n++ < 60000) {
    const k = pop(); if (closed[k]) continue; closed[k] = 1; if (k === g) { found = true; break; }
    const i = k % W, j = Math.floor(k / W);
    for (const [di, dj, c] of D) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni; if (closed[nk] || !ok(nk)) continue;
      if (di && dj && (!ok(j * W + ni) || !ok(nj * W + i))) continue; // no corner cutting
      const ng = gs[k] + c; if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; push(nk, ng + hf(nk)); }
    }
  }
  if (!found) return null;
  const cells = []; for (let k = g; k !== -1 && k !== s; k = from[k]) cells.push([x0 + (k % W) * C, z0 + Math.floor(k / W) * C]);
  cells.reverse();
  if (g === idx(bx, bz) && free(bx, bz, r)) cells[cells.length - 1] = [bx, bz];
  // string-pull
  const out = []; let cx = ax, cz = az, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1; while (j > i && !clearLine(cx, cz, cells[j][0], cells[j][1], r)) j--;
    out.push(cells[j]); cx = cells[j][0]; cz = cells[j][1]; i = j + 1;
  }
  return out;
}

// ---- mover: call step() every frame; it moves `pos` toward goal along a path ----
export class Mover {
  constructor(r = 0.3) { this.r = r; this.path = null; this.goal = V3(1e9, 0, 1e9); this.replanT = 0; this.chkT = 0; this.chk = V3(); this.stuck = 0; }
  reset() { this.path = null; this.stuck = 0; this.chkT = 0; }
  // returns the point to steer at (and keeps the path fresh)
  target(pos, goal, dt) {
    this.replanT -= dt;
    const moved = Math.hypot(goal.x - this.goal.x, goal.z - this.goal.z);
    if (!this.path || moved > (this.path.length > 1 ? 3 : 1.2) || this.replanT <= 0) {
      this.goal.set(goal.x, 0, goal.z); this.replanT = 2.5;
      const fp = findPath(pos.x, pos.z, goal.x, goal.z, this.r + 0.05); this.path = fp && fp.length ? fp : [[goal.x, goal.z]];
    }
    while (this.path.length > 1 && Math.hypot(this.path[0][0] - pos.x, this.path[0][1] - pos.z) < 0.6) this.path.shift();
    const t = this.path[0]; return V3(t[0], 0, t[1]);
  }
  // move an actor; returns remaining distance (to the goal, or to the closest reachable spot if the goal is inside something)
  step(a, goal, spd, dt, turn = 8) {
    const pos = a.pos; let d = Math.hypot(goal.x - pos.x, goal.z - pos.z);
    const t = this.target(pos, goal, dt);
    if (this.path.length === 1) d = Math.min(d, Math.hypot(t.x - pos.x, t.z - pos.z));
    if (d < 0.02) return d;
    const dx = t.x - pos.x, dz = t.z - pos.z, l = Math.hypot(dx, dz) || 1;
    a.face(t, turn, dt);
    const st = Math.min(l, spd * dt);
    pos.x += dx / l * st; pos.z += dz / l * st; E.world.collide(pos, this.r); pos.y = E.world.height(pos.x, pos.z);
    this.unstick(pos, spd, dt, goal);
    return d;
  }
  // progress watchdog: replan, then hop to the next free point on the path
  unstick(pos, spd, dt, goal) {
    this.chkT += dt; if (this.chkT < 0.8) return;
    const prog = Math.hypot(pos.x - this.chk.x, pos.z - this.chk.z); this.chk.copy(pos); this.chkT = 0;
    if (spd <= 0.2 || prog > spd * 0.8 * 0.3) { this.stuck = 0; return; }
    this.stuck++; this.path = null;
    if (this.stuck >= 3) { // wedged for ~2.4 s: hop toward the goal to the nearest free spot
      this.stuck = 0; const p = this.path = findPath(pos.x, pos.z, goal.x, goal.z, this.r + 0.05);
      const t = p && p[0] ? p[0] : [goal.x, goal.z];
      const dx = t[0] - pos.x, dz = t[1] - pos.z, l = Math.hypot(dx, dz) || 1, h = Math.min(l, 1.5);
      for (let k = 0; k < 8; k++) {
        const x = pos.x + dx / l * h + (k ? (Math.random() - 0.5) * k * 0.5 : 0), z = pos.z + dz / l * h + (k ? (Math.random() - 0.5) * k * 0.5 : 0);
        if (free(x, z, this.r)) { pos.x = x; pos.z = z; pos.y = E.world.height(x, z); break; }
      }
    }
  }
}
// near-free spot for placing someone (cutscene marks, spawns)
export function nearestFree(x, z, r = 0.35) {
  if (free(x, z, r)) return [x, z];
  for (let rr = 0.4; rr < 6; rr += 0.4) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; if (free(px, pz, r)) return [px, pz]; }
  return [x, z];
}
