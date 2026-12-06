// Tickers: dog-sized Company crawlers that live in the deep Rows. Six legs, one red eye, they come in groups.
import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { AU } from './audio.js';
import { G, TARGETS, fx, pan } from './combat.js';

const steel = new THREE.MeshStandardMaterial({ color: 0x4a4c50, metalness: 0.8, roughness: 0.4 });
const dark = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.6, roughness: 0.6 });
const rust = new THREE.MeshStandardMaterial({ color: 0x6a4a32, metalness: 0.4, roughness: 0.8 });
export const TICKERS = new Set();

export class Ticker {
  constructor(x, z, yaw = 0, o = {}) {
    this.root = new THREE.Group(); E.scene.add(this.root);
    this.body = new THREE.Group(); this.root.add(this.body);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 6), steel); shell.scale.set(1, 0.5, 1.35); this.body.add(shell);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.7), rust); plate.position.y = 0.2; this.body.add(plate);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.26), dark); head.position.set(0, 0.04, 0.6); this.body.add(head);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 })); eye.position.set(0, 0.06, 0.74); this.body.add(eye); this.eyeM = eye.material;
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.26), dark); m.position.set(s * 0.12, -0.04, 0.82); m.rotation.y = -s * 0.3; this.body.add(m); } // mandibles
    this.legs = [];
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1, k = i % 3; const g = new THREE.Group(); g.position.set(side * 0.3, 0, 0.32 - k * 0.32); this.body.add(g);
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), steel); up.position.x = side * 0.2; up.rotation.z = side * 0.6; g.add(up);
      const lo = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), dark); lo.position.set(side * 0.38, -0.14, 0); g.add(lo);
      this.legs.push({ g, side, ph: (k % 2 ? Math.PI : 0) + (side > 0 ? Math.PI : 0) });
    }
    this.root.traverse(m => { if (m.isMesh) m.castShadow = true; });
    this.root.position.set(x, E.world.height(x, z) + 0.36, z); this.yaw = yaw;
    this.hp = o.hp ?? 28; this.alive = true; this.radius = 0.45; this.height = 0.7; this.melee = true; this.dmg = o.dmg ?? 9;
    this.speed = 0; this.alert = !!o.alert; this.t = rand(0, 3); this.bite = 0; this.phase = Math.random() * 6; this.wander = V3(x, 0, z); this.home = V3(x, 0, z);
    this.name = 'Ticker'; this.flesh = false; TARGETS.add(this); G.enemies.add(this); TICKERS.add(this);
    this._u = E.add(dt => this.update(dt));
  }
  get pos() { return this.root.position; }
  head() { return this.body.localToWorld(V3(0, 0.1, 0.6)); }
  forward() { return V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  update(dt) {
    if (!this.alive) return;
    const P = G.player; if (!P || E.camMode !== 'follow' || this.frozen) { this.legsAnim(0, dt); return; }
    const pp = P.mounted ? P.mounted.pos : P.a.pos; const d = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
    if (!this.alert && (d < (P.crouch ? 9 : 18) || (G.noise && E.time - G.noise.t < 1 && G.noise.pos.distanceTo(this.pos) < 45))) { this.alert = true; AU.chitter && AU.chitter(this.pos.distanceTo(E.camera.position)); }
    let goal = null, want = 0;
    if (this.alert && P.alive) { goal = pp; want = d > 1.3 ? 6.4 : 0; }
    else { this.t -= dt; if (this.t <= 0) { this.t = rand(2, 5); this.wander = this.home.clone().add(V3(rand(-6, 6), 0, rand(-6, 6))); } goal = this.wander; want = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) > 0.8 ? 1.4 : 0; }
    if (goal) { const wy = Math.atan2(goal.x - this.pos.x, goal.z - this.pos.z) + (this.alert ? Math.sin(E.time * 3 + this.phase) * 0.35 : 0); this.yaw += clamp(angDiff(this.yaw, wy), -6 * dt, 6 * dt); }
    this.speed += clamp(want - this.speed, -14 * dt, 10 * dt);
    const f = this.forward(); this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt;
    const q = this.pos.clone(); E.world.collide(q, 0.4); this.pos.x = q.x; this.pos.z = q.z;
    this.pos.y += (E.world.height(this.pos.x, this.pos.z) + 0.36 - this.pos.y) * Math.min(1, dt * 12);
    this.root.rotation.y = this.yaw;
    this.legsAnim(this.speed, dt);
    // bite
    this.bite -= dt;
    if (this.alert && d < 1.5 && this.bite <= 0 && P.alive) {
      this.bite = rand(0.7, 1.1); this.body.position.z = 0.25; setTimeout(() => this.body.position.z = 0, 120);
      P.damage(this.dmg * (G.dmgMul ?? 1), this.forward(), 'body', this); AU.punch && AU.punch();
    }
    if (this.alert && Math.random() < dt * 0.6) AU.chitter && AU.chitter(this.pos.distanceTo(E.camera.position));
    this.eyeM.color.setHSL(0.01, 1, this.alert ? 0.5 + 0.15 * Math.sin(E.time * 18) : 0.35);
  }
  legsAnim(spd, dt) {
    this.phase += dt * (2 + spd * 3.2);
    for (const l of this.legs) { const s = Math.sin(this.phase + l.ph); l.g.rotation.y = s * 0.45 * Math.min(1, spd / 2 + 0.1); l.g.rotation.z = Math.max(0, Math.cos(this.phase + l.ph)) * 0.35 * l.side * Math.min(1, spd / 2); }
    this.body.position.y = Math.abs(Math.sin(this.phase * 2)) * 0.04 * Math.min(1, spd);
  }
  damage(n, dir, part) {
    if (!this.alive) return; this.hp -= part === 'head' ? n * 1.5 : n; this.alert = true; fx.spark(this.head());
    if (dir) { this.pos.x += dir.x * 0.3; this.pos.z += dir.z * 0.3; }
    if (this.hp <= 0) this.die(); else AU.hit(0.4, pan(this.pos));
  }
  melee(n, dir) { this.damage(n * 1.4, dir, 'body'); }
  die() {
    this.alive = false; TARGETS.delete(this); G.enemies.delete(this); E.remove(this._u);
    this.eyeM.color.set(0x220a08); fx.spark(this.head()); fx.dust(this.pos.clone(), 0x5a5048, 4, 0.4);
    this.legs.forEach(l => { l.g.rotation.z = l.side * 0.9; }); this.root.position.y -= 0.22; this.root.rotation.z = rand(-0.4, 0.4);
    AU.ric && AU.ric(this.pos.distanceTo(E.camera.position));
    if (this.onDie) this.onDie(this);
  }
  dispose() { this.alive = false; TARGETS.delete(this); G.enemies.delete(this); TICKERS.delete(this); E.remove(this._u); E.scene.remove(this.root); }
}
export function swarm(n, x, z, o = {}) { const out = []; for (let i = 0; i < n; i++) out.push(new Ticker(x + rand(-4, 4), z + rand(-4, 4), rand(0, 6.28), o)); return out; }
