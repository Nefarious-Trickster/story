import { THREE, E, angDiff, clamp, lerp } from './engine.js';
import { A } from './assets.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Gaits are phase-locked to distance travelled, so hooves never slide.
// The source clips have short strides; leg swing is amplified once at load (AMP) to get a natural cadence.
const SCALE = 0.0031;
const GAITS = { // clip, metres per cycle after amplification, amplification
  walk: { clip: 'Armature|WalkSlow', S: 2.0, amp: 1.5 },
  run: { clip: 'Armature|Run', S: 4.4, amp: 1.55 },
};
const LEG = /(Leg|Foot)/;
let prepared = false;
const CLIPS = {};
function prepare() {
  if (prepared) return; prepared = true;
  const src = A.g.Horse.animations;
  for (const c of src) CLIPS[c.name] = c;
  for (const g of Object.values(GAITS)) {
    const c = CLIPS[g.clip].clone();
    for (const tr of c.tracks) {
      if (!tr.name.endsWith('.quaternion') || !LEG.test(tr.name)) continue;
      const v = tr.values, n = v.length / 4; const mean = new THREE.Quaternion(0, 0, 0, 0);
      const q = new THREE.Quaternion(), m = new THREE.Quaternion();
      for (let i = 0; i < n; i++) { q.fromArray(v, i * 4); if (i && q.dot(m.fromArray(v, 0)) < 0) q.set(-q.x, -q.y, -q.z, -q.w); mean.x += q.x; mean.y += q.y; mean.z += q.z; mean.w += q.w; }
      mean.normalize(); const inv = mean.clone().invert();
      for (let i = 0; i < n; i++) {
        q.fromArray(v, i * 4); const d = inv.clone().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        const ang = 2 * Math.acos(clamp(d.w, -1, 1)); if (ang < 1e-5) continue;
        const ax = new THREE.Vector3(d.x, d.y, d.z).normalize(); d.setFromAxisAngle(ax, ang * g.amp);
        mean.clone().multiply(d).toArray(v, i * 4);
      }
    }
    g.c = c;
  }
}

const COATS = { dime: [0x8a8884, 0x48464a], bay: [0x6a4028, 0x2a1a12], black: [0x2a2624, 0x141210], chestnut: [0x8a4a26, 0x5a2a16], dun: [0xa88a62, 0x6a5038], grey: [0x9a9690, 0x5a5652] };
export const HORSES = new Set();

