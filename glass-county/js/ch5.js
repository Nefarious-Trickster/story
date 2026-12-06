// CHAPTER V: THE RAT
// Back at River Bend. Pruitt goes quiet and polite, finds Company money in Mercy's bedroll, and gives the crew until Sunday.
// The player has one day to find out who put it there. What they bring to the river decides what happens to Mercy.
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, rideAlong, rideRoute, scene, chatter, cutIn, cutOut, waitNear, goal, marker } from './sx.js';
import { MAP, height, addBox, COLLIDERS } from './world.js';
import { SPOTS, CAMP2, fire } from './places.js';
import { prop } from './assets.js';
import { Gunman, Shepherd, fx } from './combat.js';
import { HORSES } from './horse.js';
import { BIKES } from './vehicles.js';
import { HERD } from './wildlife.js';
import { TICKERS } from './machines.js';
import { TOWN } from './lowgate.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { notebook, logo } from './paper.js';

const CPS = ['morning', 'water', 'fire', 'nightm', 'look', 'river', 'alone'];
let S, P, dime, mercy, mHorse, crew = {};
const C2 = MAP.camp2;
const BANK = V3(-30, 0, 115); // the near bank below camp
const SUNDAY = V3(-6, 0, MAP.river(-6) + 14); // where Pruitt holds his meeting, a little way downstream
const WRECK = V3(-330, 0, 560); // the Company hauler that went over, out past the old pump
let clockF = null;
function clock(to, dur) { if (clockF) E.remove(clockF); const a = SKY.tod; const rate = (to - a) / dur; clockF = E.add(dt => { SKY.tod += rate * dt; if ((rate > 0 && SKY.tod >= to) || (rate < 0 && SKY.tod <= to)) { SKY.tod = to; E.remove(clockF); clockF = null; } }); }
function stopClock() { if (clockF) { E.remove(clockF); clockF = null; } }
async function aside(fn) { const saved = [...P.interacts]; P.clearInteracts(); try { await fn(); } finally { P.clearInteracts(); P.interacts.push(...saved); } }

export default async function chapter5(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp5 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp5', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp5: 0 });
}

async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

// ---------- setup ----------
function setup() {
  mercy = CAST.mercy || npc('mercy', LOOK.mercy, 0, 0); mercy.root.visible = true; mercy.hold(null);
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'teo']) { if (!CAST[k]) npc(k, LOOK[k], 0, 0); CAST[k].root.visible = true; CAST[k].hold(null); }
  for (const k of ['ezra', 'gil', 'kett', 'ma']) if (CAST[k]) CAST[k].root.visible = false;
  const find = (n, o) => [...HORSES].find(h => h.name === n) || horse(o, 0, 0);
  mHorse = find('Pecos', { name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 });
  crew.pH = find('Ash', { name: 'Ash', coat: 'black', blanket: 0x2a2a3a });
  crew.cH = find('Penny', { name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a });
  crew.eH = find('Moth', { name: 'Moth', coat: 'dun', blanket: 0x4a5a3a });
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); if (h.name === 'horse' && h !== dime) { h.root.visible = false; h.setPos(MAP.camp.x - 60, MAP.camp.z - 60); } }
  BIKES.forEach(b => b.dispose && b.dispose()); [...HERD].forEach(s => s.dispose()); [...TICKERS].forEach(t => t.dispose());
  for (const e of [...G.enemies]) { if (e instanceof Shepherd || e.dispose) e.dispose(); } G.enemies.clear();
  CAMP2.g.visible = true; E.fireMul = 0.5;
  G.cover.length = 0;
  hitchAll(); buildWreck();
  P.canShoot = true; P.draw(false);
}
function hitchAll() { [dime, mHorse, crew.pH, crew.cH, crew.eH].forEach((h, i) => { if (h.rider) h.dismount(); h.carry && h.carry(null); h.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z - 6 + i * 3, 1.7); }); }
function seat(a, x, z, yaw) { a.setPos(x, z, yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = height(x, z) - 0.02; a.walking = false; }
function seatLog(a, s, back = 0.32) { const b = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)); seat(a, s.x - b.x * back, s.z - b.z * back, s.yaw); }
function stand(a, x, z, look, anim = 'Idle_Loop') { a.setPos(x, z); if (look) a.faceNow(look); a.play(anim, { fade: 0.1 }); a.walking = false; a.root.visible = true; }
function standUp(a) { a.play('Idle_Loop', { fade: 0.3 }); a.root.position.y = height(a.pos.x, a.pos.z); }
async function talk(a, lines) {
  await cutIn();
  const seated = /Sitting|Fixing|LayTo/.test(a.layers?.L?.name || ''); if (!seated) a.play('Idle_Loop', { fade: 0.25 });
  a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  const key = Object.keys(CAST).find(k => CAST[k] === a && k !== 'jody');
  await scene(lines.map(l => typeof l === 'function' ? l : [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
// face to face: put Jody a couple of metres in front of someone before a talk, so the shots have room
function squareUp(a, d = 1.9) { const f = a.forward(); P.a.setPos(a.pos.x + f.x * d, a.pos.z + f.z * d); P.a.faceNow(a.pos); }
function calTent() { const t = SPOTS.c2Tents[1]; return V3(t.x + 1.0, 0, t.z + 3.4); } // in the open, just past the tent's mouth
function layCal() { const cal = CAST.cal, p = calTent(); cal.setPos(p.x, p.z, 0.4); cal.play('LayToIdle', { loop: false, fade: 0, speed: 0 }); cal.root.position.y = height(p.x, p.z); cal.root.visible = true; }
function dayPositions() {
  const c = C2, pr = CAST.pruitt, teo = CAST.teo, het = CAST.hettie, lou = CAST.lou; const p = calTent();
  layCal();
  stand(het, p.x + 0.9, p.z + 0.4, CAST.cal.pos, 'Fixing_Kneeling');
  seatLog(pr, SPOTS.c2Seats[0]);
  stand(lou, c.x + 1.8, c.z - 1.6, V3(c.x, 0, c.z), 'Fixing_Kneeling');
  seatLog(mercy, SPOTS.c2Seats[2]); seatLog(teo, SPOTS.c2Seats[4]);
}
function mount() { if (!P.mounted) { dime.setPos(P.a.pos.x + 1.2, P.a.pos.z + 1.2, P.a.yaw); P.mount(dime); } }
async function homeAgain() { // ride back into camp and get down at the rail
  await goal(V3(C2.x + 14, 0, C2.z + 2), 14, 'Ride back to camp');
  await cutIn(); await C.fade(1, 0.5);
  if (P.mounted) P.dismount(); dime.carry(null); hitchAll();
  P.a.setPos(SPOTS.c2Hitch.x - 2, SPOTS.c2Hitch.z, -Math.PI / 2); P.a.play('Idle_Loop');
  await C.fade(0, 0.6); await cutOut();
}

// ---------- the wreck: a Company hauler on its side out past the old pump ----------
let WR = null;
function buildWreck() {
  if (WR) return; WR = { g: new THREE.Group(), cover: [] }; const g = WR.g; const w = WRECK; E.scene.add(g);
  const paint = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, metalness: 0.4, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.6, roughness: 0.5 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x6a4a32, metalness: 0.3, roughness: 0.9 });
  const yaw = 0.7, y0 = height(w.x, w.z);
  const body = new THREE.Group(); body.position.set(w.x, y0, w.z); body.rotation.y = yaw; g.add(body);
  // the box, lying on its side
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 7.5), paint); box.position.set(0, 1.4, 0); box.rotation.z = Math.PI / 2 - 0.08; body.add(box);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, 256, 256); logo(ctx, 128, 110, 70, 9);
  ctx.font = 'bold 26px Arial'; ctx.fillStyle = 'rgba(30,30,40,0.85)'; ctx.fillText('HALVORSEN-TEAGUE', 6, 236);
  const lt = new THREE.CanvasTexture(cv); lt.colorSpace = THREE.SRGBColorSpace;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshStandardMaterial({ map: lt, transparent: true, roughness: 0.8 })); decal.position.set(0, 2.83, 0.6); decal.rotation.x = -Math.PI / 2; decal.rotation.z = Math.PI / 2; body.add(decal);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.2), paint); cab.position.set(0.1, 1.2, 4.9); cab.rotation.z = Math.PI / 2 - 0.2; body.add(cab);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 1.0), dark); glass.position.set(0.1, 1.2, 6.02); glass.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.2); body.add(glass);
  for (const [z, s] of [[-2.6, 1], [2.4, 1], [4.8, 1]]) for (const side of [-1, 1]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14), dark); wh.position.set(side > 0 ? 2.75 : 2.75, 0.55 + (side + 1) * 1.1, z); wh.rotation.z = 0; body.add(wh); s;
  }
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, 9), rust); chassis.position.set(2.85, 1.3, 0.6); body.add(chassis);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  addBox(w.x, w.z, 1.6, 4.6, yaw).cam = true;
  // what fell out of it
  const lay = (n, dx, dz, r, s = 1.2) => { const o = prop(n, s); const x = w.x + dx, z = w.z + dz; o.position.set(x, height(x, z), z); o.rotation.y = r; g.add(o); COLLIDERS.push({ x, z, r: 0.6 * s }); return [x, z]; };
  const spots = [lay('old_military_crate', -5, -3, 0.4, 1.4), lay('wooden_crate_01', -6.2, 2, 1.1, 1.3), lay('wooden_crate_01', 4, -6, 2.2, 1.3), lay('old_military_crate', 7, 2.5, 0.9, 1.4), lay('wooden_barrels_01', -2, 8, 0.3, 1.1), lay('metal_jerrycan', 2, 7, 1.6, 1)];
  WR.cover = [...spots.slice(0, 5), [w.x - 2.4, w.z - 1.6], [w.x + 2.2, w.z + 1.8]].map(([x, z]) => ({ x, z, side: 's' }));
  WR.post = V3(w.x - 3.2, 0, w.z + 4.4); // where they've got the piano player sitting, tied
}

