// CHAPTER VIII: THE LAST ROW
// Morning. The Company is putting Lowgate's people on the lift. Jody's people hit the yard, then ride for the
// north rim, where a gate stands open for the first time in twenty years. Pruitt gets there first.
// What she does at the gate decides the ending; a short playable epilogue follows, then the credits.
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, rideAlong, rideRoute, companion, scene, chatter, cutIn, cutOut, goal, marker, Ally, Mover } from './sx.js';
import { MAP, height, BOXES } from './world.js';
import { SPOTS, CAMP2 } from './places.js';
import { Gunman, Shepherd, fx, TARGETS } from './combat.js';
import { HORSES } from './horse.js';
import { BIKES } from './vehicles.js';
import { HERD } from './wildlife.js';
import { TICKERS, swarm } from './machines.js';
import { TOWN } from './lowgate.js';
import { ROWS, route, shiftRows } from './rows.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { setMode, buildOutside, SP, OUT, walkers as cityWalkers, clearWalkers, TRAIN } from './meridian.js';
import { DLM, dlMark } from './ch6.js';

const CPS = ['morning', 'yard', 'north', 'rows', 'duel', 'gate', 'epilogue'];
let S, P, dime, teo, hs = {};
const H = (x, z) => height(x, z);
const T = MAP.tower, CAMPC = MAP.camp;
const GATE = V3(-120, 0, -1058);           // the gate in the north rim
const GCOR = V3(MAP.gate.x, 0, MAP.gate.z); // the Basin end of the gate corridor
const DUEL = V3(-120, 0, -990);
let clockF = null;
function clock(to, dur) { if (clockF) E.remove(clockF); const a = SKY.tod; const rate = (to - a) / dur; clockF = E.add(dt => { SKY.tod += rate * dt; if ((rate > 0 && SKY.tod >= to) || (rate < 0 && SKY.tod <= to)) { SKY.tod = to; E.remove(clockF); clockF = null; } }); }
function stopClock() { if (clockF) { E.remove(clockF); clockF = null; } }
const F = () => S.flags;
const withTeo = () => !!F().teoBack;
const mercyHere = () => !!(F().mercyAlive && F().mercyExiled);
const kettHere = () => !!F().kettAlly;
const calHere = () => !!F().calStayed;
const implantOut = () => !!F().implantOut;

export default async function chapter8(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp8 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp8', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp8: 0 });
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
  // the implant: gone if Hettie took it out
  if (implantOut()) { P.dl.unlocked = false; P.dl.on = false; P.dl.meter = 0; } else P.dl.unlocked = true;
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'mercy', 'ezra', 'gil', 'kett', 'ma', 'rhodes', 'okafor', 'ruth', 'nell']) if (CAST[k]) CAST[k].root.visible = false;
  for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'mercy', 'kett', 'teo', 'rhodes', 'okafor', 'weller']) { if (!CAST[k]) npc(k, LOOK[k], 0, 0); CAST[k].root.visible = false; CAST[k].hold(null); }
  if (!CAST.nell) npc('nell', { ...LOOK.townF(5), name: 'Nell', height: 1.62 }, 0, 0); CAST.nell.root.visible = false;
  teo = CAST.teo;
  const find = (n, o) => [...HORSES].find(h => h.name === n) || horse(o, 0, 0);
  hs.ash = find('Ash', { name: 'Ash', coat: 'black', blanket: 0x2a2a3a });
  hs.penny = find('Penny', { name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a });
  hs.moth = find('Moth', { name: 'Moth', coat: 'dun', blanket: 0x4a5a3a });
  hs.pecos = find('Pecos', { name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 });
  hs.bess = find('Bess', { name: 'Bess', coat: 'grey', blanket: 0x3a4a5a });
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); h.stopDriver = false; if (h !== dime) { h.root.visible = false; h.setPos(CAMPC.x - 500, CAMPC.z - 500); } }
  BIKES.forEach(b => b.dispose && b.dispose()); [...HERD].forEach(s => s.dispose()); [...TICKERS].forEach(t => t.dispose());
  for (const e of [...G.enemies]) { if (e instanceof Shepherd || e.dispose) e.dispose(); } G.enemies.clear();
  for (const t of [...TARGETS]) if (t instanceof Shepherd) t.dispose();
  G.cover.length = 0; E.fireMul = 0.5;
  rimGate();
  P.canShoot = true; P.draw(false);
  dlMark(); DLM.text = implantOut() ? '' : 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.32;
}
function stand(a, x, z, look, anim = 'Idle_Loop') { a.setPos(x, z); if (look) a.faceNow(look.pos || look); a.play(anim, { fade: 0.1 }); a.walking = false; a.root.visible = true; a.root.position.y = H(x, z); }
function put(a, p, look, anim) { stand(a, p.x, p.z, look, anim); }
function seat(a, x, z, yaw) { a.setPos(x, z, yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = H(x, z) - 0.02; a.walking = false; a.root.visible = true; }
function hideAll(...keys) { for (const k of keys) if (CAST[k]) { CAST[k].root.visible = false; CAST[k].walking = false; } }
function park(h) { if (h.rider) h.dismount(); h.carry && h.carry(null); h.stopDriver = true; h.speed = 0; h.root.visible = false; h.setPos(CAMPC.x - 500, CAMPC.z - 500); setTimeout(() => { h.stopDriver = false; }, 50); }
function mountP() { if (P.mounted !== dime) { if (P.mounted) P.dismount(); P.mount(dime); } if (withTeo() && F().teoSafe) dime.carry(teo); }
const STOPS = [];
function party(a, h, o) { const s = companion(a, h, o); STOPS.push(s); return s; }
function unparty() { while (STOPS.length) STOPS.pop()(); }
const ALLIES = [];
function allies() { for (const k of ['mercy', 'kett', 'cal', 'hettie']) { const a = CAST[k]; if (!a || !a.root.visible) continue; a.hold(k === 'mercy' ? 'SniperRifle_1' : k === 'cal' ? 'Shotgun_SawedOff' : 'Revolver_3'); ALLIES.push(new Ally(a, { acc: k === 'mercy' ? 0.6 : 0.45, dmg: k === 'mercy' ? 70 : 40 })); } }
function noAllies() { while (ALLIES.length) ALLIES.pop().stop(); }
function crew() { return [['hettie', hs.moth], ['mercy', hs.pecos], ['kett', hs.bess], ['cal', hs.penny]].filter(([k]) => k === 'hettie' || (k === 'mercy' && mercyHere()) || (k === 'kett' && kettHere()) || (k === 'cal' && calHere())); }

// ---------- the gate in the north rim ----------
// the rim is one long slab; cut a hole in its north side and hang two steel leaves in it
const RG = { built: false, left: null, right: null, open: 0, glow: null };
function rimGate() {
  if (RG.built) return; RG.built = true;
  let rim = null; E.scene.traverse(o => { if (!rim && o.isMesh && o.geometry?.parameters?.width > 2000 && Math.abs(o.position.z + MAP.rim) < 3) rim = o; });
  const mat = rim ? rim.material : new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 1 });
  const W = 26, HT = 34, x = GATE.x, z = -MAP.rim;
  if (rim) {
    rim.visible = false;
    const L = MAP.rim + (x - W / 2), Rr = MAP.rim - (x + W / 2);
    for (const [cx, w] of [[-MAP.rim + L / 2, L], [x + W / 2 + Rr / 2, Rr]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 70, 4), mat); m.position.set(cx, 35, z); m.castShadow = m.receiveShadow = true; E.scene.add(m); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(W, 70 - HT, 4), mat); top.position.set(x, HT + (70 - HT) / 2, z); E.scene.add(top);
  }
  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4e52, metalness: 0.7, roughness: 0.45 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xc8a020, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); const leaf = new THREE.Mesh(new THREE.BoxGeometry(W / 2, HT, 1.4), steel); leaf.position.set(-s * W / 4, HT / 2, 0); leaf.castShadow = true; g.add(leaf);
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(W / 2 - 1, 0.5, 1.5), stripe); b.position.set(-s * W / 4, 3 + k * 5.6, 0); g.add(b); }
    g.position.set(x + s * W / 2, H(x, z + 3), z + 1.2); E.scene.add(g); if (s < 0) RG.left = g; else RG.right = g;
  }
  // beyond the gate: daylight and a road (a bright backdrop; nobody goes past it in play)
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d');
  const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#f6f2e8'); gr.addColorStop(0.55, '#e8e0cc'); gr.addColorStop(0.56, '#9a9078'); gr.addColorStop(1, '#5a5448'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#3a3830'; c.beginPath(); c.moveTo(110, 256); c.lineTo(126, 142); c.lineTo(130, 142); c.lineTo(146, 256); c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  RG.glow = new THREE.Mesh(new THREE.PlaneGeometry(W, HT), new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false, color: new THREE.Color(1, 1, 1).multiplyScalar(1.4) }));
  RG.glow.position.set(x, H(x, z) + HT / 2, z - 2.4); E.scene.add(RG.glow);
  E.add(() => { const k = RG.open; RG.left.position.x = x - W / 2 - k * (W / 2 - 0.5); RG.right.position.x = x + W / 2 + k * (W / 2 - 0.5); RG.left.children[0].position.x = W / 4; RG.right.children[0].position.x = -W / 4; RG.left.children.slice(1).forEach(b => b.position.x = W / 4); RG.right.children.slice(1).forEach(b => b.position.x = -W / 4); });
  RG.open = 0;
}
function openGate(to, dur) { const a = RG.open; let t = 0; AU.grind(true, 1.4); return new Promise(res => { const f = E.add(dt => { t += dt / dur; RG.open = a + (to - a) * Math.min(1, t); E.shake = Math.max(E.shake, 0.08); if (t >= 1) { E.remove(f); AU.grind(false); res(); } }); }); }