export class Horse {
  constructor(o = {}) {
    prepare();
    this.name = o.name || 'horse';
    this.model = SkeletonUtils.clone(A.g.Horse.scene); this.model.scale.setScalar(SCALE * (o.scale || 1));
    this.root = new THREE.Group(); this.root.add(this.model); E.scene.add(this.root);
    this.bones = {}; this.model.traverse(b => { if (b.isBone) this.bones[b.name] = b; });
    const [c1, c2] = COATS[o.coat || 'bay'];
    this.model.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      // per-vertex coat: dapples, darker legs/mane/tail, machine foreleg for Dime
      const g = m.geometry = m.geometry.clone(); const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const names = m.skeleton.bones.map(b => b.name); const col = new Float32Array(p.count * 3); const a = new THREE.Color(c1), b = new THREE.Color(c2), t = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        let best = 0, bn = ''; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bn = names[si.getComponent(i, k)]; } }
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const d = Math.sin(x * 0.09 + z * 0.05) * Math.sin(y * 0.08 - x * 0.03) * Math.sin(z * 0.07 + y * 0.02);
        t.copy(a).lerp(b, o.coat === 'dime' ? clamp(0.5 + d * 3.5, 0, 1) * 0.7 : 0.15);
        if (/LowLeg|Foot/.test(bn)) t.lerp(b, 0.7);
        if (/Tail/.test(bn)) t.copy(b).multiplyScalar(0.7);
        if (o.machineLeg && /FrontLowLegL|FrontFootL/.test(bn)) t.setRGB(0.32, 0.33, 0.35);
        col.set([t.r, t.g, t.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, flatShading: true, side: THREE.DoubleSide });
    });
    // tack: saddle, blanket, saddlebags, bedroll, mane
    this.tack = new THREE.Group(); this.root.add(this.tack);
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a2e1c, roughness: 0.6 }), blanket = new THREE.MeshStandardMaterial({ color: o.blanket || 0x7a2e24, roughness: 0.95 });
    const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; this.tack.add(m); return m; };
    add(new THREE.BoxGeometry(0.62, 0.04, 0.75), blanket, 0, 0, 0);
    const seat = new THREE.CylinderGeometry(0.26, 0.26, 0.5, 12, 1, false, Math.PI * 0.5, Math.PI); seat.rotateX(Math.PI / 2); seat.rotateY(0); seat.scale(1.05, 0.45, 1);
    add(seat, leather, 0, 0.04, 0);
    add(new THREE.BoxGeometry(0.16, 0.16, 0.12), leather, 0, 0.16, 0.24); // horn/pommel
    add(new THREE.BoxGeometry(0.4, 0.14, 0.06), leather, 0, 0.12, -0.25); // cantle
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.12, 0.26, 0.3), leather, s * 0.34, -0.18, -0.42); add(new THREE.BoxGeometry(0.03, 0.42, 0.06), leather, s * 0.3, -0.25, 0.02); }
    const roll = new THREE.CylinderGeometry(0.09, 0.09, 0.6, 10); roll.rotateZ(Math.PI / 2); add(roll, new THREE.MeshStandardMaterial({ color: 0x5a5a48, roughness: 1 }), 0, 0.1, -0.42);
    this.mane = new THREE.Group(); this.root.add(this.mane);
    const maneM = new THREE.MeshStandardMaterial({ color: o.coat === 'dime' ? 0x3a3836 : c2, roughness: 1, flatShading: true });
    for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.16), maneM); s.castShadow = true; this.mane.add(s); }
    // machine leg: a piston strut along the left foreleg
    if (o.machineLeg) {
      this.piston = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), new THREE.MeshStandardMaterial({ color: 0x8a8c90, metalness: 0.9, roughness: 0.3 }));
      this.piston.castShadow = true; E.scene.add(this.piston);
      this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40e0ff })); E.scene.add(this.lamp);
    }
    // reins: a thin line from the bit to the rider's hands
    this.reins = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x2a1a10 }));
    this.reins.frustumCulled = false; this.reins.visible = false; E.scene.add(this.reins);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.act = {};
    for (const [k, g] of Object.entries(GAITS)) { const a = this.mixer.clipAction(g.c); a.play(); a.setEffectiveWeight(0); this.act[k] = a; }
    this.act.idle = this.mixer.clipAction(CLIPS['Armature|Idle']); this.act.idle.play();
    this.phase = 0; this.speed = 0; this.yaw = 0; this.rider = null; this.wantSpeed = 0; this.turnRate = 0; this.hp = 100;
    this.vel = new THREE.Vector3(); this.pitch = 0; this.roll = 0;
    HORSES.add(this);
  }
  get pos() { return this.root.position; }
  setPos(x, z, yaw) { this.root.position.set(x, E.world.height(x, z), z); if (yaw !== undefined) { this.yaw = yaw; this.root.rotation.y = yaw; } }
  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  dist(o) { const p = o.pos || o; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  bonePos(n, out = new THREE.Vector3()) { return this.bones[n].getWorldPosition(out); }
  // move: called by player/AI controllers with desired speed (m/s) and yaw rate; this integrates and handles terrain
  drive(dt, speed, turn) {
    this.speed += clamp(speed - this.speed, -9 * dt, (this.speed < 4 ? 4 : 3) * dt);
    this.yaw += turn * dt; this.root.rotation.y = this.yaw;
    const f = this.forward(); const p = this.pos;
    const nx = p.x + f.x * this.speed * dt, nz = p.z + f.z * this.speed * dt;
    // refuse cliffs: compare slope ahead
    const h0 = E.world.height(p.x, p.z), h1 = E.world.height(nx + f.x, nz + f.z);
    if ((h1 - h0) / Math.max(0.5, Math.hypot(f.x, f.z)) > 1.1 && this.speed > 0) { this.speed *= 0.3; this.blocked = 0.6; }
    else { p.x = nx; p.z = nz; }
    const q = p.clone(); E.world.collide(q, 0.9); p.x = q.x; p.z = q.z;
    if (this.speed > 2 && Math.hypot(q.x - nx, q.z - nz) > 0.3) { this.speed *= 0.6; this.bumped = 0.5; }
  }
  update(dt) {
    const p = this.pos; const gy = E.world.height(p.x, p.z);
    p.y += (gy - p.y) * Math.min(1, dt * 14);
    // body pitch follows terrain fore/aft
    const f = this.forward(); const hf = E.world.height(p.x + f.x * 1.1, p.z + f.z * 1.1), hb = E.world.height(p.x - f.x * 1.1, p.z - f.z * 1.1);
    this.pitch += (Math.atan2(hb - hf, 2.2) - this.pitch) * Math.min(1, dt * 6);
    this.roll += (clamp(-this.turnRate * this.speed * 0.012, -0.12, 0.12) - this.roll) * Math.min(1, dt * 4);
    this.model.rotation.set(this.pitch, 0, this.roll);
    // gait weights
    const v = Math.abs(this.speed);
    const wWalk = v < 0.15 ? 0 : v < 3 ? 1 : v < 5 ? 1 - (v - 3) / 2 : 0;
    const wRun = v < 3 ? 0 : v < 5 ? (v - 3) / 2 : 1;
    const wIdle = clamp(1 - v / 0.4, 0, 1);
    const S = lerp(GAITS.walk.S, GAITS.run.S, wRun) * (v > 7 ? 1 + (v - 7) * 0.06 : 1); // gallop stretches stride a little
    this.phase = (this.phase + v * dt / S) % 1;
    this.act.walk.setEffectiveWeight(wWalk * (1 - wIdle)); this.act.run.setEffectiveWeight(wRun); this.act.idle.setEffectiveWeight(wIdle);
    this.act.walk.time = this.phase * GAITS.walk.c.duration; this.act.run.time = this.phase * GAITS.run.c.duration;
    this.act.walk.timeScale = this.act.run.timeScale = 0;
    this.mixer.update(dt);
    this.model.updateMatrixWorld(true);
    // footfalls (for sound/dust): cross phase quarter marks
    const q = Math.floor(this.phase * (wRun > 0.5 ? 3 : 4)); if (q !== this._q) { this._q = q; if (v > 0.5 && this.onStep) this.onStep(this, v); }
    this.placeTack();
  }
  placeTack() {
    const inv = this.root.matrixWorld.clone().invert();
    const tor = this.bonePos('Torso').applyMatrix4(inv), sh = this.bonePos('Shoulders').applyMatrix4(inv), hip = this.bonePos('Hips').applyMatrix4(inv);
    const k = SCALE / 0.0026;
    this.tack.position.set(tor.x, tor.y + 0.27 * k, tor.z + 0.1 * k);
    this.tack.rotation.set(-Math.atan2(sh.y - hip.y, sh.z - hip.z) + this.pitch, 0, this.roll);
    this.seatLocal = this.tack.position.clone().add(new THREE.Vector3(0, 0.1, -0.04));
    // mane along neck: from shoulders to head
    const nk = this.bonePos('Neck').applyMatrix4(inv), hd = this.bonePos('Head').applyMatrix4(inv);
    this.mane.children.forEach((s, i) => {
      const t = i / (this.mane.children.length - 1); const a = sh.clone().lerp(nk, Math.min(1, t * 1.6)).lerp(hd, Math.max(0, t * 1.6 - 0.6) / 1.0);
      s.position.copy(a).add(new THREE.Vector3(0, 0.13, 0)); s.rotation.x = -0.6 + Math.sin(E.time * 9 + i) * 0.05 * Math.min(1, this.speed / 6);
    });
    if (this.piston) {
      const a = this.bonePos('FrontUpLegL'), b = this.bonePos('FrontLowLegL'), c = this.bonePos('FrontFootL');
      const mid = a.clone().lerp(c, 0.55); const len = a.distanceTo(c) * 0.75;
      this.piston.position.copy(mid).add(this.forward().multiplyScalar(0.04)); this.piston.scale.set(1, len, 1);
      this.piston.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(c).normalize());
      this.lamp.position.copy(b).add(new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)).multiplyScalar(0.07));
    }
  }
  // world seat position and frame for a rider
  seatWorld(out = new THREE.Vector3()) { return out.copy(this.seatLocal || new THREE.Vector3(0, 1.5, 0)).applyMatrix4(this.root.matrixWorld); }
  bit(out = new THREE.Vector3()) { this.bonePos('Head', out); return out.add(this.forward().multiplyScalar(0.25)).add(new THREE.Vector3(0, -0.12, 0)); }
  // place rider: pelvis on saddle; legs straddle; hands to reins
  seat(rider, dt) {
    const B = rider.bones;
    const s = this.seatWorld();
    // align the rider's pelvis to the seat (the rider root is moved so pelvis lands on s)
    rider.setYaw(this.yaw);
    rider.root.updateMatrixWorld(true);
    const pel = B.pelvis.getWorldPosition(new THREE.Vector3());
    rider.root.position.add(s.sub(pel).multiplyScalar(1));
    rider.root.updateMatrixWorld(true);
    // legs: spread thighs around the barrel and drop the knees
    const R = rider.right(), F = rider.forward(), up = new THREE.Vector3(0, 1, 0);
    const lean = clamp(this.speed / 12, 0, 1) * 0.28 + this.pitch * 0.5;
    rider._applyWorld(B.spine_01, new THREE.Quaternion().setFromAxisAngle(R, -lean));
    for (const side of ['l', 'r']) {
      const sg = side === 'l' ? 1 : -1;
      rider._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(R, this.legPitch ?? -0.9));
      rider._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(F, sg * (this.legOut ?? 0.32)));
      rider._applyWorld(B['calf_' + side], new THREE.Quaternion().setFromAxisAngle(R, this.calf ?? 0.55));
      rider._applyWorld(B['foot_' + side], new THREE.Quaternion().setFromAxisAngle(R, -0.15));
    }
    // reins
    const hl = B.hand_l.getWorldPosition(new THREE.Vector3()), hr = B.hand_r.getWorldPosition(new THREE.Vector3());
    const hands = hl.clone().lerp(hr, rider.aiming ? 0 : 0.5);
    const bit = this.bit(); const sag = hands.clone().lerp(bit, 0.5).add(new THREE.Vector3(0, -0.12, 0));
    const pa = this.reins.geometry.attributes.position; pa.setXYZ(0, hands.x, hands.y, hands.z); pa.setXYZ(1, sag.x, sag.y, sag.z); pa.setXYZ(2, bit.x, bit.y, bit.z); pa.needsUpdate = true;
    this.reins.visible = true;
  }
  carry(a) { if (!a) { if (this.passenger) this.passenger.ride = null; this.passenger = null; return; } this.passenger = a; a.ride = { seat: (x, dt) => seatPassenger(this, x, dt) }; a.play('Sitting_Idle_Loop', { fade: 0.2 }); }
  mount(rider) { this.rider = rider; rider.ride = this; rider.playLower('Sitting_Idle_Loop', { fade: 0.3 }); rider.playUpper('Driving_Loop', { fade: 0.3 }); }
  dismount() { const r = this.rider; if (!r) return; r.ride = null; this.rider = null; this.reins.visible = false; return r; }
  dispose() { HORSES.delete(this); E.scene.remove(this.root, this.reins); if (this.piston) E.scene.remove(this.piston, this.lamp); }
}
E.add(dt => { for (const h of HORSES) { h.update(dt); if (h.rider) h.rider.update(dt); if (h.passenger) h.passenger.update(dt); } });
// a passenger sits on the withers, slumped back against the rider
function seatPassenger(h, a, dt) {
  const B = a.bones;
  a.setYaw(h.yaw); a.root.updateMatrixWorld(true);
  const s = h.seatWorld().addScaledVector(h.forward(), 0.42).add(new THREE.Vector3(0, -0.02, 0));
  const pel = B.pelvis.getWorldPosition(new THREE.Vector3()); a.root.position.add(s.sub(pel)); a.root.updateMatrixWorld(true);
  const R = a.right(), F = a.forward();
  a._applyWorld(B.spine_01, new THREE.Quaternion().setFromAxisAngle(R, 0.25));
  if (B.neck_01) a._applyWorld(B.neck_01, new THREE.Quaternion().setFromAxisAngle(R, -0.5).multiply(new THREE.Quaternion().setFromAxisAngle(F, 0.3)));
  for (const side of ['l', 'r']) { const sg = side === 'l' ? 1 : -1;
    a._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(R, -1.0)); a._applyWorld(B['thigh_' + side], new THREE.Quaternion().setFromAxisAngle(F, sg * 0.34));
    a._applyWorld(B['calf_' + side], new THREE.Quaternion().setFromAxisAngle(R, 0.9)); }
}