// ======================================================================
const SECTIONS = {
  // ---------------- the morning after ----------------
  async morning(first) {
    const pr = CAST.pruitt, het = CAST.hettie, cal = CAST.cal, lou = CAST.lou, teo = CAST.teo; const c = C2;
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 7.8; E.fireMul = 0.35; AU.setMood('none'); stopClock();
    hitchAll(); dayPositions();
    const p = calTent(); P.a.setPos(p.x + 2.4, p.z + 1.6); P.a.faceNow(cal.pos); P.a.play('Idle_Loop'); P.draw(false);
    await C.card('CHAPTER V', 'The Rat', '', 3.2);
    await C.card('', 'The next morning', '', 2.2);
    C.shot({ from: V3(c.x + 16, height(c.x, c.z) + 5, c.z - 18), to: V3(c.x + 10, height(c.x, c.z) + 3.4, c.z - 12), look: V3(c.x - 2, height(c.x, c.z) + 0.8, c.z - 4), dur: 8, fov: 46 });
    await C.fade(0, 2.2); await E.wait(4);
    C.shot({ from: V3(p.x + 2.2, height(p.x, p.z) + 1.3, p.z + 2.6), look: V3(p.x, height(p.x, p.z) + 0.3, p.z), dur: 5, fov: 40 });
    await E.wait(1.6);
    await scene([
      ['hettie', 'He\'s hot. Feel his head. Actually don\'t, he\'s hot.', { to: 'jody', shot: 'close' }],
      ['jody', 'Is he gonna be okay?', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'I don\'t know, Jody. I fix legs. Metal ones.', { to: 'jody', shot: 'close' }],
      ['hettie', 'I need carbolic. For the arm. Doc in Lowgate has some, if he\'s sober, which he won\'t be.', { to: 'jody' }],
      ['jody', 'Okay. I\'ll see.', { to: 'hettie', shot: 'ots' }],
      ['cal', 'Is that Marsh?', { to: 'hettie', shot: 'close', cam: { dist: 1.2 } }],
      ['jody', 'Yeah.', { to: 'cal', shot: 'ots' }],
      ['cal', 'Did we get it? The door?', { to: 'jody', shot: 'close', cam: { dist: 1.2 } }],
      ['jody', 'Sort of.', { to: 'cal' }],
      ['cal', 'Okay. That\'s, uh. Okay.', { to: 'jody', shot: 'close', cam: { dist: 1.2 } }],
    ]);
    await cutOut();
    C.hint('Morning at River Bend. Pruitt\'s at the fire.', 5);
    C.obj('Talk to Pruitt');
    let done = false;
    P.addInteract({ pos: lou.pos, r: 2.4, label: 'Get coffee from Lou', once: true, fn: () => aside(louCoffee) });
    P.addInteract({ pos: mercy.pos, r: 2.4, label: 'Talk to Mercy', once: true, fn: () => aside(mercyMorning) });
    P.addInteract({ pos: teo.pos, r: 2.4, label: 'Talk to Teo', once: true, fn: () => aside(teoMorning) });
    P.addInteract({ pos: dime.pos, r: 2.4, label: 'Check on Dime', once: true, fn: () => aside(checkDime) });
    P.addInteract({ pos: pr.pos, r: 2.4, label: 'Sit with Pruitt', once: true, fn: () => { done = true; } });
    await E.until(() => done);
    P.clearInteracts(); C.obj(null);
    await cutIn();
    seatLog(P.a, SPOTS.c2Seats[1]);
    C.two(pr, P.a, { fov: 40 }); await E.wait(1.2);
    await scene([
      ['pruitt', 'Morning, Marsh. You sleep?', { to: 'jody', shot: 'close' }],
      ['jody', 'Some.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Good. That\'s good.', { to: 'jody', shot: 'close' }],
      ['pruitt', 'Hey, would you— Hettie wants water. For Cal. A lot of it. Would you take the buckets down?', { to: 'jody' }],
      ['jody', 'Sure.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Thank you. I\'d do it, but my back, you know.', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'pruitt', shot: 'ots', dur: 1.2 }],
    ]);
    C.close(pr, { dist: 1.6 }); await E.wait(2.2); // he goes back to the book, and doesn't read it
    standUp(P.a);
  },

  // ---------------- water, and a walk with Pruitt ----------------
  async water(first) {
    const pr = CAST.pruitt; const c = C2;
    if (first) { await cutIn(); SKY.tod = 9.0; dayPositions(); P.a.setPos(c.x + 2, c.z - 3); await C.fade(0, 1); }
    SKY.tod = Math.max(SKY.tod, 8.6); clock(10.4, 400);
    const b1 = prop('wooden_bucket_01', 1), b2 = prop('wooden_bucket_01', 1); E.scene.add(b1, b2);
    const bk = V3(c.x - 6, 0, c.z + 9.5); b1.position.set(bk.x, height(bk.x, bk.z), bk.z); b2.position.set(bk.x + 0.5, height(bk.x, bk.z), bk.z + 0.3);
    await cutOut();
    C.obj('Get the buckets');
    await new Promise(res => P.addInteract({ pos: bk, r: 2.2, label: 'Pick up the buckets', once: true, fn: res }));
    P.a.busy = true; await P.a.once('PickUp_Table', { fade: 0.15, endAt: 0.8 }); P.a.busy = false;
    b1.visible = b2.visible = false;
    await goal(BANK, 3, 'Fill the buckets at the river');
    // he follows her down
    await cutIn();
    P.a.setPos(BANK.x, BANK.z, Math.PI); P.a.play('Fixing_Kneeling', { fade: 0.2 });
    b1.visible = true; b1.position.set(BANK.x + 0.5, height(BANK.x + 0.5, BANK.z - 0.6), BANK.z - 0.6);
    stand(pr, BANK.x + 6, BANK.z + 10, BANK);
    C.shot({ from: V3(BANK.x - 3.5, height(BANK.x, BANK.z) + 1.2, BANK.z - 2.6), look: V3(BANK.x + 2, height(BANK.x, BANK.z) + 1.0, BANK.z + 4), dur: 6, fov: 42 });
    walkTo(pr, BANK.x + 1.6, BANK.z + 1.4, { speed: 1.1 });
    await E.wait(4.5);
    standUp(P.a); P.a.faceNow(pr.pos); pr.faceNow(P.a.pos);
    await scene([
      ['pruitt', 'Can I ask you something? Just us.', { to: 'jody', shot: 'close' }],
      ['jody', 'Okay.', { to: 'pruitt', shot: 'ots' }],
    ]);
    // walk downstream together
    const path = [[BANK.x + 10, BANK.z + 1], [BANK.x + 22, BANK.z + 3]];
    const f = () => P.a.pos.clone().lerp(pr.pos, 0.5);
    C.shot({ from: () => { const m = f(); return V3(m.x + 0.8, height(m.x, m.z) + 1.7, m.z - 4.6); }, look: () => f().setY(height(f().x, f().z) + 1.4), dur: 30, fov: 42 });
    (async () => { for (const [x, z] of path) await walkTo(pr, x, z + 0.8, { speed: 1.0 }); })();
    (async () => { for (const [x, z] of path) await walkTo(P.a, x, z - 0.8, { speed: 1.0 }); })();
    await scene([
      ['pruitt', 'The canyon. Twelve years nobody finds the canyon. Then they ride right in at dawn, like somebody drew them a map.', { to: 'jody', shot: 'keep' }],
      ['jody', 'Yeah.', { to: 'pruitt', shot: 'keep' }],
      ['pruitt', 'And the door. Those things were awake, Marsh. Before we got there. I\'m not— I\'m just saying what I saw.', { to: 'jody', shot: 'keep' }],
      ['jody', 'You think somebody\'s talking.', { to: 'pruitt', shot: 'keep' }],
      ['pruitt', 'I think, uh. Yeah. I do. I\'m sorry. I do.', { to: 'jody', shot: 'keep' }],
    ]);
    await E.until(() => !pr.walking && !P.a.walking, 12);
    pr.faceNow(P.a.pos); P.a.faceNow(pr.pos);
    await scene([['pruitt', 'I wasn\'t looking for this. I was looking for the salve, for Cal. It was in her bedroll.', { to: 'jody', shot: 'close' }],
      ['jody', 'Whose?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Mercy\'s.', { to: 'jody', shot: 'close', dur: 1.6 }]]);
    pr.once('PickUp_Table', { upperOnly: true, fade: 0.2, endAt: 0.6 });
    await notebook([], [
      [6, ['pruitt', 'It\'s a band. Off a bundle of scrip. Forty, it says.']],
      [6, ['pruitt', 'That\'s Company money, Marsh. That\'s what they pay with.']],
    ]);
    S.flags.sawBand = true;
    C.ots(pr, P.a, { fov: 34 });
    const k = await C.choice('', ['That\'s not hers.', 'Where in the bedroll?', '(Say nothing)']);
    if (k === 0) {
      S.flags.walkDefend = true;
      await scene([
        ['jody', 'That\'s not hers.', { to: 'pruitt', shot: 'keep' }],
        ['pruitt', 'Okay. Okay. I hope not. I really do.', { to: 'jody', shot: 'close' }],
      ]);
    } else if (k === 1) {
      S.flags.askedWhere = true;
      await scene([
        ['jody', 'Where in the bedroll?', { to: 'pruitt', shot: 'keep' }],
        ['pruitt', 'Rolled up in the, uh— in the middle. Why?', { to: 'jody', shot: 'close' }],
        ['jody', 'She rolls it every morning. She\'d have found it.', { to: 'pruitt', shot: 'ots' }],
        ['pruitt', 'Huh. Well. Maybe she did.', { to: 'jody', shot: 'close' }],
      ]);
    } else {
      await E.wait(1.4);
      await scene([['pruitt', 'Yeah. I know.', { to: 'jody', shot: 'close' }]]);
    }
    await scene([
      ['pruitt', 'I\'m gonna say something tonight. At the fire. I\'d like you there. Next to me. People listen to you.', { to: 'jody', shot: 'close' }],
      ['jody', 'Abel—', { to: 'pruitt', shot: 'ots', dur: 1 }],
      ['pruitt', 'Tonight, okay? Get the water up to Hettie. Thanks, Marsh.', { to: 'jody', shot: 'close' }],
    ]);
    walkTo(pr, C2.x - 1, C2.z - 3, { speed: 1.1 });
    await cutOut();
    await goal(V3(calTent().x + 1.6, 0, calTent().z + 1.2), 2.6, 'Take the water to Hettie');
    E.scene.remove(b1, b2);
    await talk(CAST.hettie, [
      ['hettie', 'Took your time.'],
      ['jody', 'Pruitt wanted to talk.'],
      ['hettie', 'Yeah, he does that.'],
      ['hettie', 'Okay, put it— no, there. There. Thank you.'],
    ]);
    await cutIn(); await C.fade(1, 1.2);
  },

  // ---------------- the fire ----------------
  async fire(first) {
    const pr = CAST.pruitt, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo; const c = C2;
    await cutIn(); await C.fade(1, 0.01); stopClock();
    SKY.tod = 19.7; E.fireMul = 1; AU.setMood('none');
    layCal();
    const s = SPOTS.c2Seats;
    seatLog(mercy, s[2]); seatLog(het, s[3]); seatLog(teo, s[4]); seatLog(lou, s[1]);
    stand(pr, c.x + 3.4, c.z + 1.6, V3(c.x, 0, c.z)); stand(P.a, c.x + 3.8, c.z + 0.3, V3(c.x, 0, c.z));
    C.shot({ from: V3(c.x - 6, height(c.x, c.z) + 2.4, c.z - 5), look: V3(c.x + 1, height(c.x, c.z) + 1.1, c.z + 0.5), dur: 6, fov: 42 });
    await C.fade(0, 1.8); await E.wait(1.8);
    await scene([
      ['pruitt', 'Okay. Hey. Can everybody— Lou. Lou, sit a second. Thanks.', { to: 'lou', shot: 'keep' }],
      ['pruitt', 'So, uh. I don\'t know how to do this nice, so I\'m just gonna do it.', { to: 'hettie', shot: 'close' }],
      ['pruitt', 'Somebody\'s talking to the Company.', { to: 'mercy', shot: 'close' }],
      ['hettie', 'What?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'The canyon. The door. They knew, Hettie. They were waiting for us.', { to: 'hettie' }],
      ['lou', 'Nobody here would—', { to: 'pruitt', shot: 'close', dur: 1.2 }],
      ['pruitt', 'I found this.', { to: 'lou', shot: 'close' }],
    ]);
    pr.once('PickUp_Table', { upperOnly: true, fade: 0.2, endAt: 0.6 }); await E.wait(0.8);
    await scene([
      ['pruitt', 'In Mercy\'s bedroll.', { to: 'mercy', shot: 'two', cam: { dist: 4.6 } }],
      ['mercy', 'In my what?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'I\'m sorry, Merce.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'That\'s not mine.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Okay.', { to: 'mercy', shot: 'keep', dur: 1.2 }],
      ['mercy', 'Abel. That\'s not mine. I don\'t even go to Lowgate if I can help it. Ma charges me to sit down.', { to: 'pruitt', shot: 'close' }],
      ['hettie', 'Is this a joke? Abel. Is this—', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'It\'s not a joke.', { to: 'hettie', shot: 'close' }],
      ['teo', 'She didn\'t do it.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Teo. Buddy. Go sit with Cal, okay?', { to: 'teo', shot: 'close' }],
      ['teo', 'She didn\'t.', { to: 'pruitt', shot: 'close' }],
    ]);
    C.close(mercy, { at: P.a, dist: 1.6 }); await E.wait(1.2);
    const k = await C.choice('', ['She was with me in Lowgate. All day.', 'Let me look into it.', '(Say nothing)']);
    if (k === 0) {
      S.flags.fireDefend = true; S.honor += 1;
      await scene([
        ['jody', 'She was with me in Lowgate. All day.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'Every minute?', { to: 'jody', shot: 'close' }],
        ['jody', 'Most of it.', { to: 'pruitt', shot: 'ots' }],
        ['pruitt', 'Most of it. Okay.', { to: 'jody', shot: 'close' }],
      ]);
    } else if (k === 1) {
      S.flags.fireLook = true;
      await scene([
        ['jody', 'Let me look into it.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'Sure. Yeah. That\'s fair.', { to: 'jody', shot: 'close' }],
      ]);
    } else {
      S.flags.fireSilent = true; S.honor -= 1;
      await E.wait(1.6);
      await scene([['mercy', 'Marsh?', { to: 'jody', shot: 'close' }]]);
      C.close(P.a, { at: mercy, dist: 1.8 }); await E.wait(2.2);
    }
    await scene([
      ['pruitt', 'Here\'s what we\'re gonna do. Nobody\'s doing anything tonight.', { to: 'hettie', shot: 'close' }],
      ['pruitt', 'Merce, I\'m gonna need the rifle.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'You\'re joking.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Please.', { to: 'mercy', shot: 'close', dur: 1.4 }],
    ]);
    // she gets up, goes to her horse, and brings it back to him
    standUp(mercy); C.two(mercy, pr, { fov: 40 });
    await walkTo(mercy, c.x + 1.4, c.z + 2.6, { speed: 1.2, face: pr });
    mercy.hold('SniperRifle_1', { scale: 1 }); await E.wait(0.4); mercy.hold(null); pr.hold('SniperRifle_1', { scale: 1 });
    await scene([
      ['pruitt', 'Thank you.', { to: 'mercy', shot: 'close' }],
      ['pruitt', 'Sunday. Down at the river. Everybody says what they know, and then we decide. All of us. That\'s fair, isn\'t it?', { to: 'hettie', shot: 'close' }],
      ['lou', 'Yeah. I guess.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Okay. Thank you. Thanks, everybody.', { to: 'lou', shot: 'close' }],
    ]);
    pr.hold(null);
    await C.fade(1, 2);
  },

  // ---------------- night: Mercy ----------------
  async nightm(first) {
    const c = C2;
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 22.4; E.fireMul = 0.6; AU.setMood('camp');
    for (const k of ['pruitt', 'hettie', 'lou', 'teo']) CAST[k].root.visible = false; // in their tents
    layCal();
    seatLog(mercy, SPOTS.c2Seats[2]);
    P.a.setPos(SPOTS.c2Tents[0].x + 2, SPOTS.c2Tents[0].z + 2.6); P.a.faceNow(mercy.pos); P.a.play('Idle_Loop');
    C.shot({ from: V3(c.x - 5, height(c.x, c.z) + 1.6, c.z - 4.4), look: () => mercy.headPos(), dur: 5, fov: 40 });
    await C.fade(0, 1.6); await E.wait(2);
    await cutOut();
    C.obj('Sit with Mercy');
    await new Promise(res => P.addInteract({ pos: mercy.pos, r: 2.6, label: 'Sit with Mercy', once: true, fn: res }));
    C.obj(null);
    await cutIn();
    seatLog(P.a, SPOTS.c2Seats[1]);
    C.two(mercy, P.a, { fov: 42 }); await E.wait(1.4);
    if (S.flags.fireSilent) await scene([
      ['mercy', 'You didn\'t say anything.', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'mercy', shot: 'ots' }],
      ['mercy', 'Okay.', { to: 'jody', shot: 'close', dur: 1.6 }],
    ]);
    else await scene([
      ['mercy', 'Hey.', { to: 'jody', shot: 'keep' }],
      ['jody', 'Hey.', { to: 'mercy', shot: 'keep' }],
    ]);
    await scene([['mercy', 'You think I did it?', { to: 'jody', shot: 'close' }]]);
    C.ots(mercy, P.a, { fov: 34 });
    const k = await C.choice('', ['No.', 'I don\'t know.']);
    if (k === 0) {
      S.flags.mercyTrust = true;
      await scene([
        ['jody', 'No.', { to: 'mercy', shot: 'keep' }],
        ['mercy', 'Okay.', { to: 'jody', shot: 'close', dur: 1.4 }],
        ['mercy', 'Okay. Thanks.', { to: 'jody', shot: 'keep' }],
      ]);
    } else {
      S.flags.mercyTrust = false;
      await scene([
        ['jody', 'I don\'t know.', { to: 'mercy', shot: 'keep' }],
        ['mercy', 'Yeah. Well. At least that\'s honest.', { to: 'jody', shot: 'close' }],
      ]);
    }
    await scene([
      ['mercy', 'He found it, Marsh. He went in my stuff and he found it. Abel did.', { to: 'jody', shot: 'close' }],
      ['jody', 'I know.', { to: 'mercy', shot: 'ots' }],
      ['mercy', 'What would I even do with forty scrip?', { to: 'jody', shot: 'close' }],
      ['jody', 'I\'m gonna find out who put it there.', { to: 'mercy', shot: 'ots' }],
      ['mercy', 'Yeah?', { to: 'jody', shot: 'close', dur: 1.2 }],
      ['jody', 'Yeah.', { to: 'mercy', shot: 'keep', dur: 1.2 }],
      ['mercy', 'Go on, then.', { to: 'jody', shot: 'close' }],
    ]);
    await C.fade(1, 2.2);
    standUp(P.a); standUp(mercy);
  },

  // ---------------- Saturday: one day to look ----------------
  async look(first) {
    const pr = CAST.pruitt, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo; const c = C2;
    await cutIn(); await C.fade(1, 0.01);
    for (const k of ['pruitt', 'hettie', 'lou', 'teo']) CAST[k].root.visible = true;
    SKY.tod = 7.4; E.fireMul = 0.3; hitchAll(); clock(17.6, 1500);
    layCal(); stand(het, calTent().x + 0.9, calTent().z + 0.4, CAST.cal.pos, 'Fixing_Kneeling');
    // Mercy sits by the wagon where everybody can see her; Lou does his cooking close by and doesn't look at her
    seat(mercy, SPOTS.c2Wagon.x + 1.8, SPOTS.c2Wagon.z - 1.6, 2.6); mercy.root.position.y = height(mercy.pos.x, mercy.pos.z) - 0.45;
    stand(lou, c.x + 1.8, c.z - 1.6, V3(c.x, 0, c.z), 'Fixing_Kneeling');
    seatLog(teo, SPOTS.c2Seats[4]);
    stand(pr, SPOTS.c2Tents[2].x + 1.6, SPOTS.c2Tents[2].z + 2.2, V3(c.x, 0, c.z), 'Idle_FoldArms_Loop');
    P.a.setPos(SPOTS.c2Tents[0].x + 2, SPOTS.c2Tents[0].z + 2.6); P.a.faceNow(V3(c.x, 0, c.z)); P.a.play('Idle_Loop'); P.draw(false);
    await C.card('', 'Saturday', '', 2.2);
    C.shot({ from: V3(c.x + 4, height(c.x, c.z) + 1.6, c.z - 5), look: () => mercy.headPos(), dur: 5, fov: 38 });
    await C.fade(0, 1.4); await E.wait(2.4);
    await cutOut();
    C.hint('You have until Sunday. Ask around. {interact} to get on Dime.', 7);
    const LEADS = {
      teo: teoDrawing, gil: gilCamp, town: lowgate, mercy: mercySat, carbolic: giveCarbolic, pruitt: pruittSat,
    };
    const seen = new Set();
    for (;;) {
      const n = ['teoDrawing', 'gilStub', 'pellLog'].filter(f => S.flags[f]).length;
      C.obj(n ? `Find out who put the money there (${n} of 3 leads)` : 'Find out who put the money in Mercy\'s bedroll');
      let pick = null;
      const add = (pos, label, key) => P.addInteract({ pos, r: 2.6, label, fn: () => { pick = key; } });
      if (!S.flags.teoDrawing) add(teo.pos, 'Ask Teo about the night you got back', 'teo');
      if (!S.flags.gilCamp) add(V3(SPOTS.c2Hitch.x + 1, 0, SPOTS.c2Hitch.z + 5), 'Ride to the fishing camp downriver', 'gil');
      if (!S.flags.pellLog) add(V3(SPOTS.c2Hitch.x + 1, 0, SPOTS.c2Hitch.z - 5), 'Ride to Lowgate', 'town');
      if (!seen.has('mercy')) add(mercy.pos, 'Talk to Mercy', 'mercy');
      if (!seen.has('pruitt')) add(pr.pos, 'Talk to Pruitt', 'pruitt');
      if (S.flags.carbolic && !S.flags.calHealed) add(het.pos, 'Give Hettie the carbolic', 'carbolic');
      add(V3(c.x + 1, 0, c.z + 1.6), 'Sit by the fire and wait for Sunday', 'end');
      await E.until(() => pick);
      P.clearInteracts(); const k = pick; pick = null;
      if (k === 'end') {
        const left = 3 - ['teoDrawing', 'gilCamp', 'pellLog'].filter(f => S.flags[f]).length;
        if (left > 0) {
          await cutIn(); C.close(P.a, { dist: 2.4 });
          const q = await C.choice(left === 3 ? 'You haven\'t looked into anything yet.' : 'There are things you haven\'t looked into.', ['Not yet.', 'Wait for Sunday.']);
          await cutOut(); if (q === 0) continue;
        }
        break;
      }
      seen.add(k);
      await LEADS[k]();
    }
    P.clearInteracts(); C.obj(null); stopClock();
    await cutIn(); await C.fade(1, 1.6);
  },

  // ---------------- Sunday, at the river ----------------
  async river(first) {
    const pr = CAST.pruitt, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo; const r = SUNDAY;
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 8.6; E.fireMul = 0.2; AU.setMood('none'); stopClock(); hitchAll();
    for (const k of ['pruitt', 'hettie', 'lou', 'teo']) CAST[k].root.visible = true;
    if (P.mounted) P.dismount();
    layCal();
    // Pruitt with the water behind him; everybody else in a loose half-ring
    const hy = height(r.x, r.z);
    stand(pr, r.x, r.z - 1.5, V3(r.x, 0, r.z + 4));
    stand(mercy, r.x + 0.4, r.z + 3.2, pr.pos);
    stand(het, r.x - 3.2, r.z + 4.4, pr.pos, 'Idle_FoldArms_Loop'); stand(lou, r.x - 1.8, r.z + 5.6, pr.pos);
    stand(teo, r.x + 3.4, r.z + 5.2, pr.pos); stand(P.a, r.x + 2.6, r.z + 3.4, pr.pos);
    mHorse.setPos(r.x + 9, r.z + 8, 2.4);
    await C.card('', 'Sunday', '', 2.2);
    C.shot({ from: V3(r.x - 8, hy + 2.2, r.z + 9), look: V3(r.x, hy + 1.2, r.z + 1.5), dur: 7, fov: 44 });
    await C.fade(0, 2); await E.wait(2.2);
    await scene([
      ['pruitt', 'Okay. Thanks, everybody. I know it\'s early.', { to: 'hettie', shot: 'keep' }],
      ['pruitt', 'I\'m just gonna ask. Anybody see anything? Anything at all. Hettie?', { to: 'hettie', shot: 'close' }],
      ['hettie', 'No. I don\'t— no. It\'s Mercy, Abel.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'I know who it is. Lou?', { to: 'lou', shot: 'close' }],
      ['lou', 'I didn\'t see nothing.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Okay. Marsh. You were out yesterday. What\'d you find?', { to: 'jody', shot: 'close' }],
    ]);
    // what Jody has, one thing at a time
    const have = [
      ['pellLog', 'The band\'s from window two. Pell wrote down who he paid. A man.', proofPell],
      ['teoDrawing', 'Teo saw somebody at her horse the night we got back.', proofTeo],
      ['gilStub', 'Gil had a chit book. Forty-four seventy-one\'s in it.', proofGil],
      ['kettTip', 'The Company knew about River Bend yesterday. Mercy was here all day.', proofKett],
    ].filter(h => S.flags[h[0]]);
    let shown = 0;
    for (;;) {
      C.ots(pr, P.a, { fov: 34 });
      const left = have.filter(h => !h.used);
      const opts = left.map(h => h[1]).concat(shown ? ['That\'s it.'] : ['I didn\'t find anything.', '(Say nothing)']);
      const k = await C.choice('', opts);
      if (k >= left.length) { if (!shown && k === left.length) await scene([['jody', 'I didn\'t find anything.', { to: 'pruitt', shot: 'keep' }]]); else if (shown) await scene([['jody', 'That\'s it.', { to: 'pruitt', shot: 'keep' }]]); break; }
      left[k].used = true; shown++;
      await left[k][2]();
    }
    S.flags.proofShown = shown;
    if (shown >= 2) await exile(); else await shoot(shown);
  },

  // ---------------- that night ----------------
  async alone(first) {
    const teo = CAST.teo; const c = C2;
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 22.8; E.fireMul = 0.4; AU.setMood('none'); stopClock();
    for (const k of ['pruitt', 'hettie', 'lou']) CAST[k].root.visible = false;
    mercy.root.visible = false;
    const dead = S.flags.mercyAlive === false;
    const spot = dead ? V3(SUNDAY.x - 6, 0, SUNDAY.z + 6) : V3(SPOTS.c2Tents[0].x + 1.6, 0, SPOTS.c2Tents[0].z + 2.4);
    let cairn = null;
    if (dead) { // stones piled on the bank
      cairn = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 1, flatShading: true });
      for (let i = 0; i < 14; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + Math.random() * 0.12, 0), m); const a = Math.random() * 6.28, rr = Math.random() * 0.7 * (1 - i / 16); s.position.set(Math.cos(a) * rr * 1.6, 0.15 + i * 0.05, Math.sin(a) * rr); s.rotation.set(Math.random() * 3, Math.random() * 3, 0); s.castShadow = true; cairn.add(s); }
      cairn.position.set(spot.x, height(spot.x, spot.z), spot.z - 1.6); E.scene.add(cairn);
    }
    const lamp = new THREE.PointLight(0xffb070, 6, 9, 1.6); lamp.position.set(spot.x + 0.6, height(spot.x, spot.z) + 0.6, spot.z - 0.4); E.scene.add(lamp);
    dime.setPos(spot.x + 4, spot.z + 2, -2.2);
    P.a.setPos(spot.x, spot.z, dead ? Math.PI : 0.6); P.a.play('Sitting_Idle_Loop'); P.a.root.position.y = height(spot.x, spot.z) - 0.42;
    C.shot({ from: V3(spot.x + 3.2, height(spot.x, spot.z) + 1.0, spot.z + 2.4), look: V3(spot.x, height(spot.x, spot.z) + 0.6, spot.z), dur: 8, fov: 40 });
    await C.fade(0, 2.4); await E.wait(3.5);
    await notebook([], [[dead ? 10 : 11, ['', dead ? '(Mercy\'s catalog, with the corner folded down.)' : '(Mercy\'s catalog. She left it on your bedroll.)', {}]]]);
    await E.wait(1.2);
    // Teo comes and sits down
    teo.root.visible = true; stand(teo, spot.x - 6, spot.z + 5, P.a.pos);
    C.shot({ from: V3(spot.x - 2.4, height(spot.x, spot.z) + 1.2, spot.z - 2.6), look: () => teo.headPos(), dur: 6, fov: 40 });
    await walkTo(teo, spot.x - 1.1, spot.z + 0.5, { speed: 1.0, face: P.a });
    teo.play('Sitting_Idle_Loop', { fade: 0.3 }); teo.root.position.y = height(teo.pos.x, teo.pos.z) - 0.42; teo.faceNow(P.a.pos);
    await E.wait(1.2);
    await scene([
      ['teo', 'Hettie says you should eat something.', { to: 'jody', shot: 'close' }],
      ['jody', 'Okay.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Are you gonna?', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'teo', shot: 'ots' }],
      ...(dead ? [['teo', 'She was doing the b\'s and the d\'s with me. I still get them backwards.', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'teo', shot: 'ots', dur: 1.4 }]]
        : [['teo', 'Where\'s she gonna go?', { to: 'jody', shot: 'close' }], ['jody', 'I don\'t know. North, maybe.', { to: 'teo', shot: 'ots' }]]),
      ['jody', 'Teo. Go get your stuff. Warm stuff.', { to: 'teo', shot: 'close' }],
      ['teo', 'What? Why?', { to: 'jody', shot: 'close' }],
      ['jody', 'The door. We\'re going through it.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Just us?', { to: 'jody', shot: 'close' }],
      ['jody', 'Just us. Don\'t tell anybody.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Not even Hettie?', { to: 'jody', shot: 'close' }],
      ['jody', 'Not even Hettie.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Okay.', { to: 'jody', shot: 'close', dur: 1.6 }],
    ]);
    C.shot({ from: V3(spot.x + 7, height(spot.x, spot.z) + 3.4, spot.z + 9), look: V3(spot.x, height(spot.x, spot.z) + 0.6, spot.z), dur: 8, fov: 40 });
    await E.wait(4);
    await C.fade(1, 2.5);
    if (cairn) E.scene.remove(cairn); E.scene.remove(lamp);
    await C.card('', 'END OF CHAPTER V', '', 4);
    SAVE.set({ chapter: 5, cp5: 0 });
    await C.fade(0, 0.1); C.letterbox(false);
    document.getElementById('menu').classList.remove('off');
    document.querySelector('#menu .tag').textContent = 'Chapter VI is being built. Thanks for playing this far.';
    document.getElementById('play').textContent = 'Start over'; document.getElementById('cont').style.display = 'none';
    await new Promise(() => {});
  },
};

