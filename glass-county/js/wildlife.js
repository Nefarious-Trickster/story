// Feral cattle: what's left of somebody's herd from before the walls. They graze in loose groups,
// spook at people and gunshots, and run hard when they do.
import { THREE, E, clamp, angDiff } from './engine.js';
import { A } from './assets.js';
import { G, TARGETS, fx } from './combat.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SCALE = 0.0030;
export const HERD = new Set();
const COATS = [[0x6a3a22, 0x2a1810], [0x8a5a34, 0x3a2416], [0x3a2a22, 0x1a1210], [0x9a7048, 0x4a3020]];

export class Steer {
  constructor(x, z, yaw = 0, o = {}) {
    this.model = SkeletonUtils.clone(A.g.Cow.scene); this.model.scale.setScalar(SCALE * (o.scale || 1));
    this.root = new THREE.Group(); this.root.add(this.model); E.scene.add(this.root);
    this.bones = {}; this.model.traverse(b => { if (b.isBone) this.bones[b.name] = b; });
    const [c1, c2] = COATS[o.coat ?? Math.floor(Math.random() * COATS.length)];
    this.model.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      // one rangy coat instead of the dairy patches: darker legs, face and tail, a paler belly
      const g = m.geometry = m.geometry.clone(); const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const names = m.skeleton.bones.map(b => b.name); const col = new Float32Array(p.count * 3); const a = new THREE.Color(c1), b = new THREE.Color(c2), t = new THREE.Color();
      let minY = 1e9, maxY = -1e9; for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
      for (let i = 0; i < p.count; i++) {
        let best = 0, bn = ''; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bn = names[si.getComponent(i, k)]; } }
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const hy = (y - minY) / (maxY - minY);
        const n = Math.sin(x * 0.05 + z * 0.03) * Math.sin(y * 0.04 - z * 0.02);
        t.copy(a).lerp(b, clamp(0.25 + n * 0.8, 0, 0.6));
        if (/LowLeg|Foot/.test(bn)) t.lerp(b, 0.75);
        if (/Head/.test(bn)) t.lerp(b, 0.35);
        if (/Tail/.test(bn)) t.copy(b);
        if (hy < 0.45 && /Body|Torso|Hips/.test(bn)) t.lerp(new THREE.Color(0xb89a78), 0.3);
        col.set([t.r, t.g, t.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide });
    });
    // long horns, so nobody mistakes them for somebody's milk cow
    const head = this.bones.Head;
    if (head) {
      this.root.updateMatrixWorld(true); const ws = head.getWorldScale(V3()).x; const s = 1 / ws; // horns sized in metres whatever the rig's units
      const hornM = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.6 });
      for (const side of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.5, 6), hornM); h.castShadow = true;
        h.position.set(side * 0.13 * s, 0.1 * s, 0.0); h.rotation.set(0, 0, -side * 1.2); h.scale.setScalar(s); head.add(h);
      }
    }
    this.mixer = new THREE.AnimationMixer(this.model); this.act = {};
    for (const c of A.g.Cow.animations) { const k = c.name.replace('Armature|', ''); this.act[k] = this.mixer.clipAction(c); }
    this.cur = null; this.play('Idle');
    this.yaw = yaw; this.root.rotation.y = yaw; this.setPos(x, z);
    this.hp = o.hp ?? 140; this.alive = true; this.radius = 0.75; this.height = 1.5; this.melee = false;
    this.spook = 0; this.from = null; this.wander = Math.random() * 6; this.goal = null; this.home = V3(x, 0, z); this.speed = 0;
    TARGETS.add(this); HERD.add(this);
    this._u = E.add(dt => this.update(dt));
  }
  get pos() { return this.root.position; }
  setPos(x, z) { this.root.position.set(x, E.world.height(x, z), z); }
  forward() { return V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  head() { return this.bones.Head ? this.bones.Head.getWorldPosition(V3()) : this.pos.clone().add(V3(0, 1.3, 0)); }
  partAt(p) { return p.distanceTo(this.head()) < 0.5 ? 'head' : 'body'; }
  play(n, o = {}) {
    const a = this.act[n]; if (!a || this.cur === a) return;
    a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!o.once; a.timeScale = o.speed ?? 1; a.play();
    if (this.cur) this.cur.crossFadeTo(a, o.fade ?? 0.3, false);
    this.cur = a;
  }
  alarm(from, t = 9) { for (const s of HERD) if (s.alive && s.pos.distanceTo(this.pos) < 40) { s.spook = Math.max(s.spook, t * (0.8 + Math.random() * 0.4)); s.from = from.clone(); } }
  damage(n, dir, part) {
    if (!this.alive) return;
    this.hp -= n; this.lastHit = { part, n };
    this.alarm(this.pos.clone().sub(dir.clone().multiplyScalar(20)), 12);
    if (this.hp <= 0) this.die(part);
  }
  die(part) {
    this.alive = false; TARGETS.delete(this); this.killedBy = part;
    this.play('Death', { once: true, fade: 0.12 }); this.speed = 0;
    if (this.onDie) this.onDie(this);
  }
  update(dt) {
    this.mixer.update(dt);
    if (!this.alive) { this.pos.y = E.world.height(this.pos.x, this.pos.z); return; }
    const P = G.player; const pp = P && (P.mounted ? P.mounted.pos : P.a.pos);
    if (pp) {
      const d = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
      const sense = P.mounted ? 34 : P.crouch ? 11 : 24;
      if (d < sense) this.alarm(pp, 8);
      if (G.noise && E.time - G.noise.t < 0.3 && G.noise.pos.distanceTo(this.pos) < 90) this.alarm(G.noise.pos, 10);
    }
    let want = 0, turn = 0;
    if (this.spook > 0) {
      this.spook -= dt;
      const away = Math.atan2(this.pos.x - this.from.x, this.pos.z - this.from.z) + Math.sin(E.time * 0.7 + this.pos.x) * 0.4;
      turn = clamp(angDiff(this.yaw, away), -2.2, 2.2); want = this.spook > 1.5 ? 8.5 : 3;
    } else {
      this.wander -= dt;
      if (this.wander <= 0) { this.wander = 5 + Math.random() * 9; this.goal = Math.random() < 0.55 ? null : this.home.clone().add(V3((Math.random() - 0.5) * 30, 0, (Math.random() - 0.5) * 30)); }
      if (this.goal) {
        const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z;
        if (Math.hypot(dx, dz) < 1.5) this.goal = null; else { turn = clamp(angDiff(this.yaw, Math.atan2(dx, dz)), -0.8, 0.8); want = 1.0; }
      }
    }
    this.speed += clamp(want - this.speed, -6 * dt, 4 * dt);
    this.yaw += turn * dt * (this.speed > 3 ? 1.4 : 1); this.root.rotation.y = this.yaw;
    const f = this.forward(); this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt;
    const q = this.pos.clone(); E.world.collide(q, 0.8); this.pos.x = q.x; this.pos.z = q.z;
    this.pos.y += (E.world.height(this.pos.x, this.pos.z) - this.pos.y) * Math.min(1, dt * 12);
    if (this.speed > 4.5) this.play('Run', { speed: this.speed / 7 }); else if (this.speed > 0.4) this.play('WalkSlow', { speed: this.speed / 0.9 }); else this.play('Idle');
    if (this.act.Run) this.act.Run.timeScale = Math.max(0.6, this.speed / 7);
  }
  dispose() { this.alive = false; TARGETS.delete(this); HERD.delete(this); E.remove(this._u); E.scene.remove(this.root); }
}
export function herd(n, x, z, spread = 14) {
  const out = []; for (let i = 0; i < n; i++) out.push(new Steer(x + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread, Math.random() * 6.28, { coat: i % 4, scale: 0.92 + Math.random() * 0.16 }));
  return out;
}
