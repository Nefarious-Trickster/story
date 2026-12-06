import { THREE, E, V3, C, AU, G, rand, clamp, sparks, ring, setWorld, npc, ally, drop, walkTo, turnTo, cine, placePlayer, goal, interact, talk, marker, makeBell, orb, pose, ghost, Actor } from './sx.js';
import { fight, Enemy, snapCam } from './combat.js';
import { glowTex } from './world.js';

const say = (w, t, o) => C.say(w, t, o);
const think = (t, o = {}) => C.say('', t, { thought: true, ...o });

// ====================== CHAPTER IV: BROTHERS ======================
export async function CH4() {
  const w = setWorld({
    seed: 71, amp: 2.5,
    sky: { top: 0x160c18, mid: 0x6a2420, hor: 0xff6a28, sunC: 0xff8030, sunDir: V3(0, 0.07, -1), sunSize: 26, stars: 0.3 },
    fog: { color: 0x4a2420, density: 0.016 },
    hemi: { sky: 0x7a5068, ground: 0x2a1410, int: 0.75 }, sun: { color: 0xff7a38, int: 3.0 },
    groundCfg: { c1: 0x3a2a24, c2: 0x4a3830, c3: 0x1e1614 },
    flat: [{ x: 0, z: -6, r: 24, fall: 14 }],
    bounds: { x: 0, z: -6, r: 22 }, ash: 1600, ashColor: 0xff9050, ashMode: 'ember',
    grade: { sat: 0.92, contrast: 1.12 }, exposure: 1.05,
  });
  for (let x = -20; x <= 20; x += 4) for (let z = -26; z <= 14; z += 4) { if (Math.hypot(x, z + 6) > 21) continue; w.add((x * 7 + z * 3) % 5 === 0 ? 'floor_tile_large_rocks' : 'floor_tile_large', x, z, { y: -0.04, shadow: false }); }
  // the tower
  w.add('building_castle_red', 0, -46, { scale: 8, tint: 0x6a5a5a, shadow: true });
  w.add('building_tower_B_red', 0, -47, { scale: 14, tint: 0x6a5a5a, y: 10 });
  w.add('stairs_wide', 0, -28, { rot: Math.PI, r: 0 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + 0.3; const x = Math.sin(a) * 19, z = -6 + Math.cos(a) * 19; w.add(i % 3 === 0 ? 'pillar_decorated' : 'd_pillar', x, z, { r: 1, rot: a + Math.PI }); }
  for (const [x, z] of [[-12, 4], [12, 4], [-14, -16], [14, -16]]) w.fire(x, z, 1.2, { int: 16 });
  for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), r = rand(26, 50); w.add(['tree_dead_large', 'rubble_large', 'tree_dead_medium', 'crypt'][i % 4], Math.sin(a) * r, -6 + Math.cos(a) * r, { scale: rand(1.6, 2.6), rot: rand(0, 6) }); }
  for (let i = 0; i < 6; i++) w.add('sword_shield_broken', rand(-14, 14), rand(-20, 8), { rot: rand(0, 6), rx: 0.3 });
  const P = G.player; placePlayer(0, 14, Math.PI);
  let iso = null;
  if (G.flags.forgave) { iso = ally('Rogue_Hooded', 2, 16, { show: ['Knife', 'Knife_Offhand'], yaw: Math.PI }); iso.follow = true; }
  const gorm = npc('Barbarian', 0, -22, { yaw: 0, anim: 'Sit_Chair_Idle', show: ['2H_Axe', 'Barbarian_Hat'], scale: 1.18 });
  w.add('box_stacked', 0, -23.2, { scale: 0.42, rot: 0 });
  gorm.pos.y += 0.25;
  cine(true); AU.setMood('none'); AU.wind(0.14);
  C.shot({ from: V3(0, 2, 30), to: V3(0, 7, 20), look: V3(0, 14, -46), dur: 10, fov: 44 });
  C.fade(0, 3);
  await C.card('CHAPTER IV', 'BROTHERS', 'The Tower of Vael. Where the Hour was stopped.', 4.5);
  cine(false); G.walkOnly = true; snapCam();
  AU.setMood('tension');
  if (iso) talk([['ISOLDE', 'He\'s alone. He sent his men away.'], ['CAEL', 'Stay back, Isolde. This is between brothers.']]);
  await goal(0, -14, 3, 'Face Gorm', { marker: false });
  if (iso) { iso.follow = false; walkTo(iso.a, 6, -8).then(() => iso.a.lookAtNow(gorm.pos)); }
  cine(true);
  C.shot({ from: V3(-3, 1.5, -12), to: V3(-2.5, 1.4, -13), look: V3(0, 1.6, -22), dur: 5, fov: 34 });
  await say('GORM', 'Sent the lads home. Told them they\'d done their part. This was always going to be the two of us.');
  gorm.play('Sit_Chair_StandUp', { loop: false, force: true }); await E.wait(1.0); gorm.play('2H_Melee_Idle'); gorm.pos.y -= 0.25;
  walkTo(gorm, 0, -19, { speed: 2, end: '2H_Melee_Idle' });
  C.ots(P.a, gorm, { side: 1, fov: 32, h: 2.3 });
  await say('GORM', 'You remember the oath now? Go on. Say it.');
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'Even the bad hours. Especially the bad ones.');
  C.close(gorm, { fov: 30, dolly: 0.25 });
  await say('GORM', 'Then you know what has to happen.');
  C.close(P.a, { fov: 28 });
  await say('CAEL', 'She\'s my daughter, Gorm.');
  C.close(gorm, { fov: 28, });
  await E.wait(0.8);
  await say('GORM', 'She was.', { dur: 2.2 });
  await say('GORM', 'Draw your sword. I won\'t ask again.');
  drop(gorm);
  // ---------- duel ----------
  AU.setMood('boss');
  G.walkOnly = false;
  let b;
  const mk = () => {
    b = new Enemy('gorm', 0, -19, { yaw: 0 }); G.boss = b; C.boss('GORM, THE BELLWRIGHT', 1);
    b.phaseHooks = [
      { at: 0.6, fn: (e) => { e.T = { ...e.T, resist: 0.3 }; e.a.frozenBy = 0.3; e.atkSpeed = 1.15; AU.bell(0.5, 147); e.a.flash(0xffd080, 2); ring(e.a.pos, 0xffd080, 8, 0.8); C.toast('Gorm: "You\'re not the only one who carries a piece of the bell."', 5); } },
      { at: 0.3, fn: (e) => { e.cdMul = 0.6; AU.roar(0.7); e.a.flash(0xff3020, 1.5); C.toast('Gorm: "Every day you hold her, a thousand more can\'t die!"', 5); } },
      { at: 0.04, fn: (e) => { e.invuln = true; e.state = 'script'; e.hp = Math.max(e.hp, 1); G.duelDone = true; } },
    ];
  };
  mk();
  G.duelDone = false;
  await fight(async (ctx) => { await ctx.until(() => G.duelDone); }, { onRetry: () => { mk(); G.player.setPos(0, -8, Math.PI); } });
  C.boss(null); G.boss = null;
  // ---------- judgement ----------
  cine(true); AU.setMood('none');
  for (const e of G.enemies) if (e !== b) e.dispose();
  { // give the two of them room so the camera can see both faces
    const d = V3(P.pos.x - b.a.pos.x, 0, P.pos.z - b.a.pos.z); if (d.lengthSq() < 0.01) d.set(0, 0, 1);
    d.normalize().applyAxisAngle(V3(0, 1, 0), 0.5);
    G.player.setPos(b.a.pos.x + d.x * 2.9, b.a.pos.z + d.z * 2.9, 0);
  }
  b.a.play('Sit_Floor_Down', { loop: false, force: true }); b.a.lookAtNow(P.pos);
  P.a.lookAtNow(b.a.pos);
  const mid = b.a.pos.clone().lerp(P.pos, 0.5);
  C.shot({ from: mid.clone().add(V3(4, 1.4, 1)), to: mid.clone().add(V3(3, 1.2, 0.6)), look: mid.clone().add(V3(0, 1.2, 0)), dur: 5, fov: 36 });
  await E.wait(1.6);
  b.a.play('Sit_Floor_Idle');
  C.close(b.a, { fov: 30, h: 1.4, dolly: 0.2 });
  AU.setMood('sad');
  await say('GORM', 'Go on, then. One more thing for you to hold onto forever.');
  if (iso) { C.close(iso.a, { fov: 30 }); await say('ISOLDE', 'Cael. He came here to end it. Same as you.'); }
  else { C.shot({ from: V3(14, 4, 6), to: V3(13, 4, 5), look: V3(18, 2.5, 12), dur: 3, fov: 30 }); const lone = npc('Rogue_Hooded', 18, 12, { yaw: -2.4 }); await E.wait(1.5); await think('Isolde. Watching from the ruins. Saying nothing.', { dur: 2.6 }); drop(lone); }
  C.close(P.a, { fov: 30, dolly: 0.2 });
  const c = await C.choice('Gorm\'s fate', ['Spare him.', 'Kill him.'], 14, 0);
  if (c === 0) {
    G.flags.spareGorm = true;
    C.close(P.a, { fov: 30 }); await say('CAEL', 'No. There\'s been enough holding on.');
    C.close(b.a, { fov: 30, h: 1.4 });
    await E.wait(1);
    await say('GORM', '...Damn you, Cael. You always did make it hard to hate you.');
    await say('GORM', 'Take this. A shard of the great bell. The last piece of it I couldn\'t ring.');
    E.flash(0.4); orb(b.a.pos.x, b.a.pos.y + 1.2, b.a.pos.z, 0xffd080, 0.8);
    await say('GORM', 'The Hour has to be paid for. Somebody\'s hour. If you mean to end this, you\'ll need it.');
    C.toast('You carry the Bell Shard.');
  } else {
    G.flags.spareGorm = false;
    C.close(b.a, { fov: 30, h: 1.4 });
    await say('GORM', 'Even... the bad hours...', { dur: 2.6 });
    C.shot({ from: V3(0, 2.5, 4), to: V3(0, 6, 8), look: V3(0, 14, -46), dur: 4, fov: 46 });
    await E.wait(0.8); AU.swing(true); await E.wait(0.2); AU.hit(false); AU.bell(0.6, 73);
    await E.wait(1.6);
    b.dispose();
    C.toast('The Bell will remember that.');
  }
  await E.wait(1.5);
  C.shot({ from: V3(0, 1, -16), to: V3(0, 2, -20), look: V3(0, 20, -46), dur: 5, fov: 50 });
  await think('She\'s up there. Waiting at the top of the same hour.', { dur: 3.4 });
  await C.fade(1, 2.5);
}

