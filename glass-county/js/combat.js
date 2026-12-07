import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { Actor } from './actor.js';
import { AU } from './audio.js';
import { Mover } from './nav.js';

export const G = { player: null, cover: [], enemies: new Set(), noise: null, dmgMul: 1, allies: new Set() };
export const TARGETS = new Set(); // anything shootable: {alive, pos, head(), damage(), radius, height}

// ---------- effects ----------
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.3, 'rgba(255,170,60,0.8)'); gr.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const puffs = [];
// muzzle-flash lights live in the scene for good and just switch on and off: adding and removing lights
// changes the light count, which makes three.js rebuild every lit shader (a hitch on every shot)
const flashLights = [0, 1].map(() => { const l = new THREE.PointLight(0xffb060, 0, 9, 2); l.userData.keep = true; E.scene.add(l); return l; }); let flashI = 0;
export const fx = {
  flash(p) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.position.copy(p); s.scale.setScalar(0.6); E.scene.add(s);
    const l = flashLights[flashI++ % flashLights.length]; l.position.copy(p); l.intensity = 18;
    puffs.push({ o: s, l, t: 0, life: 0.06 });
  },
  tracer(a, b) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]); const m = new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.7 });
    const line = new THREE.Line(g, m); E.scene.add(line); puffs.push({ o: line, t: 0, life: 0.05 });
  },
  dust(p, color = 0x9a8a72, n = 6, size = 0.5, up = 1.2) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color, transparent: true, opacity: 0.5, depthWrite: false }));
      s.position.copy(p); s.scale.setScalar(size * rand(0.6, 1.2)); E.scene.add(s);
      puffs.push({ o: s, t: 0, life: rand(0.5, 1.1), v: V3(rand(-1, 1), rand(0.3, 1) * up, rand(-1, 1)), grow: 1.8, fade: 0.5 });
    }
  },
  spark(p) { for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: 0xffd090, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.copy(p); s.scale.setScalar(0.08); E.scene.add(s); puffs.push({ o: s, t: 0, life: 0.25, v: V3(rand(-4, 4), rand(1, 5), rand(-4, 4)), grav: 12 }); } },
  blood(p, dir) { for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: 0x5a0a06, transparent: true, depthWrite: false })); s.position.copy(p); s.scale.setScalar(0.12); E.scene.add(s); puffs.push({ o: s, t: 0, life: 0.4, v: dir.clone().multiplyScalar(rand(1, 3)).add(V3(rand(-1, 1), rand(0, 2), rand(-1, 1))), grav: 9, grow: 1.5 }); } },
  marks: [],
  mark(t) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3020, depthTest: false, transparent: true, opacity: 0.9, map: markTex() })); s.scale.setScalar(0.35); s.renderOrder = 10; E.scene.add(s);
    this.marks.push({ s, t });
  },
  clearMarks() { for (const m of this.marks) E.scene.remove(m.s); this.marks = []; },
};
let _mt; function markTex() { if (_mt) return _mt; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(10, 10); g.lineTo(54, 54); g.moveTo(54, 10); g.lineTo(10, 54); g.stroke(); return (_mt = new THREE.CanvasTexture(c)); }
E.add((dt, rdt) => {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.t += rdt; const k = p.t / p.life;
    if (p.v) { p.o.position.addScaledVector(p.v, rdt); if (p.grav) p.v.y -= p.grav * rdt; }
    if (p.grow) p.o.scale.multiplyScalar(1 + p.grow * rdt);
    if (p.o.material && p.fade !== undefined) p.o.material.opacity = (1 - k) * p.fade;
    if (k >= 1) { E.scene.remove(p.o); if (p.l) p.l.intensity = 0; p.o.material && p.o.material.dispose(); puffs.splice(i, 1); }
  }
  for (const m of fx.marks) { if (m.t.head) m.s.position.copy(m.t.head()); }
});

