// CHAPTER III: CAMP
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, rideAlong, scene, chatter, cutIn, cutOut, Ally, waitNear, goal, marker, timeTo } from './sx.js';
import { MAP, height } from './world.js';
import { SPOTS, CAMP2 } from './places.js';
import { prop } from './assets.js';
import { Gunman, fx, TARGETS, pan } from './combat.js';
import { HORSES } from './horse.js';
import { Biker, BIKES } from './vehicles.js';
import { herd, HERD } from './wildlife.js';
import { LOOK } from './looks.js';
import { SAVE } from './story.js';

const CPS = ['wake', 'port', 'day', 'supper', 'dawn', 'after', 'move'];
let S, P, dime, mercy, mHorse, crew = {};
const HUNT = V3(430, 0, 110); // open scrub south of the canyon mouth where the wild cattle graze
let clockF = null; // one running time-of-day drift at a time
function clock(to, dur) { if (clockF) E.remove(clockF); const a = SKY.tod; const rate = (to - a) / dur; clockF = E.add(dt => { SKY.tod += rate * dt; if ((rate > 0 && SKY.tod >= to) || (rate < 0 && SKY.tod <= to)) { SKY.tod = to; E.remove(clockF); clockF = null; } }); }
function stopClock() { if (clockF) { E.remove(clockF); clockF = null; } }
// side activities hide the rest of camp's prompts until they're done
async function aside(fn) { const saved = [...P.interacts]; P.clearInteracts(); try { await fn(); } finally { P.clearInteracts(); P.interacts.push(...saved); } }

export default async function chapter3(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp3 || 0;
  G.onPlayerDeath = onDeath;
  setup();
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) { S.checkpoint('cp3', i); await SECTIONS[CPS[i]](i === cp); }
  SAVE.set({ cp3: 0 });
}

async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

function setup() {
  mercy = CAST.mercy || npc('mercy', LOOK.mercy, 0, 0);
  mercy.root.visible = true; mercy.hold(null);
  mHorse = [...HORSES].find(h => h.name === 'Pecos') || horse({ name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 }, 0, 0);
  for (const k of ['pruitt', 'cal', 'ezra', 'hettie', 'lou']) { if (!CAST[k]) npc(k, LOOK[k], 0, 0); CAST[k].root.visible = true; CAST[k].hold(null); }
  if (!CAST.teo) npc('teo', LOOK.teo, 0, 0);
  crew.pH = [...HORSES].find(h => h.name === 'Ash') || horse({ name: 'Ash', coat: 'black', blanket: 0x2a2a3a }, 0, 0);
  crew.cH = [...HORSES].find(h => h.name === 'Penny') || horse({ name: 'Penny', coat: 'chestnut', blanket: 0x7a5a2a }, 0, 0);
  crew.eH = [...HORSES].find(h => h.name === 'Moth') || horse({ name: 'Moth', coat: 'dun', blanket: 0x4a5a3a }, 0, 0);
  for (const h of HORSES) { if (h.rider) h.dismount(); h.carry && h.carry(null); }
  BIKES.forEach(b => b.dispose && b.dispose());
  hitchAll();
  P.canShoot = true; P.draw(false);
}
function hitchAll() {
  const hs = [dime, mHorse, crew.pH, crew.cH, crew.eH];
  hs.forEach((h, i) => h.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z - 6 + i * 3, 1.4));
}
// where everybody is on an ordinary day at camp
function dayPositions() {
  const c = MAP.camp; const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo;
  pr.setPos(SPOTS.pruittTable.x + 0.9, SPOTS.pruittTable.z - 0.8, Math.PI); pr.play('Idle_Loop');
  cal.setPos(SPOTS.hitch.x + 1.6, SPOTS.hitch.z + 2.4, -1.4); cal.play('Idle_Loop');
  ez.setPos(c.x + 9, c.z - 11, 0.6); ez.play('TreeChopping_Loop');
  het.setPos(SPOTS.workshop.x + 0.6, SPOTS.workshop.z, 0); het.faceNow(V3(SPOTS.workshop.x + 2, 0, SPOTS.workshop.z)); het.play('Fixing_Kneeling');
  lou.setPos(c.x + 6.8, c.z - 5.2, 0); lou.faceNow(V3(c.x + 6, 0, c.z - 6)); lou.play('Idle_Loop');
  mercy.setPos(SPOTS.wagon.x + 1.6, SPOTS.wagon.z - 2.2, 0); mercy.faceNow(SPOTS.wagon); mercy.play('Idle_FoldArms_Loop');
  teo.setPos(SPOTS.workshop.x - 0.4, SPOTS.workshop.z + 1.4, -Math.PI / 2); teo.play('Sitting_Idle_Loop');
}
function seat(a, s, back = 0.32) { const b = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)); a.setPos(s.x - b.x * back, s.z - b.z * back, s.yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = height(s.x, s.z) - 0.02; }