// ====================== FINALE: THE STILL HOUR ======================
function towerWorld() {
  const R = 13;
  const w = setWorld({
    seed: 81, amp: 6,
    sky: { top: 0x100818, mid: 0x6a2a30, hor: 0xffa050, sunC: 0xffa040, sunDir: V3(0, 0.02, -1), sunSize: 30, stars: 0.5, clouds: 1.2 },
    fog: { color: 0x6a3a30, density: 0.012 },
    hemi: { sky: 0x8a6078, ground: 0x3a2018, int: 0.8 }, sun: { color: 0xffa050, int: 3.0 },
    heightFn: (x, z, y) => Math.hypot(x, z) < R + 0.6 ? 0 : -70 + y * 4,
    groundCfg: { size: 500, low: -20, lowC: 0x2a1410 },
    bounds: { x: 0, z: 0, r: R - 1 }, ash: 1600, ashColor: 0xffc080, ashMode: 'ember',
    grade: { sat: 0.95, contrast: 1.1 }, exposure: 1.1,
  });
  // platform
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R - 1, 3, 48), new THREE.MeshStandardMaterial({ color: 0x4a3e38, roughness: 1 }));
  plat.position.y = -1.5; plat.receiveShadow = true; w.addObj(plat);
  for (let x = -12; x <= 12; x += 4) for (let z = -12; z <= 12; z += 4) if (Math.hypot(x, z) < R - 1) w.add('floor_tile_large', x, z, { noSnap: true, y: 0.02, shadow: false });
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; if (Math.abs(Math.cos(a) + 1) < 0.2) continue; w.add(i % 3 ? 'd_pillar' : 'pillar_decorated', Math.sin(a) * R, Math.cos(a) * R, { noSnap: true, rot: a + Math.PI, r: 0.9 }); }
  // bell frame
  const wood = new THREE.MeshStandardMaterial({ color: 0x2a1e16, roughness: 1 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 14, 0.8), wood); p.position.set(s * 5.5, 7, -7); p.castShadow = true; w.addObj(p); w.collider(s * 5.5, -7, 0.7); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.9, 0.9), wood); beam.position.set(0, 14, -7); w.addObj(beam);
  const bell = makeBell(2.4, 0x9a7a40); bell.position.set(0, 5.6, -7); w.addObj(bell); w.camBlockers.push(bell);
  w.light(0, 3, 0, 0xffc070, 10, 22, 0.15);
  // the held moment
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 24), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  sphere.position.set(0, 1.6, -2.5); w.addObj(sphere);
  const glow = orb(0, 1.6, -2.5, 0xffe0a0, 3);
  // fade the held moment when the camera swings through it, so it never blinds the fight
  w.ups.push(() => {
    sphere.scale.setScalar(1 + Math.sin(E.time * 1.5) * 0.03);
    const d = E.camera.position.distanceTo(sphere.position), k = Math.min(1, Math.max(0, (d - 2.6) / 3));
    sphere.material.opacity = 0.08 * k; glow.material.opacity = k;
  });
  const ck = pose('Knight', -0.3, -2.5, 0.3, 'Sit_Floor_Idle', 0.2, { show: ['1H_Sword'] });
  const el = pose('Rogue', 0.55, -1.9, -Math.PI / 2 + 0.3, 'Lie_Idle', 0.1, { scale: 0.72, y: 0.25 });
  ghost(ck, 0xffd890, 0.45);
  for (const m of el.mats) { m.emissive.set(0xffd890).multiplyScalar(0.35); }
  el.update = function (dt) { };
  w.collider(0, -2.5, 2.4);
  return { w, bell, sphere, glow, ck, el };
}

