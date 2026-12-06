import { THREE, E, V3, clamp, angDiff, rand, lerp } from './engine.js';
import { Actor } from './actor.js';
import { AU } from './audio.js';
import { C } from './cine.js';
import { glowTex } from './world.js';

export const G = {
  world: null, player: null, enemies: [], allies: [], projs: [], tokens: 2,
  control: false, stillAllowed: false, stillDur: 4.2, walkOnly: false, boss: null, flags: {},
  runId: 0, dead: false, interact: null, camDist: 5.4, camYaw: Math.PI, camPitch: 0.28, blink: false,
};
C.actors = () => [G.player && G.player.a, ...(G.npcs || []), ...G.allies.map(x => x.a), ...G.enemies.filter(e => e.alive).map(e => e.a)];
const CANCEL = { cancel: true };

// ================= FX =================
const FX = { n: 700, i: 0 };
{
  const geo = new THREE.BufferGeometry();
  FX.pos = new Float32Array(FX.n * 3); FX.col = new Float32Array(FX.n * 3); FX.size = new Float32Array(FX.n);
  FX.vel = new Float32Array(FX.n * 3); FX.life = new Float32Array(FX.n); FX.max = new Float32Array(FX.n); FX.grav = new Float32Array(FX.n);
  geo.setAttribute('position', new THREE.BufferAttribute(FX.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(FX.col, 3)); geo.setAttribute('sz', new THREE.BufferAttribute(FX.size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float sz;varying vec3 vC;void main(){vC=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=sz*(40./-mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vC,1.-d*2.);}`
  });
  FX.pts = new THREE.Points(geo, mat); FX.pts.frustumCulled = false; E.scene.add(FX.pts);
}
export function sparks(p, color = 0xffc070, n = 18, spd = 6, size = 3, grav = 9, life = 0.5) {
  const c = new THREE.Color(color);
  for (let k = 0; k < n; k++) {
    const i = FX.i = (FX.i + 1) % FX.n;
    FX.pos[i * 3] = p.x; FX.pos[i * 3 + 1] = p.y; FX.pos[i * 3 + 2] = p.z;
    const th = Math.random() * 6.28, ph = rand(-0.3, 1.2), s = spd * rand(0.3, 1);
    FX.vel[i * 3] = Math.cos(th) * Math.cos(ph) * s; FX.vel[i * 3 + 1] = Math.sin(ph) * s; FX.vel[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * s;
    FX.col[i * 3] = c.r; FX.col[i * 3 + 1] = c.g; FX.col[i * 3 + 2] = c.b;
    FX.life[i] = FX.max[i] = life * rand(0.6, 1.3); FX.size[i] = size * rand(0.5, 1.2); FX.grav[i] = grav;
  }
}
const rings = [];
export function ring(p, color = 0xffc080, maxR = 5, dur = 0.6, o = {}) {
  const geo = new THREE.RingGeometry(0.85, 1, 64); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.copy(p); m.position.y += 0.15; E.scene.add(m); rings.push({ m, t: 0, dur, maxR, vert: o.vert });
  if (o.vert) { m.rotation.x = Math.PI / 2; m.lookAt(E.camera.position); }
}
const slashes = [];
function slashFx(a, dir = 1, color = 0xffe2b0) {
  const geo = new THREE.RingGeometry(1.2, 2.1, 32, 1, -0.9, 1.8);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.copy(a.pos).add(V3(0, 1.3 * a.root.scale.y, 0)); m.rotation.set(-Math.PI / 2 + rand(-.4, .4) * dir, 0, a.yaw - Math.PI / 2 + Math.PI / 2);
  m.rotation.order = 'YXZ'; m.rotation.y = a.yaw + Math.PI / 2; m.rotation.x = -Math.PI / 2 + 0.25 * dir; m.rotation.z = 0;
  m.scale.setScalar(a.root.scale.y);
  E.scene.add(m); slashes.push({ m, t: 0 });
}
E.add((dt, rdt) => {
  const fdt = E.stillOn ? rdt * 0.02 : dt;
  for (let i = 0; i < FX.n; i++) {
    if (FX.life[i] <= 0) { FX.size[i] = 0; continue; }
    FX.life[i] -= fdt; const k = i * 3;
    FX.vel[k + 1] -= FX.grav[i] * fdt;
    FX.pos[k] += FX.vel[k] * fdt; FX.pos[k + 1] += FX.vel[k + 1] * fdt; FX.pos[k + 2] += FX.vel[k + 2] * fdt;
    if (FX.life[i] <= 0) FX.size[i] = 0;
  }
  FX.pts.geometry.attributes.position.needsUpdate = true; FX.pts.geometry.attributes.color.needsUpdate = true; FX.pts.geometry.attributes.sz.needsUpdate = true;
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += fdt; const k = r.t / r.dur; const s = 0.2 + r.maxR * (1 - Math.pow(1 - Math.min(k, 1), 3));
    r.m.scale.setScalar(s); r.m.material.opacity = 0.9 * (1 - k);
    if (k >= 1) { E.scene.remove(r.m); r.m.geometry.dispose(); rings.splice(i, 1); }
  }
  for (let i = slashes.length - 1; i >= 0; i--) {
    const s = slashes[i]; s.t += rdt; s.m.material.opacity = 0.55 * (1 - s.t / 0.18);
    if (s.t > 0.18) { E.scene.remove(s.m); s.m.geometry.dispose(); slashes.splice(i, 1); }
  }
});

// ================= camera rig =================
const camT = V3(), camP = V3();
export function snapCam() {
  const p = G.player; if (!p) return;
  camT.copy(p.a.pos).add(V3(0, 1.9, 0)); camRig(1 / 60, true);
}
const camRay = new THREE.Raycaster();
// cinematic cameras: is there a wall or big prop between the subject and this camera spot?
C.geom = (from, to) => {
  if (!G.world || !G.world.camBlockers.length) return false;
  const d = from.clone().sub(to), len = d.length(); if (len < 0.01) return false;
  camRay.set(to, d.divideScalar(len)); camRay.far = len + 0.4;
  return camRay.intersectObjects(G.world.camBlockers, true).length > 0;
};
function camRig(dt, snap) {
  const p = G.player; const inp = E.input;
  if (G.control || G.camFree) {
    G.camYaw -= inp.mdx * 0.0024 * inp.sens; G.camPitch = clamp(G.camPitch + inp.mdy * 0.0019 * inp.sens, -0.25, 0.95);
    if (inp.keys.ArrowLeft) G.camYaw += 2.2 * E.rdt; if (inp.keys.ArrowRight) G.camYaw -= 2.2 * E.rdt;
    if (inp.keys.ArrowUp) G.camPitch = clamp(G.camPitch - 1.2 * E.rdt, -0.25, 0.95); if (inp.keys.ArrowDown) G.camPitch = clamp(G.camPitch + 1.2 * E.rdt, -0.25, 0.95);
  }
  const fight = G.enemies.some(e => e.alive && e.a.dist(p.a) < 14);
  const want = (G.boss ? 6.8 : fight ? 6.0 : G.camDist) + (E.stillOn ? -0.8 : 0);
  G._cd = lerp(G._cd ?? want, want, Math.min(1, E.rdt * 2));
  const tgt = p.a.pos.clone().add(V3(0, 1.9, 0));
  camT.lerp(tgt, snap ? 1 : Math.min(1, E.rdt * 10));
  const cp = Math.cos(G.camPitch), d = G._cd;
  const off = V3(-Math.sin(G.camYaw) * cp * d, Math.sin(G.camPitch) * d + 0.3, -Math.cos(G.camYaw) * cp * d);
  const right = V3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  camP.copy(camT).add(off).addScaledVector(right, 0.55);
  const gy = G.world ? G.world.h(camP.x, camP.z) + (G.world.camFloor ?? 0.6) : -1e9; if (camP.y < gy) camP.y = gy;
  if (G.world && G.world.camCeil && camP.y > G.world.camCeil) camP.y = G.world.camCeil;
  // keep walls and big props from swallowing the camera
  const piv = camT.clone().addScaledVector(right, 0.3), dir = camP.clone().sub(piv), full = dir.length(); dir.normalize();
  let lim = full;
  if (G.world && G.world.camBlockers.length && full > 0.5) {
    camRay.set(piv, dir); camRay.far = full + 0.3;
    const hit = camRay.intersectObjects(G.world.camBlockers, true)[0];
    if (hit) lim = Math.max(1.1, hit.distance - 0.35);
  }
  G._cl = snap ? lim : Math.min(lim, (G._cl ?? full) + E.rdt * 3.5);
  if (G._cl < full) camP.copy(piv).addScaledVector(dir, G._cl);
  E.camera.position.copy(camP);
  E.camera.lookAt(camT.clone().addScaledVector(right, 0.55));
  const fov = E.stillOn ? 56 : 50; E.camera.fov = lerp(E.camera.fov, fov, Math.min(1, E.rdt * 4)); E.camera.updateProjectionMatrix();
}

// ================= Player =================
const COMBO = ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop'];
export class Player {
  constructor() {
    this.a = new Actor('Knight', { show: ['1H_Sword', 'Round_Shield'], name: 'Cael' });
    this.a.frozenBy = 1;
    this.hp = this.maxHp = 100; this.hour = 0; this.state = 'free'; this.t = 0; this.combo = 0; this.queued = false;
    this.inv = 0; this.blockT = -9; this.lastHurt = -9; this.stepT = 0; this.ripo = null;
    this.a.play('Idle');
  }
  get pos() { return this.a.pos; }
  setPos(x, z, yaw) { this.a.pos.set(x, G.world.h(x, z), z); if (yaw !== undefined) this.a.setYaw(yaw); }
  moveInput() {
    const k = E.input.keys; let x = 0, z = 0;
    if (k.w) z += 1; if (k.s) z -= 1; if (k.a) x += 1; if (k.d) x -= 1;
    if (!x && !z) return null;
    const y = G.camYaw; const f = V3(Math.sin(y), 0, Math.cos(y)), r = V3(Math.cos(y), 0, -Math.sin(y));
    return f.multiplyScalar(z).addScaledVector(r, x).normalize();
  }
  nearestEnemy(maxD = 6, cone = Math.PI) {
    let best = null, bd = maxD;
    for (const e of G.enemies) {
      if (!e.alive || e.state === 'spawn') continue; const d = e.a.dist(this.a);
      const ang = Math.abs(angDiff(this.a.yaw, Math.atan2(e.a.pos.x - this.pos.x, e.a.pos.z - this.pos.z)));
      if (d < bd && ang < cone) { bd = d; best = e; }
    }
    return best;
  }
  update(dt) {
    dt *= (G.pSlow ?? 1);
    const a = this.a; a.update(dt); this.t += dt; this.inv -= dt;
    const w = G.world;
    if (this.state === 'dead') { a.pos.y = w.h(a.pos.x, a.pos.z); return; }
    const ctrl = G.control;
    const mv = ctrl ? this.moveInput() : null;
    // regen
    if (!G.enemies.some(e => e.alive) && this.hp < this.maxHp && E.time - this.lastHurt > 2) this.hp = Math.min(this.maxHp, this.hp + 18 * dt);
    if (ctrl) {
      if (E.wasPressed('e') && G.stillAllowed) this.tryStill();
      if (G.interact && E.wasPressed('f') && this.state === 'free') { const f = G.interact.fn; G.interact = null; C.prompt(null); f(); }
    }
    switch (this.state) {
      case 'free': {
        if (ctrl && E.wasPressed('LMB') && !G.noAttack) { this.attack(); break; }
        if (ctrl && E.input.rmb && !G.noAttack) { this.state = 'block'; this.blockT = E.time; a.play('Blocking', { fade: 0.08 }); break; }
        if (ctrl && E.wasPressed(' ') && !G.noAttack) { this.dodge(mv); break; }
        if (mv) {
          const walk = G.walkOnly, sprint = E.input.keys.Shift && !walk;
          const sp = walk ? 2.3 : sprint ? 7.6 : 5.0;
          a.pos.addScaledVector(mv, sp * dt);
          const want = Math.atan2(mv.x, mv.z); a.yaw += angDiff(a.yaw, want) * Math.min(1, 12 * dt); a.root.rotation.y = a.yaw;
          a.play(walk ? 'Walking_A' : sprint ? 'Running_A' : 'Running_B', { speed: walk ? 1 : sprint ? 1.05 : 0.85 });
          this.stepT -= dt; if (this.stepT <= 0) { AU.step(walk ? 0.05 : 0.08); this.stepT = walk ? 0.52 : sprint ? 0.27 : 0.33; }
        } else {
          const near = G.enemies.some(e => e.alive && e.a.dist(a) < 10);
          a.play(near ? 'Idle_Combat' : 'Idle', { fade: 0.3 });
        }
        break;
      }
      case 'attack': {
        const s = this.atk; const ad = a.cur;
        const frac = ad ? ad.time / ad.getClip().duration : 1;
        if (E.wasPressed('LMB')) this.queued = true;
        if (frac < 0.38 && s.lunge > 0) { const m = Math.min(s.lunge, 7 * dt); a.pos.addScaledVector(a.forward(), m); s.lunge -= m; }
        if (!s.hitDone && frac >= s.hit) { s.hitDone = true; this.doHit(s); }
        if (ctrl && E.wasPressed(' ') && frac > s.hit) { this.dodge(mv); break; }
        if (frac >= 0.62 && this.queued && this.combo < 3 && !s.ripo) { this.attack(); break; }
        if (frac >= 0.92 || !ad) { this.state = 'free'; this.combo = 0; }
        break;
      }
      case 'block': {
        if (!E.input.rmb || !ctrl) { this.state = 'free'; break; }
        if (E.wasPressed(' ')) { this.dodge(mv); break; }
        const e = this.nearestEnemy(8); if (e) a.face(e.a.pos, 8, dt);
        if (mv) { a.pos.addScaledVector(mv, 1.6 * dt); }
        a.play(this.blockHitT > E.time ? 'Block_Hit' : 'Blocking', { fade: 0.1 });
        break;
      }
      case 'dodge': {
        this.dT -= dt; a.pos.addScaledVector(this.dDir, (this.dT > 0.12 ? 10 : 4) * dt);
        if (this.dT <= 0) this.state = 'free';
        break;
      }
      case 'hit': { this.hT -= dt; if (this.hT <= 0) this.state = 'free'; break; }
      case 'script': break;
    }
    w.push(a.pos, 0.55);
    for (const e of G.enemies) if (e.alive && e.solid) { const dx = a.pos.x - e.a.pos.x, dz = a.pos.z - e.a.pos.z, d = Math.hypot(dx, dz), m = 0.55 + e.rad; if (d < m && d > 0.001) { a.pos.x = e.a.pos.x + dx / d * m; a.pos.z = e.a.pos.z + dz / d * m; } }
    a.pos.y = w.h(a.pos.x, a.pos.z);
    G.world.shadowFocus.copy(a.pos);
    if (this.stillT !== undefined && E.stillOn) {
      this.stillT -= E.rdt; if (this.stillT < 1.2 && !this._tick) { this._tick = true; }
      if ((this.stillT <= 0 || (E.wasPressed('e') && E.time - this.stillStart > 0.5)) && !G.lockStill) this.endStill();
    }
  }
  attack() {
    const a = this.a;
    const tgt = this.nearestEnemy(5.5, Math.PI * 0.75);
    // riposte on staggered foe
    if (tgt && tgt.state === 'stagger' && tgt.a.dist(a) < 3.2 && !E.stillOn) { this.riposte(tgt); return; }
    if (tgt) a.lookAtNow(tgt.a.pos);
    const clip = COMBO[this.combo % 3];
    const fast = E.stillOn ? 1.7 : 1.35;
    a.play(clip, { loop: false, force: true, speed: fast, fade: 0.08 });
    this.atk = { clip, hit: 0.42, hitDone: false, dmg: this.combo === 2 ? 22 : 13, lunge: tgt && tgt.a.dist(a) > 1.9 ? Math.min(tgt.a.dist(a) - 1.6, 2.2) : 0.2, heavy: this.combo === 2 };
    this.combo++; this.queued = false; this.state = 'attack';
    AU.swing(this.atk.heavy);
    setTimeout(() => slashFx(a, this.combo % 2 ? 1 : -1, E.stillOn ? 0xffe08a : 0xfff0d8), 120 / fast);
  }
  async riposte(e) {
    const a = this.a; this.state = 'script'; e.state = 'riposted';
    a.lookAtNow(e.a.pos); e.a.lookAtNow(a.pos);
    E.slowmo(0.22, 0.9); E.shake = 0.15;
    a.play('1H_Melee_Attack_Stab', { loop: false, force: true, speed: 1.4 });
    await E.wait(0.32);
    AU.clang(true); AU.hit(e.bone); sparks(e.a.pos.clone().add(V3(0, 1.4 * e.a.root.scale.y, 0)), 0xffd08a, 40, 9);
    E.flash(0.25); E.shake = 0.5;
    this.gainHour(18);
    e.takeHit(55 + (e.boss ? 0 : 40), a.pos, { force: true, ripo: true });
    await E.wait(0.35);
    if (this.state === 'script') this.state = 'free';
  }
  doHit(s) {
    const a = this.a; let any = false;
    for (const e of G.enemies) {
      if (!e.alive || e.state === 'spawn') continue;
      const d = e.a.dist(a); const ang = Math.abs(angDiff(a.yaw, Math.atan2(e.a.pos.x - a.pos.x, e.a.pos.z - a.pos.z)));
      if (d < 2.5 + e.rad && ang < 1.25) { any = true; e.takeHit(s.dmg, a.pos, { heavy: s.heavy }); }
    }
    if (G.hitTargets) for (const t of G.hitTargets) { if (t.a.dist(a) < 2.6 + (t.rad || 0.5)) { any = true; t.onHit && t.onHit(); } }
    if (any) { E.shake = Math.max(E.shake, s.heavy ? 0.22 : 0.12); if (!E.stillOn) { E.slowmo(0.05, 0.045); } }
  }
  dodge(mv) {
    const a = this.a; const dir = mv ? mv.clone() : a.forward().multiplyScalar(-1);
    const rel = angDiff(a.yaw, Math.atan2(dir.x, dir.z));
    const clip = Math.abs(rel) < 0.8 ? 'Dodge_Forward' : Math.abs(rel) > 2.3 ? 'Dodge_Backward' : rel > 0 ? 'Dodge_Left' : 'Dodge_Right';
    a.play(clip, { loop: false, force: true, speed: 0.9, fade: 0.05 });
    this.state = 'dodge'; this.dT = 0.42; this.dDir = dir; this.inv = 0.36; AU.whoosh();
  }
  gainHour(v) {
    if (!G.stillAllowed || E.stillOn) return;
    const was = this.hour >= 100; this.hour = clamp(this.hour + v, 0, 100);
    if (!was && this.hour >= 100) { AU.bellAt && AU.bell(0.15, 196); if (!G.stillHinted) { G.stillHinted = true; C.toast('The Hour is ready. Press E.', 3); } }
  }
  tryStill() {
    if (E.stillOn || this.hour < 100 || this.state === 'dead') return;
    this.startStill();
  }
  startStill(dur = G.stillDur) {
    E.stillOn = true; this.stillT = dur; this.stillStart = E.time; this._tick = false; this.hour = 0;
    AU.stillEnter(); E.flash(0.4); ring(this.pos, 0xffd890, 18, 0.9);
    for (const p of G.projs) p.frozen = true;
    G.onStill && G.onStill();
  }
  endStill() {
    E.stillOn = false; this.stillT = undefined; AU.stillExit(); E.flash(0.5); E.shake = 0.6;
    let kills = 0;
    for (const e of G.enemies) {
      if (e.pending > 0 && e.alive) {
        const d = e.pending; e.pending = 0; e.marked = 0;
        sparks(e.a.pos.clone().add(V3(0, 1.3 * e.a.root.scale.y, 0)), 0xffe0a0, 50, 10, 4);
        e.takeHit(d * 1.6, this.pos, { force: true, heavy: true, noHour: true });
        if (!e.alive) kills++;
      }
    }
    ring(this.pos, 0xffc070, 16, 0.7);
    E.slowmo(0.25, 0.7);
    G.onStillEnd && G.onStillEnd(kills);
  }
  hurt(dmg, from, o = {}) {
    if (this.state === 'dead' || G.godMode) return 'none';
    if (this.inv > 0 && !o.aoeIgnoresIframes) { return 'dodged'; }
    const a = this.a;
    const ang = Math.abs(angDiff(a.yaw, Math.atan2(from.x - a.pos.x, from.z - a.pos.z)));
    if (this.state === 'block' && ang < 1.7 && !o.red) {
      if (E.time - this.blockT < 0.26) { // parry
        AU.clang(true); E.flash(0.35); E.shake = 0.35; E.slowmo(0.18, 0.4);
        sparks(a.pos.clone().add(a.forward().multiplyScalar(0.8)).add(V3(0, 1.5, 0)), 0xfff0b0, 45, 10, 4);
        this.gainHour(30); this.blockT = -9;
        a.play('Block_Attack', { loop: false, force: true, speed: 1.3 }); setTimeout(() => { if (this.state === 'block') a.play('Blocking'); }, 450);
        return 'parry';
      }
      AU.clang(false); sparks(a.pos.clone().add(a.forward().multiplyScalar(0.7)).add(V3(0, 1.5, 0)), 0xffc070, 14, 5);
      this.hp -= dmg * 0.15; this.blockHitT = E.time + 0.35; this.gainHour(5);
      a.pos.addScaledVector(V3(a.pos.x - from.x, 0, a.pos.z - from.z).normalize(), 0.35);
      if (this.hp <= 0) this.die();
      return 'block';
    }
    this.hp -= dmg; this.lastHurt = E.time; AU.hit(false); E.hurtFx(0.7); E.shake = 0.35;
    sparks(a.pos.clone().add(V3(0, 1.4, 0)), 0x8a0f0a, 16, 4, 3, 12);
    if (this.hp <= 0) { this.die(); return 'dead'; }
    if (this.state !== 'script') { this.state = 'hit'; this.hT = 0.45; a.play(Math.random() < .5 ? 'Hit_A' : 'Hit_B', { loop: false, force: true, speed: 1.3 }); }
    a.pos.addScaledVector(V3(a.pos.x - from.x, 0, a.pos.z - from.z).normalize(), o.knock ?? 0.6);
    return 'hit';
  }
  die() {
    if (this.state === 'dead') return;
    this.hp = 0; this.state = 'dead'; if (E.stillOn) { E.stillOn = false; AU.stillExit(); }
    this.a.play('Death_A', { loop: false, force: true }); E.slowmo(0.3, 1.2);
    G.dead = true;
  }
  revive() { this.hp = this.maxHp; this.state = 'free'; this.a.play('Idle', { force: true }); G.dead = false; this.inv = 1; }
}

// ================= Enemies =================
const ATK = {
  chop: { clip: '1H_Melee_Attack_Chop', hit: 0.45, range: 2.3, dmg: 11 },
  slice: { clip: '1H_Melee_Attack_Slice_Diagonal', hit: 0.42, range: 2.3, dmg: 10 },
  hslice: { clip: '1H_Melee_Attack_Slice_Horizontal', hit: 0.42, range: 2.4, dmg: 10 },
  stab: { clip: '1H_Melee_Attack_Stab', hit: 0.45, range: 2.6, dmg: 13 },
  jump: { clip: '1H_Melee_Attack_Jump_Chop', hit: 0.55, range: 3.2, dmg: 18, red: true, lunge: 2.5 },
  dual: { clip: 'Dualwield_Melee_Attack_Slice', hit: 0.4, range: 2.2, dmg: 9, speed: 1.3 },
  dualStab: { clip: 'Dualwield_Melee_Attack_Stab', hit: 0.42, range: 2.4, dmg: 10, speed: 1.2 },
  kick: { clip: 'Unarmed_Melee_Attack_Kick', hit: 0.45, range: 2.0, dmg: 8 },
  h2chop: { clip: '2H_Melee_Attack_Chop', hit: 0.5, range: 3.0, dmg: 24, red: true },
  h2slice: { clip: '2H_Melee_Attack_Slice', hit: 0.42, range: 3.0, dmg: 17 },
  h2spin: { clip: '2H_Melee_Attack_Spin', hit: 0.5, range: 3.4, dmg: 20, aoe: 3.6 },
  h2stab: { clip: '2H_Melee_Attack_Stab', hit: 0.45, range: 3.4, dmg: 16, lunge: 1.5 },
  cast: { clip: 'Spellcast_Shoot', hit: 0.5, range: 14, dmg: 12, proj: true, speed: 0.9 },
  slam: { clip: '2H_Melee_Attack_Chop', hit: 0.52, range: 3.4, dmg: 26, red: true, aoe: 4.5 },
};
const NO_DIE_ANIM = { skeleton: 'Death_C_Skeletons', human: 'Death_A' };
export const TYPES = {
  minion: { model: 'Skeleton_Minion', hp: 38, speed: 2.4, rad: 0.5, atk: [ATK.chop, ATK.slice, ATK.kick], wpn: ['Skeleton_Blade'], walk: 'Walking_D_Skeletons', bone: true, cd: [1.6, 3.0] },
  warrior: { model: 'Skeleton_Warrior', hp: 75, speed: 3.0, rad: 0.55, atk: [ATK.chop, ATK.hslice, ATK.stab, ATK.jump], wpn: ['Skeleton_Axe'], shield: 'Skeleton_Shield_Large_A', bone: true, guard: 0.35, cd: [1.3, 2.4] },
  rogue: { model: 'Skeleton_Rogue', hp: 50, speed: 4.6, rad: 0.5, atk: [ATK.dual, ATK.dualStab, ATK.dual], wpn: ['Skeleton_Blade'], wpnL: 'Skeleton_Blade', bone: true, cd: [0.9, 1.8], hop: true },
  mage: { model: 'Skeleton_Mage', hp: 45, speed: 2.6, rad: 0.5, atk: [ATK.cast], wpn: ['Skeleton_Staff'], bone: true, ranged: true, cd: [2.2, 3.4], projColor: 0x9a6aff },
  bellwright: { model: 'Knight', hp: 85, speed: 3.6, rad: 0.55, atk: [ATK.chop, ATK.hslice, ATK.stab, ATK.slice], show: ['1H_Sword', 'Rectangle_Shield', 'Knight_Helmet'], tint: 0x9a4a3e, guard: 0.3, cd: [1.1, 2.2], walk: 'Walking_B', human: true },
  sergeant: { model: 'Skeleton_Warrior', hp: 440, speed: 3.0, rad: 1.0, scale: 1.75, atk: [ATK.h2chop, ATK.h2slice, ATK.h2spin, ATK.slam], wpn: ['Skeleton_Axe'], wscale: 1.2, bone: true, boss: true, cd: [0.9, 1.8], armor: true, name: 'THE HOLLOW SERGEANT' },
  gorm: { model: 'Barbarian', hp: 600, speed: 4.4, rad: 0.7, scale: 1.18, atk: [ATK.h2slice, ATK.h2chop, ATK.h2spin, ATK.h2stab, ATK.jump], show: ['2H_Axe', 'Barbarian_Hat'], boss: true, cd: [0.8, 1.6], armor: true, human: true, name: 'GORM, THE BELLWRIGHT' },
  toll: { model: 'Skeleton_Mage', hp: 760, speed: 3.2, rad: 1.1, scale: 2.3, atk: [ATK.cast, ATK.cast, ATK.slam, ATK.h2slice], wpn: ['Skeleton_Staff'], bone: true, boss: true, cd: [1.0, 2.0], armor: true, ranged: true, projColor: 0xffb060, name: 'THE TOLLKEEPER' },
};

export class Enemy {
  constructor(type, x, z, o = {}) {
    const T = this.T = { ...TYPES[type], ...(o.over || {}) };
    this.type = type;
    this.a = new Actor(T.model, { show: T.show || [], tint: T.tint, scale: T.scale || 1, name: type });
    if (T.wpn) for (const w of T.wpn) this.a.attach(w, 'handslot.r', { scale: T.wscale || 1 });
    if (T.wpnL) this.a.attach(T.wpnL, 'handslot.l', { scale: T.wscale || 1 });
    if (T.shield) this.a.attach(T.shield, 'handslot.l');
    this.hp = this.maxHp = (o.hp ?? T.hp); this.rad = T.rad * (T.scale || 1) * 0.9; this.boss = !!T.boss; this.bone = !!T.bone;
    this.a.pos.set(x, G.world.h(x, z), z); this.a.setYaw(o.yaw ?? Math.atan2(G.player.pos.x - x, G.player.pos.z - z));
    this.state = 'idle'; this.cd = rand(0.6, 1.6); this.alive = true; this.pending = 0; this.solid = true; this.strafe = Math.random() < .5 ? 1 : -1; this.stT = 0;
    this.target = G.player; this.dieT = 0;
    this.a.frozenBy = T.resist || 0;
    G.enemies.push(this);
    if (o.rise) this.rise(o.rise === true ? 'Skeletons_Awaken_Floor' : o.rise);
    else if (o.dormant) { this.state = 'dormant'; this.a.play(o.dormant === true ? 'Skeletons_Inactive_Floor_Pose' : o.dormant); }
    else this.a.play(T.human ? 'Idle' : 'Idle_Combat');
    this.phaseHooks = o.hooks || [];
  }
  async rise(clip = 'Skeletons_Awaken_Floor') {
    this.state = 'spawn';
    sparks(this.a.pos.clone().add(V3(0, 0.3, 0)), 0x6a5a4a, 30, 3, 5, 3, 1.2);
    AU.hit(true);
    await this.a.once(clip, { speed: 1.25 });
    if (this.state === 'spawn') { this.state = 'idle'; this.a.play('Idle_Combat'); }
  }
  get pos() { return this.a.pos; }
  pickTarget() {
    if (this.fixedTarget && this.fixedTarget.alive !== false) { this.target = this.fixedTarget; return; }
    const cands = [G.player, ...G.allies.filter(a => a.fights)];
    if (cands.length > 1 && Math.random() < 0.4) this.target = cands[1 + (Math.random() * (cands.length - 1) | 0)]; else this.target = G.player;
  }
  update(dt) {
    const a = this.a; a.update(dt);
    const k = a.timeFactor(); const ldt = dt * k;
    if (!this.alive) {
      this.dieT += dt; if (this.dieT > 3.2) a.setOpacity(Math.max(0, 1 - (this.dieT - 3.2) / 1.2));
      if (this.dieT > 4.5) { a.dispose(); this.gone = true; }
      return;
    }
    if (this.marked) { this.markT = (this.markT || 0) + E.rdt; if (Math.sin(this.markT * 20) > 0) a.glow(0xffc060, 0.5); else a.glow(0x000000, 0); }
    if (ldt <= 0) return;
    const P = this.target && this.target.a ? this.target : G.player; const tp = P.a.pos;
    const d = a.dist(tp);
    this.cd -= ldt; this.stT -= ldt;
    switch (this.state) {
      case 'dormant': case 'spawn': case 'script': case 'riposted': break;
      case 'idle': case 'chase': {
        if (G.player.state === 'dead') { a.play('Idle_Combat'); break; }
        if (this.stT <= 0) { this.stT = rand(2, 4); this.pickTarget(); if (Math.random() < .3) this.strafe *= -1; }
        a.face(tp, 6, ldt);
        const T = this.T;
        const rng = T.ranged ? 11 : (T.atk[0].range - 0.3);
        if (T.ranged && d < 5 && !this.boss) { // back off
          const away = V3(a.pos.x - tp.x, 0, a.pos.z - tp.z).normalize(); a.pos.addScaledVector(away, T.speed * 0.8 * ldt); a.play('Walking_Backwards');
        } else if (d > rng + 0.2) {
          const run = d > 6 || this.boss; const sp = run ? T.speed : T.speed * 0.6;
          a.pos.addScaledVector(a.forward(), sp * ldt); a.play(run ? (this.bone && !this.boss ? 'Running_C' : 'Running_A') : (T.walk || 'Walking_A'), { speed: run ? 0.9 : 1 });
        } else if (this.cd <= 0 && (this.boss || G.tokens > 0 || T.ranged || P !== G.player)) {
          this.startAttack();
        } else {
          // circle
          const side = V3(Math.cos(a.yaw), 0, -Math.sin(a.yaw)).multiplyScalar(this.strafe);
          a.pos.addScaledVector(side, 1.1 * ldt);
          if (d < 1.6) a.pos.addScaledVector(a.forward(), -1.2 * ldt);
          a.play(this.strafe > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', { speed: 0.5 });
        }
        break;
      }
      case 'attack': {
        const s = this.atk; const ad = a.cur; const frac = ad ? ad.time / ad.getClip().duration : 1;
        if (frac < s.hit * 0.85) a.face(tp, this.boss ? 4 : 3, ldt);
        if (s.lunge && frac < s.hit && d > 1.6) { const m = Math.min(s.lunge * ldt / (s.hit * s.dur), d - 1.4); a.pos.addScaledVector(a.forward(), Math.max(0, m)); }
        if (!s.tele && frac > s.hit * 0.45) { s.tele = true; this.telegraph(s); }
        if (!s.done && frac >= s.hit) { s.done = true; this.strike(s, P); }
        if (frac >= 0.95 || !ad || this.a.cur !== ad) this.endAttack();
        break;
      }
      case 'hit': { this.hT -= ldt; if (this.hT <= 0) this.state = 'idle'; break; }
      case 'stagger': { this.hT -= ldt; if (this.hT <= 0) { this.state = 'idle'; } break; }
    }
    G.world.push(a.pos, this.rad);
    // separation
    for (const o of G.enemies) if (o !== this && o.alive) { const dx = a.pos.x - o.a.pos.x, dz = a.pos.z - o.a.pos.z, dd = Math.hypot(dx, dz), m = this.rad + o.rad; if (dd < m && dd > 0.001) { a.pos.x += dx / dd * (m - dd) * 0.5; a.pos.z += dz / dd * (m - dd) * 0.5; } }
    a.pos.y = G.world.h(a.pos.x, a.pos.z) + (this.hover || 0);
  }
  startAttack() {
    const T = this.T; const list = this.atkList || T.atk;
    let s = list[(Math.random() * list.length) | 0];
    if (!T.ranged && this.a.dist(this.target.a.pos) > s.range + 0.4 && !s.lunge) s = list[0];
    this.atk = { ...s, done: false, tele: false, dur: this.a.clipDur(s.clip) / (s.speed || 1) };
    this.state = 'attack'; this.hasToken = !this.boss && !T.ranged && this.target === G.player; if (this.hasToken) G.tokens--;
    this.a.play(s.clip, { loop: false, force: true, speed: (s.speed || 1) * (this.atkSpeed || 1), fade: 0.12 });
  }
  endAttack() {
    if (this.hasToken) { G.tokens++; this.hasToken = false; }
    if (this.state === 'attack') this.state = 'idle';
    const T = this.T; this.cd = rand(T.cd[0], T.cd[1]) * (this.cdMul || 1);
  }
  telegraph(s) {
    const head = this.a.pos.clone().add(V3(0, 2.2 * this.a.root.scale.y, 0));
    if (s.red) { this.a.flash(0xff2010, 1.2); sparks(head, 0xff3018, 12, 2, 6, 0, 0.35); AU.sweep('bandpass', 1200, 3000, 0.2, 0.18, 6); }
    else { this.a.flash(0xffffff, 0.45); sparks(head, 0xfff4d0, 5, 1, 4, 0, 0.25); }
  }
  strike(s, P) {
    const a = this.a; AU.swing(!!s.red);
    if (s.proj) { fireProj(this, P); return; }
    if (s.aoe) {
      ring(a.pos.clone().addScaledVector(a.forward(), s.aoe > 4 ? 1.6 : 0), s.red ? 0xff6030 : 0xffd0a0, s.aoe * 1.2, 0.5); AU.boom(0.6); E.shake = 0.5;
      sparks(a.pos.clone().addScaledVector(a.forward(), 1.5).add(V3(0, 0.2, 0)), 0x8a7a66, 40, 6, 5, 9, 0.8);
      for (const t of [G.player]) { if (t.a.dist(a.pos) < s.aoe + 0.4) t.hurt(s.dmg, a.pos, { red: s.red, knock: 1.5 }); }
      return;
    }
    const d = a.dist(P.a.pos); const ang = Math.abs(angDiff(a.yaw, Math.atan2(P.a.pos.x - a.pos.x, P.a.pos.z - a.pos.z)));
    if (d < s.range + 0.5 + (this.boss ? 0.4 : 0) && ang < 1.1) {
      if (P === G.player) {
        const r = P.hurt(s.dmg * (G.dmgMul || 1), a.pos, { red: s.red });
        if (r === 'parry') { this.stagger(this.boss ? 0.9 : 1.6); }
        else if (r === 'block') { this.a.flash(0xffffff, 0.2); }
      } else { P.blocked && P.blocked(this); }
    }
  }
  stagger(t = 1.4) {
    if (!this.alive) return; if (this.hasToken) { G.tokens++; this.hasToken = false; }
    this.state = 'stagger'; this.hT = t; this.a.play('Hit_B', { loop: false, force: true, speed: 0.55 }); this.a.flash(0xfff0b0, 1);
    if (!this.boss) C.prompt('<kbd>CLICK</kbd> RIPOSTE'), setTimeout(() => C.prompt(null), 900);
  }
  takeHit(dmg, from, o = {}) {
    if (!this.alive || this.invuln || this.state === 'spawn' || this.state === 'dormant') return;
    const a = this.a;
    if (E.stillOn && !o.force) { // stored
      this.pending += dmg; this.marked = (this.marked || 0) + 1; AU.tick2(); sparks(a.pos.clone().add(V3(0, 1.3 * a.root.scale.y, 0)), 0xffe39a, 10, 1.5, 4, 0, 1.4);
      return;
    }
    // guard
    if (this.T.guard && !o.force && (this.state === 'idle') && Math.random() < this.T.guard) {
      a.play('Block_Hit', { loop: false, force: true }); AU.clang(false); sparks(a.pos.clone().add(V3(0, 1.4, 0)).addScaledVector(a.forward(), 0.6), 0xffc070, 10, 5);
      this.state = 'hit'; this.hT = 0.35; this.cd = Math.min(this.cd, 0.25); return;
    }
    this.hp -= dmg * (G.testDmg || 1); a.flash(this.bone ? 0xffe8c8 : 0xff7060, 1);
    AU.hit(this.bone);
    sparks(a.pos.clone().add(V3(0, 1.3 * a.root.scale.y, 0)), this.bone ? 0xe8dcc4 : 0x9a1a10, this.bone ? 14 : 18, 5, 3, 10, 0.6);
    if (!o.noHour) G.player.gainHour(o.ripo ? 10 : 7);
    const kb = V3(a.pos.x - from.x, 0, a.pos.z - from.z).normalize();
    if (this.boss) { G.boss === this && C.boss(undefined, this.hp / this.maxHp); }
    for (const h of this.phaseHooks) { if (!h.done && this.hp / this.maxHp <= h.at) { h.done = true; h.fn(this); } }
    if (this.hp <= 0) { this.die(kb); return; }
    if (!this.T.armor || o.ripo || (o.heavy && Math.random() < 0.25)) {
      if (this.state === 'attack') this.endAttack();
      if (this.state !== 'script') { this.state = 'hit'; this.hT = this.boss ? 0.35 : 0.5; a.play(Math.random() < .5 ? 'Hit_A' : 'Hit_B', { loop: false, force: true, speed: 1.3 }); a.pos.addScaledVector(kb, this.boss ? 0.15 : 0.45); }
    }
  }
  die(kb) {
    this.alive = false; this.hp = 0; if (this.hasToken) { G.tokens++; this.hasToken = false; }
    this.state = 'dead'; this.solid = false; this.a.glow(0, 0);
    this.a.play(this.bone && !this.boss ? 'Death_C_Skeletons' : (Math.random() < .5 ? 'Death_A' : 'Death_B'), { loop: false, force: true, speed: this.boss ? 0.7 : 1 });
    if (this.bone) sparks(this.a.pos.clone().add(V3(0, 1, 0)), 0xd8ccb4, 26, 4, 4, 9, 0.9);
    if (G.player) G.player.gainHour(10);
    const last = !G.enemies.some(e => e.alive) && !G.holdSlowmo;
    if (last && !this.noLastSlow) { E.slowmo(0.2, 1.1); E.shake = 0.3; }
    if (this.onDie) this.onDie(this);
    if (this.boss) { this.keepBody = true; }
  }
  dispose() { this.alive = false; this.a.dispose(); this.gone = true; }
}

// ================= projectiles =================
function fireProj(e, P) {
  const a = e.a; const sc = a.root.scale.y;
  const start = a.pos.clone().add(V3(0, 1.9 * sc, 0)).addScaledVector(a.forward(), 0.9 * sc);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: e.T.projColor || 0x9a6aff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  sp.scale.setScalar(1.1 * Math.max(1, sc * 0.6)); sp.position.copy(start); E.scene.add(sp);
  const tgt = P.a.pos.clone().add(V3(0, 1.3, 0));
  const vel = tgt.sub(start).normalize().multiplyScalar(e.boss ? 13 : 10);
  G.projs.push({ sp, vel, life: 4, dmg: e.atk.dmg, color: e.T.projColor, owner: e, frozen: false });
  AU.orb();
}
function updateProjs(dt) {
  for (let i = G.projs.length - 1; i >= 0; i--) {
    const p = G.projs[i];
    if (E.stillOn) { p.sp.material.rotation += E.rdt * 0.2; continue; }
    p.life -= dt; p.sp.position.addScaledVector(p.vel, dt);
    if (Math.random() < 0.5) sparks(p.sp.position, p.color || 0x9a6aff, 1, 0.5, 2.5, 0, 0.4);
    const pl = G.player; const hp = pl.a.pos.clone().add(V3(0, 1.3, 0));
    let dead = p.life <= 0;
    if (!dead && p.sp.position.distanceTo(hp) < 0.9) {
      const r = pl.hurt(p.dmg, p.sp.position, {});
      if (r === 'parry') { // reflect
        p.vel.multiplyScalar(-1.2); p.reflected = true; p.life = 3; continue;
      }
      if (r !== 'dodged') dead = true;
    }
    if (p.reflected && p.owner.alive && p.sp.position.distanceTo(p.owner.a.pos.clone().add(V3(0, 1.5 * p.owner.a.root.scale.y, 0))) < 1.2 * p.owner.a.root.scale.y) { p.owner.takeHit(30, pl.a.pos, { force: true }); dead = true; }
    if (!dead && G.world && p.sp.position.y < G.world.h(p.sp.position.x, p.sp.position.z)) dead = true;
    if (dead) { sparks(p.sp.position, p.color || 0x9a6aff, 16, 4, 3, 2); E.scene.remove(p.sp); G.projs.splice(i, 1); }
  }
}

// ================= allies =================
export class Ally {
  constructor(model, o = {}) {
    this.a = new Actor(model, { show: o.show || [], name: o.name, tint: o.tint, hide: o.hide || [] });
    this.a.frozenBy = o.resist ?? 0;
    this.style = o.style || 'blade'; this.fights = false; this.state = 'idle'; this.cd = 1; this.follow = false; this.t = 0;
    G.allies.push(this);
  }
  get pos() { return this.a.pos; }
  blocked(e) { this.a.play('Block_Hit', { loop: false, force: true }); AU.clang(false); this.cd = Math.min(this.cd, 0.3); }
  update(dt) {
    const a = this.a; a.update(dt);
    const ldt = dt * a.timeFactor(); if (ldt <= 0) return;
    if (this.state === 'script') { a.pos.y = G.world.h(a.pos.x, a.pos.z); return; }
    this.cd -= ldt;
    const foes = G.enemies.filter(e => e.alive && e.state !== 'spawn' && e.state !== 'dormant');
    if (this.fights && foes.length) {
      let best = null, bd = 1e9; for (const e of foes) { const d = e.a.dist(a); if (d < bd) { bd = d; best = e; } }
      if (this.state === 'atk') { if (!a.cur || a.cur.time / a.cur.getClip().duration > 0.9) this.state = 'idle'; }
      else {
        a.face(best.a.pos, 7, ldt);
        const rng = this.style === 'magic' ? 9 : 2.2;
        if (bd > rng) { a.pos.addScaledVector(a.forward(), 5 * ldt); a.play('Running_A', { speed: 0.9 }); }
        else if (this.cd <= 0) {
          this.state = 'atk'; this.cd = rand(1.0, 2.0);
          if (this.style === 'magic') {
            a.play('Spellcast_Shoot', { loop: false, force: true });
            setTimeout(() => { if (best.alive) { const p = best.a.pos.clone().add(V3(0, 1.2, 0)); sparks(p, 0x7ad0ff, 30, 6, 4, 2); ring(best.a.pos, 0x7ad0ff, 2.5, 0.4); best.takeHit(16, a.pos, { noHour: true }); AU.orb(); } }, 450);
          } else {
            a.play(Math.random() < .5 ? 'Dualwield_Melee_Attack_Slice' : 'Dualwield_Melee_Attack_Stab', { loop: false, force: true, speed: 1.2 });
            setTimeout(() => { if (best.alive && best.a.dist(a) < 3) { best.takeHit(12, a.pos, { noHour: true }); AU.swing(); } }, 380);
          }
        } else { a.play('Idle_Combat'); }
      }
    } else if (this.follow) {
      const p = G.player.a; const d = a.dist(p);
      if (d > 3.2) { a.face(p.pos, 6, ldt); const sp = d > 7 ? 5.4 : G.walkOnly ? 2.3 : 4; a.pos.addScaledVector(a.forward(), sp * ldt); a.play(sp > 3 ? 'Running_B' : 'Walking_A', { speed: sp > 3 ? 0.85 : 1 }); }
      else a.play('Idle');
    }
    G.world.push(a.pos, 0.5);
    a.pos.y = G.world.h(a.pos.x, a.pos.z);
  }
}

// ================= main update + encounter runner =================
E.add((dt) => {
  if (!G.player || !G.world) return;
  G.player.update(dt);
  for (const e of G.enemies) e.update(dt);
  G.enemies = G.enemies.filter(e => !e.gone);
  for (const a of G.allies) a.update(dt);
  for (const n of G.npcs || []) n.update(dt);
  updateProjs(dt);
  if (E.camMode === 'follow') camRig(dt);
  // HUD
  hudUpdate();
  // interact prompt range
  if (G.interact && G.control) {
    const near = G.player.a.dist(G.interact.at) < (G.interact.r || 2.5);
    if (near !== G._iNear) { G._iNear = near; C.prompt(near ? `<kbd>F</kbd> ${G.interact.label}` : null); }
    if (!near) G._iNear = false;
  }
});
const hpFill = document.querySelector('#hp .fill'), hourEl = document.getElementById('hour');
function hudUpdate() {
  const p = G.player; hpFill.style.width = (p.hp / p.maxHp * 100) + '%';
  hourEl.style.display = G.stillAllowed ? 'flex' : 'none';
  const v = E.stillOn ? (p.stillT / G.stillDur * 100) : p.hour;
  hourEl.querySelector('.ring').style.setProperty('--p', v + '%');
  hourEl.classList.toggle('ready', p.hour >= 100 || E.stillOn);
  if (E.stillOn) { if (!G._hb || E.time - G._hb > 0.85) { G._hb = E.time; AU.heartbeat(); } }
}

export function clearEnemies() {
  for (const e of G.enemies) e.dispose(); G.enemies = []; G.tokens = 2;
  for (const p of G.projs) E.scene.remove(p.sp); G.projs = [];
}

// ctx-based encounter with retry on death
export async function fight(setup, o = {}) {
  const P = G.player;
  const cp = { x: P.pos.x, z: P.pos.z, yaw: P.a.yaw, hour: P.hour };
  while (true) {
    const id = ++G.runId; G.dead = false;
    const ctx = makeCtx(id);
    E.camMode = 'follow'; C.stop(); C.letterbox(false); G.control = true; C.hud(true); if (G.player.state === 'script') G.player.state = 'free';
    let died = false;
    const deathWatch = E.until(() => G.dead || G.runId !== id).then(() => { if (G.dead) died = true; });
    try { await Promise.race([setup(ctx), deathWatch.then(() => { if (died) throw CANCEL; })]); }
    catch (err) { if (err !== CANCEL) throw err; }
    if (!died) { G.runId++; break; }
    // death sequence
    G.runId++; G.control = false;
    AU.setMood('none'); AU.bell(0.4, 73);
    await E.waitReal(1.4);
    const deathLines = ['The hour does not let you go.', 'Not yet. Not like this.', 'Again, knight.', 'Time remembers. Rise.'];
    await C.fade(1, 1.2);
    const card = document.getElementById('card'); card.querySelector('.n').textContent = ''; card.querySelector('.t').textContent = ''; card.querySelector('.s').textContent = deathLines[(Math.random() * deathLines.length) | 0];
    card.classList.add('on'); await E.waitReal(2); card.classList.remove('on');
    clearEnemies(); G.boss = null; C.boss(null); E.stillOn = false;
    if (o.onRetry) o.onRetry();
    P.revive(); P.setPos(cp.x, cp.z, cp.yaw); P.hour = Math.max(cp.hour, 50);
    G.camYaw = cp.yaw; snapCam();
    await C.fade(0, 1);
  }
  C.boss(null); G.boss = null;
}
function makeCtx(id) {
  const chk = () => { if (G.runId !== id) throw CANCEL; };
  return {
    spawn(type, x, z, o) { chk(); return new Enemy(type, x, z, o); },
    async wait(s) { await E.wait(s); chk(); },
    async until(fn) { await E.until(() => fn() || G.runId !== id); chk(); },
    async cleared(extra) { await E.until(() => (!G.enemies.some(e => e.alive) && (!extra || extra())) || G.runId !== id); chk(); },
    alive() { return G.enemies.filter(e => e.alive).length; },
    chk,
  };
}
