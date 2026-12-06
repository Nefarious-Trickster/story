// CHAPTER I: NIGHT BELL
import { THREE, E, V3, C, AU, G, SKY, rand, clamp, CAST, npc, horse, walkTo, turnTo, rideRoute, rideAlong, scene, chatter, cutIn, cutOut, Ally, waitNear, goal, marker, timeTo } from './sx.js';
import { MAP, COLLIDERS, height } from './world.js';
import { SPOTS } from './places.js';
import { prop } from './assets.js';
import { Gunman, Shepherd, fx, TARGETS } from './combat.js';
import { shiftRows, addMover, setBeacons, ROWS } from './rows.js';
import { SAVE } from './story.js';

// ---------- cast ----------
const LOOK = {
  mercy: { name: 'Mercy', sex: 'Female', outfit: 'Ranger', hide: ['Pauldron', 'Hood'], hair: 'Hair_Long', hairColor: 'black', skin: 'tan', height: 1.76,
    tint: { Body: 0x9a9a88, Arms: 0xb8b0a0, Legs: 0x6a6258, Feet: 0x8a6a4a, Body_Belt_1: 0x7a5a3a, Body_Belt_2: 0x7a5a3a, Arms_Bracer: 0x8a6a4a } },
  hettie: { name: 'Hettie', sex: 'Female', outfit: 'Peasant', hair: 'Hair_Buns', hairColor: 'grey', skin: 'brown', height: 1.68, tint: { Body: 0x8a9aa8, Arms: 0xc8b8a0, Legs: 0x5a5450 } },
  cal: { name: 'Cal', sex: 'Male', outfit: 'Peasant', hair: 'Hair_Buzzed', hairColor: 'black', skin: 'tan', height: 1.8, tint: { Body: 0xc8a888, Arms: 0xd8c8b0, Legs: 0x6a7080 } },
  pruitt: { name: 'Pruitt', sex: 'Male', outfit: 'Ranger', hide: ['Hood', 'Pauldron'], hair: ['Hair_SimpleParted', 'Hair_Beard'], hairColor: 'grey', skin: 'light', height: 1.84,
    tint: { Body: 0x8a7a6a, Arms: 0xa89880, Legs: 0x4a4440, Feet: 0x5a3a24, Body_Belt_1: 0x3a2a1c, Body_Belt_2: 0x3a2a1c } },
  ezra: { name: 'Ezra', sex: 'Male', outfit: 'Peasant', hair: ['Hair_Long', 'Hair_Beard'], hairColor: 'brown', skin: 'pale', height: 1.86, tint: { Body: 0x9a8070, Legs: 0x4a4a52 } },
  lou: { name: 'Lou', sex: 'Male', outfit: 'Peasant', hair: 'Hair_Beard', hairColor: 'white', skin: 'dark', height: 1.7, tint: { Body: 0xb8b0a0, Legs: 0x5a5048 } },
  royce: { name: 'Royce', sex: 'Male', outfit: 'Ranger', hide: ['Pauldron'], hair: 'Hair_Beard', hairColor: 'auburn', skin: 'light', height: 1.85, tint: { Body: 0x6a5a4a, Arms: 0x7a6a5a, Legs: 0x3a3a36, Head_Hood: 0x4a4038 } },
  scav: i => ({ name: 'Scav', sex: 'Male', outfit: i % 2 ? 'Peasant' : 'Ranger', hide: i % 3 ? ['Pauldron', 'Hood'] : ['Pauldron'], hair: ['Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Long'][i % 3], hairColor: ['dirty', 'black', 'brown'][i % 3], skin: ['light', 'tan', 'pale', 'brown'][i % 4], height: 1.76 + (i % 3) * 0.05,
    tint: { Body: [0x6a5a48, 0x5a5048, 0x7a6450][i % 3], Arms: 0x8a7a68, Legs: 0x3a3632, Head_Hood: 0x4a4038 } }),
};

const CPS = ['opening', 'rideOut', 'corridor', 'salvage', 'fight', 'bell', 'rideHome', 'camp', 'dinner', 'night'];
let S, P, dime, mercy, mHorse;

export default async function chapter1(story) {
  S = story; P = G.player; dime = window.DIME;
  CAST.jody = P.a; P.a.name = 'Jody';
  const cp = SAVE.get().cp1 || 0;
  G.onPlayerDeath = onDeath;
  setupCommon();
  // resuming mid-chapter: the menu leaves the screen black, and only the opening fades itself in
  if (cp > 0) setTimeout(() => C.fade(0, 1.4), 300);
  for (let i = cp; i < CPS.length; i++) {
    SAVE.set({ cp1: i });
    await SECTIONS[CPS[i]](i === cp);
  }
  SAVE.set({ cp1: 0 });
}

async function onDeath() {
  E.slowmo(0.25, 2.5); C.hud(false); AU.setMood('none'); AU.muffle(true);
  P.a.play('Death01', { loop: false, fade: 0.1 });
  await E.waitReal(2.2); document.getElementById('dead').classList.add('on');
  if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
}

function setupCommon() {
  mercy = npc('mercy', LOOK.mercy, 0, 0); mercy.hold('SniperRifle_1', { scale: 0.7, rot: [0, Math.PI / 2, Math.PI / 2], pos: [0.12, 0.02, -0.02] });
  mHorse = horse({ name: 'Pecos', coat: 'bay', blanket: 0x6a3a22 }, 0, 0);
  // extra cover in the salvage yard (scavenger side)
  const s = MAP.salvage;
  for (const [dx, dz, n, sc] of [[-14, -8, 'wooden_crate_01', 1.4], [-16, 2, 'old_military_crate', 1.5], [-12, 10, 'wooden_barrels_01', 1], [-18, -2, 'wooden_crate_01', 1.3]]) {
    const o = prop(n, sc); o.position.set(s.x + dx, height(s.x + dx, s.z + dz), s.z + dz); o.rotation.y = dx * dz; E.scene.add(o); COLLIDERS.push({ x: s.x + dx, z: s.z + dz, r: 0.8 * sc });
  }
  G.cover = [
    ...SPOTS.cover.map(v => ({ x: v.x, z: v.z, side: 'j' })),
    { x: s.x - 2.6, z: s.z - 5, side: 'j' }, { x: s.x + 3.6, z: s.z + 8, side: 'j' }, { x: s.x - 1.4, z: s.z + 7.5, side: 'j' },
    { x: s.x - 12.4, z: s.z - 8, side: 's' }, { x: s.x - 14.2, z: s.z + 2, side: 's' }, { x: s.x - 10.6, z: s.z + 10, side: 's' }, { x: s.x - 16.4, z: s.z - 2, side: 's' },
  ];
}