// ======================================================================
// morning talks
async function louCoffee() {
  const lou = CAST.lou;
  standUp(lou); squareUp(lou);
  await talk(lou, [
    ['lou', 'Here. That\'s the last of it.'],
    ['jody', 'The coffee?'],
    ['lou', 'Yeah. Well. There was more. Abel took the tin.'],
    ['jody', 'Took it where?'],
    ['lou', 'Out. Yesterday, real early, before anybody was up. He does that.'],
    ['jody', 'With the coffee.'],
    ['lou', 'I didn\'t ask, Jody. It\'s his coffee.'],
  ]);
  S.flags.louCoffee = true;
  lou.play('Fixing_Kneeling', { fade: 0.3 }); lou.faceNow(V3(C2.x, 0, C2.z));
}
async function mercyMorning() {
  await cutIn();
  seatLog(P.a, SPOTS.c2Seats[1]);
  C.two(mercy, P.a, { fov: 42 }); await E.wait(1);
  await scene([
    ['mercy', 'Marsh. Listen. You can buy a house.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'mercy', shot: 'ots' }],
  ]);
  await notebook([], [
    [10, ['mercy', 'No, the whole house. They send it to you in crates. Thirty crates.']],
    [10, ['jody', 'Who puts it up?']],
    [10, ['mercy', 'Says any man can raise it in a week.']],
  ]);
  await scene([
    ['jody', 'Any man.', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'Well, you\'d need help, I guess. Lou, maybe.', { to: 'jody', shot: 'close' }],
    ['jody', 'Where would you put it?', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'I don\'t know. Somewhere flat.', { to: 'jody', shot: 'close' }],
  ]);
  S.flags.sawCatalog = true;
  standUp(P.a); await cutOut();
}
async function teoMorning() {
  const teo = CAST.teo;
  await cutIn();
  seatLog(P.a, SPOTS.c2Seats[3]);
  C.two(teo, P.a, { fov: 42 }); await E.wait(1);
  await scene([
    ['teo', 'Does Dime\'s leg hurt when it\'s cold?', { to: 'jody', shot: 'close' }],
    ['jody', 'No. I don\'t think so.', { to: 'teo', shot: 'ots' }],
    ['teo', 'Mine does. My knee.', { to: 'jody', shot: 'close' }],
    ['jody', 'You\'re thirteen.', { to: 'teo', shot: 'ots' }],
    ['teo', 'So?', { to: 'jody', shot: 'close', dur: 1.2 }],
    ['teo', 'How come Pruitt knew the number? On the door. He didn\'t even look. I was watching his hand.', { to: 'jody', shot: 'close' }],
    ['jody', 'Don\'t say that to him.', { to: 'teo', shot: 'ots' }],
    ['teo', 'Why?', { to: 'jody', shot: 'close' }],
    ['jody', 'Just don\'t. Okay?', { to: 'teo', shot: 'ots' }],
    ['teo', 'Okay.', { to: 'jody', shot: 'close', dur: 1.2 }],
  ]);
  S.flags.teoNumber = true;
  standUp(P.a); await cutOut();
}
async function checkDime() {
  await cutIn();
  P.a.setPos(dime.pos.x - 1.4, dime.pos.z + 0.4); P.a.faceNow(dime.pos);
  C.shot({ from: V3(dime.pos.x + 1.6, height(dime.pos.x, dime.pos.z) + 1.4, dime.pos.z + 2.4), look: () => P.a.headPos(), dur: 4, fov: 40 });
  P.a.play('Fixing_Kneeling', { fade: 0.2 }); AU.snort();
  await E.wait(2.6);
  P.a.play('Idle_Loop', { fade: 0.3 }); await E.wait(0.6);
  // the bedrolls are still strapped behind the saddles from the trip; Mercy's is on Pecos, next along the rail
  C.shot({ from: V3(mHorse.pos.x + 1.8, height(mHorse.pos.x, mHorse.pos.z) + 1.5, mHorse.pos.z - 1.2), look: mHorse.pos.clone().setY(height(mHorse.pos.x, mHorse.pos.z) + 1.3), dur: 3, fov: 36 });
  await scene([['jody', 'Huh.', { who: 'Jody', shot: 'keep', dur: 1.4 }]]);
  S.flags.sawRail = true;
  await cutOut();
}

// ---------- Saturday leads ----------
async function teoDrawing() {
  const teo = CAST.teo;
  await cutIn();
  seatLog(P.a, SPOTS.c2Seats[3]);
  C.two(teo, P.a, { fov: 42 }); await E.wait(1);
  await scene([
    ['jody', 'Teo. Can I see your book?', { to: 'teo', shot: 'ots' }],
    ['teo', 'I\'m not showing anybody my book anymore.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'teo', shot: 'ots', dur: 1.2 }],
    ['teo', 'Pruitt looked at it and then he knew where the door was. So.', { to: 'jody', shot: 'close' }],
  ]);
  C.ots(teo, P.a, { fov: 34 });
  const k = await C.choice('', ['It\'s for Mercy.', 'Okay. Never mind.']);
  if (k === 1) { await scene([['jody', 'Okay. Never mind.', { to: 'teo', shot: 'keep' }]]); standUp(P.a); await cutOut(); return; }
  await scene([
    ['jody', 'It\'s for Mercy.', { to: 'teo', shot: 'keep' }],
    ['teo', 'Which page?', { to: 'jody', shot: 'close' }],
    ['jody', 'The night we got back. You draw anything?', { to: 'teo', shot: 'ots' }],
    ['teo', 'I always draw.', { to: 'jody', shot: 'close' }],
  ]);
  await notebook([], [
    [7, ['teo', 'I couldn\'t sleep. The horses kept making noise.']],
    [7, ['jody', 'Who\'s that?']],
    [7, ['teo', 'I don\'t know. It was dark. He had a hat.']],
    [7, ['jody', 'Everybody\'s got a hat.']],
    [7, ['teo', 'Mercy doesn\'t.']],
    [7, ['jody', 'Which horse is that?']],
    [7, ['teo', 'The brown one. Hers.']],
  ]);
  await scene([
    ['jody', 'Can I take it?', { to: 'teo', shot: 'ots' }],
    ['teo', 'No. You can look at it. It\'s my book.', { to: 'jody', shot: 'close' }],
    ['teo', 'Is he gonna hurt her?', { to: 'jody', shot: 'close' }],
    ['jody', 'No.', { to: 'teo', shot: 'ots', dur: 1.4 }],
  ]);
  S.flags.teoDrawing = true;
  standUp(P.a); await cutOut();
}
async function mercySat() {
  await cutIn();
  P.a.setPos(mercy.pos.x + Math.sin(2.6) * 1.8, mercy.pos.z + Math.cos(2.6) * 1.8); P.a.faceNow(mercy.pos);
  P.a.play('Crouch_Idle_Loop', { fade: 0.2 });
  C.two(mercy, P.a, { fov: 42 }); await E.wait(1);
  await scene([
    ['mercy', 'They won\'t let me go to the creek on my own. Lou walks me. He won\'t look at me.', { to: 'jody', shot: 'close' }],
    ['jody', 'He\'s embarrassed.', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'Yeah, well. Me too.', { to: 'jody', shot: 'close' }],
    ['mercy', 'Hey. Who\'s that guy down the river? With the fishing pole.', { to: 'jody', shot: 'close' }],
    ['jody', 'Gil?', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'I don\'t know his name. Abel was talking about him. Said he was new.', { to: 'jody', shot: 'close' }],
    ['jody', 'When?', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'Before the Rows. He brought him coffee or something. I don\'t know, I wasn\'t really listening.', { to: 'jody', shot: 'close' }],
  ]);
  S.flags.mercyGil = true;
  standUp(P.a); await cutOut();
}
async function pruittSat() {
  const pr = CAST.pruitt;
  squareUp(pr, 2.0);
  await talk(pr, [
    ['pruitt', 'Marsh. You find anything?'],
    ['jody', 'Still looking.'],
    ['pruitt', 'Okay. Good. I mean it, that\'s good. I want to be wrong about this.'],
    ['jody', 'Where\'d you go Thursday? Early.'],
    ['pruitt', 'Thursday? I rode up the trail. To see if anybody followed us out of the Rows.'],
    ['jody', 'Did they?'],
    ['pruitt', 'No. No, I don\'t think so.'],
  ]);
  pr.play('Idle_FoldArms_Loop', { fade: 0.3 });
}
async function giveCarbolic() {
  const het = CAST.hettie;
  await cutIn();
  P.a.setPos(het.pos.x + 1.6, het.pos.z + 1.2); P.a.faceNow(het.pos); het.faceNow(P.a.pos);
  C.two(het, P.a, { fov: 42 }); await E.wait(0.8);
  await scene([
    ['hettie', 'Is that— oh, look at that. Where\'d you get it?', { to: 'jody', shot: 'close' }],
    ['jody', 'Ma.', { to: 'hettie', shot: 'ots' }],
    ['hettie', 'What\'d it cost?', { to: 'jody', shot: 'close' }],
    ['jody', 'Don\'t know yet.', { to: 'hettie', shot: 'ots' }],
    ['hettie', 'Yeah. That\'s Ma.', { to: 'jody', shot: 'close' }],
    ['hettie', 'Okay, Carl, this is gonna sting.', { to: 'cal', shot: 'close' }],
    ['cal', '…Cal.', { to: 'hettie', shot: 'close', cam: { dist: 1.2 }, dur: 1.4 }],
  ]);
  S.flags.calHealed = true; S.honor += 1;
  het.play('Fixing_Kneeling', { fade: 0.2 }); het.faceNow(CAST.cal.pos);
  await cutOut();
}

// ---------- the fishing camp ----------
async function gilCamp() {
  const g = MAP.stranger;
  await cutIn(); await C.fade(1, 0.4); hitchAll();
  P.a.setPos(dime.pos.x - 1.4, dime.pos.z); mount();
  await C.fade(0, 0.5); await cutOut();
  SPOTS.strangerG.visible = true;
  await goal(V3(g.x - 10, 0, g.z + 6), 12, 'Ride to Gil\'s camp');
  await cutIn(); if (P.mounted) { P.dismount(); } dime.setPos(g.x - 14, g.z + 10, 1.2);
  P.a.setPos(g.x - 8, g.z + 5); P.a.faceNow(V3(g.x, 0, g.z));
  C.shot({ from: V3(g.x + 6, height(g.x, g.z) + 2.4, g.z + 8), look: V3(g.x - 2, height(g.x, g.z) + 0.8, g.z), dur: 5, fov: 44 });
  await E.wait(2.6);
  await scene([['jody', 'Gil?', { who: 'Jody', shot: 'keep', dur: 1.4 }]]);
  await E.wait(1.2);
  await cutOut();
  C.obj('Look around Gil\'s camp');
  const pit = V3(g.x, 0, g.z), tent = V3(g.x - 4, 0, g.z + 3), bank = V3(SPOTS.strangerSeat.x, 0, SPOTS.strangerSeat.z - 1.4);
  const looked = new Set();
  const look = async (k, fn) => { looked.add(k); await aside(fn); };
  P.addInteract({ pos: pit, r: 2.4, label: 'Look at the fire', once: true, fn: () => look('pit', async () => {
    await cutIn(); P.a.setPos(pit.x + 1.2, pit.z - 0.8); P.a.faceNow(pit); P.a.play('Fixing_Kneeling', { fade: 0.2 });
    C.shot({ from: V3(pit.x - 1.2, height(pit.x, pit.z) + 1.6, pit.z + 1.0), look: pit.clone().setY(height(pit.x, pit.z) + 0.1), dur: 4, fov: 38 });
    await E.wait(2);
    await notebook([], [
      [8, ['', '(A book of Company chits, half burnt. Somebody put it in the fire and the fire went out.)', {}]],
      [8, ['jody', 'Forty-four seventy-one.']],
    ]);
    S.flags.gilStub = true; standUp(P.a); await cutOut();
  }) });
  P.addInteract({ pos: tent, r: 2.4, label: 'Look in the tent', once: true, fn: () => look('tent', async () => {
    await cutIn(); P.a.setPos(tent.x + 1.4, tent.z - 1.2); P.a.faceNow(tent); P.a.play('Crouch_Idle_Loop', { fade: 0.2 });
    const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xa02a20, metalness: 0.5, roughness: 0.5 })); tin.position.set(tent.x + 0.4, height(tent.x, tent.z) + 0.08, tent.z - 0.4); E.scene.add(tin);
    C.shot({ from: tin.position.clone().add(V3(0.7, 0.5, -0.6)), look: tin.position.clone(), dur: 4, fov: 30 });
    await E.wait(1.8);
    await scene([
      ['', '(Empty. A red coffee tin with a rooster on it.)', { who: '', shot: 'keep' }],
      ...(S.flags.louCoffee ? [['jody', 'That\'s Lou\'s tin.', { who: 'Jody', shot: 'keep' }]] : [['jody', 'Huh. Coffee.', { who: 'Jody', shot: 'keep' }]]),
    ]);
    S.flags.gilTin = true; E.scene.remove(tin); standUp(P.a); await cutOut();
  }) });
  P.addInteract({ pos: bank, r: 2.4, label: 'Look at the water', once: true, fn: () => look('bank', async () => {
    await cutIn(); P.a.setPos(bank.x, bank.z + 1.2); P.a.faceNow(bank);
    C.shot({ from: V3(bank.x + 2, height(bank.x, bank.z) + 1.4, bank.z + 2.4), look: bank.clone().setY(height(bank.x, bank.z)), dur: 4, fov: 38 });
    await E.wait(1.6);
    await scene([['', '(Boot prints in the mud. Two people. One set goes back toward the trail.)', { who: '', shot: 'keep' }]]);
    await cutOut();
  }) });
  window.__goal = null;
  await E.until(() => looked.size >= 3 || (looked.has('pit') && looked.size >= 2));
  P.clearInteracts(); C.obj(null);
  // somebody else has come to tidy up
  await gilFight();
  S.flags.gilCamp = true;
  SPOTS.strangerG.visible = false;
  C.obj(null);
  await E.wait(1.5);
  await cutIn(); await C.fade(1, 0.4); dime.setPos(P.a.pos.x + 2, P.a.pos.z + 1, 0); mount(); await C.fade(0, 0.5); await cutOut();
  await homeAgain();
}
async function gilFight() {
  const g = MAP.stranger;
  await cutIn();
  const from = V3(g.x + 60, 0, g.z + 24);
  const foes = [];
  for (let i = 0; i < 3; i++) { const e = new Gunman(LOOK.enforcer(40 + i), from.x + i * 2.4, from.z - i * 3, { hp: 75, acc: 0.28, dmg: 14, gun: i === 0 ? 'AssaultRifle_1' : 'Pistol_1', yaw: -Math.PI / 2 }); e.frozen = true; foes.push(e); }
  CAST.enf = foes[0].a;
  C.shot({ from: V3(g.x + 30, height(g.x + 30, g.z + 14) + 2.4, g.z + 14), look: () => foes[0].a.headPos(), dur: 5, fov: 34 });
  foes.forEach((e, i) => walkTo(e.a, g.x + 20 + i * 2, g.z + 10 - i * 2.4, { speed: 1.3, upper: 'Pistol_Idle_Loop' }));
  await E.wait(3);
  await scene([
    ['enf', 'Hey. Hey! That\'s Company property. Step away from there.', { who: 'Enforcer', shot: 'keep' }],
    ['jody', 'Where\'s Gil?', { who: 'Jody', shot: 'keep' }],
    ['enf', 'Who? Put your hands where— hey!', { who: 'Enforcer', shot: 'keep' }],
  ]);
  delete CAST.enf;
  G.cover = [{ x: g.x - 4, z: g.z + 4.6, side: 's' }, { x: g.x + 2, z: g.z - 1.2, side: 's' }, { x: SPOTS.strangerSeat.x - 1, z: SPOTS.strangerSeat.z + 1.4, side: 's' }];
  foes.forEach(e => { e.frozen = false; e.alert = true; e.a.walking = false; });
  P.draw(true); AU.setMood('combat');
  await cutOut();
  C.obj('Deal with the Company men');
  await E.until(() => !foes.some(e => e.alive) || !P.alive);
  AU.setMood('none'); C.obj(null);
  await E.wait(2);
  foes.forEach(e => e.dispose()); G.cover.length = 0;
  P.draw(false);
}

