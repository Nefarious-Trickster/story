// CHAPTER II: LOWGATE
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, turnTo, rideRoute, rideAlong, Mover, companion, scene, chatter, cutIn, cutOut, Ally, waitNear, goal, marker, timeTo } from './sx.js';
import { MAP, height } from './world.js';
import { SPOTS } from './places.js';
import { prop } from './assets.js';
import { Gunman, fx, TARGETS, pan } from './combat.js';
import { HORSES } from './horse.js';
import { Biker, BIKES } from './vehicles.js';
import { TOWN } from './lowgate.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';
import { free } from './nav.js';
import { clearTo } from './camguard.js';

const CPS = ['briefing', 'ride', 'street', 'saloon', 'debt', 'scout', 'dusk', 'meet', 'raid', 'crate', 'chase', 'home'];
let S, P, dime, mercy, mHorse, crew = {};
const ST = () => TOWN.street;

export default async function chapter2(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp2 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp2', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp2: 0 });
}

async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

function setup() {
  mercy = CAST.mercy || npc('mercy', LOOK.mercy, 0, 0);
  mercy.root.visible = true; mercy.hold('SniperRifle_1', { scale: 0.7, rot: [0, Math.PI / 2, Math.PI / 2], pos: [0.12, 0.02, -0.02] });
  mHorse = [...HORSES].find(h => h.name === 'Pecos') || horse({ name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 }, 0, 0);
  for (const k of ['pruitt', 'cal', 'ezra', 'hettie', 'lou']) if (!CAST[k]) npc(k, LOOK[k], 0, 0);
  for (const k of ['pruitt', 'cal', 'ezra', 'hettie', 'lou']) CAST[k].root.visible = true;
  crew.pH = [...HORSES].find(h => h.name === 'Ash') || horse({ name: 'Ash', coat: 'black', blanket: 0x2a2a3a }, 0, 0);
  crew.cH = [...HORSES].find(h => h.name === 'Penny') || horse({ name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a }, 0, 0);
  crew.eH = [...HORSES].find(h => h.name === 'Moth') || horse({ name: 'Moth', coat: 'dun', blanket: 0x4a5a3a }, 0, 0);
  // keep the crew horses out of the way until they're needed
  for (const h of [crew.pH, crew.cH, crew.eH]) h.setPos(SPOTS.hitch.x - 3, SPOTS.hitch.z + rand(-6, 6), 1.4);
}
function campPositions() {
  const c = MAP.camp;
  CAST.pruitt.setPos(SPOTS.pruittTable.x + 0.9, SPOTS.pruittTable.z - 0.8, Math.PI); CAST.pruitt.play('Idle_Loop');
  CAST.cal.setPos(SPOTS.cards.x + 1.1, SPOTS.cards.z - 0.4, 0); CAST.cal.faceNow(SPOTS.cards); CAST.cal.play('Idle_Loop');
  CAST.ezra.setPos(SPOTS.wagon.x + 2.4, SPOTS.wagon.z - 1.6, 0); CAST.ezra.faceNow(SPOTS.campFire); CAST.ezra.play('Idle_FoldArms_Loop');
  CAST.hettie.setPos(SPOTS.workshop.x + 0.6, SPOTS.workshop.z, 0); CAST.hettie.faceNow(V3(SPOTS.workshop.x + 2, 0, SPOTS.workshop.z)); CAST.hettie.play('Fixing_Kneeling');
  CAST.lou.setPos(c.x + 6.8, c.z - 5.2, 0); CAST.lou.faceNow(V3(c.x + 6, 0, c.z - 6)); CAST.lou.play('Idle_Lantern_Loop');
}
function hideCrew(on) { for (const k of ['pruitt', 'cal', 'ezra']) CAST[k].root.visible = !on; }
function hideCamp(on) { for (const k of ['hettie', 'lou']) CAST[k].root.visible = !on; }

// ---------- townsfolk: people going about their afternoon ----------
let folk = [];
function townsfolk(n, night = false) {
  clearFolk(); const st = ST();
  for (let i = 0; i < n; i++) {
    const spec = i % 3 === 2 ? LOOK.townF(i) : LOOK.townM(i);
    const side = i % 2 ? 1 : -1; const x = st.x0 + 25 + ((i * 37) % (st.x1 - st.x0 - 40)); const z = st.z + side * (st.half - 0.6 + rand(-0.3, 0.6));
    const a = npc('folk' + i, spec, x, z, side > 0 ? Math.PI / 2 : -Math.PI / 2); folk.push(a);
    if (i % 4 === 3 || night) { a.play(['Idle_Loop', 'Idle_FoldArms_Loop', 'Idle_Rail_Loop', 'Idle_Talking_Loop'][i % 4]); continue; }
    (async () => { // stroll up and down the boardwalk, stop now and then
      while (folk.includes(a)) {
        const tx = clamp(a.pos.x + rand(-40, 40), st.x0 + 15, st.x1 - 5);
        await walkTo(a, tx, z + rand(-0.3, 0.3), { speed: rand(1.0, 1.4) });
        if (!folk.includes(a)) return; a.play(Math.random() < 0.5 ? 'Idle_Loop' : 'Idle_FoldArms_Loop'); await E.wait(rand(2, 7));
      }
    })();
  }
}
function clearFolk() { for (const a of folk) { a.walking = false; a.dispose(); } folk = []; }