// ======================================================================
const SECTIONS = {
  // ---------------- opening: the Flats at dusk ----------------
  async opening() {
    SKY.tod = 17.45;
    const sx = -332, sz = -372;
    dime.setPos(sx, sz, Math.PI * 0.86); P.mount(dime); P.draw(false);
    mHorse.setPos(sx + 3.4, sz + 1.2, Math.PI * 0.9); mHorse.mount(mercy);
    await cutIn();
    await E.waitReal(0.5);
    await C.card('', 'GLASS COUNTY', '', 3.2);
    await C.card('CHAPTER I', 'Night Bell', '', 3);
    AU.setMood('ride');
    // establishing: the Rows across the Flats, two riders small in frame
    const gate = V3(MAP.gate.x, 0, MAP.gate.z);
    C.shot({ from: V3(sx - 30, height(sx - 30, sz + 26) + 6, sz + 26), to: V3(sx - 14, height(sx - 14, sz + 12) + 3.4, sz + 12), lf: gate.clone().setY(30), lt: V3(sx, height(sx, sz) + 2, sz - 8), dur: 9, fov: 42 });
    await C.fade(0, 2.5);
    await E.wait(6.5);
    await scene([
      ['mercy', "That's it?", { to: 'jody', shot: 'two', cam: { side: -1, dist: 4.5 } }],
      ['jody', "That's what Cal said.", { to: 'mercy', shot: 'keep' }],
      ['mercy', 'Cal said it was "a big one."', { to: 'jody' }],
      ['jody', 'It is a big one.', { to: 'mercy' }],
      ['mercy', "It's a gap. I can see a gap from here.", { to: 'jody' }],
      ['jody', "Yeah, the gap's the point. Something came down.", { to: 'mercy' }],
      ['mercy', 'Mm.', { to: 'jody', dur: 1.2 }],
      ['mercy', 'How long have we got?', { to: 'jody', shot: 'keep' }],
      async () => { C.shot({ from: () => P.a.headPos().add(V3(1.2, 0.1, 1.4)), look: () => P.a.headPos().add(V3(-6, 1.2, -10)), dur: 2.4, fov: 34 }); },
      ['jody', 'Hour and a half. Bit less.', { to: 'mercy', shot: 'keep' }],
      ['mercy', 'Before the bell.', { to: 'jody' }],
      ['jody', 'Before the bell, yeah.', { to: 'mercy' }],
      ['mercy', "Okay. If it's nothing, Cal's mucking out for a week.", { to: 'jody', shot: 'two', cam: { side: -1, dist: 4 } }],
      ['jody', "He'll do it wrong.", { to: 'mercy', shot: 'keep' }],
      ['mercy', 'Yeah, he will.', { to: 'jody', shot: 'keep' }],
    ]);
    await cutOut();
  },

  // ---------------- ride to the Rows ----------------
  async rideOut(first) {
    if (first) { SKY.tod = 17.5; await placeRide(-332, -372, Math.PI * 0.86); }
    AU.setMood('ride');
    C.hint('<b>W</b> ride &nbsp; <b>Shift</b> + <b>W</b> gallop<br><b>A</b>/<b>D</b> or the mouse to steer', 9);
    C.obj('Ride to the Rows with Mercy');
    const route = [[-300, -470], [-262, -600], [-180, -690], [-128, -730]];
    // Mercy leads but waits for you
    const mr = rideRoute(mHorse, route, { speed: () => { const d = mHorse.dist(dime); return d > 30 ? 2 : d > 15 ? 5.5 : clamp(dime.speed + 1, 4, 10); } });
    timeTo(18.2, 160);
    const rm = marker(V3(-124, 0, -736));
    let talked = 0;
    const talks = [
      [['mercy', "Dime's leg okay? She was favoring it yesterday."], ['jody', 'Hettie tightened something.'], ['mercy', 'Tightened what?'], ['jody', "I don't know, a thing. She hit it with a wrench and it stopped clicking."], ['mercy', 'Huh.'], ['jody', "It's fine. She'll look at it again tonight."]],
      [['mercy', 'You hear about the lift?'], ['jody', 'What about it?'], ['mercy', "Kett moved the date. Pruitt was asking around about it."], ['jody', 'Moved it when?'], ['mercy', "I don't know. Earlier. A week earlier, maybe."], ['jody', 'Why does Pruitt care when the lift comes?'], ['mercy', 'Why does Pruitt care about anything. Ask him.']],
      [async () => { AU.tone && hum(); }, ['jody', 'You always do that one.'], ['mercy', 'Do what?'], ['jody', 'The song. Same bit every time.'], ['mercy', "I don't know the rest of it."], ['jody', 'So make it up.'], ['mercy', "No, then it's a different song."]],
    ];
    const chat = E.add(() => {
      const prog = 1 - Math.hypot(dime.pos.x + 124, dime.pos.z + 736) / 430;
      if (talked < talks.length && prog > 0.08 + talked * 0.27 && !C._talking) { C._talking = true; const t = talks[talked++]; chatter(t).then(() => C._talking = false); }
    });
    await waitNear(V3(-124, 0, -736), 14);
    E.remove(chat); rm(); C.obj(null);
    await E.until(() => !C._talking);
    // stop and dismount
    await cutIn();
    P.autoRide = () => ({ speed: 0, turn: 0 }); await E.until(() => dime.speed < 0.3); P.autoRide = null;
    mHorse.stopDriver = true; await E.wait(0.2); mHorse.stopDriver = false;
    dime.setPos(-121, -737, Math.PI); mHorse.setPos(-127, -738, Math.PI * 1.05);
    P.dismount(); mHorse.dismount(); mercy.setPos(-129, -739, Math.PI); mercy.play('Idle_Loop');
    P.a.setPos(-119.5, -738.5, Math.PI);
    // looking up at the walls
    C.shot({ from: V3(-122, 1.2, -744), to: V3(-122, 1.0, -746), look: V3(-124, 34, -790), dur: 5, fov: 50 });
    await E.wait(1);
    await scene([
      ['mercy', 'I hate this part.', { to: 'jody', shot: 'keep' }],
      ['jody', 'You say that every time.', { to: 'mercy', shot: 'two', cam: { side: 1 } }],
      ['mercy', 'Well, I hate it every time.', { to: 'jody', shot: 'keep' }],
      ['jody', 'Horses stay here?', { to: 'mercy' }],
      ['mercy', "Yeah. Pecos won't go in anyway. He just stands there and looks at me.", { to: 'jody' }],
    ]);
    await cutOut();
  },

  // ---------------- into the Rows ----------------
  async corridor(first) {
    if (first) { SKY.tod = 18.2; placeAtGate(); }
    AU.setMood('rows'); P.draw(false);
    C.obj('Find the fallen wall');
    C.hint('<b>Shift</b> run &nbsp; <b>C</b> crouch &nbsp; <b>X</b> draw your revolver', 7);
    const follow = followPlayer(mercy, 2.2);
    E.fogMul = 1.4;
    await E.wait(6);
    chatter([['mercy', "It's so quiet in here."], ['jody', "It's always quiet."], ['mercy', "No, it's— the wind stops. Listen."]]);
    await waitNear(V3(-124, 0, -840), 10);
    follow();
  },

  // ---------------- the salvage ----------------
  async salvage(first) {
    if (first) { SKY.tod = 18.35; P.a.setPos(-124, -842, Math.PI); mercy.setPos(-121, -840, Math.PI); placeHorsesAtGate(); }
    const s = MAP.salvage;
    await cutIn(); C.obj(null);
    // stage them a few steps short of their marks so they walk into the shot and stop before anyone speaks
    mercy.setPos(s.x + 8.5, s.z + 15.5, Math.PI * 1.2); P.a.setPos(s.x + 11.5, s.z + 14.2, Math.PI * 1.2);
    walkTo(mercy, s.x + 6, s.z + 12, { face: V3(s.x, 0, s.z) });
    walkTo(P.a, s.x + 9, s.z + 11, { face: V3(s.x, 0, s.z) });
    C.shot({ from: V3(s.x + 14, 2.2, s.z + 18), to: V3(s.x + 12, 4.5, s.z + 16), look: V3(s.x, 3, s.z), dur: 6, fov: 44 });
    await E.wait(4.2);
    await scene([
      ['mercy', 'Oh. Okay.', { to: 'jody', shot: 'keep' }],
      ['jody', 'Told you.', { to: 'mercy', shot: 'two', cam: { side: 1, dist: 3.6 } }],
      ['mercy', "You didn't tell me anything, Cal told me.", { to: 'jody' }],
      ['jody', 'Okay. Cal told you.', { to: 'mercy' }],
      ['mercy', 'How does a thing like that even fall over?', { to: 'jody' }],
      ['jody', "I don't know. The track gave out, maybe. Look at the gears on it.", { to: 'mercy' }],
      ['mercy', "Hettie's gonna lose her mind.", { to: 'jody', shot: 'keep' }],
      ['jody', 'Get the list out.', { to: 'mercy' }],
      async () => { mercy.once('Interact', { upperOnly: true }); await E.wait(0.6); },
      ['mercy', 'Okay, so. Servo. "The big one, not the little one." That\'s underlined.', { to: 'jody', shot: 'close' }],
      ['mercy', 'Copper. All the copper, it says. And a cell, if there\'s a cell.', { to: 'jody', shot: 'keep' }],
      ['jody', 'All the copper.', { to: 'mercy' }],
      ['mercy', 'Underlined twice.', { to: 'jody', shot: 'keep' }],
    ]);
    await cutOut();
    C.obj('Salvage parts for Hettie (0/3)'); timeTo(18.55, 150);
    walkTo(mercy, s.x + 4, s.z + 16, { face: V3(s.x - 20, 0, s.z) });
    const parts = [
      { at: SPOTS.parts[0], label: 'Pull the servo', anim: 'Fixing_Kneeling', lines: [['jody', "Got the servo. It's heavy."], ['mercy', 'Big one or little one?'], ['jody', '…Big one.']] },
      { at: SPOTS.parts[1], label: 'Strip the copper', anim: 'Fixing_Kneeling', lines: [['jody', "There's a lot of copper in here."], ['mercy', 'She said all of it.'], ['jody', 'Yeah, I heard you.']] },
      { at: SPOTS.parts[2], label: 'Take the power cell', anim: 'PickUp_Table', lines: [['jody', "Cell's cracked."], ['mercy', 'Is it leaking?'], ['jody', "No. I don't think so."], ['mercy', 'Then take it.']] },
    ];
    let got = 0; const marks = [];
    await new Promise(res => {
      parts.forEach((pt, i) => {
        marks[i] = glint(pt.at);
        P.addInteract({ pos: pt.at, r: 2.2, label: pt.label, once: true, fn: async () => {
          marks[i](); P.controls = false; P.a.busy = true; P.a.faceNow(V3(s.x, 0, s.z));
          await P.a.once(pt.anim, { fade: 0.2, endAt: 0.85 }); P.a.busy = false; P.controls = true;
          got++; C.obj(`Salvage parts for Hettie (${got}/3)`); AU.click();
          await chatter(pt.lines);
          if (got === 3) res();
        } });
      });
    });
    P.clearInteracts(); C.obj(null);
  },

  // ---------------- Royce ----------------
  async fight(first) {
    const s = MAP.salvage;
    if (first) { SKY.tod = 18.55; P.a.setPos(s.x + 4, s.z + 10, -Math.PI / 2); mercy.setPos(s.x + 5, s.z + 13, -Math.PI / 2); placeHorsesAtGate(); }
    AU.setMood('tension');
    await chatter([['mercy', 'Marsh.'], ['jody', 'Yeah. I hear it.']]);
    await cutIn();
    // the scavengers walk in from the far side of the yard
    const royce = new Gunman(LOOK.royce, s.x - 30, s.z - 2, { yaw: Math.PI / 2, hp: 120, acc: 0.34, dmg: 18, gun: 'Revolver_3' }); CAST.royce = royce.a; royce.frozen = true;
    // Royce goes down wounded rather than dead
    royce.die = function (dir) {
      this.alive = false; this.hp = 1; G.enemies.delete(this); TARGETS.delete(this); if (this.cover) this.cover.taken = null; E.remove(this._u);
      this.a.hold(null); this.a.once('Hit_Knockback', { fade: 0.05 }).then(() => this.a.play('Crouch_Idle_Loop', { fade: 0.3 }));
    };
    const scav = [];
    const spots = [[-26, -10], [-27, 7], [-31, 12], [-30, -14]];
    spots.forEach(([dx, dz], i) => { const g = new Gunman(LOOK.scav(i), s.x + dx - 4, s.z + dz, { yaw: Math.PI / 2, hp: 70, acc: 0.3, dmg: 15, gun: i === 2 ? 'Shotgun_SawedOff' : 'Revolver_3', rusher: i === 1 }); g.frozen = true; scav.push(g); CAST['scav' + i] = g.a; });
    P.a.faceNow(V3(s.x - 20, 0, s.z)); mercy.faceNow(V3(s.x - 20, 0, s.z));
    walkTo(royce.a, s.x - 18, s.z + 1, { face: V3(s.x + 4, 0, s.z + 10), upper: 'Pistol_Idle_Loop', idle: 'Pistol_Idle_Loop' });
    scav.forEach((g, i) => walkTo(g.a, s.x + spots[i][0] + 4, s.z + spots[i][1], { face: V3(s.x + 4, 0, s.z + 10), upper: 'Pistol_Idle_Loop', idle: 'Pistol_Idle_Loop' }));
    C.shot({ from: V3(s.x + 7, 1.7, s.z + 12), look: () => royce.a.headPos(), dur: 7, fov: 40 });
    await E.wait(5);
    P.draw(false);
    await scene([
      ['royce', "That's ours.", { to: 'jody', shot: 'close', cam: { dist: 2.6 } }],
      ['jody', 'Is it.', { to: 'royce' }],
      ['royce', "We saw it come down. Tuesday. We've been coming back for it.", { to: 'jody' }],
      ['mercy', 'Took you a while.', { to: 'royce', shot: 'close' }],
      ['royce', "Yeah, well. We're here now.", { to: 'mercy', shot: 'close' }],
      ['jody', 'We got the servo. You can have the rest.', { to: 'royce' }],
      ['royce', 'The rest is rocks.', { to: 'jody' }],
      ['jody', "There's rebar.", { to: 'royce', shot: 'keep' }],
      ['royce', "She's offering me rebar.", { to: 'scav0', shot: 'two', cam: { dist: 6 } }],
      async () => { walkTo(scav[3].a, s.x - 14, s.z - 14, { face: P.a.pos, upper: 'Pistol_Idle_Loop' }); },
      ['mercy', 'The one on the left.', { to: 'jody', shot: 'close', cam: { dist: 1.6 } }],
      ['jody', 'I see him.', { to: 'mercy', shot: 'keep' }],
      ['royce', 'Just put the stuff down and walk out. Nobody has to—', { to: 'jody', dur: 2.0 }],
    ]);
    // the one on the left draws; Mercy fires first
    C.shot({ from: V3(s.x - 8, 1.6, s.z - 4), look: () => scav[3].a.headPos(), dur: 1.2, fov: 38 });
    scav[3].a.playUpper('Pistol_Aim_Neutral', { fade: 0.1 });
    await E.wait(0.5);
    mercy.playUpper('Pistol_Aim_Neutral', { fade: 0.05 }); await E.wait(0.15);
    { const m = mercy.muzzle(); fx.flash(m); AU.shot('rifle', 6); fx.tracer(m, scav[3].head()); scav[3].damage(999, V3(-1, 0, 0), 'head'); }
    E.slowmo(0.3, 0.8);
    await E.wait(0.5);
    await cutOut();
    // fight
    AU.setMood('combat'); P.draw(true); timeTo(18.72, 140);
    [royce, ...scav].forEach(g => { g.frozen = false; g.alert = true; });
    const ally = new Ally(mercy, { acc: 0.45, dmg: 35 });
    C.obj('Survive');
    C.hint('<b>RMB</b> aim &nbsp; <b>LMB</b> shoot &nbsp; <b>R</b> reload<br><b>Q</b> next to cover to take it', 9);
    let dlTaught = false, meleeTaught = false;
    const watch = E.add(() => {
      const rusher = scav[1];
      if (!meleeTaught && rusher.alive && rusher.a.dist(P.a) < 6) { meleeTaught = true; C.hint('Up close: <b>V</b> to punch', 5); chatter([['mercy', "He's coming at you!"]]); }
    });
    // Deadline tutorial after the first two go down
    await E.until(() => [royce, ...scav].filter(g => !g.alive).length >= 2 || !P.alive);
    if (!dlTaught) {
      dlTaught = true; P.dl.unlocked = true; P.dl.meter = 1;
      chatter([['mercy', 'Marsh, the— do your eye thing!']]);
      C.hint('<b>Hold E</b> for Deadline: time slows.<br><b>Click</b> heads to mark them, let go of <b>E</b> to fire.', 11);
    }
    await E.until(() => [royce, ...scav].every(g => !g.alive));
    E.remove(watch); ally.stop(); AU.setMood('none'); C.obj(null);
    await E.wait(1.2);
    // aftermath
    await cutIn(); P.draw(true);
    royce.a.setPos(royce.a.pos.x, royce.a.pos.z); royce.a.play('Crouch_Idle_Loop');
    P.a.setPos(royce.a.pos.x + 3.2, royce.a.pos.z + 1.2); P.a.faceNow(royce.a.pos); P.a.play('Pistol_Idle_Loop');
    mercy.setPos(royce.a.pos.x + 4.5, royce.a.pos.z - 1.6); mercy.faceNow(royce.a.pos); mercy.play('Pistol_Idle_Loop');
    royce.a.faceNow(P.a.pos);
    C.ots(P.a, royce.a, { fov: 36 });
    await E.wait(0.8);
    await scene([
      ['royce', "Okay. Okay okay. I'm done. I'm done.", { to: 'jody', shot: 'keep' }],
      ['mercy', 'Marsh.', { to: 'jody', shot: 'close' }],
    ]);
    C.ots(P.a, royce.a, { fov: 32 });
    const c = await C.choice('', ['Go home, Royce.', 'Shoot him.'], 0);
    if (c === 0) {
      S.honor += 1; S.flags.spareRoyce = true;
      await scene([
        ['jody', 'Go home, Royce.', { to: 'royce', shot: 'close' }],
        async () => { royce.a.play('Idle_Loop', { fade: 0.4 }); await E.wait(0.4); },
        ['royce', 'That was— that was my brother you—', { to: 'jody' }],
        ['jody', 'Go home.', { to: 'royce' }],
      ]);
      walkTo(royce.a, MAP.salvage.x - 40, MAP.salvage.z - 6, { speed: 1.1, anim: 'Walk_Loop' }).then(() => royce.a.dispose());
      await E.wait(2.2);
      await scene([['mercy', "He'll be back.", { to: 'jody', shot: 'two' }], ['jody', 'Probably.', { to: 'mercy', shot: 'keep' }]]);
    } else {
      S.honor -= 2; S.flags.killedRoyce = true;
      C.close(P.a, { at: royce.a, dist: 2.2 });
      await E.wait(0.6);
      { const m = P.a.muzzle(); fx.flash(m); AU.shot('rev', 2); royce.a.once('Death01', { fade: 0.05 }); }
      await E.wait(1.6);
      await scene([['mercy', '…Okay.', { to: 'jody', shot: 'close', dur: 2.2 }], ['mercy', 'Okay. Get the bag.', { to: 'jody', shot: 'keep' }]]);
    }
    await cutOut();
  },

  // ---------------- the bell ----------------
  async bell(first) {
    const s = MAP.salvage;
    if (first) { SKY.tod = 18.75; P.a.setPos(s.x + 4, s.z + 10, Math.PI); mercy.setPos(s.x + 6, s.z + 12, Math.PI); placeHorsesAtGate(); }
    P.draw(false); C.obj(null);
    await cutIn();
    // the bell, far off at the lift tower
    C.shot({ from: () => P.a.headPos().add(V3(1.4, 0.1, -1.8)), look: () => P.a.headPos(), dur: 3, fov: 32 });
    await E.wait(0.8); AU.bell(1);
    await E.wait(1.8);
    setBeacons(0xff3018); E.flash(0.05);
    await scene([
      ['mercy', "That's not— it's not seven.", { to: 'jody', shot: 'close' }],
      ['jody', 'It is now.', { to: 'mercy' }],
    ]);
    AU.bell(0.8); AU.grind(true, 1); E.shake = 0.3;
    shiftRows(V3(s.x, 0, s.z), 300, 18);
    C.shot({ from: V3(s.x + 10, 1.4, s.z + 14), to: V3(s.x + 10, 1.4, s.z + 13), look: V3(s.x - 30, 20, s.z - 10), dur: 3, fov: 44 });
    await E.wait(2.5);
    // the Shepherd steps into the yard from the far opening
    const sh = new Shepherd(s.x - 26, s.z - 26, Math.PI * 0.25); window.SHEP = sh;
    sh.target = V3(s.x - 14, 0, s.z - 10); sh.stopAt = 1;
    C.shot({ from: V3(s.x + 2, 1.0, s.z + 8), to: V3(s.x + 2.5, 1.0, s.z + 8.5), look: () => sh.head(), dur: 5, fov: 40 });
    AU.scan(20);
    await E.wait(3.6);
    await scene([
      ['mercy', 'Oh no. No no no.', { to: 'jody', shot: 'close', cam: { dist: 1.6 } }],
      ['jody', "Don't shoot it.", { to: 'mercy', shot: 'keep' }],
      ['mercy', "I wasn't gonna shoot it!", { to: 'jody', shot: 'keep' }],
    ]);
    sh.target = P.a; sh.chase = true; sh.stopAt = 2;
    await cutOut(); AU.setMood('tension');
    C.obj('Get out of the Rows'); C.hint('<b>Shift</b> run', 4);
    // Mercy runs for the gate
    (async () => { await walkTo(mercy, -124, -846, { run: true }); await walkTo(mercy, -124, -770, { run: true, speed: 5.0 }); await walkTo(mercy, -126, -742, { run: true }); })();
    // the closing wall ahead: across the corridor at z=-788, sliding in from the east
    const zA = -836, zB = -788;
    const wb = addMover(-108, zB, true, -124, zB, 0); wb.mover.goal = 1; wb.mover.dur = 19;
    window.__via = [[-124, -842]];
    const wa = addMover(-108, zA, true, -124, zA, 0);
    let behind = false, caught = false, lost = false;
    const chase = E.add(() => {
      if (!behind && P.a.pos.z > zA + 4) { behind = true; wa.mover.goal = 1; wa.mover.dur = 5; chatter([['mercy', 'Come on, come on!']]); }
      if (behind && !lost && sh.pos.z > zA - 6) { sh.chase = false; sh.target = V3(-124, 0, zA - 14); }
      if (!caught && sh.alive && Math.hypot(sh.pos.x - P.a.pos.x, sh.pos.z - P.a.pos.z) < 3.2 && P.alive) { caught = true; P.damage(999); }
      if (!lost && wb.mover.t >= 1 && P.a.pos.z < zB - 1 && P.alive) {
        // shut in: the walker comes back for you
        lost = true; chatter([['mercy', 'Marsh! Marsh, where are you?']]);
        wa.mover.goal = 0; wa.mover.dur = 5; AU.grind(true, 0.8); sh.chase = true; sh.target = P.a; sh.stopAt = 0.5;
        E.wait(9).then(() => { if (P.alive && !P.god) P.damage(999); });
      }
    });
    await waitNear(V3(-124, 0, -760), 8);
    E.remove(chase); AU.grind(false); C.obj('Get to Dime');
    sh.target = null;
    await waitNear(V3(-121, 0, -737), 4);
    C.obj(null);
  },

  // ---------------- ride home ----------------
  async rideHome(first) {
    if (first) { placeHorsesAtGate(); P.a.setPos(-121, -739, Math.PI); mercy.setPos(-126, -740, Math.PI); }
    SKY.tod = Math.max(SKY.tod, 18.9); setBeacons(0xff3018);
    if (!P.mounted) { P.mount(dime); }
    mHorse.mount(mercy); mercy.setYaw(mHorse.yaw);
    C.obj('Get clear of the Rows');
    AU.setMood('tension');
    const stop = rideAlong(mHorse, P, -1, 2);
    timeTo(19.6, 50);
    await waitNear(V3(-180, 0, -630), 22);
    // look back at the Rows from the Flats
    await cutIn();
    P.autoRide = () => ({ speed: 0, turn: 0 }); await E.until(() => dime.speed < 0.5);
    AU.grind(true, 0.35); shiftRows(V3(-120, 0, -900), 400, 20);
    C.shot({ from: () => dime.pos.clone().add(V3(4, 2.4, 6)), to: () => dime.pos.clone().add(V3(3, 2.2, 5)), look: V3(-124, 18, -790), dur: 6, fov: 38 });
    await E.wait(3.5);
    await scene([
      ['mercy', '…You okay?', { to: 'jody', shot: 'two', cam: { side: 1, dist: 4.4 } }],
      ['jody', 'Yeah. You?', { to: 'mercy', shot: 'keep' }],
      ['mercy', 'Was that early? That was early.', { to: 'jody' }],
      ['jody', "I don't know. Maybe we were late.", { to: 'mercy' }],
      ['mercy', "We weren't late. I was watching.", { to: 'jody' }],
      ['jody', 'Okay.', { to: 'mercy' }],
      ['mercy', 'I was watching the sun, Marsh.', { to: 'jody', shot: 'close' }],
      ['jody', 'I know. Come on. Long way back.', { to: 'mercy' }],
    ]);
    AU.grind(false); P.autoRide = null;
    await cutOut();
    // the long ride: across the Flats, through the ford, up Breaker Canyon
    AU.setMood('ride'); setBeacons(0x3ad0e0);
    timeTo(20.6, 240);
    C.obj('Ride back to camp in Breaker Canyon');
    const legs = [[60, -330], [250, 100], [318, 262], [528, 446]];
    const talks = [
      { at: 0.1, l: [['mercy', "Royce's people are gonna say we started it."], ['jody', 'Let them.'], ['mercy', "Kett's gonna hear about it."], ['jody', "Kett doesn't care about Royce."], ['mercy', 'Kett cares about paperwork.'], ['jody', "Then he'll do paperwork."]] },
      { at: 0.3, l: [['mercy', 'Can I ask you something?'], ['jody', 'Mm.'], ['mercy', 'The eye thing. Does it hurt?'], ['jody', 'No. Kind of a headache after.'], ['mercy', 'Where did you even get it?'], ['jody', 'Hettie says it was already in me when I came down.'], ['mercy', 'Huh. I came down with a tooth missing.'], ['jody', 'What?'], ['mercy', "When I came down. I had a tooth missing. That's all I came with."]] },
      { at: 0.55, l: [['mercy', "Watch the left side at the ford, it's soft."], ['jody', 'She knows.']] },
      { at: 0.75, l: [['mercy', "Hettie's burning something."], ['jody', "That's dinner."], ['mercy', 'Hope it\'s not the beans again.'], ['jody', "It's the beans."]] },
    ];
    let li = 0, ti = 0; const total = 1080; let rm = marker(V3(...[legs[0][0], 0, legs[0][1]]));
    const tick = E.add(() => {
      const p = dime.pos; const L = legs[li];
      if (Math.hypot(p.x - L[0], p.z - L[1]) < 30 && li < legs.length - 1) { li++; rm(); rm = marker(V3(legs[li][0], 0, legs[li][1])); }
      const prog = 1 - Math.hypot(p.x - 528, p.z - 446) / total;
      if (ti < talks.length && prog > talks[ti].at && !C._talking) { C._talking = true; chatter(talks[ti++].l).then(() => C._talking = false); }
    });
    await waitNear(V3(528, 0, 446), 18);
    E.remove(tick); rm(); stop(); C.obj(null);
    await E.until(() => !C._talking);
  },

  // ---------------- camp ----------------
  async camp(first) {
    const c = MAP.camp;
    SKY.tod = Math.max(SKY.tod, 20.4); E.fogMul = 1;
    setupCamp();
    if (first) { dime.setPos(528, 446, 0.8); if (!P.mounted) P.mount(dime); mHorse.setPos(525, 443, 0.8); if (!mHorse.rider) mHorse.mount(mercy); }
    await cutIn(); AU.setMood('camp');
    // riding in: Cal jogs out to meet them
    const cal = CAST.cal;
    P.autoRide = () => ({ speed: 0, turn: 0 });
    dime.setPos(c.x - 24, c.z - 18, 0.9); mHorse.setPos(c.x - 26, c.z - 15, 0.9); mercy.setYaw(0.9);
    P.dismount(); mHorse.dismount(); P.autoRide = null;
    P.a.setPos(c.x - 22.6, c.z - 18.8, 0.9); mercy.setPos(c.x - 24.6, c.z - 14.2, 0.9); mercy.play('Idle_Loop');
    cal.setPos(c.x - 12, c.z - 10, -2.2);
    walkTo(cal, c.x - 19.5, c.z - 15.8, { speed: 3, face: P.a.pos });
    C.shot({ from: V3(c.x - 16, height(c.x - 16, c.z - 20) + 1.6, c.z - 20), look: () => cal.headPos(), dur: 3.4, fov: 40 });
    await E.wait(3.2);
    P.a.faceNow(cal.pos); mercy.faceNow(cal.pos); cal.faceNow(P.a.pos);
    await scene([
      ['cal', 'You found it? Was it big? Tell me it was big.', { to: 'jody' }],
      ['mercy', 'It was big.', { to: 'cal' }],
      ['cal', 'See! I told— I told everybody. Hettie! They found it!', { to: 'mercy' }],
      async () => { CAST.hettie.lookAt(cal, 1); },
      ['hettie', "I heard, Carl. I'm not deaf.", { to: 'cal', shot: () => C.shot({ from: V3(c.x + 14, height(c.x + 14, c.z + 2) + 1.7, c.z + 2), look: () => CAST.hettie.headPos(), dur: 3, fov: 30 }) }],
      ['cal', "It's Cal.", { to: 'hettie', shot: 'close' }],
      ['hettie', 'Yeah.', { to: 'cal', shot: 'keep' }],
      ['cal', 'Did you get the copper?', { to: 'jody' }],
      ['jody', 'Got the copper.', { to: 'cal' }],
      ['cal', 'All of it?', { to: 'jody' }],
      ['jody', 'Most of it. Some guys showed up.', { to: 'cal' }],
      ['cal', 'What guys?', { to: 'jody' }],
      ['mercy', 'Royce.', { to: 'cal' }],
      ['cal', 'Royce Royce? Did you— what happened?', { to: 'mercy' }],
      ['mercy', 'Later, Cal.', { to: 'cal', shot: 'keep' }],
    ]);
    walkTo(mercy, c.x - 18.5, c.z - 5, { face: V3(c.x - 20, 0, c.z - 6) });
    walkTo(cal, SPOTS.cards.x + 1.1, SPOTS.cards.z - 0.4, { face: SPOTS.cards });
    dime.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z + 1.5, 1.4); mHorse.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z - 1.5, 1.4);
    await cutOut();
    // free roam
    let gaveParts = false, fileErrand = 0, cards = false, brushed = false;
    C.obj('Take the parts to Hettie');
    C.hint('Talk to people around camp. Dinner starts when you sit down by the fire.', 7);
    const hettie = CAST.hettie, ezra = CAST.ezra, lou = CAST.lou;
    P.addInteract({ pos: hettie.pos, r: 2.8, label: 'Talk to Hettie', fn: async () => {
      if (!gaveParts) { gaveParts = true; await hettieParts(); C.obj('Eat with the others (sit by the fire)'); }
      else if (fileErrand === 2) { fileErrand = 3; await hettieFile(); }
      else await talkTo(hettie, [['hettie', "I'm busy, honey. Go eat."], ['jody', 'Okay.']]);
      if (fileErrand === 0 && gaveParts) fileErrand = 1;
    } });
    P.addInteract({ pos: ezra.pos, r: 2.8, label: 'Talk to Ezra', fn: async () => {
      if (fileErrand === 1) { fileErrand = 2; await ezraFile(); }
      else await talkTo(ezra, [['ezra', 'Heard you ran into Royce.'], ['jody', 'Yeah.'], ['ezra', 'He used to ride with us, you know. Way back.'], ['jody', 'I know.'], ['ezra', 'Before your time, I mean. Before Pruitt. He was alright then.'], ['jody', 'He was alright today too, until he wasn\'t.']]);
    } });
    P.addInteract({ pos: SPOTS.cards, r: 2.4, label: 'Play cards with Cal', cond: () => !cards, fn: async () => { cards = true; await cardGame(); } });
    P.addInteract({ pos: lou.pos, r: 2.6, label: 'Talk to Lou', fn: async () => talkTo(lou, [['lou', "Beans. Don't look at me like that."], ['jody', "I'm not looking at you like anything."], ['lou', 'You were about to.'], ['jody', 'Is there coffee?'], ['lou', "There's chicory."], ['jody', 'So no.'], ['lou', "So no, yeah."]]) });
    P.addInteract({ pos: SPOTS.hitch, r: 2.6, label: 'Brush Dime', cond: () => !brushed, fn: async () => {
      brushed = true; S.flags.brushedDime1 = true; P.controls = false; P.a.faceNow(dime.pos); P.a.busy = true;
      await P.a.once('Interact', { fade: 0.2 }); await P.a.once('Interact', { fade: 0.2 }); P.a.busy = false; P.controls = true; AU.snort();
      C.toast('Dime leans into the brush.', 3);
    } });
    // sit by the fire to start dinner
    await new Promise(res => P.addInteract({ pos: SPOTS.campFire, r: 4.2, label: 'Sit down by the fire', cond: () => gaveParts, fn: res, once: true }));
    P.clearInteracts();
  },

  // ---------------- dinner and the pitch ----------------
  async dinner(first) {
    if (first) { SKY.tod = 21; setupCamp(); }
    await dinnerScene();
  },

  // ---------------- night ----------------
  async night() {
    const c = MAP.camp;
    await cutIn();
    await C.fade(1, 1.2);
    SKY.tod = 23; E.fireMul = 0.6;
    ['cal', 'hettie', 'ezra', 'lou', 'pruitt'].forEach(k => CAST[k] && (CAST[k].root.visible = false));
    P.a.setPos(SPOTS.hitch.x - 0.4, SPOTS.hitch.z + 3.2, 3.0); P.a.faceNow(dime.pos); P.a.play('Idle_Loop');
    dime.setPos(SPOTS.hitch.x - 1, SPOTS.hitch.z + 1.5, 1.4);
    mercy.root.visible = true; mercy.setPos(SPOTS.hitch.x + 3, SPOTS.hitch.z + 5, 3.6); mercy.hold(null);
    C.shot({ from: V3(SPOTS.hitch.x + 3.5, height(SPOTS.hitch.x + 3.5, SPOTS.hitch.z) + 1.5, SPOTS.hitch.z - 0.5), look: () => P.a.headPos(), dur: 8, fov: 36, hand: 1 });
    await C.fade(0, 1.6);
    await E.wait(1.5);
    walkTo(mercy, SPOTS.hitch.x + 0.9, SPOTS.hitch.z + 3.6, { face: P.a });
    await E.wait(2.6);
    await scene([
      ['mercy', 'You okay?', { to: 'jody', shot: 'two', cam: { dist: 3.6 } }],
      ['jody', 'Yeah. Just tired.', { to: 'mercy' }],
      ['mercy', 'Me too.', { to: 'jody' }],
      async () => { await E.wait(1.2); },
      ['mercy', 'Go on, then. Go to bed.', { to: 'jody', shot: 'close' }],
    ]);
    walkTo(mercy, c.x - 6, c.z - 19, { speed: 1.2 });
    C.close(P.a, { at: dime, dist: 1.6, dolly: 0.25, dur: 7 });
    await E.wait(2.5);
    // a tick behind the eye
    AU.mark(); E.stillOn = true; await E.waitReal(0.12); E.stillOn = false; await E.wait(0.4); AU.mark(); E.stillOn = true; await E.waitReal(0.08); E.stillOn = false;
    await E.wait(2.2);
    await C.fade(1, 2.5);
    AU.setMood('none');
    await C.card('', 'END OF CHAPTER I', '', 4);
    SAVE.set({ chapter: 1, cp1: 0 });
    await C.fade(0, 0.1);
    C.letterbox(false);
    document.getElementById('menu').classList.remove('off');
    document.querySelector('#menu .tag').textContent = 'Chapter II is being built. Thanks for playing this far.';
    document.getElementById('play').textContent = 'Play Chapter I again'; document.getElementById('cont').style.display = 'none';
    await new Promise(() => {});
  },
};