// ---------- Lowgate: Ma's price ----------
let folk = [];
function townsfolk(n) {
  clearFolk(); const st = TOWN.street || { z: 300, x0: -620, x1: -430, half: 10 };
  for (let i = 0; i < n; i++) {
    const spec = i % 3 === 2 ? LOOK.townF(i + 20) : LOOK.townM(i + 20);
    const side = i % 2 ? 1 : -1; const x = st.x0 + 25 + ((i * 37) % (st.x1 - st.x0 - 40)); const z = st.z + side * (st.half - 0.6 + rand(-0.3, 0.6));
    const a = npc('folk5_' + i, spec, x, z, side > 0 ? Math.PI / 2 : -Math.PI / 2); folk.push(a);
    if (i % 3 === 2) { a.play(['Idle_Loop', 'Idle_FoldArms_Loop', 'Idle_Rail_Loop'][i % 3]); continue; }
    (async () => {
      while (folk.includes(a)) {
        const tx = clamp(a.pos.x + rand(-40, 40), st.x0 + 15, st.x1 - 5);
        await walkTo(a, tx, z + rand(-0.3, 0.3), { speed: rand(1.0, 1.4) });
        if (!folk.includes(a)) return; a.play(Math.random() < 0.5 ? 'Idle_Loop' : 'Idle_FoldArms_Loop'); await E.wait(rand(2, 7));
      }
    })();
  }
}
function clearFolk() { for (const a of folk) { a.walking = false; a.dispose(); } folk = []; }
async function lowgate() {
  const sl = TOWN.saloon; const st = TOWN.street || { z: 300, x0: -620, x1: -430 };
  await cutIn(); await C.fade(1, 0.4); hitchAll();
  P.a.setPos(dime.pos.x - 1.4, dime.pos.z); mount();
  await C.fade(0, 0.5); await cutOut();
  await goal(TOWN.spots.entryEast, 18, 'Ride to Lowgate');
  townsfolk(10);
  const ma = CAST.ma || npc('ma', LOOK.ma, sl.barTender.x, sl.barTender.z, -Math.PI / 2); ma.root.visible = true; ma.setPos(sl.barTender.x, sl.barTender.z, -Math.PI / 2); ma.play('Idle_Loop');
  const sd = sl.door;
  await goal(V3(sd.x, 0, sd.z + Math.sign(sd.z - sl.z) * 4), 5, 'Go to the Silver Spoke');
  if (P.mounted) { await cutIn(); P.dismount(); dime.setPos(sd.x + 4, sd.z + Math.sign(sd.z - sl.z) * 5, 0); await cutOut(); }
  C.obj('Talk to Ma Brandt');
  window.__goal = V3(sl.bar.x, 0, sl.bar.z); window.__via = [[sd.x, sd.z], [sl.inside.x, sl.inside.z]];
  await E.until(() => sl.isInside ? sl.isInside(P.a.pos) && Math.abs(P.a.pos.z - sl.z) < sl.d / 2 - 2.5 : P.a.pos.distanceTo(sl.bar) < 4);
  window.__goal = null; window.__via = null; C.obj(null);
  await cutIn();
  P.a.setPos(sl.bar.x, sl.bar.z); P.a.faceNow(ma.pos); ma.faceNow(P.a.pos);
  C.shot({ from: V3(sl.bar.x - 2.6, height(sl.bar.x, sl.bar.z) + 1.7, sl.bar.z + 1.6), look: () => ma.headPos(), dur: 4, fov: 38 });
  await E.wait(1.2);
  await scene([
    ['ma', 'Jody Marsh. Twice in one moon. You want something.', { to: 'jody', shot: 'close' }],
    ['jody', 'The pay window at the office. Window two. I want to see their book.', { to: 'ma', shot: 'ots' }],
    ['ma', 'Ooh. Which day?', { to: 'jody', shot: 'close' }],
    ['jody', 'The twenty-seventh.', { to: 'ma', shot: 'ots' }],
    ['ma', 'Drop day. Busy day. And what\'s that worth to you, honey?', { to: 'jody', shot: 'close' }],
    ['jody', 'What do you want?', { to: 'ma', shot: 'ots' }],
    ['ma', 'Eli. My piano man. He rode out to that Company truck that went over past the old pump. For parts. Two days ago.', { to: 'jody', shot: 'close' }],
    ['jody', 'And he\'s not back.', { to: 'ma', shot: 'ots' }],
    ['ma', 'He\'s not back, and nobody plays, and people drink less when it\'s quiet. Bring him home and Pell copies you your page.', { to: 'jody', shot: 'close' }],
    ['jody', 'Who\'s Pell?', { to: 'ma', shot: 'ots' }],
    ['ma', 'Window two, honey. He owes me a lot of money.', { to: 'jody', shot: 'close' }],
  ]);
  C.ots(ma, P.a, { fov: 34 });
  const k = await C.choice('', ['You got any carbolic?', 'Okay.']);
  if (k === 0) {
    await scene([
      ['jody', 'You got any carbolic? For Cal.', { to: 'ma', shot: 'keep' }],
      ['ma', 'The doc does. He sold me two bottles for a bar tab. Here.', { to: 'jody', shot: 'close' }],
      ['ma', 'It goes on your bill.', { to: 'jody', shot: 'close' }],
    ]);
    S.flags.carbolic = true; S.flags.maOwed = (S.flags.maOwed || 0) + 1;
  } else await scene([['jody', 'Okay.', { to: 'ma', shot: 'keep' }]]);
  await cutOut();
  // out to the wreck
  const out = V3(sd.x, 0, sd.z + Math.sign(sd.z - sl.z) * 6);
  window.__via = [[sl.inside.x, sl.inside.z], [sd.x, sd.z], [out.x, out.z]];
  await goal(WRECK.clone().add(V3(40, 0, -40)), 30, 'Find Eli at the wrecked truck');
  window.__via = null;
  const eli = await wreckFight();
  // back to town with him behind the saddle
  await goal(V3(sd.x, 0, sd.z + Math.sign(sd.z - sl.z) * 5), 6, 'Take Eli back to the Silver Spoke');
  await cutIn(); await C.fade(1, 0.6);
  if (P.mounted) P.dismount(); dime.carry(null); dime.setPos(sd.x + 4, sd.z + Math.sign(sd.z - sl.z) * 5, 0);
  // inside: Ma, Eli at the piano end, and Pell, who doesn't want to be here
  const pell = npc('pell', { ...LOOK.townM(4), name: 'Pell' }, sl.bar.x - 1.6, sl.bar.z - 1.6, 0);
  stand(eli, sl.tables[2].x, sl.tables[2].z, ma.pos); eli.play('Sitting_Idle_Loop'); eli.root.position.y = height(eli.pos.x, eli.pos.z) - 0.42;
  P.a.setPos(sl.bar.x, sl.bar.z); P.a.faceNow(ma.pos); ma.faceNow(P.a.pos); pell.faceNow(P.a.pos);
  C.shot({ from: V3(sl.bar.x - 3, height(sl.bar.x, sl.bar.z) + 1.8, sl.bar.z + 2.2), look: () => ma.headPos(), dur: 4, fov: 40 });
  await C.fade(0, 0.8); await E.wait(1);
  await scene([
    ['ma', 'Look at him. All in one piece, mostly.', { to: 'jody', shot: 'close' }],
    ['eli', 'My ankle\'s not in one piece, Ma.', { to: 'ma', shot: 'close' }],
    ['ma', 'Then you\'ll play sitting down. Pell. Show her.', { to: 'pell', shot: 'close' }],
    ['pell', 'Ma, I\'m not supposed to— it\'s a Company book.', { to: 'ma', shot: 'close' }],
    ['ma', 'It\'s a copy, Pell. It\'s paper. Show her.', { to: 'pell', shot: 'close' }],
  ]);
  pell.once('PickUp_Table', { upperOnly: true, fade: 0.2, endAt: 0.6 }); await E.wait(0.6);
  await notebook([], [
    [9, ['jody', 'Ten past four. Window two.']],
    [9, ['pell', 'Forty on a bearer chit. That\'s big for a drop day, I remember it.']],
    [9, ['jody', 'Who\'d you pay?']],
    [9, ['pell', 'I wrote it down. A man. Tall. Hat. I don\'t look at faces, I look at chits.']],
    [9, ['jody', 'A man.']],
    [9, ['pell', 'Yeah. Why? Who were you hoping for?']],
  ]);
  await scene([
    ['ma', 'Ten past four. You and your friend came in here about half past, if I remember. And I do.', { to: 'jody', shot: 'close' }],
    ['jody', 'Mercy.', { to: 'ma', shot: 'ots' }],
    ['ma', 'The tall one with the hair. She had a whiskey and complained about it.', { to: 'jody', shot: 'close' }],
    ['jody', 'Can I keep this?', { to: 'pell', shot: 'ots' }],
    ['pell', 'I\'d rather you burned it.', { to: 'jody', shot: 'close' }],
  ]);
  S.flags.pellLog = true;
  pell.dispose(); delete CAST.pell; eli.dispose(); delete CAST.eli;
  await cutOut();
  // Kett, on the way out
  window.__via = [[sl.inside.x, sl.inside.z], [sd.x, sd.z]];
  await goal(out, 3, 'Head home');
  window.__via = null;
  await kettStreet();
  clearFolk();
  await cutIn(); await C.fade(1, 0.4); dime.setPos(P.a.pos.x + 2, P.a.pos.z + 1, 0); mount(); await C.fade(0, 0.5); await cutOut();
  await homeAgain();
}
async function wreckFight() {
  const w = WRECK;
  const eli = npc('eli', { ...LOOK.townM(7), name: 'Eli' }, WR.post.x, WR.post.z, 0.6); eli.play('Sitting_Idle_Loop'); eli.root.position.y = height(WR.post.x, WR.post.z) - 0.42;
  const foes = [];
  const spots = [[-5.6, -4.4], [-6.8, 0.8], [3.4, -7.2], [7.8, 1.2], [1, 9]];
  spots.forEach(([dx, dz], i) => { const e = new Gunman(LOOK.scav(i + 10), w.x + dx, w.z + dz, { hp: 70, acc: 0.3, dmg: 14, gun: i === 2 ? 'Shotgun_SawedOff' : 'Revolver_3', rusher: i === 4, yaw: rand(0, 6) }); foes.push(e); });
  G.cover = WR.cover.slice();
  await E.until(() => foes.some(e => e.alert) || Math.hypot(P.a.pos.x - w.x, P.a.pos.z - w.z) < 34);
  foes.forEach(e => e.alert = true);
  AU.setMood('combat'); P.draw(true);
  chatter([['scav', 'Rider! We got a rider!', { who: 'Scav' }]]);
  C.obj('Clear out the scavengers'); C.hint('They\'ve got Eli by the truck. Get off the horse and use the crates.', 6);
  await E.until(() => !foes.some(e => e.alive) || !P.alive);
  AU.setMood('none'); C.obj(null); P.draw(false);
  await E.wait(1.5);
  foes.forEach(e => e.dispose()); G.cover.length = 0;
  C.obj('Untie Eli');
  await new Promise(res => P.addInteract({ pos: eli.pos, r: 2.4, label: 'Untie the man by the truck', once: true, fn: res }));
  C.obj(null);
  await cutIn();
  if (P.mounted) P.dismount();
  P.a.setPos(eli.pos.x + 1.3, eli.pos.z + 0.8); P.a.faceNow(eli.pos); P.a.play('Crouch_Idle_Loop', { fade: 0.2 });
  C.two(eli, P.a, { fov: 40 }); await E.wait(0.8);
  await scene([
    ['eli', 'Oh, thank God. Are they— are they all—', { to: 'jody', shot: 'close' }],
    ['jody', 'Yeah. You Eli?', { to: 'eli', shot: 'ots' }],
    ['eli', 'Yeah. Did Ma send you? She sent you.', { to: 'jody', shot: 'close' }],
    ['jody', 'Can you ride?', { to: 'eli', shot: 'ots' }],
    ['eli', 'My ankle\'s, uh. I don\'t know. Not really.', { to: 'jody', shot: 'close' }],
    ['jody', 'Get on the horse.', { to: 'eli', shot: 'ots' }],
  ]);
  await C.fade(1, 0.5);
  standUp(P.a); dime.setPos(P.a.pos.x + 1.6, P.a.pos.z + 1.2, 0); mount(); dime.carry(eli);
  await C.fade(0, 0.5); await cutOut();
  return eli;
}
async function kettStreet() {
  const k = CAST.kett || npc('kett', LOOK.kett, 0, 0); k.root.visible = true;
  const p = P.a.pos; const dir = V3(Math.sign(TOWN.spots.entryEast.x - p.x) || 1, 0, 0);
  k.setPos(p.x + dir.x * 7, p.z - 1.4, -Math.PI / 2); k.faceNow(p);
  await cutIn();
  C.shot({ from: () => P.a.headPos().add(V3(-1.2, 0.1, 1.2)), look: () => k.headPos(), dur: 3, fov: 36 });
  await walkTo(k, p.x + dir.x * 2.2, p.z - 0.4, { face: P.a, speed: 1.2 });
  P.a.faceNow(k.pos); k.faceNow(P.a.pos);
  await scene([
    ['kett', 'Marsh.', { to: 'jody', shot: 'close' }],
    ['jody', 'Sheriff.', { to: 'kett', shot: 'ots' }],
    ['kett', 'Company fella came by my office yesterday. Asking about a crew down at River Bend. Asked how many horses.', { to: 'jody', shot: 'close' }],
    ['jody', 'What\'d you tell him?', { to: 'kett', shot: 'ots' }],
    ['kett', 'I said I don\'t count other people\'s horses. Which is true.', { to: 'jody', shot: 'close' }],
    ['kett', 'But somebody\'s counting them for him, Marsh.', { to: 'jody' }],
    ['jody', 'Yeah.', { to: 'kett', shot: 'ots', dur: 1.2 }],
    ['kett', 'Okay. Well. Go on home, I guess.', { to: 'jody', shot: 'close' }],
  ]);
  S.flags.kettTip = true; S.flags.kettWarned = true;
  walkTo(k, k.pos.x + dir.x * 10, k.pos.z + 3, { speed: 1.2 }).then(() => { k.root.visible = false; });
  await cutOut();
}

