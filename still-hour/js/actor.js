import { THREE, E, angDiff } from './engine.js';
import { A, makeChar, prop } from './assets.js';

export class Actor {
  constructor(charName, o = {}) {
    const { root, mats } = makeChar(charName, o);
    this.name = o.name || charName;
    this.model = root; this.mats = mats;
    this.root = new THREE.Group(); this.root.add(root);
    this.root.scale.setScalar(o.scale || 1);
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = {}; this.cur = null; this.curName = '';
    this.ts = 1; this.frozenBy = 0; // stillness resistance: 0 = fully frozen when still, 1 = unaffected
    this.flashA = 0; this.flashC = new THREE.Color(1, 1, 1);
    this.oneShots = [];
    this.yaw = 0; this.opacity = 1;
    this.bones = {};
    root.traverse(b => { if (b.isBone) this.bones[b.name] = b; });
    E.scene.add(this.root);
    this.alive = true;
  }
  get pos() { return this.root.position; }
  action(name) {
    if (!this.actions[name]) {
      const clip = A.clips[name];
      if (!clip) { console.warn('missing clip', name); return null; }
      this.actions[name] = this.mixer.clipAction(clip);
    }
    return this.actions[name];
  }
  play(name, { loop = true, fade = 0.18, speed = 1, from = 0, force = false } = {}) {
    const a = this.action(name); if (!a) return null;
    if (this.curName === name && !force && loop) { a.timeScale = speed; return a; }
    a.reset(); a.time = from; a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1);
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    a.clampWhenFinished = !loop;
    if (this.cur && this.cur !== a) { a.crossFadeFrom(this.cur, fade, false); }
    a.play();
    this.cur = a; this.curName = name;
    return a;
  }
  // play once, resolve when done (in game time)
  once(name, o = {}) {
    const a = this.play(name, { ...o, loop: false, force: true });
    if (!a) return Promise.resolve();
    const dur = a.getClip().duration;
    return new Promise(res => this.oneShots.push({ a, end: o.endAt ? dur * o.endAt : dur - 0.02, res }));
  }
  clipDur(name) { return A.clips[name] ? A.clips[name].duration : 1; }
  face(target, rate = 10, dt = E.dt) {
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    if (dx * dx + dz * dz < 1e-4) return;
    const want = Math.atan2(dx, dz);
    this.yaw += angDiff(this.yaw, want) * Math.min(1, rate * dt);
    this.root.rotation.y = this.yaw;
  }
  setYaw(y) { this.yaw = y; this.root.rotation.y = y; }
  lookAtNow(p) { this.setYaw(Math.atan2(p.x - this.pos.x, p.z - this.pos.z)); }
  dist(o) { const p = o.pos || o; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  flash(color = 0xffffff, a = 1) { this.flashC.set(color); this.flashA = a; }
  attach(propName, bone = 'handslot.r', o = {}) {
    const p = prop(propName, o.scale || 1);
    if (o.rot) p.rotation.set(...o.rot);
    if (o.pos) p.position.set(...o.pos);
    (this.bones[bone] || this.model).add(p);
    return p;
  }
  timeFactor() {
    // stillness: frozen actors don't advance
    return this.ts * (E.stillOn ? this.frozenBy : 1);
  }
  update(dt) {
    const k = this.timeFactor();
    this.mixer.update(dt * k);
    for (let i = this.oneShots.length - 1; i >= 0; i--) {
      const o = this.oneShots[i];
      if (this.cur !== o.a || o.a.time >= o.end || !o.a.isRunning()) { this.oneShots.splice(i, 1); o.res(); }
    }
    if (this.flashA > 0.001) {
      this.flashA *= Math.pow(0.0005, E.rdt);
      for (const m of this.mats) m.emissive.copy(this.flashC).multiplyScalar(this.flashA * 0.8);
    } else if (this.flashA !== 0) { this.flashA = 0; for (const m of this.mats) m.emissive.setRGB(0, 0, 0); }
  }
  setOpacity(v) {
    this.opacity = v;
    for (const m of this.mats) { m.transparent = v < 1; m.opacity = v; m.depthWrite = v > 0.5; }
  }
  glow(color, amt) { for (const m of this.mats) m.emissive.set(color).multiplyScalar(amt); }
  dispose() {
    this.alive = false;
    E.scene.remove(this.root);
    this.mixer.stopAllAction();
    for (const o of this.oneShots) o.res();
    this.oneShots = [];
  }
}
