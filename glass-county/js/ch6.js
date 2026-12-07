// CHAPTER VI: OUTSIDE
// Jody takes Teo through the Company door, leaves Dime, and walks the service tunnel out into Meridian.
// Teo finds his street. A reporter finds them. Jody breaks into the archive for her own file and finds out what she is.
import { angDiff } from './engine.js';
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, walkTo, turnTo, scene, chatter, cutIn, cutOut, goal, marker, Mover } from './sx.js';
import { height, BOXES, addBox } from './world.js';
import { Gunman, Shepherd, fx, TARGETS } from './combat.js';
import { swarm, TICKERS } from './machines.js';
import { HORSES } from './horse.js';
import { BIKES } from './vehicles.js';
import { HERD } from './wildlife.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { notebook, PAGES, logo, ink, pencil } from './paper.js';
import { bastion } from './ch4.js';
import { buildOutside, setMode, OUT, SP, TN, FL, AR, CR, TRAIN, STATION, FLAT, ARC, CAR, tunnelPower, inFlood, walkers, clearWalkers, screen, snapFace } from './meridian.js';

const CPS = ['door', 'tunnel', 'street', 'flat', 'rhodes', 'archive', 'okafor', 'choice'];
let S, P, dime, teo, rh, ok, B;
const H = (x, z) => E.world.height(x, z);
const BOT = () => !!window.__onChoice; // the test autopilot is driving

export default async function chapter6(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp6 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp6', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp6: 0 });
}

async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

// ---------- setup ----------
function setup() {
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'mercy', 'ezra', 'gil', 'kett', 'ma']) if (CAST[k]) CAST[k].root.visible = false;
  teo = CAST.teo || npc('teo', LOOK.teo, 0, 0); teo.root.visible = true; teo.hold(null);
  rh = CAST.rhodes || npc('rhodes', LOOK.rhodes, 0, 0); rh.root.visible = false;
  ok = CAST.okafor || npc('okafor', LOOK.okafor, 0, 0); ok.root.visible = false;
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); if (h !== dime) { h.root.visible = false; h.setPos(-300, 200); } }
  BIKES.forEach(b => b.dispose && b.dispose()); [...HERD].forEach(s => s.dispose()); [...TICKERS].forEach(t => t.dispose());
  for (const e of [...G.enemies]) { if (e instanceof Shepherd || e.dispose) e.dispose(); } G.enemies.clear();
  G.cover.length = 0; E.fireMul = 0.3;
  B = bastion(); buildOutside();
  flashlights(); for (const l of SPL) { OUT.objs.push(l); l.visible = !!OUT.out; } // the guards' torches: made once, lit only outside
  P.canShoot = true; P.draw(false); P.dlFree = false; P.noHorse = false;
  dlMark();
}
function stand(a, x, z, look, anim = 'Idle_Loop') { a.setPos(x, z); if (look) a.faceNow(look.pos || look); a.play(anim, { fade: 0.1 }); a.walking = false; a.root.visible = true; }
function put(a, p, look, anim) { stand(a, p.x, p.z, look, anim); }
async function aside(fn) { const saved = [...P.interacts]; P.clearInteracts(); try { await fn(); } finally { P.clearInteracts(); P.interacts.push(...saved); } }
function flash() { let el = document.getElementById('camflash'); if (!el) { el = document.createElement('div'); el.id = 'camflash'; el.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:12;transition:opacity .6s'; document.body.appendChild(el); } el.style.transition = 'none'; el.style.opacity = 0.9; requestAnimationFrame(() => { el.style.transition = 'opacity .7s'; el.style.opacity = 0; }); AU.click(); }

// ---------- the Deadline watermark ----------
export const DLM = { text: '', alpha: 0.3 };
export function dlMark() {
  let el = document.getElementById('dlmark');
  if (!el) {
    el = document.createElement('div'); el.id = 'dlmark'; el.style.cssText = 'position:fixed;right:3.2vw;top:8vh;font:600 12px/1.6 monospace;letter-spacing:.3em;color:#a0e6ff;opacity:0;z-index:9;pointer-events:none;text-align:right;transition:opacity .25s';
    document.body.appendChild(el);
    E.add(() => { el.textContent = DLM.text; el.style.opacity = G.player && G.player.dl && G.player.dl.on && DLM.text ? DLM.alpha * (0.85 + 0.15 * Math.sin(E.time * 40 * (Math.random() < 0.05 ? 3 : 1))) : 0; });
  }
}

// ---------- followers ----------
// a trail of where the leader has been; followers walk it at a distance
const TR = { pts: [], base: 0, f: null, lead: null };
function trailOf(lead) {
  TR.lead = lead; TR.pts = [lead.pos.clone()]; TR.base = 0;
  if (TR.f) E.remove(TR.f);
  TR.f = E.add(() => { const p = TR.lead.pos, l = TR.pts[TR.pts.length - 1]; if (Math.hypot(p.x - l.x, p.z - l.z) > 0.8) { TR.pts.push(p.clone()); if (TR.pts.length > 700) { TR.pts.shift(); TR.base++; } } });
}
const FOL = new Map();
function follow(a, back = 2.4) {
  unfollow(a); a.walking = false; const mv = new Mover(0.3);
  let k = TR.base, bd = 1e9; TR.pts.forEach((p, i) => { const d = a.dist(p); if (d < bd) { bd = d; k = TR.base + i; } });
  const o = { hide: null };
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || a.walking) return;
    // in a fight he gets down wherever he\'s put himself
    const fight = [...G.enemies].some(e => e.alive && e.alert === true && !e.scripted && e.pos.distanceTo(a.pos) < 30);
    if (fight) { if (!o.hide) o.hide = a.pos.clone(); a.playLower('Crouch_Idle_Loop', { fade: 0.3 }); a.playUpper('Crouch_Idle_Loop', { fade: 0.3 }); return; }
    if (o.hide) { o.hide = null; let bi = 0, bb = 1e9; TR.pts.forEach((p, i) => { const d = a.dist(p); if (d < bb) { bb = d; bi = i; } }); k = TR.base + bi; }
    if (!TR.pts.length) return; const last = TR.base + TR.pts.length - 1; if (k < TR.base) k = TR.base; if (k > last) k = last;
    const tgt = TR.pts[k - TR.base]; const d = a.dist(tgt);
    const left = (last - k) * 0.8 + d; const crouch = TR.lead === P.a && P.crouch;
    if (left <= back) { a.face(TR.lead.pos, 4, dt); const cr = crouch ? 'Crouch_Idle_Loop' : 'Idle_Loop'; a.playLower(cr, { fade: 0.3 }); a.playUpper(cr, { fade: 0.3 }); return; }
    if (d < 0.6 && k < last) { k++; return; }
    const wet = inFlood(a.pos) ? 0.55 : 1;
    const spd = (left > back + 10 ? 5.0 : left > back + 3 ? 3.2 : crouch ? 1.4 : 1.5) * wet;
    const anim = crouch && spd < 4 ? 'Crouch_Fwd_Loop' : spd > 4 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop';
    const ts = anim === 'Sprint_Loop' ? spd / 3.6 : anim === 'Jog_Fwd_Loop' ? spd / 2.7 : anim === 'Walk_Loop' ? spd / 1.05 : 1;
    a.playLower(anim, { speed: ts }); a.playUpper(anim, { speed: ts });
    mv.step(a, tgt, anim === 'Crouch_Fwd_Loop' ? Math.min(spd, 1.6) : spd, dt);
  });
  FOL.set(a, f);
}
function unfollow(a) { const f = FOL.get(a); if (f) { E.remove(f); FOL.delete(a); } }
function unfollowAll() { for (const a of [...FOL.keys()]) unfollow(a); }
// a leader walks waypoints and waits when the player falls behind
function lead(a, pts, o = {}) {
  let i = 0; a.walking = false; const mv = new Mover(0.3);
  const ctl = { pause: false, done: false, i: () => i, set(p) { pts = p; i = 0; ctl.done = false; }, stop() { E.remove(f); } };
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || ctl.pause || a.walking) return;
    const t = pts[i];
    if (!t) { if (!ctl.done) { ctl.done = true; a.play('Idle_Loop', { fade: 0.3 }); } a.face(P.a.pos, 4, dt); return; }
    const tv = V3(t[0], 0, t[1]); const pd = a.dist(P.a.pos);
    const behind = V3(P.a.pos.x - a.pos.x, 0, P.a.pos.z - a.pos.z).dot(V3(tv.x - a.pos.x, 0, tv.z - a.pos.z)) < 0;
    if (pd > (o.wait ?? 9) && behind) { a.face(P.a.pos, 5, dt); a.playLower('Idle_Loop', { fade: 0.3 }); a.playUpper('Idle_Loop', { fade: 0.3 }); return; }
    const d = a.dist(tv); if (d < 0.8) { i++; if (o.onPoint) o.onPoint(i); return; }
    const s = o.speed ?? 1.5; const an = s > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop'; const ts = an === 'Jog_Fwd_Loop' ? s / 2.7 : s / 1.05;
    a.playLower(an, { speed: ts }); a.playUpper(an, { speed: ts });
    mv.step(a, tv, s, dt, 7);
  });
  return ctl;
}
// lines that play when the player has walked a certain distance
function walkTalk(evs) {
  let odo = 0, last = P.a.pos.clone(), busy = false; const list = [...evs].sort((a, b) => a.at - b.at);
  const f = E.add(() => {
    const p = P.a.pos; const d = Math.hypot(p.x - last.x, p.z - last.z); if (d < 20) odo += d; last.copy(p);
    if (busy || !list.length || E.camMode !== 'follow') return;
    if (list[0].when ? list[0].when() : odo >= list[0].at) { const e = list.shift(); busy = true; Promise.resolve(typeof e.lines === 'function' ? e.lines() : chatter(e.lines)).then(() => busy = false); }
  });
  return { stop() { E.remove(f); }, get busy() { return busy; } };
}

