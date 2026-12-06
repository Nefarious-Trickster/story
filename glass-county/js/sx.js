// Scene helpers for chapter scripts.
import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { Actor } from './actor.js';
import { Horse } from './horse.js';
import { C } from './cine.js';
import { AU } from './audio.js';
import { G, fx, TARGETS, pan } from './combat.js';
import { SKY } from './world.js';
export { THREE, E, V3, C, AU, G, SKY, rand, clamp };

export const CAST = {}; window.__CAST = CAST; // name -> Actor
export function npc(key, spec, x, z, yaw = 0) { const a = new Actor({ name: key, ...spec }); a.setPos(x, z, yaw); CAST[key] = a; return a; }
export function horse(o, x, z, yaw = 0) { const h = new Horse(o); h.setPos(x, z, yaw); h.onStep = (hh, v) => AU.hoof(v > 6 ? 1.1 : 0.7, hh.pos.distanceTo(E.camera.position), pan(hh.pos)); return h; }

// walk/run an actor to a point (resolves on arrival). o.run, o.face (yaw or point after arrival)
export function walkTo(a, x, z, o = {}) {
  const spd = o.speed ?? (o.run ? 4.6 : 1.35);
  const anim = o.anim ?? (spd > 3.5 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop');
  const ts = o.anim ? 1 : spd > 3.5 ? spd / 3.6 : spd > 2 ? spd / 2.7 : spd / 1.05;
  a.walking = true;
  return new Promise(res => {
    const f = E.add(dt => {
      const d = Math.hypot(x - a.pos.x, z - a.pos.z);
      if (d < 0.25 || !a.walking) {
        E.remove(f); a.walking = false; a.play(o.idle || 'Idle_Loop', { fade: 0.35 });
        if (o.face !== undefined) turnTo(a, o.face); res(); return;
      }
      a.face(V3(x, 0, z), 7, dt); a.playLower(anim, { speed: ts }); if (!a.busy) a.playUpper(o.upper || anim, { speed: ts });
      const f2 = a.forward(); const step = Math.min(d, spd * dt);
      a.pos.x += f2.x * step; a.pos.z += f2.z * step; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z);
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
    this.on = true; this._u = E.add(dt => this.update(dt));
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
      a.face(goal, 8, dt); const f = a.forward(); a.pos.x += f.x * 3.6 * dt; a.pos.z += f.z * 3.6 * dt; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z);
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
