// Scene helpers for chapter scripts.
import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { Actor } from './actor.js';
import { Horse } from './horse.js';
import { C } from './cine.js';
import { AU } from './audio.js';
import { G, fx, TARGETS, pan } from './combat.js';
import { SKY } from './world.js';
import { Mover } from './nav.js';
export { Mover };
export { THREE, E, V3, C, AU, G, SKY, rand, clamp };

export const CAST = {}; window.__CAST = CAST; // name -> Actor
export function npc(key, spec, x, z, yaw = 0) { const a = new Actor({ name: key, ...spec }); a.setPos(x, z, yaw); CAST[key] = a; return a; }
export function horse(o, x, z, yaw = 0) { const h = new Horse(o); h.setPos(x, z, yaw); h.onStep = (hh, v) => AU.hoof(v > 6 ? 1.1 : 0.7, hh.pos.distanceTo(E.camera.position), pan(hh.pos)); return h; }

// walk/run an actor to a point (resolves on arrival). o.run, o.face (yaw or point after arrival)
export function walkTo(a, x, z, o = {}) {
  const spd = o.speed ?? (o.run ? 4.6 : 1.35);
  const anim = o.anim ?? (spd > 3.5 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop');
  const ts = o.anim ? 1 : spd > 3.5 ? spd / 3.6 : spd > 2 ? spd / 2.7 : spd / 1.05;
  a.walking = true; const mv = new Mover(0.3), goal = V3(x, 0, z); let arrived = false;
  return new Promise(res => {
    const f = E.add(dt => {
      const d = Math.hypot(x - a.pos.x, z - a.pos.z);
      if (d < 0.25 || arrived || !a.walking) {
        E.remove(f); a.walking = false; a.play(o.idle || 'Idle_Loop', { fade: 0.35 });
        if (o.face !== undefined) turnTo(a, o.face); res(); return;
      }
      a.playLower(anim, { speed: ts }); if (!a.busy) a.playUpper(o.upper || anim, { speed: ts });
      if (mv.step(a, goal, spd, dt, 7) < 0.25) arrived = true;
    });
  });
}
export function turnTo(a, t, dur = 0.5) {
  const want = typeof t === 'number' ? t : Math.atan2((t.pos || t).x - a.pos.x, (t.pos || t).z - a.pos.z);
  const from = a.yaw, d = angDiff(from, want); let k = 0;
  return new Promise(res => { const f = E.add(dt => { k = Math.min(1, k + dt / dur); a.setYaw(from + d * k * k * (3 - 2 * k)); if (k >= 1) { E.remove(f); res(); } }); });
}
// NPC horse driver: follow a list of waypoints, or keep pace beside the player's horse
export function rideRoute(h, pts, o = {}) {
  let i = 0;
  return new Promise(res => {
    const f = E.add(dt => {
      if (h.stopDriver) { E.remove(f); res(); return; }
      const t = pts[i]; const d = Math.hypot(t[0] - h.pos.x, t[1] - h.pos.z);
      if (d < (o.reach ?? 6)) { i++; if (i >= pts.length) { E.remove(f); h.turnRate = 0; const stop = E.add(dt2 => { h.drive(dt2, 0, 0); if (h.speed < 0.1) E.remove(stop); }); res(); return; } }
      const want = Math.atan2(t[0] - h.pos.x, t[1] - h.pos.z); const turn = clamp(angDiff(h.yaw, want) * 2, -1.4, 1.4);
      let spd = typeof o.speed === 'function' ? o.speed() : (o.speed ?? 6);
      h.turnRate = turn; h.drive(dt, spd * (1 - Math.min(0.6, Math.abs(turn) * 0.25)), turn);
    });
  });
}
// keep `h` riding alongside `lead` (offset to the side, slightly behind)
export function rideAlong(h, lead, side = 1, back = 1.5) {
  const f = E.add(dt => {
    if (h.stopDriver) { E.remove(f); return; }
    const L = lead.mounted || lead; const ly = L.yaw; const r = V3(-Math.cos(ly), 0, Math.sin(ly));
    const tgt = L.pos.clone().addScaledVector(r, 3.2 * side).addScaledVector(L.forward(), -back);
    const d = Math.hypot(tgt.x - h.pos.x, tgt.z - h.pos.z);
    const ahead = V3(tgt.x - h.pos.x, 0, tgt.z - h.pos.z).dot(h.forward());
    const want = d > 3 ? Math.atan2(tgt.x - h.pos.x, tgt.z - h.pos.z) : ly;
    const turn = clamp(angDiff(h.yaw, want) * 2.2, -1.5, 1.5);
    const ls = Math.max(0, (L.speed ?? 0));
    const spd = d < 1 ? ls : clamp(ls + ahead * 0.8, 0, 11);
    h.turnRate = turn; h.drive(dt, spd, turn);
  });
  return () => E.remove(f);
}

// a companion: follows the player on foot, and when the player rides she gets on her own horse
// (it is brought up if it was left far off) and rides alongside; she gets down when the player does.
// The returned stop() leaves her on foot, standing, wherever she is.
export function companion(a, h, o = {}) {
  const dist = o.dist ?? 2.5, mv = new Mover(0.3); let along = null;
  const getDown = () => {
    if (along) { along(); along = null; }
    if (h && h.rider === a) { h.dismount(); const r = V3(-Math.cos(h.yaw), 0, Math.sin(h.yaw)), p = h.pos.clone().addScaledVector(r, -1.1); a.setPos(p.x, p.z, h.yaw); a.play('Idle_Loop', { fade: 0.3 }); }
  };
  const f = E.add(dt => {
    const P = G.player; if (!P || E.camMode !== 'follow' || a.walking) return;
    if (h && h.rider === a) {
      if (P.mounted) return; // riding along
      if (along) { along(); along = null; }
      h.drive(dt, 0, 0); if (h.speed < 0.5) getDown();
      return;
    }
    if (h && P.mounted && !h.passenger) {
      // run to her horse and get up; if it's far off, it comes to her (from behind the camera's view)
      if (h.dist(a) > 30) { const b = V3(a.pos.x - E.camera.position.x, 0, a.pos.z - E.camera.position.z).normalize(); h.setPos(a.pos.x + b.x * 7, a.pos.z + b.z * 7, Math.atan2(-b.x, -b.z)); h.speed = 0; }
      if (h.dist(a) < 1.7) { h.mount(a); a.setYaw(h.yaw); along = rideAlong(h, P, o.side ?? 1, o.back ?? 2.5); return; }
      a.play('Sprint_Loop', { speed: 1.2 }); mv.step(a, h.pos, 4.6, dt);
      return;
    }
    const p = P.a.pos, d = a.dist(p);
    if (d > dist + 0.6) {
      const spd = d > 8 ? 4.6 : d > 4 ? 3 : 1.4; mv.step(a, p, spd, dt, 6);
      a.play(spd > 3.5 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop', { speed: spd > 3.5 ? spd / 3.6 : spd > 2 ? spd / 2.7 : spd / 1.05 });
    } else a.play('Idle_Loop', { fade: 0.4 });
  });
  return () => { E.remove(f); getDown(); if (h) { h.speed = 0; h.turnRate = 0; } };
}

// ---------- dialogue scenes ----------
// lines: [speakerKey|null, text, opts] or functions. Opts: shot (fn|'close'|'ots'|'two'|'keep'), to (listener key), dur, ambient
export async function scene(lines, o = {}) {
  let last = null, alt = 0;
  for (const l of lines) {
    if (typeof l === 'function') { await l(); continue; }
    const [k, text, lo = {}] = l; const a = k ? CAST[k] : null; const to = lo.to ? CAST[lo.to] : o.pair ? CAST[o.pair.find(x => x !== k)] : null;
    if (!o.ambient && a && lo.shot !== 'keep') {
      if (typeof lo.shot === 'function') lo.shot(a, to);
      else if (lo.shot === 'two' && to) C.two(a, to, lo.cam || {});
      else if (lo.shot === 'ots' && to) C.ots(to, a, lo.cam || {});
      else if (lo.shot === 'close' || !to) C.close(a, { at: to, ...(lo.cam || {}) });
      else { // alternate close-up and over-the-shoulder when the speaker changes
        if (last !== k) alt++;
        (alt % 2 ? C.close(a, { at: to, ...(lo.cam || {}) }) : C.ots(to, a, lo.cam || {}));
      }
    }
    last = k;
    const who = lo.who ?? (a ? a.name : '');
    await C.say(who, text, { a, to: to ? to : undefined, ambient: o.ambient, dur: lo.dur, gesture: lo.gesture });
    if (lo.after) await E.wait(lo.after);
  }
}
// ambient chatter during gameplay; doesn't block unless awaited
export async function chatter(lines) { return scene(lines, { ambient: true }); }

export async function cutIn() { E.camMode = 'cine'; C.letterbox(true); C.hud(false); C.prompt(null); if (G.player) G.player.controls = false; }
export async function cutOut() { C.stop(); C.letterbox(false); C.hud(true); E.camMode = 'follow'; if (G.player) { G.player.controls = true; G.player._camInit = false; } }

// ---------- allies ----------
// An ally that fights beside the player: takes cover near the player, shoots enemies it can see. Can't die (story ally).
export class Ally {
  constructor(a, o = {}) {
    this.a = a; this.acc = o.acc ?? 0.5; this.dmg = o.dmg ?? 40; this.cool = 1; this.cover = null; this.gun = o.gun;
    this.on = true; this.mv = new Mover(0.3); this._u = E.add(dt => this.update(dt));
  }
  update(dt) {
    if (!this.on || E.camMode !== 'follow') return;
    const a = this.a; const P = G.player;
    let best = null, bd = 1e9; for (const e of G.enemies) { if (!e.alive) continue; const d = a.dist(e.pos); if (d < bd && !E.world.blocks(a.headPos(), e.head())) { bd = d; best = e; } }
    // move to cover near the player
    if (!this.cover || this.cover.taken && this.cover.taken !== this || Math.hypot(this.cover.x - P.a.pos.x, this.cover.z - P.a.pos.z) > 12) {
      let bc = null, bs = 1e9; for (const c of G.cover) { if (c.taken && c.taken !== this) continue; const d = Math.hypot(c.x - P.a.pos.x, c.z - P.a.pos.z); if (d > 3 && d < bs) { bs = d; bc = c; } }
      if (this.cover) this.cover.taken = null; this.cover = bc; if (bc) bc.taken = this;
    }
    const goal = this.cover ? V3(this.cover.x, 0, this.cover.z) : P.a.pos;
    const d = Math.hypot(goal.x - a.pos.x, goal.z - a.pos.z);
    if (d > (this.cover ? 0.5 : 4)) {
      this.mv.step(a, goal, 3.6, dt);
      a.playLower('Jog_Fwd_Loop', { speed: 1.3 }); a.playUpper(best ? 'Pistol_Aim_Neutral' : 'Jog_Fwd_Loop');
    } else {
      if (best) a.face(best.pos, 6, dt);
      const peek = (E.time % 3.2) > 1.2;
      a.playLower(this.cover && !peek ? 'Crouch_Idle_Loop' : 'Pistol_Idle_Loop'); a.playUpper(this.cover && !peek ? 'Crouch_Idle_Loop' : best ? 'Pistol_Aim_Neutral' : 'Pistol_Idle_Loop');
      this.cool -= dt;
      if (best && this.cool <= 0 && (!this.cover || peek)) {
        this.cool = rand(1.3, 2.4); const m = a.muzzle(); fx.flash(m); AU.shot('rifle', a.pos.distanceTo(E.camera.position), pan(m)); a.once('Pistol_Shoot', { upperOnly: true, fade: 0.05 });
        const h = best.head().add(V3(0, -0.35, 0));
        if (Math.random() < this.acc) { best.damage(this.dmg, h.clone().sub(m).normalize(), 'body', this); fx.tracer(m, h); } else fx.tracer(m, h.clone().add(V3(rand(-1, 1), rand(0, 1), rand(-1, 1))));
      }
    }
  }
  stop() { this.on = false; E.remove(this._u); if (this.cover) this.cover.taken = null; }
}

// ---------- misc ----------
export function waitNear(p, r, getPos = () => (G.player.mounted ? G.player.mounted.pos : G.player.a.pos)) { window.__goal = p; return E.until(() => { const q = getPos(); return Math.hypot(q.x - p.x, q.z - p.z) < r; }).then(() => { window.__goal = null; }); }
export function marker(p, color = 0xe8b878) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.position.set(p.x, E.world.height(p.x, p.z) + 30, p.z); E.scene.add(m); return () => E.scene.remove(m);
}
export async function goal(p, r, text) { C.obj(text); const rm = marker(p); await waitNear(p, r); rm(); }
export function timeTo(t, dur) { const a = SKY.tod; let k = 0; return new Promise(res => { const f = E.add(dt => { k = Math.min(1, k + dt / dur); SKY.tod = a + (t - a) * k; if (k >= 1) { E.remove(f); res(); } }); }); }