// ======================================================================
const SECTIONS = {
  // ---------------- morning, in the canyon ----------------
  async morning(first) {
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 6.0; clock(7.4, 400); AU.setMood('none'); E.fireMul = 0.4;
    const Fp = SPOTS.campFire;
    dime.root.visible = true; dime.setPos(CAMPC.x - 18, CAMPC.z - 6, 1.4);
    stand(P.a, Fp.x - 1.6, Fp.z + 1.4, Fp);
    if (first) await C.card('CHAPTER VIII', 'The Last Row', '', 3.2);
    stand(CAST.hettie, Fp.x + 1.4, Fp.z + 0.6, P.a.pos);
    if (mercyHere()) { stand(CAST.mercy, Fp.x - 3.4, Fp.z - 1.8, Fp); CAST.mercy.hold('SniperRifle_1'); }
    if (kettHere()) { stand(CAST.kett, Fp.x + 3.6, Fp.z - 2.4, Fp); CAST.kett.hold('Revolver_3'); }
    if (calHere()) stand(CAST.cal, Fp.x + 0.6, Fp.z - 3.2, Fp);
    C.shot({ from: V3(Fp.x + 7, H(Fp.x, Fp.z) + 3, Fp.z + 8), look: V3(Fp.x, H(Fp.x, Fp.z) + 1, Fp.z), dur: 8, fov: 40 });
    await C.fade(0, 2); await E.wait(2.4);
    if (withTeo()) {
      // Teo's bedroll is empty
      await scene([
        ['hettie', 'Jody. Where\'s Teo?', { to: 'jody', shot: 'close' }],
        ['jody', 'What?', { to: 'hettie', shot: 'ots', dur: 1.2 }],
        ['hettie', 'His blanket\'s cold. And there\'s a horse been in. Look. Shod, up the gully and back.', { to: 'jody', shot: 'close' }],
        ...(mercyHere() ? [['mercy', 'Ash throws his left fore. That\'s Ash.', { to: 'jody', shot: 'close' }]] : [['hettie', 'That\'s Ash. He throws that foot. That\'s Abel\'s horse.', { to: 'jody', shot: 'close' }]]),
        () => E.wait(1.2),
        ['jody', 'The lift. He\'s taking him to the lift.', { to: 'hettie', shot: 'ots' }],
      ]);
      F().teoTaken = true;
    } else {
      await scene([
        ['hettie', 'You sleep?', { to: 'jody', shot: 'close' }],
        ['jody', 'No.', { to: 'hettie', shot: 'ots' }],
        ['hettie', 'Me neither.', { to: 'jody', shot: 'close', dur: 1.4 }],
      ]);
    }
    if (kettHere()) await scene([
      ['kett', 'They\'ll be loading people on the lift this morning. Nell\'s in town. Most of Lowgate is.', { to: 'jody', shot: 'close' }],
      ['kett', 'And there\'s the other thing. The north gate.', { to: 'jody', shot: 'close' }],
      ['jody', 'What north gate?', { to: 'kett', shot: 'ots' }],
      ['kett', 'In the rim, past the salvage yard. They open it when they bring the big stuff in. Twenty years I\'ve had the key to a door I never saw open.', { to: 'jody', shot: 'close' }],
      ['kett', 'They brought the walkers in last week. It\'ll be open today. They have to get them out again.', { to: 'jody', shot: 'close' }],
    ]);
    else await scene([
      ['hettie', 'Jody. When they brought those walkers in. They didn\'t come down the lift. They\'re too big.', { to: 'jody', shot: 'close' }],
      ['jody', 'So how?', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'There\'s a gate. North. Everybody says there isn\'t, but Ezra used to say he saw lights on the rim. Big doors.', { to: 'jody', shot: 'close' }],
    ]);
    await scene([
      ...(mercyHere() ? [['mercy', 'So. Lift yard, then north.', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'mercy', shot: 'ots', dur: 1.2 }], ['mercy', 'I mean it\'s a plan. I don\'t like it, Marsh.', { to: 'jody', shot: 'close' }]]
        : [['hettie', 'So what, we go get everybody and then we run for a door we\'ve never seen?', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'hettie', shot: 'ots', dur: 1.2 }], ['hettie', 'Okay. Okay. Just checking.', { to: 'jody', shot: 'close' }]]),
    ]);
    await C.fade(1, 0.6);
    mountP();
    for (const [k, h] of crew()) { const a = CAST[k]; h.root.visible = true; h.setPos(dime.pos.x - 4 - rand(0, 4), dime.pos.z + rand(-4, 4), 1.4); a.setPos(h.pos.x + 1.2, h.pos.z); a.play('Idle_Loop'); party(a, h, { side: k === 'mercy' || k === 'cal' ? 1 : -1, back: 2 + ALLIES.length }); }
    await C.fade(0, 0.6); await cutOut();
    C.hint('The lift yard is past Lowgate, on the far side of the Basin.', 6);
    AU.setMood('ride');
    await goal(V3(T.x + 40, 0, T.z - 70), 18, 'Ride to the lift yard');
  },

  // ---------------- the lift yard ----------------
  async yard(first) {
    await cutIn(); await C.fade(1, 0.5);
    stopClock(); SKY.tod = 8.2; AU.setMood('none');
    unparty();
    const y = TOWN.yard; const gp = y.gate;
    if (P.mounted) P.dismount(); dime.carry(null);
    dime.setPos(T.x + 44, T.z - 72, -0.6);
    stand(P.a, T.x + 34, T.z - 60, V3(T.x, 0, T.z));
    let i = 0; for (const [k, h] of crew()) { park(h); stand(CAST[k], T.x + 36 + i * 1.6, T.z - 63 - i * 1.2, V3(T.x, 0, T.z)); i++; }
    // the yard: people in a pen on the platform, Company men round them; Weller with a clipboard
    const folk = []; for (let k = 0; k < 9; k++) { const a = npc('yf' + k, k % 2 ? LOOK.townF(k + 2) : LOOK.townM(k + 2), 0, 0); stand(a, T.x - 4 + (k % 3) * 2.4, T.z - 3 + Math.floor(k / 3) * 2.2, V3(T.x, 0, T.z - 20)); folk.push(a); }
    if (kettHere()) { const n = CAST.nell; stand(n, T.x + 3.4, T.z + 2.2, V3(T.x, 0, T.z - 20)); folk.push(n); }
    const we = CAST.weller; stand(we, T.x + 6, T.z - 8, V3(T.x, 0, T.z));
    const pr = CAST.pruitt; if (withTeo()) { stand(pr, T.x + 8, T.z - 6, we.pos); stand(teo, T.x + 8.8, T.z - 5, we.pos); }
    C.shot({ from: V3(T.x + 30, H(T.x + 30, T.z - 54) + 2.2, T.z - 54), look: V3(T.x + 2, H(T.x, T.z) + 2, T.z - 2), dur: 8, fov: 34 });
    await C.fade(0, 1.2); await E.wait(3);
    if (withTeo()) {
      C.shot({ from: V3(T.x + 14, H(T.x, T.z) + 1.7, T.z - 14), look: () => pr.headPos(), dur: 6, fov: 26 });
      await scene([
        ['weller', 'That\'s him? He\'s smaller than I thought.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'He\'s thirteen.', { to: 'weller', shot: 'close' }],
        ['weller', 'Right. Okay. Your papers are in the shack. You and the other fella.', { to: 'pruitt', shot: 'close' }],
        ['teo', 'Abel? Where\'s Jody?', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'She\'s coming, buddy. Go with the man.', { to: 'teo', shot: 'close' }],
      ]);
    }
    await scene([
      ...(mercyHere() ? [['mercy', 'I count fourteen. Two on the shack roof.', { to: 'jody', shot: 'close' }]] : [['hettie', 'There\'s so many of them, Jody.', { to: 'jody', shot: 'close' }]]),
      ['jody', 'Get the people off the platform. That\'s all. Then we go.', { to: mercyHere() ? 'mercy' : 'hettie', shot: 'ots' }],
    ]);
    await cutOut();
    // the fight
    const pos = [[T.x + 12, T.z - 30], [T.x - 8, T.z - 28], [T.x + 26, T.z - 12], [T.x - 24, T.z - 16], [T.x + 20, T.z + 8], [T.x - 18, T.z + 10], [T.x + 2, T.z - 18], [T.x + 10, T.z + 18], [T.x - 6, T.z + 24], [T.x + 28, T.z + 22], [T.x - 28, T.z + 26], [T.x + 16, T.z - 20], [y.shack.x - T.x - 1, y.shack.z - T.z + 1], [y.shack.x - T.x + 1.5, y.shack.z - T.z - 1]];
    const foes = pos.map(([x, z], k) => { const g = new Gunman(LOOK.enforcer(90 + k), k < 12 ? x : T.x + x, k < 12 ? z : T.z + z, { hp: 85, acc: 0.3, dmg: 15, gun: k % 3 === 0 ? 'AssaultRifle_1' : 'Pistol_1', yaw: 2.4, rusher: k === 6 || k === 9 }); return g; });
    G.cover.length = 0; for (const [x, z] of [[T.x + 30, T.z - 40], [T.x + 22, T.z - 36], [T.x + 12, T.z - 40], [T.x + 2, T.z - 38], [T.x + 28, T.z - 24], [T.x + 16, T.z - 26], [T.x + 4, T.z - 24], [T.x - 10, T.z - 22], [T.x + 24, T.z - 4], [T.x - 14, T.z - 2]]) G.cover.push({ x, z, side: 0 });
    foes.forEach(g => { g.alert = true; });
    AU.setMood('combat'); P.draw(true); allies();
    C.obj('Clear the lift yard');
    if (withTeo()) { // Pruitt takes the boy and runs for it, north
      pr.hold('Revolver_1'); walkTo(pr, y.breach.x, y.breach.z + 4, { run: true, speed: 4.5 }).then(() => { pr.root.visible = false; });
      walkTo(teo, y.breach.x + 1, y.breach.z + 4, { run: true, speed: 4.5 }).then(() => { teo.root.visible = false; });
      walkTo(we, y.shack.x, y.shack.z + 3, { speed: 4 }).then(() => { we.root.visible = false; });
      chatter([['teo', 'Jody!'], ['jody', 'Teo!']]);
    } else { walkTo(we, y.shack.x, y.shack.z + 3, { speed: 4 }).then(() => { we.root.visible = false; }); }
    folk.forEach(a => a.play('Crouch_Idle_Loop', { fade: 0.3 }));
    await E.until(() => foes.filter(g => g.alive).length <= 4);
    chatter([['kett', 'Nearly. Keep on them.']]);
    await E.until(() => foes.every(g => !g.alive));
    noAllies(); AU.setMood('none'); C.obj(null); await E.wait(1.2);
    foes.forEach(g => g.dispose());
    // the people come down off the platform
    await cutIn();
    folk.forEach(a => a.play('Idle_Loop', { fade: 0.3 }));
    C.shot({ from: V3(T.x + 12, H(T.x, T.z) + 2, T.z - 12), look: V3(T.x, H(T.x, T.z) + 1.4, T.z), dur: 7, fov: 40 });
    if (kettHere()) {
      const n = CAST.nell, k = CAST.kett; stand(k, T.x + 6, T.z - 4, n.pos);
      await walkTo(n, T.x + 5.2, T.z - 3.2, { run: true, speed: 3, face: k });
      await scene([['nell', 'Dad.', { to: 'kett', shot: 'close', dur: 1.3 }], ['kett', 'Yeah. Okay. Okay.', { to: 'nell', shot: 'close' }]]);
    }
    { const h = CAST.hettie; stand(h, T.x + 1.5, T.z - 7.5, V3(T.x, 0, T.z)); stand(P.a, T.x + 2.4, T.z - 9.6, h.pos); h.faceNow(V3(T.x, 0, T.z)); }
    await scene([
      ['hettie', 'Everybody, listen. Listen! There\'s a way out. North. Get on anything with legs.', { to: 'jody', shot: 'close' }],
      ...(withTeo() ? [['jody', 'Pruitt\'s got Teo. He went north.', { to: 'hettie', shot: 'close' }], ['hettie', 'Then go. We\'re right behind you.', { to: 'jody', shot: 'close' }]] : [['jody', 'Pruitt?', { to: 'hettie', shot: 'close' }], ...(mercyHere() ? [['mercy', 'Saw him go. North, with Lou. Riding hard.', { to: 'jody', shot: 'close' }]] : [['hettie', 'Gone. North. Him and Lou.', { to: 'jody', shot: 'close' }]])]),
    ]);
    folk.forEach(a => { a.root.visible = false; });
    await cutOut();
  },

  // ---------------- north across the Flats ----------------
  async north(first) {
    await cutIn(); await C.fade(1, 0.5);
    SKY.tod = 9.0; clock(11.5, 700); AU.setMood('ride');
    dime.root.visible = true; dime.setPos(T.x + 40, T.z - 60, Math.PI); mountP();
    for (const [k, h] of crew()) { const a = CAST[k]; h.root.visible = true; h.setPos(dime.pos.x - 4 - rand(0, 4), dime.pos.z + rand(-4, 4), Math.PI); a.setPos(h.pos.x + 1.2, h.pos.z); a.root.visible = true; party(a, h, { side: k === 'mercy' || k === 'cal' ? 1 : -1, back: 2.5 }); }
    await C.fade(0, 0.6); await cutOut();
    // walkers on the road north, and the wall growing out of the haze
    const ws = [[-420, -200], [-300, -380], [-200, -520]].map(([x, z]) => { const s = new Shepherd(x, z, 0); s.spot.visible = false; s.walkSpeed = 1.8; s.target = V3(x + 60, 0, z + 200); return s; });
    const watch = sweep(ws);
    C.hint('North, to the gate corridor. Keep clear of the walkers.', 6);
    chatter([['hettie', 'How far?'], ['jody', 'Far.']]);
    await goal(V3(GCOR.x, 0, GCOR.z + 30), 16, 'Ride north to the gate corridor');
    watch.stop(); ws.forEach(s => { s.chase = false; }); setTimeout(() => ws.forEach(s => s.dispose()), 15000);
  },

  // ---------------- into the Rows ----------------
  async rows(first) {
    if (first) { await cutIn(); SKY.tod = 11.4; dime.root.visible = true; dime.setPos(GCOR.x, GCOR.z + 24, Math.PI); mountP(); await cutOut(); }
    unparty();
    AU.setMood('rows'); AU.bell(1); setTimeout(() => AU.grind(true), 400); setTimeout(() => AU.grind(false), 9000);
    shiftRows(V3(GCOR.x, 0, GCOR.z - 160), 260, 14);
    const dest = V3(DUEL.x, 0, DUEL.z + 34);
    let pts = route(P.mounted ? P.mounted.pos : P.a.pos, dest) || [[dest.x, dest.z]];
    window.__via = pts.map(p => [p[0], p[1]]);
    C.obj('Get through to the rim');
    if (withTeo()) C.hint('Pruitt went in ahead with Teo. The walls are moving.', 6); else C.hint('The walls are moving. Keep going north.', 6);
    let rm = marker(dest, 0x9ad0ff);
    const tick = setInterval(() => { const np = route(P.mounted ? P.mounted.pos : P.a.pos, dest); if (np) window.__via = np.map(p => [p[0], p[1]]); }, 4000);
    const sw = swarm(5, GCOR.x + 8, GCOR.z - 110, {}); sw.forEach(t => { t.alert = false; });
    await goal(dest, 10, 'Get through to the rim');
    clearInterval(tick); rm(); window.__via = null;
  },

  // ---------------- Pruitt ----------------
  async duel(first) {
    await cutIn(); await C.fade(1, 0.4);
    if (P.mounted) P.dismount(); dime.carry(null); dime.setPos(DUEL.x + 4, DUEL.z + 40, Math.PI);
    stand(P.a, DUEL.x, DUEL.z + 30, V3(DUEL.x, 0, DUEL.z));
    const pr = CAST.pruitt;
    const boss = new Gunman(LOOK.pruitt, DUEL.x - 4, DUEL.z - 12, { hp: implantOut() ? 230 : 300, acc: 0.36, dmg: 17, gun: 'Revolver_1', yaw: 0 });
    boss.frozen = true; boss.a.name = 'Pruitt'; CAST.pruittB = boss.a; pr.root.visible = false;
    if (withTeo()) stand(teo, DUEL.x + 6, DUEL.z - 30, V3(DUEL.x, 0, DUEL.z));
    C.shot({ from: V3(DUEL.x + 3, H(DUEL.x, DUEL.z) + 1.6, DUEL.z + 26), look: () => boss.a.headPos(), dur: 6, fov: 30 });
    await C.fade(0, 0.8); await E.wait(1.4);
    await scene([
      ['pruittB', 'Marsh. Hey.', { to: 'jody', shot: 'keep', who: 'Pruitt' }],
      ['pruittB', 'Okay. Okay, look. I\'m not gonna— can we just talk about it? Like people.', { to: 'jody', shot: 'close', who: 'Pruitt' }],
      ['jody', 'Where\'s Lou?', { to: 'pruittB', shot: 'close' }],
      ['pruittB', 'He went home. Back to town. He got scared, I guess.', { to: 'jody', shot: 'close', who: 'Pruitt' }],
      ...(withTeo() ? [['jody', 'Teo. Walk over here.', { to: 'pruittB', shot: 'close' }], ['pruittB', 'He\'s fine where he is.', { to: 'jody', shot: 'close', who: 'Pruitt' }]] : []),
    ]);
    await cutOut();
    // the fight: the walls keep moving round them
    boss.frozen = false; boss.alert = true; P.draw(true); AU.setMood('combat');
    C.obj('Pruitt');
    let tShift = 3;
    const walls = E.add(dt => { tShift -= dt; if (tShift <= 0) { tShift = rand(9, 13); if (shiftRows(DUEL, 70, 7)) { AU.bell(0.4); AU.grind(true, 0.8); setTimeout(() => AU.grind(false), 6000); } } });
    const taunts = [['Marsh. You still there?'], ['I did look after you. You know that. Twelve years.'], ['You think out there\'s better? You haven\'t seen your file. I have.'], ['Come on out.']];
    let tt = 6, ti = 0;
    const tf = E.add(dt => { tt -= dt; if (tt <= 0 && boss.alive && ti < taunts.length) { tt = rand(9, 14); chatter([['pruittB', taunts[ti++][0]]]); } });
    await E.until(() => !boss.alive);
    E.remove(walls); E.remove(tf); AU.setMood('none'); C.obj(null);
    await E.wait(1.6);
    // he's down, and still talking
    await cutIn();
    const bp = boss.a.pos.clone();
    boss.a.root.visible = false; stand(pr, bp.x, bp.z, P.a.pos, 'Sitting_Idle_Loop'); pr.root.position.y = H(bp.x, bp.z) - 0.05;
    stand(P.a, bp.x + 0.4, bp.z + 2.4, pr.pos, 'Pistol_Aim_Neutral'); P.a.lookAt && P.a.lookAt(pr.headPos(), 1);
    C.shot({ from: V3(bp.x + 2.6, H(bp.x, bp.z) + 1.4, bp.z + 1.4), look: pr.headPos().add(V3(0, -0.2, 0)), dur: 6, fov: 32 });
    await E.wait(1.2);
    await scene([
      ['pruitt', 'Huh.', { to: 'jody', shot: 'keep', dur: 1.4 }],
      ['pruitt', 'Okay.', { to: 'jody', shot: 'close', dur: 1.4 }],
      ['pruitt', 'You want to know what was in mine? My file?', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'pruitt', shot: 'close' }],
      () => E.wait(1.2),
      ['pruitt', 'Yeah. No, that\'s fair.', { to: 'jody', shot: 'close' }],
    ]);
    const k = await C.choice('', ['(Leave him)', '(Shoot him)'], 0);
    if (k === 0) {
      F().pruittLeft = true; S.honor += 1;
      P.draw(false); P.a.play('Idle_Loop', { fade: 0.3 });
      await scene([['jody', 'Somebody\'ll come. Or they won\'t.', { to: 'pruitt', shot: 'close' }], ['pruitt', 'Yeah.', { to: 'jody', shot: 'close', dur: 1.4 }]]);
    } else {
      F().pruittShot = true; S.honor -= 1;
      C.shot({ from: V3(bp.x - 3, H(bp.x, bp.z) + 1.6, bp.z + 3.4), look: P.a.headPos(), dur: 3, fov: 34 });
      await E.wait(0.8); const m = P.a.muzzle ? P.a.muzzle() : P.a.headPos(); fx.flash(m); AU.shot('rev', 2); E.shake = 0.3;
      pr.play('Death01', { loop: false, fade: 0.1 }); await E.wait(2.4);
      P.draw(false);
    }
    boss.dispose();
    if (withTeo()) {
      put(teo, V3(bp.x + 5, 0, bp.z - 6), P.a.pos);
      C.shot({ from: V3(bp.x + 1, H(bp.x, bp.z) + 1.5, bp.z + 4), look: () => teo.headPos(), dur: 6, fov: 34 });
      await walkTo(teo, P.a.pos.x + 0.8, P.a.pos.z - 0.9, { run: true, speed: 3.6, face: P.a });
      await scene([
        ['teo', 'I didn\'t go with him. He said you were coming. I knew you were coming.', { to: 'jody', shot: 'close' }],
        ['jody', 'You okay?', { to: 'teo', shot: 'ots' }],
        ['teo', 'He made me ride in front. My legs hurt.', { to: 'jody', shot: 'close' }],
      ]);
      F().teoSafe = true;
    }
    hideAll('pruitt');
    await C.fade(1, 0.8);
  },

  // ---------------- the gate ----------------
  async gate(first) {
    await cutIn(); await C.fade(1, 0.01);
    SKY.tod = 12.2; stopClock(); AU.setMood('none');
    if (P.mounted) P.dismount(); dime.carry(null);
    const gz = GATE.z + 26;
    stand(P.a, GATE.x + 1, gz, V3(GATE.x, 0, GATE.z));
    dime.root.visible = true; dime.setPos(GATE.x + 4, gz + 3, Math.PI);
    if (withTeo() && F().teoSafe) stand(teo, GATE.x - 1.6, gz + 1.2, V3(GATE.x, 0, GATE.z));
    // everybody catches up: the crew, and a long tail of people from Lowgate
    let i = 0; for (const [k] of crew()) { stand(CAST[k], GATE.x - 4 + i * 2.6, gz + 6 + (i % 2), V3(GATE.x, 0, GATE.z)); i++; }
    const folk = []; for (let k = 0; k < 10; k++) { const a = CAST['yf' + k] || npc('yf' + k, k % 2 ? LOOK.townF(k + 2) : LOOK.townM(k + 2), 0, 0); stand(a, GATE.x - 10 + (k % 5) * 4.4 + rand(-1, 1), gz + 12 + Math.floor(k / 5) * 4, V3(GATE.x, 0, GATE.z)); folk.push(a); }
    if (kettHere()) stand(CAST.nell, GATE.x + 6, gz + 9, V3(GATE.x, 0, GATE.z));
    RG.open = 0.08;
    C.shot({ from: V3(GATE.x - 14, H(GATE.x, gz) + 3, gz + 22), look: V3(GATE.x, H(GATE.x, GATE.z) + 14, GATE.z), dur: 10, fov: 44 });
    await C.fade(0, 1.6); await E.wait(2);
    openGate(0.55, 9);
    await E.wait(4.5);
    C.shot({ from: V3(GATE.x + 2.4, H(GATE.x, gz) + 1.6, gz + 4), look: V3(GATE.x, H(GATE.x, GATE.z) + 6, GATE.z), dur: 8, fov: 38 });
    await E.wait(2.5);
    await scene([
      ...(withTeo() && F().teoSafe ? [['teo', 'Is that outside?', { to: 'jody', shot: 'close' }], ['jody', 'Yeah.', { to: 'teo', shot: 'ots', dur: 1.3 }]] : []),
      ...(mercyHere() ? [['mercy', 'Huh. It\'s just a road.', { to: 'jody', shot: 'close' }]] : [['hettie', 'It\'s just a road.', { to: 'jody', shot: 'close' }]]),
      ...(kettHere() ? [['kett', 'Somebody should go first, I guess.', { to: 'jody', shot: 'close' }]] : []),
      () => E.wait(1),
    ]);
    // her call
    const opts = ['Take everybody out', 'Close it'];
    const observer = !implantOut() && S.honor <= 2;
    if (observer) opts.push('Tell them where you are');
    C.close(P.a, { at: V3(GATE.x, 0, GATE.z), dist: 1.6, fov: 32 });
    const k = await C.choice('', opts);
    const secret = k === 0 && mercyHere() && implantOut() && kettHere() && S.honor >= 4;
    F().ending = k === 0 ? (secret ? 'secret' : 'open') : k === 1 ? 'closed' : 'observer';
    if (k === 0) {
      await scene([
        ['jody', 'Okay. Everybody. Go on.', { to: 'hettie', shot: 'close' }],
        ['hettie', 'And you?', { to: 'jody', shot: 'close' }],
        ['jody', 'I\'ll be right behind you.', { to: 'hettie', shot: 'ots' }],
      ]);
      openGate(1, 6);
      C.shot({ from: V3(GATE.x - 6, H(GATE.x, gz) + 2, gz + 14), look: V3(GATE.x, H(GATE.x, GATE.z) + 4, GATE.z), dur: 14, fov: 40 });
      folk.forEach((a, n) => setTimeout(() => walkTo(a, GATE.x + rand(-6, 6), GATE.z + 4, { speed: 1.2 }), n * 300));
      for (const [kk] of crew()) setTimeout(() => walkTo(CAST[kk], GATE.x + rand(-4, 4), GATE.z + 4, { speed: 1.2 }), 1500);
      await E.wait(7);
      C.close(P.a, { at: V3(GATE.x, 0, GATE.z), dist: 2.2, fov: 30 }); await E.wait(2.4);
      await walkTo(P.a, GATE.x, GATE.z + 6, { speed: 1.2 });
      await C.fade(1, 3);
    } else if (k === 1) {
      await scene([
        ['hettie', 'Jody?', { to: 'jody', shot: 'close' }],
        ['jody', 'Out there they\'ve all got files. In here they don\'t.', { to: 'hettie', shot: 'ots' }],
        ['hettie', 'That\'s Abel talking.', { to: 'jody', shot: 'close' }],
        ['jody', 'I know.', { to: 'hettie', shot: 'ots', dur: 1.4 }],
      ]);
      openGate(0, 8);
      C.shot({ from: V3(GATE.x + 8, H(GATE.x, gz) + 2.4, gz + 10), look: V3(GATE.x, H(GATE.x, GATE.z) + 10, GATE.z), dur: 10, fov: 40 });
      await E.wait(8.5); await C.fade(1, 3);
    } else {
      DLM.text = 'H-T · OBS-04 · LIVE'; DLM.alpha = 0.6; P.dl.on = true;
      C.close(P.a, { dist: 1.3, fov: 28 });
      await scene([
        ['jody', 'Okafor. It\'s Jody. I know you can see this.', { to: null, shot: 'keep', who: 'Jody' }],
        ['jody', 'North gate. I\'ve got the boy. Come and get us.', { to: null, shot: 'keep', who: 'Jody' }],
      ]);
      P.dl.on = false;
      C.shot({ from: V3(GATE.x - 6, H(GATE.x, gz) + 2, gz + 14), look: V3(GATE.x, H(GATE.x, GATE.z) + 4, GATE.z), dur: 10, fov: 40 });
      await scene([['hettie', 'Jody, who are you talking to?', { to: 'jody', shot: 'close' }]]);
      await E.wait(3); await C.fade(1, 3);
    }
    folk.forEach(a => { a.root.visible = false; });
    hideAll('hettie', 'mercy', 'kett', 'cal', 'nell');
  },

  // ---------------- after ----------------
  async epilogue(first) {
    const end = F().ending || 'open';
    await cutIn(); await C.fade(1, 0.01);
    if (end === 'closed') await closedEpilogue();
    else if (end === 'observer') await observerEpilogue();
    else await openEpilogue(end === 'secret');
    await credits(end);
  },
};