// ---------- hitscan ----------
// o: ray origin, d: dir. Tests every target's capsule; stops at walls/terrain.
export function hitscan(o, d, range, dmg, src, muzzle) {
  let best = null, bt = range, part = 'body';
  for (const t of TARGETS) {
    if (!t.alive || t === src || t === src?.a) continue;
    const r = t.radius ?? 0.35, base = t.pos, top = t.height ?? 1.8;
    // closest approach of ray to vertical segment
    const w = o.clone().sub(base); const a = d.dot(d), b = d.y, c = 1, dd = d.dot(w), e = w.y;
    const den = a * c - b * b; let s = den > 1e-6 ? (b * e - c * dd) / den : 0, u = den > 1e-6 ? (a * e - b * dd) / den : 0;
    u = clamp(u, 0, top); s = Math.max(0, d.dot(V3(base.x, base.y + u, base.z).sub(o)));
    const pr = o.clone().addScaledVector(d, s); const q = V3(base.x, base.y + u, base.z);
    if (pr.distanceTo(q) < r && s < bt) { bt = s; best = t; part = u > top - 0.3 ? 'head' : 'body'; if (t.partAt) part = t.partAt(pr); }
  }
  // world: march for walls and terrain
  let end = o.clone().addScaledVector(d, bt);
  const step = 1.0; let wallHit = null;
  for (let s = 0.5; s < bt; s += step) {
    const p = o.clone().addScaledVector(d, s);
    if (E.world.height(p.x, p.z) > p.y) { wallHit = p; break; }
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 740 && p.y < 40) { const q = p.clone(); E.world.collide(q, 0.02); if (q.distanceToSquared(p) > 1e-6) { wallHit = p; break; } }
  }
  if (wallHit) { end = wallHit; best = null; fx.dust(wallHit, 0x8a7a68, 4, 0.35); if (Math.random() < 0.4) AU.ric(wallHit.distanceTo(E.camera.position)); }
  if (muzzle) fx.tracer(muzzle, end);
  if (best) { best.damage(dmg * (part === 'head' ? 2.6 : 1), d, part, src); if (best.flesh !== false) fx.blood(end, d); else fx.spark(end); }
  else if (!wallHit) { const gp = end.clone(); gp.y = E.world.height(gp.x, gp.z); if (end.y - gp.y < 2) fx.dust(gp, 0x9a8a72, 3, 0.3); }
  return best;
}
function pan(p) { const c = E.camera; const r = V3(1, 0, 0).applyQuaternion(c.quaternion); const d = p.clone().sub(c.position).normalize(); return clamp(d.dot(r), -1, 1); }
export { pan };