// ======================================================================
const SECTIONS = {
  // ---------------- morning; Pruitt about the boy ----------------
  async wake(first) {
    const c = MAP.camp; SKY.tod = 7.6; E.fireMul = 0.35; AU.setMood('none');
    dayPositions(); CAST.teo.root.visible = true;
    const tent = SPOTS.tents[1];
    P.a.setPos(tent.x + 0.4, tent.z + 2.6, 0.2); P.draw(false);
    await cutIn();
    await C.card('CHAPTER III', 'Camp', '', 3.2);
    C.shot({ from: V3(c.x - 24, height(c.x - 24, c.z - 18) + 6, c.z - 18), to: V3(c.x - 20, height(c.x - 20, c.z - 14) + 4.5, c.z - 14), look: V3(c.x, 1, c.z + 2), dur: 9, fov: 44 });
    await C.fade(0, 2.4); AU.setMood('camp');
    await E.wait(4.5);
    // Pruitt waves her over
    const pr = CAST.pruitt;
    pr.faceNow(P.a.pos); pr.once('Idle_Rail_Call', { upperOnly: true });
    C.shot({ from: () => P.a.headPos().add(V3(0.7, 0.15, -1.2)), look: () => pr.headPos(), dur: 3, fov: 34 });
    await E.wait(2.2);
    await cutOut();
    C.hint('Morning. Lou has the fire going.', 4);
    await new Promise(res => P.addInteract({ pos: SPOTS.pruittTable, r: 3, label: 'Talk to Pruitt', once: true, fn: res }));
    P.clearInteracts();
    await cutIn();
    P.a.setPos(SPOTS.pruittTable.x - 0.9, SPOTS.pruittTable.z - 1.6, 0); P.a.faceNow(pr.pos); pr.faceNow(P.a.pos);
    await scene([
      ['pruitt', 'Morning. You eat?', { to: 'jody', shot: 'close' }],
      ['jody', 'Not yet.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Lou\'s doing the, uh. The mush.', { to: 'jody' }],
      ['pruitt', 'So. The kid.', { to: 'jody', shot: 'close', cam: { dist: 1.8 } }],
      ['jody', 'Teo.', { to: 'pruitt' }],
      ['pruitt', 'Teo. He say anything else? Last night?', { to: 'jody' }],
      ['jody', 'Asked about his mom.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Yeah.', { to: 'jody', shot: 'keep', dur: 1.5 }],
      ['pruitt', 'I\'m not mad, Marsh. I want you to know that. I\'d have done the same thing. Probably.', { to: 'jody', shot: 'close' }],
      ['jody', 'Probably.', { to: 'pruitt' }],
      ['pruitt', 'Probably, yeah. I\'m old. I think about stuff more.', { to: 'jody', shot: 'two', cam: { dist: 4 } }],
      ['pruitt', 'Thing is, the Company doesn\'t send kids down. Not in a box. Not in twelve years. So somebody\'s gonna come looking.', { to: 'jody', shot: 'close' }],
      ['jody', 'Kett?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Kett, or somebody worse than Kett. So he stays in camp. All the time. Okay?', { to: 'jody', shot: 'close' }],
      ['jody', 'Okay.', { to: 'pruitt' }],
      ['pruitt', 'And get Hettie to look at him. The thing behind his ear. See what he\'s got in there.', { to: 'jody' }],
      ['jody', 'You going somewhere?', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'Hm? Oh. I\'m gonna go see a fella about a horse.', { to: 'jody', shot: 'close' }],
      ['jody', 'What horse?', { to: 'pruitt' }],
      ['pruitt', 'Any horse. We need another horse.', { to: 'jody', shot: 'keep' }],
    ]);
    await cutOut();
    // he saddles Ash and rides out the canyon
    const ash = crew.pH;
    walkTo(pr, ash.pos.x + 1.2, ash.pos.z, { speed: 1.4 }).then(() => { ash.mount(pr); pr.setYaw(ash.yaw); const pts = [...MAP.canyon].reverse().map(p => V3(p[0], 0, p[1])); let i = 0; const f = E.add(dt => { const t = pts[i]; if (!t) { E.remove(f); ash.dismount(); pr.root.visible = false; ash.setPos(SPOTS.hitch.x - 40, SPOTS.hitch.z - 40); return; } const d = Math.hypot(t.x - ash.pos.x, t.z - ash.pos.z); if (d < 6) i++; const want = Math.atan2(t.x - ash.pos.x, t.z - ash.pos.z); const turn = clamp(((want - ash.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 2, -1.4, 1.4); ash.drive(dt, 4.5, turn); }); });
  },

  // ---------------- Hettie looks at the boy ----------------
  async port(first) {
    const c = MAP.camp; const ws = SPOTS.workshop;
    if (first) { SKY.tod = 7.9; dayPositions(); CAST.pruitt.root.visible = false; }
    const het = CAST.hettie, teo = CAST.teo;
    clock(8.6, 120);
    teo.setPos(ws.x - 0.4, ws.z + 1.4, -Math.PI / 2); teo.play('Sitting_Idle_Loop');
    await goal(V3(ws.x - 2.2, 0, ws.z + 1.6), 2.4, 'Take Teo to Hettie (at her workshop)');
    await cutIn();
    het.setPos(ws.x - 0.2, ws.z + 2.3, Math.PI); het.faceNow(teo.pos); het.play('Idle_Loop');
    P.a.setPos(ws.x - 2.2, ws.z + 1.8, Math.PI / 2); P.a.faceNow(teo.pos);
    C.shot({ from: V3(ws.x - 4.2, height(ws.x, ws.z) + 1.5, ws.z - 0.6), look: () => teo.headPos(), dur: 4, fov: 38 });
    await E.wait(1);
    await scene([
      ['hettie', 'Oh good, you. Hold his head.', { to: 'jody', shot: 'close' }],
      ['jody', 'What?', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'Hold his head, honey, he keeps turning round.', { to: 'jody' }],
      ['teo', 'Because you keep poking me.', { to: 'hettie', shot: 'close', cam: { dist: 1.4 } }],
      ['hettie', 'I\'m looking. Looking isn\'t poking.', { to: 'teo', shot: 'close' }],
      async () => { walkTo(P.a, teo.pos.x - 0.7, teo.pos.z - 0.5, { face: teo }); await E.wait(1.0); het.once('Interact', { upperOnly: true }); C.shot({ from: () => teo.headPos().add(V3(-0.55, 0.12, 0.45)), look: () => teo.headPos().add(V3(0.05, -0.02, 0)), dur: 4, fov: 26 }); await E.wait(2.2); },
      ['hettie', 'Huh.', { to: 'teo', shot: 'keep', dur: 1.4 }],
      ['jody', 'What?', { to: 'hettie', shot: 'keep' }],
      ['hettie', 'See the edge on it? The little gold bit?', { to: 'jody', shot: 'keep' }],
      ['jody', 'Yeah.', { to: 'hettie', shot: 'keep' }],
      ['hettie', 'Yours doesn\'t have that. Nobody\'s does. Yours is like a bottle cap. Sorry.', { to: 'jody', shot: 'close' }],
      ['jody', 'It\'s fine.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'This one\'s new. Like new new. I never saw one like it.', { to: 'jody', shot: 'close' }],
      ['teo', 'Is that bad?', { to: 'hettie', shot: 'close', cam: { dist: 1.4 } }],
      ['hettie', 'No, baby. It\'s just new. Okay, you can turn round.', { to: 'teo', shot: 'close' }],
      ['teo', 'Can I have my book back?', { to: 'hettie', shot: 'close', cam: { dist: 1.4 } }],
      ['hettie', 'What book?', { to: 'teo' }],
      ['teo', 'It was with me. In the box.', { to: 'hettie' }],
    ]);
    // Mercy has it
    mercy.setPos(ws.x - 5, ws.z + 3, Math.PI / 2); walkTo(mercy, ws.x - 1.6, ws.z + 2.6, { face: teo });
    C.two(P.a, teo, { dist: 4.2 });
    await E.wait(2.6);
    await scene([
      ['mercy', 'This yours?', { to: 'teo', shot: 'close' }],
      ['teo', 'Yeah!', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
      ['mercy', 'I didn\'t read it. I looked at it. There\'s not a lot of words in there.', { to: 'teo' }],
      ['teo', 'I don\'t do words in it. I do drawings.', { to: 'mercy' }],
      ['jody', 'Can I see?', { to: 'teo', shot: 'ots' }],
      ['teo', '…Okay. They\'re not good.', { to: 'jody', shot: 'close', cam: { dist: 1.4 } }],
    ]);
    await notebook([0, 1, 2], [
      [0, ['mercy', 'That\'s the Rows.']],
      [0, ['teo', 'What\'s the Rows?']],
      [0, ['mercy', 'The walls. The big walls round everything.']],
      [0, ['teo', 'I didn\'t see any walls. I was in a box.']],
      [1, ['jody', 'Whose hands?']],
      [1, ['teo', 'I don\'t know. A lady\'s. I draw them a lot.']],
      [2, ['jody', 'And this one?']],
      [2, ['teo', 'I don\'t know. It\'s just a thing I draw.']],
    ]);
    S.flags.sawNotebook = true;
    await scene([
      ['hettie', 'Okay. Out, all of you. Teo, go get some breakfast, Lou\'s got mush.', { to: 'teo', shot: 'close' }],
      ['teo', 'What\'s mush?', { to: 'hettie', shot: 'close', cam: { dist: 1.4 } }],
      ['hettie', 'Breakfast.', { to: 'teo', shot: 'keep' }],
    ]);
    await cutOut();
    het.play('Fixing_Kneeling'); het.setPos(ws.x + 0.6, ws.z, 0); het.faceNow(V3(ws.x + 2, 0, ws.z));
  },

  // ---------------- a day in camp ----------------
  async day(first) {
    const c = MAP.camp;
    if (first) { SKY.tod = 8.6; dayPositions(); CAST.pruitt.root.visible = false; }
    CAST.pruitt.root.visible = false;
    const teo = CAST.teo, cal = CAST.cal, ez = CAST.ezra, lou = CAST.lou, het = CAST.hettie;
    // Mercy reads with the boy at the wagon; Ezra splits wood; Cal hangs about the horses
    mercy.setPos(SPOTS.wagon.x + 1.9, SPOTS.wagon.z - 2.4, 0); teo.setPos(SPOTS.wagon.x + 3.0, SPOTS.wagon.z - 2.2, 0);
    const wb = { x: SPOTS.wagon.x + 2.4, z: SPOTS.wagon.z - 1.0 };
    mercy.faceNow(V3(wb.x, 0, wb.z)); teo.faceNow(V3(wb.x, 0, wb.z)); mercy.play('Sitting_Idle_Loop'); teo.play('Sitting_Idle_Loop');
    const paper = page(); paper.position.set(wb.x, height(wb.x, wb.z) + 0.02, wb.z); paper.rotation.set(-Math.PI / 2, 0, 0.4); E.scene.add(paper);
    clock(17.4, 540);
    C.obj('Spend the day around camp. Sit by the fire when you\'re done.');
    C.hint('People around camp have things for you to do, if you want them.', 7);
    let hunted = false, read = false, ezraTalk = false, chopped = false, lou1 = false, brushed = false;
    P.addInteract({ pos: cal.pos, r: 2.8, label: 'Talk to Cal', cond: () => !hunted, fn: async () => { hunted = true; await aside(hunt); } });
    P.addInteract({ pos: V3(wb.x, 0, wb.z), r: 2.6, label: 'Sit with Mercy and Teo', cond: () => !read, fn: async () => { read = true; await aside(reading); } });
    P.addInteract({ pos: ez.pos, r: 2.8, label: 'Talk to Ezra', cond: () => !ezraTalk, fn: async () => { ezraTalk = true; await ezraWood(); } });
    P.addInteract({ pos: V3(c.x + 11.6, 0, c.z - 12.6), r: 1.8, label: 'Split some wood', cond: () => ezraTalk && !chopped, fn: async () => { chopped = true; await aside(chop); } });
    P.addInteract({ pos: lou.pos, r: 2.6, label: 'Talk to Lou', cond: () => !lou1, fn: async () => { lou1 = true; await louTalk(); } });
    P.addInteract({ pos: SPOTS.hitch, r: 2.6, label: 'Brush Dime', cond: () => !brushed, fn: async () => {
      brushed = true; S.flags.brushedDime3 = true; P.controls = false; P.a.faceNow(dime.pos); P.a.busy = true;
      await P.a.once('Interact', { fade: 0.2 }); await P.a.once('Interact', { fade: 0.2 }); P.a.busy = false; P.controls = true; AU.snort();
      C.toast('Dime leans into the brush.', 3);
    } });
    P.addInteract({ pos: het.pos, r: 2.8, label: 'Talk to Hettie', fn: async () => talk(het, [['hettie', 'I\'m busy, honey.'], ['jody', 'What is it?'], ['hettie', 'Teo\'s port. I\'m drawing it so I don\'t forget it.'], ['jody', 'Okay.'], ['hettie', 'Go on, go do something. You\'re standing in my light.']]) });
    // the stranger by the river: Lou mentions him, but he's there either way
    SPOTS.strangerG.visible = true;
    const gil = npc('gil', LOOK.gil, SPOTS.strangerSeat.x, SPOTS.strangerSeat.z + 0.32, Math.PI); gil.play('Sitting_Idle_Loop'); gil.root.position.y = height(SPOTS.strangerSeat.x, SPOTS.strangerSeat.z) - 0.02;
    const canteen = canteenMesh(); canteen.position.set(SPOTS.strangerSeat.x + 0.55, height(SPOTS.strangerSeat.x + 0.55, SPOTS.strangerSeat.z + 0.2) + 0.12, SPOTS.strangerSeat.z + 0.2); canteen.rotation.set(0, 0.6, Math.PI / 2 - 0.25); E.scene.add(canteen);
    let metGil = false;
    P.addInteract({ pos: gil.pos, r: 6, label: 'Talk to the man fishing', cond: () => !metGil, fn: async () => { metGil = true; await aside(() => stranger(gil, canteen)); } });
    await new Promise(res => P.addInteract({ pos: SPOTS.campFire, r: 4.2, label: 'Sit by the fire (end the day)', once: true, fn: res }));
    P.clearInteracts();
    await cutIn(); await C.fade(1, 1.4);
    E.scene.remove(paper); E.scene.remove(canteen); gil.dispose(); delete CAST.gil; SPOTS.strangerG.visible = false;
    HERD.forEach(s => s.dispose());
    S.flags.dayDone = { hunted, read, ezraTalk, chopped };
  },

  // ---------------- supper ----------------
  async supper(first) {
    const c = MAP.camp; const seats = SPOTS.seats; stopClock();
    await cutIn(); await C.fade(1, 0.5);
    SKY.tod = 20.6; E.fireMul = 1.2; AU.setMood('camp');
    const pr = CAST.pruitt, teo = CAST.teo, cal = CAST.cal, het = CAST.hettie, ez = CAST.ezra, lou = CAST.lou;
    pr.root.visible = true; hitchAll();
    seat(P.a, seats[0]); seat(mercy, seats[1]); seat(teo, seats[2], 0.4); seat(het, seats[3]); seat(cal, seats[4]); seat(ez, seats[5]);
    lou.setPos(c.x + 6.8, c.z - 5.2, 0); lou.faceNow(SPOTS.campFire); lou.play('Idle_Loop');
    pr.setPos(c.x - 2.6, c.z + 2.6); pr.faceNow(SPOTS.campFire); pr.play('Sitting_Idle_Loop'); pr.root.position.y = height(c.x - 2.6, c.z + 2.6) - 0.02;
    P.draw(false);
    C.shot({ from: V3(c.x + 7, height(c.x + 7, c.z + 7) + 2.2, c.z + 7), to: V3(c.x + 5.5, height(c.x + 5.5, c.z + 5.5) + 1.8, c.z + 5.5), look: V3(c.x, 0.9, c.z), dur: 8, fov: 40 });
    await C.fade(0, 1.6);
    await E.wait(2.5);
    const meat = S.flags.meat;
    await scene([
      ...(meat ? [
        ['pruitt', 'Who got the cow?', { to: 'cal', shot: 'close' }],
        ['cal', 'Marsh did. Well. We did. Marsh shot it.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'Look at that. Good. That\'s good, Cal.', { to: 'cal', shot: 'close' }],
        ['cal', 'Thanks.', { to: 'pruitt', shot: 'keep', dur: 1.4 }],
      ] : [
        ['pruitt', 'What is it tonight?', { to: 'lou', shot: 'close' }],
        ['lou', 'It\'s beans.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'It\'s always beans.', { to: 'lou', shot: 'keep' }],
      ]),
      async () => { pr.once('Interact', { upperOnly: true }); await E.wait(0.9); },
      ['teo', 'Why\'ve you got that book?', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 } }],
      ['pruitt', 'This? This is everybody that went in the Rows and didn\'t come back out.', { to: 'teo', shot: 'close' }],
      ['teo', 'Why?', { to: 'pruitt' }],
      ['pruitt', 'Why\'d they go in, or why\'ve I got the book?', { to: 'teo' }],
      ['teo', 'Both.', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 } }],
      ['pruitt', 'Well. They went in \'cause they wanted out. And I write \'em down \'cause somebody ought to.', { to: 'teo', shot: 'close' }],
      ['teo', 'Are you in it?', { to: 'pruitt' }],
      ['pruitt', 'Ha. No. No, I\'m right here, kid.', { to: 'teo', shot: 'two', cam: { dist: 5 } }],
      ['teo', 'How many people are in it?', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 } }],
      ['pruitt', 'Two hundred and— Hettie, what is it?', { to: 'hettie' }],
      ['hettie', 'Don\'t ask me, it\'s your book.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Two hundred and something.', { to: 'teo', shot: 'close' }],
      ['pruitt', 'This week\'s is Dale Ochoa. Anybody know Dale?', { to: 'jody', shot: () => C.shot({ from: () => pr.headPos().add(V3(0.8, 0.25, 1.2)), look: () => pr.bonePos('hand_l').add(V3(0, -0.1, 0)), dur: 4, fov: 36 }) }],
      ['ezra', 'Dale did shoes. In Lowgate.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Did he? Huh.', { to: 'ezra' }],
      ['pruitt', 'Dale.', { to: 'jody', shot: () => C.shot({ from: V3(c.x + 5, height(c.x + 5, c.z - 4) + 1.4, c.z - 4), to: V3(c.x + 4.6, height(c.x + 4.6, c.z - 3.6) + 1.4, c.z - 3.6), look: V3(c.x, 0.9, c.z), dur: 5, fov: 42 }) }],
      ['', 'Dale.', { who: 'EVERYONE', shot: 'keep' }],
      ['teo', '…Dale.', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 }, dur: 1.6 }],
    ]);
    // Jody can ask where he went today
    C.close(P.a, { at: pr, fov: 32 });
    const ask = await C.choice('', ['Where\'d you go today?', 'Say nothing.']);
    if (ask === 0) {
      S.flags.askedPruitt = true;
      await scene([
        ['jody', 'Where\'d you go today?', { to: 'pruitt', shot: 'keep' }],
        ['pruitt', 'Hm? Oh, around. Down the river. There\'s a fella fishing down there, you see him?', { to: 'jody', shot: 'close' }],
        ...(S.flags.metGil ? [['jody', 'Yeah.', { to: 'pruitt', shot: 'ots' }]] : [['jody', 'No.', { to: 'pruitt', shot: 'ots' }]]),
        ['pruitt', 'Nice guy. Talks a lot.', { to: 'jody', shot: 'close' }],
        ['mercy', 'So do you.', { to: 'pruitt', shot: 'close' }],
        ['pruitt', 'So do I, that\'s true.', { to: 'mercy' }],
        ...(S.flags.gilCoffee ? [
          ['jody', 'He said you brought him coffee.', { to: 'pruitt', shot: 'ots' }],
          ['pruitt', '…I brought him chicory. He doesn\'t know the difference, he just got here.', { to: 'jody', shot: 'close', cam: { dist: 1.7 } }],
          async () => { S.flags.pruittChicory = true; await E.wait(0.6); },
          ['pruitt', 'Okay. Who wants the last of this?', { to: 'lou', shot: 'two', cam: { dist: 6 } }],
        ] : [
          ['pruitt', 'Didn\'t get a horse, though.', { to: 'jody', shot: 'keep' }],
        ]),
      ]);
    }
    await E.wait(0.6);
    await C.fade(1, 1.4);
    // later: everyone gone to bed but Jody and the boy
    SKY.tod = 23.2; E.fireMul = 0.6;
    for (const k of ['pruitt', 'cal', 'hettie', 'ezra', 'lou']) CAST[k].root.visible = false;
    mercy.root.visible = false;
    seat(P.a, seats[0]); seat(teo, seats[1], 0.36);
    C.shot({ from: V3(c.x + 3.6, height(c.x + 3.6, c.z - 2.8) + 1.2, c.z - 2.8), look: V3(c.x - 1.2, 0.9, c.z + 1), dur: 6, fov: 40 });
    await C.fade(0, 1.6);
    await E.wait(1.8);
    await scene([
      ['teo', 'Marsh.', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
      ['jody', 'Mm.', { to: 'teo', shot: 'ots' }],
      ['teo', 'Is it always this dark here?', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
      ['jody', 'Only at night.', { to: 'teo' }],
      ['teo', '…Yeah. Okay.', { to: 'jody', shot: 'keep', dur: 1.8 }],
      ['jody', 'Go to bed, Teo.', { to: 'teo', shot: 'close' }],
    ]);
    walkTo(teo, SPOTS.wagon.x + 1.4, SPOTS.wagon.z - 1.2, { speed: 1.1 }).then(() => teo.root.visible = false);
    C.close(P.a, { at: SPOTS.campFire, dist: 1.6, dolly: 0.2, dur: 6 });
    await E.wait(3);
    // a tick behind the eye
    AU.mark(); E.stillOn = true; await E.waitReal(0.12); E.stillOn = false; await E.wait(0.4); AU.mark(); E.stillOn = true; await E.waitReal(0.08); E.stillOn = false;
    await E.wait(1.6);
    await C.fade(1, 2.2);
  },

  // ---------------- dawn: they come up the canyon ----------------
  async dawn(first) {
    const c = MAP.camp; stopClock();
    await cutIn(); await C.fade(1, 0.3);
    SKY.tod = 6.05; E.fireMul = 0.25; AU.setMood('none');
    const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo;
    for (const k of ['pruitt', 'cal', 'hettie', 'ezra', 'lou', 'teo']) CAST[k].root.visible = true;
    mercy.root.visible = true; hitchAll();
    // Jody asleep by the hitch, on her bedroll
    const bed = V3(SPOTS.hitch.x + 2.6, 0, SPOTS.hitch.z + 3.2);
    P.a.setPos(bed.x, bed.z, 1.2); P.a.play('LayToIdle', { from: 0, speed: 0, fade: 0 }); P.draw(false);
    const roll = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 2.0), new THREE.MeshStandardMaterial({ color: 0x5a5a48, roughness: 1 })); roll.position.set(bed.x, height(bed.x, bed.z) + 0.04, bed.z); roll.rotation.y = 1.2; E.scene.add(roll);
    pr.setPos(SPOTS.pruittTable.x, SPOTS.pruittTable.z + 2, Math.PI); pr.play('Idle_Loop');
    cal.setPos(SPOTS.tents[2].x + 1, SPOTS.tents[2].z + 2.5, 0); cal.play('Idle_Loop');
    ez.setPos(SPOTS.wagon.x + 2, SPOTS.wagon.z - 1.5, 0); ez.play('Idle_Loop');
    het.setPos(SPOTS.workshop.x - 1, SPOTS.workshop.z + 1, -1.6); het.play('Idle_Loop');
    lou.setPos(c.x + 6.8, c.z - 5.2, 0); lou.play('Idle_Loop');
    teo.setPos(SPOTS.wagon.x + 0.6, SPOTS.wagon.z - 0.6, 0); teo.root.visible = false;
    mercy.setPos(bed.x + 1.6, bed.z - 1.2, 0); mercy.faceNow(P.a.pos); mercy.play('Crouch_Idle_Loop'); mercy.hold('SniperRifle_1', { scale: 0.7, rot: [0, Math.PI / 2, Math.PI / 2], pos: [0.12, 0.02, -0.02] });
    C.shot({ from: () => P.a.headPos().add(V3(0.9, 0.5, 0.9)), look: () => P.a.headPos(), dur: 5, fov: 34 });
    await C.fade(0, 1.2);
    AU.snort(); await E.wait(1.4);
    await scene([
      ['mercy', 'Marsh. Marsh. Get up.', { to: 'jody', shot: 'keep' }],
      async () => { P.a.play('LayToIdle', { loop: false, fade: 0.1 }); await E.wait(1.6); AU.engine && AU.engine(10, 120); },
      ['jody', 'What—', { to: 'mercy', shot: 'close' }],
      ['mercy', 'Lights. In the canyon.', { to: 'jody', shot: 'close' }],
    ]);
    // headlights in the canyon
    const lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.SpotLight(0xe8f0ff, 60, 70, 0.5, 0.6, 1.2); const p = V3(SPOTS.campEntry.x - 30 - i * 8, 0, SPOTS.campEntry.z - 20 - i * 6); l.position.set(p.x, height(p.x, p.z) + 1.1, p.z); l.target.position.set(c.x, 0, c.z); E.scene.add(l, l.target); lights.push(l); }
    C.shot({ from: () => P.a.headPos().add(V3(-0.6, 0.3, 0.8)), look: V3(SPOTS.campEntry.x - 20, 2, SPOTS.campEntry.z - 14), dur: 3, fov: 40 });
    await E.wait(1.2);
    await scene([
      ['pruitt', 'Everybody up! Up! Lou, get the kid in the wagon!', { to: 'lou', shot: 'close' }],
      ['cal', 'Who is it? Who is it?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'Get your gun, Cal.', { to: 'cal', shot: 'keep' }],
    ]);
    lights.forEach(l => E.scene.remove(l, l.target));
    await cutOut();
    E.scene.remove(roll);
    P.a.play('Idle_Loop'); P.draw(true);
    await defend();
  },

  // ---------------- after ----------------
  async after(first) {
    const c = MAP.camp; const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo;
    if (first) { SKY.tod = 6.5; S.flags.workshopSaved ??= true; }
    await cutIn(); await C.fade(1, 0.8);
    SKY.tod = Math.max(SKY.tod, 6.6); AU.setMood('none');
    clearFight();
    for (const k of ['pruitt', 'cal', 'hettie', 'lou', 'teo']) { CAST[k].root.visible = true; CAST[k].hold(null); }
    mercy.hold(null); P.draw(false);
    if (!S.flags.workshopSaved) burnt(); else if (wsFire) { wsFire(); wsFire = null; }
    const w = SPOTS.wagon; const body = V3(w.x + 2.6, 0, w.z - 2.4);
    ez.root.visible = true; ez.hold(null); ez.setPos(body.x, body.z, 0.4); ez.play('Death01', { loop: false, from: 5, fade: 0 });
    het.setPos(body.x + 0.8, body.z + 0.6, 0); het.faceNow(body); het.play('Fixing_Kneeling');
    pr.setPos(body.x - 1.8, body.z + 1.4, 0); pr.faceNow(body); pr.play('Idle_Loop');
    cal.setPos(body.x + 2.4, body.z - 1.6, 0); cal.faceNow(body); cal.play('Idle_FoldArms_Loop');
    mercy.setPos(body.x - 2.6, body.z - 1.2, 0); mercy.faceNow(body); mercy.play('Idle_Loop');
    P.a.setPos(body.x - 0.6, body.z - 2.6, 0); P.a.faceNow(body); P.a.play('Idle_Loop');
    teo.setPos(w.x + 0.4, w.z - 1.4, 0); teo.faceNow(body); teo.play('Idle_Loop');
    lou.setPos(w.x - 1.6, w.z - 2, 0); lou.faceNow(body); lou.play('Idle_FoldArms_Loop');
    C.shot({ from: V3(body.x + 4, height(body.x + 4, body.z + 3) + 1.7, body.z + 3), look: () => het.headPos().add(V3(0, -0.4, 0)), dur: 8, fov: 38 });
    await C.fade(0, 2);
    await E.wait(3);
    await scene([
      ['hettie', 'He\'s gone, Abel.', { to: 'pruitt', shot: 'keep' }],
      ['pruitt', 'Okay.', { to: 'hettie', shot: 'close', dur: 2.2 }],
      async () => { await E.wait(1.2); },
      ['cal', 'How\'d they know? How\'d they know we were here?', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'I don\'t know, Cal.', { to: 'cal', shot: 'close' }],
      ['cal', 'It\'s him. They came for him. They followed him or something, he\'s got that thing in his—', { to: 'pruitt', shot: 'close' }],
      ['mercy', 'He was asleep, Cal. He was in the wagon.', { to: 'cal', shot: 'close' }],
      ['cal', 'So?', { to: 'mercy' }],
      ['hettie', 'Not now, Carl.', { to: 'cal', shot: 'close' }],
      ['cal', 'It\'s—', { to: 'hettie', shot: 'keep', dur: 0.9 }],
      ['hettie', 'Not now.', { to: 'cal', shot: 'keep' }],
    ]);
    // the workshop
    const ws = SPOTS.workshop;
    het.setPos(ws.x - 3.4, ws.z + 1.4, 0); het.faceNow(ws); het.play('Idle_Loop');
    P.a.setPos(ws.x - 4.6, ws.z - 0.2, 0); P.a.faceNow(het.pos); het.faceNow(P.a.pos);
    C.shot({ from: V3(ws.x - 7, height(ws.x - 7, ws.z + 3) + 1.6, ws.z + 3), look: V3(ws.x + 1.5, 1.4, ws.z), dur: 4, fov: 42 });
    await E.wait(2.2);
    await scene(S.flags.workshopSaved ? [
      ['hettie', 'They didn\'t get the shop.', { to: 'jody', shot: 'close' }],
      ['jody', 'No.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'Thank you for that, honey.', { to: 'jody', shot: 'close' }],
    ] : [
      ['hettie', 'All my stuff was in there.', { to: 'jody', shot: 'close' }],
      ['jody', 'I know.', { to: 'hettie', shot: 'ots' }],
      ['hettie', 'All of it, Jody.', { to: 'jody', shot: 'close', dur: 2.4 }],
    ]);
    // Pruitt
    pr.setPos(ws.x - 7.6, ws.z - 1, 0); pr.faceNow(P.a.pos); P.a.faceNow(pr.pos);
    await scene([
      ['pruitt', 'We\'re going. Whatever fits on the wagon. River Bend, by the old pump.', { to: 'jody', shot: 'close' }],
      ['jody', 'Ezra.', { to: 'pruitt', shot: 'ots' }],
      ['pruitt', 'We\'ll put him by the rocks. Then we go.', { to: 'jody', shot: 'close' }],
    ]);
    // the cairn
    await C.fade(1, 1.6);
    ez.root.visible = false;
    const cairnP = V3(c.x - 26, 0, c.z + 18); const cairn = cairnMesh(); cairn.position.set(cairnP.x, height(cairnP.x, cairnP.z), cairnP.z); E.scene.add(cairn);
    SKY.tod = 7.1;
    const ring = [[pr, -2.2, 0.4], [het, -1.2, 1.9], [cal, 0.4, 2.4], [mercy, 1.9, 1.4], [lou, 2.4, -0.2], [teo, -2.0, -1.4], [P.a, 0.6, -2.4]];
    for (const [a, dx, dz] of ring) { a.setPos(cairnP.x + dx, cairnP.z + dz, 0); a.faceNow(cairnP); a.play('Idle_Loop'); }
    C.shot({ from: V3(cairnP.x + 6, height(cairnP.x + 6, cairnP.z - 5) + 2.2, cairnP.z - 5), to: V3(cairnP.x + 5, height(cairnP.x + 5, cairnP.z - 4) + 2, cairnP.z - 4), look: V3(cairnP.x, 0.7, cairnP.z), dur: 9, fov: 40 });
    await C.fade(0, 2);
    await E.wait(2);
    await scene([
      async () => { pr.once('Interact', { upperOnly: true }); await E.wait(1.2); },
      ['pruitt', 'Ezra Coyle.', { to: 'jody', shot: () => C.shot({ from: () => pr.headPos().add(V3(0.8, 0.2, 1.2)), look: () => pr.bonePos('hand_l').add(V3(0, -0.1, 0)), dur: 4, fov: 36 }) }],
      async () => { await E.wait(1.6); },
      ['pruitt', 'Ezra.', { to: 'jody', shot: 'close' }],
      ['', 'Ezra.', { who: 'EVERYONE', shot: () => C.shot({ from: V3(cairnP.x - 5, height(cairnP.x - 5, cairnP.z + 4) + 1.5, cairnP.z + 4), look: V3(cairnP.x, 0.8, cairnP.z), dur: 5, fov: 44 }) }],
      ['teo', 'Ezra.', { to: 'pruitt', shot: 'close', cam: { dist: 1.5 }, dur: 1.6 }],
    ]);
    await E.wait(1.5);
    await cutOut();
  },

  // ---------------- to River Bend ----------------
  async move(first) {
    const c = MAP.camp; const c2 = MAP.camp2; const pr = CAST.pruitt, cal = CAST.cal, het = CAST.hettie, lou = CAST.lou, teo = CAST.teo;
    if (first) { SKY.tod = 7.2; if (S.flags.workshopSaved === false) burnt(); }
    await cutIn(); await C.fade(1, 0.6);
    for (const k of ['hettie', 'lou']) CAST[k].root.visible = false; // they take the wagon round by the road
    const ex = V3(SPOTS.campEntry.x + 6, 0, SPOTS.campEntry.z + 6);
    dime.setPos(ex.x, ex.z, Math.PI * 1.25); P.mounted || P.mount(dime);
    mHorse.setPos(ex.x + 3, ex.z + 2, Math.PI * 1.25); mHorse.rider || mHorse.mount(mercy);
    crew.pH.setPos(ex.x - 3, ex.z + 2, Math.PI * 1.25); crew.pH.rider || crew.pH.mount(pr); pr.root.visible = true;
    crew.cH.setPos(ex.x + 1, ex.z + 5, Math.PI * 1.25); crew.cH.rider || crew.cH.mount(cal); cal.root.visible = true;
    crew.eH.setPos(ex.x - 1, ex.z + 7, Math.PI * 1.25); // Moth, with nobody on her
    teo.root.visible = true; (S.flags.leftTeo ? mHorse : dime).carry(teo);
    AU.setMood('ride'); clock(8.6, 300);
    await C.fade(0, 1);
    await cutOut();
    C.obj('Ride to River Bend');
    const legs = [...MAP.canyon].reverse().slice(1).concat([[255, 140], [80, 170], [-36, 172], [c2.x, c2.z]]);
    const stops = [rideAlong(mHorse, P, 1, 3), rideAlong(crew.pH, P, -1, 4), rideAlong(crew.cH, P, -2, 8), rideAlong(crew.eH, P, 2, 9)];
    let li = 0, rm = marker(V3(legs[0][0], 0, legs[0][1]));
    const tick = E.add(() => { const p = dime.pos; const L = legs[li]; if (Math.hypot(p.x - L[0], p.z - L[1]) < 26 && li < legs.length - 1) { li++; rm(); rm = marker(V3(legs[li][0], 0, legs[li][1])); } });
    window.__via = legs.slice(0, -1).map(v => v.slice());
    const talks = [
      [['teo', 'Where are we going?'], ['jody', 'River.'], ['teo', 'There\'s a river?'], ['jody', 'Sort of.']],
      [['cal', 'Moth keeps looking round.'], ['mercy', 'Yeah.'], ['cal', 'Like she\'s waiting for him.'], ['mercy', 'Cal.'], ['cal', 'Sorry.']],
      [['pruitt', 'There\'s an old pump at the Bend. Water\'s okay if you boil it.'], ['mercy', 'Is there shade?'], ['pruitt', 'There\'s a tree.'], ['mercy', 'One tree.'], ['pruitt', 'It\'s a good tree.']],
    ];
    let ti = 0; const tt = E.add(() => { if (ti < talks.length && !C._talking && li >= 2 + ti * 2) { C._talking = true; chatter(talks[ti++]).then(() => C._talking = false); } });
    await waitNear(V3(c2.x, 0, c2.z), 20);
    E.remove(tick); E.remove(tt); rm(); C.obj(null); window.__via = null;
    await E.until(() => !C._talking);
    stops.forEach(s => s());
    // the new camp
    await cutIn(); await C.fade(1, 1.2);
    stopClock(); CAMP2.g.visible = true; SKY.tod = Math.max(SKY.tod, 9.4); E.fireMul = 0.5;
    for (const h of [dime, mHorse, crew.pH, crew.cH, crew.eH]) { if (h.rider) h.dismount(); h.carry && h.carry(null); }
    if (P.mounted) P.dismount();
    [dime, mHorse, crew.pH, crew.cH, crew.eH].forEach((h, i) => h.setPos(SPOTS.c2Hitch.x + 1, SPOTS.c2Hitch.z - 6 + i * 3, 1.7));
    het.root.visible = true; lou.root.visible = true;
    het.setPos(SPOTS.c2Wagon.x + 2, SPOTS.c2Wagon.z - 1.6, 0); het.play('PickUp_Table'); lou.setPos(SPOTS.c2Wagon.x - 2, SPOTS.c2Wagon.z - 1, 0); lou.play('Idle_Loop');
    seat(teo, SPOTS.c2Seats[0], 0.36); seat(P.a, SPOTS.c2Seats[1]);
    pr.setPos(c2.x - 1.4, c2.z - 3.6, 0); pr.faceNow(V3(c2.x, 0, c2.z)); pr.play('Idle_FoldArms_Loop');
    mercy.setPos(c2.x + 3.4, c2.z - 2.4, 0); mercy.faceNow(V3(c2.x, 0, c2.z)); mercy.play('Idle_Loop');
    cal.setPos(SPOTS.c2Hitch.x - 1, SPOTS.c2Hitch.z, 0); cal.faceNow(crew.eH.pos); cal.play('Idle_Loop');
    C.shot({ from: V3(c2.x + 14, height(c2.x + 14, c2.z + 12) + 4, c2.z + 12), to: V3(c2.x + 11, height(c2.x + 11, c2.z + 9) + 3, c2.z + 9), look: V3(c2.x, 1, c2.z), dur: 8, fov: 44 });
    await C.fade(0, 1.8);
    await E.wait(3);
    await scene([
      ['pruitt', 'Okay. It\'s not much.', { to: 'mercy', shot: 'close' }],
      ['mercy', 'It\'s flat.', { to: 'pruitt', shot: 'close' }],
      ['pruitt', 'It\'s flat. That\'s something.', { to: 'mercy' }],
    ]);
    // Teo, drawing
    C.close(teo, { at: P.a, dist: 1.6 });
    await E.wait(1.6);
    await scene([
      ['jody', 'What are you drawing?', { to: 'teo', shot: 'ots' }],
      ['teo', 'It\'s Ezra.', { to: 'jody', shot: 'close', cam: { dist: 1.5 } }],
    ]);
    await notebook([3], [[3, ['teo', 'It\'s not good. He looks like a potato.']], [3, ['jody', 'He did a bit.']]]);
    await scene([
      ['teo', '…Yeah.', { to: 'jody', shot: 'close', cam: { dist: 1.5 }, dur: 1.8 }],
    ]);
    C.shot({ from: V3(c2.x - 10, height(c2.x - 10, c2.z - 14) + 2.4, c2.z - 14), to: V3(c2.x - 14, height(c2.x - 14, c2.z - 18) + 4, c2.z - 18), look: V3(c2.x, 1, c2.z), dur: 9, fov: 44 });
    await E.wait(4.5);
    await C.fade(1, 2.5);
    AU.setMood('none');
    await C.card('', 'END OF CHAPTER III', '', 4);
    SAVE.set({ chapter: 3, cp3: 0 });
    await C.fade(0, 0.1); C.letterbox(false);
    document.getElementById('menu').classList.remove('off');
    document.querySelector('#menu .tag').textContent = 'Chapter IV is being built. Thanks for playing this far.';
    document.getElementById('play').textContent = 'Start over'; document.getElementById('cont').style.display = 'none';
    await new Promise(() => {});
  },
};

