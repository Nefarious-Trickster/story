// CHAPTER VII: CLEARANCE
// Back under the door at dawn. The Company is emptying the Basin: walkers sweep the Flats, Lowgate burns,
// everybody is told to go to the lift yard. At River Bend the truth about Pruitt comes out and the crew splits.
// That night the walkers come for the camp. In the old canyon Hettie offers to take the implant out.
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, rideAlong, rideRoute, companion, scene, chatter, cutIn, cutOut, goal, marker, Mover } from './sx.js';
import { angDiff } from './engine.js';
import { MAP, height, BOXES } from './world.js';
import { SPOTS, CAMP2 } from './places.js';
import { Gunman, Shepherd, fx, TARGETS } from './combat.js';
import { HORSES } from './horse.js';
import { BIKES } from './vehicles.js';
import { HERD } from './wildlife.js';
import { TICKERS, swarm } from './machines.js';
import { TOWN } from './lowgate.js';
import { route } from './rows.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { bastion } from './ch4.js';
import { setMode } from './meridian.js';
import { DLM, dlMark } from './ch6.js';

const CPS = ['dawn', 'rows', 'flats', 'lowgate', 'kett', 'camp', 'truth', 'night', 'hettie'];
let S, P, dime, B, teo, crew = {}, hs = {};
const H = (x, z) => height(x, z);
const BOT = () => !!window.__onChoice;
const DOOR = V3(-1028, 0, -60), APRON = V3(-1014, 0, -60);
const ENTRY = V3(-746, 0, -300);       // the fallen panel, Basin side
const FAMILY = V3(-716, 0, -150);      // a wagon with a broken wheel
const LG = TOWN.street;                // Lowgate's main street (z 300, x -620..-430)
const C2 = MAP.camp2;
const CANYON = V3(MAP.canyon[0][0], 0, MAP.canyon[0][1]);
let clockF = null;
function clock(to, dur) { if (clockF) E.remove(clockF); const a = SKY.tod; const rate = (to - a) / dur; clockF = E.add(dt => { SKY.tod += rate * dt; if ((rate > 0 && SKY.tod >= to) || (rate < 0 && SKY.tod <= to)) { SKY.tod = to; E.remove(clockF); clockF = null; } }); }
function stopClock() { if (clockF) { E.remove(clockF); clockF = null; } }
async function aside(fn) { const saved = [...P.interacts]; P.clearInteracts(); try { await fn(); } finally { P.clearInteracts(); P.interacts.push(...saved); } }
const withTeo = () => !!S.flags.teoBack;
const mercyBack = () => S.flags.mercyAlive && S.flags.mercyExiled;
const kettAlly = () => !!S.flags.kettAlly;
const calStays = () => ((S.flags.calTrust || 0) + (S.flags.calPatched ? 1 : 0) + (S.flags.calHealed ? 1 : 0) + (S.honor > 3 ? 1 : 0)) >= 2;

export default async function chapter7(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp7 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp7', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp7: 0 });
}

async function onDeath() {
  if (P.mounted) P.dismount();
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

// ---------- setup ----------
function setup() {
  setMode(null); P.noHorse = false; P.dlFree = false; P.yOff = 0; P.crouch = false;
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'mercy', 'ezra', 'gil', 'kett', 'ma', 'rhodes', 'okafor', 'ruth']) if (CAST[k]) CAST[k].root.visible = false;
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'mercy', 'kett', 'ma', 'teo']) { if (!CAST[k]) npc(k, LOOK[k], 0, 0); CAST[k].root.visible = false; CAST[k].hold(null); }
  if (!CAST.nell) npc('nell', { ...LOOK.townF(5), name: 'Nell', height: 1.62 }, 0, 0);
  CAST.nell.root.visible = false;
  teo = CAST.teo;
  const find = (n, o) => [...HORSES].find(h => h.name === n) || horse(o, 0, 0);
  hs.ash = find('Ash', { name: 'Ash', coat: 'black', blanket: 0x2a2a3a });
  hs.penny = find('Penny', { name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a });
  hs.moth = find('Moth', { name: 'Moth', coat: 'dun', blanket: 0x4a5a3a });
  hs.pecos = find('Pecos', { name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 });
  hs.bess = find('Bess', { name: 'Bess', coat: 'grey', blanket: 0x3a4a5a });
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); h.stopDriver = false; if (h !== dime) { h.root.visible = false; h.setPos(C2.x - 500, C2.z - 500); } }
  BIKES.forEach(b => b.dispose && b.dispose()); [...HERD].forEach(s => s.dispose()); [...TICKERS].forEach(t => t.dispose());
  for (const e of [...G.enemies]) { if (e instanceof Shepherd || e.dispose) e.dispose(); } G.enemies.clear();
  for (const t of [...TARGETS]) if (t instanceof Shepherd) t.dispose();
  G.cover.length = 0; E.fireMul = 0.5;
  B = bastion(); B.BUILD.door.position.y = B.BUILD.y0 + 4.5 + 1.25; B.tunnelLights(false);
  if (CAMP2.g) CAMP2.g.visible = true;
  walkers(); smoke(); blazes();
  P.canShoot = true; P.draw(false);
  dlMark(); DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.32;
}
function stand(a, x, z, look, anim = 'Idle_Loop') { a.setPos(x, z); if (look) a.faceNow(look.pos || look); a.play(anim, { fade: 0.1 }); a.walking = false; a.root.visible = true; a.root.position.y = H(x, z); }
function put(a, p, look, anim) { stand(a, p.x, p.z, look, anim); }
function seat(a, x, z, yaw) { a.setPos(x, z, yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = H(x, z) - 0.02; a.walking = false; a.root.visible = true; }
async function talk(a, lines) {
  await cutIn();
  const seated = /Sitting|Fixing|LayTo/.test(a.layers?.L?.name || ''); if (!seated) a.play('Idle_Loop', { fade: 0.25 });
  a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  if (a.dist(P.a.pos) < 2.2 || a.dist(P.a.pos) > 3.2) squareUp(a, 2.4);
  const key = Object.keys(CAST).find(k => CAST[k] === a && k !== 'jody');
  await scene(lines.map(l => typeof l === 'function' ? l : [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
function squareUp(a, d = 1.9) { const f = a.forward(); P.a.setPos(a.pos.x + f.x * d, a.pos.z + f.z * d); P.a.faceNow(a.pos); }
function hideAll(...keys) { for (const k of keys) if (CAST[k]) { CAST[k].root.visible = false; CAST[k].walking = false; } }
function park(h) { if (h.rider) h.dismount(); h.carry && h.carry(null); h.stopDriver = true; h.speed = 0; h.root.visible = false; h.setPos(C2.x - 500, C2.z - 500); setTimeout(() => { h.stopDriver = false; }, 50); }
function mountP() { if (P.mounted !== dime) { if (P.mounted) P.dismount(); P.mount(dime); } if (withTeo()) dime.carry(teo); }
const STOPS = [];
function party(a, h, o) { const s = companion(a, h, o); STOPS.push(s); return s; }
function unparty() { while (STOPS.length) STOPS.pop()(); }

// ---------- the world, on fire ----------
// smoke over Lowgate: tall soft columns you can see from the rim
const SMOKE = { cols: [], tex: null };
function smokeTex() {
  if (SMOKE.tex) return SMOKE.tex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  SMOKE.tex = new THREE.CanvasTexture(cv); return SMOKE.tex;
}
function smoke() {
  if (SMOKE.cols.length) return;
  for (const [x, z, k] of [[-596, 312, 1], [-548, 288, 1.3], [-512, 314, 0.9], [-470, 290, 0.8], [-640, 330, 0.7]]) {
    const col = new THREE.Group(); col.position.set(x, H(x, z), z); E.scene.add(col);
    const puffs = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: 0x2a2624, transparent: true, opacity: 0.55 - i * 0.04, depthWrite: false, fog: true }));
      m.userData = { y: i * 9 * k, s: (6 + i * 4) * k, k }; col.add(m); puffs.push(m);
    }
    SMOKE.cols.push({ col, puffs });
  }
  E.add(dt => {
    if (!SMOKE.on) { for (const c of SMOKE.cols) c.col.visible = false; return; }
    for (const c of SMOKE.cols) {
      c.col.visible = true;
      for (const p of c.puffs) { const u = p.userData; u.y += dt * 2.2 * u.k; if (u.y > 80 * u.k) u.y = 0; const t = u.y / (80 * u.k); p.position.set(Math.sin(u.y * 0.05) * 3 + t * 22, u.y + 4, t * 8); p.scale.setScalar(u.s * (0.4 + t * 1.4)); p.material.opacity = 0.6 * (1 - t) * Math.min(1, u.y / 6); }
    }
  });
}
// flames on the fronts of burning buildings: additive cones, no lights of their own (the town's lamps turn orange)
const BLAZE = [];
function blazes() {
  if (BLAZE.length) return;
  const fm = new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, z, w] of [[-596, 314, 7], [-548, 286, 9], [-512, 314, 5], [-470, 288, 6], [-584, 286, 4]]) {
    const g = new THREE.Group(); g.position.set(x, H(x, z), z); E.scene.add(g); g.visible = false;
    const fl = []; for (let i = 0; i < Math.round(w * 1.6); i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(rand(0.4, 0.8), rand(1.8, 3.6), 6, 1, true), fm.clone()); f.position.set(rand(-w / 2, w / 2), rand(0.8, 4.5), rand(-1, 1)); g.add(f); fl.push(f); }
    BLAZE.push({ g, fl, p: V3(x, 0, z) });
  }
  let sm = 0;
  E.add(dt => {
    if (!BLAZE.on) { for (const b of BLAZE) b.g.visible = false; return; }
    sm -= dt; const near = b => b.p.distanceTo(E.camera.position) < 160;
    for (const b of BLAZE) {
      b.g.visible = near(b); if (!b.g.visible) continue;
      b.fl.forEach((f, i) => { const s = 0.7 + 0.4 * Math.sin(E.time * (6 + i % 5) + i) + 0.2 * Math.sin(E.time * 15 + i * 3); f.scale.set(1, s, 1); });
      if (sm <= 0 && Math.random() < 0.4) fx.dust(b.p.clone().setY(H(b.p.x, b.p.z) + 5).add(V3(rand(-3, 3), 0, rand(-1, 1))), 0x2a2622, 2, 1.6, 3);
      if (Math.random() < dt * 1.5 && b.p.distanceTo(P.a.pos) < 30) AU.crackle(1);
    }
    if (sm <= 0) sm = 0.3;
  });
}
function lowgateBurning(on) {
  SMOKE.on = on; BLAZE.on = on;
  for (const L of TOWN.lights) { if (L.yard) continue; if (on) { L.l.color.set(0xff7a30); L.i0 = L.i0 ?? L.i; L.i = (L.i0 || 8) * 1.8; } else if (L.i0) { L.i = L.i0; L.l.color.set(0xffb070); } }
}
// people of Lowgate walking out toward the lift yard, under guard
const WALK = [];
function walkers() {
  if (WALK.length) return;
  for (let i = 0; i < 10; i++) { const a = npc('lgw' + i, i % 2 ? LOOK.townF(i) : LOOK.townM(i), 0, 0); a.root.visible = false; WALK.push({ a, mv: new Mover(0.3), t: 0 }); }
}
function marchOut(on) {
  for (const [i, w] of WALK.entries()) {
    w.a.root.visible = on; if (!on) continue;
    const x = -650 - (i % 5) * 3, z = 330 + Math.floor(i / 5) * 6 + i * 4;
    w.a.setPos(x, z, 0); w.dst = V3(-648 + (i % 3), 0, 500); w.a.play('Walk_Loop', { speed: 0.8 });
  }
  if (on && !WALK.f) WALK.f = E.add(dt => { for (const w of WALK) { if (!w.a.root.visible) continue; if (w.a.dist(w.dst) < 2) { w.a.play('Idle_Loop'); continue; } w.mv.step(w.a, w.dst, 0.9, dt); } });
}