// ---------- guards: patrols with lights, who see you in front of them ----------
const WATCH = new Set(); const SPL = [];
const markTex = ch => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); c.font = 'bold 52px Arial'; c.textAlign = 'center'; c.fillStyle = ch === '!' ? '#ff5030' : '#ffd060'; c.strokeStyle = '#000'; c.lineWidth = 5; c.strokeText(ch, 32, 52); c.fillText(ch, 32, 52); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
let TQ = null, TB = null;
function flashlights() {
  if (SPL.length) return;
  for (let i = 0; i < 4; i++) { const s = new THREE.SpotLight(0xfff0d8, 0, 20, 0.4, 0.5, 1.4); s.position.set(0, -60, 0); E.scene.add(s, s.target); SPL.push(s); }
  TQ = markTex('?'); TB = markTex('!');
  E.add(watchUpdate);
}
function guard(i, x, z, route, o = {}) {
  const g = new Gunman(LOOK.enforcer(i + 2), x, z, { hp: o.hp ?? 55, acc: o.acc ?? 0.34, dmg: o.dmg ?? 15, gun: o.gun || 'Pistol_1', yaw: o.yaw ?? 0 });
  g.scripted = true; g.route = route; g.ri = 0; g.sus = 0; g.wait = rand(0.5, 2); g.mv2 = new Mover(0.34); g.city = !!o.city; g.post = V3(x, 0, z); g.baseYaw = o.yaw ?? 0;
  g.lamp = o.lamp !== false; g.name = 'Guard';
  g.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: TQ, depthTest: false, fog: false, transparent: true })); g.mark.scale.setScalar(0.4); g.mark.visible = false; E.scene.add(g.mark);
  const disp = g.dispose.bind(g); g.dispose = () => { WATCH.delete(g); E.scene.remove(g.mark); disp(); };
  WATCH.add(g);
  P.addInteract({ pos: g.a.pos, r: 1.9, label: 'Take him down', cond: () => g.alive && g.scripted && g.sus < 0.95 && behind(g), fn: () => takedown(g) });
  return g;
}
function behind(g) { const f = g.a.forward(), to = V3(P.a.pos.x - g.pos.x, 0, P.a.pos.z - g.pos.z).normalize(); return f.dot(to) < -0.35; }
async function takedown(g) {
  if (!g.alive || !g.scripted) return;
  P.a.faceNow(g.pos); P.a.busy = true; const pr = P.a.once('Punch_Cross', { fade: 0.08 }); AU.punch(); E.shake = 0.15;
  await E.wait(0.25); g.scripted = false; g.die(P.a.forward(), 'body'); g.mark.visible = false;
  await pr; P.a.busy = false;
}
function alarmGuard(g, shout = true) {
  if (!g.alive || !g.scripted) return;
  g.scripted = false; g.alert = true; g.sus = 1; g.anchor.copy(g.pos);
  AU.setMood('combat'); S.flags.seen6 = true;
  if (shout) chatter([[null, ['Hey! Hey, stop!', 'Over here!', 'Contact! In the—', 'Stop right there!'][Math.floor(Math.random() * 4)], { who: 'Guard' }]]);
  for (const o of WATCH) if (o !== g && o.alive && o.scripted && o.pos.distanceTo(g.pos) < 30) setTimeout(() => alarmGuard(o, false), 400 + Math.random() * 800);
}
function watchUpdate(dt) {
  let si = 0; const lit = OUT.mode === 'inside' || OUT.mode === 'city';
  if (E.camMode === 'follow') {
    const pe = P.a.headPos(), crouch = P.crouch;
    for (const g of WATCH) {
      if (!g.alive) { g.mark.visible = false; continue; }
      if (g.lamp && lit && si < SPL.length && g.pos.distanceTo(E.camera.position) < 45) { const s = SPL[si++]; const h = g.head(), f = g.a.forward(); s.position.set(h.x + f.x * 0.35, h.y - 0.3, h.z + f.z * 0.35); s.target.position.set(h.x + f.x * 6, h.y - 1.4, h.z + f.z * 6); s.intensity = 70; }
      g.mark.position.copy(g.head()); g.mark.position.y += 0.6;
      if (!g.scripted) { g.mark.visible = !!g.alert; g.mark.material.map = TB; g.mark.scale.setScalar(0.45); continue; }
      const d = g.a.dist(P.a.pos), f = g.a.forward(), to = V3(P.a.pos.x - g.pos.x, 0, P.a.pos.z - g.pos.z).normalize();
      const ang = Math.acos(clamp(f.dot(to), -1, 1));
      const range = g.city ? 24 : crouch ? 9 : 17;
      let sees = P.alive && d < range && ang < (g.city ? 0.95 : 0.72) && !E.world.blocks(g.head(), pe);
      if (g.city && !(P.armed || (P.speed > 4.5 && d < 7))) sees = false; // in town a stranger\'s only odd; a drawn gun isn\'t
      const heard = (G.noise && E.time - G.noise.t < 0.4 && G.noise.pos.distanceTo(g.pos) < 45) || (!g.city && !crouch && P.speed > 4.5 && d < 7);
      g.sus = clamp(g.sus + (sees ? dt * (d < 6 ? 2.6 : 1.15) : -dt * 0.3), 0, 1); if (heard) g.sus = 1;
      g.mark.visible = g.sus > 0.05; g.mark.material.map = TQ; g.mark.scale.setScalar(0.25 + g.sus * 0.3);
      if (g.sus >= 1) { alarmGuard(g); continue; }
      // patrol, or stop and look when something\'s off
      if (g.sus > 0.25) { g.a.face(P.a.pos, 2.5, dt); g.a.playLower('Pistol_Idle_Loop', { fade: 0.3 }); g.a.playUpper('Pistol_Aim_Down', { fade: 0.3 }); continue; }
      const t = g.route && g.route[g.ri];
      if (!t) { g.a.setYaw(g.baseYaw + Math.sin(E.time * 0.35 + g.post.x) * 0.9); g.a.playLower('Pistol_Idle_Loop', { fade: 0.3 }); g.a.playUpper('Pistol_Idle_Loop', { fade: 0.3 }); continue; }
      if (g.wait > 0) { g.wait -= dt; g.a.playLower('Pistol_Idle_Loop', { fade: 0.3 }); g.a.playUpper('Pistol_Idle_Loop', { fade: 0.3 }); continue; }
      const tv = V3(t[0], 0, t[1]);
      if (g.a.dist(tv) < 0.6) { g.ri = (g.ri + 1) % g.route.length; g.wait = rand(1.5, 3.5); continue; }
      g.mv2.step(g.a, tv, 1.2, dt, 7); g.a.playLower('Walk_Loop', { speed: 1.15 }); g.a.playUpper('Pistol_Idle_Loop', { fade: 0.3 });
    }
  }
  for (let i = si; i < SPL.length; i++) SPL[i].intensity = 0;
}
function clearGuards() { for (const g of [...WATCH]) g.dispose(); WATCH.clear(); }
function fightOver() { return ![...G.enemies].some(e => e.alive && !e.scripted); }

// ---------- pages ----------
function pages() {
  if (PAGES[12]) return;
  const type = (c, t, x, y, f = '15px "Courier New", monospace', a = 0.86) => { c.font = f; c.fillStyle = `rgba(28,28,34,${a})`; c.fillText(t, x, y); };
  const form = (c, W, H, title) => { c.fillStyle = '#e6e2d6'; c.fillRect(0, 0, W, H); for (let k = 0; k < 1800; k++) { c.fillStyle = `rgba(90,90,80,${Math.random() * 0.05})`; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); } logo(c, 46, 44, 20, 1.6); type(c, 'HALVORSEN-TEAGUE', 78, 40, 'bold 18px Arial'); type(c, title, 78, 60, '12px Arial', 0.7); c.fillStyle = 'rgba(30,30,40,.5)'; c.fillRect(24, 74, W - 48, 1.5); };
  PAGES[12] = (c, W, H) => { // the clipboard on the tram
    form(c, W, H, 'SERVICE 4  ·  MAINTENANCE LOG  ·  SHEET 31');
    type(c, 'DAY    SHIFT  NOTES                                  INIT', 30, 100, 'bold 13px "Courier New", monospace');
    const rows = [['03-11', 'N', 'Relay cab 4-N reset. OBS relay nominal.', 'DK'], ['03-12', 'N', 'Grate 4-N sticks. Greased it.', 'DK'], ['03-14', 'D', 'Walkers 2 & 5 back on cradles, bay 4.', 'RP'], ['03-19', 'N', 'Flood past km 4 again. Pump out.', 'DK'], ['03-19', 'N', 'Tickers in the cable run km 4.5 (!!)', 'DK'], ['03-20', '-', 'CLOSED to foot traffic per Dir. order', '—'], ['03-20', '-', 'Leave OBS relay ON regardless.', 'SO']];
    rows.forEach((r, i) => { const y = 132 + i * 34; type(c, r[0], 30, y); type(c, r[1], 108, y); type(c, r[2], 150, y, i === 6 ? 'italic 15px Georgia' : undefined); type(c, r[3], 566, y); c.fillStyle = 'rgba(80,90,120,.25)'; c.fillRect(24, y + 10, W - 48, 1); });
  };
  PAGES[13] = (c, W, H) => { // Teo\'s drawing on the fridge
    c.fillStyle = '#f2efe6'; c.fillRect(0, 0, W, H);
    const cray = (pts, col, w = 6) => { for (let k = 0; k < 3; k++) { c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = w - k * 1.5; c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, y], i) => { const jx = x + (Math.random() - 0.5) * 3, jy = y + (Math.random() - 0.5) * 3; i ? c.lineTo(jx, jy) : c.moveTo(jx, jy); }); c.stroke(); } c.globalAlpha = 1; };
    // the green train along the top, on legs
    cray([[60, 70], [580, 70], [580, 130], [60, 130], [60, 70]], '#2a9a4a', 7); for (let x = 90; x < 560; x += 70) cray([[x, 84], [x + 40, 84], [x + 40, 112], [x, 112], [x, 84]], '#2a9a4a', 4);
    for (const x of [120, 320, 520]) cray([[x, 130], [x, 175]], '#777', 5);
    // a woman: hair up, long coat, a hand out with a ring
    cray([[220, 220], [200, 240], [205, 270], [230, 285], [255, 270], [258, 240], [240, 220], [220, 220]], '#8a5a3a', 5);
    cray([[228, 212], [236, 196], [244, 212]], '#3a2a20', 6);
    cray([[230, 285], [200, 420], [262, 420], [232, 285]], '#3a4a8a', 6);
    cray([[226, 310], [290, 330]], '#8a5a3a', 5); c.strokeStyle = '#e0b020'; c.lineWidth = 4; c.beginPath(); c.arc(292, 330, 7, 0, 7); c.stroke();
    // a kid holding the hand
    cray([[320, 300], [306, 314], [310, 334], [328, 340], [342, 326], [338, 308], [320, 300]], '#8a5a3a', 5);
    cray([[326, 340], [326, 400], [312, 430]], '#c03030', 5); cray([[326, 400], [342, 430]], '#c03030', 5); cray([[326, 352], [298, 334]], '#c03030', 5);
    c.font = 'bold 30px "Comic Sans MS", cursive'; c.fillStyle = '#3a6ac8'; c.fillText('MOM', 192, 466 - 20); c.fillText('ME', 352, 360);
    c.font = '22px "Comic Sans MS", cursive'; c.fillStyle = '#c03030'; c.fillText('TEO F.  age 9', 430, 440);
    for (let k = 0; k < 5; k++) cray([[460 + k * 18, 230], [470 + k * 18, 210]], '#e0b020', 4); // the sun, sort of
  };
  PAGES[14] = (c, W, H) => { // her note, from the cereal
    c.fillStyle = '#3a3630'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.rotate(0.03); c.fillStyle = '#f0ecdf'; c.fillRect(-200, -120, 400, 240); c.strokeStyle = 'rgba(120,140,180,.35)'; for (let y = -90; y < 120; y += 24) { c.beginPath(); c.moveTo(-200, y); c.lineTo(200, y); c.stroke(); }
    ink(c, 'SL2 — 14', -170, -64, 'bold 34px "Courier New", monospace', 0.85); ink(c, 'CS / EMB.  cab. 6', -170, -14, '26px "Courier New", monospace', 0.8);
    ink(c, 'if they ask, it was always in there', -170, 40, 'italic 19px Georgia', 0.7); ink(c, '— A.', 110, 86, 'italic 20px Georgia', 0.75);
    c.fillStyle = 'rgba(220,180,60,.25)'; c.fillRect(-200, -120, 400, 18); c.restore();
  };
  PAGES[15] = (c, W, H) => { // the personnel file
    form(c, W, H, 'CLEAN SLATE PROGRAM  ·  EMBEDDED PERSONNEL  ·  RESTRICTED');
    const F = [['NAME', 'MARSH, Jody Ann'], ['EMPLOYEE NO.', '40-1187'], ['ROLE', 'Field Observer  (OBS-04)'], ['POSTING', 'Basin (Glass County), embedded'], ['TERM', '12 yrs  ·  extended x2'], ['WIPE', 'Full. Consent on file (att. 2)'], ['IMPLANT', 'OBS link Mk II — A/V, location, continuous'], ['STATUS', 'ACTIVE']];
    F.forEach(([k, v], i) => { const y = 112 + i * 36; type(c, k, 30, y, 'bold 12px Arial', 0.6); type(c, v, 170, y, '17px "Courier New", monospace'); });
    if (PAGES.photo) { c.save(); c.translate(470, 92); c.rotate(0.02); c.fillStyle = '#fff'; c.fillRect(-6, -6, 142, 172); c.drawImage(PAGES.photo, 0, 0, 130, 160); c.restore(); type(c, 'ID photo, intake', 474, 284, '11px Arial', 0.6); }
    c.save(); c.translate(430, 400); c.rotate(-0.12); c.strokeStyle = 'rgba(180,40,30,.7)'; c.lineWidth = 3; c.strokeRect(-10, -30, 190, 44); c.font = 'bold 26px Arial'; c.fillStyle = 'rgba(180,40,30,.75)'; c.fillText('NOT A RESIDENT', 0, 2); c.restore();
  };
  PAGES[16] = (c, W, H) => { // the feed log, and a note in a margin
    form(c, W, H, 'OBS-04  ·  FEED-SUPPORTED ACTIONS (extract)');
    const R = [['yr 3', 'Joins PRUITT group. Feed stable.'], ['yr 9', 'Breaker Canyon: camp located'], ['yr 12', 'Lowgate lift drop: enforcers on site'], ['yr 12', 'Breaker Canyon: dawn action. 1 dead (COYLE, E.)'], ['yr 12', 'West Rows door: bay 4 walkers woken'], ['yr 12', 'River Bend: camp located']];
    R.forEach(([a, b], i) => { const y = 112 + i * 34; type(c, a, 30, y, 'bold 14px "Courier New", monospace', 0.7); type(c, b, 110, y); });
    c.save(); c.translate(300, 362); c.rotate(-0.04); ink(c, 'Extension approved. Good feed.', 0, 0, 'italic 22px Georgia', 0.8); ink(c, 'Keep her in.   — S.O.', 60, 34, 'italic 22px Georgia', 0.8); c.restore();
  };
}