// ======================================================================
// ---------- side things during the day ----------
async function talk(a, lines) {
  await cutIn(); a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  const key = Object.keys(CAST).find(k => CAST[k] === a);
  await scene(lines.map(l => typeof l === 'function' ? l : [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
async function louTalk() {
  await talk(CAST.lou, [
    ['lou', 'You want mush? There\'s mush.'],
    ['jody', 'I had some.'],
    ['lou', 'Have more. There\'s a lot.'],
    ['lou', 'Hey, there\'s a guy camped down by the river. West of the ford. Been there two days.'],
    ['jody', 'Doing what?'],
    ['lou', 'Fishing.'],
    ['jody', 'There\'s no fish in there.'],
    ['lou', 'That\'s what I said. I said that to Abel.'],
  ]);
  S.flags.louGil = true;
  C.hint('Someone is camped by the river, west of the ford.', 5);
}
async function ezraWood() {
  const ez = CAST.ezra;
  ez.play('Idle_Loop');
  await talk(ez, [
    ['ezra', 'You want to do some of this?'],
    ['jody', 'No.'],
    ['ezra', 'Didn\'t think so.'],
    ['ezra', 'I had that dream again. With the boat.'],
    ['jody', 'The big boat.'],
    ['ezra', 'Big boat. There\'s a lady on it yelling at me about a rope. I think I was supposed to do the rope.'],
    ['jody', 'Maybe you were a sailor.'],
    ['ezra', 'Maybe. Or I was on a boat one time and I messed up the rope.'],
    ['ezra', 'You see the kid\'s drawings?'],
    ['jody', 'Some.'],
    ['ezra', 'He did me. It\'s not good. I look like a potato.'],
  ]);
  ez.play('TreeChopping_Loop');
  S.flags.ezraTalk = true;
}
async function chop() {
  const c = MAP.camp; P.controls = false; P.a.busy = true;
  P.a.setPos(c.x + 11.6, c.z - 12.6); P.a.faceNow(V3(c.x + 12.4, 0, c.z - 13.4));
  const t = E.wait(5.2); P.a.play('TreeChopping_Loop');
  const k = E.add(() => {}); let n = 0; const f = setInterval(() => { if (n++ < 4) AU.punch(); }, 1200);
  await t; clearInterval(f); E.remove(k); P.a.play('Idle_Loop'); P.a.busy = false; P.controls = true;
  chatter([['ezra', 'Huh. Okay. You\'re better at that than me.']]);
  S.flags.choppedWood = true;
}
async function reading() {
  const teo = CAST.teo; const wb = V3(SPOTS.wagon.x + 2.4, 0, SPOTS.wagon.z - 1.0);
  await cutIn();
  P.a.setPos(wb.x + 0.2, wb.z + 1.4, Math.PI); P.a.faceNow(wb); P.a.play('Crouch_Idle_Loop');
  C.shot({ from: V3(wb.x + 2.4, height(wb.x, wb.z) + 1.5, wb.z + 1.6), look: () => teo.headPos().add(V3(0, -0.3, 0)), dur: 4, fov: 38 });
  await E.wait(1);
  await scene([
    ['mercy', 'Okay. What\'s that one?', { to: 'teo', shot: 'keep' }],
    ['teo', 'C… A…', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', 'Cat. That\'s cat.', { to: 'teo', shot: 'close' }],
    ['teo', 'There\'s no cat in this. It\'s about pumps.', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', 'It\'s a word, it doesn\'t have to be in the— okay. What\'s this one.', { to: 'teo' }],
    ['teo', 'Pressure.', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', '…Yeah. That\'s right.', { to: 'teo', shot: 'close', dur: 1.8 }],
    ['jody', 'He reads?', { to: 'mercy', shot: 'ots' }],
    ['mercy', 'He reads "pressure." He doesn\'t read cat.', { to: 'jody', shot: 'close' }],
    ['teo', 'I read cat. I just said there\'s no cat.', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', 'What about this, then. The big one at the top.', { to: 'teo' }],
    async () => { C.shot({ from: () => teo.headPos().add(V3(0.15, 0.25, 0.1)), look: wb.clone().setY(height(wb.x, wb.z)), dur: 3, fov: 40 }); await E.wait(1.6); },
    ['teo', 'Halvorsen-Teague.', { to: 'mercy', shot: 'keep' }],
    async () => { C.two(mercy, P.a, { dist: 3.4 }); await E.wait(2.2); },
    ['jody', 'Where\'d you learn that one?', { to: 'teo', shot: 'ots' }],
    ['teo', 'I don\'t know. It\'s on stuff.', { to: 'jody', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', 'Okay. That\'s enough for today.', { to: 'teo', shot: 'close' }],
    ['teo', 'We only did three!', { to: 'mercy', shot: 'close', cam: { dist: 1.4 } }],
    ['mercy', 'Go help Ezra with the wood.', { to: 'teo' }],
  ]);
  S.flags.teoRead = true;
  await cutOut();
  P.a.play('Idle_Loop');
  walkTo(teo, MAP.camp.x + 8.2, MAP.camp.z - 9.6, { speed: 1.2, face: CAST.ezra }).then(() => teo.play('Idle_FoldArms_Loop'));
  chatter([['mercy', 'You hear that?'], ['jody', 'Yeah.'], ['mercy', 'Okay. Just checking.']]);
}

// ---------- the stranger at the river ----------
async function stranger(gil, canteen) {
  S.flags.metGil = true;
  await cutIn();
  if (P.mounted) { const h = P.mounted; P.dismount(); h.setPos(gil.pos.x + 6, gil.pos.z + 6); }
  const sp = SPOTS.strangerSeat;
  P.a.setPos(sp.x - 1.6, sp.z + 2.6, 0); P.a.faceNow(gil.pos); gil.lookAt(P.a, 1);
  C.shot({ from: V3(sp.x + 3.2, height(sp.x + 3.2, sp.z + 2) + 1.4, sp.z + 2), look: () => gil.headPos(), dur: 4, fov: 38 });
  await E.wait(1.2);
  await scene([
    ['gil', 'Morning! Afternoon. Is it afternoon?', { to: 'jody', shot: 'keep' }],
    ['jody', 'About.', { to: 'gil', shot: 'ots' }],
    ['gil', 'You\'re with the folks up the canyon.', { to: 'jody', shot: 'close' }],
    ['jody', 'Who says?', { to: 'gil' }],
    ['gil', 'Nobody. You came from that way.', { to: 'jody', gesture: 'Interact' }],
    ['jody', 'Catching anything?', { to: 'gil', shot: 'ots' }],
    ['gil', 'Not really. Not yet. I hear it\'s mostly patience.', { to: 'jody', shot: 'close' }],
    ['jody', 'There\'s no fish in there.', { to: 'gil' }],
    ['gil', '…Huh.', { to: 'jody', shot: 'keep', dur: 1.4 }],
    ['gil', 'Well. That explains a lot.', { to: 'jody', shot: 'close' }],
    ['gil', 'I\'m Gil. I came down on the lift. Not the last one. The one before.', { to: 'jody' }],
    ['jody', 'You remember your name?', { to: 'gil', shot: 'ots' }],
    ['gil', 'No. It was on my shirt.', { to: 'jody', shot: 'close' }],
  ]);
  let asked = new Set();
  for (;;) {
    C.ots(P.a, gil, { fov: 34 });
    const opts = [['boots', 'Nice boots.'], ['canteen', 'Where\'d you get the canteen?'], ['bye', 'Good luck with the fish.']].filter(o => !asked.has(o[0]));
    const k = opts[await C.choice('', opts.map(o => o[1]))][0]; asked.add(k);
    if (k === 'boots') {
      S.flags.gilBoots = true;
      await scene([
        ['jody', 'Nice boots.', { to: 'gil', shot: 'keep' }],
        ['gil', 'Oh. Yeah. They come with you. On the lift.', { to: 'jody', shot: 'close' }],
        ['jody', 'Mine didn\'t.', { to: 'gil', shot: 'ots' }],
        ['gil', 'Huh. Maybe they\'re doing it better now.', { to: 'jody', shot: 'close' }],
      ]);
    } else if (k === 'canteen') {
      S.flags.gilCanteen = true;
      C.shot({ from: canteen.position.clone().add(V3(0.5, 0.45, 0.6)), look: canteen.position.clone(), dur: 3, fov: 30 });
      await E.wait(1.8);
      await scene([
        ['jody', 'Where\'d you get the canteen?', { to: 'gil', shot: 'keep' }],
        ['gil', 'This? It was in the stuff. Somebody\'s, I guess.', { to: 'jody', shot: 'close' }],
        ...(S.flags.sawNotebook ? [['jody', 'Huh.', { to: 'gil', shot: 'ots', dur: 1.4 }]] : []),
      ]);
    } else break;
  }
  await scene([
    ['jody', 'Good luck with the fish.', { to: 'gil', shot: 'ots' }],
    ['gil', 'Ha. Thanks. Hey, your friend came by earlier. Older fella, beard. Talks a lot.', { to: 'jody', shot: 'close' }],
    ['jody', 'Okay.', { to: 'gil' }],
    ['gil', 'Tell him thanks for the coffee.', { to: 'jody', shot: 'close' }],
    ['jody', 'Coffee.', { to: 'gil', shot: 'ots', dur: 1.4 }],
    ['gil', 'Yeah, he… Was he not supposed to?', { to: 'jody', shot: 'close' }],
    ['jody', 'No. It\'s fine.', { to: 'gil', shot: 'keep' }],
  ]);
  S.flags.gilCoffee = true;
  await cutOut();
}

// ---------- hunting with Cal ----------
async function hunt() {
  const cal = CAST.cal; const cH = crew.cH;
  await talk(cal, [
    ['cal', 'Lou says we\'re out of meat. Like out out.'],
    ['jody', 'So?'],
    ['cal', 'So there\'s wild cows out past the canyon. South a bit. Pruitt said I could go if somebody came.'],
    ['jody', 'Pruitt said somebody?'],
    ['cal', 'He said you. He said, take Marsh.'],
    ['jody', 'Okay. Get your horse.'],
  ]);
  // mount up
  await cutIn(); await C.fade(1, 0.5);
  dime.setPos(SPOTS.hitch.x + 3, SPOTS.hitch.z, 2.6); P.mounted || P.mount(dime);
  cH.setPos(SPOTS.hitch.x + 3, SPOTS.hitch.z + 3.4, 2.6); cH.rider || cH.mount(cal); cal.hold('Revolver_1');
  await C.fade(0, 0.8); await cutOut();
  const herdAt = HUNT.clone();
  const cows = herd(6, herdAt.x, herdAt.z, 16);
  const stopR = rideAlong(cH, P, -1, 2.5);
  const legs = [...MAP.canyon].reverse().slice(1).concat([[372, 200], [herdAt.x + 10, herdAt.z + 70]]);
  window.__via = legs.slice(0, -1).map(v => v.slice());
  chatter([['cal', 'You ever eat one of these before?'], ['jody', 'Couple times.'], ['cal', 'Is it good?'], ['jody', 'It\'s meat.']]);
  await goal(V3(herdAt.x + 10, 0, herdAt.z + 70), 12, 'Ride south with Cal to the wild cattle');
  window.__via = null;
  stopR();
  // on foot from here
  await cutIn();
  P.autoRide = () => ({ speed: 0, turn: 0 }); await E.until(() => dime.speed < 0.5); P.autoRide = null;
  const hp = dime.pos.clone(); P.dismount(); cH.dismount(); cH.setPos(hp.x + 3, hp.z + 1);
  cal.setPos(hp.x + 1.6, hp.z - 1.4, Math.PI); P.a.setPos(hp.x - 0.4, hp.z - 1.6, Math.PI);
  P.a.faceNow(herdAt); cal.faceNow(herdAt); cal.play('Crouch_Idle_Loop');
  C.shot({ from: () => cal.headPos().add(V3(1.2, 0.3, 1.4)), look: herdAt.clone().setY(height(herdAt.x, herdAt.z) + 1), dur: 4, fov: 30 });
  await E.wait(1.4);
  await scene([
    ['cal', 'There. See \'em?', { who: 'Cal', shot: 'keep' }],
    ['jody', 'Yeah. Stay here.', { to: 'cal', shot: 'close' }],
    ['cal', 'I can come.', { to: 'jody', shot: 'close' }],
    ['jody', 'You can stay here.', { to: 'cal', shot: 'keep' }],
  ]);
  await cutOut();
  P.draw(true);
  C.obj('Get close and shoot one'); C.hint('Crouch with <b>C</b> so they don\'t spook. A head shot is cleanest.', 7);
  let killed = null; cows.forEach(s => s.onDie = x => { if (!killed) killed = x; });
  const t0 = E.time; let fledNote = false;
  await E.until(() => {
    if (killed) return true;
    if (!fledNote && cows.every(s => s.pos.distanceTo(herdAt) > 60)) { fledNote = true; chatter([['cal', 'They\'ll stop. They always stop. Give it a minute.']]); cows.forEach(s => { s.home.copy(s.pos); }); }
    if (fledNote && cows.every(s => s.spook <= 0)) fledNote = false;
    if (P.god && E.time - t0 > 40) { cows[0].damage(999, V3(1, 0, 0), 'head'); } // test bot only
    return false;
  });
  const cow = killed; S.flags.meat = true; S.flags.cleanKill = cow.killedBy === 'head';
  await E.wait(2.5);
  C.obj(null); P.draw(false);
  await cutIn();
  const cp = cow.pos.clone();
  cal.setPos(cp.x + 1.4, cp.z + 1.8, 0); cal.faceNow(cp); cal.play('Idle_Loop'); cal.hold(null);
  P.a.setPos(cp.x - 1.2, cp.z + 2.0, 0); P.a.faceNow(cp);
  C.shot({ from: V3(cp.x + 3.4, height(cp.x + 3.4, cp.z - 2.6) + 1.4, cp.z - 2.6), look: () => cal.headPos(), dur: 5, fov: 38 });
  await E.wait(1);
  await scene([
    ...(S.flags.cleanKill ? [['cal', 'Oh, that\'s— right in the head. Okay. Nice.', { to: 'jody', shot: 'keep' }]] : [['cal', 'That\'s a big one. Nice.', { to: 'jody', shot: 'keep' }]]),
    ['cal', 'Lou\'s gonna be happy. Pruitt too.', { to: 'jody', shot: 'close' }],
    ['jody', 'Grab the back legs.', { to: 'cal', shot: 'ots' }],
    async () => { cal.play('Farm_Harvest'); P.a.play('Farm_Harvest'); C.two(P.a, cal, { dist: 4.4 }); await E.wait(2.4); },
    ['cal', 'Can I ask you something?', { to: 'jody', shot: 'close' }],
    ['jody', 'Mm.', { to: 'cal', shot: 'keep' }],
    ['cal', 'Does he ever say stuff? About me. When I\'m not there.', { to: 'jody', shot: 'close' }],
    ['jody', 'Like what?', { to: 'cal', shot: 'ots' }],
    ['cal', 'I don\'t know. Like if I\'m doing okay. Last night I did the bike thing and he just said "I saw, Cal."', { to: 'jody', shot: 'close' }],
  ]);
  cal.play('Idle_Loop'); P.a.play('Idle_Loop');
  C.close(P.a, { at: cal, fov: 34 });
  const c = await C.choice('', ['"He thinks you\'re doing good."', '"Ask him yourself."']);
  if (c === 0) {
    S.flags.calLie = true; S.flags.calTrust = (S.flags.calTrust || 0) + 1;
    await scene([
      ['jody', 'He thinks you\'re doing good. He said so.', { to: 'cal', shot: 'keep' }],
      ['cal', 'He said that?', { to: 'jody', shot: 'close' }],
      ['jody', 'Yeah.', { to: 'cal', shot: 'ots' }],
      ['cal', '…Okay. Okay. Don\'t tell him I asked.', { to: 'jody', shot: 'close' }],
    ]);
  } else {
    S.flags.calAsk = true;
    await scene([
      ['jody', 'Ask him yourself, Cal.', { to: 'cal', shot: 'keep' }],
      ['cal', 'Yeah. No. Yeah, I will.', { to: 'jody', shot: 'close' }],
      ['cal', 'I probably won\'t.', { to: 'jody', shot: 'keep' }],
    ]);
  }
  // back to camp
  await C.fade(1, 1.2);
  HERD.forEach(s => s.dispose());
  dime.setPos(SPOTS.hitch.x + 3, SPOTS.hitch.z, 2.6); P.mounted || P.mount(dime);
  cH.setPos(SPOTS.hitch.x + 3, SPOTS.hitch.z + 3.4, 2.6);
  SKY.tod = Math.max(SKY.tod, 13.5);
  const lou = CAST.lou; lou.faceNow(P.a.pos);
  P.dismount(); cH.rider && cH.dismount();
  cal.setPos(lou.pos.x - 1.6, lou.pos.z + 1.8, 0); P.a.setPos(lou.pos.x - 0.4, lou.pos.z + 2.6, 0); P.a.faceNow(lou.pos); cal.faceNow(lou.pos); lou.faceNow(P.a.pos);
  C.shot({ from: V3(lou.pos.x + 3, height(lou.pos.x + 3, lou.pos.z + 3) + 1.6, lou.pos.z + 3), look: () => lou.headPos(), dur: 4, fov: 38 });
  await C.fade(0, 1);
  await scene([
    ['lou', 'Oh. Okay. That\'s a lot of cow.', { to: 'jody', shot: 'keep' }],
    ['cal', S.flags.cleanKill ? 'Marsh got it in the head. One shot.' : 'Marsh got it.', { to: 'lou', shot: 'close' }],
    ['lou', 'Well, I\'m not cooking the head.', { to: 'cal', shot: 'close' }],
  ]);
  await cutOut();
  cal.setPos(SPOTS.hitch.x + 1.6, SPOTS.hitch.z + 2.4, -1.4); cal.play('Idle_Loop');
}

// ---------- the fight at dawn ----------
let wsFire = null, fightBits = [];
function campCover() {
  const c = MAP.camp; const w = SPOTS.wagon, ws = SPOTS.workshop;
  const pts = [
    [w.x + 1.8, w.z - 1.6], [w.x - 1.8, w.z + 1.2], [SPOTS.cards.x + 1.2, SPOTS.cards.z - 1], [c.x - 9, c.z + 4.6], [c.x - 8, c.z + 6.2],
    [c.x + 6.8, c.z - 7], [c.x + 10.6, c.z - 9.4], [c.x + 8.6, c.z - 10.8], [SPOTS.pruittTable.x, SPOTS.pruittTable.z - 1.6],
    [ws.x - 0.6, ws.z - 2.6], [ws.x - 0.6, ws.z + 2.8], [SPOTS.hitch.x + 1.2, SPOTS.hitch.z],
    ...SPOTS.tents.map(t => [t.x + 1.8, t.z + 1.2]),
    // rocks by the canyon mouth, where they come in
    [SPOTS.campEntry.x + 6, SPOTS.campEntry.z + 10], [SPOTS.campEntry.x + 12, SPOTS.campEntry.z + 4], [SPOTS.campEntry.x + 2, SPOTS.campEntry.z + 14], [SPOTS.campEntry.x + 14, SPOTS.campEntry.z + 12],
  ];
  return pts.map(([x, z]) => ({ x, z, side: 's' }));
}
function rocksAtMouth() {
  const e = SPOTS.campEntry; const out = [];
  for (const [dx, dz, s] of [[6.8, 10.8, 1.3], [12.8, 4.6, 1.1], [2.6, 15, 1.2], [14.8, 12.8, 1.0]]) { const r = prop('rock_face_01', s * 0.5); r.position.set(e.x + dx, height(e.x + dx, e.z + dz) - 0.2, e.z + dz); r.rotation.y = dx; E.scene.add(r); out.push(r); }
  return out;
}
function clearFight() { fightBits.forEach(f => f()); fightBits = []; for (const e of [...G.enemies]) { e.dispose && e.dispose(); } G.enemies.clear(); BIKES.forEach(b => b.dispose && b.dispose()); }
async function defend() {
  const c = MAP.camp; const e = SPOTS.campEntry; const ws = SPOTS.workshop;
  const pr = CAST.pruitt, cal = CAST.cal, ez = CAST.ezra, het = CAST.hettie, lou = CAST.lou;
  G.cover = campCover(); const rocks = rocksAtMouth(); fightBits.push(() => rocks.forEach(r => E.scene.remove(r)));
  pr.hold('Revolver_1'); cal.hold('Shotgun_SawedOff', { scale: 0.85 }); ez.hold('Revolver_3');
  het.root.visible = false; lou.root.visible = false; // in the wagon with the boy
  const allies = [new Ally(pr, { acc: 0.35, dmg: 34 }), new Ally(cal, { acc: 0.3, dmg: 40 }), new Ally(ez, { acc: 0.3, dmg: 34 })];
  mercy.setPos(SPOTS.tents[1].x, SPOTS.tents[1].z - 4, Math.PI); mercy.play('Crouch_Idle_Loop');
  const over = overwatch(mercy, 0.45);
  fightBits.push(() => { allies.forEach(a => a.stop()); over(); });
  AU.setMood('combat');
  C.obj('Hold the camp'); C.hint('Get to cover (<b>Q</b> near cover). <b>Hold E</b> for Deadline.', 7);
  const foes = [];
  const gm = (i, x, z, o = {}) => { const g = new Gunman(LOOK.enforcer(i), x, z, { hp: 80, acc: 0.3, dmg: 15, gun: i % 3 === 0 ? 'AssaultRifle_1' : 'Pistol_1', ...o }); g.alert = true; g.anchor = V3(c.x - 14 + rand(-6, 6), 0, c.z - 14 + rand(-6, 6)); foes.push(g); return g; };
  const bk = (i, x, z) => { const b = new Biker(LOOK.enforcer(i), x, z, Math.atan2(c.x - x, c.z - z), { hp: 60, acc: 0.22, dmg: 13, back: rand(4, 12), lane: rand(-10, 10), speed: 11 }); b.target = { pos: P.a.pos, speed: 0, forward: () => P.a.forward() }; foes.push(b); return b; };
  const alive = () => foes.filter(f => f.alive).length;
  // wave 1: bikes tear in, then men on foot behind them
  for (let i = 0; i < 2; i++) bk(20 + i, e.x - 20 - i * 6, e.z - 18 - i * 6);
  await E.wait(3);
  for (let i = 0; i < 4; i++) gm(i, e.x - 10 - i * 3, e.z - 8 - (i % 2) * 4);
  chatter([['pruitt', 'Behind something! Get behind something!']]);
  await E.until(() => alive() <= 2 || !P.alive);
  // wave 2: two come down the rocks behind the workshop with a can of fuel
  const burners = [];
  for (let i = 0; i < 2; i++) {
    const g = new Gunman(LOOK.enforcer(30 + i), c.x + 44 + i * 2, c.z + 14 - i * 3, { hp: 70, acc: 0.25, dmg: 12, gun: 'Pistol_1' }); burners.push(g); foes.push(g);
    const orig = g.update.bind(g); g.update = dt => { if (g.alert || !g.alive) return orig(dt); burnStep(g, dt); };
  }
  const can = prop('metal_jerrycan', 1); can.position.set(ws.x + 2.4, height(ws.x + 2.4, ws.z) , ws.z - 0.2); can.visible = false; E.scene.add(can); fightBits.push(() => E.scene.remove(can));
  for (let i = 0; i < 3; i++) gm(4 + i, e.x - 14 - i * 4, e.z - 10);
  chatter([['hettie', 'Jody! The shop! They\'re at my shop!']]);
  C.obj('Stop them at Hettie\'s workshop'); const rmW = marker(V3(ws.x, 0, ws.z), 0xff9a50);
  let burnT = 0, burning = false;
  function burnStep(g, dt) {
    if (E.camMode !== 'follow') return;
    const t = V3(ws.x + 1.8, 0, ws.z + (g === burners[0] ? -1.2 : 1.4)); const d = Math.hypot(t.x - g.pos.x, t.z - g.pos.z);
    if (d > 0.6) { g.a.face(t, 6, dt); const f = g.a.forward(); g.pos.x += f.x * 2.6 * dt; g.pos.z += f.z * 2.6 * dt; g.pos.y = E.world.height(g.pos.x, g.pos.z); g.a.playLower('Jog_Fwd_Loop'); g.a.playUpper('Jog_Fwd_Loop'); }
    else { g.a.playLower('Fixing_Kneeling'); g.a.playUpper('Fixing_Kneeling'); can.visible = true; burnT += dt / 2; }
  }
  const bw = E.add(dt => {
    if (!burning && burnT > 10) { burning = true; wsFire = burnWorkshop(); S.flags.workshopSaved = false; chatter([['hettie', 'No! No no no—']]); burners.forEach(b => b.alert = true); }
    if (burners.every(g => !g.alive) || burning) { E.remove(bw); rmW(); if (!burning) { S.flags.workshopSaved = true; chatter([['hettie', 'Thank you! Thank you, honey!']]); } C.obj('Hold the camp'); }
  });
  fightBits.push(() => { E.remove(bw); rmW(); });
  // shooting a burner wakes them both
  burners.forEach(g => { const d = g.damage.bind(g); g.damage = (...a) => { burners.forEach(b => { b.alert = true; }); d(...a); }; });
  await E.until(() => (alive() <= 1 && burners.every(g => !g.alive || g.alert)) || !P.alive);
  // wave 3: the last push. Ezra goes down covering the wagon.
  for (let i = 0; i < 3; i++) gm(8 + i, e.x - 8 - i * 4, e.z - 14, { rusher: i === 2 });
  bk(23, e.x - 30, e.z - 26);
  await E.wait(5);
  if (P.alive) {
    allies[2].stop(); ez.hold(null); ez.lookTarget = null; ez.play('Death01', { loop: false, fade: 0.08 }); AU.hit(1, pan(ez.pos));
    chatter([['cal', 'Ezra! Ezra\'s down!'], ['pruitt', 'Keep shooting! Cal! Keep shooting!']]);
    S.flags.ezraDead = true;
  }
  await E.until(() => alive() === 0 || !P.alive);
  if (!P.alive) return new Promise(() => {});
  AU.setMood('none'); C.obj(null);
  chatter([['pruitt', 'That\'s it. That\'s all of them. Hold on. Hold on.']]);
  if (S.flags.workshopSaved === undefined) S.flags.workshopSaved = true;
  await E.wait(3);
}
function overwatch(a, acc) {
  let t = 2;
  const f = E.add(dt => {
    if (E.camMode !== 'follow') return; t -= dt; if (t > 0) return; t = rand(2.8, 4.4);
    const eye = a.headPos(); const vis = [...G.enemies].filter(e => e.alive && !E.world.blocks(eye, e.head()));
    if (!vis.length) return; const e = vis[Math.floor(Math.random() * vis.length)];
    const m = eye.clone(); fx.flash(m); AU.shot('rifle', a.pos.distanceTo(E.camera.position), pan(m));
    if (Math.random() < acc) { e.damage(70, e.head().sub(m).normalize(), 'body'); fx.tracer(m, e.head()); } else fx.tracer(m, e.head().add(V3(rand(-1, 1), rand(0, 1), rand(-1, 1))));
  });
  return () => E.remove(f);
}
// fire on the workshop: big flames, a light, smoke; the shack chars as it burns
function burnWorkshop() {
  const ws = SPOTS.workshopG; const p = ws.position.clone();
  const g = new THREE.Group(); g.position.copy(p); E.scene.add(g);
  const fm = new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flames = []; for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.2, 6, 1, true), fm.clone()); f.position.set(rand(-2.4, 2.4), 1.0, rand(-1.8, 1.8)); g.add(f); flames.push(f); }
  const light = new THREE.PointLight(0xff7a2a, 60, 30, 1.6); light.position.y = 2; g.add(light);
  let t = 0, sm = 0;
  const f = E.add(dt => {
    t += dt; sm -= dt;
    flames.forEach((fl, i) => { const s = 0.7 + 0.4 * Math.sin(t * (6 + i) + i) + 0.2 * Math.sin(t * 15 + i * 3); fl.scale.set(1, s * Math.min(1, t / 3), 1); });
    light.intensity = (50 + 18 * Math.sin(t * 9) + 10 * Math.sin(t * 21)) * Math.min(1, t / 2);
    if (sm <= 0) { sm = 0.25; fx.dust(p.clone().add(V3(rand(-2, 2), 2.6, rand(-2, 2))), 0x2a2622, 2, 1.4, 2.5); }
    if (t > 2 && !g.charred) { g.charred = true; char(); }
    if (Math.random() < dt * 2) AU.crackle && AU.crackle();
  });
  return () => { E.remove(f); E.scene.remove(g); };
}
function char() { if (SPOTS.workshopG.userData.charred) return; SPOTS.workshopG.userData.charred = true; SPOTS.workshopG.traverse(o => { if (o.isMesh && !o.userData.charred) { o.userData.charred = true; o.material.color.multiplyScalar(0.22); } }); const roof = SPOTS.workshopG.children[0]; roof.rotation.x = 0.5; roof.position.y -= 0.9; }
function burnt() { char(); if (wsFire) { wsFire(); wsFire = null; } // smouldering
  const p = SPOTS.workshopG.position; let sm = 0; const f = E.add(dt => { sm -= dt; if (sm <= 0) { sm = 0.5; fx.dust(p.clone().add(V3(rand(-2, 2), 1.2, rand(-2, 2))), 0x3a3634, 1, 1.0, 1.8); } }); fightBits.push(() => E.remove(f)); }
function cairnMesh() {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x7a7068, roughness: 1, flatShading: true });
  for (let i = 0; i < 22; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.16, 0.3), 0), m); const a = rand(0, 6.28), r = rand(0, 0.9) * (1 - i / 30); s.position.set(Math.cos(a) * r * 1.4, 0.12 + i * 0.03, Math.sin(a) * r * 0.7); s.castShadow = true; g.add(s); }
  return g;
}