// ---------- the walkers' sweep ----------
// each one scans the ground ahead; seen for long enough and it comes for you
function sweepWatch(list, o = {}) {
  const st = list.map(s => ({ s, sus: 0, awake: false, home: s.target, chaseT: 0 }));
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || !P.alive) return;
    const me = P.mounted ? P.mounted.pos : P.a.pos;
    for (const o2 of st) {
      const s = o2.s; const d = Math.hypot(me.x - s.pos.x, me.z - s.pos.z);
      if (!o2.awake) {
        const seen = d < 62 && s.sees(me.clone().setY(H(me.x, me.z) + 1.3));
        const close = d < 9 && P.speed > 3.5;
        o2.sus = clamp(o2.sus + (seen ? (P.mounted && P.speed > 6 ? 1.0 : 0.6) * dt * (1.4 - d / 80) : close ? 0.5 * dt : -0.18 * dt), 0, 1);
        s.lensMat.color.setHSL(0.02, 1, 0.3 + o2.sus * 0.3);
        if (o2.sus > 0.45 && !o2.pinged) { o2.pinged = true; AU.servo(d); }
        if (o2.sus < 0.25) o2.pinged = false;
        if (o2.sus >= 1) { o2.awake = true; o2.chaseT = 0; AU.scan(d); AU.setMood('combat'); s.chase = true; s.target = P.mounted || P.a; s.chaseSpeed = o.chaseSpeed ?? 7.2; s.stopAt = 0.5; C.hint(P.mounted ? 'It\'s seen you. Ride.' : 'It\'s seen you. Run.', 3); }
      } else {
        o2.chaseT += dt;
        if (d < 4.2) { AU.stomp(1); E.shake = 0.6; P.damage(999, V3(me.x - s.pos.x, 0, me.z - s.pos.z).normalize(), 'body', s); }
        if (d > 95 || o2.chaseT > 30) { o2.awake = false; o2.sus = 0.2; s.chase = false; s.target = o2.home; if (!st.some(x => x.awake)) AU.setMood(o.mood || 'tension'); }
      }
    }
  });
  return { st, stop() { E.remove(f); } };
}
function walker(x, z, yaw, light) { const s = new Shepherd(x, z, yaw); s.spot.visible = !!light; s.walkSpeed = 1.5; return s; }

// a shooter who stays put (Kett at his window) and picks at whoever he can see
function shooter(a, acc = 0.35, dmg = 60) {
  let t = 2;
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return; t -= dt; if (t > 0) return; t = rand(2.2, 3.8);
    const eye = a.headPos(); const vis = [...G.enemies].filter(e => e.alive && !e.frozen && e.pos.distanceTo(a.pos) < 60 && !E.world.blocks(eye, e.head()));
    if (!vis.length) { a.play('Pistol_Idle_Loop', { fade: 0.3 }); return; }
    const e = vis[Math.floor(Math.random() * vis.length)]; a.faceNow(e.pos); a.play('Pistol_Aim_Neutral', { fade: 0.1 });
    const m = a.muzzle ? a.muzzle() : eye; fx.flash(m); AU.shot('rifle', a.pos.distanceTo(E.camera.position));
    if (Math.random() < acc) { e.damage(dmg, e.head().sub(m).normalize(), 'body'); fx.tracer(m, e.head()); } else fx.tracer(m, e.head().add(V3(rand(-1, 1), rand(0, 1), rand(-1, 1))));
  });
  return () => E.remove(f);
}