// ---------- human enemies ----------
// Behaviour: pick a cover point near their anchor that sees the player, shoot in bursts, sometimes push.
export class Gunman {
  constructor(spec, x, z, o = {}) {
    this.a = new Actor({ ...spec, hp: o.hp ?? 70 }); this.a.setPos(x, z, o.yaw ?? 0); this.unarmed = !!o.unarmed; if (!this.unarmed) this.a.hold(o.gun || 'Revolver_3');
    this.hp = o.hp ?? 70; this.alive = true; this.radius = 0.38; this.height = 1.8;
    this.anchor = V3(x, 0, z); this.state = 'idle'; this.t = rand(0.5, 2); this.burst = 0; this.acc = o.acc ?? 0.32; this.dmg = o.dmg ?? 16;
    this.cover = null; this.rusher = !!o.rusher || !!o.unarmed; this.speed = 0; this.alert = false; this.name = spec.name || 'Scav';
    TARGETS.add(this); G.enemies.add(this);
    this._u = E.add(dt => this.update(dt));
  }
  get pos() { return this.a.pos; }
  head() { return this.a.headPos(); }
  update(dt) {
    if (!this.alive || this.scripted) return; const P = G.player; if (!P || !P.alive || E.camMode !== 'follow' || this.frozen) { this.a.playLower(this.cover ? 'Crouch_Idle_Loop' : 'Pistol_Idle_Loop'); return; }
    const pp = P.mounted ? P.mounted.pos : P.a.pos; const d = this.a.dist(pp);
    const eye = this.a.headPos(); const pe = P.a.headPos();
    const sees = !E.world.blocks(eye, pe);
    if (!this.alert && (d < 30 && sees || (G.noise && E.time - G.noise.t < 1 && G.noise.pos.distanceTo(this.pos) < 60))) this.alert = true;
    if (!this.alert) { this.a.playLower('Pistol_Idle_Loop'); this.a.playUpper('Pistol_Idle_Loop'); return; }
    this.t -= dt;
    // movement target
    let goal = null;
    if (this.rusher) goal = pp;
    else if (!this.cover || this.t < -6 || (this.cover && this.cover.taken && this.cover.taken !== this)) {
      let best = null, bs = -1e9;
      for (const c of G.cover) {
        if (c.taken && c.taken !== this) continue; const dc = Math.hypot(c.x - this.anchor.x, c.z - this.anchor.z); if (dc > 18) continue;
        const dp = Math.hypot(c.x - pp.x, c.z - pp.z); const s = -dc * 0.5 - Math.abs(dp - 14) * 0.6 + rand(0, 3);
        if (s > bs) { bs = s; best = c; }
      }
      if (this.cover) this.cover.taken = null; this.cover = best; if (best) best.taken = this; this.t = rand(2, 4);
    }
    if (!goal && this.cover) goal = V3(this.cover.x, 0, this.cover.z);
    let moving = false;
    if (goal) {
      const gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
      const stop = this.rusher ? 1.2 : 0.4;
      if (gd > stop) { moving = true; const spd = this.rusher ? 4.2 : 3.4; (this.mv ||= new Mover(0.34)).step(this.a, goal, spd, dt); this.speed = spd; }
      else this.speed = 0;
    }
    if (moving) { this.a.playLower(this.speed > 3.6 ? 'Sprint_Loop' : 'Jog_Fwd_Loop', { speed: this.speed / 3 }); this.a.playUpper(sees && !this.unarmed ? 'Pistol_Aim_Neutral' : 'Jog_Fwd_Loop'); }
    else {
      this.a.face(pp, 6, dt);
      const peek = this.cover && (this.t % 3) > 1.4; // pop up to shoot, duck down
      this.a.playLower(this.cover && !peek ? 'Crouch_Idle_Loop' : 'Pistol_Idle_Loop');
      this.a.playUpper(this.cover && !peek ? 'Crouch_Idle_Loop' : 'Pistol_Aim_Neutral');
      if ((!this.cover || peek) && sees && !this.unarmed) this.tryShoot(dt, pp, d);
      if (this.unarmed) { this.a.playLower('Idle_Loop'); this.a.playUpper('Idle_Loop'); }
    }
    if (this.rusher && d < 1.6) this.tryHit(dt);
  }
  tryShoot(dt, pp, d) {
    this.cool = (this.cool ?? rand(0.6, 1.4)) - dt; if (this.cool > 0) return;
    this.cool = rand(0.9, 1.7) * (G.player.inCover() ? 1.4 : 1);
    const m = this.a.muzzle(); fx.flash(m); AU.shot('rev', d, pan(m)); this.a.once('Pistol_Shoot', { upperOnly: true, fade: 0.05 });
    const P = G.player; let chance = this.acc * clamp(1.4 - d / 40, 0.3, 1.2) * (P.speed > 3 ? 0.6 : 1) * (P.mounted && P.mounted.speed > 6 ? 0.5 : 1);
    if (P.inCover()) chance *= 0.35;
    const target = P.a.headPos().add(V3(0, -0.4, 0));
    if (Math.random() < chance) { P.damage(this.dmg, target.clone().sub(m).normalize(), 'body', this); fx.tracer(m, target); }
    else { const miss = target.clone().add(V3(rand(-1.5, 1.5), rand(-0.8, 1.2), rand(-1.5, 1.5))); fx.tracer(m, miss); AU.zip(pan(miss)); if (Math.random() < 0.5) fx.dust(V3(miss.x, E.world.height(miss.x, miss.z), miss.z), 0x9a8a72, 3, 0.3); }
  }
  tryHit(dt) {
    this.mcool = (this.mcool ?? 0.6) - dt; if (this.mcool > 0) return; this.mcool = 1.4;
    this.a.once('Punch_Cross', { fade: 0.08 }); setTimeout(() => { if (this.alive && G.player && this.a.dist(G.player.a) < 2) { G.player.damage(12, this.a.forward(), 'body', this); AU.punch(); } }, 250);
  }
  damage(n, dir, part, src) {
    if (!this.alive) return; this.hp -= n; this.alert = true; this.a.flinch = 0.2;
    if (this.hp <= 0) this.die(dir, part);
    else { this.a.once(part === 'head' ? 'Hit_Head' : 'Hit_Chest', { upperOnly: true, fade: 0.05 }); AU.hit(0.5, pan(this.pos)); }
  }
  melee(n, dir) { this.damage(n, dir, 'body'); if (this.alive) { this.a.busy = true; this.a.once('Hit_Knockback', { fade: 0.05 }).then(() => this.a.busy = false); this.pos.addScaledVector(dir, 0.6); } }
  die(dir, part) {
    this.alive = false; TARGETS.delete(this); G.enemies.delete(this); if (this.cover) this.cover.taken = null; E.remove(this._u);
    this.a.hold(null); this.a.lookTarget = null; this.a.aimW = 0;
    this.a.once('Death01', { fade: 0.08, speed: rand(0.95, 1.15) }); AU.hit(1, pan(this.pos));
    if (this.onDie) this.onDie(this);
  }
  dispose() { TARGETS.delete(this); G.enemies.delete(this); E.remove(this._u); this.a.dispose(); }
}