// ---------- Sunday ----------
async function proofPell() {
  await scene([
    ['jody', 'The band\'s from window two. Pell wrote down who he paid. Ten past four on drop day. A man. Tall, with a hat.', { to: 'pruitt', shot: 'keep' }],
    ['pruitt', 'Pell says.', { to: 'jody', shot: 'close' }],
    ['jody', 'Ma says Mercy was in the Spoke with me at half past. And she was with me before that.', { to: 'pruitt', shot: 'ots' }],
    ['hettie', 'There. See? Abel. There.', { to: 'pruitt', shot: 'close' }],
  ]);
}
async function proofTeo() {
  await scene([
    ['jody', 'Teo saw somebody at her horse. The night we got back.', { to: 'pruitt', shot: 'keep' }],
    ['teo', 'I drew it.', { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'Teo, buddy, it was dark.', { to: 'teo', shot: 'close' }],
    ['teo', 'He had a hat.', { to: 'pruitt', shot: 'close' }],
    ['lou', 'Everybody\'s got a hat.', { to: 'teo', shot: 'close' }],
    ['teo', 'Mercy doesn\'t.', { to: 'lou', shot: 'close' }],
  ]);
}
async function proofGil() {
  await scene([
    ['jody', 'Gil had a book of chits. Somebody tried to burn it. Forty-four seventy-one\'s in it. Same as the band.', { to: 'pruitt', shot: 'keep' }],
    ['pruitt', 'Gil. The, uh— the fishing fella?', { to: 'jody', shot: 'close' }],
    ['jody', 'Yeah.', { to: 'pruitt', shot: 'ots', dur: 1.2 }],
    ['pruitt', 'So Gil\'s Company. Okay. That\'s Gil, Marsh. That\'s not—', { to: 'jody', shot: 'close' }],
    ['mercy', 'I\'ve never even met Gil.', { to: 'pruitt', shot: 'close' }],
    ...(S.flags.gilTin ? [['lou', 'Was my tin down there? The red one?', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'lou', shot: 'ots', dur: 1.2 }], ['lou', 'Huh.', { to: 'pruitt', shot: 'close', dur: 1.4 }]] : []),
  ]);
}
async function proofKett() {
  await scene([
    ['jody', 'Kett says a Company man knew about River Bend. Yesterday. Mercy\'s been sitting by the wagon since Thursday night.', { to: 'pruitt', shot: 'keep' }],
    ['pruitt', 'Kett works for them, Marsh.', { to: 'jody', shot: 'close' }],
    ['lou', 'Abel. You rode out Thursday. Early.', { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'Up the trail, Lou. You saw me go.', { to: 'lou', shot: 'close' }],
    ['lou', 'Yeah. No, I know.', { to: 'pruitt', shot: 'close' }],
  ]);
}
async function exile() {
  const pr = CAST.pruitt, het = CAST.hettie;
  C.close(pr, { dist: 1.8 }); await E.wait(2.2);
  await scene([
    ['pruitt', 'Okay.', { to: 'jody', shot: 'keep', dur: 1.4 }],
    ['pruitt', 'Okay. I can\'t argue with all that. I can\'t.', { to: 'jody', shot: 'close' }],
    ['mercy', 'So that\'s it?', { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'Merce. Look at Lou. Look at Hettie. They\'re not gonna sleep with you here. Not now. You know that.', { to: 'mercy', shot: 'close' }],
    ['hettie', 'Don\'t you put this on me, Abel—', { to: 'pruitt', shot: 'close', dur: 1.6 }],
    ['pruitt', 'Nobody\'s hurting anybody. I\'m asking her to go.', { to: 'hettie', shot: 'close' }],
    ['mercy', 'Asking.', { to: 'pruitt', shot: 'close', dur: 1.4 }],
    ['pruitt', 'Take Pecos. Take your rifle. I\'m sorry, Merce. I am.', { to: 'mercy', shot: 'close' }],
  ]);
  mercy.faceNow(P.a.pos); P.a.faceNow(mercy.pos);
  await scene([
    ['mercy', 'Marsh.', { to: 'jody', shot: 'close' }],
    ['jody', 'Yeah.', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'Look after Teo.', { to: 'jody', shot: 'close' }],
    ['jody', 'Yeah.', { to: 'mercy', shot: 'ots', dur: 1.4 }],
  ]);
  // she goes to her horse and rides off along the river
  const r = SUNDAY;
  C.shot({ from: V3(r.x - 4, height(r.x, r.z) + 1.8, r.z + 3), look: () => mercy.headPos(), dur: 10, fov: 40 });
  await walkTo(mercy, mHorse.pos.x - 1.2, mHorse.pos.z, { speed: 1.3 });
  mercy.hold('SniperRifle_1'); mHorse.mount(mercy);
  const route = [[r.x + 40, MAP.river(r.x + 40) + 18], [r.x + 120, MAP.river(r.x + 120) + 22], [r.x + 240, MAP.river(r.x + 240) + 24]];
  rideRoute(mHorse, route, { speed: 6 });
  C.shot({ from: V3(r.x + 6, height(r.x, r.z) + 2.6, r.z + 6), look: () => mercy.headPos(), dur: 12, fov: 32 });
  await E.wait(6);
  C.close(P.a, { dist: 2.4 }); await E.wait(3);
  S.flags.mercyAlive = true; S.flags.mercyExiled = true; S.honor += 2;
  await C.fade(1, 2.2);
  if (mHorse.rider) mHorse.dismount(); mercy.hold(null); mercy.root.visible = false; mHorse.root.visible = false; mHorse.setPos(C2.x - 400, C2.z + 300);
}
async function shoot(shown) {
  const pr = CAST.pruitt, het = CAST.hettie, teo = CAST.teo;
  await scene([
    ...(shown ? [['pruitt', 'That\'s it? That\'s— Marsh, that\'s a kid\'s drawing and a guy who fishes.', { to: 'jody', shot: 'close' }]] : [['pruitt', 'Okay.', { to: 'jody', shot: 'close', dur: 1.4 }]]),
    ['pruitt', 'Merce. I\'m sorry. I am.', { to: 'mercy', shot: 'close' }],
    ['mercy', 'Abel. Look at me. I didn\'t—', { to: 'pruitt', shot: 'close', dur: 1.6 }],
  ]);
  // it's quick
  pr.hold('Revolver_1'); pr.play('Pistol_Aim_Neutral', { fade: 0.1 }); pr.faceNow(mercy.pos);
  C.shot({ from: V3(pr.pos.x + 2.6, height(pr.pos.x, pr.pos.z) + 1.5, pr.pos.z + 1.2), look: mercy.headPos().add(V3(0, -0.3, 0)), dur: 2, fov: 40 });
  await E.wait(0.7);
  const m = pr.muzzle(); AU.shot('rev', 4); E.shake = 0.3;
  fx.flash(m); fx.blood(mercy.headPos().add(V3(0, -0.5, 0)), mercy.pos.clone().sub(pr.pos).normalize());
  mercy.play('Death01', { loop: false, fade: 0.08 });
  await E.wait(1.2);
  await scene([['hettie', 'Abel! No— no, no, what did you—', { to: 'pruitt', shot: 'close', dur: 2 }]]);
  // Jody gets to her
  stand(P.a, P.a.pos.x, P.a.pos.z, mercy.pos);
  C.shot({ from: V3(mercy.pos.x - 2.4, height(mercy.pos.x, mercy.pos.z) + 1.0, mercy.pos.z + 1.8), look: mercy.pos.clone().setY(height(mercy.pos.x, mercy.pos.z) + 0.4), dur: 6, fov: 40 });
  await walkTo(P.a, mercy.pos.x + 0.9, mercy.pos.z + 0.5, { run: true, speed: 4.2, face: mercy });
  P.a.play('Fixing_Kneeling', { fade: 0.2 });
  await E.wait(3);
  await scene([['pruitt', 'Somebody had to. Hettie. Somebody had to.', { to: 'hettie', shot: 'close' }]]);
  C.close(P.a, { at: pr, dist: 1.8 }); await E.wait(0.8);
  const k = await C.choice('', ['(Draw on him)', '(Stay with her)'], 6, 1);
  if (k === 0) {
    S.flags.drewOnPruitt = true;
    standUp(P.a); P.a.faceNow(pr.pos); P.draw(true); P.a.play('Pistol_Aim_Neutral', { fade: 0.1 });
    await scene([
      ['pruitt', 'Marsh. Marsh, hey. Put it down.', { to: 'jody', shot: 'close' }],
      ['pruitt', 'Think about Teo. Okay? Think about the kid.', { to: 'jody', shot: 'close' }],
    ]);
    C.close(teo, { at: P.a, dist: 1.8 }); await E.wait(2);
    P.draw(false); P.a.play('Fixing_Kneeling', { fade: 0.3 });
  }
  pr.hold(null); pr.play('Idle_Loop', { fade: 0.3 });
  C.shot({ from: V3(SUNDAY.x - 9, height(SUNDAY.x, SUNDAY.z) + 4, SUNDAY.z + 10), look: mercy.pos.clone().setY(height(mercy.pos.x, mercy.pos.z) + 0.5), dur: 8, fov: 38 });
  await E.wait(4);
  S.flags.mercyAlive = false;
  await C.fade(1, 2.6);
  standUp(P.a);
}