// ======================================================================
const SECTIONS = {
  // ---------------- under the door, at dawn ----------------
  async dawn(first) {
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 6.45; clock(7.4, 300); AU.setMood('none'); E.fireMul = 0.2;
    const y0 = B.BUILD.y0, D = DOOR;
    // Dime is where they left her, on the apron
    dime.root.visible = true; dime.setPos(APRON.x + 3, APRON.z + 5, 2.6); dime.speed = 0; dime.carry(null);
    stand(P.a, D.x + 1.2, D.z, V3(D.x + 10, 0, D.z), 'Crouch_Idle_Loop');
    if (withTeo()) stand(teo, D.x - 1.0, D.z + 0.8, V3(D.x + 10, 0, D.z), 'Crouch_Idle_Loop');
    SMOKE.on = true;
    if (first) await C.card('CHAPTER VII', 'Clearance', '', 3.2);
    C.shot({ from: V3(D.x + 7, y0 + 0.5, D.z - 4), look: V3(D.x + 0.5, y0 + 0.6, D.z), dur: 6, fov: 44 });
    await C.fade(0, 2); await E.wait(1);
    P.a.play('Idle_Loop', { fade: 0.4 }); await walkTo(P.a, D.x + 4.5, D.z - 0.4, { speed: 1.0 });
    if (withTeo()) { teo.play('Idle_Loop', { fade: 0.4 }); walkTo(teo, D.x + 3.6, D.z + 1.3, { speed: 1.0 }); }
    // she's still here
    C.shot({ from: V3(D.x + 3, y0 + 1.6, D.z - 2.6), look: V3(dime.pos.x, y0 + 1.3, dime.pos.z), dur: 5, fov: 30 });
    await E.wait(2.6);
    AU.snort();
    if (withTeo()) {
      await scene([['teo', 'She\'s still here.', { to: 'jody', shot: 'close' }]]);
      C.shot({ from: V3(D.x + 3, y0 + 1.6, D.z - 2.6), look: V3(dime.pos.x, y0 + 1.3, dime.pos.z), dur: 4, fov: 30 }); await E.wait(1.6);
    }
    await cutOut();
    C.obj('Saddle Dime');
    await new Promise(res => P.addInteract({ pos: dime.pos, r: 2.6, label: 'Saddle her', once: true, fn: res }));
    P.clearInteracts(); C.obj(null);
    await cutIn();
    const sd = V3(dime.pos.x - 1.2, 0, dime.pos.z + 0.9); stand(P.a, sd.x, sd.z, dime.pos);
    C.shot({ from: V3(sd.x - 1.8, H(sd.x, sd.z) + 1.5, sd.z + 2.4), look: V3(dime.pos.x, H(sd.x, sd.z) + 1.3, dime.pos.z), dur: 6, fov: 36 });
    P.a.busy = true; await P.a.once('Interact', { fade: 0.2 }); P.a.busy = false; AU.click();
    if (withTeo()) {
      stand(teo, sd.x - 1.6, sd.z + 1.8, dime.pos);
      await scene([
        ['teo', 'Did she wait all night?', { to: 'jody', shot: 'close' }],
        ['jody', 'Looks like it.', { to: 'teo', shot: 'ots' }],
      ]);
    } else {
      await scene([['jody', 'Hey.', { to: null, shot: (a) => C.close(a, { at: dime.pos, dist: 1.5 }), who: 'Jody' }]]);
      await E.wait(1.4);
    }
    // a long note from far off: the lift tower
    AU.siren(); await E.wait(1.2);
    const tw = V3(MAP.tower.x, 0, MAP.tower.z), toT = tw.clone().sub(P.a.pos).normalize();
    C.shot({ from: V3(P.a.pos.x - toT.x * 3, H(P.a.pos.x, P.a.pos.z) + 1.7, P.a.pos.z - toT.z * 3), look: V3(P.a.pos.x + toT.x * 40, H(P.a.pos.x, P.a.pos.z) + 14, P.a.pos.z + toT.z * 40), dur: 7, fov: 40 });
    P.a.faceNow(tw); if (withTeo()) teo.faceNow(tw);
    await E.wait(3.4);
    if (withTeo()) await scene([
      ['teo', 'What\'s that?', { to: 'jody', shot: 'close' }],
      ['jody', 'Don\'t know.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Is that smoke? Over there?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah. That\'s Lowgate.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Is it on fire?', { to: 'jody', shot: 'close' }],
      ['jody', 'Get up. Come on.', { to: 'teo', shot: 'ots' }],
    ]);
    else { await E.wait(1.5); }
    await C.fade(1, 0.5); mountP(); await C.fade(0, 0.5);
    await cutOut();
  },

  // ---------------- back through the Rows ----------------
  async rows(first) {
    if (first) { await cutIn(); SKY.tod = 7.0; clock(7.8, 400); SMOKE.on = true; dime.root.visible = true; dime.setPos(APRON.x, APRON.z, Math.PI / 2); mountP(); await cutOut(); }
    AU.setMood('rows');
    const pts = route(P.mounted ? P.mounted.pos : P.a.pos, V3(ENTRY.x - 18, 0, ENTRY.z)) || [];
    window.__via = pts.map(p => [p[0], p[1]]); window.__goal = V3(ENTRY.x - 14, 0, ENTRY.z);
    C.obj('Find the way back through the Rows'); C.hint('Same way you came in. Mostly.', 5);
    // a crumb trail: the next couple of corners show as faint markers
    let iC = 0, rm = null;
    const showNext = () => { if (rm) rm(); rm = null; const p = pts[iC]; if (p) rm = marker(V3(p[0], 0, p[1]), 0x9ad0ff); };
    showNext();
    const trail = E.add(() => { const me = P.mounted ? P.mounted.pos : P.a.pos; const p = pts[iC]; if (p && Math.hypot(p[0] - me.x, p[1] - me.z) < 7) { iC++; showNext(); } });
    if (withTeo()) chatter([['teo', 'Is it the same way?'], ['jody', 'Mostly.']]);
    // something living in here now the walkers have gone
    const mid = pts[Math.floor(pts.length * 0.55)] || [ENTRY.x - 60, ENTRY.z];
    await E.until(() => { const me = P.mounted ? P.mounted.pos : P.a.pos; return Math.hypot(mid[0] - me.x, mid[1] - me.z) < 40; });
    const sw = swarm(4, mid[0], mid[1], {}); sw.forEach(t => { t.alert = true; });
    AU.setMood('combat'); P.draw(true);
    if (withTeo()) chatter([['teo', 'Jody—'], ['jody', 'Hold on to me.']]);
    await E.until(() => sw.every(t => !t.alive));
    AU.setMood('rows'); await E.wait(1);
    if (withTeo()) await chatter([['teo', 'Jody? What was in the file?'], ['jody', 'Stuff about me.'], ['teo', 'Bad stuff?'], ['jody', 'Some.']]);
    await goal(V3(ENTRY.x - 14, 0, ENTRY.z), 6, 'Find the way back through the Rows');
    E.remove(trail); if (rm) rm(); window.__via = null;
  },

  // ---------------- the Flats: the sweep ----------------
  async flats(first) {
    if (first) { await cutIn(); SKY.tod = 7.6; SMOKE.on = true; dime.root.visible = true; dime.setPos(ENTRY.x + 6, ENTRY.z, Math.PI * 0.8); mountP(); await cutOut(); }
    stopClock(); clock(10.5, 600); AU.setMood('ride');
    // a family on the road out of town
    const fam = [npc('famM', LOOK.townM(7), 0, 0), npc('famW', LOOK.townF(8), 0, 0)];
    const wagonG = new THREE.Group(); { const wood = new THREE.MeshStandardMaterial({ color: 0x5a4432, roughness: 1 });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 3.6), wood); bed.position.y = 0.9; bed.rotation.z = 0.12; wagonG.add(bed);
      for (const [x, z, y] of [[-1.0, -1.2, 0.5], [-1.0, 1.2, 0.5], [1.0, 1.2, 0.5]]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 14), wood); w.position.set(x, y, z); w.rotation.y = Math.PI / 2; wagonG.add(w); }
      const off = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 14), wood); off.position.set(2.2, 0.08, 1.6); off.rotation.x = Math.PI / 2; wagonG.add(off);
      const sack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 1.4), new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 })); sack.position.set(0, 1.4, 0.4); wagonG.add(sack);
      wagonG.position.set(FAMILY.x, H(FAMILY.x, FAMILY.z), FAMILY.z); wagonG.rotation.y = 0.5; wagonG.traverse(o => { o.castShadow = true; }); E.scene.add(wagonG); }
    stand(fam[0], FAMILY.x + 2.2, FAMILY.z + 1.6, V3(FAMILY.x, 0, FAMILY.z), 'Fixing_Kneeling'); stand(fam[1], FAMILY.x - 1.6, FAMILY.z + 2.4, V3(FAMILY.x - 10, 0, FAMILY.z - 10));
    await goal(V3(FAMILY.x - 6, 0, FAMILY.z - 8), 10, 'Ride for Lowgate');
    await cutIn(); if (P.mounted) { P.mounted.speed = 0; }
    const me = (P.mounted ? P.mounted.pos : P.a.pos).clone(); me.y = H(me.x, me.z) + 1.6;
    fam[0].play('Idle_Loop', { fade: 0.3 }); fam[0].faceNow(me); fam[1].faceNow(me);
    CAST.famM.name = 'Man'; CAST.famW.name = 'Woman';
    await scene([
      ['famM', 'You going to town? Don\'t.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ['jody', 'What\'s going on?', { to: 'famM', shot: 'close' }],
      ['famM', 'They\'re burning it. Company men. They came round in the night with the— the walking things.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ['famW', 'They said go to the lift yard. They\'ll take everybody up.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ['jody', 'Up where?', { to: 'famW', shot: 'keep' }],
      ['famW', 'They didn\'t say.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ['famM', 'Kett said don\'t go. Stay inside, he said. Then they started on the houses.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ['jody', 'Is Kett still there?', { to: 'famM', shot: 'keep' }],
      ['famM', 'He was last night.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
      ...(withTeo() ? [['famW', 'Is that your boy?', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }], ['jody', 'No.', { to: 'famW', shot: 'keep', dur: 1.2 }]] : []),
      ['famW', 'There\'s a line of them out there. Between here and town. Go round if you\'re going.', { to: 'jody', shot: (a) => C.close(a, { at: me, dist: 2.2 }) }],
    ]);
    await cutOut();
    // the line: five walkers abreast, coming north across the Flats
    const line = [-820, -750, -680, -610, -540].map((x, i) => { const s = walker(x, 70 + (i % 2) * 18, Math.PI); s.target = V3(x + rand(-10, 10), 0, -420); return s; });
    await E.until(() => { const p = P.mounted ? P.mounted.pos : P.a.pos; return p.z > -40 || line.some(s => s.pos.distanceTo(p) < 110); });
    await cutIn(); const ls = line[2];
    C.shot({ from: V3(ls.pos.x - 30, H(ls.pos.x, ls.pos.z) + 3, ls.pos.z - 70), look: V3(ls.pos.x, H(ls.pos.x, ls.pos.z) + 6, ls.pos.z), dur: 6, fov: 30 });
    await E.wait(3.6);
    if (withTeo()) await scene([['teo', 'There\'s five.', { to: 'jody', shot: 'keep', who: 'Teo' }], ['jody', 'Keep your head down.', { to: 'teo', shot: 'keep', who: 'Jody' }]]);
    await cutOut();
    C.hint('Keep out of their lights. They\'re slow until they see you.', 7);
    AU.setMood('tension');
    const watch = sweepWatch(line);
    await goal(V3(LG.x0 - 14, 0, LG.z - 30), 14, 'Get past the line to Lowgate');
    watch.stop(); AU.setMood('none');
    line.forEach(s => { s.chase = false; s.target = V3(s.pos.x, 0, -600); });
    setTimeout(() => line.forEach(s => s.dispose()), 20000);
    E.scene.remove(wagonG); fam.forEach(a => { a.root.visible = false; });
  },

  // ---------------- Lowgate ----------------
  async lowgate(first) {
    await cutIn(); await C.fade(1, 0.5);
    stopClock(); SKY.tod = 17.8; clock(18.6, 600); lowgateBurning(true); AU.setMood('none'); E.fireMul = 1;
    if (!P.mounted) mountP();
    dime.setPos(LG.x0 - 26, LG.z - 26, Math.PI * 0.75); dime.speed = 0;
    marchOut(true);
    // from the rise: people walked out under guard, the street burning
    const guards = [0, 1, 2].map(i => { const g = new Gunman(LOOK.enforcer(60 + i), -656 + i * 5, 360 + i * 30, { hp: 80, gun: 'AssaultRifle_1' }); g.frozen = true; g.a.play('Pistol_Idle_Loop'); return g; });
    C.shot({ from: V3(LG.x0 - 34, H(LG.x0 - 34, LG.z - 34) + 4.5, LG.z - 34), to: V3(LG.x0 - 30, H(LG.x0 - 30, LG.z - 30) + 4.2, LG.z - 30), look: V3(-560, 6, 310), dur: 10, fov: 46 });
    await C.fade(0, 1.6); await E.wait(4.2);
    C.shot({ from: V3(-664, H(-664, 380) + 2.4, 380), look: () => WALK[3].a.headPos(), dur: 6, fov: 34 }); await E.wait(3.4);
    if (withTeo()) {
      put(teo, V3(dime.pos.x + 1.4, 0, dime.pos.z + 1.0), P.a.pos); dime.carry(null); if (P.mounted) P.dismount(); stand(P.a, dime.pos.x - 1.2, dime.pos.z + 0.6, teo.pos);
      await scene([
        ['jody', 'Stay here with Dime. Behind that fence. Don\'t come in.', { to: 'teo', shot: 'close' }],
        ['teo', 'What if they come?', { to: 'jody', shot: 'close' }],
        ['jody', 'Then you get on her and you go back to the door.', { to: 'teo', shot: 'ots' }],
        ['teo', 'I can\'t ride.', { to: 'jody', shot: 'close' }],
        ['jody', 'Hold on to the horn. She knows the way.', { to: 'teo', shot: 'ots' }],
      ]);
      teo.root.visible = false; dime.root.visible = false;
    } else if (P.mounted) { P.dismount(); stand(P.a, dime.pos.x - 1.2, dime.pos.z + 0.6, V3(-600, 0, 300)); }
    guards.forEach(g => g.dispose());
    await cutOut(); P.draw(true);
    // three knots of Company men down the street; Kett holding the office
    const kett = CAST.kett; const sh = TOWN.doors.SHERIFF;
    stand(kett, sh.x, sh.z, V3(sh.x, 0, LG.z), 'Pistol_Idle_Loop'); kett.hold('Revolver_3');
    const kShoot = shooter(kett, 0.4, 55);
    G.cover.length = 0;
    for (let x = LG.x0 + 6; x < -496; x += 9) for (const s of [-1, 1]) G.cover.push({ x: x + (s > 0 ? 4 : 0), z: LG.z + s * 8.4, side: 0 });
    const waves = [
      [[-606, 296], [-602, 306], [-596, 293], [-592, 304], [-610, 310]],
      [[-578, 294], [-572, 306], [-566, 297], [-560, 304], [-556, 292]],
      [[-544, 304], [-538, 293], [-532, 306], [-526, 298], [-520, 291]],
    ];
    let foes = [];
    const spawn = (k) => waves[k].map(([x, z], i) => { const g = new Gunman(LOOK.enforcer(70 + k * 6 + i), x, z, { hp: 85, acc: 0.3, dmg: 15, gun: i % 3 === 0 ? 'AssaultRifle_1' : 'Pistol_1', yaw: -Math.PI / 2, rusher: k === 2 && i === 4 }); foes.push(g); return g; });
    AU.setMood('combat');
    C.obj('Get to the sheriff\'s office');
    const w1 = spawn(0); w1.forEach(g => { g.alert = true; });
    chatter([['kett', 'Marsh? Is that Marsh? Keep your head down!']]);
    await E.until(() => w1.filter(g => g.alive).length <= 1);
    const w2 = spawn(1); w2.forEach(g => { g.alert = true; });
    await E.until(() => [...w1, ...w2].filter(g => g.alive).length <= 1);
    const w3 = spawn(2); w3.forEach(g => { g.alert = true; });
    chatter([['kett', 'More from the yard end! Watch the hotel!']]);
    await E.until(() => foes.every(g => !g.alive));
    kShoot(); AU.setMood('none'); C.obj(null);
    await E.wait(1.5);
    await goal(V3(sh.x, 0, sh.z + (sh.z < LG.z ? 3 : -3)), 3, 'Get to the sheriff\'s office');
    foes.forEach(g => g.dispose()); foes = [];
  },

  // ---------------- Kett ----------------
  async kett(first) {
    const kett = CAST.kett, ma = CAST.ma, nell = CAST.nell, sh = TOWN.doors.SHERIFF; const out = sh.z < LG.z ? 1 : -1;
    await cutIn();
    if (first) { SKY.tod = 18.5; lowgateBurning(true); }
    stand(kett, sh.x, sh.z + out * 1.2, V3(sh.x, 0, sh.z + out * 6)); kett.hold(null);
    stand(nell, sh.x - 2.2, sh.z + out * 0.6, kett.pos); stand(ma, sh.x + 2.4, sh.z + out * 0.8, kett.pos);
    stand(P.a, sh.x + 0.3, sh.z + out * 2.9, kett.pos); P.draw(false);
    C.shot({ from: V3(sh.x - 5, H(sh.x, sh.z) + 1.7, sh.z + out * 6), look: V3(sh.x, H(sh.x, sh.z) + 1.4, sh.z + out * 1.5), dur: 6, fov: 40 });
    await E.wait(1.8);
    await scene([
      ['kett', 'Marsh. Huh.', { to: 'jody', shot: 'close' }],
      ['kett', 'Okay. Thank you. That was— yeah. Thank you.', { to: 'jody', shot: 'close' }],
      ['jody', 'What are they doing?', { to: 'kett', shot: 'ots' }],
      ['kett', 'Clearance. That\'s what the paper says. Everybody to the lift yard by sundown, for relocation.', { to: 'jody', shot: 'close' }],
      ['jody', 'Relocation where?', { to: 'kett', shot: 'ots' }],
      ['kett', 'Doesn\'t say. I asked. The fella said that\'s above my grade.', { to: 'jody', shot: 'close' }],
      ['ma', 'It\'s above everybody\'s grade, apparently.', { to: 'kett', shot: 'close' }],
      ['kett', 'Nell. Away from the window.', { to: 'nell', shot: 'close' }],
      ['nell', 'I\'m not by the window.', { to: 'kett', shot: 'close' }],
      ['jody', 'Kett. Was Pruitt here?', { to: 'kett', shot: 'ots' }],
      () => E.wait(0.8),
      ['kett', 'Yesterday. In the Office, with the Company fella. The one with the glasses.', { to: 'jody', shot: 'close' }],
      ['kett', 'Came out with a paper. Folded it real small and put it in his hat.', { to: 'jody', shot: 'close' }],
      ['jody', 'Okay.', { to: 'kett', shot: 'ots', dur: 1.4 }],
    ]);
    S.flags.sawKett7 = true;
    const ally = (S.flags.kettTip && S.honor >= 0) || S.honor >= 4;
    if (ally) {
      await scene([
        ['kett', 'Where are you headed?', { to: 'jody', shot: 'close' }],
        ['jody', 'River Bend.', { to: 'kett', shot: 'ots' }],
        ['kett', 'Okay.', { to: 'jody', shot: 'close', dur: 1.2 }],
        ['kett', 'Nell. Go with Ma to the chapel, and you stay there. Ruth\'s got the cellar.', { to: 'nell', shot: 'close' }],
        ['nell', 'Where are you going?', { to: 'kett', shot: 'close' }],
        ['kett', 'With Marsh for a bit.', { to: 'nell', shot: 'close' }],
        ['ma', 'Amos. You\'re sixty.', { to: 'kett', shot: 'close' }],
        ['kett', 'I know how old I am, Delia.', { to: 'ma', shot: 'close' }],
      ]);
      S.flags.kettAlly = true; S.honor += 1;
    } else {
      await scene([
        ['kett', 'We\'re gonna sit tight. They want the town empty, they can come in here and say so.', { to: 'jody', shot: 'close' }],
        ['jody', 'They will.', { to: 'kett', shot: 'ots' }],
        ['kett', 'Yeah. Probably.', { to: 'jody', shot: 'close' }],
        ['ma', 'Go on, Marsh. Whatever you\'re doing, go do it.', { to: 'jody', shot: 'close' }],
      ]);
      S.flags.kettAlly = false;
    }
    await C.fade(1, 0.8);
    hideAll('ma', 'nell'); marchOut(false);
    dime.root.visible = true; dime.setPos(sh.x + 4, sh.z + out * 7, -Math.PI / 2); stand(P.a, sh.x + 2.6, sh.z + out * 6.2, dime.pos);
    if (withTeo()) { stand(teo, sh.x + 4.6, sh.z + out * 9, P.a.pos); }
    if (kettAlly()) { hs.bess.root.visible = true; hs.bess.setPos(sh.x - 3, sh.z + out * 7.5, -Math.PI / 2); stand(kett, sh.x - 1.6, sh.z + out * 6, P.a.pos); kett.hold('Revolver_3'); }
    else hideAll('kett');
    await C.fade(0, 0.8);
    await cutOut();
  },

  // ---------------- River Bend ----------------
  async camp(first) {
    await cutIn(); await C.fade(1, 0.5);
    stopClock(); SKY.tod = 18.9; clock(19.6, 500); lowgateBurning(false); SMOKE.on = true; AU.setMood('ride'); E.fireMul = 0.6;
    dime.root.visible = true; dime.setPos(LG.x1 + 14, LG.z - 4, Math.PI / 2); mountP();
    if (kettAlly()) { const k = CAST.kett; k.root.visible = true; k.hold(null); hs.bess.root.visible = true; hs.bess.setPos(LG.x1 + 10, LG.z, Math.PI / 2); party(k, hs.bess, { side: -1 }); k.setPos(LG.x1 + 11, LG.z - 2); }
    await C.fade(0, 0.8); await cutOut();
    C.hint('River Bend is east, down by the water.', 5);
    // the crew's camp, half packed
    const W = SPOTS.c2Wagon, pr = CAST.pruitt, het = CAST.hettie, lou = CAST.lou, cal = CAST.cal;
    stand(pr, W.x + 2.2, W.z + 1.6, V3(W.x, 0, W.z)); pr.hold(null);
    stand(lou, W.x - 1.2, W.z + 2.4, W, 'Fixing_Kneeling');
    stand(het, SPOTS.c2Fire.x + 2.2, SPOTS.c2Fire.z + 1.4, SPOTS.c2Fire);
    seat(cal, SPOTS.c2Fire.x - 1.6, SPOTS.c2Fire.z - 0.6, 0.9);
    const hitch = SPOTS.c2Hitch; [hs.ash, hs.penny, hs.moth].forEach((h, i) => { h.root.visible = true; h.setPos(hitch.x + 1, hitch.z - 4 + i * 3, 1.7); });
    if (withTeo()) chatter([['teo', 'Are they still there?'], ['jody', 'We\'ll see.']]);
    await goal(V3(C2.x - 30, 0, C2.z), 12, 'Ride to River Bend');
    unparty();
    await cutIn();
    if (P.mounted) { P.mounted.speed = 0; }
    await C.fade(1, 0.4);
    if (P.mounted) P.dismount(); dime.carry(null);
    dime.setPos(C2.x - 24, C2.z + 3, Math.PI / 2); stand(P.a, C2.x - 18, C2.z + 2, het.pos);
    if (withTeo()) stand(teo, C2.x - 20, C2.z + 4, het.pos);
    if (kettAlly()) { hs.bess.setPos(C2.x - 26, C2.z - 2, Math.PI / 2); stand(CAST.kett, C2.x - 21, C2.z - 1.2, het.pos); }
    stand(het, C2.x - 12, C2.z + 1.6, P.a.pos);
    await C.fade(0, 0.5);
    C.shot({ from: V3(C2.x - 14, H(C2.x - 14, C2.z) + 1.7, C2.z + 6), look: () => het.headPos(), dur: 5, fov: 38 });
    walkTo(het, C2.x - 16.4, C2.z + 2, { speed: 3.6, run: true, face: P.a });
    await E.wait(1.6);
    await scene([
      ['hettie', 'Jody! Oh my God. Where did you— where were you?', { to: 'jody', shot: 'close' }],
      ['jody', 'Outside.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'Outside what?', { to: 'jody', shot: 'close' }],
    ]);
    // Pruitt comes over, all smiles
    stand(pr, C2.x - 9, C2.z - 0.5, P.a.pos);
    C.shot({ from: V3(C2.x - 15, H(C2.x, C2.z) + 1.6, C2.z - 3), look: () => pr.headPos(), dur: 5, fov: 36 });
    await walkTo(pr, C2.x - 14.6, C2.z + 0.4, { speed: 1.4, face: P.a });
    await scene([
      ['pruitt', 'Marsh. Hey. Look at that. Look who it is.', { to: 'jody', shot: 'close' }],
      ['pruitt', 'We thought you went in the Rows. Hettie cried. Don\'t tell her I said.', { to: 'jody', shot: 'close' }],
      ['hettie', 'I did not.', { to: 'pruitt', shot: 'close', dur: 1.3 }],
      ...(withTeo() ? [['pruitt', 'And the boy. Hey, Teo. Hey, buddy.', { to: 'teo', shot: 'close' }], ['teo', 'Hi.', { to: 'pruitt', shot: 'close', dur: 1.2 }]]
        : [['pruitt', 'Where\'s the boy?', { to: 'jody', shot: 'close' }], ['jody', 'Safe.', { to: 'pruitt', shot: 'ots', dur: 1.3 }], ['pruitt', 'Safe. Okay. Good.', { to: 'jody', shot: 'close', dur: 1.6 }]]),
      ...(kettAlly() ? [['pruitt', 'Sheriff.', { to: 'kett', shot: 'close' }], ['kett', 'Pruitt.', { to: 'pruitt', shot: 'close', dur: 1.2 }]] : []),
      ['pruitt', 'Get something to eat. Then come find me, okay? Big day tomorrow.', { to: 'jody', shot: 'close' }],
    ]);
    walkTo(pr, W.x + 2.2, W.z + 1.6, { speed: 1.2 }).then(() => { pr.faceNow(W); });
    walkTo(het, SPOTS.c2Fire.x + 2.2, SPOTS.c2Fire.z + 1.4, { speed: 1.2 });
    if (withTeo()) walkTo(teo, SPOTS.c2Fire.x + 0.8, SPOTS.c2Fire.z + 2.6, { speed: 1.2 }).then(() => seat(teo, teo.pos.x, teo.pos.z, -2.6));
    await cutOut();
    // talk to whoever before Pruitt
    let talked = 0;
    P.addInteract({ pos: het.pos, r: 2.6, label: 'Talk to Hettie', once: true, fn: () => aside(async () => { talked++; await talk(het, [
      ['hettie', 'He\'s been weird since you left. Weirder. Nice to everybody.'],
      ['jody', 'Nice how?'],
      ['hettie', 'He gave Lou his good blanket. Like, gave it. Abel doesn\'t do that.'],
      ...(S.flags.mercyAlive === false ? [['hettie', 'I keep setting a plate for her. Isn\'t that stupid?'], ['jody', 'No.']] : []),
    ]); }) });
    P.addInteract({ pos: cal.pos, r: 2.6, label: 'Talk to Cal', once: true, fn: () => aside(async () => { talked++; await talk(cal, calStays() ? [
      ['cal', 'Marsh. They said you were dead. I said no way. I did, I said that.'],
      ['jody', 'How\'s the arm?'],
      ['cal', 'Hurts. Hettie says it\'s fine, it\'s just hurting. I don\'t know what that means.'],
      ['cal', 'Abel says we\'re going up. Is that true?'],
      ['jody', 'Don\'t know yet.'],
    ] : [
      ['cal', 'Oh. Hey.'],
      ['jody', 'How\'s the arm?'],
      ['cal', 'Fine. It\'s fine.'],
      ['cal', 'Abel says we\'re going up tomorrow. With papers. So.'],
    ]); }) });
    P.addInteract({ pos: lou.pos, r: 2.6, label: 'Talk to Lou', once: true, fn: () => aside(async () => { talked++; await talk(lou, [
      ['lou', 'Abel says it\'s the lift tomorrow. Up and out. Papers and everything.'],
      ['jody', 'He say how?'],
      ['lou', 'He said don\'t worry about how. So I\'m not.'],
      ['lou', 'I\'m sixty-one, Marsh. I\'d like to see a doctor that isn\'t Hettie.'],
    ]); }) });
    C.obj('Talk to Pruitt');
    await new Promise(res => P.addInteract({ pos: V3(W.x + 2.2, 0, W.z + 1.6), r: 2.8, label: 'Talk to Pruitt', once: true, fn: res }));
    P.clearInteracts(); C.obj(null);
    S.flags.campTalks = talked;
  },

  // ---------------- what he did ----------------
  async truth(first) {
    const W = SPOTS.c2Wagon, pr = CAST.pruitt, het = CAST.hettie, lou = CAST.lou, cal = CAST.cal;
    await cutIn(); await C.fade(1, 0.4);
    stopClock(); SKY.tod = 19.6; AU.setMood('none'); E.fireMul = 0.6;
    if (P.mounted) P.dismount(); dime.carry(null);
    { const hitch = SPOTS.c2Hitch; [hs.ash, hs.penny, hs.moth].forEach((h, i) => { h.root.visible = true; h.setPos(hitch.x + 1, hitch.z - 4 + i * 3, 1.7); }); dime.root.visible = true; dime.setPos(C2.x - 24, C2.z + 3, Math.PI / 2); }
    // everybody round the wagon
    stand(pr, W.x + 2, W.z + 2, V3(W.x + 2, 0, W.z + 6)); pr.hold(null);
    stand(P.a, W.x + 2.2, W.z + 4.5, pr.pos);
    stand(het, W.x - 0.6, W.z + 5.0, pr.pos); stand(lou, W.x + 4.8, W.z + 3.6, pr.pos); stand(cal, W.x + 4.4, W.z + 6.4, pr.pos);
    if (withTeo()) stand(teo, W.x + 0.8, W.z + 7.4, pr.pos);
    if (kettAlly()) stand(CAST.kett, W.x - 1.6, W.z + 7.6, pr.pos);
    C.shot({ from: V3(W.x + 8, H(W.x, W.z) + 2.2, W.z + 9), look: V3(W.x + 2, H(W.x, W.z) + 1.2, W.z + 4), dur: 8, fov: 42 });
    await C.fade(0, 0.8); await E.wait(1.2);
    await scene([
      ['pruitt', 'There she is. So. Tomorrow.', { to: 'jody', shot: 'close' }],
      ['jody', 'You were in the Office yesterday.', { to: 'pruitt', shot: 'ots' }],
      () => E.wait(0.8),
      ['pruitt', 'I was. Yeah. I went to get us out.', { to: 'jody', shot: 'close' }],
      ['jody', 'You\'ve been out.', { to: 'pruitt', shot: 'ots' }],
      () => E.wait(1.2),
      ['pruitt', 'Okay.', { to: 'jody', shot: 'close', dur: 1.4 }],
      ...(S.flags.payments ? [['jody', 'They pay somebody in here. Every month. Nine years.', { to: 'pruitt', shot: 'ots' }]] : []),
      ['hettie', 'Abel?', { to: 'pruitt', shot: 'close', dur: 1.3 }],
      ['pruitt', 'I found the door. Nine years ago. Same door, probably.', { to: 'hettie', shot: 'close' }],
      ['pruitt', 'I walked out. I got about a mile. There was a car waiting, and a fella in it with my file.', { to: 'hettie', shot: 'close' }],
      ['cal', 'What was in it?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Doesn\'t matter, Cal.', { to: 'cal', shot: 'close' }],
      ['jody', 'And you came back.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'They asked me to. Keep everybody calm. Tell them who\'s planning what. And they\'d look after us.', { to: 'jody', shot: 'close' }],
      ...(S.flags.workshopSaved === false ? [['hettie', 'Look after us. They burned my shop, Abel.', { to: 'pruitt', shot: 'close' }]] : [['hettie', 'Look after us.', { to: 'pruitt', shot: 'close', dur: 1.5 }]]),
      ['pruitt', 'I didn\'t know about all of it. I didn\'t.', { to: 'hettie', shot: 'close' }],
    ]);
    if (S.flags.mercyAlive === false) {
      await scene([
        ['jody', 'Mercy.', { to: 'pruitt', shot: 'ots', dur: 1.4 }],
        () => E.wait(1.2),
        ['jody', 'You knew it wasn\'t her.', { to: 'pruitt', shot: 'ots' }],
        ['pruitt', 'Yeah.', { to: 'jody', shot: 'close', cam: { dist: 1.5 }, dur: 1.6 }],
        () => E.wait(1.4),
      ]);
    }
    // the deal
    await scene([
      ['pruitt', 'Listen. Listen to me, all of you. It\'s done in here. They\'re closing it. You saw the town.', { to: 'hettie', shot: 'two' }],
      ['pruitt', 'They want the boy. That\'s all. They want Teo back, and everybody standing here goes up the lift tomorrow with papers. Real ones.', { to: 'jody', shot: 'close' }],
      ['lou', 'Real ones?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Real ones, Lou.', { to: 'lou', shot: 'close' }],
      ['jody', 'And Teo?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'They\'ll look after him. He\'s a kid, Marsh. Nobody\'s gonna hurt a kid.', { to: 'jody', shot: 'close' }],
      ['jody', 'They wiped him and put him in a crate.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Yeah. Well.', { to: 'jody', shot: 'close', dur: 1.6 }],
    ]);
    if (!withTeo()) {
      await scene([
        ['pruitt', 'So where is he.', { to: 'jody', shot: 'close' }],
        ['jody', 'Outside. With somebody.', { to: 'pruitt', shot: 'ots' }],
        () => E.wait(1.4),
        ['pruitt', 'Outside.', { to: 'jody', shot: 'close', cam: { dist: 1.5 }, dur: 1.4 }],
        ['pruitt', 'Then I\'ve got nothing to give them, Marsh. You get that? You just— okay.', { to: 'jody', shot: 'close' }],
      ]);
    }
    // he turns, quiet and polite, and then not
    await scene([
      ['pruitt', 'You want to talk about who did what? Okay. Let\'s do that.', { to: 'jody', shot: 'close' }],
      ['pruitt', 'Ask her. Go on, Hettie. Ask her who\'s been telling them where we\'d be. Twelve years.', { to: 'hettie', shot: 'close' }],
      ['hettie', 'What?', { to: 'pruitt', shot: 'close', dur: 1.2 }],
      ['pruitt', 'The thing in her neck, the slow-time thing. It\'s theirs. It\'s a camera, Hettie. Every time they knew where we\'d be, that was her. That wasn\'t me.', { to: 'hettie', shot: 'close' }],
      () => E.wait(0.6),
      ['hettie', 'Jody?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah. I didn\'t know.', { to: 'hettie', shot: 'ots' }],
      () => E.wait(1.6),
      ['pruitt', 'Lou. Cal. We go at first light. Get the horses.', { to: 'lou', shot: 'close' }],
      ['lou', 'Hettie. I\'m sorry. I\'m sixty-one.', { to: 'hettie', shot: 'close' }],
    ]);
    const stays = calStays(); S.flags.calStayed = stays;
    if (stays) await scene([
      ['cal', 'No. I\'m— no. I\'m staying with Marsh.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Cal.', { to: 'cal', shot: 'close', dur: 1.2 }],
      ['cal', 'She came and got me. In the Rows, when I got stuck. You\'d gone on ahead, Abel.', { to: 'pruitt', shot: 'close' }],
    ]);
    else await scene([
      ['cal', 'Sorry, Marsh.', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'cal', shot: 'ots', dur: 1.3 }],
    ]);
    await scene([['hettie', 'I\'m not going anywhere with you, Abel.', { to: 'pruitt', shot: 'close' }]]);
    // Mercy, if she's alive, has been watching the smoke too
    if (mercyBack()) {
      const m = CAST.mercy, h = hs.pecos;
      h.root.visible = true; h.setPos(W.x - 40, W.z + 18, Math.PI / 2 + 0.3); m.root.visible = true; m.hold('SniperRifle_1'); h.mount(m);
      C.shot({ from: V3(W.x - 2, H(W.x, W.z) + 1.6, W.z + 10), look: () => m.headPos(), dur: 10, fov: 34 });
      AU.hoof(1, 20);
      await rideRoute(h, [[W.x - 22, W.z + 12], [W.x - 9, W.z + 9]], { speed: 5, reach: 3 });
      h.dismount(); const r = V3(-Math.cos(h.yaw), 0, Math.sin(h.yaw)); m.setPos(h.pos.x - r.x * 1.1, h.pos.z - r.z * 1.1); m.play('Pistol_Idle_Loop', { fade: 0.2 }); m.faceNow(pr.pos);
      await walkTo(m, W.x - 3.4, W.z + 6.6, { speed: 1.2, face: pr });
      m.play('Pistol_Aim_Neutral', { fade: 0.2 });
      await scene([
        ['pruitt', 'Merce.', { to: 'mercy', shot: 'close', dur: 1.4 }],
        ['mercy', 'Hi, Abel.', { to: 'pruitt', shot: 'close' }],
        ['mercy', 'Marsh.', { to: 'jody', shot: 'close' }],
        ['jody', 'Hey.', { to: 'mercy', shot: 'ots' }],
        ['mercy', 'Saw the smoke.', { to: 'jody', shot: 'close' }],
      ]);
      S.flags.mercyBack = true;
    }
    if (kettAlly()) await scene([['kett', 'Pruitt. Just get on your horse.', { to: 'pruitt', shot: 'close' }]]);
    await scene([
      ['pruitt', 'Lift\'s at first light, Marsh. Bring him, or don\'t. They\'ll come and get him either way.', { to: 'jody', shot: 'close' }],
    ]);
    // he goes, and whoever's with him
    const go = [[pr, hs.ash], [lou, hs.moth]]; if (!stays) go.push([cal, hs.penny]);
    C.shot({ from: V3(W.x - 6, H(W.x, W.z) + 2.4, W.z + 12), look: V3(SPOTS.c2Hitch.x, H(W.x, W.z) + 1.2, SPOTS.c2Hitch.z), dur: 14, fov: 40 });
    await Promise.all(go.map(([a, h]) => walkTo(a, h.pos.x - 1.2, h.pos.z, { speed: 1.4 })));
    go.forEach(([a, h]) => { h.mount(a); a.setYaw(h.yaw); });
    const dest = V3(C2.x + 220, 0, MAP.river(C2.x + 220) + 40);
    go.forEach(([a, h], i) => rideRoute(h, [[C2.x + 40, C2.z - 6 + i * 3], [dest.x, dest.z + i * 4]], { speed: 7 }));
    await E.wait(5.5);
    C.close(P.a, { dist: 2.2, at: V3(C2.x + 40, 0, C2.z) }); await E.wait(2.6);
    await C.fade(1, 1.2);
    go.forEach(([a, h]) => { park(h); a.root.visible = false; a.hold(null); });
    S.flags.pruittGone = true; S.flags.split7 = true;
  },

  // ---------------- the walkers come for the camp ----------------
  async night(first) {
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 22.4; E.fireMul = 0.8; AU.setMood('none');
    hideAll('pruitt', 'lou'); if (!calStays()) hideAll('cal');
    const het = CAST.hettie, cal = CAST.cal, F = SPOTS.c2Fire;
    // whoever's left, by the fire
    seat(het, F.x + 1.4, F.z + 1.2, -2.4); seat(P.a, F.x - 1.4, F.z + 1.0, 2.2);
    if (calStays()) { seat(cal, F.x + 1.6, F.z - 1.2, -0.8); hs.penny.root.visible = true; hs.penny.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z, 1.7); }
    if (withTeo()) seat(teo, F.x - 0.2, F.z + 1.9, 3.1);
    if (mercyBack()) { stand(CAST.mercy, F.x - 3.6, F.z - 1, F); CAST.mercy.hold('SniperRifle_1'); hs.pecos.root.visible = true; hs.pecos.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z + 3, 1.7); }
    if (kettAlly()) { stand(CAST.kett, F.x + 3.6, F.z + 0.2, F); hs.bess.root.visible = true; hs.bess.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z - 3, 1.7); }
    hs.moth.root.visible = true; hs.moth.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z + 6, 1.7); // Lou left Hettie the dun
    dime.root.visible = true; dime.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z - 6, 1.7);
    C.shot({ from: V3(F.x - 4, H(F.x, F.z) + 1.3, F.z + 4.6), look: V3(F.x, H(F.x, F.z) + 0.7, F.z + 0.4), dur: 9, fov: 40 });
    await C.fade(0, 2); await E.wait(2.5);
    await scene([
      ['hettie', 'Does it hurt? The thing.', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'I looked at it. Two, three times. I thought it was junk somebody put in you.', { to: 'jody', shot: 'close' }],
      ...(calStays() ? [['cal', 'Can they hear us? Right now?', { to: 'jody', shot: 'close' }], ['jody', 'Maybe. I don\'t know.', { to: 'cal', shot: 'ots' }], ['cal', 'Okay. Hi, I guess.', { to: 'jody', shot: 'close' }]] : []),
      () => E.wait(1),
    ]);
    // lights on the hill: the walkers
    AU.siren(0.6);
    const ws = [[-190, 60], [-170, 180], [-210, 120]].map(([x, z]) => { const s = walker(x, z, Math.PI / 2, true); s.target = V3(C2.x, 0, C2.z); s.walkSpeed = 2.2; return s; });
    C.shot({ from: V3(F.x + 2, H(F.x, F.z) + 1.6, F.z + 2), look: V3(-150, H(-150, 120) + 8, 120), dur: 6, fov: 40 });
    await E.wait(3.4);
    await scene([
      ...(mercyBack() ? [['mercy', 'Marsh. West. Three of them.', { to: 'jody', shot: 'close' }]] : [['hettie', 'Jody. What is that? On the hill.', { to: 'jody', shot: 'close' }]]),
      ['jody', 'Get on a horse. Everybody.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'Where are we going?', { to: 'jody', shot: 'close' }],
      ['jody', 'The old camp. The canyon.', { to: 'hettie', shot: 'ots' }],
    ]);
    // everybody up
    [het, P.a, cal, teo].forEach(a => { if (a && a.root.visible) { a.play('Idle_Loop', { fade: 0.2 }); a.root.position.y = H(a.pos.x, a.pos.z); } });
    await C.fade(1, 0.5);
    mountP(); dime.setPos(F.x - 6, F.z + 2, Math.PI / 2);
    het.root.visible = true; hs.moth.setPos(F.x - 8, F.z - 2, Math.PI / 2); party(het, hs.moth, { side: -1, back: 3 }); het.setPos(F.x - 7, F.z - 3);
    if (calStays()) { hs.penny.setPos(F.x - 10, F.z + 5, Math.PI / 2); party(cal, hs.penny, { side: 1, back: 5 }); cal.setPos(F.x - 9, F.z + 6); }
    if (mercyBack()) { hs.pecos.setPos(F.x - 4, F.z + 6, Math.PI / 2); party(CAST.mercy, hs.pecos, { side: 1, back: 2 }); CAST.mercy.setPos(F.x - 3, F.z + 7); }
    if (kettAlly()) { hs.bess.setPos(F.x - 4, F.z - 5, Math.PI / 2); party(CAST.kett, hs.bess, { side: -1, back: 5.5 }); CAST.kett.setPos(F.x - 3, F.z - 6); }
    await C.fade(0, 0.5); await cutOut();
    AU.setMood('tension'); C.hint('Keep out of their lights. The canyon\'s east, past the ford.', 7);
    const watch = sweepWatch(ws, { chaseSpeed: 7.6 });
    await goal(V3(MAP.ford.x, 0, MAP.river(MAP.ford.x)), 16, 'Get across the ford');
    if (withTeo()) chatter([['teo', 'Are they behind us?'], ['jody', 'Don\'t look.']]);
    await goal(CANYON, 14, 'Get into the canyon');
    watch.stop(); ws.forEach(s => { s.chase = false; s.target = V3(C2.x, 0, C2.z); });
    setTimeout(() => ws.forEach(s => s.dispose()), 15000);
    AU.setMood('none');
  },

  // ---------------- the old camp ----------------
  async hettie(first) {
    await cutIn(); await C.fade(1, 0.8);
    unparty(); stopClock(); SKY.tod = 1.2; E.fireMul = 0.7; AU.setMood('none');
    for (const h of [hs.moth, hs.penny, hs.pecos, hs.bess]) park(h);
    if (P.mounted) P.dismount(); dime.carry(null);
    const het = CAST.hettie, F = SPOTS.campFire, c = MAP.camp;
    dime.setPos(c.x - 18, c.z - 6, 1.4);
    seat(het, F.x + 1.4, F.z + 1.0, -2.2); seat(P.a, F.x - 1.2, F.z + 0.6, 2.0);
    if (calStays()) { seat(CAST.cal, F.x + 2.6, F.z - 2.2, -0.6); }
    if (mercyBack()) { seat(CAST.mercy, F.x - 2.8, F.z - 1.6, 1.0); CAST.mercy.hold(null); }
    if (kettAlly()) { stand(CAST.kett, F.x + 6, F.z + 5, V3(c.x, 0, c.z + 60)); }
    if (withTeo()) seat(teo, F.x - 0.6, F.z + 2.2, 2.9);
    C.card('', 'Breaker Canyon', '', 2.2);
    C.shot({ from: V3(F.x + 5, H(F.x, F.z) + 2.2, F.z + 6), look: V3(F.x, H(F.x, F.z) + 0.6, F.z), dur: 10, fov: 40 });
    await C.fade(0, 2.2); await E.wait(2.8);
    // Teo talks into Rhodes's recorder
    if (withTeo() && S.flags.recorder) {
      AU.beep(true);
      await scene([
        ['teo', 'Is it on?', { to: 'jody', shot: 'close' }],
        ['jody', 'Red light. Yeah.', { to: 'teo', shot: 'ots' }],
        ['teo', 'Okay. Um. My name\'s Teo. Teo Ferrer. I\'m thirteen. I think I\'m thirteen.', { to: null, shot: (a) => C.close(a, { at: V3(F.x, 0, F.z), dist: 1.6 }) }],
        ['teo', 'My mom\'s name is Ana. She worked at Halvorsen-Teague. In the big building with the sign.', { to: null, shot: 'keep' }],
        ['teo', 'There was a room with no windows. A man kept asking me what she gave me. And I said nothing, because she didn\'t give me anything.', { to: null, shot: 'keep' }],
        ['teo', 'And then I was in the box.', { to: null, shot: 'keep' }],
        () => E.wait(1.2),
        ['teo', 'Is that enough?', { to: 'jody', shot: 'close' }],
        ['jody', 'Keep going. Anything you remember.', { to: 'teo', shot: 'ots' }],
      ]);
      S.flags.teoRecorded = true;
      C.shot({ from: V3(F.x + 5, H(F.x, F.z) + 2.2, F.z + 6), look: V3(F.x, H(F.x, F.z) + 0.6, F.z), dur: 6, fov: 40 }); await E.wait(2.4);
    }
    // Hettie and the implant
    het.play('Idle_Loop', { fade: 0.3 }); het.root.position.y = H(het.pos.x, het.pos.z);
    C.shot({ from: V3(F.x - 3, H(F.x, F.z) + 1.4, F.z - 2.4), look: () => het.headPos(), dur: 5, fov: 36 });
    await walkTo(het, P.a.pos.x + 0.5, P.a.pos.z - 0.7, { speed: 1, face: P.a });
    het.play('Fixing_Kneeling', { fade: 0.3 });
    await scene([
      ['hettie', 'Let me see your neck.', { to: 'jody', shot: 'close' }],
      () => E.wait(1.4),
      ['hettie', 'Huh. That\'s not scavenged. That\'s new. Like out of the box new.', { to: 'jody', shot: 'close' }],
      ['jody', 'Can you get it out?', { to: 'hettie', shot: 'close' }],
      ['hettie', 'I can get it out. I don\'t know what it does to you after.', { to: 'jody', shot: 'close' }],
      ['hettie', 'And the slow thing. The aiming. That\'s this. That goes too.', { to: 'jody', shot: 'close' }],
      ['jody', 'Okay.', { to: 'hettie', shot: 'close', dur: 1.4 }],
      ['hettie', 'You want to sleep on it?', { to: 'jody', shot: 'close' }],
    ]);
    C.close(P.a, { at: het, dist: 1.4, fov: 32 });
    const k = await C.choice('', ['Take it out', 'Leave it in']);
    if (k === 0) {
      S.flags.implantOut = true; S.flags.implantKept = false;
      await scene([
        ['jody', 'Take it out.', { to: 'hettie', shot: 'keep' }],
        ['hettie', 'Okay. Bite on this. I mean it, bite on it.', { to: 'jody', shot: 'close' }],
      ]);
      C.shot({ from: V3(P.a.pos.x + 2.2, H(F.x, F.z) + 1.0, P.a.pos.z + 1.4), look: P.a.headPos(), dur: 6, fov: 34 });
      await E.wait(1.2);
      // the watermark loses its signal, then the screen goes
      DLM.text = 'H-T · OBS-04 · SIGNAL LOST'; DLM.alpha = 0.55; P.dl.on = true; AU.deadline(true);
      await E.wait(1.4); E.shake = 0.5; AU.hit(1);
      await C.fade(1, 0.15); P.dl.on = false; AU.deadline(false); DLM.text = '';
      await E.wait(2.5);
      P.dl.unlocked = false; P.dl.meter = 0;
      await C.fade(0, 2);
      await scene([
        ['hettie', 'There. Done. Done.', { to: 'jody', shot: 'close' }],
        ['hettie', 'It\'s just a bit of wire, look. That\'s it. That\'s all it is.', { to: 'jody', shot: 'close' }],
        ['jody', 'Huh.', { to: 'hettie', shot: 'close', dur: 1.6 }],
        ...(mercyBack() ? [['mercy', 'How do you feel?', { to: 'jody', shot: 'close' }], ['jody', 'Neck hurts.', { to: 'mercy', shot: 'ots' }]] : []),
      ]);
      S.honor += 1;
    } else {
      S.flags.implantOut = false; S.flags.implantKept = true;
      await scene([
        ['jody', 'Not yet.', { to: 'hettie', shot: 'keep' }],
        ['hettie', 'Okay. Your neck.', { to: 'jody', shot: 'close' }],
        () => E.wait(1.2),
        ['hettie', 'They can see us, though. Right now. Here.', { to: 'jody', shot: 'close' }],
        ['jody', 'I know.', { to: 'hettie', shot: 'close', dur: 1.4 }],
      ]);
    }
    het.play('Sitting_Idle_Loop', { fade: 0.4 });
    C.shot({ from: V3(F.x + 7, H(F.x, F.z) + 3, F.z + 8), look: V3(F.x, H(F.x, F.z) + 0.5, F.z), dur: 10, fov: 40 });
    await E.wait(4);
    await C.fade(1, 2.6);
    await C.card('', 'END OF CHAPTER VII', '', 4);
    C.letterbox(false);
  },
};