// ---------- the bay walkers: asleep, and they\'d better stay that way ----------
function bayWatch(list) {
  const st = list.map(s => ({ s, sus: 0, awake: false }));
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return;
    for (const o of st) {
      const s = o.s, d = Math.hypot(P.a.pos.x - s.pos.x, P.a.pos.z - s.pos.z), sp = P.speed;
      if (!o.awake) {
        let n = 0;
        if (sp > 4.5 && d < 18) n = 1.3; else if (!P.crouch && sp > 0.4 && d < 8) n = 0.5; else if (P.crouch && sp > 0.4 && d < 2.6) n = 0.35;
        if (G.noise && E.time - G.noise.t < 0.3 && d < 60) o.sus = 1;
        o.sus = clamp(o.sus + (n ? n * dt : -0.13 * dt), 0, 1);
        s.lensMat.color.setHSL(0.02, 1, 0.06 + o.sus * 0.42);
        if (o.sus > 0.5 && !o.pinged) { o.pinged = true; AU.servo(d); }
        if (o.sus < 0.3) o.pinged = false;
        if (o.sus >= 1) { o.awake = true; B.wake(s); AU.scan(d); AU.setMood('combat'); s.chase = true; s.target = P.a; s.chaseSpeed = 5.2; s.stopAt = 0.5; C.hint('It\'s awake. Run.', 3); }
      } else if (d < 3.4 && P.alive) { AU.stomp(1); E.shake = 0.6; P.damage(999, V3(P.a.pos.x - s.pos.x, 0, P.a.pos.z - s.pos.z).normalize(), 'body', s); }
    }
  });
  return { st, noise(k) { for (const o of st) { const d = Math.hypot(P.a.pos.x - o.s.pos.x, P.a.pos.z - o.s.pos.z); o.sus = clamp(o.sus + k * clamp(1.15 - d / 22, 0.2, 1), 0, 1); } }, stop() { E.remove(f); } };
}