// ---------- the walkers in the open ----------
function sweep(list) {
  const st = list.map(s => ({ s, sus: 0, awake: false, home: s.target, t: 0 }));
  const f = E.add(dt => {
    if (E.camMode !== 'follow' || !P.alive) return; const me = P.mounted ? P.mounted.pos : P.a.pos;
    for (const o of st) {
      const s = o.s, d = Math.hypot(me.x - s.pos.x, me.z - s.pos.z);
      if (!o.awake) { const seen = d < 62 && s.sees(me.clone().setY(H(me.x, me.z) + 1.3)); o.sus = clamp(o.sus + (seen ? 0.7 * dt : -0.2 * dt), 0, 1); if (o.sus >= 1) { o.awake = true; o.t = 0; AU.scan(d); AU.setMood('combat'); s.chase = true; s.target = P.mounted || P.a; s.chaseSpeed = 7.4; s.stopAt = 0.5; C.hint('Ride.', 2); } }
      else { o.t += dt; if (d < 4.2) { AU.stomp(1); E.shake = 0.6; P.damage(999, V3(me.x - s.pos.x, 0, me.z - s.pos.z).normalize(), 'body', s); } if (d > 95 || o.t > 30) { o.awake = false; o.sus = 0.2; s.chase = false; s.target = o.home; AU.setMood('ride'); } }
    }
  });
  return { stop() { E.remove(f); } };
}

