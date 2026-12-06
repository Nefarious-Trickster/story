// Company bikes: a light dirt bike, and the enforcer who rides it and shoots at you.
import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { Actor } from './actor.js';
import { G, TARGETS, fx, pan } from './combat.js';
import { AU } from './audio.js';

export const BIKES = new Set();
const mats = {};
function mm() {
  if (mats.frame) return mats;
  mats.frame = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.45, metalness: 0.7 });
  mats.tank = new THREE.MeshStandardMaterial({ color: 0xd8dcdc, roughness: 0.35, metalness: 0.3 });
  mats.tyre = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
  mats.seat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  mats.strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40e0ff).multiplyScalar(2), toneMapped: false });
  mats.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe8f4ff).multiplyScalar(2.5), toneMapped: false });
  return mats;
}
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(220,240,255,0.55)'); gr.addColorStop(1, 'rgba(220,240,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(26, 0); g.lineTo(38, 0); g.lineTo(64, 128); g.lineTo(0, 128); g.fill(); return new THREE.CanvasTexture(c); })();

export class Bike {
  constructor(o = {}) {
    const m = mm(); this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const add = (geo, mat, x, y, z, rx = 0) => { const k = new THREE.Mesh(geo, mat); k.position.set(x, y, z); k.rotation.x = rx; k.castShadow = true; this.body.add(k); return k; };
    const wheel = () => { const w = new THREE.Group(); const t = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 18), m.tyre); t.rotation.y = Math.PI / 2; w.add(t); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), m.frame); hub.rotation.z = Math.PI / 2; w.add(hub); for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.02), m.frame); sp.rotation.x = i * Math.PI / 4; w.add(sp); } t.castShadow = true; return w; };
    this.wf = wheel(); this.wf.position.set(0, 0.41, 0.72); this.body.add(this.wf);
    this.wr = wheel(); this.wr.position.set(0, 0.41, -0.68); this.body.add(this.wr);
    add(new THREE.BoxGeometry(0.12, 0.1, 1.3), m.frame, 0, 0.62, 0.02, -0.12);
    add(new THREE.BoxGeometry(0.06, 0.75, 0.06), m.frame, 0.1, 0.78, 0.6, 0.45); add(new THREE.BoxGeometry(0.06, 0.75, 0.06), m.frame, -0.1, 0.78, 0.6, 0.45);
    add(new THREE.BoxGeometry(0.34, 0.26, 0.5), m.tank, 0, 0.92, 0.22, -0.15);
    add(new THREE.BoxGeometry(0.28, 0.1, 0.62), m.seat, 0, 0.94, -0.22, 0.04);
    add(new THREE.BoxGeometry(0.3, 0.26, 0.36), m.frame, 0, 0.56, -0.02);
    add(new THREE.BoxGeometry(0.66, 0.04, 0.04), m.frame, 0, 1.12, 0.52);
    add(new THREE.BoxGeometry(0.36, 0.03, 0.03), m.strip, 0, 0.97, 0.37, -0.15);
    add(new THREE.BoxGeometry(0.03, 0.03, 0.5), m.strip, 0.18, 0.9, -0.3);
    add(new THREE.BoxGeometry(0.03, 0.03, 0.5), m.strip, -0.18, 0.9, -0.3);
    const lamp = add(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 10), m.lamp, 0, 1.0, 0.66, Math.PI / 2);
    // fake headlight beam (cheap) along the ground
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(3, 12), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.06, 6.6); this.root.add(beam); this.beam = beam;
    this.seatLocal = V3(0, 1.02, -0.2);
    this.yaw = 0; this.speed = 0; this.turnRate = 0; this.pitch = 0; this.lean = 0; this.rider = null; this.alive = true; this.crashT = 0;
    E.scene.add(this.root); BIKES.add(this);
    this._snd = 0;
  }
  get pos() { return this.root.position; }
  forward() { return V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  setPos(x, z, yaw) { this.root.position.set(x, E.world.height(x, z), z); if (yaw !== undefined) this.yaw = yaw; this.root.rotation.y = this.yaw; }
  drive(dt, want, turn) {
    if (!this.alive) return;
    this.speed += clamp(want - this.speed, -14 * dt, 7 * dt);
    this.yaw += turn * dt * clamp(this.speed / 6, 0.2, 1);
    const f = this.forward(); const p = this.pos;
    p.x += f.x * this.speed * dt; p.z += f.z * this.speed * dt;
    const before = p.clone(); E.world.collide(p, 0.6); if (before.distanceToSquared(p) > 1e-4) this.speed *= 0.9;
    const hf = E.world.height(p.x + f.x * 0.7, p.z + f.z * 0.7), hb = E.world.height(p.x - f.x * 0.7, p.z - f.z * 0.7);
    p.y = (hf + hb) / 2; this.pitch += (Math.atan2(hb - hf, 1.4) - this.pitch) * Math.min(1, dt * 8);
    this.lean += (-turn * clamp(this.speed / 14, 0, 1) * 0.45 - this.lean) * Math.min(1, dt * 5);
    this.turnRate = turn;
  }
  update(dt) {
    this.root.rotation.set(0, this.yaw, 0); this.body.rotation.set(this.pitch, 0, this.lean, 'YXZ');
    const spin = this.speed * dt / 0.41; this.wf.rotation.x += spin; this.wr.rotation.x += spin;
    this.beam.visible = this.alive && (E.nightK ?? 0) > 0.3;
    if (this.crashT > 0) { this.crashT -= dt; this.speed *= Math.pow(0.15, dt); this.lean += (1.45 * this.crashDir - this.lean) * Math.min(1, dt * 6); const f = this.forward(); this.pos.addScaledVector(f, this.speed * dt); this.pos.y = E.world.height(this.pos.x, this.pos.z); }
    // engine sound pulses
    this._snd -= dt; if (this.alive && this._snd <= 0) { this._snd = 0.12; const d = this.pos.distanceTo(E.camera.position); if (d < 90) AU.engine && AU.engine(this.speed, d, pan(this.pos)); }
  }
  seat(r) {
    const B = r.bones; r.setYaw(this.yaw); r.root.updateMatrixWorld(true);
    const s = this.seatLocal.clone().applyMatrix4(this.body.matrixWorld);
    const pel = B.pelvis.getWorldPosition(V3()); r.root.position.add(s.sub(pel)); r.root.updateMatrixWorld(true);
    const R = r.right(), F = r.forward();
    r._applyWorld(B.spine_01, new THREE.Quaternion().setFromAxisAngle(R, -0.35).multiply(new THREE.Quaternion().setFromAxisAngle(F, -this.lean)));
    for (const side of ['l', 'r']) {
      const sg = side === 'l' ? 1 : -1;
      r._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(R, -1.15));
      r._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(F, sg * 0.16));
      r._applyWorld(B['calf_' + side], new THREE.Quaternion().setFromAxisAngle(R, 1.25));
    }
  }
  mount(r) { this.rider = r; r.ride = this; r.playLower('Sitting_Idle_Loop', { fade: 0.2 }); r.playUpper('Driving_Loop', { fade: 0.2 }); }
  dismount() { const r = this.rider; if (r) r.ride = null; this.rider = null; return r; }
  crash() { this.alive = false; this.crashT = 2.5; this.crashDir = Math.random() < 0.5 ? -1 : 1; this.beam.visible = false; }
  dispose() { BIKES.delete(this); E.scene.remove(this.root); }
}
E.add(dt => { for (const b of BIKES) { b.update(dt); if (b.rider) b.rider.update(dt); } });