// ======================================================================
const SECTIONS = {
  // ---------------- the plan, at camp ----------------
  async briefing() {
    const c = MAP.camp; SKY.tod = 14.6; E.fireMul = 0.3; AU.setMood('none');
    campPositions(); hideCrew(false); hideCamp(false);
    P.mounted && P.dismount();
    dime.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z + 1.5, 1.4); mHorse.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z - 1.5, 1.4);
    mercy.setPos(SPOTS.pruittTable.x - 2.2, SPOTS.pruittTable.z - 2.4, 0.7); mercy.play('Idle_FoldArms_Loop');
    P.a.setPos(SPOTS.pruittTable.x + 0.4, SPOTS.pruittTable.z - 3.2, 0); P.a.faceNow(CAST.pruitt.pos); P.draw(false);
    await cutIn();
    await C.card('CHAPTER II', 'Lowgate', '', 3.2);
    await C.card('', 'Eight days later', '', 2.2);
    AU.setMood('camp');
    const pr = CAST.pruitt, cal = CAST.cal;
    C.shot({ from: V3(c.x - 8, height(c.x - 8, c.z + 4) + 2.2, c.z + 4), to: V3(c.x - 6.5, height(c.x - 6.5, c.z + 6) + 1.9, c.z + 6), look: () => pr.headPos(), dur: 6, fov: 38 });
    await C.fade(0, 2);
    walkTo(cal, SPOTS.pruittTable.x + 2.6, SPOTS.pruittTable.z - 2.2, { face: pr });
    await E.wait(3);
    pr.faceNow(P.a.pos); mercy.faceNow(pr.pos);
    await scene([
      ['pruitt', 'Okay. So. You two go in early.', { to: 'jody', shot: 'close' }],
      ['jody', 'How early?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Now. Now-ish. Have a drink, look around. Don\'t look around like you\'re looking around.', { to: 'jody' }],
      ['mercy', 'How do you look around without looking around?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'You know what I mean. Ma Brandt has the guard list. She\'ll want something for it, she always wants something.', { to: 'mercy' }],
      ['jody', 'What\'s she want?', { to: 'pruitt' }],
      async () => { pr.once('Interact', { upperOnly: true }); await E.wait(0.7); AU.click(); },
      ['pruitt', 'I don\'t know, Marsh, that\'s— you\'ll find out. Scrip, probably. Here. That\'s twenty. Don\'t give her twenty.', { to: 'jody', shot: 'two', cam: { dist: 4 } }],
      ['cal', 'Can I go?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'You\'re coming tonight. With me and Ezra.', { to: 'cal' }],
      ['cal', 'I could go now though.', { to: 'pruitt' }],
      ['pruitt', 'Kett knows your face, Cal. You punched his deputy.', { to: 'cal', shot: 'close' }],
      ['cal', 'That was— he fell.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'He fell on your hand. Okay.', { to: 'cal', shot: 'keep' }],
      ['pruitt', 'Midnight, by the yard fence, the side away from town. The lift comes down around then.', { to: 'jody', shot: 'close' }],
      ['mercy', 'Around midnight.', { to: 'pruitt' }],
      ['pruitt', 'Around. It\'s a lift, it\'s not a train.', { to: 'mercy' }],
      ['jody', 'Okay.', { to: 'pruitt', shot: 'ots' }],
      async () => { await E.wait(0.6); },
      ['pruitt', 'And Marsh. Nobody gets killed in town. Kett\'s alright. I mean it.', { to: 'jody', shot: 'close', cam: { dist: 1.7 } }],
      ['jody', 'Yeah.', { to: 'pruitt', shot: 'keep' }],
    ]);
    S.flags.scrip = 20;
    await cutOut();
    C.obj('Get on Dime');
    await new Promise(res => P.addInteract({ pos: dime.pos, r: 2.8, label: 'Ride out', once: true, fn: res }));
    P.clearInteracts();
  },

  // ---------------- the ride to Lowgate ----------------
  async ride(first) {
    if (first) { SKY.tod = 14.8; campPositions(); }
    P.mounted || P.mount(dime); mHorse.rider || mHorse.mount(mercy); mercy.setYaw(mHorse.yaw);
    AU.setMood('ride'); timeTo(15.6, 300);
    C.obj('Ride to Lowgate with Mercy');
    const legs = [[528, 446], [430, 352], [318, 262], [255, 140], [80, 170], [-200, 230], [-420, 284]];
    const stop = rideAlong(mHorse, P, 1, 2);
    const talks = [
      { at: 0.12, l: [['mercy', 'You ever been in the Office?'], ['jody', 'Once. To fix my claim.'], ['mercy', 'What\'s it like?'], ['jody', 'Cold. They keep it cold in there.'], ['mercy', 'On purpose?'], ['jody', 'I guess. There\'s a machine that does it.'], ['mercy', 'Huh.']] },
      { at: 0.32, l: [['mercy', 'Pruitt said nobody gets killed.'], ['jody', 'Yeah.'], ['mercy', 'He looked at me when he said it.'], ['jody', 'He looked at everybody.'], ['mercy', 'He looked at me longer.'], ['jody', 'You shot a guy at the salvage.'], ['mercy', 'He was gonna shoot you!'], ['jody', 'I know. I\'m just saying, that\'s why.']] },
      { at: 0.55, l: [['mercy', 'Ma Brandt still owes me a book.'], ['jody', 'What book?'], ['mercy', 'I don\'t know, she never gave it to me. That\'s the problem.'], ['jody', 'So how do you know she owes you?'], ['mercy', 'She said. She said, "I owe you a book, Lund."'], ['jody', 'When was this?'], ['mercy', '…Two years ago. About.']] },
      { at: 0.78, l: [['mercy', 'What are you gonna do with your share?'], ['jody', 'Of what?'], ['mercy', 'Tonight.'], ['jody', 'I don\'t know. Hettie wants a new— the thing for Dime\'s knee.'], ['mercy', 'That\'s Dime\'s share.'], ['jody', 'Yeah, well. She does the work.']] },
    ];
    let li = 1, ti = 0, rm = marker(V3(legs[1][0], 0, legs[1][1])); const total = 1250;
    const tick = E.add(() => {
      const p = dime.pos; const L = legs[li];
      if (Math.hypot(p.x - L[0], p.z - L[1]) < 30 && li < legs.length - 1) { li++; rm(); rm = marker(V3(legs[li][0], 0, legs[li][1])); }
      const prog = 1 - Math.hypot(p.x + 420, p.z - 284) / total;
      if (ti < talks.length && prog > talks[ti].at && !C._talking) { C._talking = true; chatter(talks[ti++].l).then(() => C._talking = false); }
    });
    window.__via = legs.slice(1, -1).map(v => v.slice());
    await waitNear(V3(-420, 0, 284), 16);
    E.remove(tick); rm(); stop(); C.obj(null); window.__via = null;
    await E.until(() => !C._talking);
  },

  // ---------------- into town; Kett ----------------
  async street(first) {
    const st = ST();
    if (first) { SKY.tod = 15.6; P.mounted || P.mount(dime); dime.setPos(-420, 284, -1.4); mHorse.setPos(-418, 288, -1.4); mHorse.rider || mHorse.mount(mercy); }
    hideCrew(true); hideCamp(true);
    townsfolk(12);
    await cutIn();
    P.autoRide = () => ({ speed: 0, turn: 0 }); await E.until(() => dime.speed < 0.5); P.autoRide = null;
    // establishing: the street from the east end
    C.shot({ from: V3(st.x1 + 8, height(st.x1 + 8, st.z + 4) + 3.2, st.z + 4), to: V3(st.x1 + 2, height(st.x1 + 2, st.z + 3) + 2.6, st.z + 3), look: V3(-540, 5, st.z), dur: 7, fov: 46 });
    AU.setMood('none');
    await E.wait(4.5);
    // hitch at the feed store rail
    const rail = TOWN.doors['FEED & SEED'].clone(); rail.z += 3.4;
    dime.setPos(rail.x + 1.5, rail.z + 1.2, Math.PI / 2); mHorse.setPos(rail.x - 2, rail.z + 1.4, Math.PI / 2);
    P.dismount(); mHorse.dismount();
    P.a.setPos(rail.x + 1.5, rail.z + 3, -Math.PI / 2); mercy.setPos(rail.x - 1, rail.z + 3.2, -Math.PI / 2); mercy.play('Idle_Loop');
    await scene([
      ['mercy', 'Smells like noodles.', { to: 'jody', shot: 'two', cam: { dist: 3.6 } }],
      ['jody', 'It always smells like noodles.', { to: 'mercy', shot: 'keep' }],
      ['mercy', 'Yeah, but today I want noodles.', { to: 'jody' }],
    ]);
    await cutOut();
    P.canShoot = false; P.draw(false);
    C.obj('Find Ma Brandt at the Silver Spoke');
    C.hint('Guns stay holstered in town.', 5);
    const stopF = followMe(mercy, 2.4);
    const kett = npc('kett', LOOK.kett, -530, st.z + 6, Math.PI / 2); kett.play('Idle_Loop');
    // Kett finds them halfway down the street
    window.__goal = V3(-508, 0, st.z); await E.until(() => P.a.pos.x < -505); window.__goal = null;
    stopF();
    await cutIn();
    const kx = P.a.pos.x - 3.2, kz = st.z + 0.5;
    kett.setPos(kx - 3, kz + 2, Math.PI / 2);
    mercy.setPos(P.a.pos.x + 0.6, P.a.pos.z + 1.6, -Math.PI / 2);
    walkTo(kett, kx, kz, { face: P.a });
    C.shot({ from: () => P.a.headPos().add(V3(1.1, 0.1, -1.4)), look: () => kett.headPos(), dur: 3, fov: 36 });
    await E.wait(2.4);
    P.a.faceNow(kett.pos); mercy.faceNow(kett.pos); kett.faceNow(P.a.pos);
    await scene([
      ['kett', 'Marsh.', { to: 'jody', shot: 'keep' }],
      ['jody', 'Sheriff.', { to: 'kett', shot: 'close' }],
      ['kett', 'Lund.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'Hi, Amos.', { to: 'kett', shot: 'close' }],
      ['kett', 'You two here to drink or you here for trouble?', { to: 'jody', shot: 'ots' }],
      ['jody', 'Drink.', { to: 'kett' }],
      ['kett', 'Okay.', { to: 'jody', shot: 'keep', dur: 1.4 }],
      ['kett', 'It\'s a Thursday.', { to: 'jody', shot: 'close' }],
      ['jody', 'Is there a rule about Thursdays?', { to: 'kett', shot: 'ots' }],
      ['kett', 'No. No rule. Lift\'s coming tonight, is all. I got four Company boys sleeping in my jail \'cause the hotel\'s full, and they snore, and I\'m not in a real good mood.', { to: 'jody', shot: 'close' }],
      ['mercy', 'Sorry to hear that.', { to: 'kett', shot: 'close' }],
      ['kett', 'Yeah.', { to: 'mercy', shot: 'keep' }],
      async () => { kett.lookAt(P.a, 1); await E.wait(0.8); },
      ['kett', 'You keep that in the holster in town, okay? I\'d have to write it up. I hate writing things up.', { to: 'jody', shot: 'two', cam: { dist: 4.2 } }],
      ['jody', 'Okay.', { to: 'kett', shot: 'ots' }],
      ['kett', 'Alright. Ma\'s open.', { to: 'jody', shot: 'close' }],
    ]);
    walkTo(kett, TOWN.doors.SHERIFF.x, TOWN.doors.SHERIFF.z + 1, { speed: 1.2 }).then(() => kett.dispose());
    C.shot({ from: () => P.a.headPos().add(V3(-1.6, 0.05, 1.2)), look: () => kett.headPos(), dur: 5, fov: 40 });
    await E.wait(2.5);
    mercy.faceNow(P.a.pos); P.a.faceNow(mercy.pos);
    await scene([
      ['mercy', 'Four Company boys.', { to: 'jody', shot: 'close' }],
      ['jody', 'Plus the yard.', { to: 'mercy' }],
      ['mercy', 'Plus Kett.', { to: 'jody' }],
      ['jody', 'Pruitt says Kett\'s fine.', { to: 'mercy' }],
      ['mercy', 'Pruitt says a lot of stuff.', { to: 'jody', shot: 'keep' }],
    ]);
    await cutOut();
  },

  // ---------------- Ma Brandt ----------------
  async saloon(first) {
    const sl = TOWN.saloon;
    if (first) { SKY.tod = 16.0; townsfolk(12); P.canShoot = false; P.a.setPos(-525, ST().z, -Math.PI / 2); mercy.setPos(-523, ST().z + 1.5, -Math.PI / 2); hideCrew(true); hideCamp(true); }
    const stopF = followMe(mercy, 2.4);
    const ma = CAST.ma || npc('ma', LOOK.ma, sl.barTender.x, sl.barTender.z, 0);
    ma.setPos(sl.barTender.x, sl.barTender.z, -Math.PI / 2); ma.play('Idle_Loop');
    const pat = [npc('pat0', LOOK.townM(5), sl.tables[1].x + 0.9, sl.tables[1].z, -Math.PI / 2), npc('pat1', LOOK.townM(6), sl.tables[3].x - 0.9, sl.tables[3].z, Math.PI / 2), npc('pat2', LOOK.townF(2), sl.tables[3].x, sl.tables[3].z + 0.9, Math.PI)];
    pat.forEach((a, i) => { a.play('Sitting_Idle_Loop'); a.root.position.y -= 0.02; });
    await goal(sl.door, 2.2, 'Find Ma Brandt at the Silver Spoke');
    window.__goal = V3(sl.bar.x, 0, sl.bar.z); await E.until(() => sl.isInside(P.a.pos) && Math.abs(P.a.pos.z - sl.z) < sl.d / 2 - 2.5); window.__goal = null;
    stopF();
    await cutIn(); AU.setMood('camp');
    P.a.setPos(sl.bar.x, sl.bar.z - 0.6, Math.PI / 2); mercy.setPos(sl.bar.x - 0.1, sl.bar.z + 0.9, Math.PI / 2);
    P.a.faceNow(ma.pos); mercy.faceNow(ma.pos); ma.faceNow(P.a.pos);
    C.shot({ from: V3(sl.x - 3, 1.8, sl.z + 4), look: () => ma.headPos(), dur: 4, fov: 40 });
    await E.wait(1.2);
    await scene([
      ['ma', 'Lund. Marsh. Sit, sit.', { to: 'jody', shot: 'keep' }],
      ['mercy', 'You owe me a book.', { to: 'ma', shot: 'close' }],
      ['ma', 'I do owe you a book. I don\'t have it yet.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'It\'s been two years.', { to: 'ma' }],
      ['ma', 'It\'s a good book, these things take time. What are you drinking?', { to: 'jody' }],
      ['jody', 'Whatever\'s not chicory.', { to: 'ma', shot: 'ots' }],
      ['ma', 'Then it\'s whiskey or water, and the water\'s a scrip.', { to: 'jody', shot: 'close' }],
      ['jody', 'Water\'s a scrip?', { to: 'ma' }],
      ['ma', 'It\'s Thursday.', { to: 'jody', shot: 'keep' }],
      async () => { ma.once('PickUp_Table', { fade: 0.2 }); await E.wait(1.4); P.a.once('Consume', { upperOnly: true }); await E.wait(1.2); },
      ['jody', 'Pruitt says you\'ve got a list.', { to: 'ma', shot: 'ots' }],
      ['ma', 'I\'ve got a lot of lists.', { to: 'jody', shot: 'close' }],
      ['jody', 'The one for tonight.', { to: 'ma' }],
      ['ma', 'Mm. That one\'s expensive.', { to: 'jody' }],
      ['jody', 'How expensive?', { to: 'ma' }],
      ['ma', 'Thirty.', { to: 'jody', shot: 'keep', dur: 1.4 }],
      ['jody', 'We\'ve got twenty.', { to: 'ma', shot: 'close' }],
      ['ma', 'Then you\'ve got twenty and I\'ve got the list.', { to: 'jody', shot: 'close' }],
      ['mercy', 'Ma.', { to: 'ma', shot: 'close', dur: 1.2 }],
      ['ma', 'Okay. Okay. There\'s a fella in the noodle place, Dutch Wick. He\'s owed me eleven since spring. You get me my eleven and I\'ll call it even.', { to: 'mercy' }],
      ['jody', 'Even with the twenty.', { to: 'ma', shot: 'ots' }],
      ['ma', 'The twenty and the eleven. That\'s thirty-one, I\'m being generous.', { to: 'jody', shot: 'close' }],
      ['jody', 'That\'s— okay.', { to: 'ma' }],
      ['ma', 'Don\'t break anything in there. Lin just got new bowls.', { to: 'jody', shot: 'keep' }],
    ]);
    await cutOut();
    pat.forEach(a => a.dispose());
  },

  // ---------------- Dutch Wick and his eleven ----------------
  async debt(first) {
    const st = ST(); const nd = TOWN.doors.NOODLES;
    if (first) { SKY.tod = 16.4; townsfolk(12); P.canShoot = false; P.a.setPos(TOWN.saloon.door.x, TOWN.saloon.door.z, 0); mercy.setPos(TOWN.saloon.door.x + 1.2, TOWN.saloon.door.z, 0); hideCrew(true); hideCamp(true); }
    if (!CAST.ma) { const sl = TOWN.saloon; npc('ma', LOOK.ma, sl.barTender.x, sl.barTender.z, -Math.PI / 2).play('Idle_Loop'); }
    const stopF = followMe(mercy, 2.6);
    // Wick eats on the boardwalk outside the noodle place; his friend leans on the post
    const wp = V3(nd.x + 2.2, 0, nd.z + 1.6);
    const wick = npc('wick', { ...LOOK.townM(7), name: 'Dutch' }, wp.x, wp.z, 0); wick.play('Sitting_Idle_Loop');
    const stool = prop('folding_wooden_stool', 1); stool.position.set(wp.x, height(wp.x, wp.z), wp.z - 0.15); E.scene.add(stool);
    const tb = prop('wooden_picnic_table', 0.55); tb.position.set(wp.x, height(wp.x, wp.z + 1.0), wp.z + 1.0); E.scene.add(tb);
    const pal = npc('pal', { ...LOOK.townM(8), name: 'Hob' }, wp.x - 2.4, wp.z + 0.4, Math.PI / 2); pal.play('Idle_Rail_Loop');
    await goal(wp, 3.2, 'Collect Dutch Wick\'s debt at the noodle place');
    stopF();
    await cutIn();
    P.a.setPos(wp.x + 0.6, wp.z + 2.6, Math.PI); P.a.faceNow(wick.pos); mercy.setPos(wp.x - 0.9, wp.z + 3.4, Math.PI); mercy.faceNow(wick.pos);
    await scene([
      ['jody', 'Dutch.', { to: 'wick', shot: 'ots' }],
      ['wick', 'No.', { to: 'jody', shot: 'close' }],
      ['jody', 'I didn\'t say anything yet.', { to: 'wick', shot: 'ots' }],
      ['wick', 'You\'re gonna say Ma. You\'ve got a Ma face on.', { to: 'jody', shot: 'close' }],
      ['jody', 'Eleven, Dutch.', { to: 'wick' }],
      ['wick', 'I don\'t have eleven. I have, like… four? And these noodles, which I paid for.', { to: 'jody' }],
      ['pal', 'He doesn\'t have it.', { to: 'jody', shot: 'close' }],
      ['jody', 'I heard him.', { to: 'pal' }],
    ]);
    C.ots(P.a, wick, { fov: 34 });
    const c = await C.choice('', ['Take the four. Cover the rest yourself.', 'Lean on him.']);
    if (c === 0) {
      S.honor += 1; S.flags.wickCovered = true; S.flags.scrip = (S.flags.scrip ?? 20) - 7;
      await scene([
        ['jody', 'Give me the four.', { to: 'wick', shot: 'close' }],
        ['wick', '…Really?', { to: 'jody', shot: 'close' }],
        ['jody', 'Before I change my mind.', { to: 'wick' }],
        async () => { wick.once('Interact', { upperOnly: true }); await E.wait(1); AU.click(); },
        ['wick', 'Okay. Okay, thanks, Marsh. I mean it.', { to: 'jody' }],
      ]);
      await cutOut();
      walkTo(mercy, P.a.pos.x - 1.2, P.a.pos.z + 1.2, { face: P.a });
      chatter([['mercy', 'That was your money.'], ['jody', 'Yeah.'], ['mercy', 'That was your coffee money.'], ['jody', 'There\'s no coffee anyway.']]);
    } else {
      S.honor -= 1; S.flags.wickBeat = true;
      await scene([
        ['jody', 'Stand up.', { to: 'wick', shot: 'close' }],
        ['wick', 'Marsh, come on—', { to: 'jody', shot: 'close' }],
        ['pal', 'Hey. Hey, leave him alone.', { to: 'jody', shot: 'close' }],
      ]);
      await cutOut();
      C.obj('Fists only'); C.hint('{melee} or {shoot} to punch', 5);
      const ox = [wick, pal].map(a => ({ x: a.pos.x, z: a.pos.z, spec: a === wick ? { ...LOOK.townM(7), name: 'Dutch' } : { ...LOOK.townM(8), name: 'Hob' } }));
      wick.dispose(); pal.dispose();
      const brawl = ox.map((o, i) => { const g = new Gunman(o.spec, o.x, o.z, { unarmed: true, hp: i ? 55 : 40, dmg: 9 }); g.alert = true; return g; });
      brawl.forEach(g => { g.die = function () { this.alive = false; TARGETS.delete(this); G.enemies.delete(this); E.remove(this._u); this.a.once('Hit_Knockback', { fade: 0.05 }).then(() => this.a.play('Sitting_Idle_Loop', { fade: 0.4 })); AU.punch(); }; });
      await E.until(() => brawl.every(g => !g.alive) || !P.alive);
      C.obj(null); await E.wait(1);
      await cutIn(); const w2 = brawl[0].a; CAST.wick = w2; w2.faceNow(P.a.pos); P.a.faceNow(w2.pos);
      await scene([
        ['wick', 'Okay! Okay. Here. It\'s eight, that\'s all of it, I swear.', { to: 'jody', shot: 'close' }],
        ['jody', 'You said four.', { to: 'wick', shot: 'ots' }],
        ['wick', 'I— yeah. It\'s eight.', { to: 'jody', shot: 'close' }],
      ]);
      await cutOut();
      chatter([['mercy', 'Kett\'s gonna hear about that.'], ['jody', 'Nobody died.'], ['mercy', 'Lin\'s bowls did.']]);
      brawl.forEach(g => E.wait(30).then(() => g.dispose()));
    }
    S.flags.scrip = Math.max(0, S.flags.scrip ?? 20);
    // back to Ma
    const sl = TOWN.saloon; const ma = CAST.ma;
    const stop2 = followMe(mercy, 2.6);
    await goal(sl.door, 2.2, 'Take the money to Ma');
    window.__goal = V3(sl.bar.x, 0, sl.bar.z); await E.until(() => sl.isInside(P.a.pos) && Math.abs(P.a.pos.z - sl.z) < sl.d / 2 - 2.5); window.__goal = null;
    stop2();
    await cutIn();
    P.a.setPos(sl.bar.x, sl.bar.z - 0.6, Math.PI / 2); mercy.setPos(sl.bar.x - 0.1, sl.bar.z + 0.9, Math.PI / 2); ma.setPos(sl.barTender.x, sl.barTender.z, -Math.PI / 2);
    P.a.faceNow(ma.pos); mercy.faceNow(ma.pos); ma.faceNow(P.a.pos);
    await scene([
      ...(S.flags.wickBeat ? [['ma', 'Dutch came by. He was bleeding on my floor.', { to: 'jody', shot: 'close' }], ['jody', 'I didn\'t break any bowls.', { to: 'ma', shot: 'ots' }], ['ma', 'Mm.', { to: 'jody', shot: 'keep', dur: 1.4 }]] : [['ma', 'He gave you the whole eleven?', { to: 'jody', shot: 'close' }], ['jody', 'Close enough.', { to: 'ma', shot: 'ots' }], ['ma', 'Huh. Okay.', { to: 'jody', shot: 'keep' }]]),
      async () => { ma.once('Interact', { upperOnly: true }); await E.wait(0.9); AU.click(); },
      ['ma', 'Six on the yard. Two on the gate, two up on the platform, two walking the fence.', { to: 'jody', shot: 'close' }],
      ['ma', 'They change over at eleven. And the Company sends two more down with the drop, on bikes. For the escort back into town.', { to: 'jody' }],
      ['jody', 'Bikes.', { to: 'ma', shot: 'ots' }],
      ['ma', 'Bikes. Loud things. You\'ll hear them.', { to: 'jody', shot: 'close' }],
      ['ma', 'And Kett goes to bed at ten. Always ten.', { to: 'mercy' }],
      ['mercy', 'Since when?', { to: 'ma', shot: 'close' }],
      ['ma', 'Since his girl was born. Don\'t make me sorry about this, Marsh.', { to: 'jody', shot: 'close', cam: { dist: 1.7 } }],
    ]);
    await cutOut();
  },

  // ---------------- a look at the yard from the rise ----------------
  async scout(first) {
    const y = TOWN.yard;
    if (first) { SKY.tod = 17.0; townsfolk(12); P.canShoot = false; P.a.setPos(TOWN.saloon.door.x, TOWN.saloon.door.z, 0); mercy.setPos(TOWN.saloon.door.x + 1.2, TOWN.saloon.door.z, 0); hideCrew(true); hideCamp(true); }
    timeTo(17.9, 200);
    const vp = V3(y.x + 85, 0, y.z - 50); // a spot that actually looks over the fence
    const guards = yardGuards(false);
    const stopF = followMe(mercy, 2.6);
    C.hint('You can whistle for Dime with {whistle}.', 5);
    const sd = TOWN.saloon.door; window.__via = [[TOWN.saloon.inside.x, TOWN.saloon.inside.z], [sd.x, sd.z], [sd.x, sd.z + Math.sign(sd.z - TOWN.saloon.z) * 6]]; // bot: out through the door first
    await goal(vp, 5, 'Look over the lift yard from the rise with Mercy'); window.__via = null;
    stopF();
    await cutIn();
    P.mounted && P.dismount();
    // settle on the nearby spot with the clearest view of the guards (the ground dips here and there)
    { const heads = guards.map(g => g.a.headPos()); let best = null, bs = -1e9;
      for (let rr = 0; rr <= 30; rr += 3) for (let k = 0; k < (rr ? 12 : 1); k++) {
        const x = vp.x + Math.cos(k / 12 * Math.PI * 2) * rr, z = vp.z + Math.sin(k / 12 * Math.PI * 2) * rr; if (!free(x, z, 0.5)) continue;
        const eye = V3(x, E.world.height(x, z) + 1.05, z); const seen = heads.filter(h => clearTo(h, eye)).length;
        const sc = seen * 10 - rr * 0.05 + eye.y * 0.1; if (sc > bs) { bs = sc; best = [x, z]; } }
      if (best) { vp.x = best[0]; vp.z = best[1]; } }
    P.a.setPos(vp.x, vp.z, Math.atan2(y.x - vp.x, y.z - vp.z)); P.a.play('Crouch_Idle_Loop');
    mercy.setPos(vp.x + 1.4, vp.z - 0.6, Math.atan2(y.x - vp.x, y.z - vp.z)); mercy.play('Crouch_Idle_Loop');
    C.shot({ from: () => mercy.headPos().add(V3(1.2, 0.3, -1.2)), look: V3(y.x, 4, y.z), dur: 4, fov: 40 });
    await E.wait(2);
    // through Mercy's scope
    scope(true); P.a.root.visible = false; mercy.root.visible = false; // the scope view: no heads or shoulders in it
    const tg = guards.map(g => g.a), eye0 = mercy.headPos();
    const seen = (...ids) => tg[ids.find(i => clearTo(tg[i].headPos(), eye0)) ?? ids[0]]; // of a pair, the one not hidden behind the tower or a post
    const gateG = seen(0, 1), walkG = seen(2, 3);
    C.shot({ from: mercy.headPos(), look: () => gateG.headPos(), dur: 3, fov: 6 });
    await scene([
      ['mercy', 'Two on the gate.', { who: 'Mercy', shot: 'keep' }],
      async () => { C.shot({ from: mercy.headPos(), look: () => walkG.headPos(), dur: 2, fov: 6 }); },
      ['jody', 'Two walking.', { who: 'Jody', shot: 'keep' }],
      async () => { C.shot({ from: mercy.headPos(), look: () => TOWN.liftPlat.getWorldPosition(V3()).add(V3(0, 1.4, 0)), dur: 2, fov: 11 }); },
      ['mercy', 'One… no, two up on the platform. Okay. Six. She was right.', { who: 'Mercy', shot: 'keep' }],
    ], { ambient: false });
    scope(false); P.a.root.visible = true; mercy.root.visible = true;
    P.a.faceNow(mercy.pos); mercy.faceNow(P.a.pos);
    await scene([
      ['jody', 'Fence is bad on the north side.', { to: 'mercy', shot: 'two', cam: { dist: 3.2 } }],
      ['mercy', 'That\'s where Pruitt wants us.', { to: 'jody', shot: 'close' }],
      ['jody', 'Mm.', { to: 'mercy', shot: 'keep', dur: 1.2 }],
      ['mercy', 'What?', { to: 'jody', shot: 'close' }],
      ['jody', 'Nothing. The floodlights.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'What about them?', { to: 'jody' }],
      ['jody', 'There\'s a generator by the shack. If that goes, it\'s dark in there.', { to: 'mercy' }],
      ['mercy', 'It\'s dark for us too.', { to: 'jody' }],
      ['jody', 'You\'ve got the scope.', { to: 'mercy', shot: 'keep' }],
    ]);
    guards.forEach(g => g.dispose());
    await cutOut();
  },

  // ---------------- dusk in town: time to kill ----------------
  async dusk(first) {
    if (first) { SKY.tod = 18.0; P.canShoot = false; P.a.setPos(-470, ST().z - 2, -Math.PI / 2); mercy.setPos(-468, ST().z - 1, -Math.PI / 2); hideCrew(true); hideCamp(true); }
    townsfolk(10);
    timeTo(19.2, 260);
    C.obj('Kill time until dark (sit on the hotel porch when you\'re ready)');
    C.hint('Have a look around town. Some people have something to say.', 6);
    const hotel = TOWN.doors['HOTEL MERIDIAN'];
    mercy.setPos(hotel.x + 2, hotel.z - 0.6, 0); mercy.play('Idle_Rail_Loop');
    // Ruth, at the chapel, keeps lamps for the people the Rows took
    const ch = TOWN.chapel.door; const ruth = npc('ruth', { ...LOOK.townF(3), name: 'Ruth' }, ch.x + 1.2, ch.z + 1.4, Math.PI / 2); ruth.play('Idle_Lantern_Loop');
    const lin = npc('lin', { ...LOOK.townF(4), name: 'Lin' }, TOWN.doors.NOODLES.x - 1.4, TOWN.doors.NOODLES.z - 0.6, 0); lin.play('Idle_FoldArms_Loop');
    let ruthDone = false, linDone = false, mercyDone = false;
    P.addInteract({ pos: ruth.pos, r: 2.6, label: 'Talk to the woman at the chapel', cond: () => !ruthDone, fn: async () => {
      ruthDone = true; S.flags.metRuth = true;
      await talk(ruth, [
        ['ruth', 'You can come in. It\'s open.'],
        ['jody', 'What are the lamps?'],
        ['ruth', 'One for each. Somebody that went in the Rows and didn\'t come out.'],
        ['jody', 'That\'s a lot of lamps.'],
        ['ruth', 'Yeah. I do the oil on Thursdays. This one\'s Tobias.'],
        ['jody', 'Tobias Wren?'],
        ['ruth', 'You knew him?'],
        ['jody', 'No. Somebody I know reads his name out.'],
        ['ruth', '…Huh. That\'s nice of them.'],
        ['ruth', 'He was my husband\'s brother. He went in to look for a way out. Twice. Second time he didn\'t come back.'],
        ['jody', 'I\'m sorry.'],
        ['ruth', 'Don\'t be sorry, you didn\'t do it. Here. Light that one, my hands are bad today.'],
      ]);
      C.toast('You light a lamp for Tobias Wren.', 4);
    } });
    P.addInteract({ pos: lin.pos, r: 2.6, label: 'Talk to Lin', cond: () => !linDone, fn: async () => {
      linDone = true;
      await talk(lin, S.flags.wickBeat ? [
        ['lin', 'You. You\'re the one.'],
        ['jody', 'He\'s fine.'],
        ['lin', 'He broke two of my bowls falling down. Two.'],
        ['jody', 'Okay. Sorry about the bowls.'],
        ['lin', 'Sorry about the bowls, she says.'],
      ] : [
        ['lin', 'You want noodles?'],
        ['jody', 'What kind?'],
        ['lin', 'There\'s one kind. You want them or not?'],
        ['jody', 'Yeah. Okay.'],
        async () => { P.a.once('Consume', { upperOnly: true }); await E.wait(1.4); },
        ['lin', 'Dutch said you paid his bit for him.'],
        ['jody', 'Some of it.'],
        ['lin', 'Hm. These ones are free, then.'],
      ]);
      P.hp = P.maxHp ?? 100;
    } });
    P.addInteract({ pos: mercy.pos, r: 2.4, label: 'Talk to Mercy', cond: () => !mercyDone, fn: async () => {
      mercyDone = true;
      await talk(mercy, [
        ['mercy', 'There was a kid in the Office window. Like, a Company kid.'],
        ['jody', 'Okay.'],
        ['mercy', 'They\'ve got kids out there. Outside.'],
        ['jody', 'Yeah, I guess they would.'],
        ['mercy', 'I don\'t know why I didn\'t think about that before.'],
        ['jody', '…You okay?'],
        ['mercy', 'Yeah. It\'s nothing. I\'m bored, that\'s all.'],
      ]);
    } });
    await new Promise(res => P.addInteract({ pos: V3(hotel.x, 0, hotel.z), r: 2.4, label: 'Sit and wait for dark', once: true, fn: res }));
    P.clearInteracts();
    await cutIn(); await C.fade(1, 1.5);
    ruth.dispose(); lin.dispose(); clearFolk(); if (CAST.ma) { CAST.ma.dispose(); delete CAST.ma; }
    SKY.tod = 22.6; E.fogMul = 1.1;
    await E.waitReal(0.6);
  },

  // ---------------- the crew at the fence ----------------
  async meet(first) {
    const y = TOWN.yard;
    if (first) { SKY.tod = 22.6; hideCamp(true); }
    P.canShoot = true; townsfolk(4, true);
    const mp = V3(y.x - 12, 0, y.z + y.R + 26);
    // Jody and Mercy ride round to the north side; the crew is waiting
    dime.setPos(mp.x + 6, mp.z + 4, Math.PI); mHorse.setPos(mp.x + 9, mp.z + 5, Math.PI);
    crew.pH.setPos(mp.x - 4, mp.z + 6, Math.PI * 0.9); crew.cH.setPos(mp.x - 6.5, mp.z + 4, Math.PI * 0.9); crew.eH.setPos(mp.x - 9, mp.z + 6, Math.PI * 0.9);
    hideCrew(false);
    const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra;
    P.a.setPos(mp.x + 1.4, mp.z, Math.PI); mercy.setPos(mp.x + 3, mp.z + 0.8, Math.PI);
    pr.setPos(mp.x - 1.4, mp.z - 0.4, Math.PI / 2); cal.setPos(mp.x - 1.6, mp.z + 1.6, Math.PI / 2); ez.setPos(mp.x - 3.2, mp.z + 0.6, Math.PI / 2);
    pr.hold('Revolver_1'); cal.hold('Shotgun_SawedOff', { scale: 0.85 }); ez.hold('Revolver_3');
    for (const a of [pr, cal, ez]) a.play('Pistol_Idle_Loop');
    P.a.faceNow(pr.pos); mercy.faceNow(pr.pos); pr.faceNow(P.a.pos); cal.faceNow(P.a.pos); ez.faceNow(P.a.pos);
    await cutIn();
    C.shot({ from: V3(mp.x + 8, height(mp.x + 8, mp.z - 6) + 1.8, mp.z - 6), look: () => pr.headPos(), dur: 6, fov: 40 });
    await C.fade(0, 2); AU.setMood('tension');
    await E.wait(1.5);
    await scene([
      ['pruitt', 'Six?', { to: 'jody', shot: 'close' }],
      ['jody', 'Six. Two more come down with it, on bikes.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Bikes.', { to: 'jody' }],
      ['cal', 'What\'s a bike?', { to: 'ezra', shot: 'close' }],
      ['ezra', 'Like a horse that\'s loud.', { to: 'cal', shot: 'close' }],
      ['cal', 'Huh.', { to: 'ezra', shot: 'keep' }],
      ['pruitt', 'Okay. Mercy, you\'re on the rocks there, with Ezra. Anybody points anything at us, that\'s yours.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'Okay.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Marsh, Cal, me, we go through the fence when it\'s down. Grab what we can carry, and go. Nobody hangs around.', { to: 'jody', shot: 'two', cam: { dist: 4.5 } }],
      ['jody', 'The generator\'s by the shack. I can kill the lights.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', '…Can you?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'pruitt' }],
      ['pruitt', 'Okay. That\'s good. That\'s good, Marsh.', { to: 'jody', shot: 'keep' }],
    ]);
    // the lift comes down
    const plat = TOWN.liftPlat; plat.position.y = 135; TOWN.yardOn = true;
    loadPlatform();
    AU.grind(true, 0.6);
    C.shot({ from: V3(mp.x + 3, height(mp.x + 3, mp.z - 3) + 1.4, mp.z - 3), look: () => plat.getWorldPosition(V3()), dur: 9, fov: 34 });
    let k = 0; const desc = E.add(dt => { k = Math.min(1, k + dt / 14); plat.position.y = 135 + (0.85 - 135) * (1 - Math.pow(1 - k, 2)); if (k >= 1) { E.remove(desc); AU.grind(false); AU.stomp && AU.stomp(); E.shake = 0.15; } });
    await E.wait(5.5);
    await scene([['cal', 'Oh, that\'s big.', { to: 'jody', shot: 'keep' }], ['pruitt', 'Quiet, Cal.', { to: 'cal', shot: 'keep' }]]);
    await E.wait(3);
    await cutOut();
  },

  // ---------------- the raid ----------------
  async raid(first) {
    const y = TOWN.yard;
    if (first) { SKY.tod = 22.7; TOWN.yardOn = true; loadPlatform(); TOWN.liftPlat.position.y = 0.85; hideCamp(true); hideCrew(false); crewToFence(); }
    P.canShoot = true; P.draw(true);
    const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra;
    // Mercy and Ezra to the rocks above the north fence
    const perch = V3(y.x - 26, 0, y.z + y.R + 18);
    mercy.setPos(perch.x, perch.z, Math.PI); mercy.play('Crouch_Idle_Loop'); ez.setPos(perch.x - 2, perch.z + 1, Math.PI); ez.play('Crouch_Idle_Loop');
    const guards = yardGuards(true);
    G.cover = yardCover();
    C.obj('Kill the yard lights at the generator (by the shack)');
    C.hint('Through the gap in the north fence. Crouch with {crouch} to stay quiet.', 7);
    const gen = V3(y.shack.x - 3.6, 0, y.shack.z + 2);
    let lightsOut = false;
    P.addInteract({ pos: gen, r: 2.2, label: 'Pull the generator lead', once: true, fn: async () => {
      lightsOut = true; P.a.busy = true; await P.a.once('Interact', { fade: 0.15, endAt: 0.7 }); P.a.busy = false;
      TOWN.yardOn = false; AU.click(); E.flash(0.05); C.toast('The floodlights die.', 3);
      guards.forEach(g => { g.alert = true; g.acc *= 0.65; });
    } });
    // everyone wakes up if you're seen or if a shot goes off
    let loud = false;
    const watch = E.add(() => {
      if (!loud && (guards.some(g => g.alert) || lightsOut)) { loud = true; startFight(); }
    });
    let ally1, ally2, over;
    function startFight() {
      AU.setMood('combat'); C.obj('Clear the yard');
      if (!lightsOut) chatter([['pruitt', 'Okay, they\'ve seen us. Go! Go!']]); else chatter([['pruitt', 'Now! Go!']]);
      pr.setPos(y.breach.x - 1, y.breach.z - 1); cal.setPos(y.breach.x + 1, y.breach.z - 1);
      ally1 = new Ally(pr, { acc: 0.4, dmg: 34 }); ally2 = new Ally(cal, { acc: 0.35, dmg: 40 });
      over = overwatch(mercy, 0.5);
    }
    // bikes arrive from town once half the yard is down
    let bikersSent = false; const bikers = [];
    await E.until(() => { if (!bikersSent && guards.filter(g => !g.alive).length >= 3) { bikersSent = true; sendBikers(bikers); } return guards.every(g => !g.alive) && bikersSent && bikers.every(b => !b.alive) || !P.alive; });
    E.remove(watch); P.clearInteracts();
    if (ally1) { ally1.stop(); ally2.stop(); } if (over) over();
    AU.setMood('none'); C.obj(null); TOWN.yardOn = false;
    await E.wait(1.5);
  },

  // ---------------- the crates ----------------
  async crate(first) {
    const y = TOWN.yard;
    if (first) { SKY.tod = 22.9; loadPlatform(); TOWN.liftPlat.position.y = 0.85; hideCamp(true); hideCrew(false); }
    const pr = CAST.pruitt, cal = CAST.cal;
    const pc = TOWN.liftPlat.getWorldPosition(V3());
    C.obj('Get the crates open');
    const spot = V3(pc.x + 2.2, 0, pc.z - 3.4);
    await goal(spot, 2.6, 'Get the crates open');
    await cutIn(); AU.setMood('none');
    P.a.setPos(spot.x, spot.z, 0); pr.setPos(spot.x - 2.4, spot.z + 1.2, Math.PI / 2); cal.setPos(spot.x + 0.4, spot.z + 2.4, Math.PI);
    pr.play('Pistol_Idle_Loop'); cal.play('Idle_Loop');
    // the crate with the boy in it
    const cr = TOWN.teoCrate.getWorldPosition(V3());
    cal.setPos(cr.x + 0.2, cr.z - 1.3, 0); cal.faceNow(cr);
    P.a.setPos(cr.x - 1.6, cr.z - 1.6, 0.6); P.a.faceNow(cr); pr.setPos(cr.x - 3.4, cr.z - 0.6, 1.2); pr.faceNow(cr);
    C.shot({ from: V3(cr.x + 2.6, cr.y + 1.4, cr.z - 2.4), look: () => cal.headPos(), dur: 3, fov: 40 });
    await E.wait(0.5); cal.once('Chest_Open', { fade: 0.15 }); await E.wait(1.2); AU.click(); TOWN.teoLid.rotation.x = -1.2; TOWN.teoLid.position.y += 0.3;
    const teo = npc('teo', LOOK.teo, cr.x, cr.z + 0.1, Math.PI / 2); teo.play('Sitting_Idle_Loop'); teo.root.position.y = cr.y + 0.05;
    teo.lookTarget = null;
    await E.wait(1.0);
    await scene([
      ['cal', 'Pruitt. Pruitt, there\'s—', { to: 'pruitt', shot: 'close', cam: { dist: 1.7 } }],
      ['pruitt', 'What?', { to: 'cal', shot: 'close' }],
      ['cal', 'There\'s a kid in this one.', { to: 'pruitt', shot: 'close' }],
      async () => { C.shot({ from: cr.clone().add(V3(0.9, 1.6, -0.9)), look: () => teo.headPos(), dur: 4, fov: 30 }); await E.wait(2.2); },
      ['jody', 'He\'s breathing.', { to: 'pruitt', shot: 'keep' }],
      ['pruitt', 'Okay. Close it.', { to: 'cal', shot: 'close' }],
      ['cal', 'He\'s like twelve.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'I can see that. I can see he\'s twelve.', { to: 'cal', shot: 'keep' }],
      ['pruitt', 'Marsh. We\'re not doing this. We take what we came for and we go. The Company sent him down, the Company can come and get him.', { to: 'jody', shot: 'close', cam: { dist: 1.7 } }],
      async () => { AU.engine && [0, 0.3, 0.6].forEach(d => setTimeout(() => AU.engine(12, 60), d * 1000)); },
      ['ezra', 'Lights! Lights on the road!', { who: 'Ezra', shot: 'keep' }],
    ]);
    C.ots(P.a, pr, { fov: 34 });
    const c = await C.choice('', ['Take the boy.', 'Leave him.']);
    if (c === 0) {
      S.honor += 2; S.flags.tookTeo = true;
      await scene([
        ['pruitt', 'Marsh—', { to: 'jody', shot: 'close', dur: 1.2 }],
        ['jody', 'I\'m taking him.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', '…Okay. Okay, that\'s fine. Let\'s go.', { to: 'jody', shot: 'close' }],
      ]);
    } else {
      S.honor -= 1; S.flags.leftTeo = true; S.flags.mercyCold = true;
      mercy.setPos(cr.x + 2.6, cr.z + 2.2, Math.PI); mercy.faceNow(P.a.pos);
      await scene([
        ['jody', 'Close it, Cal.', { to: 'cal', shot: 'close' }],
        ['mercy', 'Marsh.', { to: 'jody', shot: 'close' }],
        ['jody', 'Pruitt says leave him.', { to: 'mercy', shot: 'ots' }],
        ['mercy', '…Okay.', { to: 'jody', shot: 'close', dur: 1.6 }],
        async () => { walkTo(mercy, cr.x + 0.8, cr.z + 0.4, { face: teo }); await E.wait(1.2); mercy.once('PickUp_Table', { fade: 0.2 }); await E.wait(0.8); },
        ['mercy', 'Get on your horse.', { to: 'jody', shot: 'close' }],
      ]);
    }
    await cutOut();
  },

  // ---------------- run ----------------
  async chase(first) {
    const y = TOWN.yard;
    if (first) { SKY.tod = 23.0; hideCamp(true); hideCrew(false); if (!CAST.teo) npc('teo', LOOK.teo, y.x, y.z, 0); }
    const teo = CAST.teo; const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra;
    // everyone mounted outside the breach, ready to run south-east around the town
    const ex = V3(y.x - 6, 0, y.z + y.R + 10);
    await cutIn(); await C.fade(1, 0.4);
    dime.setPos(ex.x, ex.z, Math.PI * 0.7); P.mounted || P.mount(dime);
    mHorse.setPos(ex.x + 3, ex.z + 2, Math.PI * 0.7); mHorse.rider || mHorse.mount(mercy);
    crew.pH.setPos(ex.x - 3, ex.z + 1, Math.PI * 0.7); crew.pH.rider || crew.pH.mount(pr);
    crew.cH.setPos(ex.x - 1, ex.z + 4, Math.PI * 0.7); crew.cH.rider || crew.cH.mount(cal);
    crew.eH.setPos(ex.x + 1, ex.z + 6, Math.PI * 0.7); crew.eH.rider || crew.eH.mount(ez);
    (S.flags.leftTeo ? mHorse : dime).carry(teo);
    await C.fade(0, 0.6);
    await cutOut();
    AU.setMood('combat');
    const dest = V3(-205, 0, 345); // the mesa's skirts: rough rock the bikes can't take
    C.obj('Lose the bikes: make for the mesa');
    C.hint('Aim from the saddle with {aim}. Hold {deadline} for Deadline.', 6);
    const stops = [rideAlong(mHorse, P, 1, 4), rideAlong(crew.pH, P, -1, 5), rideAlong(crew.cH, P, -2, 9), rideAlong(crew.eH, P, 2, 8)];
    const bikers = [];
    const spawn = (n, from) => { for (let i = 0; i < n; i++) { const b = new Biker(LOOK.enforcer(10 + bikers.length), from.x + rand(-8, 8), from.z + rand(-8, 8), Math.atan2(P.a.pos.x - from.x, P.a.pos.z - from.z), { hp: 55, acc: 0.2, dmg: 13, back: rand(5, 16), lane: (i % 2 ? 1 : -1) * rand(3, 10) }); bikers.push(b); } };
    spawn(3, V3(-560, 0, 330));
    const crewFire = crewGuns([pr, cal, ez, mercy], bikers);
    let wave2 = false;
    const tick = E.add(() => {
      const d = Math.hypot(dime.pos.x - dest.x, dime.pos.z - dest.z);
      if (!wave2 && d < 300) { wave2 = true; spawn(3, V3(dime.pos.x - 70, 0, dime.pos.z + 30)); chatter([['cal', 'More of them! Behind!']]); }
    });
    window.__via = [[-470, 420], [-300, 380]];
    await Promise.race([waitNear(dest, 24), E.until(() => wave2 && bikers.every(b => !b.alive))]);
    window.__via = null; window.__goal = null;
    E.remove(tick); crewFire();
    // whoever's left can't follow into the rock
    for (const b of bikers) if (b.alive) { b.frozen = true; b.alive = false; TARGETS.delete(b); G.enemies.delete(b); E.wait(6).then(() => b.dispose()); }
    C.obj(null); AU.setMood('ride');
    await chatter([['pruitt', 'Okay. Okay, ease up. They won\'t come in here.'], ['cal', 'Did you see that one go over? He went right over!'], ['pruitt', 'I saw, Cal.']]);
    stops.forEach(s => s());
  },

  // ---------------- home ----------------
  async home(first) {
    const c = MAP.camp;
    if (first) { SKY.tod = 23.4; hideCrew(false); if (!CAST.teo) npc('teo', LOOK.teo, 0, 0, 0); }
    const teo = CAST.teo, pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra, het = CAST.hettie;
    await cutIn(); await C.fade(1, 2);
    BIKES.forEach(b => b.dispose());
    // back at camp, much later
    SKY.tod = 23.95; E.fireMul = 0.7; hideCamp(false);
    campPositions();
    for (const [h, a] of [[crew.pH, pr], [crew.cH, cal], [crew.eH, ez], [mHorse, mercy]]) { if (h.rider) h.dismount(); }
    if (P.mounted) P.dismount();
    dime.carry(null); mHorse.carry(null);
    for (const [i, h] of [dime, mHorse, crew.pH, crew.cH, crew.eH].entries()) h.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z - 6 + i * 3, 1.4);
    const ws = SPOTS.workshop;
    teo.setPos(ws.x - 0.6, ws.z + 1.2, -Math.PI / 2); teo.play('Sitting_Idle_Loop');
    het.setPos(ws.x - 1.8, ws.z + 0.6, Math.PI / 2); het.faceNow(teo.pos); het.play('Idle_Loop');
    P.a.setPos(ws.x - 2.4, ws.z + 2.6, 0); P.a.faceNow(teo.pos); P.draw(false);
    mercy.setPos(ws.x - 3.6, ws.z + 1.6, 0); mercy.faceNow(teo.pos); mercy.hold(null);
    pr.setPos(ws.x - 9, ws.z + 5, 0); pr.faceNow(teo.pos); pr.hold(null); pr.play('Idle_FoldArms_Loop');
    cal.root.visible = false; ez.root.visible = false;
    C.shot({ from: V3(ws.x - 5, height(ws.x - 5, ws.z + 4) + 1.6, ws.z + 4), look: () => teo.headPos(), dur: 7, fov: 36 });
    await C.card('', 'Breaker Canyon, three hours later', '', 2.4);
    await C.fade(0, 1.6); AU.setMood('camp');
    await E.wait(1.5);
    await scene([
      ['hettie', 'He\'s coming round. Give him some room.', { to: 'jody', shot: 'close' }],
      async () => { teo.once('Yes', { upperOnly: true }); await E.wait(0.8); },
      ['teo', '…Is this the— where is this?', { to: 'hettie', shot: 'close', cam: { dist: 1.5 } }],
      ['hettie', 'Breaker Canyon, honey. You\'re okay.', { to: 'teo', shot: 'close' }],
      ['teo', 'Where\'s my mom?', { to: 'hettie', shot: 'close', cam: { dist: 1.5 } }],
      async () => { het.lookAt(P.a, 1); await E.wait(1.4); },
      ['jody', 'We don\'t— we don\'t know yet.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Okay.', { to: 'jody', shot: 'close', dur: 1.4 }],
      async () => { teo.lookAt(dime, 1); await E.wait(1.2); },
      ['teo', 'Does the horse know it\'s a robot?', { to: 'jody', shot: 'close' }],
      ['jody', '…It\'s a leg.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Does the leg know?', { to: 'jody', shot: 'close' }],
      ['jody', 'Go to sleep.', { to: 'teo', shot: 'keep' }],
    ]);
    teo.play('Sitting_Idle_Loop');
    await scene([
      ['hettie', 'Okay. Out, all of you. Not you, Lund, you can stay, you\'re quiet.', { to: 'jody', shot: 'close' }],
    ]);
    walkTo(P.a, ws.x - 8, ws.z + 4, { face: pr });
    await E.wait(2.4);
    pr.faceNow(P.a.pos);
    await scene([
      ['pruitt', 'Marsh. Got a second?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', '…No. Tomorrow. It\'ll keep.', { to: 'jody', shot: 'close', cam: { dist: 1.8 } }],
      ['pruitt', 'Get some sleep.', { to: 'jody', shot: 'keep' }],
    ]);
    walkTo(pr, SPOTS.tents[0]?.x ?? c.x - 8, SPOTS.tents[0]?.z ?? c.z - 10, { speed: 1.1 });
    C.close(P.a, { at: pr, dist: 1.8, dolly: 0.2, dur: 6 });
    await E.wait(4);
    await C.fade(1, 2.5);
    AU.setMood('none');
    await C.card('', 'END OF CHAPTER II', '', 4);
    await E.waitReal(1.0);
    SAVE.set({ chapter: 2, cp2: 0, cp3: 0 });
    for (const k of ['cal', 'ezra']) CAST[k].root.visible = true;
  },
};

// ---------- helpers ----------
function followMe(a, dist = 2.5) { return companion(a, a === mercy ? mHorse : null, { dist }); }
async function talk(a, lines) {
  await cutIn(); a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  const key = Object.keys(CAST).find(k => CAST[k] === a);
  await scene(lines.map(l => typeof l === 'function' ? l : [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
function scope(on) {
  let el = document.getElementById('scope');
  if (!el) { el = document.createElement('div'); el.id = 'scope'; el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:15;opacity:0;transition:opacity .3s;background:radial-gradient(circle at 50% 50%, transparent 0 31vh, rgba(0,0,0,.6) 31.5vh, #000 33vh);'; el.innerHTML = '<div style="position:absolute;left:50%;top:18vh;bottom:18vh;width:1px;background:rgba(0,0,0,.7)"></div><div style="position:absolute;top:50%;left:30%;right:30%;height:1px;background:rgba(0,0,0,.7)"></div>'; document.body.appendChild(el); }
  el.style.opacity = on ? 1 : 0;
}
// the six on the yard. armed=false: just walking their beat (for the scouting look)
function yardGuards(armed) {
  const y = TOWN.yard; const R = y.R;
  const posts = [[8, -R + 3, 0], [12, -R + 3, 0], [-R + 6, 6, Math.PI / 2], [R - 6, -4, -Math.PI / 2], [-3, 2, Math.PI], [3, -2, 0]];
  return posts.map(([dx, dz, yaw], i) => {
    const g = new Gunman(LOOK.enforcer(i), y.x + dx, y.z + dz, { yaw, hp: 85, acc: 0.3, dmg: 15, gun: i % 3 === 0 ? 'AssaultRifle_1' : 'Pistol_1', rusher: false });
    g.anchor = V3(y.x + dx, 0, y.z + dz); if (!armed) g.frozen = true;
    if (i >= 4) { g.a.root.position.y += 1.1; g.onPlat = true; } // up on the platform
    if (i === 2 || i === 3) { // walkers pace the fence until something happens
      const a0 = V3(y.x + dx, 0, y.z + dz), a1 = V3(y.x + dx, 0, y.z + dz + (i === 2 ? 22 : -22)); let to = a1;
      const f = E.add(dt => { if (!g.alive || g.alert) { E.remove(f); return; } const d = Math.hypot(to.x - g.pos.x, to.z - g.pos.z); if (d < 0.6) to = to === a1 ? a0 : a1; g.a.face(to, 4, dt); const fw = g.a.forward(); g.pos.x += fw.x * 1.2 * dt; g.pos.z += fw.z * 1.2 * dt; g.pos.y = E.world.height(g.pos.x, g.pos.z); g.a.playLower('Walk_Loop', { speed: 1.1 }); g.a.playUpper('Pistol_Idle_Loop'); });
    }
    // in the dark, they only notice you close up
    if (armed) { const up = g.update.bind(g); g.update = dt => { if (!g.alert && !TOWN.yardOn) { const d = g.a.dist(P.a.pos); if (d < 7 && !P.crouch || d < 3.5) g.alert = true; } up(dt); }; }
    return g;
  });
}
function yardCover() {
  const y = TOWN.yard; const pc = TOWN.liftPlat.getWorldPosition(V3());
  return [
    { x: pc.x - 6.2, z: pc.z, side: 'j' }, { x: pc.x + 6.2, z: pc.z, side: 's' }, { x: pc.x, z: pc.z + 6.2, side: 'j' }, { x: pc.x, z: pc.z - 6.2, side: 's' },
    { x: y.shack.x - 3, z: y.shack.z, side: 's' }, { x: y.shack.x, z: y.shack.z + 3, side: 's' },
    { x: y.x - y.R + 4, z: y.z + y.R - 6, side: 'j' }, { x: y.x - 14, z: y.z + 14, side: 'j' }, { x: y.x + 14, z: y.z - 14, side: 's' }, { x: y.x + 18, z: y.z + 10, side: 's' },
  ];
}
function loadPlatform() {
  if (TOWN.loaded) return; TOWN.loaded = true;
  const plat = TOWN.liftPlat;
  const add = (n, x, z, s, ry = 0) => { const o = prop(n, s); o.position.set(x, 0.25, z); o.rotation.y = ry; plat.add(o); return o; };
  add('wooden_crate_01', -3, -3, 1.6, 0.2); add('wooden_crate_01', -3, -0.6, 1.6, -0.1); add('old_military_crate', 2.6, -3, 1.7, 0.1);
  add('metal_jerrycan', -3.6, 3, 1.2); add('wooden_barrels_01', 3.6, 3.4, 1.1); add('old_military_crate', -0.4, 3.2, 1.7, 1.5);
  // the long crate: a lid that opens
  const box = new THREE.Group(); box.position.set(2.6, 0.25, 0.6); plat.add(box);
  const wm = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.1), wm); body.position.y = 0.45; body.castShadow = true; box.add(body);
  const stencil = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshBasicMaterial({ color: 0x2a3a4a, transparent: true, opacity: 0.8 })); stencil.position.set(0.61, 0.5, 0); stencil.rotation.y = Math.PI / 2; box.add(stencil);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 2.15), wm); lid.position.set(0, 0.94, 0); lid.castShadow = true; box.add(lid);
  TOWN.teoCrate = box; TOWN.teoLid = lid;
}
function crewToFence() {
  const y = TOWN.yard; const b = y.breach;
  CAST.pruitt.setPos(b.x - 2, b.z + 4, Math.PI); CAST.cal.setPos(b.x + 2, b.z + 4, Math.PI);
  P.a.setPos(b.x, b.z + 6, Math.PI);
  for (const a of [CAST.pruitt, CAST.cal]) { a.hold(a === CAST.cal ? 'Shotgun_SawedOff' : 'Revolver_1', { scale: a === CAST.cal ? 0.85 : 1 }); a.play('Crouch_Idle_Loop'); }
}
// Mercy on the rocks: picks off whoever she can see
function overwatch(a, acc) {
  let t = 2;
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return; t -= dt; if (t > 0) return; t = rand(2.6, 4.2);
    const eye = a.headPos(); const vis = [...G.enemies].filter(e => e.alive && !E.world.blocks(eye, e.head()));
    if (!vis.length) return; const e = vis[Math.floor(Math.random() * vis.length)];
    const m = eye.clone(); fx.flash(m); AU.shot('rifle', a.pos.distanceTo(E.camera.position), pan(m));
    if (Math.random() < acc) { e.damage(70, e.head().sub(m).normalize(), 'body'); fx.tracer(m, e.head()); } else fx.tracer(m, e.head().add(V3(rand(-1, 1), rand(0, 1), rand(-1, 1))));
  });
  return () => E.remove(f);
}
// the crew shoot at bikes from the saddle
function crewGuns(list, targets) {
  let t = 1.5;
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return; t -= dt; if (t > 0) return; t = rand(1.2, 2.4);
    const a = list[Math.floor(Math.random() * list.length)]; const live = targets.filter(b => b.alive && b.pos.distanceTo(a.pos) < 45);
    if (!live.length) return; const b = live[Math.floor(Math.random() * live.length)];
    const m = a.headPos().add(V3(0, -0.2, 0)); fx.flash(m); AU.shot(a === mercy ? 'rifle' : 'rev', a.pos.distanceTo(E.camera.position), pan(m));
    if (Math.random() < 0.28) { b.damage(40, b.head().sub(m).normalize(), 'body'); fx.tracer(m, b.head()); } else fx.tracer(m, b.head().add(V3(rand(-1.5, 1.5), rand(-0.5, 1), rand(-1.5, 1.5))));
  });
  return () => E.remove(f);
}
function sendBikers(list) {
  const y = TOWN.yard; const g = y.gate;
  AU.engine && AU.engine(12, 80);
  chatter([['mercy', 'Bikes! Two, at the gate!']]);
  for (let i = 0; i < 2; i++) { const b = new Biker(LOOK.enforcer(6 + i), g.x + (i ? 4 : -4), g.z - 30 - i * 6, 0, { hp: 60, acc: 0.24, dmg: 14, back: 0, lane: i ? 6 : -6, speed: 9 }); b.target = { pos: P.a.pos, speed: 0, forward: () => P.a.forward() }; list.push(b); }
}