export async function FINALE() {
  const T = towerWorld(); const w = T.w;
  const P = G.player; placePlayer(0, 10, Math.PI);
  G.stillAllowed = true;
  cine(true); AU.setMood('none'); AU.wind(0.22);
  C.shot({ from: V3(30, -30, 30), to: V3(16, 6, 18), look: V3(0, 2, 0), dur: 10, fov: 46 });
  C.fade(0, 3);
  await C.card('CHAPTER V', 'THE STILL HOUR', '', 4);
  C.shot({ from: V3(1.5, 1.8, 13), to: V3(1.2, 1.9, 11.5), look: V3(0, 1.4, -2.5), dur: 6, fov: 34 });
  AU.setMood('sad');
  await E.wait(1.5);
  await think('There she is.', { dur: 2.4 });
  await think('And there I am. Exactly where I left myself.', { dur: 3 });
  cine(false); G.walkOnly = true; snapCam();
  await goal(0, 2.2, 2, 'Go to her', { marker: false });
  cine(true);
  C.close(P.a, { fov: 30, dolly: 0.2 });
  await say('CAEL', 'Elin.', { dur: 2.4 });
  C.shot({ from: V3(2.4, 1.6, 0), to: V3(2.0, 1.5, -0.6), look: V3(0.4, 0.9, -2.1), dur: 7, fov: 30, ease: t => t });
  await say('CAEL', 'I\'m sorry. I promised I\'d come home every hour. I just... couldn\'t let this one be the last.', { dur: 5 });
  // the tollkeeper
  AU.setMood('none'); AU.bell(1, 49); E.shake = 0.6;
  await E.wait(1.2);
  const tk = new Enemy('toll', 0, -9, { yaw: 0 }); tk.hover = 1.2; tk.state = 'script'; tk.a.play('Spellcast_Summon', { loop: false });
  tk.a.setOpacity(0);
  let op = 0; const fin = E.add((dt) => { op = Math.min(1, op + dt * 0.5); tk.a.setOpacity(op); if (op >= 1) { E.remove(fin); tk.a.setOpacity(1); } });
  C.shot({ from: V3(-3, 1, 6), to: V3(-2, 0.8, 5), look: V3(0, 5, -9), dur: 5, fov: 40 });
  P.a.lookAtNow(V3(0, 0, -9)); P.a.play('Idle_Combat');
  await E.wait(3);
  C.shot({ from: V3(2.4, 0.9, -1.6), to: V3(2.0, 0.8, -2.3), look: V3(0, 4.4, -9), dur: 7, fov: 40, ease: t => t, hold: true, hand: 1 });
  await say('THE TOLLKEEPER', 'KNIGHT OF THE BELL.', { dur: 2.6 });
  await say('THE TOLLKEEPER', 'YOU HOLD WHAT IS OWED. EVERY SOUL IN ASHVALE WAITS AT MY DOOR, AND THE DOOR WILL NOT OPEN.', { dur: 5 });
  await say('THE TOLLKEEPER', 'GIVE ME THE HOUR.', { dur: 2.6 });
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'Not like this. Not taken.', { dur: 2.6 });
  // ---------- boss ----------
  AU.setMood('boss'); G.walkOnly = false;
  let boss;
  const mk = () => {
    if (!tk.gone && tk.alive && !boss) boss = tk; else boss = new Enemy('toll', 0, -9, { yaw: 0 });
    boss.hover = 1.2; boss.state = 'idle'; G.boss = boss; C.boss('THE TOLLKEEPER', 1);
    boss.phaseHooks = [
      { at: 0.65, fn: (e) => { AU.bell(0.7, 61); C.toast('The Tollkeeper calls the waiting dead.', 3); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + 0.4; new Enemy(i % 2 ? 'minion' : 'rogue', Math.sin(a) * 8, Math.cos(a) * 8, { rise: 'Spawn_Ground_Skeletons' }); } } },
      { at: 0.38, fn: (e) => { tollStop(e); } },
      { at: 0.03, fn: (e) => { e.invuln = true; e.state = 'script'; G.tollDone = true; } },
    ];
  };
  // teleport behaviour
  let tpT = 6;
  const tp = E.add((dt) => {
    if (!boss || !boss.alive || boss.state !== 'idle' || E.stillOn || G.tollStopping) return; tpT -= dt;
    if (tpT <= 0) { tpT = rand(6, 9); sparks(boss.a.pos.clone().add(V3(0, 2, 0)), 0xffb060, 40, 6, 5, 0); AU.orb(); const a = rand(0, 6.28); boss.a.pos.set(Math.sin(a) * 8, 0, Math.cos(a) * 8); sparks(boss.a.pos.clone().add(V3(0, 2, 0)), 0xffb060, 40, 6, 5, 0); }
  });
  async function tollStop(e) {
    G.tollStopping = true; e.state = 'script'; e.a.play('Spellcast_Long', { loop: true });
    AU.bell(1, 49); E.grade.uniforms.uTint.value.set(0xff8a80); E.grade.uniforms.uSat.value = 0.3; AU.muffle(true);
    G.pSlow = 0.22; E.shake = 0.4;
    C.toast('The Tollkeeper turns the Hour against you.', 3);
    P.hour = 100;
    let broke = false, t = 0;
    C.prompt('<kbd>E</kbd> BREAK THE HOUR', true);
    while (!broke) {
      t = 0;
      await E.until(() => { t += E.rdt; if (E.wasPressed('e')) broke = true; return broke || t > 4.5; });
      if (!broke) { ring(e.a.pos, 0xff4020, 14, 0.8); AU.boom(1); G.player.hurt(28, e.a.pos, { red: true }); if (G.dead) break; }
    }
    C.prompt(null);
    G.pSlow = 1; E.grade.uniforms.uTint.value.set(0xffffff); E.grade.uniforms.uSat.value = 0.95; AU.muffle(false);
    G.tollStopping = false;
    if (G.dead) return;
    e.state = 'idle';
    P.hour = 100; P.startStill(7);
    C.toast('Strike while it is held!', 3);
  }
  mk();
  G.tollDone = false;
  await fight(async (ctx) => { await ctx.until(() => G.tollDone); }, { onRetry: () => { boss = null; G.pSlow = 1; G.tollStopping = false; E.grade.uniforms.uTint.value.set(0xffffff); E.grade.uniforms.uSat.value = 0.95; AU.muffle(false); mk(); G.player.setPos(0, 8, Math.PI); } });
  E.remove(tp);
  C.boss(null); G.boss = null;
  if (E.stillOn) P.endStill();
  for (const e of G.enemies) if (e !== boss) e.dispose();
  // ---------- the choice ----------
  cine(true); AU.setMood('none');
  boss.hover = 0; boss.a.pos.set(6, G.world.h(6, -3), -3); G.player.setPos(2.2, 0.6);
  boss.a.play('Sit_Floor_Down', { loop: false, force: true });
  boss.a.lookAtNow(P.pos); P.a.lookAtNow(boss.a.pos);
  C.shot({ from: V3(2.5, 1.0, 1.9), to: V3(2.9, 0.9, 1.2), look: V3(6, 3.0, -3), dur: 6, fov: 40, ease: t => t, hold: true });
  await E.wait(1.5);
  await say('THE TOLLKEEPER', 'THEN IT IS NOT MINE TO TAKE.', { dur: 3 });
  await say('THE TOLLKEEPER', 'IT IS YOURS TO GIVE. CHOOSE, KNIGHT.', { dur: 3.4 });
  placePlayer(0, 0.6, Math.PI);
  P.a.lookAtNow(V3(0, 0, -2.5));
  C.shot({ from: V3(-3.2, 2.4, 3.4), to: V3(-2.5, 2.2, 2.6), look: V3(0, 1.3, -2.3), dur: 8, fov: 34, ease: t => t });
  AU.setMood('theme');
  if (G.flags.forgave) { const iso = npc('Rogue_Hooded', 5, 7, { yaw: -2.5 }); }
  if (G.flags.spareGorm) { const gm = npc('Barbarian', -5, 8, { yaw: 2.6, show: ['2H_Axe', 'Barbarian_Hat'], scale: 1.18 }); }
  await think('Ring the bell, and she goes where every hour goes.', { dur: 3.6 });
  await think('Hold it, and she stays. And so does all of this. Forever.', { dur: 3.6 });
  const canTrade = G.flags.spareGorm && (G.flags.trust || 0) >= 2;
  if (canTrade) await think('Or... the shard. "Somebody\'s hour." It doesn\'t have to be hers.', { dur: 3.8 });
  const opts = ['Ring the bell. Let her go.', 'Hold the Hour. Forever.'];
  if (canTrade) opts.push('Give her my hour.');
  const pick = await C.choice('The Still Hour', opts, 0);
  if (pick === 0) await endingDawn(T);
  else if (pick === 1) await endingHollow(T);
  else await endingFather(T);
}

