import { THREE, E, V3, clamp, lerp, angDiff } from './engine.js';
import { Actor } from './actor.js';
import { AU } from './audio.js';
import { C } from './cine.js';
import { G, fx, hitscan, TARGETS } from './combat.js';

const $ = id => document.getElementById(id);
const WEAP = {
  revolver: { name: 'Revolver', model: 'Revolver_1', mag: 6, dmg: 34, spread: 0.012, rate: 0.42, reload: 2.2, kind: 'rev', range: 70 },
  shotgun: { name: 'Sawed-off', model: 'Shotgun_SawedOff', mag: 2, dmg: 16, pellets: 8, spread: 0.07, rate: 0.6, reload: 2.4, kind: 'shotgun', range: 22 },
};

const _ray = new THREE.Raycaster();
export class Player {
  constructor() {
    this.a = new Actor({ name: 'Jody', sex: 'Female', outfit: 'Ranger', hide: ['Hood', 'Pauldron'], hair: 'Hair_Buns', hairColor: 'auburn', skin: 'light', height: 1.72,
      tint: { Body: 0xc8b49a, Arms: 0xd8c8b0, Legs: 0x9a948a, Feet: 0xb08a6a, Body_Belt_1: 0x9a7a5a, Body_Belt_2: 0x9a7a5a, Arms_Bracer: 0xa08060 } });
    this.a.isPlayer = true; this.hp = 100; this.maxHp = 100; this.alive = true;
    this.camYaw = 0; this.camPitch = -0.12; this.camDist = 3.4; this.camPos = V3(); this._camInit = false;
    this.ammo = { revolver: 6, shotgun: 2 }; this.reserve = { revolver: 30, shotgun: 8 }; this.weapon = 'revolver';
    this.cool = 0; this.reloading = 0; this.aimK = 0; this.crouch = false; this.cover = null; this.meleeCd = 0; this.lastHurt = -99;
    this.dl = { meter: 1, on: false, marks: [], unlocked: false }; this.horse = null; this.mounted = null;
    this.controls = true; this.canShoot = true; this.canRun = true; this.interacts = [];
    this.armed = false; this.speed = 0; this.moveYaw = 0; this.stepT = 0;
    G.player = this;
    E.add(dt => this.update(dt));
  }
  get pos() { return this.a.pos; }
  setPos(x, z, yaw) { this.a.setPos(x, z, yaw); if (yaw !== undefined) this.camYaw = yaw; this._camInit = false; }
  draw(on = true) { this.armed = on; this.a.hold(on ? WEAP[this.weapon].model : null); }
  // ---------- per frame ----------
  update(dt) {
    if (!this.alive) return;
    const I = E.input, play = E.camMode === 'follow' && this.controls && !E.paused;
    if (E.camMode === 'follow') {
      const sens = 0.0024 * (I.sens || 1) * (this.aimK > 0.5 ? 0.6 : 1);
      this.camYaw -= I.mdx * sens; this.camPitch = clamp(this.camPitch - I.mdy * sens, -1.1, 0.7);
    }
    this.cool -= dt; this.meleeCd -= dt;
    if (this.reloading > 0) { this.reloading -= dt; if (this.reloading <= 0) this.finishReload(); }
    // regen (hard: slow and only after 6s without damage)
    if (E.time - this.lastHurt > 6 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 7 * dt);
    this.updateDeadline(dt, play);
    if (this.mounted) this.rideUpdate(dt, play); else this.footUpdate(dt, play);
    this.interactUpdate(play);
    this.hudUpdate();
    if (E.camMode === 'follow') this.camUpdate(dt);
    E.focus = this.a.pos;
  }
  footUpdate(dt, play) {
    const I = E.input, a = this.a;
    let mx = 0, mz = 0;
    if (play) { if (E.held('fwd')) mz += 1; if (E.held('back')) mz -= 1; if (E.held('left')) mx += 1; if (E.held('right')) mx -= 1; }
    const aiming = play && this.armed && (E.held('aim') || this.dl.on) && this.canShoot;
    if (play && E.hit('crouch')) this.crouch = !this.crouch;
    const run = play && E.held('sprint') && !aiming && this.canRun && mz > 0;
    if (run) this.crouch = false;
    const mag = Math.min(1, Math.hypot(mx, mz));
    const wantV = mag * (aiming ? 1.6 : this.crouch ? 1.4 : run ? 5.2 : 3.1) * (this.slow || 1);
    this.speed += clamp(wantV - this.speed, -12 * dt, 8 * dt);
    const cy = this.camYaw;
    const dir = V3(Math.sin(cy) * mz + Math.cos(cy) * mx, 0, Math.cos(cy) * mz - Math.sin(cy) * mx);
    if (mag > 0.01) { dir.normalize(); this.moveYaw = Math.atan2(dir.x, dir.z); this.lastDir = dir.clone(); }
    const md = this.lastDir || a.forward();
    const p = a.pos; const nx = p.x + md.x * this.speed * dt, nz = p.z + md.z * this.speed * dt;
    const sl = (E.world.height(nx, nz) - E.world.height(p.x, p.z)) / Math.max(1e-3, this.speed * dt);
    if (sl < 1.3 || this.speed < 0.01) { p.x = nx; p.z = nz; }
    if (this.cover) { const c = this.cover; const d = Math.hypot(p.x - c.x, p.z - c.z); if (d > 1.6 || mag > 0.2 && !aiming) this.leaveCover(); }
    E.world.collide(p, 0.32);
    p.y = E.world.height(p.x, p.z) + (this.yOff || 0); // yOff: scripts lift or lower her (a ladder, a drain)
    // facing: toward movement, or toward camera when aiming
    let back = false;
    if (aiming) {
      const rel = mag > 0.01 ? angDiff(cy, this.moveYaw) : 0;
      back = Math.abs(rel) > 2.0; const legYaw = back ? angDiff(Math.PI, rel) : clamp(rel, -1.2, 1.2);
      a.setYaw(a.yaw + angDiff(a.yaw, cy + (mag > 0.01 ? legYaw * 0.8 : 0)) * Math.min(1, dt * 14));
      a.aimYaw = angDiff(a.yaw, cy); a.aimPitch = this.camPitch + 0.1; a.aimW = Math.min(1, a.aimW + dt * 8);
    } else {
      if (this.speed > 0.2) a.setYaw(a.yaw + angDiff(a.yaw, this.moveYaw) * Math.min(1, dt * 10));
      a.aimW = Math.max(0, a.aimW - dt * 6);
    }
    this.aimK += ((aiming ? 1 : 0) - this.aimK) * Math.min(1, dt * 10);
    // animation
    const v = this.speed; let lower;
    if (this.cover && !aiming) lower = ['Crouch_Idle_Loop', 1];
    else if (this.crouch) lower = v > 0.2 ? ['Crouch_Fwd_Loop', v / 0.8] : ['Crouch_Idle_Loop', 1];
    else if (v < 0.15) lower = [this.armed ? 'Pistol_Idle_Loop' : 'Idle_Loop', 1];
    else if (v < 2.2) lower = ['Walk_Loop', (back ? -1 : 1) * v / 1.05];
    else if (v < 4.4) lower = ['Jog_Fwd_Loop', v / 2.7];
    else lower = ['Sprint_Loop', v / 3.6];
    // in a cutscene, leave alone any pose the script set (sitting, kneeling, working)
    const scripted = E.camMode !== 'follow' && a.layers?.L?.name && a.layers.L.name !== this._autoL;
    if (!this.a.busy && !scripted) {
      a.playLower(lower[0], { speed: lower[1], fade: 0.22 }); this._autoL = lower[0];
      const upper = aiming ? 'Pistol_Aim_Neutral' : this.armed && v < 2.2 ? (this.crouch || this.cover ? lower[0] : 'Pistol_Idle_Loop') : lower[0];
      a.playUpper(upper, { speed: upper === lower[0] ? lower[1] : 1, fade: 0.18 });
    }
    // footsteps
    if (v > 0.3) { this.stepT += dt * v / (v > 4 ? 1.6 : 1.1); if (this.stepT > 0.5) { this.stepT = 0; AU.step(this.inRows() ? 'conc' : 'dirt', v > 4 ? 1.4 : 1); } }
    if (!play) return;
    // weapons
    if (E.hit('reload')) this.reload();
    if (E.hit('cover')) this.toggleCover();
    if (E.hit('melee') || (E.hit('shoot') && !aiming && !this.armed)) this.melee();
    if (this.armed && aiming && E.held('shoot') && this.cool <= 0 && !this.dl.on) this.fire();
    if (E.hit('swap') && this.hasShotgun) { this.weapon = this.weapon === 'revolver' ? 'shotgun' : 'revolver'; this.draw(true); C.toast(WEAP[this.weapon].name, 1.5); }
    if (E.hit('holster') && this.canShoot) this.draw(!this.armed);
    if (E.hit('whistle') && this.horse) this.whistle();
  }
  inRows() { const p = this.a.pos; return Math.max(Math.abs(p.x), Math.abs(p.z)) > 760; }
  // ---------- riding ----------
  mount(h) { this.mounted = h; h.mount(this.a); this.a.setYaw(h.yaw); this.camDist = 5.6; this.speed = 0; this.gait = 0; }
  dismount() {
    const h = this.mounted; if (!h) return; h.dismount(); this.mounted = null; this.camDist = 3.4;
    const r = V3(-Math.cos(h.yaw), 0, Math.sin(h.yaw)); const p = h.pos.clone().addScaledVector(r, 1.1);
    this.a.setPos(p.x, p.z, h.yaw); this.a.play('Idle_Loop', { fade: 0.3 }); h.drive(0, 0, 0);
  }
  rideUpdate(dt, play) {
    const I = E.input, h = this.mounted;
    let want = 0, turn = 0;
    if (play && !this.autoRide) {
      if (E.held('fwd')) want = E.held('sprint') ? 10.5 : 6.2; else if (E.held('back')) want = h.speed > 0.5 ? 0 : -1.2;
      if (E.held('left')) turn += 1; if (E.held('right')) turn -= 1;
      // camera-relative steering: holding W turns the horse toward where the camera looks
      if (E.held('fwd') && !E.held('left') && !E.held('right') && !E.held('aim')) turn = clamp(angDiff(h.yaw, this.camYaw) * 1.6, -1, 1);
      if (E.hit('interact') && h.speed < 2) { E.consume('interact'); this.dismount(); return; }
    } else if (this.autoRide) { const r = this.autoRide(dt); want = r.speed; turn = r.turn; }
    const turnRate = turn * lerp(1.9, 0.9, clamp(h.speed / 10, 0, 1));
    h.turnRate = turnRate; h.drive(dt, want, turnRate);
    const aiming = play && this.armed && E.held('aim') && this.canShoot;
    const a = this.a; a.aiming = aiming;
    if (aiming) { a.playUpper('Pistol_Aim_Neutral', { fade: 0.15 }); a.aimYaw = clamp(angDiff(h.yaw, this.camYaw), -1.6, 1.6); a.aimPitch = this.camPitch + 0.1; a.aimW = 1; }
    else { a.playUpper('Driving_Loop', { fade: 0.25 }); a.aimW = Math.max(0, a.aimW - dt * 5); }
    this.aimK += ((aiming ? 1 : 0) - this.aimK) * Math.min(1, dt * 10);
    if (play && aiming && E.held('shoot') && this.cool <= 0) this.fire();
    if (play && E.hit('reload')) this.reload();
    if (play && E.hit('holster') && this.canShoot) this.draw(!this.armed);
  }
  whistle() { AU.whistle(); if (this.noHorse) { C.toast('Dime\'s not here.', 2); return; } C.toast('You whistle for Dime.', 2); const h = this.horse; if (h && h.dist(this.a) > 6) h.called = this.a; }
  // ---------- camera ----------
  camUpdate(dt) {
    const a = this.a, cam = E.camera;
    const base = this.mounted ? this.mounted.pos.clone().add(V3(0, 2.3, 0)) : a.pos.clone().add(V3(0, this.crouch || this.cover ? 1.15 : 1.55, 0));
    const right = V3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    const dist = lerp(this.camDist, this.mounted ? 3.2 : 1.55, this.aimK);
    const shoulder = lerp(0.45, 0.62, this.aimK) * (this.mounted ? 1.3 : 1);
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const back = V3(-Math.sin(this.camYaw) * cp, -sp, -Math.cos(this.camYaw) * cp);
    const pivot = base.clone().addScaledVector(right, shoulder);
    let want = pivot.clone().addScaledVector(back, dist);
    // walls and terrain
    const fr = E.world.camClear(pivot, want); if (fr < 1) want = pivot.clone().lerp(want, Math.max(0.15, fr - 0.06));
    // buildings and big props: keep a short list of nearby blocker meshes and ray against them
    this._nbT = (this._nbT ?? 0) - dt;
    if (this._nbT <= 0) { this._nbT = 0.5; const q = this.a.pos; this._near = E.world.blockers.filter(m => { if (!m._bs) { m.geometry.computeBoundingSphere(); m._bs = new THREE.Vector3(); } m._bs.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld); const R = 30 + m.geometry.boundingSphere.radius; return m._bs.distanceToSquared(q) < R * R; }); }
    if (this._near && this._near.length) {
      const dv = want.clone().sub(pivot); const L = dv.length(); _ray.set(pivot, dv.divideScalar(L)); _ray.far = L + 0.3;
      const hit = _ray.intersectObjects(this._near, false)[0]; if (hit) want = pivot.clone().addScaledVector(_ray.ray.direction, Math.max(0.3, hit.distance - 0.3));
    }
    const gy = E.world.height(want.x, want.z) + 0.35; if (want.y < gy) want.y = gy;
    if (!this._camInit) { this.camPos.copy(want); this._camInit = true; } else this.camPos.lerp(want, Math.min(1, dt * 18));
    cam.position.copy(this.camPos);
    const look = pivot.clone().addScaledVector(back, -20);
    cam.lookAt(look);
    const fov = lerp(this.mounted ? 55 : 50, 38, this.aimK) + (this.mounted ? clamp(this.mounted.speed - 6, 0, 6) * 0.8 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix();
    E.aimRay = { o: cam.position.clone(), d: look.sub(cam.position).normalize() };
  }
  // ---------- shooting ----------
  fire() {
    const w = WEAP[this.weapon];
    if (this.reloading > 0) return;
    if (this.ammo[this.weapon] <= 0) { AU.dry(); this.cool = 0.3; if (this.reserve[this.weapon] > 0) this.reload(); return; }
    this.ammo[this.weapon]--; this.cool = w.rate;
    const ray = E.aimRay; const muzzle = this.a.muzzle();
    for (let k = 0; k < (w.pellets || 1); k++) {
      const d = ray.d.clone().add(V3((Math.random() - 0.5) * w.spread * 2, (Math.random() - 0.5) * w.spread * 2, (Math.random() - 0.5) * w.spread * 2)).normalize();
      // start the ray at the muzzle's depth along the camera ray so targets between camera and player don't count
      const o = ray.o.clone().addScaledVector(ray.d, Math.max(0, muzzle.clone().sub(ray.o).dot(ray.d)));
      hitscan(o, d, w.range, w.dmg, this, muzzle);
    }
    fx.flash(muzzle); AU.shot(w.kind); E.shake = 0.06;
    this.camPitch += 0.03; this.camYaw += (Math.random() - 0.5) * 0.012;
    this.a.once('Pistol_Shoot', { upperOnly: true, fade: 0.05 }).then(() => {});
    G.noise = { pos: this.a.pos.clone(), t: E.time };
  }
  reload() {
    const w = WEAP[this.weapon]; if (this.reloading > 0 || this.ammo[this.weapon] >= w.mag || this.reserve[this.weapon] <= 0) return;
    this.reloading = w.reload; AU.reload(); if (!this.mounted) this.a.once('Pistol_Reload', { upperOnly: true, fade: 0.1 });
  }
  finishReload() { const w = WEAP[this.weapon]; const n = Math.min(w.mag - this.ammo[this.weapon], this.reserve[this.weapon]); this.ammo[this.weapon] += n; this.reserve[this.weapon] -= n; }
  // ---------- melee ----------
  melee() {
    if (this.meleeCd > 0 || this.mounted) return; this.meleeCd = 0.55;
    const a = this.a; this.combo = (this.combo || 0) + 1; const name = this.combo % 2 ? 'Punch_Jab' : 'Punch_Cross';
    a.busy = true; a.once(name, { fade: 0.08, speed: 1.3 }).then(() => { a.busy = false; });
    AU.whoosh();
    setTimeout(() => {
      let best = null, bd = 1.7;
      for (const t of TARGETS) { if (!t.alive || t === this || !t.melee) continue; const d = t.pos.distanceTo(a.pos); const ang = Math.abs(angDiff(a.yaw, Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z))); if (d < bd && ang < 1.1) { best = t; bd = d; } }
      if (best) { best.melee(this.combo % 3 === 0 ? 45 : 22, a.forward()); AU.punch(); E.shake = 0.12; }
    }, 180);
  }
  // ---------- cover ----------
  toggleCover() {
    if (this.cover) { this.leaveCover(); return; }
    let best = null, bd = 2.2; for (const c of G.cover) { const d = Math.hypot(c.x - this.a.pos.x, c.z - this.a.pos.z); if (d < bd) { bd = d; best = c; } }
    if (best) { this.cover = best; this.crouch = true; C.toast('In cover. Aim to pop up.', 2); }
  }
  leaveCover() { this.cover = null; this.crouch = false; }
  inCover() { return this.cover && !(E.held('aim') && this.armed); }
  // ---------- Deadline ----------
  updateDeadline(dt, play) {
    const D = this.dl, I = E.input;
    if (!D.unlocked) return;
    if (!D.on) {
      D.meter = Math.min(1, D.meter + dt * 0.045 * (this.dlRecharge || 1) * (this.dlFree ? 20 : 1));
      if (play && this.armed && E.hit('deadline') && D.meter > 0.25 && this.canShoot) { D.on = true; D.marks = []; E.slowScale = 0.18; E.slowT = 99; E.stillOn = true; AU.deadline(true); this.dlRelease = false; }
    } else {
      D.meter -= E.rdt * 0.16 * (this.dlFree ? 0 : 1); // dlFree: someone else is paying for it
      if (E.hit('mark') && D.marks.length < 6) { const t = this.pickTarget(); if (t) { D.marks.push(t); AU.mark(); fx.mark(t); } }
      if (!E.held('deadline') || D.meter <= 0 || !play) this.endDeadline(play);
    }
  }
  pickTarget() {
    const r = E.aimRay; let best = null, bd = 0.08;
    for (const t of TARGETS) {
      if (!t.alive || t === this || !t.head) continue; const h = t.head(); const v = h.clone().sub(r.o); const along = v.dot(r.d); if (along < 1) continue;
      const off = v.addScaledVector(r.d, -along).length() / along; if (off < bd && !E.world.blocks(r.o, h)) { bd = off; best = t; }
    }
    return best;
  }
  async endDeadline(play) {
    const D = this.dl; D.on = false; E.stillOn = false; E.slowScale = 1; E.slowT = 0; AU.deadline(false);
    const marks = D.marks.slice(); D.marks = []; fx.clearMarks();
    for (const t of marks) {
      if (!t.alive) continue; if (this.ammo[this.weapon] <= 0) break;
      this.ammo[this.weapon]--; const m = this.a.muzzle(); const h = t.head();
      this.a.faceNow(h); fx.flash(m); AU.shot(WEAP[this.weapon].kind); fx.tracer(m, h);
      t.damage(999, h.clone().sub(m).normalize(), 'head', this);
      this.a.once('Pistol_Shoot', { upperOnly: true, fade: 0.03 });
      await E.wait(0.16);
    }
  }
  // ---------- damage ----------
  damage(n, dir, part, src) {
    if (!this.alive || this.god) return;
    if (this.inCover()) n *= 0.25;
    if (this.mounted) n *= 0.8;
    this.hp -= n * (G.dmgMul ?? 1); this.lastHurt = E.time; E.hurtFx(0.5 + n / 40); E.shake = 0.1; AU.hit(0.7);
    if (this.hp <= 0) { this.hp = 0; this.alive = false; G.onPlayerDeath && G.onPlayerDeath(); }
  }
  // ---------- interact ----------
  interactUpdate(play) {
    let best = null, bd = 1e9; const p = this.mounted ? this.mounted.pos : this.a.pos;
    if (play) for (const it of this.interacts) {
      if (it.done || (it.cond && !it.cond()) || (it.mounted !== undefined && !!it.mounted !== !!this.mounted)) continue;
      const d = Math.hypot(it.pos.x - p.x, it.pos.z - p.z); if (d < it.r && d < bd) { bd = d; best = it; }
    }
    if (!best && play && !this.mounted && this.horse && this.horse.dist(this.a) < 2.6 && this.canMount !== false) best = { label: 'Mount Dime', fn: () => this.mount(this.horse), r: 3, pos: this.horse.pos };
    this.near = best;
    C.prompt(best ? `{interact} ${best.label}` : null);
    if (best && E.hit('interact')) { E.consume('interact'); if (best.once) best.done = true; best.fn(); }
  }
  addInteract(o) { this.interacts.push(o); return o; }
  clearInteracts() { this.interacts.length = 0; }
  hudUpdate() {
    const w = WEAP[this.weapon];
    $('hp').style.width = (this.hp / this.maxHp * 100) + '%';
    $('dlbar').style.width = (this.dl.meter * 100) + '%'; $('dlwrap').style.display = this.dl.unlocked ? '' : 'none';
    $('ammo').textContent = this.armed ? `${this.ammo[this.weapon]} / ${this.reserve[this.weapon]}` : '';
    $('xhair').classList.toggle('on', this.aimK > 0.5 || this.dl.on);
    $('hpwrap').classList.toggle('low', this.hp < 35);
  }
}
export { WEAP };