// ---------- helpers ----------
async function placeRide(x, z, yaw) {
  dime.setPos(x, z, yaw); if (!P.mounted) P.mount(dime);
  mHorse.setPos(x + 3.4, z + 1.2, yaw); if (!mHorse.rider) mHorse.mount(mercy);
  C.fade(0, 1);
}
function placeHorsesAtGate() { dime.setPos(-121, -737, Math.PI); mHorse.setPos(-127, -738, Math.PI * 1.05); }
function placeAtGate() { placeHorsesAtGate(); P.a.setPos(-119.5, -742, Math.PI); mercy.setPos(-124, -743, Math.PI); C.fade(0, 1); }
function followPlayer(a, dist = 2.5) {
  const f = E.add(dt => {
    const p = P.a.pos; const d = a.dist(p);
    if (d > dist + 0.6) {
      const spd = d > 8 ? 4.6 : d > 4 ? 3 : 1.4; a.face(p, 6, dt); const fw = a.forward(); a.pos.x += fw.x * spd * dt; a.pos.z += fw.z * spd * dt; E.world.collide(a.pos, 0.3); a.pos.y = E.world.height(a.pos.x, a.pos.z);
      const an = spd > 3.5 ? 'Sprint_Loop' : spd > 2 ? 'Jog_Fwd_Loop' : 'Walk_Loop'; a.play(an, { speed: spd > 3.5 ? spd / 3.6 : spd > 2 ? spd / 2.7 : spd / 1.05 });
    } else a.play('Idle_Loop', { fade: 0.4 });
  });
  return () => E.remove(f);
}
function glint(p) { // small glowing marker on a salvage spot
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 })); m.position.set(p.x, height(p.x, p.z) + 0.6, p.z); E.scene.add(m);
  const l = new THREE.PointLight(0xffd080, 2, 3); l.position.copy(m.position); E.scene.add(l);
  const f = E.add(() => { const s = 1 + 0.3 * Math.sin(E.time * 5); m.scale.setScalar(s); });
  return () => { E.scene.remove(m, l); E.remove(f); };
}
function hum() { // Mercy's three bars, on the score's instrument
  if (!AU.ready) return; const t = AU.ctx.currentTime; [[66, 0], [69, 0.45], [71, 0.9], [69, 1.5], [66, 1.8], [64, 2.4]].forEach(([m, k]) => AU.pluck(t + k, m, 0.05, 0.9));
}