// ---------- endings ----------
async function ringBell(T, n = 1) {
  for (let i = 0; i < n; i++) {
    AU.bell(1, 98); E.shake = 0.3;
    const t0 = E.time; await new Promise(res => { const f = E.add(() => { const k = (E.time - t0); T.bell.rotation.x = Math.sin(k * 3) * 0.35 * Math.exp(-k * 0.6); if (k > 2.4) { E.remove(f); res(); } }); });
  }
}
function dawn(T, dur = 10) {
  const w = T.w, sk = w.skyMat.uniforms; const d0 = w.sunDir.clone();
  const c = { top: sk.top.value.clone(), mid: sk.mid.value.clone(), hor: sk.hor.value.clone() };
  let t = 0;
  return new Promise(res => {
    const f = E.add((dt) => {
      t += dt; const k = Math.min(1, t / dur);
      // set, then rise
      const ang = k < 0.4 ? -k / 0.4 * 0.12 : -0.12 + (k - 0.4) / 0.6 * 0.42;
      w.sunDir.set(0, Math.sin(ang) + 0.02, -1).normalize();
      const night = k < 0.4 ? k / 0.4 : Math.max(0, 1 - (k - 0.4) / 0.3);
      const day = Math.max(0, (k - 0.55) / 0.45);
      sk.top.value.copy(c.top).lerp(new THREE.Color(0x05040a), night).lerp(new THREE.Color(0x4a78b0), day);
      sk.mid.value.copy(c.mid).lerp(new THREE.Color(0x0a0814), night).lerp(new THREE.Color(0xa8c0d8), day);
      sk.hor.value.copy(c.hor).lerp(new THREE.Color(0x1a0c10), night).lerp(new THREE.Color(0xffe0b0), day);
      w.sun.intensity = 3 * (1 - night) + day * 1.5; w.hemi.intensity = 1.5 * (1 - night * 0.7) + day;
      E.scene.fog.color.copy(sk.hor.value).multiplyScalar(0.6); E.scene.background = E.scene.fog.color;
      w.sun.color.set(0xff9a50).lerp(new THREE.Color(0xfff0d8), day);
      if (k >= 1) { E.remove(f); res(); }
    });
  });
}
async function endingDawn(T) {
  const P = G.player;
  G.flags.ending = 'dawn';
  P.a.play('Interact', { loop: false, force: true });
  C.shot({ from: V3(4, 3, 4), to: V3(3, 4, 2), look: V3(0, 5, -7), dur: 4, fov: 40 });
  await E.wait(1);
  await ringBell(T, 1);
  // time resumes
  E.flash(1); AU.boom(0.6);
  T.sphere.visible = false; T.glow.visible = false; drop(T.ck);
  T.el.update = function (dt) { this.mixer.update(dt); };
  for (const m of T.el.mats) m.emissive.setRGB(0, 0, 0);
  placePlayer(-0.3, -2.5, 0.3); P.a.play('Sit_Floor_Idle'); P.state = 'script';
  AU.setMood('sad');
  C.shot({ from: V3(1.8, 1.2, -0.2), to: V3(1.5, 1.1, -0.6), look: V3(0.3, 0.6, -2.1), dur: 14, fov: 30, ease: t => t });
  await E.wait(2);
  await say('ELIN', 'Papa...? You came home.', { dur: 3 });
  await say('CAEL', 'I promised, didn\'t I? Every hour.', { dur: 3 });
  await say('ELIN', 'Is it dark yet?', { dur: 2.4 });
  await say('CAEL', 'Almost. Count with me.', { dur: 2.6 });
  ringBell(T, 1); await say('ELIN', 'One...', { dur: 2.4 });
  ringBell(T, 1); await say('ELIN', 'Two...', { dur: 2.4 });
  ringBell(T, 1); await say('CAEL', 'Three.', { dur: 3 });
  await E.wait(1.5);
  await say('CAEL', 'Sleep now, little bell.', { dur: 3 });
  // the world moves
  C.shot({ from: V3(0, 3, 10), to: V3(0, 8, 26), lf: V3(0, 1, -2), lt: V3(0, 4, -120), dur: 14, fov: 50 });
  AU.setMood('theme');
  await dawn(T, 14);
  await credits('dawn');
}
async function endingHollow(T) {
  const P = G.player;
  G.flags.ending = 'hollow';
  P.a.play('Sit_Floor_Down', { loop: false, force: true });
  AU.setMood('none'); AU.bell(0.5, 49);
  C.close(P.a, { fov: 30, h: 1.3, dolly: 0.3 });
  await say('CAEL', 'No. Not her. Not ever.', { dur: 3 });
  E.stillOn = true; AU.stillEnter(); E.flash(1);
  await E.waitReal(1.5);
  E.grade.uniforms.uTint.value.set(0xb0a0c0); E.grade.uniforms.uSat.value = 0.4;
  C.shot({ from: V3(2, 1.4, 2), to: V3(4, 6, 10), look: V3(0, 1, -2.5), dur: 12, fov: 40, real: true });
  AU.muffle(true);
  await E.waitReal(3);
  await think('Let the sun hang where it is. Let the world wait.', { dur: 3.6 });
  await think('I have all the time there is.', { dur: 3 });
  for (const m of P.a.mats) m.emissive.set(0x4040a0).multiplyScalar(0.3);
  await E.waitReal(4);
  AU.muffle(false); E.stillOn = false;
  await credits('hollow');
}
async function endingFather(T) {
  const P = G.player;
  G.flags.ending = 'father';
  AU.setMood('sad');
  C.close(P.a, { fov: 30, dolly: 0.2 });
  await say('CAEL', 'Gorm was right. The Hour has to be paid for.', { dur: 3.2 });
  await say('CAEL', 'But nobody said it had to be hers.', { dur: 3 });
  P.a.play('Interact', { loop: false, force: true });
  E.flash(0.6); ring(V3(0, 0.2, -2.5), 0xffd890, 6, 1.2); AU.bell(0.6, 196);
  sparks(V3(0, 1.6, -2.5), 0xffe0a0, 80, 5, 5, 0, 2);
  await E.wait(1);
  // the moment passes into him
  T.sphere.visible = false; T.glow.visible = false; drop(T.ck);
  for (const m of P.a.mats) m.emissive.set(0xffd890).multiplyScalar(0.5);
  T.el.update = function (dt) { this.mixer.update(dt); };
  for (const m of T.el.mats) m.emissive.setRGB(0, 0, 0);
  placePlayer(-0.3, -2.5, 0.3); P.a.play('Sit_Floor_Idle'); P.state = 'script';
  await ringBell(T, 1);
  C.shot({ from: V3(1.8, 1.2, -0.2), to: V3(1.5, 1.1, -0.6), lf: V3(0.3, 0.6, -2.1), lt: V3(0.5, 1.05, -1.9), dur: 10, fov: 30, ease: t => t });
  T.el.play('Lie_StandUp', { loop: false, force: true, speed: 0.6 });
  await E.wait(2.5);
  await say('ELIN', 'Papa? I\'m... I\'m not tired anymore.', { dur: 3 });
  T.el.play('Idle');
  await say('CAEL', 'I know, little bell. I know.', { dur: 3 });
  await say('ELIN', 'Papa, you\'re glowing. Like the sun.', { dur: 3 });
  await say('CAEL', 'Listen to me. Every hour, the bell rings. Every single one.', { dur: 3.5 });
  await say('CAEL', 'Count them for me.', { dur: 3 });
  if (G.flags.forgave) { C.close(T.el, { fov: 34, side: -0.8 }); await say('ISOLDE', 'I\'ve got her, Cael. I\'ve got her.', { dur: 3 }); }
  if (G.flags.spareGorm) { await say('GORM', 'Go on, brother. We\'ll ring them all.', { dur: 3 }); }
  // ash in the wind
  let t = 0; const f = E.add((dt) => { t += dt; P.a.setOpacity(Math.max(0, 1 - t / 5)); if (Math.random() < 0.6) sparks(P.a.pos.clone().add(V3(rand(-.5, .5), rand(0.3, 2), rand(-.5, .5))), 0xffd8a0, 2, 1.5, 3, -1.5, 2); });
  C.shot({ from: V3(1.8, 1.4, 0), to: V3(4, 4, 6), look: V3(-0.3, 1, -2.5), dur: 8, fov: 38 });
  AU.setMood('theme');
  await dawn(T, 12);
  E.remove(f);
  await credits('father');
}