// ---------- epilogues ----------
// OPEN GATE (and the secret one): Meridian, some months on. Teo has talked. So has Jody.
async function openEpilogue(secret) {
  buildOutside(); setMode('city'); SKY.tod = 17.2; P.noHorse = true; AU.setMood('city');
  OUT.fogK = 0.6; OUT.hemiK = 1.3;
  const plaza = SP.htFront || V3(10, 0, -2719);
  const start = V3(-10.2, 0, -2640);
  put(P.a, start, V3(plaza.x, 0, plaza.z)); P.draw(false); P.canShoot = false; P.dl.unlocked = false;
  const rh = CAST.rhodes; stand(rh, plaza.x - 4, plaza.z + 2, start);
  if (withTeo() || F().teoOutside) stand(teo, plaza.x - 5.4, plaza.z + 1, start);
  if (!window.__epiW) window.__epiW = cityWalkers(LOOK, [[-9.9, -2450], [-9.9, -2740], [9.9, -2450], [9.9, -2740], [-10.5, -2450], [-10.5, -2680]], 10);
  await C.card('', 'Meridian. The spring after.', '', 3);
  C.shot({ from: V3(start.x + 2, 1.6, start.z - 4), look: P.a.headPos(), dur: 6, fov: 40 });
  await C.fade(0, 2); await E.wait(2);
  await cutOut();
  C.obj('Go and meet them');
  await goal(V3(rh.pos.x + 1.6, 0, rh.pos.z + 1.6), 2.4, 'Go and meet them');
  await cutIn();
  rh.faceNow(P.a.pos); P.a.faceNow(rh.pos);
  await scene([
    ['rhodes', 'Hi. You found it.', { to: 'jody', shot: 'close' }],
    ['jody', 'Is it today?', { to: 'rhodes', shot: 'ots' }],
    ['rhodes', 'Two o\'clock. Then you, after him. They said maybe Thursday for you, it depends.', { to: 'jody', shot: 'close' }],
    ...(teo.root.visible ? [
      ['teo', 'I\'ve got a tie. Look. Rhodes did it.', { to: 'jody', shot: 'close' }],
      ['jody', 'It\'s crooked.', { to: 'teo', shot: 'ots' }],
      ['teo', 'It\'s supposed to be.', { to: 'jody', shot: 'close' }],
      ['rhodes', 'It\'s not.', { to: 'teo', shot: 'close', dur: 1.3 }],
      ['teo', 'They found my mom\'s sister. In Callow. She called. She sounds like my mom, kind of.', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah?', { to: 'teo', shot: 'ots', dur: 1.3 }],
    ] : []),
    ['rhodes', 'Are you nervous?', { to: 'jody', shot: 'close' }],
    ['jody', 'No.', { to: 'rhodes', shot: 'ots' }],
    ['rhodes', 'Okay.', { to: 'jody', shot: 'close', dur: 1.3 }],
    ['jody', 'Little bit.', { to: 'rhodes', shot: 'ots' }],
  ]);
  if (secret) {
    // Mercy, at the curb, with Dime
    const m = CAST.mercy; dime.root.visible = true; dime.setPos(plaza.x - 9, plaza.z + 6.4, Math.PI / 2); stand(m, plaza.x - 8, plaza.z + 5, P.a.pos);
    await C.fade(1, 0.4); stand(P.a, plaza.x - 6.2, plaza.z + 3.4, m.pos); m.faceNow(P.a.pos); await C.fade(0, 0.4);
    C.shot({ from: V3(P.a.pos.x + 1.4, 1.6, P.a.pos.z + 1.6), look: () => m.headPos(), dur: 6, fov: 34 });
    await E.wait(2.2);
    await scene([
      ['mercy', 'Marsh.', { to: 'jody', shot: 'close' }],
      ['jody', 'You brought her into the city.', { to: 'mercy', shot: 'ots' }],
      ['mercy', 'She doesn\'t like the trains. I\'ll be here when you\'re done. However long.', { to: 'jody', shot: 'close' }],
      ['jody', 'Could be a while.', { to: 'mercy', shot: 'ots' }],
      ['mercy', 'Go on, then.', { to: 'jody', shot: 'close', dur: 1.6 }],
    ]);
  }
  C.shot({ from: V3(plaza.x - 20, 6, plaza.z + 18), look: V3(plaza.x, 8, plaza.z - 4), dur: 12, fov: 40 });
  if (teo.root.visible) walkTo(teo, plaza.x + 6, plaza.z, { speed: 1 }); walkTo(rh, plaza.x + 6, plaza.z + 1, { speed: 1 }); await E.wait(1); walkTo(P.a, plaza.x + 5, plaza.z + 1.6, { speed: 1 });
  await E.wait(6); await C.fade(1, 3);
  OUT.fogK = 1; OUT.hemiK = 1;
}
// CLOSED COUNTY: the Basin keeps its peace. Lowgate is being rebuilt. Jody wears Kett's star, or Kett does.
async function closedEpilogue() {
  setMode(null); SKY.tod = 18.2; AU.setMood('camp');
  const st = TOWN.street; const sh = TOWN.doors.SHERIFF; const out = sh.z < st.z ? 1 : -1;
  dime.root.visible = true; dime.setPos(st.x1 + 30, st.z, -Math.PI / 2); mountP();
  const het = CAST.hettie; stand(het, -540, st.z + 4, dime.pos, 'Fixing_Kneeling');
  if (kettHere()) stand(CAST.kett, sh.x, sh.z + out * 1.4, V3(sh.x, 0, st.z));
  await C.card('', 'Lowgate. The summer after.', '', 3);
  C.shot({ from: V3(st.x1 + 20, H(st.x1, st.z) + 3, st.z + 8), look: V3(-520, 3, st.z), dur: 8, fov: 42 });
  await C.fade(0, 2); await E.wait(2.5); await cutOut();
  C.obj('Ride into town');
  await goal(V3(-536, 0, st.z + 4), 4, 'Ride into town');
  await cutIn(); if (P.mounted) P.dismount(); stand(P.a, -537, st.z + 6, het.pos); het.play('Idle_Loop', { fade: 0.05 }); het.faceNow(P.a.pos); await E.wait(0.4);
  await scene([
    ['hettie', 'Jody. The new roof leaks. Already. Look.', { to: 'jody', shot: 'close' }],
    ['jody', 'I\'ll get Cal on it.', { to: 'hettie', shot: 'ots' }],
    ['hettie', 'Cal did the roof.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'hettie', shot: 'ots', dur: 1.3 }],
    ['hettie', 'Somebody asked me today what was outside. A kid. New one, off the lift. I said nothing. Same as here, but more of it.', { to: 'jody', shot: 'close' }],
    ['jody', 'Yeah.', { to: 'hettie', shot: 'ots', dur: 1.4 }],
  ]);
  C.shot({ from: V3(-560, H(-560, st.z) + 6, st.z + 16), look: V3(-536, 2, st.z), dur: 10, fov: 40 }); await E.wait(5);
  await C.fade(1, 3);
}
// THE OBSERVER: back in the Company's building. Clean clothes. A screen with the Basin on it.
async function observerEpilogue() {
  buildOutside(); setMode('inside', 'archive'); SKY.tod = 21;
  const ok = CAST.okafor; const scr = V3(2009.5, 0, -2397.8);
  put(P.a, V3(scr.x - 0.8, 0, scr.z + 3.6), scr); P.draw(false); P.dl.on = false;
  stand(ok, scr.x + 1.2, scr.z + 3.3, P.a.pos);
  await C.card('', 'Meridian. Later.', '', 3);
  C.shot({ from: V3(scr.x - 2.6, 1.6, scr.z + 6), look: V3(scr.x, 1.4, scr.z + 2), dur: 8, fov: 38 });
  await C.fade(0, 2); await E.wait(2);
  await scene([
    ['okafor', 'You look tired. You should take a few days.', { to: 'jody', shot: 'close' }],
    ['jody', 'Where\'s Teo?', { to: 'okafor', shot: 'ots' }],
    ['okafor', 'Somewhere nice. I mean it. It\'s nice.', { to: 'jody', shot: 'close' }],
    ['okafor', 'There\'s a new posting, when you\'re ready. Not the Basin, that\'s done. Somewhere else.', { to: 'jody', shot: 'close' }],
    ['jody', 'Same as before?', { to: 'okafor', shot: 'ots' }],
    ['okafor', 'Same as before. You won\'t remember this part, obviously.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'okafor', shot: 'ots', dur: 1.6 }],
  ]);
  C.close(P.a, { dist: 1.2, fov: 28 }); await E.wait(4);
  await C.fade(1, 3);
}

// ---------- credits ----------
async function credits(end) {
  setMode(null); C.letterbox(false); C.hud(false);
  const titles = { open: 'OPEN GATE', secret: 'OPEN GATE', closed: 'CLOSED COUNTY', observer: 'THE OBSERVER' };
  await C.card('', titles[end] || 'THE END', end === 'secret' ? 'with Mercy' : '', 4);
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;background:#000;color:#d8d0c0;font:16px/2 Georgia,serif;text-align:center;overflow:hidden;z-index:50;letter-spacing:.06em';
  const roll = document.createElement('div'); roll.style.cssText = 'position:absolute;left:0;right:0;top:100%';
  roll.innerHTML = [
    '<div style="font-size:42px;letter-spacing:.3em;margin-bottom:40px">GLASS COUNTY</div>',
    '<div style="opacity:.7">A story in eight chapters</div><br><br>',
    'Jody Marsh', 'Mercy Lund', 'Abel Pruitt', 'Hettie Vance', 'Cal Odum', 'Teo Ferrer', 'Amos Kett', 'Delia Brandt', 'Imani Rhodes', 'Sabine Okafor', 'Lou', 'and Dime',
    '<br><br><div style="opacity:.7">Characters and animations from the Quaternius Universal Animation Library and Ultimate Modular characters</div>',
    '<div style="opacity:.7">Textures from Poly Haven</div>', '<div style="opacity:.7">Built on three.js</div>',
    '<br><br><br><div style="opacity:.5">Thanks for playing.</div>',
  ].map(l => l.startsWith('<') ? l : `<div>${l}</div>`).join('');
  el.appendChild(roll); document.body.appendChild(el);
  const t0 = performance.now(); const H0 = innerHeight;
  await new Promise(res => { const step = () => { const y = (performance.now() - t0) / 1000 * 42; roll.style.transform = `translateY(${-y}px)`; if (y > H0 + roll.offsetHeight + 40 || BOT() && y > 200) return res(); requestAnimationFrame(step); }; step(); });
  el.remove();
  SAVE.set({ cp8: 0, finished: true, ending: end });
}
const BOT = () => !!window.__onChoice;