let campBuilt = false;
function setupCamp() {
  if (campBuilt) return; campBuilt = true;
  const c = MAP.camp;
  const hettie = npc('hettie', LOOK.hettie, SPOTS.workshop.x + 0.6, SPOTS.workshop.z, -Math.PI / 2 - 1.6 + Math.PI); hettie.play('Fixing_Kneeling');
  hettie.setYaw(Math.atan2(SPOTS.workshop.x + 2 - hettie.pos.x, SPOTS.workshop.z - hettie.pos.z) + 0.0); hettie.play('Idle_FoldArms_Loop');
  const cal = npc('cal', LOOK.cal, SPOTS.cards.x + 1.1, SPOTS.cards.z - 0.4, 0); cal.faceNow(SPOTS.cards); cal.play('Idle_Loop');
  const ezra = npc('ezra', LOOK.ezra, SPOTS.wagon.x + 2.4, SPOTS.wagon.z - 1.6, 0); ezra.faceNow(SPOTS.campFire); ezra.play('Idle_FoldArms_Loop');
  const lou = npc('lou', LOOK.lou, c.x + 6.8, c.z - 5.2, 0); lou.faceNow(V3(c.x + 6, 0, c.z - 6)); lou.play('Idle_Lantern_Loop');
  // spare horses at the hitch
  horse({ coat: 'chestnut' }, SPOTS.hitch.x - 1, SPOTS.hitch.z + 4.5, 1.4); horse({ coat: 'black' }, SPOTS.hitch.x - 1, SPOTS.hitch.z - 4.5, 1.4);
}
async function talkTo(a, lines) {
  await cutIn(); a.faceNow(P.a.pos); P.a.faceNow(a.pos);
  const key = Object.keys(CAST).find(k => CAST[k] === a);
  await scene(lines.map(l => [l[0], l[1], { to: l[0] === 'jody' ? key : 'jody', ...(l[2] || {}) }]));
  await cutOut();
}
async function hettieParts() {
  const h = CAST.hettie; await cutIn(); h.faceNow(P.a.pos); P.a.faceNow(h.pos);
  await scene([
    ['hettie', "Let's see it, then.", { to: 'jody' }],
    async () => { P.a.once('Interact', { upperOnly: true }); h.once('PickUp_Table', { fade: 0.2 }); await E.wait(1.2); },
    ['hettie', "Oh, that's the big one. Good girl.", { to: 'jody', shot: 'close' }],
    ['jody', 'Me or the servo?', { to: 'hettie' }],
    ['hettie', 'The servo. Where\'s the cell?', { to: 'jody' }],
    ['jody', "In the bag. It's cracked.", { to: 'hettie' }],
    ['hettie', "They're all cracked. Okay.", { to: 'jody', shot: 'keep' }],
    ['hettie', "Your eye's running hot again. You know that? I can see it from here.", { to: 'jody', shot: 'close' }],
    ['jody', "It's fine.", { to: 'hettie' }],
    ['hettie', "It's always fine. Come sit down sometime and let me look at it.", { to: 'jody' }],
    ['jody', 'Okay.', { to: 'hettie' }],
    ['hettie', 'Okay she says.', { to: 'jody', shot: 'keep' }],
    ['hettie', "Oh— if you go past Ezra, tell him I want my file back. The flat one. He knows.", { to: 'jody', shot: 'close' }],
  ]);
  await cutOut();
}
async function ezraFile() {
  await talkTo(CAST.ezra, [['jody', 'Hettie wants her file back.'], ['ezra', 'Which file?'], ['jody', 'The flat one. She said you know.'], ['ezra', 'I gave it back.'], ['jody', 'Okay.'], ['ezra', '…It might be in the wagon.'], ['jody', 'Ezra.'], ['ezra', "Okay, it's in the wagon. Hang on."]]);
  C.toast('Got Hettie\'s file.', 3);
}
async function hettieFile() {
  await talkTo(CAST.hettie, [['jody', 'Your file.'], ['hettie', 'Where was it?'], ['jody', 'Wagon.'], ['hettie', 'Of course it was. Thank you, honey.'], ['hettie', "Here. Hold still a second.", { gesture: 'Interact' }], ['jody', 'What are you—'], ['hettie', 'Done. Your eye. I turned the thing down so it stops cooking you. Should come back quicker now.'], ['jody', '…Thanks.']]);
  P.dlRecharge = 1.6; S.flags.hettieTuned = true; C.toast('Deadline recharges faster.', 4);
}
async function cardGame() {
  const cal = CAST.cal; await cutIn();
  P.a.setPos(SPOTS.cards.x - 1.1, SPOTS.cards.z + 0.3); P.a.faceNow(SPOTS.cards); cal.faceNow(SPOTS.cards);
  P.a.play('Idle_Loop');
  await scene([['cal', 'Twenty-one? Scrip a hand.', { to: 'jody' }], ['jody', 'Deal.', { to: 'cal' }]]);
  let won = 0, lost = 0;
  for (let r = 0; r < 3; r++) {
    let me = 2 + Math.ceil(rand(0, 10)) + Math.ceil(rand(0, 10)), him = Math.ceil(rand(0, 10)) + Math.ceil(rand(0, 10)) + 1;
    C.two(P.a, cal, { dist: 3.2 });
    let stand = false;
    while (!stand && me < 21) {
      const pick = await C.choice(`Hand ${r + 1}. You have ${me}.`, ['Hit', 'Stand']);
      if (pick === 0) { const c = Math.ceil(rand(0, 10)) + (Math.random() < 0.3 ? 0 : 0); me += c; AU.click(); } else stand = true;
    }
    while (him < 17) him += Math.ceil(rand(0, 10));
    const iw = me <= 21 && (him > 21 || me > him);
    if (iw) won++; else lost++;
    const lines = iw
      ? [[['cal', `${him}. Ugh.`]], [['cal', "No, that's— okay. Okay. You're counting, I know you're counting."]], [['cal', 'I had him. I had that one.']]][r]
      : me > 21 ? [[['cal', 'Bust! Ha.']], [['cal', 'Over. Sorry. Sorry, that was mean.']], [['cal', "That's three for me if you count the first one twice."]]][r]
      : [[['cal', `${him}. I win. Sorry.`]], [['cal', 'Ha! No, sorry. Sorry.']], [['cal', `${him}, see, I told you I'm good at this.`]]][r];
    await scene(lines[0].map(l => [l[0], l[1], { to: 'jody' }]));
  }
  await scene([[ 'cal', won > lost ? "Okay, you can't tell Mercy about this." : "Don't tell Mercy I took your scrip. She'll make me give it back.", { to: 'jody' }], ['jody', "I won't.", { to: 'cal' }]]);
  S.flags.cards1 = won > lost ? 'won' : 'lost';
  await cutOut();
}

