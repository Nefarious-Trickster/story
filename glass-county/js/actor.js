import { THREE, E, angDiff, clamp } from './engine.js';
import { A, person, gun } from './assets.js';

// Two animation layers: L (root, pelvis, legs) and U (spine up). A clip can drive both or either,
// so a character can walk while aiming, talk while sitting, etc.
const LOWER = /^(root|pelvis|thigh_|calf_|foot_|ball_)/;
const split = {};
function layerClip(name, layer) {
  const key = name + '|' + layer;
  if (!split[key]) {
    const c = A.clips[name]; if (!c) return null;
    const tr = c.tracks.filter(t => { const b = t.name.split('.')[0]; return layer === 'L' ? LOWER.test(b) : !LOWER.test(b); });
    split[key] = new THREE.AnimationClip(key, c.duration, tr);
  }
  return split[key];
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
export const ACTORS = new Set();

export class Actor {
  constructor(spec) {
    const p = person(spec);
    this.spec = spec; this.name = spec.name || '';
    this.root = p.root; this.body = p.body; this.bones = p.bones; this.mats = p.mats;
    this.mixer = new THREE.AnimationMixer(p.body);
    this.layers = { L: { cur: null, name: '' }, U: { cur: null, name: '' } };
    this.oneShots = [];
    this.yaw = 0; this.vel = new THREE.Vector3(); this.ts = 1;
    this.lookTarget = null; this.lookW = 0; this.aimPitch = 0; this.aimYaw = 0; this.aimW = 0;
    this.ride = null; // horse when mounted
    this.ground = true; this.hp = spec.hp ?? 100; this.alive = true;
    // bones we rotate procedurally: reset to rest each frame (clips that don't key them would otherwise accumulate)
    this.rest = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'].filter(n => this.bones[n]).map(n => [this.bones[n], this.bones[n].quaternion.clone()]);
    E.scene.add(this.root); ACTORS.add(this);
    this.play(spec.idle || 'Idle_Loop');
  }
  get pos() { return this.root.position; }
  setPos(x, z, yaw) { this.root.position.set(x, E.world ? E.world.height(x, z) : 0, z); if (yaw !== undefined) this.setYaw(yaw); }
  setYaw(y) { this.yaw = y; this.root.rotation.y = y; }
  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  dist(o) { const p = o.pos || o; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  face(t, rate = 10, dt = E.dt) {
    const dx = t.x - this.pos.x, dz = t.z - this.pos.z; if (dx * dx + dz * dz < 1e-4) return;
    this.setYaw(this.yaw + angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, rate * dt));
  }
  faceNow(t) { this.setYaw(Math.atan2(t.x - this.pos.x, t.z - this.pos.z)); }
  // world position of a bone (head by default)
  bonePos(name = 'Head', out = new THREE.Vector3()) { const b = this.bones[name]; if (!b) return out.copy(this.pos).setY(this.pos.y + 1.6); this.root.updateMatrixWorld(true); return b.getWorldPosition(out); }
  headPos(out) { return this.bonePos('Head', out).add(new THREE.Vector3(0, 0.08, 0)); }
  // ---- animation ----
  _set(layer, name, o) {
    const Ly = this.layers[layer];
    const clip = layerClip(name, layer); if (!clip) { console.warn('missing clip', name); return null; }
    const a = this.mixer.clipAction(clip);
    if (Ly.cur === a && !o.force && o.loop !== false) { a.timeScale = o.speed ?? 1; return a; }
    a.reset(); a.time = o.from || 0; a.timeScale = o.speed ?? 1; a.enabled = true; a.setEffectiveWeight(1);
    const loop = o.loop !== false;
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = !loop;
    if (Ly.cur && Ly.cur !== a) a.crossFadeFrom(Ly.cur, o.fade ?? 0.25, false);
    a.play(); Ly.cur = a; Ly.name = name;
    return a;
  }
  play(name, o = {}) { const a = this._set('L', name, o); this._set('U', o.upper || name, o); return a; }
  playUpper(name, o = {}) { return this._set('U', name, o); }
  playLower(name, o = {}) { return this._set('L', name, o); }
  once(name, o = {}) {
    const a = o.upperOnly ? this._set('U', name, { ...o, loop: false, force: true }) : (this._set('L', name, { ...o, loop: false, force: true }), this._set('U', name, { ...o, loop: false, force: true }));
    if (!a) return Promise.resolve();
    const dur = a.getClip().duration;
    return new Promise(res => this.oneShots.push({ a, end: o.endAt ? dur * o.endAt : dur - 0.03, res }));
  }
  clipDur(n) { return A.clips[n] ? A.clips[n].duration : 1; }
  get anim() { return this.layers.L.name; }
  // ---- props ----
  hold(name, o = {}) {
    if (this.held) this.held.parent.remove(this.held);
    if (!name) { this.held = null; return; }
    const g = gun(name, o.scale ?? 0.28);
    // hand_r bone in UAL rig: x along fingers. Point the barrel along the fingers, grip in palm.
    g.rotation.set(...(o.rot || [0, Math.PI / 2, Math.PI / 2])); g.position.set(...(o.pos || [0.08, 0.03, -0.02]));
    this.bones[o.bone || 'hand_r'].add(g); this.held = g; return g;
  }
  muzzle(out = new THREE.Vector3()) { if (!this.held) return this.bonePos('hand_r', out); this.held.updateMatrixWorld(true); return out.set(0, 0, 0.5).applyMatrix4(this.held.children[0].matrixWorld); }
  lookAt(p, w = 1) { this.lookTarget = p; this.lookW = w; }
  update(dt) {
    for (const [b, q] of this.rest) b.quaternion.copy(q);
    this.mixer.update(dt * this.ts);
    for (let i = this.oneShots.length - 1; i >= 0; i--) {
      const o = this.oneShots[i];
      if (o.a.time >= o.end || !o.a.isRunning() || (this.layers.U.cur !== o.a && this.layers.L.cur !== o.a)) { this.oneShots.splice(i, 1); o.res(); }
    }
    this.root.updateMatrixWorld(true);
    this.procedural(dt);
  }
  procedural(dt) {
    const B = this.bones;
    // aim: twist spine toward aim yaw (relative to body) and pitch
    if (this.aimW > 0.01) {
      const per = this.aimW / 3;
      for (const n of ['spine_01', 'spine_02', 'spine_03']) {
        const b = B[n]; if (!b) continue;
        _q.setFromAxisAngle(_v.set(0, 1, 0), this.aimYaw * per); this._applyWorld(b, _q);
        _q.setFromAxisAngle(this.right(), -this.aimPitch * per); this._applyWorld(b, _q);
      }
    }
    // head look
    if (this.lookTarget && this.lookW > 0.01 && B.Head) {
      const h = B.Head, hp = h.getWorldPosition(_v.clone());
      const t = this.lookTarget.isVector3 ? this.lookTarget : this.lookTarget.headPos ? this.lookTarget.headPos() : this.lookTarget;
      const d = t.clone().sub(hp); const yaw = angDiff(this.yaw, Math.atan2(d.x, d.z)); const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      const y = clamp(yaw, -1.1, 1.1) * this.lookW, p = clamp(pitch, -0.6, 0.5) * this.lookW;
      this._smoothLook = this._smoothLook || { y: 0, p: 0 };
      const k = Math.min(1, dt * 6); this._smoothLook.y += (y - this._smoothLook.y) * k; this._smoothLook.p += (p - this._smoothLook.p) * k;
      _q.setFromAxisAngle(_v.set(0, 1, 0), this._smoothLook.y * 0.6); this._applyWorld(B.neck_01 || h, _q);
      _q.setFromAxisAngle(_v.set(0, 1, 0), this._smoothLook.y * 0.4); this._applyWorld(h, _q);
      const r = new THREE.Vector3(-Math.cos(this.yaw + this._smoothLook.y), 0, Math.sin(this.yaw + this._smoothLook.y));
      _q.setFromAxisAngle(r, -this._smoothLook.p); this._applyWorld(h, _q);
    }
    if (this.ride) this.ride.seat(this, dt);
  }
  // rotate a bone by a world-space quaternion
  _applyWorld(b, qw) {
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    const local = pq.clone().invert().multiply(qw).multiply(pq);
    b.quaternion.premultiply(local); b.updateMatrixWorld(true);
  }
  dispose() { this.alive = false; ACTORS.delete(this); E.scene.remove(this.root); this.mixer.stopAllAction(); for (const o of this.oneShots) o.res(); this.oneShots = []; }
}

E.add(dt => { for (const a of ACTORS) if (!a.ride) a.update(dt); });