// An enforcer on a bike. Shootable (rider), pursues the target and fires a carbine. Crashes when killed.
export class Biker {
  constructor(spec, x, z, yaw, o = {}) {
    this.bike = new Bike(); this.bike.setPos(x, z, yaw);
    this.a = new Actor({ ...spec }); this.a.setPos(x, z, yaw); this.bike.mount(this.a);
    this.a.hold(o.gun || 'Pistol_1');
    this.hp = o.hp ?? 60; this.alive = true; this.radius = 0.55; this.height = 2.1; this.acc = o.acc ?? 0.22; this.dmg = o.dmg ?? 14;
    this.lane = o.lane ?? (Math.random() < 0.5 ? -1 : 1) * rand(4, 9); this.back = o.back ?? rand(6, 14); this.cool = rand(1, 2);
    this.target = null; this.maxSpeed = o.speed ?? 14;
    TARGETS.add(this); G.enemies.add(this);
    this._u = E.add(dt => this.update(dt));
  }
  get pos() { return this.bike.pos; }
  head() { return this.a.headPos(); }
  update(dt) {
    if (!this.alive) return;
    const P = G.player; const T = this.target || (P.mounted || P.a);
    if (E.camMode !== 'follow' || this.frozen) { this.bike.drive(dt, 0, 0); return; }
    // aim for a slot beside and behind the target
    const tf = T.forward ? T.forward() : V3(0, 0, 1); const tr = V3(tf.z, 0, -tf.x);
    const slot = T.pos.clone().addScaledVector(tf, -this.back).addScaledVector(tr, this.lane);
    const d = Math.hypot(slot.x - this.pos.x, slot.z - this.pos.z);
    const want = Math.atan2(slot.x - this.pos.x, slot.z - this.pos.z);
    const turn = clamp(angDiff(this.bike.yaw, want) * 2.4, -1.8, 1.8);
    const ahead = V3(slot.x - this.pos.x, 0, slot.z - this.pos.z).dot(this.bike.forward());
    const ts = T.speed ?? 0;
    const spd = clamp(ts + ahead * 0.9 + (d > 30 ? 6 : 0), 0, this.maxSpeed);
    this.bike.drive(dt, spd, turn);
    // shoot one-handed when close and in view
    const pd = this.pos.distanceTo(T.pos);
    this.a.aiming = pd < 40; if (this.a.aiming) { this.a.playUpper('Pistol_Aim_Neutral', { fade: 0.2 }); this.a.aimW = 1; this.a.aimYaw = clamp(angDiff(this.bike.yaw, Math.atan2(T.pos.x - this.pos.x, T.pos.z - this.pos.z)), -1.6, 1.6); this.a.aimPitch = 0; }
    else { this.a.playUpper('Driving_Loop', { fade: 0.3 }); this.a.aimW = 0; }
    this.cool -= dt;
    if (this.cool <= 0 && pd < 40 && P.alive && !E.world.blocks(this.head(), P.a.headPos())) {
      this.cool = rand(1.1, 2.2);
      const m = this.a.muzzle(); fx.flash(m); AU.shot('rev', pd, pan(m));
      const tgt = P.a.headPos().add(V3(0, -0.4, 0));
      const chance = this.acc * clamp(1.3 - pd / 45, 0.3, 1) * (P.mounted && P.mounted.speed > 6 ? 0.65 : 1);
      if (Math.random() < chance) { P.damage(this.dmg, tgt.clone().sub(m).normalize(), 'body', this); fx.tracer(m, tgt); }
      else { const miss = tgt.clone().add(V3(rand(-1.6, 1.6), rand(-0.6, 1.2), rand(-1.6, 1.6))); fx.tracer(m, miss); AU.zip(pan(miss)); }
    }
  }
  damage(n, dir, part) {
    if (!this.alive) return; this.hp -= part === 'head' ? n * 2 : n; this.a.flinch = 0.2;
    if (this.hp <= 0) this.die(dir); else AU.hit(0.5, pan(this.pos));
  }
  melee(n, dir) { this.damage(n, dir, 'body'); }
  die() {
    this.alive = false; TARGETS.delete(this); G.enemies.delete(this); E.remove(this._u); AU.hit(1, pan(this.pos));
    this.bike.crash(); const r = this.bike.dismount(); r.hold(null); r.aimW = 0;
    const f = this.bike.forward(); r.setPos(this.pos.x + f.x * 1.5, this.pos.z + f.z * 1.5, this.bike.yaw); r.once('Death01', { fade: 0.05 });
    fx.dust(this.pos.clone(), 0x9a8a72, 10, 0.8);
    if (this.onDie) this.onDie(this);
  }
  dispose() { TARGETS.delete(this); G.enemies.delete(this); E.remove(this._u); this.bike.dispose(); this.a.dispose(); }
}