async function dinnerScene() {
  const c = MAP.camp; const seats = SPOTS.seats;
  await cutIn(); await C.fade(1, 0.8);
  SKY.tod = 21; E.fireMul = 1.2;
  const pruitt = CAST.pruitt || npc('pruitt', LOOK.pruitt, c.x - 2, c.z + 14, Math.PI);
  pruitt.root.visible = true;
  const sit = (a, i) => { const s = seats[i]; const back = V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)); a.setPos(s.x - back.x * 0.32, s.z - back.z * 0.32, s.yaw); a.play('Sitting_Idle_Loop', { fade: 0.1 }); a.root.position.y = height(s.x, s.z) - 0.02; };
  sit(P.a, 0); sit(mercy, 1); sit(CAST.hettie, 2); sit(CAST.cal, 3); sit(CAST.ezra, 4); sit(CAST.lou, 5);
  mercy.hold(null); P.draw(false);
  pruitt.setPos(c.x - 4, c.z + 9, Math.PI * 0.9); pruitt.play('Idle_Loop');
  AU.setMood('camp');
  C.shot({ from: V3(c.x + 7, height(c.x + 7, c.z + 7) + 2.4, c.z + 7), to: V3(c.x + 5.5, height(c.x + 5.5, c.z + 5.5) + 1.9, c.z + 5.5), look: V3(c.x, 0.9, c.z), dur: 8, fov: 40 });
  await C.fade(0, 1.5);
  walkTo(pruitt, c.x - 2.4, c.z + 3.6, { face: P.a });
  await E.wait(3.4);
  await scene([
    ['pruitt', 'There she is. Heard you had a day.', { to: 'jody', shot: 'close' }],
    ['jody', 'Bit of one.', { to: 'pruitt', shot: 'ots' }],
    ['pruitt', "Royce, huh. How's Royce.", { to: 'jody' }],
    ['mercy', S.flags.killedRoyce ? 'Dead.' : 'Limping.', { to: 'pruitt', shot: 'close' }],
    ...(S.flags.killedRoyce
      ? [['pruitt', '…Okay.', { to: 'mercy', shot: 'close', dur: 2 }], ['pruitt', "Okay. That's— we'll talk about that.", { to: 'jody' }]]
      : [['pruitt', "Okay. Okay, good. Not good. You know what I mean.", { to: 'mercy', shot: 'close', gesture: 'Idle_Talking_Loop' }]]),
    async () => { const s = seats[0]; pruitt.setPos(c.x - 2.6, c.z + 2.6); pruitt.faceNow(V3(c.x, 0, c.z)); pruitt.play('Sitting_Idle_Loop', { fade: 0.4 }); pruitt.root.position.y = height(c.x - 2.6, c.z + 2.6) - 0.02; await E.wait(0.6); },
    ['pruitt', 'Anybody get hurt? Ours?', { to: 'jody', shot: 'close' }],
    ['jody', 'No.', { to: 'pruitt' }],
    ['pruitt', 'Good. …Bell was early, Mercy says.', { to: 'jody' }],
    ['mercy', 'It was early.', { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'Mm. It does that. Did it in— when was that, Hettie, the year with the flood?', { to: 'hettie' }],
    ['hettie', "There wasn't a flood.", { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'There was a flood.', { to: 'hettie' }],
    ['hettie', 'There was a lot of rain, Abel.', { to: 'pruitt' }],
    ['pruitt', "That's a flood. That's what a flood is. Anyway. It rang early that year too. Twice.", { to: 'hettie', shot: 'two', cam: { dist: 5 } }],
    async () => { pruitt.once('Interact', { upperOnly: true }); await E.wait(1); },
    ['pruitt', 'Okay. Before I forget.', { to: 'jody', shot: 'close' }],
    ['pruitt', 'Tobias Wren. That\'s this week. Anybody know Tobias?', { to: 'jody', shot: () => C.shot({ from: () => pruitt.headPos().add(V3(0.8, 0.25, 1.2)), look: () => pruitt.bonePos('hand_l').add(V3(0, -0.1, 0)), dur: 4, fov: 36 }) }],
    ['cal', 'Was he the one with the dog?', { to: 'pruitt', shot: 'close' }],
    ['pruitt', "No, that was, uh. That was somebody else. Tobias went in the Rows in… spring. Didn't come out.", { to: 'cal' }],
    ['pruitt', 'So.', { to: 'cal', shot: 'two', cam: { dist: 6 }, after: 1.2 }],
    ['pruitt', 'Tobias.', { to: 'jody', shot: () => C.shot({ from: V3(c.x + 5, height(c.x + 5, c.z - 4) + 1.4, c.z - 4), to: V3(c.x + 4.6, height(c.x + 4.6, c.z - 3.6) + 1.4, c.z - 3.6), look: V3(c.x, 0.9, c.z), dur: 5, fov: 42 }) }],
    ['', 'Tobias.', { who: 'EVERYONE', shot: 'keep' }],
    async () => { await E.wait(1.5); },
    ['pruitt', 'So. Kett moved the lift.', { to: 'jody', shot: 'close' }],
    ['cal', 'Moved it where?', { to: 'pruitt', shot: 'close' }],
    ['pruitt', "Not where, when. It's coming Thursday.", { to: 'cal' }],
    ['mercy', "That's eight days.", { to: 'pruitt', shot: 'close' }],
    ['pruitt', "That's eight days, yeah.", { to: 'mercy' }],
    ['jody', "Why's that matter to us?", { to: 'pruitt' }],
    ['pruitt', "Well. Because I'd like to be there when it comes down.", { to: 'jody', shot: 'close', cam: { dist: 1.7 } }],
    ['hettie', 'Oh, here we go.', { to: 'pruitt', shot: 'close' }],
    ['pruitt', 'Hettie—', { to: 'hettie', dur: 1 }],
    ['hettie', 'No, go on. Go on.', { to: 'pruitt' }],
    ['pruitt', 'Thank you. The Company sends down— what is it, forty crates a month? Food, medicine, parts. Scrip for the Office.', { to: 'jody', shot: 'two', cam: { dist: 5.5 } }],
    ['pruitt', 'Kett signs for it and it all goes in the Office, and then they sell it back to us. Our stuff. It\'s basically our stuff.', { to: 'jody', shot: 'close' }],
    ['cal', 'So we take it.', { to: 'pruitt', shot: 'close' }],
    ['pruitt', "So we take some of it, Cal. Not all of it. We're not— we're not animals.", { to: 'cal' }],
    ['mercy', "The lift's got guards.", { to: 'pruitt', shot: 'close' }],
    ['pruitt', "The lift's got four guards and Kett. Kett's sixty.", { to: 'mercy' }],
    ['jody', "Kett's a good shot.", { to: 'pruitt', shot: 'ots' }],
    ['pruitt', "Kett's a good shot. That's true.", { to: 'jody', shot: 'close', after: 0.8 }],
    ['pruitt', "That's why I want you two on it.", { to: 'jody', shot: 'keep' }],
    async () => { await E.wait(1); },
    ['jody', 'And then what?', { to: 'pruitt', shot: 'close' }],
    ['pruitt', "And then we eat. And we've got parts for the map. Hettie needs— what do you need for the, the scanner thing?", { to: 'jody' }],
    ['hettie', "Don't put this on me.", { to: 'pruitt', shot: 'close' }],
    ['pruitt', "I'm not putting it on you, I'm asking.", { to: 'hettie' }],
    ['hettie', 'Cells. Like twenty cells.', { to: 'pruitt' }],
    ['pruitt', "Twenty cells. There's cells on the lift. Every month.", { to: 'jody', shot: 'close' }],
  ]);
  C.close(P.a, { at: pruitt, fov: 32 });
  const pick = await C.choice('', ["Okay. I'm in.", 'Let me sleep on it.']);
  if (pick === 0) {
    await scene([['jody', "Okay. I'm in.", { to: 'pruitt', shot: 'keep' }], ['pruitt', "Yeah? Good. That's good.", { to: 'jody', shot: 'close' }], ['pruitt', 'You trust me?', { to: 'jody', shot: 'keep' }]]);
  } else {
    await scene([['jody', 'Let me sleep on it.', { to: 'pruitt', shot: 'keep' }], ['pruitt', "Sure. Sure, sleep on it. And then say yes.", { to: 'jody', shot: 'close' }], ['pruitt', 'You trust me?', { to: 'jody', shot: 'keep' }]]);
  }
  S.flags.liftEager = pick === 0;
  await scene([
    ['jody', '…Yeah.', { to: 'pruitt', shot: 'close', dur: 1.8 }],
    ['pruitt', 'Say it, then.', { to: 'jody', shot: 'close', cam: { dist: 1.6 } }],
    ['jody', 'I trust you, Abel.', { to: 'pruitt', shot: 'close', cam: { dist: 1.6 } }],
    ['pruitt', 'Okay.', { to: 'jody', shot: 'keep', dur: 1.4 }],
    ['pruitt', 'Okay! Who wants more beans.', { to: 'lou', shot: 'two', cam: { dist: 6 } }],
    ['lou', 'Nobody wants more beans, Abel.', { to: 'pruitt', shot: 'close' }],
  ]);
  await E.wait(1);
  await C.fade(1, 1.6);
}