// ---------- the Shepherd: a tall four-legged Company walker ----------
// Built from primitives; legs are two-bone IK chains that plant and step.
export class Shepherd {
  constructor(x, z, yaw = 0) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.75, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.6 });
    const paint = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 0.3, roughness: 0.7 });
    this.root = new THREE.Group(); E.scene.add(this.root);
    this.body = new THREE.Group(); this.root.add(this.body);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 3.6), steel); this.body.add(hull);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 2.4), paint); plate.position.set(0, 0.8, -0.2); this.body.add(plate);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 1.4), dark); neck.position.set(0, 0.4, 2.2); this.body.add(neck);
    this.headG = new THREE.Group(); this.headG.position.set(0, 0.4, 2.9); this.body.add(this.headG);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 1.0), steel); this.headG.add(head);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 16), new THREE.MeshBasicMaterial({ color: 0xff3a20 })); lens.rotation.x = Math.PI / 2; lens.position.z = 0.55; this.headG.add(lens);
    this.lensMat = lens.material;
    // searchlight cone
    this.spot = new THREE.SpotLight(0xffe8c8, 300, 70, 0.32, 0.4, 1.4); this.spot.position.set(0, 0, 0.6); this.headG.add(this.spot); this.headG.add(this.spot.target); this.spot.target.position.set(0, -0.4, 5);
    const coneM = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(6, 30, 24, 1, true), coneM); cone.rotation.x = -Math.PI / 2 - 0.08; cone.position.z = 15.6; this.headG.add(cone); this.cone = cone;
    // legs
    this.legs = [];
    for (const [lx, lz] of [[-1.2, 1.3], [1.2, 1.3], [-1.2, -1.3], [1.2, -1.3]]) {
      const hip = V3(lx, -0.2, lz);
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 4.2), steel); const lo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 4.6), dark);
      up.geometry.translate(0, 0, 2.1); lo.geometry.translate(0, 0, 2.3);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.3, 10), steel);
      E.scene.add(up, lo, foot);
      this.legs.push({ hip, up, lo, foot, plant: V3(), lift: 0, from: V3(), to: V3(), side: Math.sign(lx), front: lz > 0 });
    }
    [hull, plate, neck, head].forEach(m => { m.castShadow = true; });
    this.legs.forEach(l => [l.up, l.lo, l.foot].forEach(m => m.castShadow = true));
    this.root.position.set(x, E.world.height(x, z) + 5.6, z); this.yaw = yaw; this.root.rotation.y = yaw;
    this.speed = 0; this.want = 0; this.target = null; this.alive = true; this.hp = 99999; this.radius = 1.6; this.height = 7.5;
    this.phase = 0; this.scanT = 0;
    this.legs.forEach(l => { const w = this.hipWorld(l); l.plant.set(w.x + l.side * 1.4, 0, w.z); l.plant.y = E.world.height(l.plant.x, l.plant.z); });
    TARGETS.add(this);
    this._u = E.add(dt => this.update(dt));
  }
  get pos() { return this.root.position; }
  head() { return this.headG.getWorldPosition(V3()); }
  forward() { return V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  hipWorld(l) { return l.hip.clone().applyMatrix4(this.root.matrixWorld); }
  damage(n, dir, part) { fx.spark(this.head()); AU.ric(this.pos.distanceTo(E.camera.position)); this.angry = 2; }
  update(dt) {
    // don't let the follow camera end up looking out from between its legs
    { const c = E.camera.position; this.body.visible = !(E.camMode === 'follow' && Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < 4.2 && c.y < this.pos.y + 7); }
    // locomotion toward target
    if (this.target) {
      const tp = this.target.isVector3 ? this.target : this.target.pos;
      const d = Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z);
      const want = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
      this.yaw += clamp(angDiff(this.yaw, want), -1, 1) * dt * 0.9;
      this.want = d > (this.stopAt ?? 4) ? (this.chase ? (this.chaseSpeed ?? 6.2) : (this.walkSpeed ?? 2.4)) : 0;
    } else this.want = 0;
    this.speed += clamp(this.want - this.speed, -3 * dt, 2 * dt);
    const f = this.forward(); this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt;
    const q = this.pos.clone(); E.world.collide(q, 1.4); this.pos.x = q.x; this.pos.z = q.z;
    this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
    // body height from planted feet + bob
    const avg = this.legs.reduce((s, l) => s + l.plant.y, 0) / 4;
    this.pos.y += (avg + 5.4 + Math.sin(this.phase * Math.PI * 4) * 0.12 - this.pos.y) * Math.min(1, dt * 5);
    // gait: diagonal pairs step when their foot is too far behind the ideal spot
    this.phase += dt * (0.3 + this.speed * 0.25);
    for (let i = 0; i < 4; i++) {
      const l = this.legs[i]; const hw = this.hipWorld(l); const ideal = hw.clone().add(V3(Math.cos(this.yaw) * l.side * 1.6, 0, -Math.sin(this.yaw) * l.side * 1.6)).addScaledVector(f, this.speed * 0.45);
      ideal.y = E.world.height(ideal.x, ideal.z);
      const pairUp = this.legs.some((o, j) => j !== i && o.lift > 0 && ((i + j) % 3 !== 0));
      if (l.lift <= 0 && !pairUp && Math.hypot(ideal.x - l.plant.x, ideal.z - l.plant.z) > 1.6 + (this.speed > 3 ? 0.8 : 0)) { l.lift = 1e-4; l.from.copy(l.plant); l.to.copy(ideal); AU.servo(this.pos.distanceTo(E.camera.position)); }
      let foot = l.plant;
      if (l.lift > 0) {
        l.lift += dt * (1.8 + this.speed * 0.35); const k = Math.min(1, l.lift);
        foot = l.from.clone().lerp(l.to, k); foot.y += Math.sin(k * Math.PI) * 1.4;
        if (k >= 1) { l.plant.copy(l.to); l.lift = 0; foot = l.plant; const dd = this.pos.distanceTo(E.camera.position); AU.stomp(dd, pan(l.plant)); if (dd < 30) E.shake = Math.max(E.shake, 0.25 * (1 - dd / 30)); fx.dust(l.plant, 0x8a7a68, 3, 0.8, 0.6); }
      }
      // two-bone IK: knee bends outward/up
      const L1 = 4.2, L2 = 4.6; const toF = foot.clone().sub(hw); const D = Math.min(toF.length(), L1 + L2 - 0.01);
      const a1 = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
      const dirN = toF.clone().normalize(); const out = V3(Math.cos(this.yaw) * l.side, 0, -Math.sin(this.yaw) * l.side);
      const bendAxis = new THREE.Vector3().crossVectors(dirN, out).normalize();
      const kneeDir = dirN.clone().applyAxisAngle(bendAxis, -a1); const knee = hw.clone().addScaledVector(kneeDir, L1);
      l.up.position.copy(hw); l.up.lookAt(knee); l.lo.position.copy(knee); l.lo.lookAt(foot); l.foot.position.copy(foot).add(V3(0, 0.15, 0));
    }
    // head scan
    this.scanT += dt; const scan = this.target && this.chase ? 0 : Math.sin(this.scanT * 0.6) * 0.7;
    this.headG.rotation.y = scan; this.headG.rotation.x = 0.12 + Math.sin(this.scanT * 0.37) * 0.05;
    if (this.target && this.target.isVector3 === undefined) { // look at actor
      const tp = this.target.pos.clone().add(V3(0, 1.5, 0)); const local = this.body.worldToLocal(tp.clone());
      this.headG.rotation.y = Math.atan2(local.x, local.z - 2.9); this.headG.rotation.x = -Math.atan2(local.y - 0.4, Math.hypot(local.x, local.z - 2.9));
    }
    this.lensMat.color.setHSL(0.02, 1, this.sleep ? 0.06 : 0.45 + 0.1 * Math.sin(E.time * (this.chase ? 14 : 3)));
  }
  // can the shepherd see p?
  sees(p) {
    const h = this.head(); const d = p.clone().sub(h); const dist = d.length(); if (dist > 60) return false;
    const fw = V3(0, 0, 1).applyQuaternion(this.headG.getWorldQuaternion(new THREE.Quaternion()));
    if (d.normalize().dot(fw) < Math.cos(0.45)) return false; return !E.world.blocks(h, p);
  }
  dispose() { this.alive = false; TARGETS.delete(this); E.remove(this._u); E.scene.remove(this.root); this.legs.forEach(l => E.scene.remove(l.up, l.lo, l.foot)); }
}