// ======================================================================
const SECTIONS = {
  // ---------------- the door, at night ----------------
  async door(first) {
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 20.6; AU.setMood('none'); setMode(null); OUT.torchOn = false;
    const y0 = B.BUILD.y0, D = B.DOOR;
    B.BUILD.door.position.y = y0 + 4.5 + 1.25; // stuck where it stopped when they ran
    if (B.BUILD.doorBox && BOXES.includes(B.BUILD.doorBox)) { /* still blocks a horse, and anyone standing up */ }
    B.tunnelLights(false);
    const bay = B.bay(); bay.forEach(s => { s.sleep = true; s.spot.intensity = 0; s.cone.visible = false; s.lensMat.color.set(0x220806); s.target = null; s.chase = false; });
    // they come up the apron, Teo riding, Jody leading
    dime.setPos(D.x + 40, D.z + 6, -Math.PI / 2); dime.root.visible = true;
    stand(P.a, D.x + 38.6, D.z + 5.0, V3(D.x, 0, D.z)); stand(teo, D.x + 36, D.z + 8.5, V3(D.x, 0, D.z));
    dime.carry && dime.carry(teo);
    if (first) { await C.card('CHAPTER VI', 'Outside', '', 3.2); await C.card('', 'The west Rows, three nights later', '', 2.4); }
    C.shot({ from: V3(D.x + 12, y0 + 2.2, D.z - 14), to: V3(D.x + 10, y0 + 2.0, D.z - 10), look: () => P.a.headPos(), dur: 10, fov: 42 });
    await C.fade(0, 2);
    const w1 = walkTo(P.a, D.x + 16, D.z + 1.5, { speed: 1.2 }); const hw = E.add(dt => { const f = P.a.forward(), r = P.a.right(); const t = V3(P.a.pos.x - f.x * 2.6 - r.x * 0.9, 0, P.a.pos.z - f.z * 2.6 - r.z * 0.9); const d = Math.hypot(t.x - dime.pos.x, t.z - dime.pos.z); const turn = clamp(angDiff(dime.yaw, Math.atan2(t.x - dime.pos.x, t.z - dime.pos.z)) * 2, -1.4, 1.4); dime.turnRate = turn; dime.drive(dt, d > 0.5 ? Math.min(1.5, d * 1.1) : 0, d > 0.5 ? turn : 0); });
    await E.wait(4.5);
    await scene([['teo', 'Is that it?', { who: 'Teo', shot: 'keep' }], ['jody', 'That\'s it.', { shot: 'keep' }]]);
    await w1; E.remove(hw); dime.speed = 0;
    if (dime.carry) dime.carry(null); teo.root.visible = true; stand(teo, D.x + 15.6, D.z + 3.2, V3(D.x, 0, D.z));
    stand(P.a, D.x + 14.5, D.z + 0.4, V3(D.x, 0, D.z)); dime.setPos(D.x + 16.8, D.z + 0.8, -Math.PI / 2);
    C.shot({ from: V3(D.x + 4.5, y0 + 1.0, D.z + 4), look: V3(D.x + 14, y0 + 1.4, D.z + 1), dur: 6, fov: 40 });
    await E.wait(1.2);
    await scene([
      ['teo', 'It\'s open.', { to: 'jody', shot: 'close' }],
      ['jody', 'Little bit.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Can Dime fit under?', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'teo', shot: 'ots', dur: 1.4 }],
    ]);
    await cutOut();
    // the player takes her saddle off
    C.obj('Take Dime\'s saddle off');
    await new Promise(res => P.addInteract({ pos: dime.pos, r: 2.6, label: 'Take her saddle off', once: true, fn: res }));
    C.obj(null); P.clearInteracts();
    await cutIn();
    const sd = V3(dime.pos.x - 1.2, 0, dime.pos.z + 0.9); stand(P.a, sd.x, sd.z, dime.pos);
    C.shot({ from: V3(sd.x - 1.6, H(sd.x, sd.z) + 1.5, sd.z + 2.6), look: V3(dime.pos.x, H(sd.x, sd.z) + 1.3, dime.pos.z), dur: 6, fov: 38 });
    P.a.busy = true; await P.a.once('Interact', { fade: 0.2 }); P.a.busy = false; AU.click();
    await E.wait(0.8);
    S.flags.dimeLeft = true;
    await scene([['jody', 'Go on. Go home.', { to: null, shot: (a) => C.close(a, { at: dime.pos, dist: 1.5 }), who: 'Jody' }]]);
    C.shot({ from: V3(dime.pos.x + 3, H(dime.pos.x, dime.pos.z) + 1.6, dime.pos.z + 3.4), look: V3(dime.pos.x, H(dime.pos.x, dime.pos.z) + 1.4, dime.pos.z), dur: 4, fov: 36 });
    await E.wait(2.6);
    await scene([['teo', 'She\'s not going.', { to: 'jody', shot: 'close' }], ['jody', 'She will.', { to: 'teo', shot: 'ots' }]]);
    await cutOut();
    // under the door
    C.obj('Get under the door');
    P.crouch = true;
    await new Promise(res => P.addInteract({ pos: V3(D.x + 2.6, 0, D.z), r: 2.6, label: 'Crawl under', once: true, fn: res }));
    C.obj(null); P.clearInteracts();
    await cutIn();
    C.shot({ from: V3(D.x + 9, y0 + 0.8, D.z + 5), look: V3(D.x + 1, y0 + 0.8, D.z), dur: 4, fov: 42 });
    stand(P.a, D.x + 2.4, D.z, V3(D.x, 0, D.z), 'Crouch_Fwd_Loop'); stand(teo, D.x + 4, D.z + 1, V3(D.x, 0, D.z), 'Crouch_Fwd_Loop');
    const cr = E.add(dt => { P.a.pos.x -= dt * 0.9; teo.pos.x -= dt * 0.9; });
    await E.wait(2.4); E.remove(cr); await C.fade(1, 0.8);
    stand(P.a, D.x - 4, D.z, V3(D.x - 20, 0, D.z), 'Crouch_Idle_Loop'); stand(teo, D.x - 2.6, D.z + 1.2, V3(D.x - 20, 0, D.z), 'Crouch_Idle_Loop');
    // Dime outside, on her own
    C.shot({ from: V3(D.x + 22, y0 + 1.6, D.z + 9), look: V3(dime.pos.x, y0 + 1.5, dime.pos.z), dur: 5, fov: 40 });
    await C.fade(0, 1); await E.wait(3.2); await C.fade(1, 1);
    OUT.torchOn = true; P.draw(false);
    C.shot({ from: V3(D.x - 2, y0 + 1.4, D.z + 2.5), look: V3(D.x - 14, y0 + 1.2, D.z), dur: 5, fov: 46 });
    await C.fade(0, 0.8);
    await scene([['teo', 'It\'s dark.', { to: 'jody', shot: 'keep' }], ['jody', 'Stay behind me.', { to: 'teo', shot: 'keep' }]]);
    await cutOut();
    // through the corridor to the bay, quietly
    trailOf(P.a); follow(teo, 2.2);
    await goal(V3(-1050, 0, -88), 3, 'Go through to the bay');
    await cutIn();
    stand(P.a, -1050, -90, V3(-1045, 0, -106), 'Crouch_Idle_Loop'); stand(teo, -1051.5, -88, V3(-1045, 0, -106), 'Crouch_Idle_Loop');
    C.shot({ from: V3(-1047.5, y0 + 1.2, -88.5), to: V3(-1047.8, y0 + 1.4, -89.6), look: V3(-1045, y0 + 4.5, -106), dur: 6, fov: 46 });
    await E.wait(2.2);
    await scene([
      ['teo', 'Are those the same ones?', { to: 'jody', shot: 'close', cam: { dist: 1.3 } }],
      ['jody', 'Yeah. Stay low. Don\'t run.', { to: 'teo', shot: 'close' }],
    ]);
    await cutOut();
    await this.bay();
  },
  // the shutter on the west wall, opened by a crank, next to the walkers
  async bay() {
    const y0 = B.BUILD.y0, bay = B.bay(); P.crouch = true;
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 6), new THREE.MeshStandardMaterial({ color: 0x4a4440, metalness: 0.6, roughness: 0.6 })); sh.position.set(-1057.85, y0 + 2.1, -105); sh.castShadow = true; E.scene.add(sh);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 18), new THREE.MeshStandardMaterial({ color: 0x8a2a1a, metalness: 0.5, roughness: 0.5 })); wheel.position.set(-1057.7, y0 + 1.3, -99); wheel.rotation.y = Math.PI / 2; E.scene.add(wheel);
    const W = bayWatch(bay); let prog = 0, busy = false, said = false;
    C.hint('Stay crouched ({crouch}). The walkers hear footsteps. The crank is loud: let them settle between turns.', 9);
    C.obj('Open the shutter');
    const turn = async () => {
      if (busy) return; busy = true;
      P.a.faceNow(wheel.position); P.a.busy = true; P.a.play('Interact', { fade: 0.15 });
      AU.grind(true); const p0 = prog; let t = 0;
      await new Promise(res => { const f = E.add(dt => { t += dt; wheel.rotation.x += dt * 4; prog = Math.min(1, p0 + 0.2 * Math.min(1, t / 1.1)); sh.position.y = y0 + 2.1 + prog * 2.6; if (t >= 1.1) { E.remove(f); res(); } }); });
      AU.grind(false); P.a.busy = false; P.a.play('Crouch_Idle_Loop', { fade: 0.2 });
      W.noise(0.42);
      if (!said) { said = true; chatter([['teo', 'That\'s so loud.'], ['jody', 'I know.']]); }
      if (BOT()) prog = 1;
      busy = false;
    };
    P.addInteract({ pos: V3(-1056.8, 0, -99), r: 1.8, label: 'Turn the crank', cond: () => prog < 1 && !busy, fn: turn });
    await E.until(() => prog >= 1 || !P.alive);
    sh.position.y = y0 + 2.1 + 2.6;
    C.obj('Get through'); P.clearInteracts();
    chatter([['teo', 'There\'s wind.']]);
    await new Promise(res => P.addInteract({ pos: V3(-1056.6, 0, -105), r: 1.8, label: 'Go through', once: true, fn: res }));
    P.clearInteracts(); C.obj(null); W.stop();
    await C.fade(1, 0.8);
    unfollowAll(); B.dropBay(); E.scene.remove(sh, wheel);
    P.crouch = false;
  },

  // ---------------- the service tunnel ----------------
  async tunnel(first) {
    await cutIn(); await C.fade(1, 0.01);
    setMode('tunnel'); P.noHorse = true; OUT.torchOn = true; AU.setMood('rows'); SKY.tod = 21.5; tunnelPower(false);
    TN.grate.position.y = 0; if (!BOXES.includes(TN.grateBox)) BOXES.push(TN.grateBox);
    DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.3;
    stand(P.a, SP.tStart.x, SP.tStart.z, V3(1520, 0, 0)); stand(teo, SP.tStart.x - 2, SP.tStart.z + 1.2, V3(1520, 0, 0));
    C.shot({ from: V3(1508, 1.4, 2.8), look: () => P.a.headPos(), dur: 5, fov: 48 });
    await C.fade(0, 1.4); await E.wait(1.4);
    await cutOut();
    trailOf(P.a); follow(teo, 2.2);
    C.obj('Follow the tunnel');
    // the sign, the tram, the flood, the things in the dark
    const teoRead = !!(S.flags.teoRead);
    const talk = walkTalk([
      { when: () => P.a.pos.x > 1517, lines: async () => {
        await cutIn(); C.shot({ from: V3(1520, 1.6, 1.4), to: V3(1521, 1.7, 1.2), look: V3(1527, 3.2, -3.9), dur: 5, fov: 40 }); await E.wait(1);
        await scene(teoRead ? [
          ['teo', 'Mer— Meridian. Six point two.', { who: 'Teo', shot: 'keep' }],
          ['jody', 'Kilometers.', { who: 'Jody', shot: 'keep' }],
          ['teo', 'Is that far?', { to: 'jody', shot: 'close' }],
          ['jody', 'Couple hours.', { to: 'teo', shot: 'ots' }],
        ] : [
          ['teo', 'What\'s it say?', { who: 'Teo', shot: 'keep' }],
          ['jody', 'Meridian. Six kilometers.', { who: 'Jody', shot: 'keep' }],
          ['teo', 'What\'s Meridian?', { to: 'jody', shot: 'close' }],
          ['jody', 'Don\'t know.', { to: 'teo', shot: 'ots' }],
        ]);
        await cutOut();
      } },
      { when: () => P.a.pos.x > 1600, lines: [['teo', 'Couple hours walking or riding?'], ['jody', 'Walking.'], ['teo', 'Oh.']] },
      { when: () => P.a.pos.z < -34, lines: [['teo', 'It\'s cold. It\'s really cold.'], ['jody', 'Keep going.']] },
      { when: () => P.a.pos.z < -60, lines: [['teo', 'Jody?'], ['jody', 'Yeah.'], ['teo', 'What if she\'s not there?'], ['jody', 'Then we look somewhere else.'], ['teo', 'Where?'], ['jody', 'I don\'t know, Teo.']] },
    ]);
    P.addInteract({ pos: TN.clip, r: 1.8, label: 'Read the clipboard', once: true, fn: () => aside(async () => { pages(); await notebook([], [[12, ['', '(A clipboard wired to the cab. The last sheet.)', {}]]]); await chatter([['teo', 'What\'s it say?'], ['jody', 'Work stuff.']]); }) });
    // the water slows you down
    const wade = E.add(() => { const w = inFlood(P.a.pos); P.slow = w ? 0.55 : 1; if (w && P.speed > 0.4 && Math.random() < 0.05) AU.splash(0.8); });
    await goal(V3(1640, 0, -20), 3, 'Follow the tunnel');
    // Tickers past the flood
    await goal(V3(1640, 0, -97), 3, 'Follow the tunnel');
    const sw = swarm(5, 1640, -117, {}); sw.forEach(t => { t.home.set(1640, 0, -114); });
    window.__goal = V3(1640, 0, -112);
    await E.until(() => sw.some(t => t.alert || !t.alive) || P.a.pos.z < -110);
    sw.forEach(t => t.alert = true); AU.setMood('combat'); P.draw(true);
    chatter([['teo', 'Jody!'], ['jody', 'Get back. Get down.']]);
    await E.until(() => sw.every(t => !t.alive));
    AU.setMood('rows'); await E.wait(1.5);
    await chatter([['teo', 'Are there more?'], ['jody', 'Probably. Come on.']]);
    // the grate
    await goal(V3(1640, 0, -137), 3, 'Keep going');
    C.hint('The grate is down. The stencil back there said there\'s a breaker.', 6);
    C.obj('Find a way to lift the grate');
    const rmB = marker(TN.breaker);
    await new Promise(res => P.addInteract({ pos: TN.breaker, r: 1.8, label: 'Throw the breaker', once: true, fn: res }));
    rmB(); P.clearInteracts(); C.obj(null);
    P.a.busy = true; P.a.faceNow(V3(1652, 0, -129)); await P.a.once('Interact', { fade: 0.15 }); P.a.busy = false;
    AU.click(); tunnelPower(true); AU.grind(true);
    { let t = 0; await new Promise(res => { const f = E.add(dt => { t += dt / 4; TN.grate.position.y = 5.6 * Math.min(1, t); if (t >= 1) { E.remove(f); res(); } }); }); }
    AU.grind(false); BOXES.splice(BOXES.indexOf(TN.grateBox), 1);
    chatter([['teo', 'Whoa.']]);
    await goal(V3(1612, 0, -168), 3, 'Keep going');
    chatter([['teo', 'Is that rain?'], ['jody', 'Sounds like it.']]);
    await new Promise(res => P.addInteract({ pos: SP.ladder, r: 1.8, label: 'Climb', once: true, fn: res }));
    P.clearInteracts(); talk.stop(); E.remove(wade); P.slow = 1;
    await cutIn();
    stand(P.a, SP.ladder.x, SP.ladder.z - 0.5, V3(SP.ladder.x, 0, SP.ladder.z - 3)); stand(teo, SP.ladder.x + 1.8, SP.ladder.z + 1.4, P.a.pos);
    C.shot({ from: V3(SP.ladder.x + 3.2, 1.0, SP.ladder.z + 2.4), look: V3(SP.ladder.x, 4.6, SP.ladder.z - 0.6), dur: 5, fov: 48 });
    P.a.once('ClimbUp_1m', { fade: 0.15 }); P.yOff = 0; const up = E.add(dt => { P.yOff += dt * 1.2; });
    await E.wait(2.2); E.remove(up); await C.fade(1, 0.8); P.yOff = 0;
    unfollowAll();
  },

  // ---------------- Meridian ----------------
  async street(first) {
    await cutIn(); await C.fade(1, 0.01);
    setMode('city'); OUT.torchOn = false; AU.setMood('none'); SKY.tod = 23.2; P.draw(false);
    DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.3;
    if (!this._walkers) { this._walkers = walkers(LOOK, LANES, 16); }
    TRAIN.z = -2950; TRAIN.dir = 1; TRAIN.wait = 0; TRAIN.hold = null;
    const dr = SP.drain;
    stand(P.a, dr.x, dr.z + 0.2, V3(dr.x, 0, dr.z - 10), 'Crouch_Idle_Loop'); P.yOff = -1.4;
    stand(teo, dr.x, dr.z + 0.2, V3(dr.x, 0, dr.z - 10)); teo.root.visible = false;
    C.shot({ from: V3(dr.x + 1.6, 0.35, dr.z - 3.2), look: V3(dr.x, 0.5, dr.z), dur: 6, fov: 50 });
    await C.fade(0, 1.2); AU.rain(1);
    await E.wait(1.2);
    const rise = E.add(dt => { P.yOff = Math.min(0, P.yOff + dt * 1.1); }); P.a.once('ClimbUp_1m', { fade: 0.1 });
    await E.wait(1.6); E.remove(rise); P.yOff = 0; stand(P.a, dr.x + 0.4, dr.z - 1.0, V3(dr.x, 0, dr.z - 20));
    teo.root.visible = true; stand(teo, dr.x - 0.4, dr.z + 0.6, V3(dr.x, 0, dr.z - 20));
    await E.wait(0.6);
    // out of the alley: the town opens up
    const mouth = SP.alleyMouth;
    C.shot({ from: V3(mouth.x - 1.0, 1.4, mouth.z + 14), look: () => P.a.headPos(), dur: 7, fov: 44 });
    walkTo(teo, mouth.x + 0.8, mouth.z - 0.6, { speed: 1.1 }); await walkTo(P.a, mouth.x - 0.6, mouth.z - 1.2, { speed: 1.05 });
    P.a.faceNow(V3(mouth.x + 10, 0, mouth.z - 30)); teo.faceNow(V3(mouth.x + 10, 0, mouth.z - 30));
    TRAIN.z = -2580; TRAIN.dir = 1; TRAIN.wait = 0;
    C.shot({ from: V3(mouth.x - 2.2, 1.5, mouth.z + 2.6), to: V3(mouth.x - 3.0, 3.4, mouth.z + 4.4), look: V3(mouth.x + 18, 9, mouth.z - 40), dur: 9, fov: 50 });
    await E.wait(3.5);
    await scene([['teo', 'Oh.', { who: 'Teo', shot: 'keep', dur: 1.6 }]]);
    await E.wait(2.5);
    C.shot({ from: V3(mouth.x + 1.5, 1.5, mouth.z - 2.8), look: () => teo.headPos(), dur: 6, fov: 34 });
    await scene([
      ['teo', 'That\'s the green line.', { who: 'Teo', shot: 'keep' }],
      ['jody', 'The what?', { to: 'teo', shot: 'ots' }],
      ['teo', 'The train. The green one goes by the river.', { to: 'jody', shot: 'close' }],
      ['jody', 'How do you know that?', { to: 'teo', shot: 'ots' }],
      ['teo', 'I don\'t know. It just does.', { to: 'jody', shot: 'close' }],
    ]);
    await cutOut();
    AU.setMood('city');
    C.hint('People notice a drawn gun. So does Company security.', 6);
    await this.findHome();
  },
  async findHome() {
    // Teo leads, mostly right
    const sec = [guard(0, 10.3, -2480, [[10.3, -2480], [10.3, -2620], [-10.2, -2620], [-10.2, -2480]], { city: true, lamp: false, gun: 'Pistol_1' }), guard(1, 11.2, -2484, [[11.2, -2484], [11.2, -2624], [-9.9, -2624], [-9.9, -2484]], { city: true, lamp: false })];
    flashlights();
    put(teo, V3(SP.alleyMouth.x + 1, 0, SP.alleyMouth.z - 1), P.a);
    const route = [[-35.5, -2437], [-10.2, -2437], [-10.2, -2520], [-10.2, -2592], [6, -2593], [9, -2596]];
    const L = lead(teo, route, { speed: 1.45, wait: 8 });
    window.__goal = teo.pos; C.obj('Follow Teo');
    P.addInteract({ pos: SP.news, r: 2.2, label: 'Read the headlines', once: true, fn: () => { C.toast('THE MERIDIAN LEDGER: CLEAN SLATE "WINDING DOWN" — H-T silent on what happens to residents', 7); chatter([['teo', 'What\'s it say?'], ['jody', 'Nothing. Come on.']]); } });
    const talk = walkTalk([
      { at: 30, lines: [['teo', 'Everybody\'s looking at you.'], ['jody', 'Keep walking.']] },
      { when: () => P.a.pos.z < -2560 && P.a.pos.x > -14, lines: [['teo', 'Can we get some?'], ['jody', 'With what?'], ['teo', 'Scrip.'], ['jody', 'I don\'t think they take scrip.'], ['teo', 'We could ask.'], ['jody', 'No.']] },
    ]);
    await E.until(() => L.done && P.a.dist(teo) < 6);
    await chatter([['teo', 'Wait. No.'], ['teo', 'It\'s that way. Sorry.']]);
    L.set([[-10.2, -2596], [-40, -2593], [-67, -2593], [-81.6, -2593], [-81.6, -2566]]); window.__goal = teo.pos;
    await E.until(() => P.a.pos.x < -50);
    chatter([['teo', 'There was a dog on this street. A big one. A gray one.'], ['jody', 'Okay.']]);
    await E.until(() => L.done && P.a.dist(teo) < 5);
    L.stop(); talk.stop(); window.__goal = null; C.obj(null);
    // the door, the names
    await cutIn();
    sec.forEach(g => { if (g.alive && g.scripted) { g.a.setPos(g.route[0][0], g.route[0][1]); } });
    const d = SP.ferrerDoor; stand(teo, d.x + 0.4, d.z + 1.2, V3(d.x - 2, 0, d.z + 1.4)); stand(P.a, d.x + 1.6, d.z + 0.4, teo);
    C.shot({ from: V3(d.x + 0.2, 1.3, d.z + 3.4), look: V3(d.x - 1.2, 1.45, d.z + 1.4), dur: 6, fov: 38 });
    await E.wait(1.5);
    await scene([
      ['teo', 'That\'s us. Ferrer.', { to: 'jody', shot: 'close', cam: { dist: 1.3 } }],
      ['jody', 'That\'s your name?', { to: 'teo', shot: 'ots' }],
      ['teo', 'Teo Ferrer. I forgot I had one.', { to: 'jody', shot: 'close', cam: { dist: 1.3 } }],
      ['jody', 'Okay. Let\'s go see.', { to: 'teo', shot: 'ots' }],
      ['teo', 'The door\'s broken. You just push it really hard.', { to: 'jody', shot: 'close', cam: { dist: 1.3 } }],
    ]);
    walkTo(teo, d.x - 0.6, d.z, { speed: 1 }); await E.wait(1.2); AU.punch();
    await C.fade(1, 0.8);
    sec.forEach(g => g.dispose());
    S.flags.ferrer = true;
  },

  // ---------------- the flat ----------------
  async flat(first) {
    await cutIn(); await C.fade(1, 0.01);
    setMode('inside', 'flat'); SKY.tod = 23.4; OUT.torchOn = true; AU.setMood('none'); AU.rain(0.25); P.draw(false);
    clearGuards();
    const F = FL.spawn, X = FLAT.x, Z = FLAT.z;
    stand(P.a, F.x, F.z, V3(X, 0, Z)); stand(teo, F.x - 0.4, F.z - 1.6, V3(X - 2, 0, Z - 2));
    C.shot({ from: V3(X + 5.2, 1.7, Z + 3.4), look: V3(X - 2, 1.0, Z - 2), dur: 7, fov: 54 });
    await C.fade(0, 1.4); await E.wait(1.8);
    C.shot({ from: V3(X + 2.4, 1.5, Z - 0.6), look: () => teo.headPos(), dur: 5, fov: 40 });
    await walkTo(teo, X + 1.6, Z - 1.6, { speed: 0.8 });
    await scene([['teo', 'It smells the same.', { to: 'jody', shot: 'close' }]]);
    await cutOut();
    C.obj('Look around');
    let seen = 0; const look = fn => () => aside(async () => { await fn(); seen++; });
    P.addInteract({ pos: FL.fridge, r: 1.6, label: 'Look at the fridge', once: true, fn: look(async () => {
      pages(); await notebook([], [[13, ['', '(On the fridge, under a magnet shaped like a fish.)', {}]]]);
      await cutIn(); stand(teo, FL.fridge.x - 0.8, FL.fridge.z - 1.0, FL.fridge); P.a.faceNow(teo.pos);
      await scene([['teo', 'I did that.', { to: 'jody', shot: 'close' }], ['jody', 'Yeah?', { to: 'teo', shot: 'ots' }], ['teo', 'That\'s the green one. The train.', { to: 'jody', shot: 'close' }], ['teo', 'And that\'s her ring. She\'s got a ring.', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'teo', shot: 'ots', dur: 1.4 }]]);
      S.flags.teoRing = true; await cutOut();
    }) });
    P.addInteract({ pos: FL.teoWall, r: 1.8, label: 'Look at the drawings', once: true, fn: look(async () => {
      await cutIn(); stand(teo, FL.teoWall.x + 0.9, FL.teoWall.z + 0.5, FL.teoWall);
      C.shot({ from: V3(FL.teoWall.x + 1.8, 1.5, FL.teoWall.z + 1.6), look: V3(FL.teoWall.x - 0.6, 1.5, FL.teoWall.z - 1.1), dur: 5, fov: 46 });
      await scene([['teo', 'Those are mine too. They\'re bad.', { to: 'jody', shot: 'close' }], ['jody', 'They\'re not bad.', { to: 'teo', shot: 'ots' }], ['teo', 'The horse one\'s bad.', { to: 'jody', shot: 'close' }]]);
      await cutOut();
    }) });
    P.addInteract({ pos: FL.desk, r: 1.8, label: 'Look at the desk', once: true, fn: look(async () => {
      await cutIn(); C.shot({ from: V3(FL.desk.x + 1.2, 1.7, FL.desk.z + 1.4), look: V3(FL.desk.x - 0.2, 0.4, FL.desk.z - 0.8), dur: 5, fov: 44 }); await E.wait(1.2);
      await scene([['jody', 'Somebody\'s been through this. Cables, no drives.', { who: 'Jody', shot: 'keep' }]]);
      await cutOut();
    }) });
    await E.until(() => seen >= 2 || (BOT() && seen >= 1));
    await E.wait(1.2);
    P.clearInteracts(); C.obj(null);
    // a flash from the doorway
    await cutIn();
    stand(P.a, X + 1.8, Z - 1.2, FL.door); stand(teo, X + 0.6, Z - 1.8, FL.door);
    rh.root.visible = true; stand(rh, FL.door.x, FL.door.z - 0.3, P.a);
    flash(); P.draw(true); P.a.play('Pistol_Aim_Neutral', { fade: 0.08 }); P.a.lookAt(rh.headPos(), 1);
    C.shot({ from: V3(X + 0.9, 1.65, Z - 1.9), look: () => rh.headPos(), dur: 3, fov: 36 });
    await E.wait(0.6);
    await scene([
      ['jody', 'Hands.', { to: 'rhodes', shot: 'keep' }],
      ['rhodes', 'Okay! Okay. It\'s a camera. It\'s just a camera.', { to: 'jody', shot: 'close' }],
      ['jody', 'Who are you?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Who are— you broke the tape. You know you broke the tape?', { to: 'jody', shot: 'close' }],
      ['teo', 'It\'s my house.', { to: 'rhodes', shot: 'close' }],
      () => E.wait(0.8),
      ['rhodes', 'Teo?', { to: 'teo', shot: 'close', dur: 1.6 }],
      ['teo', 'How do you know my name?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Oh my God. Okay. Um. I\'m gonna put my hands down.', { to: 'jody', shot: 'close' }],
      ['jody', 'Slow.', { to: 'rhodes', shot: 'ots' }],
      () => { P.draw(false); P.a.play('Idle_Loop', { fade: 0.3 }); },
      ['rhodes', 'I\'m Imani. I know your mom. I write— I wrote about the stuff she gave me.', { to: 'teo', shot: 'close' }],
      ['teo', 'Where is she?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'They say she\'s in a hospital.', { to: 'teo', shot: 'close' }],
      ['teo', 'Which one?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'They won\'t say.', { to: 'teo', shot: 'close', dur: 2.2 }],
      ['rhodes', 'They said you were with family. Upstate. Where were you?', { to: 'teo', shot: 'close' }],
      ['jody', 'He came down in a crate. Into the Basin.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Into— Clean Slate? He\'s thirteen.', { to: 'jody', shot: 'close' }],
      ['jody', 'I know how old he is.', { to: 'rhodes', shot: 'ots' }],
    ]);
    // she sits on the arm of the sofa
    await C.fade(1, 0.5);
    stand(rh, FL.sofa.x, FL.sofa.z, V3(X, 0, FL.sofa.z - 0.6), 'Sitting_Idle_Loop');
    stand(P.a, X - 1.2, Z - 0.2, rh); stand(teo, X - 1.6, Z + 1.8, rh);
    C.two(rh, P.a, { fov: 42 }); await C.fade(0, 0.5);
    await scene([
      ['rhodes', 'Okay. Sorry. Who are you?', { to: 'jody', shot: 'close' }],
      ['jody', 'Jody Marsh. I\'m from in there.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'From inside.', { to: 'jody', shot: 'close' }],
      ['jody', 'Twelve years.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'And you just walked out.', { to: 'jody', shot: 'close' }],
      ['jody', 'There\'s a tunnel.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'There\'s a tunnel. Okay.', { to: 'jody', shot: 'close' }],
      ['rhodes', 'Sorry, I haven\'t eaten since like noon. Do you want half? Teo, you want half?', { to: 'teo', shot: 'close' }],
      ['teo', 'Yes.', { to: 'rhodes', shot: 'close', dur: 1.2 }],
      ['rhodes', 'What do they tell you in there? About Clean Slate.', { to: 'jody', shot: 'close' }],
      ['jody', 'Nothing. Nobody tells us anything.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Okay. So you get convicted of something bad, like really bad. And they give you a choice. Prison, or they wipe you and you go in there for good. And you sign.', { to: 'jody', shot: 'close' }],
      ['jody', 'Everybody?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Everybody signs. That\'s how it\'s legal.', { to: 'jody', shot: 'close' }],
      () => E.wait(1.0),
      ['jody', 'So what\'d I do?', { to: 'rhodes', shot: 'close', cam: { dist: 1.3 } }],
      ['rhodes', 'I don\'t know. It\'d be in your file.', { to: 'jody', shot: 'close' }],
      ['jody', 'Where\'s my file?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'H-T keeps everything. There\'s an archive under the tower.', { to: 'jody', shot: 'close' }],
      ['teo', 'Mom hides stuff in the cereal.', { to: 'rhodes', shot: 'close' }],
      ['rhodes', 'What?', { to: 'teo', shot: 'close' }],
      ['teo', 'In the bag part. So nobody finds it.', { to: 'rhodes', shot: 'close' }],
    ]);
    // he gets it out
    C.shot({ from: V3(X + 2.6, 1.6, Z + 0.6), look: () => teo.headPos(), dur: 5, fov: 44 });
    await walkTo(teo, FL.cupboard.x, FL.cupboard.z, { speed: 1.4, face: V3(X + 6, 0, FL.cupboard.z) });
    teo.busy = true; await teo.once('Chest_Open', { fade: 0.2 }); teo.busy = false; AU.click();
    pages(); await notebook([], [[14, ['', '(In the cereal bag: her Company badge, and a note.)', {}]]]);
    stand(rh, X + 2.6, Z - 0.8, teo); stand(P.a, X + 2.8, Z - 2.2, teo);
    await scene([
      ['rhodes', 'Oh my God. That\'s her badge.', { to: 'teo', shot: 'close' }],
      ['jody', 'What\'s S-L two?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Sub-level two. Fourteen\'s a room, I guess. C-S is Clean Slate. E-M-B, I don\'t— I don\'t know. Embassy? Embedded?', { to: 'jody', shot: 'close' }],
      ['jody', 'Will the badge get me in?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'If they haven\'t turned it off. They\'ve probably turned it off.', { to: 'jody', shot: 'close' }],
      ['jody', 'Probably.', { to: 'rhodes', shot: 'ots' }],
    ]);
    S.flags.badge = true;
    await C.fade(1, 1);
  },

  // ---------------- across town with Rhodes ----------------
  async rhodes(first) {
    await cutIn(); await C.fade(1, 0.01);
    setMode('city'); OUT.torchOn = false; AU.setMood('city'); SKY.tod = 23.6; P.draw(false);
    if (!this._walkers) this._walkers = walkers(LOOK, LANES, 16);
    const d = SP.ferrerDoor; rh.root.visible = true; teo.root.visible = true;
    stand(rh, d.x + 0.6, d.z - 1.4, V3(d.x + 4, 0, d.z - 20)); stand(P.a, d.x + 1.6, d.z - 0.6, rh); stand(teo, d.x + 1.2, d.z + 0.8, rh);
    C.shot({ from: V3(d.x + 5, 1.6, d.z + 4), look: () => rh.headPos(), dur: 5, fov: 42 });
    await C.fade(0, 1);
    await scene([['rhodes', 'Okay. This way. It\'s like twenty minutes.', { to: 'jody', shot: 'keep' }]]);
    await cutOut();
    trailOf(P.a); follow(teo, 2.4);
    const route = [[-81.6, -2575], [-81.6, -2595], [-40, -2595], [-10.2, -2595], [-10.2, -2577], [-10.2, -2640], [-10.2, -2684], [8, -2684], [14, -2700], [14, -2712]];
    const L = lead(rh, route, { speed: 1.5, wait: 9 });
    window.__goal = rh.pos; C.obj('Go with Rhodes');
    const mercyLine = S.flags.mercyAlive === false
      ? [['jody', 'A crew. I had a friend. Mercy.'], ['jody', 'She\'s dead.'], ['rhodes', 'Oh. I\'m sorry.'], ['jody', 'Yeah.']]
      : [['jody', 'A crew. And a friend. She left, she\'s— north somewhere.'], ['rhodes', 'Is she okay?'], ['jody', 'I don\'t know.']];
    const talk = walkTalk([
      { at: 14, lines: [['rhodes', 'So the horse is a robot?'], ['jody', 'What?'], ['rhodes', 'Teo said your horse is a robot.'], ['jody', 'Her leg is.'], ['rhodes', 'Just the leg.'], ['jody', 'Yeah.'], ['rhodes', 'Huh. Okay.']] },
      { when: () => L.i() >= 5, lines: async () => { await coffee(L); } },
      { when: () => L.i() >= 6, lines: [['rhodes', 'Okay so. The archive\'s under the tower, the big one. You\'ll see it.'], ['rhodes', 'There\'s a loading dock round the side. That\'s where her badge might work.'], ['jody', 'Might.'], ['rhodes', 'Might. Night shift\'s like four guys. Five. They mostly sit.'], ['jody', 'You\'ve been in?'], ['rhodes', 'No. God, no. I\'ve, um. I\'ve talked to people.']] },
      { at: 230, lines: [['rhodes', 'There\'s something else. In her stuff. Your mom\'s stuff, Teo.'], ['rhodes', 'Payments. Every month, to somebody inside the Basin. No name. Just a number.'], ['jody', 'For what?'], ['rhodes', 'I don\'t know. Information, I guess.'], ['jody', 'Since when?'], ['rhodes', 'Years. Nine years? Something like that.']] },
      { at: 290, lines: [['rhodes', 'Do you have people? In there.'], ...mercyLine] },
    ]);
    await E.until(() => L.done && P.a.dist(rh) < 5);
    L.stop(); talk.stop(); window.__goal = null; C.obj(null);
    S.flags.payments = true;
    // the tower
    await cutIn();
    const pz = V3(14, 0, -2712);
    stand(rh, pz.x, pz.z, V3(30, 0, -2718)); stand(P.a, pz.x - 1.2, pz.z + 1.6, V3(30, 0, -2718)); stand(teo, pz.x - 2.4, pz.z + 0.6, V3(30, 0, -2718));
    C.shot({ from: V3(pz.x - 4.5, 0.9, pz.z + 4), to: V3(pz.x - 4.8, 0.8, pz.z + 4.6), look: V3(30, 70, -2720), dur: 8, fov: 52 });
    await E.wait(3.5);
    await scene([
      ['rhodes', 'That\'s it.', { who: 'Rhodes', shot: 'keep' }],
      ['rhodes', 'I\'ll be in the car. The blue one, back there. If you\'re not out in an hour I\'m, um. I don\'t know what I\'m doing then.', { to: 'jody', shot: 'close' }],
      ['teo', 'Can I come?', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Why?', { to: 'jody', shot: 'close' }],
      ['jody', 'Because. Stay with her.', { to: 'teo', shot: 'ots' }],
    ]);
    await cutOut();
    rh.root.visible = false; teo.root.visible = false; unfollowAll();
    await goal(SP.dockDoor, 2.4, 'Get to the loading dock');
    await new Promise(res => P.addInteract({ pos: SP.dockDoor, r: 2.4, label: 'Use her badge', once: true, fn: res }));
    P.clearInteracts();
    await cutIn();
    stand(P.a, SP.dockDoor.x + 3.0, SP.dockDoor.z + 0.9, V3(SP.dockDoor.x + 3.6, 0, SP.dockDoor.z + 2.2));
    C.shot({ from: V3(SP.dockDoor.x + 1.6, 1.4, SP.dockDoor.z - 0.8), look: V3(SP.dockDoor.x + 3.6, 1.3, SP.dockDoor.z + 2.1), dur: 4, fov: 36 });
    P.a.busy = true; await P.a.once('Interact', { fade: 0.15, endAt: 0.6 }); P.a.busy = false;
    await E.wait(0.5); AU.beep(true); SP.reader.material.color.set(0x30ff60);
    await E.wait(1.0);
    await scene([['jody', 'Huh.', { who: 'Jody', shot: 'keep' }]]);
    await C.fade(1, 0.8);
  },

  // ---------------- the archive ----------------
  async archive(first) {
    await cutIn(); await C.fade(1, 0.01);
    setMode('inside', 'archive'); SKY.tod = 23.9; OUT.torchOn = false; AU.setMood('tension'); AU.rain(0); P.draw(false);
    clearWalkers(); this._walkers = null; clearGuards(); flashlights(); screen(false);
    DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.32;
    const X = ARC.x, Z = ARC.z;
    stand(P.a, AR.dockIn.x, AR.dockIn.z, V3(X + 10, 0, Z - 10));
    // who\'s on tonight
    const gs = [
      guard(0, AR.dockDesk.x, AR.dockDesk.z, null, { yaw: Math.PI, lamp: false }),
      guard(1, X + 10, Z - 20, [[X + 10, Z - 20], [X + 10, Z - 44]]),
      guard(2, X - 7, Z - 49, [[X - 7, Z - 49], [X - 7, Z - 83], [X + 28, Z - 83], [X + 28, Z - 49]]),
      guard(3, X + 27.5, Z - 60.4, [[X + 27.5, Z - 60.4], [X - 6, Z - 60.4], [X - 6, Z - 71.6], [X + 27.5, Z - 71.6]]),
      guard(4, AR.office.x, AR.office.z, null, { yaw: Math.PI, lamp: false }),
    ];
    gs[0].baseYaw = Math.PI; gs[4].baseYaw = Math.PI;
    G.cover.length = 0;
    for (const z of AR.aisles) for (const x of [X - 5, X + 27]) G.cover.push({ x, z: z + 2.8 + (x < X ? 0 : 0), side: 0 });
    for (const [x, z] of [[X + 3, Z - 5.2], [X + 15.5, Z - 9], [X + 10.6, Z - 26], [X + 9.2, Z - 40]]) G.cover.push({ x, z, side: 0 });
    C.shot({ from: V3(X + 14, 3.6, Z - 3), look: V3(X + 4, 1.0, Z - 13), dur: 6, fov: 50 });
    await C.fade(0, 1.2); await E.wait(2.5);
    await cutOut();
    C.hint('Guards see what\'s in front of them, and further in their torchlight. Come up behind one to take him down ({interact}).', 9);
    C.obj('Find sub-level two, room 14');
    window.__goal = AR.room;
    await E.until(() => P.a.dist(AR.room) < 3);
    window.__goal = null;
    // nobody followed her in here, or everybody\'s down
    if (!fightOver()) { C.obj('Deal with the guards'); await E.until(fightOver); AU.setMood('tension'); }
    C.obj('Find the cabinet');
    await new Promise(res => P.addInteract({ pos: AR.file, r: 1.6, label: 'Open CS / EMB.', once: true, fn: res }));
    P.clearInteracts(); C.obj(null);
    // the file
    await cutIn();
    stand(P.a, AR.file.x, AR.file.z + 0.2, V3(AR.file.x, 0, AR.file.z - 2));
    C.shot({ from: V3(AR.file.x + 1.6, 1.6, AR.file.z + 1.4), look: V3(AR.file.x, 1.0, AR.file.z - 0.8), dur: 6, fov: 40 });
    P.a.busy = true; await P.a.once('Chest_Open', { fade: 0.2 }); P.a.busy = false; AU.click();
    await E.wait(0.5);
    // a file photo: her own face
    { const tmp = P.a.yaw; P.a.setYaw(0); P.a.play('Idle_Loop', { fade: 0 }); P.a.mixer.update(0.1); PAGES.photo = snapFace(P.a); P.a.setYaw(tmp); }
    pages(); AU.setMood('none');
    await notebook([], [[15, ['', '(The drawer marked M. One folder.)', {}]], [16, ['', '(Clipped to the back.)', {}]]]);
    S.flags.readFile = true;
    C.close(P.a, { dist: 1.2, fov: 34 }); await E.wait(3.0);
  },

  // ---------------- the screen ----------------
  async okafor(first) {
    const X = ARC.x, Z = ARC.z;
    if (first) { await cutIn(); setMode('inside', 'archive'); flashlights(); stand(P.a, AR.file.x, AR.file.z + 0.2, V3(AR.file.x, 0, AR.file.z - 2)); AU.rain(0); }
    await cutIn();
    DLM.text = 'H-T · OBS-04 · LIVE';
    // Okafor, at home, at a desk, on the wall
    ok.root.visible = true; stand(ok, SP.okafor.x, SP.okafor.z, V3(SP.studioCam.x, 0, SP.studioCam.z), 'Sitting_Idle_Loop'); ok.lookAt(SP.studioCam, 1);
    screen(true); AU.beep(true);
    const sc = AR.screenAt; const look = V3(sc.x, sc.y, sc.z);
    stand(P.a, sc.x - 1.4, sc.z + 4.2, look);
    const onScreen = () => C.shot({ from: V3(sc.x - 0.4, sc.y - 0.1, sc.z + 3.0), look, dur: 0.1, fov: 36 });
    const atJody = () => C.close(P.a, { at: look, dist: 1.3, fov: 36 });
    C.shot({ from: V3(sc.x - 3.2, 1.6, sc.z + 6.5), look, dur: 4, fov: 42 });
    await E.wait(1.4);
    P.draw(true); P.a.play('Pistol_Aim_Neutral', { fade: 0.1 });
    const O = (t, o = {}) => ['okafor', t, { shot: onScreen, ...o }];
    const J = (t, o = {}) => ['jody', t, { shot: atJody, ...o }];
    await scene([
      O('Jody. Hi.'),
      O('No, I\'m not in the building. I\'m at home. It\'s late.'),
      () => { P.draw(false); P.a.play('Idle_Loop', { fade: 0.4 }); },
      O('Okay, so. I\'m going to be straight with you, because I think you\'d prefer that.'),
      J('Who are you?'),
      O('Sabine Okafor. I run the program. What\'s left of it.'),
      J('That\'s not me. In there.'),
      O('It is, though. I signed your extension. Twice, actually.'),
      J('I\'d remember.'),
      O('No. That\'s sort of the point.'),
      O('Your feed\'s been really good. Twelve years, hardly any gaps. That\'s rare.'),
      J('The canyon. That was you.'),
      O('That was us, yes.'),
      J('Ezra died.'),
      O('I know. I read the report.', { dur: 2.6 }),
      O('Look. The program\'s closing. I can bring you out properly. Papers. Twelve years of back pay. It\'s a lot of money, Jody.'),
      O('I just need Teo. Bring him to the lift and I\'ll take care of the rest.'),
      J('No.'),
      O('You don\'t have to answer now.'),
      () => { AU.alarm(); AR.alarmLamps.forEach(L => L.on = true); },
      O('Okay, there are four men coming down the east stairs. I\'d use the west ones.'),
      O('Oh, and the thing in your head. Your— Deadline. I\'ve turned it all the way up for tonight. No charge.'),
    ]);
    screen(false); ok.root.visible = false;
    S.flags.okaforOffer = true;
    await this.escape();
  },
  async escape() {
    const X = ARC.x, Z = ARC.z;
    P.dlFree = true; P.dl.meter = 1; DLM.text = 'H-T · OBS-04 · ASSIST ON'; DLM.alpha = 0.75;
    clearGuards();
    const al = E.add(() => { if (Math.floor(E.time * 2) !== al.t) { al.t = Math.floor(E.time * 2); if (al.t % 2 === 0) AU.alarm(); } AR.alarmLamps.forEach((L, i) => { L.i = (Math.sin(E.time * 6 + i * 2) > 0 ? 26 : 2); }); });
    const comers = [];
    for (let i = 0; i < 6; i++) { const g = new Gunman(LOOK.enforcer(i + 5), X + 9 + (i % 2) * 1.6, Z - 34 + Math.floor(i / 2) * 2.6, { hp: 60, acc: 0.36, dmg: 15, gun: i % 3 ? 'Pistol_1' : 'AssaultRifle_1' }); g.alert = true; g.anchor.set(X + 8 - i * 3, 0, Z - 52 - (i % 3) * 6); comers.push(g); }
    await cutOut(); P.draw(true); AU.setMood('combat');
    C.hint('Hold {deadline} for Deadline. It isn\'t running down.', 6);
    C.obj('Get to the west stairs');
    const rmW = marker(AR.westDoor);
    await new Promise(res => P.addInteract({ pos: AR.westDoor, r: 2.4, label: 'West stairs', once: true, fn: res }));
    rmW(); P.clearInteracts(); C.obj(null);
    await C.fade(1, 0.6);
    comers.forEach(g => g.dispose()); E.remove(al); AR.alarmLamps.forEach(L => L.on = false);
  },

  // ---------------- the station, and the train ----------------
  async choice(first) {
    await cutIn(); await C.fade(1, 0.01);
    P.dlFree = true; P.dl.meter = 1; DLM.text = 'H-T · OBS-04 · ASSIST ON'; DLM.alpha = 0.75;
    setMode('city'); AU.setMood('combat'); SKY.tod = 0.2; P.draw(true);
    if (!this._walkers) this._walkers = walkers(LOOK, LANES, 10);
    // out of a side door onto the plaza; Rhodes and Teo already running for the stairs
    const S0 = V3(22, 0, -2700);
    stand(P.a, S0.x, S0.z, V3(4, 0, -2700)); rh.root.visible = true; teo.root.visible = true;
    stand(rh, 9.5, -2680, SP.stairFoot); stand(teo, 8.5, -2678.6, SP.stairFoot);
    TRAIN.hold = { z: -2716 }; TRAIN.z = -2930; TRAIN.wait = 0;
    const plz = [[16, -2732], [17, -2746], [30, -2752], [12, -2756]].map(([x, z], i) => { const g = new Gunman(LOOK.enforcer(i + 1), x, z, { hp: 55, acc: 0.3, dmg: 14, gun: 'Pistol_1' }); g.alert = true; return g; });
    G.cover.length = 0; for (const [x, z] of [[16, -2700], [16, -2724], [20, -2712], [20, -2688], [7.6, -2660], [-7.4, -2650]]) G.cover.push({ x, z, side: 0 });
    C.shot({ from: V3(S0.x + 3, 1.5, S0.z + 4), look: () => rh.headPos(), dur: 3, fov: 50 });
    await C.fade(0, 0.5);
    await scene([['rhodes', 'Jody! The train! Come on!', { who: 'Rhodes', shot: 'keep' }]]);
    walkTo(rh, SP.platform.x, SP.platform.z + 4, { run: true }); walkTo(teo, SP.platform.x + 0.6, SP.platform.z + 6, { run: true });
    await cutOut();
    C.obj('Get up to the platform');
    window.__goal = V3(SP.platform.x, 0, SP.platform.z + 2);
    await E.until(() => P.a.pos.y > STATION.y - 0.5 && P.a.pos.z < STATION.z1 - 1);
    window.__goal = null; C.obj(null);
    await E.until(() => Math.abs(TRAIN.z - TRAIN.hold.z) < 1.2, 25);
    await C.fade(1, 0.5);
    plz.forEach(g => g.dispose()); P.dlFree = false; DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.3; P.draw(false);
    TRAIN.hold = null; TRAIN.wait = 0; TRAIN.dir = -1;
    // inside the carriage
    setMode('inside', 'train'); AU.setMood('none'); AU.rain(0.15); CR.speed = 0.8;
    const st = CR.seats;
    const sit = (a, p, yaw) => { a.setPos(p.x, p.z, yaw); a.play('Sitting_Idle_Loop', { fade: 0 }); a.walking = false; a.root.visible = true; };
    sit(P.a, st.jody, Math.PI / 2); sit(teo, st.teo, Math.PI / 2); sit(rh, st.rhodes, -Math.PI / 2);
    const rumble = E.add(() => { if (Math.random() < 0.03) AU.train(30, 0); E.shake = Math.max(E.shake, 0.015); });
    C.shot({ from: V3(CAR.x + 1.0, 1.5, CAR.z - 7), look: V3(CAR.x - 0.5, 1.0, CAR.z - 2.4), dur: 8, fov: 46 });
    await C.fade(0, 1.2); await E.wait(2.4);
    await scene([
      ['rhodes', 'Okay. Okay. Is everyone— nobody\'s shot?', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Okay.', { to: 'jody', shot: 'close', dur: 1.3 }],
      ['teo', 'Did you find it? Your thing.', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'teo', shot: 'ots' }],
      ['teo', 'What did you do?', { to: 'jody', shot: 'close' }],
      ['jody', 'Doesn\'t matter.', { to: 'teo', shot: 'close', cam: { dist: 1.4 } }],
      () => E.wait(1.2),
      ['rhodes', 'Listen. I know a lawyer. A real one. If Teo talks to her, and people hear what they did to a kid, they can\'t keep doing it. They just can\'t.', { to: 'jody', shot: 'close' }],
      ['jody', 'And they\'ll come looking for him.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Probably. Yeah. I\'ve got somewhere he can stay.', { to: 'jody', shot: 'close' }],
      ['teo', 'I don\'t want to stay here.', { to: 'rhodes', shot: 'close' }],
      ['rhodes', 'Teo—', { to: 'teo', shot: 'close', dur: 0.9 }],
      ['teo', 'I don\'t know anybody.', { to: 'rhodes', shot: 'close' }],
      ['rhodes', 'You know me.', { to: 'teo', shot: 'close' }],
      ['teo', 'Since today.', { to: 'rhodes', shot: 'close' }],
      ['teo', 'I want to go back with Jody.', { to: 'jody', shot: 'close' }],
    ]);
    C.close(P.a, { dist: 1.3, fov: 36 });
    const pick = await C.choice('', ['Leave Teo with Rhodes', 'Take Teo back in'], 0);
    if (pick === 0) {
      S.flags.teoOutside = true; S.flags.teoBack = false;
      await scene([
        ['jody', 'Stay with her.', { to: 'teo', shot: 'close' }],
        ['teo', 'No.', { to: 'jody', shot: 'close' }],
        ['jody', 'Teo. She can look for your mom. I can\'t. Not out here.', { to: 'teo', shot: 'close' }],
        ['teo', 'Are you coming back?', { to: 'jody', shot: 'close' }],
        ['jody', 'I\'ll try.', { to: 'teo', shot: 'ots' }],
        ['rhodes', 'Next stop. That\'s us.', { to: 'teo', shot: 'close' }],
      ]);
      CR.speed = 0.15; await E.wait(1.5); AU.beep(true);
      teo.play('Idle_Loop'); rh.play('Idle_Loop');
      C.shot({ from: V3(CAR.x + 0.6, 1.5, CAR.z - 7.4), look: V3(CAR.x, 1.2, CAR.z + 3), dur: 8, fov: 42 });
      walkTo(rh, CR.doorL.x + 0.6, CR.doorL.z, { speed: 1.2 }); await E.wait(0.6); await walkTo(teo, CR.doorL.x + 0.8, CR.doorL.z - 1.0, { speed: 1.1 });
      teo.faceNow(P.a.pos); await E.wait(1.6);
      await C.fade(1, 0.6); teo.root.visible = false; rh.root.visible = false; CR.speed = 0.8; await C.fade(0, 0.6);
      C.shot({ from: V3(CAR.x + 1.1, 1.3, CAR.z - 5), look: V3(CAR.x - 1.1, 0.9, CAR.z - 2), dur: 8, fov: 38 });
      await E.wait(4.5);
    } else {
      S.flags.teoBack = true; S.flags.teoOutside = false; S.flags.recorder = true;
      await scene([
        ['jody', 'Okay. You\'re coming.', { to: 'teo', shot: 'close' }],
        ['rhodes', 'Jody, she wants him. You heard her.', { to: 'jody', shot: 'close' }],
        ['jody', 'She\'d find him out here. In there I know where everything is.', { to: 'rhodes', shot: 'ots' }],
        ['rhodes', 'That\'s— okay. Okay. Then take this.', { to: 'jody', shot: 'close' }],
        ['rhodes', 'It records. Get him talking. Everything he remembers, the crate, all of it. And then you bring it out.', { to: 'jody', shot: 'close' }],
        ['jody', 'How\'s it work?', { to: 'rhodes', shot: 'ots' }],
        ['rhodes', 'Red button. That\'s it. That\'s the whole thing.', { to: 'jody', shot: 'close' }],
      ]);
      CR.speed = 0.15; await E.wait(1.5); AU.beep(true);
      P.a.play('Idle_Loop'); teo.play('Idle_Loop');
      C.shot({ from: V3(CAR.x - 0.6, 1.5, CAR.z - 7.4), look: V3(CAR.x, 1.2, CAR.z + 3), dur: 8, fov: 42 });
      walkTo(P.a, CR.doorL.x + 0.6, CR.doorL.z, { speed: 1.2 }); await E.wait(0.6); await walkTo(teo, CR.doorL.x + 0.8, CR.doorL.z - 1.0, { speed: 1.1 });
      await scene([['rhodes', 'Jody. Bring him back. I mean it.', { to: 'jody', shot: 'close' }]]);
      await C.fade(1, 0.8);
    }
    E.remove(rumble);
    await C.fade(1, 2);
    rh.root.visible = false; ok.root.visible = false;
    await C.card('', 'END OF CHAPTER VI', '', 4);
    setMode(null); P.noHorse = false;
    C.letterbox(false);
  },
};

// coffee, if she wants one
async function coffee(L) {
  const stall = SP.stalls[1]; L.pause = true;
  const p = V3(stall.p.x - 0.3, 0, stall.p.z + 0.5);
  await walkTo(rh, p.x, p.z, { speed: 1.3, face: stall.p });
  await chatter([['rhodes', 'I\'m getting a coffee. You want one?']]);
  let yes = false;
  const it = P.addInteract({ pos: rh.pos, r: 2.6, label: 'Have a coffee', once: true, fn: () => { yes = true; } });
  window.__goal = null;
  await E.until(() => yes, BOT() ? 0.1 : 12);
  P.interacts.splice(P.interacts.indexOf(it), 1);
  if (yes) {
    await cutIn();
    stand(P.a, p.x + 0.9, p.z - 0.9, rh); rh.faceNow(P.a.pos);
    await scene([
      ['jody', 'Real coffee?', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'As opposed to what?', { to: 'jody', shot: 'close' }],
      ['jody', 'Chicory. Burnt barley.', { to: 'rhodes', shot: 'ots' }],
      ['rhodes', 'Oh. No. Real coffee.', { to: 'jody', shot: 'close' }],
      () => { P.a.busy = true; return P.a.once('Consume', { fade: 0.2 }).then(() => { P.a.busy = false; }); },
      ['rhodes', 'Good?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'rhodes', shot: (a) => C.close(a, { dist: 1.2 }), dur: 2.2 }],
    ]);
    S.flags.coffee = true;
    await cutOut();
  } else await E.wait(2);
  window.__goal = rh.pos; L.pause = false;
}

// where people walk in town: [x0, z0, x1, z1]
const LANES = [[-9.9, -2450], [-9.9, -2740], [9.9, -2450], [9.9, -2740], [-10.5, -2450], [-10.5, -2680], [10.6, -2500], [10.6, -2740], [-60, -2593], [-14, -2593], [-60, -2447], [-14, -2447], [-66.6, -2450], [-66.6, -2740], [-81.6, -2452], [-81.6, -2740], [14, -2593], [60, -2593]].reduce((a, p, i, arr) => (i % 2 ? a : [...a, [...p, ...arr[i + 1]]]), []);