async function credits(which) {
  const F = G.flags;
  const title = { dawn: 'DAWN', hollow: 'THE HOLLOW KING', father: 'THE FATHER\'S HOUR' }[which];
  const lines = [];
  if (which === 'dawn') {
    lines.push('The bell of Vael rang through the night, and in the morning the sun rose for the first time in forty days.');
    lines.push('Across Ashvale the dead lay down, and stayed down, and were buried by people who wept and were glad.');
    lines.push('Cael carried his daughter down the tower himself. He buried her in the wheat field, where she used to count the bells.');
  } else if (which === 'hollow') {
    lines.push('The bell of Vael never rang again.');
    lines.push('The sun sank no further, and rose no higher. The dead walked the roads, and in time the living joined them.');
    lines.push('They say a knight still sits at the top of the tower, beside a girl who is always about to fall. They call him the Hollow King.');
    lines.push('He is waiting for an hour that will never come. He has never been happier, or more alone.');
  } else {
    lines.push('The bell of Vael rang, and the sun rose, and a knight became a handful of golden ash on the morning wind.');
    lines.push('Elin grew up. She learned the bells. When she was old enough, she climbed the tower every hour and rang them herself.');
    lines.push('She never missed one. Not a single one.');
  }
  lines.push('—');
  lines.push(F.spareRook ? 'Rook, the Bellwright you spared, went home to Hollowmere and spent the rest of his life relighting its lanterns.' : 'Hollowmere remembered the knight who passed judgment at its well. They did not speak of him kindly, or often.');
  if (which !== 'hollow') lines.push(F.spareGorm ? 'Gorm hung up his axe and became the bellwarden of Vael. He taught a girl to whistle, for the second time.' : 'Gorm was buried beneath the tower he swore to guard. His bell was the first one rung at dawn.');
  else lines.push(F.spareGorm ? 'Gorm kept a vigil at the foot of the tower for the rest of his life, waiting for his brother to come down.' : 'Gorm lies at the foot of the tower. He does not rest.');
  lines.push(F.forgave ? 'Isolde stayed. Some say she was the one who taught the new Bellwrights that every hour deserves to be heard.' : 'Isolde rode south and was not seen in Ashvale again. Some debts cannot be paid in coin.');
  const roll = document.querySelector('#end .roll');
  roll.innerHTML = `<h2>${title}</h2><p class="sm">An ending of The Still Hour</p>` + lines.map(l => `<p>${l}</p>`).join('') +
    `<h3>THE STILL HOUR</h3><p>A story about the moments we cannot let go of.</p>
     <h3>CHARACTERS & WORLD</h3><p class="sm">KayKit Adventurers, Skeletons, Dungeon, Halloween Bits and Medieval Hexagon packs by Kay Lousberg (CC0)</p>
     <h3>ENGINE</h3><p class="sm">three.js · horse model from the three.js examples</p>
     <h3>MUSIC & SOUND</h3><p class="sm">Synthesized live in your browser</p>
     <h3>&nbsp;</h3><p>Thank you for playing.</p><p class="sm">There are three endings.</p>`;
  roll.style.animationDuration = (30 + lines.length * 4) + 's';
  await C.fade(1, 3);
  C.letterbox(false); C.hud(false);
  document.getElementById('end').classList.add('on');
  try { localStorage.removeItem('stillhour'); } catch (e) { }
  await new Promise(() => { });
}