// ---------- paper things: Teo's notebook, the pump manual, Gil's canteen ----------
function pencil(ctx, pts, w = 1.6, a = 0.75) {
  for (let k = 0; k < 2; k++) {
    ctx.strokeStyle = `rgba(40,38,44,${a * (k ? 0.45 : 1)})`; ctx.lineWidth = w * (k ? 0.7 : 1); ctx.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + (Math.random() - 0.5) * 1.6 * (k + 1), jy = y + (Math.random() - 0.5) * 1.6 * (k + 1); i ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy); });
    ctx.stroke();
  }
}
function logo(ctx, x, y, r, w = 2.2) { // the Company mark: a ring, an H whose crossbar runs out into a T
  const L = (a, b) => pencil(ctx, [a, b], w);
  const ring = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2; ring.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } pencil(ctx, ring, w);
  L([x - r * 0.45, y - r * 0.55], [x - r * 0.45, y + r * 0.55]); L([x + r * 0.05, y - r * 0.55], [x + r * 0.05, y + r * 0.55]);
  L([x - r * 0.45, y], [x + r * 0.62, y]); L([x + r * 0.62, y - r * 0.5], [x + r * 0.62, y + r * 0.6]); L([x + r * 0.35, y - r * 0.5], [x + r * 0.9, y - r * 0.5]);
}
function paperBG(ctx, W, H, lines = true) {
  ctx.fillStyle = '#e8e0cc'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(120,100,70,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  if (lines) { ctx.strokeStyle = 'rgba(90,120,160,0.25)'; ctx.lineWidth = 1; for (let y = 40; y < H; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } }
}
function drawPage(i) {
  const W = 640, H = 460; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); paperBG(ctx, W, H);
  if (i === 0) { // a corridor between walls, one-point perspective, a strip of light along the top
    const vx = W * 0.52, vy = H * 0.42;
    for (const s of [-1, 1]) {
      const x0 = vx + s * 290; pencil(ctx, [[x0, 20], [vx + s * 26, vy - 46]]); pencil(ctx, [[x0, H - 20], [vx + s * 26, vy + 30]]); pencil(ctx, [[vx + s * 26, vy - 46], [vx + s * 26, vy + 30]]);
      for (let k = 1; k < 6; k++) { const t = k / 6; const x = x0 + (vx + s * 26 - x0) * t; pencil(ctx, [[x, 20 + (vy - 46 - 20) * t], [x, H - 20 + (vy + 30 - H + 20) * t]], 1.1, 0.5); }
      pencil(ctx, [[x0, 60], [vx + s * 26, vy - 38]], 2.6, 0.6);
    }
    pencil(ctx, [[vx - 26, vy + 30], [vx + 26, vy + 30]]);
    for (let k = 0; k < 30; k++) { const x = vx - 280 + Math.random() * 560; pencil(ctx, [[x, H - 30 - Math.random() * 20], [x + 10, H - 26 - Math.random() * 20]], 0.8, 0.3); }
  } else if (i === 1) { // two hands, one wearing a ring, holding a pen
    const hand = (cx, cy, flip, ring) => {
      const f = flip; const palm = []; for (let k = 0; k <= 24; k++) { const t = k / 24 * Math.PI * 2; palm.push([cx + Math.cos(t) * 52, cy + Math.sin(t) * 64]); } pencil(ctx, palm, 1.8);
      for (let n = 0; n < 4; n++) { const bx = cx - 36 + n * 24, by = cy - 58; const len = [62, 78, 74, 58][n]; pencil(ctx, [[bx - 9, by + 6], [bx - 10, by - len], [bx, by - len - 10], [bx + 10, by - len], [bx + 9, by + 6]], 1.6); if (ring && n === 2) { pencil(ctx, [[bx - 11, by - 20], [bx + 11, by - 20]], 3, 0.9); pencil(ctx, [[bx - 11, by - 26], [bx + 11, by - 26]], 3, 0.9); } }
      pencil(ctx, [[cx + f * 46, cy + 10], [cx + f * 92, cy - 20], [cx + f * 104, cy - 8], [cx + f * 54, cy + 36]], 1.6);
    };
    hand(W * 0.32, H * 0.6, -1, true); hand(W * 0.66, H * 0.62, 1, false);
    pencil(ctx, [[W * 0.36, H * 0.4], [W * 0.62, H * 0.26]], 4, 0.8);
    ctx.font = 'italic 18px Georgia'; ctx.fillStyle = 'rgba(40,38,44,0.6)'; ctx.fillText('?', W * 0.86, H * 0.2);
  } else if (i === 2) { // the mark, over and over
    logo(ctx, W * 0.5, H * 0.48, 92, 3);
    for (const [x, y, r] of [[90, 80, 30], [540, 90, 26], [110, 380, 24], [560, 360, 32], [300, 400, 18], [420, 60, 16]]) logo(ctx, x, y, r, 1.4);
  } else if (i === 3) { // Ezra: a lumpy head, long hair, a beard
    const cx = W * 0.5, cy = H * 0.46; const head = []; for (let k = 0; k <= 30; k++) { const t = k / 30 * Math.PI * 2; const r = 1 + 0.08 * Math.sin(t * 3) + 0.05 * Math.sin(t * 5); head.push([cx + Math.cos(t) * 110 * r, cy + Math.sin(t) * 140 * r]); } pencil(ctx, head, 2);
    for (let k = 0; k < 14; k++) { const x = cx - 120 + k * 3; pencil(ctx, [[cx - 70 + k * 2, cy - 120], [x - 20, cy + 40 + k * 4]], 1.2, 0.6); pencil(ctx, [[cx + 70 - k * 2, cy - 120], [cx + 140 - k * 3, cy + 40 + k * 4]], 1.2, 0.6); }
    for (let k = 0; k < 26; k++) { const x = cx - 60 + k * 4.6; pencil(ctx, [[x, cy + 40], [x + (Math.random() - 0.5) * 10, cy + 120 + Math.random() * 30]], 1.1, 0.6); }
    pencil(ctx, [[cx - 40, cy - 30], [cx - 30, cy - 34]], 3); pencil(ctx, [[cx + 30, cy - 34], [cx + 40, cy - 30]], 3);
    pencil(ctx, [[cx - 4, cy - 20], [cx - 10, cy + 10], [cx + 4, cy + 12]], 1.6);
    ctx.font = 'italic 22px Georgia'; ctx.fillStyle = 'rgba(40,38,44,0.7)'; ctx.fillText('EZRA', cx - 30, H - 24);
  }
  return cv;
}
async function notebook(pages, lines) {
  let el = document.getElementById('notebook');
  if (!el) { el = document.createElement('div'); el.id = 'notebook'; el.style.cssText = 'position:fixed;left:50%;top:44%;transform:translate(-50%,-50%) rotate(-1.5deg);width:min(62vw,680px);z-index:14;opacity:0;transition:opacity .4s;box-shadow:0 18px 50px rgba(0,0,0,.55);pointer-events:none;'; document.body.appendChild(el); }
  const show = i => { el.innerHTML = ''; const cv = drawPage(i); cv.style.cssText = 'width:100%;display:block;border-radius:3px'; el.appendChild(cv); };
  let cur = -1;
  for (const [pi, l] of lines) {
    if (pi !== cur) { if (cur >= 0) { el.style.opacity = 0; await E.waitReal(0.35); } show(pi); cur = pi; el.style.opacity = 1; AU.click(); await E.waitReal(0.6); }
    await scene([[l[0], l[1], { shot: 'keep' }]]);
  }
  await E.waitReal(0.6); el.style.opacity = 0; await E.waitReal(0.4);
}
function page() { // the pump manual Mercy reads from, as a flat sheet on the ground
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 340; const ctx = cv.getContext('2d'); paperBG(ctx, 256, 340, false);
  ctx.fillStyle = 'rgba(30,30,40,0.85)'; ctx.font = 'bold 15px Arial'; ctx.fillText('HALVORSEN-TEAGUE', 40, 46); logo(ctx, 24, 40, 12, 1.4);
  ctx.font = '11px Arial'; for (let y = 76; y < 320; y += 16) { ctx.fillStyle = 'rgba(30,30,40,0.55)'; ctx.fillRect(22, y, 140 + Math.random() * 70, 6); }
  ctx.font = 'bold 12px Arial'; ctx.fillStyle = 'rgba(30,30,40,0.8)'; ctx.fillText('PRESSURE', 22, 70);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }));
}
function canteenMesh() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const ctx = cv.getContext('2d'); ctx.fillStyle = '#5a6458'; ctx.fillRect(0, 0, 128, 128);
  ctx.globalAlpha = 0.9; ctx.fillStyle = '#c8ccc0'; ctx.beginPath(); ctx.arc(64, 64, 40, 0, 7); ctx.fill(); ctx.globalAlpha = 1; logo(ctx, 64, 64, 30, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20), [new THREE.MeshStandardMaterial({ color: 0x4a5448, roughness: 0.6, metalness: 0.4 }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x4a5448 })]);
  body.rotation.x = Math.PI / 2; body.castShadow = true; g.add(body);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a2a })); cap.position.y = 0.15; g.add(cap);
  return g;
}
