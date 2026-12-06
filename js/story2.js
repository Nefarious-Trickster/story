import { THREE, E, V3, C, AU, G, rand, clamp, sparks, ring, setWorld, npc, ally, drop, walkTo, turnTo, cine, placePlayer, goal, interact, talk, marker, makeBell, orb, pose, ghost, horse, Actor } from './sx.js';
import { fight, Enemy, snapCam } from './combat.js';

const say = (w, t, o) => C.say(w, t, o);
const think = (t, o = {}) => C.say('', t, { thought: true, ...o });
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ====================== CHAPTER II: THE ROAD OF BELLS ======================
export async function CH2() {
  await ride();
  await camp();
  await bridge();
}

const roadX = z => Math.sin(z * 0.012) * 14 + Math.sin(z * 0.031) * 4;
async function ride() {
  const w = setWorld({
    seed: 21, amp: 4.5,
    sky: { top: 0x1a1224, mid: 0x5e2a2a, hor: 0xf07838, sunC: 0xffa050, sunDir: V3(0.25, 0.05, -1), sunSize: 15 },
    fog: { color: 0x4a3030, density: 0.019 },
    hemi: { sky: 0x6a5878, ground: 0x2a1a12, int: 0.8 }, sun: { color: 0xff9048, int: 2.6 },
    groundCfg: { c1: 0x3a3026, c2: 0x5a4834, c3: 0x221c18, size: 300, seg: 150, x: 0, z: -420 },
    heightFn: (x, z, y) => { const d = Math.abs(x - roadX(z)); const k = sstep(5, 15, d); return y * k + (y * 0.15) * (1 - k); },
    ash: 1200,
  });
  // the ground only covers z -570..-270; add a second slab
  const w2ground = () => { const g = w.ground; const m2 = g.clone(); m2.position.z = 300; w.addObj(m2); const m3 = g.clone(); m3.position.z = -300; w.addObj(m3); };
  w2ground();
  // road strip
  for (let z = 30; z > -880; z -= 4) {
    const t = w.add('path_A', roadX(z), z, { rot: Math.atan2(roadX(z - 1) - roadX(z), -1), scale: rand(1.1, 1.4), y: -0.02, shadow: false });
  }
  // bell posts & dead trees
  for (let z = 10; z > -880; z -= 26) {
    for (const s of [-1, 1]) { const x = roadX(z) + s * 7; w.add(Math.random() < .3 ? 'post_skull' : 'post_lantern', x, z, { rot: s > 0 ? -Math.PI / 2 : Math.PI / 2 }); if (Math.random() < 0.6) orb(x - s * 1.1, w.h(x, z) + 2.85, z, 0xffb060, 1.6); }
  }
  for (let i = 0; i < 260; i++) {
    const z = rand(-880, 30); const s = Math.random() < .5 ? -1 : 1; const x = roadX(z) + s * rand(10, 60);
    w.add(['tree_dead_large', 'tree_dead_medium', 'tree_dead_small', 'tree_dead_large_decorated', 'tree_pine_orange_large'][i % 5], x, z, { rot: rand(0, 6), scale: rand(1.6, 3), shadow: Math.abs(x - roadX(z)) < 25, tint: i % 5 === 4 ? 0x6a5a4a : 0xffffff });
  }
  for (let i = 0; i < 40; i++) { const z = rand(-880, 30); const s = Math.random() < .5 ? -1 : 1; w.add(['gravestone', 'grave_A', 'fence_broken', 'crypt'][i % 4], roadX(z) + s * rand(9, 18), z, { rot: rand(0, 6) }); }
  // dead by the roadside that wake as we pass
  const watchers = [];
  for (let i = 0; i < 14; i++) { const z = -60 - i * 38; const s = i % 2 ? 1 : -1; const a = npc('Skeleton_Minion', roadX(z) + s * rand(6.5, 9), z, { yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2, anim: 'Skeletons_Inactive_Floor_Pose' }); watchers.push({ a, z, woke: false }); }
  // obstacles
  const obs = [];
  for (let i = 0; i < 9; i++) {
    const z = -110 - i * 44 - rand(0, 10); const lat = (i % 3 - 1) * 2.6 + rand(-.5, .5);
    const o = w.add(i % 2 ? 'tree_dead_large' : 'rubble_half', roadX(z) + lat, z, { rot: Math.PI / 2 + rand(-.2, .2), rz: i % 2 ? Math.PI / 2 - 0.1 : 0, scale: i % 2 ? 1.4 : 0.6, y: i % 2 ? 0.6 : 0 });
    obs.push({ z, lat, w: 2.4, hit: false });
  }
  const P = G.player; G.stillAllowed = true;
  const hc = horse(roadX(0), 0, Math.PI); hc.g.scale.setScalar(1.25);
  const hi = horse(roadX(0) + 3, 2, Math.PI); hi.g.scale.setScalar(1.2); hi.g.traverse(o => { if (o.isMesh) o.material.color.multiplyScalar(1.6); });
  const iso = npc('Rogue_Hooded', 0, 0, { anim: 'Sit_Chair_Pose', show: ['Knife'] });
  P.state = 'script'; P.a.play('Sit_Chair_Pose');
  let hz = 0, lat = 0, sp = 0, target = 12, ilat = 3.2, ride = true, jumpT = -1, stumble = 0;
  const camP = V3(), camL = V3();
  const step = (dt, rdt) => {
    if (!ride) return;
    const k = jumpT >= 0 ? rdt : dt;
    sp += (target * (stumble > 0 ? 0.35 : 1) - sp) * Math.min(1, k * 1.5); stumble -= k;
    const prev = hz; hz -= sp * k;
    if (G.control) { const kk = E.input.keys; if (kk.a) lat -= 5 * k; if (kk.d) lat += 5 * k; lat = clamp(lat, -4.2, 4.2); }
    const x = roadX(hz) + lat, yaw = Math.atan2(roadX(hz - 1) - roadX(hz), -1);
    let y = w.h(x, hz);
    if (jumpT >= 0) { jumpT += rdt / 2.2; y += Math.sin(Math.min(1, jumpT) * Math.PI) * 3.4; if (jumpT >= 1) jumpT = -1; }
    hc.g.position.set(x, y, hz); hc.g.rotation.y = yaw; hc.speed = sp / 12 * (jumpT >= 0 ? 0.25 : 1);
    if (jumpT >= 0) hc.mixer.update(rdt * 0.25);
    P.a.pos.set(x, y + 1.05, hz).addScaledVector(V3(Math.sin(yaw), 0, Math.cos(yaw)), -0.15); P.a.setYaw(yaw);
    const iz = hz + 3 + Math.sin(E.time * 0.3) * 1.5, ix = roadX(iz) + ilat;
    hi.g.position.set(ix, w.h(ix, iz), iz); hi.g.rotation.y = yaw; hi.speed = hc.speed;
    iso.pos.set(ix, w.h(ix, iz) + 1.0, iz).addScaledVector(V3(Math.sin(yaw), 0, Math.cos(yaw)), -0.15); iso.setYaw(yaw);
    G.world.shadowFocus.set(x, y, hz);
    // hoofbeats
    if (Math.floor(E.time * sp / 3.2) !== Math.floor((E.time - k) * sp / 3.2) && jumpT < 0) AU.hoof();
    // obstacles
    for (const o of obs) if (!o.hit && prev > o.z && hz <= o.z) { o.hit = true; if (Math.abs(lat - o.lat) < o.w) { stumble = 1.1; E.shake = 0.7; AU.boom(0.5); E.hurtFx(0.5); sparks(P.a.pos, 0x6a5a4a, 30, 4); C.toast(['Isolde: Watch the road!', 'Isolde: Eyes open, knight!', 'Isolde: You ride like you fight. Badly.'][(Math.random() * 3) | 0], 2.5); } }
    for (const wa of watchers) if (!wa.woke && hz - wa.z < 30) { wa.woke = true; wa.a.play('Skeletons_Awaken_Floor', { loop: false }); setTimeout(() => wa.a.play('Idle_Combat'), 2500); }
    for (const wa of watchers) if (wa.woke) wa.a.face(P.a.pos, 4, dt);
    // camera
    const back = V3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = V3(Math.cos(yaw), 0, -Math.sin(yaw));
    const side = Math.sin(E.time * 0.11) > 0.6;
    const want = side ? P.a.pos.clone().addScaledVector(right, -4.2).addScaledVector(back, -2.2).add(V3(0, 0.3, 0)) : P.a.pos.clone().addScaledVector(back, 7).addScaledVector(right, 1.6).add(V3(0, 2.4, 0));
    camP.lerp(want, Math.min(1, rdt * 2.5)); if (camP.distanceTo(want) > 30) camP.copy(want);
    camL.lerp(P.a.pos.clone().addScaledVector(back, side ? 0 : -9).add(V3(0, 0.8, 0)), Math.min(1, rdt * 4));
    if (E.camMode === 'cine' && !C._busy) { E.camera.position.copy(camP); camP.y = Math.max(camP.y, w.h(camP.x, camP.z) + 0.6); E.camera.lookAt(camL); }
  };
  const up = E.add(step);
  // ---------- go ----------
  E.camMode = 'cine'; C.letterbox(true); C.hud(false); G.control = true; C.stop();
  camP.set(roadX(0) + 6, 3, 12); camL.set(0, 1, -10);
  C.fade(0, 2);
  AU.setMood('ride'); AU.wind(0.12);
  await C.card('CHAPTER II', 'THE ROAD OF BELLS', 'Three days\' ride to the Abbey of Hours. The bells along the road have not rung in forty.', 4.5);
  C.prompt('<kbd>A</kbd> <kbd>D</kbd> steer', false); setTimeout(() => C.prompt(null), 5000);
  await talk([
    ['ISOLDE', 'So. The Abbey of Hours. Ever been?'],
    ['CAEL', 'If I have, I don\'t remember it.'],
    ['ISOLDE', 'Monks who\'ve counted every hour since Vael was founded. Rang the great bell for each one. Ten thousand years of bells.'],
    ['ISOLDE', 'Then one evening: nothing. No bell. No next hour.'],
    ['CAEL', 'The man in Hollowmere. He knew my face.'],
    ['ISOLDE', 'Lots of men know lots of faces.'],
    ['CAEL', 'He said you ride for someone.'],
    ['ISOLDE', 'Everyone rides for someone, Cael. You ride for the first person who told you your name.'],
    ['CAEL', 'That\'s not an answer.'],
    ['ISOLDE', 'No. It isn\'t.'],
    async () => { await E.wait(3); },
    ['ISOLDE', 'See them? By the road. They sit up when we pass. Like they\'re waiting for something.'],
    ['CAEL', 'For what?'],
    ['ISOLDE', 'For the hour to end, I suppose. Same as the rest of us.'],
  ]);
  await E.wait(3);
  // ---------- the wall of the dead ----------
  let pressed = false;
  for (let attempt = 0; attempt < 6 && !pressed; attempt++) {
    const wz = hz - 80; const wall = [];
    for (let i = 0; i < 9; i++) { const x = roadX(wz) + (i - 4) * 1.6; const a = npc(i % 3 ? 'Skeleton_Minion' : 'Skeleton_Warrior', x + rand(-.3, .3), wz + rand(-1, 1), { yaw: 0, anim: 'Skeletons_Inactive_Floor_Pose' }); wall.push(a); }
    await E.until(() => hz < wz + 50);
    for (const a of wall) { a.play('Skeletons_Awaken_Floor', { loop: false }); setTimeout(() => a.alive && a.play('Taunt_Longer'), 2400); }
    AU.setMood('boss'); AU.bell(0.6, 65);
    say('ISOLDE', 'The road! They\'re blocking the road!', { dur: 2.4 });
    await E.until(() => hz < wz + 24);
    if (attempt === 0) E.slowmo(0.35, 2.5);
    C.prompt('<kbd>E</kbd> STOP THE HOUR', true);
    const t0 = E.time;
    await E.until(() => { if (E.wasPressed('e')) pressed = true; return pressed || hz < wz + 8; });
    C.prompt(null);
    if (pressed) {
      E.stillOn = true; AU.stillEnter(); E.flash(0.6); E.slowmo(1, 0); ring(P.a.pos, 0xffd890, 20, 1.2);
      target = 5; sp = 5; jumpT = 0; G.control = false;
      C._busy = true;
      const c0 = P.a.pos.clone();
      C.orbit(() => P.a.pos, 7, 1.2, -1.3, 0.6, 2.4, { fov: 42, lookOff: V3(0, 0.6, 0) });
      await E.waitReal(1.1);
      think('Not one more step closer.', { dur: 1.6 });
      await E.until(() => jumpT < 0);
      C.stop(); C._busy = false;
      E.stillOn = false; AU.stillExit(); E.flash(0.6); E.shake = 0.8; ring(P.a.pos, 0xffc070, 22, 0.8);
      for (const a of wall) { sparks(a.pos.clone().add(V3(0, 1, 0)), 0xd8ccb4, 20, 6); a.play('Death_C_Skeletons', { loop: false, force: true }); }
      target = 13; G.control = true;
      E.slowmo(0.3, 1);
      await E.wait(1.5);
      say('ISOLDE', 'What in the nine hells was THAT?', { dur: 2.2 });
      await E.wait(2.5);
      await say('CAEL', 'I don\'t know. It happens when I need it to.');
      await say('ISOLDE', '...Remind me never to stand between you and something you need.');
    } else {
      // crash
      stumble = 2; E.shake = 1.2; AU.boom(1); E.hurtFx(1); E.flash(0.3);
      await C.fade(1, 0.8);
      for (const a of wall) drop(a);
      hz += 70; sp = 12; lat = 0;
      await C.fade(0, 0.8);
      C.toast('Press E when the prompt appears to stop time.', 4);
    }
  }
  AU.setMood('ride');
  await E.wait(5);
  await C.fade(1, 2.5);
  ride = false; E.remove(up); C.prompt(null); P.state = 'free';
}

async function camp() {
  const w = setWorld({
    seed: 31, amp: 3, bump: 0.6,
    sky: { top: 0x0a0814, mid: 0x2a1424, hor: 0x8a3020, sunC: 0xc04020, sunDir: V3(-0.8, 0.01, -1), sunSize: 12, stars: 1.2 },
    fog: { color: 0x1a1216, density: 0.03 },
    hemi: { sky: 0x3a3050, ground: 0x140c0a, int: 0.45 }, sun: { color: 0xc04a28, int: 0.9 },
    flat: [{ x: 0, z: 0, r: 10 }], bounds: { x: 0, z: 0, r: 12 }, ash: 300, ashColor: 0xff9040, ashMode: 'ember',
    grade: { sat: 0.9, contrast: 1.12 }, exposure: 1.0,
  });
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, r = rand(9, 13); w.add(['rock_single_C', 'rock_single_E', 'rock_single_D'][i % 3], Math.sin(a) * r, Math.cos(a) * r, { scale: rand(14, 24), rot: rand(0, 6) }); }
  for (let i = 0; i < 8; i++) { const a = rand(0, 6.28), r = rand(14, 24); w.add('tree_dead_large', Math.sin(a) * r, Math.cos(a) * r, { scale: rand(2, 3), rot: rand(0, 6) }); }
  const fire = w.fire(0, 0, 0.9, { int: 22 });
  w.add('rock_single_A', 0, 0, { scale: 6, shadow: false });
  const P = G.player;
  placePlayer(-1.7, 0.9, 0); P.a.lookAtNow(V3(0, 0, 0)); P.a.play('Sit_Floor_Idle'); P.state = 'script';
  const iso = npc('Rogue_Hooded', 1.6, 1.1, { anim: 'Sit_Floor_Idle', show: ['Knife'] }); iso.lookAtNow(V3(0, 0, 0));
  cine(true); P.state = 'script';
  AU.setMood('camp'); AU.wind(0.04);
  C.shot({ from: V3(6, 4, 9), to: V3(4, 2.2, 6), look: V3(0, 0.8, 0.5), dur: 7, fov: 40 });
  C.fade(0, 2.5);
  await E.wait(5);
  C.close(iso, { fov: 32, h: 1.3, side: 0.4, dist: 2.4, dolly: 0.2 });
  await say('ISOLDE', 'You talk in your sleep, you know.');
  C.close(P.a, { fov: 32, h: 1.3, side: -0.4, dist: 2.4 });
  await say('CAEL', 'What do I say?');
  C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.2, dolly: 0.2 });
  await say('ISOLDE', 'A name. Elin.');
  C.close(P.a, { fov: 28, h: 1.3, side: -0.4, dist: 2.2, dolly: 0.3 });
  await E.wait(1.2);
  await say('CAEL', '...I don\'t know anyone called Elin.');
  C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.2 });
  await say('ISOLDE', 'Your face says otherwise.');
  C.ots(P.a, iso, { side: 1, fov: 36, h: 1.6, lookH: 1.2 });
  let trust = G.flags.trust || 0;
  const c1 = await C.choice('Say to Isolde', ['"Who taught you to fight?"', '"Who are you really working for?"', 'Say nothing.'], 0);
  if (c1 === 0) {
    C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.3, dolly: 0.2 });
    await say('ISOLDE', 'My father. He was a Bellwright, back when Bellwrights rang bells instead of hunting men.');
    await say('ISOLDE', 'He used to say every hour deserves to be heard. Even the ugly ones.');
    await say('ISOLDE', 'The fever took him last winter. Before all this.');
    trust++;
  } else if (c1 === 1) {
    C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.3 });
    await E.wait(0.8);
    await say('ISOLDE', '...Someone who wants the sun to move again. Is that so terrible?');
    C.close(P.a, { fov: 30, h: 1.3, side: -0.4, dist: 2.3 });
    await say('CAEL', 'Depends what it costs.');
    C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.3 });
    await say('ISOLDE', 'Everything costs, knight.');
    G.flags.pressedIsolde = true;
  } else {
    await E.wait(1.5);
    C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.3 });
    await say('ISOLDE', 'Fine. Brood. You\'re good at it.');
  }
  C.shot({ from: V3(0.2, 1.1, 4.2), to: V3(0.1, 1.0, 3.6), look: V3(0, 0.8, 0), dur: 6, fov: 38, ease: t => t });
  await E.wait(1.5);
  await say('ISOLDE', 'Can I ask you something?');
  await say('ISOLDE', 'If you could stop one moment. Hold it forever. Never let it end.');
  C.close(iso, { fov: 28, h: 1.3, side: 0.5, dist: 2.1, dolly: 0.3 });
  await say('ISOLDE', 'Would you?');
  C.close(P.a, { fov: 30, h: 1.3, side: -0.4, dist: 2.3 });
  const c2 = await C.choice('Answer', ['"Yes. If it were the right one."', '"No. Every moment has to end."', '"I think I already did."'], 0);
  C.close(iso, { fov: 30, h: 1.3, side: 0.5, dist: 2.3 });
  if (c2 === 0) { G.flags.stance = 'hold'; await E.wait(0.6); await say('ISOLDE', '...That\'s what scares me.'); }
  else if (c2 === 1) { G.flags.stance = 'pass'; trust++; await say('ISOLDE', 'Easy to say when you don\'t remember anything worth holding.'); await say('ISOLDE', 'But I\'d like to believe you.'); }
  else { G.flags.stance = 'know'; trust++; await E.wait(1.4); await say('ISOLDE', '...'); await say('ISOLDE', 'Get some sleep, Cael.'); }
  G.flags.trust = trust;
  // dream
  AU.setMood('none');
  await C.fade(1, 2);
  E.grade.uniforms.uMem.value = 1; E.flash(1);
  AU.bell(0.35, 220);
  C.fade(0, 0.6);
  P.a.play('Lie_Idle');
  C.cut(V3(0.4, 3.2, 3.2), V3(0, 0, 0), 50);
  await think('One... two...', { dur: 2.2 });
  await think('Papa, you\'re not counting. Count the bells with me!', { dur: 3 });
  await C.fade(1, 1.5);
  E.grade.uniforms.uMem.value = 0;
  drop(iso);
}

async function bridge() {
  const G0 = 6, G1 = -46;
  const w = setWorld({
    seed: 41, amp: 3,
    sky: { top: 0x161020, mid: 0x55282c, hor: 0xe8703a, sunC: 0xffa050, sunDir: V3(0.4, 0.06, -1), sunSize: 16 },
    fog: { color: 0x4a2e2c, density: 0.017 },
    hemi: { sky: 0x6a5878, ground: 0x2a1a12, int: 0.8 }, sun: { color: 0xff9048, int: 2.6 },
    heightFn: (x, z, y) => { const k = sstep(0, 5, Math.min(G0 - z, z - G1)); return y * (1 - k) + (-46 + y * 3) * k; },
    groundCfg: { low: -10, lowC: 0x0a0606 },
    flat: [{ x: 0, z: 14, r: 7, fall: 6 }, { x: 0, z: -54, r: 7, fall: 6 }],
    bounds: { fn: p => { if (p.z < G0 + 1 && p.z > G1 - 1) p.x = clamp(p.x, -1.7, 1.7); else { p.x = clamp(p.x, -16, 16); p.z = clamp(p.z, -70, 26); } } },
    ash: 1400, camFloor: 0.6,
  });
  const baseH = w.h.bind(w);
  w.h = (x, z) => (z < G0 + 1.2 && z > G1 - 1.2 && Math.abs(x) < 2.3) ? Math.max(0.05, baseH(x, z) > -1 ? baseH(x, z) : 0.05) : baseH(x, z);
  // deck tiles
  const tiles = [];
  for (let z = G0 + 1; z > G1 - 2; z -= 4) { const t = w.add('floor_wood_large_dark', 0, z, { noSnap: true, y: 0 }); t.scale.set(1.05, 1, 1); tiles.push({ m: t, z, fall: 0, vy: 0, rot: rand(-1, 1) }); }
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 });
  for (let z = G0; z >= G1; z -= 4) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.4), postMat); p.position.set(s * 2.05, 0.7, z); p.castShadow = true; w.addObj(p); }
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, G0 - G1 + 4), postMat); r.rotation.x = Math.PI / 2; r.position.set(s * 2.05, 1.25, (G0 + G1) / 2); w.addObj(r); }
  const bells = [];
  for (let z = G0 - 6; z > G1; z -= 12) {
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 5.2), postMat); p.position.set(s * 2.3, 2.6, z); p.castShadow = true; w.addObj(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 0.3), postMat); beam.position.set(0, 5.1, z); w.addObj(beam);
    const b = makeBell(0.36); b.position.set(0, 3.9, z); w.addObj(b); bells.push(b);
  }
  w.ups.push(() => { for (const b of bells) b.rotation.z = Math.sin(E.time * 0.9 + b.position.z) * 0.06 * (E.stillOn ? 0 : 1); });
  for (let i = 0; i < 30; i++) { const z = Math.random() < .5 ? rand(10, 30) : rand(-70, -50); const x = rand(-30, 30); if (Math.abs(x) < 5) continue; w.add(['tree_dead_large', 'rock_single_E', 'tree_dead_medium', 'gravestone'][i % 4], x, z, { scale: i % 4 === 1 ? rand(10, 18) : rand(1.5, 2.6), rot: rand(0, 6) }); }
  for (let i = 0; i < 12; i++) { w.add('mountain_B', rand(-120, 120), rand(-260, -160), { scale: rand(40, 70), rot: rand(0, 6), tint: 0x5a4a4a, shadow: false }); }
  const P = G.player; P.state = 'free';
  placePlayer(0, 13, Math.PI);
  const iso = ally('Rogue_Hooded', 1.2, 15, { show: ['Knife', 'Knife_Offhand'], yaw: Math.PI });
  iso.follow = true;
  // ---------- arrival ----------
  cine(true); AU.setMood('none'); AU.wind(0.16);
  C.shot({ from: V3(8, -6, -20), to: V3(6, 6, -10), lf: V3(0, -2, -20), lt: V3(0, 2, -20), dur: 8, fov: 46 });
  C.fade(0, 2);
  await E.wait(3);
  await say('ISOLDE', 'The Bridge of Bells. Abbey\'s on the other side.');
  C.shot({ from: V3(-3, 2.2, 16), to: V3(-2, 2.4, 17), look: V3(0, 1.5, -10), dur: 5, fov: 40 });
  await say('ISOLDE', 'They say the monks hung a bell for every soul that crossed. So the dead could find their way home.');
  await say('CAEL', 'Then the dead should be grateful we\'re crossing.');
  cine(false); G.walkOnly = true; snapCam();
  AU.setMood('tension');
  await goal(0, -8, 3, 'Cross the bridge');
  // ---------- the hollow sergeant ----------
  cine(true);
  const boss = new Enemy('sergeant', 0, -22, { dormant: 'Skeletons_Inactive_Floor_Pose', yaw: 0 });
  boss.a.pos.y = -3;
  iso.follow = false;
  C.shot({ from: V3(1.4, 1.2, -10), to: V3(1.2, 1.0, -11), look: V3(0, 2.5, -22), dur: 4, fov: 40 });
  AU.bell(0.9, 55); E.shake = 0.4;
  await E.wait(0.8);
  sparks(V3(0, 0.3, -22), 0x6a5a4a, 50, 5, 6, 6, 1.5);
  boss.state = 'spawn'; boss.hover = 0;
  boss.a.play('Spawn_Ground_Skeletons', { loop: false, force: true, speed: 0.8 });
  AU.roar(0.6);
  await E.wait(2.2);
  C.shot({ from: V3(-1.4, 0.4, -15.5), to: V3(-1.0, 0.6, -16.5), look: V3(0, 3.6, -22), dur: 3.5, fov: 34 });
  await E.wait(2);
  boss.state = 'idle';
  await say('ISOLDE', 'That one\'s been waiting a long time for someone to cross.', { dur: 2.6 });
  G.walkOnly = false;
  G.boss = boss; C.boss('THE HOLLOW SERGEANT', 1);
  AU.setMood('boss');
  boss.phaseHooks = [
    { at: 0.55, fn: (e) => { AU.roar(0.5); C.toast('The Sergeant calls the drowned dead.', 3); for (let i = 0; i < 3; i++) { const en = new Enemy('minion', rand(-1.4, 1.4), -14 - i * 3, { rise: 'Spawn_Ground_Skeletons' }); } } },
    { at: 0.28, fn: (e) => { e.atkSpeed = 1.25; e.cdMul = 0.6; e.a.flash(0xff3020, 1.5); AU.roar(0.7); } },
  ];
  iso.fights = true;
  await fight(async (ctx) => {
    if (!boss.alive || boss.gone) { /* retry: respawn */ }
    await ctx.cleared();
  }, {
    onRetry: () => {
      const b2 = new Enemy('sergeant', 0, -22, { yaw: 0 }); b2.phaseHooks = boss.phaseHooks.map(h => ({ ...h, done: false }));
      G.boss = b2; C.boss('THE HOLLOW SERGEANT', 1); G.player.setPos(0, -9, Math.PI);
    }
  });
  iso.fights = false; C.boss(null); G.boss = null;
  AU.setMood('none');
  await E.wait(2);
  // ---------- Gorm ----------
  cine(true);
  placePlayer(0, -24, Math.PI); iso.a.pos.set(1.7, 0, -25); iso.state = 'script'; iso.a.lookAtNow(V3(0, 0, 20));
  P.a.lookAtNow(V3(0, 0, 20));
  const gorm = npc('Barbarian', 0, 15, { yaw: Math.PI, show: ['2H_Axe', 'Barbarian_Hat'], scale: 1.18 });
  const men = [];
  for (let i = 0; i < 6; i++) men.push(npc('Knight', (i - 2.5) * 2.4, 18 + (i % 2) * 1.5, { yaw: Math.PI, show: ['1H_Sword', 'Rectangle_Shield', 'Knight_Helmet'], tint: 0x9a4a3e }));
  const ban = w.add('banner_patternA_red', -3.5, 17.5, { rot: Math.PI, scale: 1.2 });
  AU.taiko && AU.thud(0.9); await E.wait(0.4); AU.thud(0.9);
  C.shot({ from: V3(0, 1.2, -18), to: V3(0, 1.4, -17), look: V3(0, 2.5, 15), dur: 4, fov: 22 });
  await E.wait(1.2);
  C.close(gorm, { fov: 30, h: 2.0, dist: 3, side: 0.3, dolly: 0.3 });
  AU.setMood('tension');
  await say('???', 'CAEL!');
  await say('???', 'Forty days, brother! Forty days I\'ve rung bells over the dead with my own two hands!');
  C.ots(gorm, P.a, { side: -1, fov: 24, dist: 3, h: 2.6 });
  await say('CAEL', 'Who are you?');
  C.close(gorm, { fov: 28, h: 2.0, dist: 3, side: -0.3 });
  await E.wait(0.6);
  await say('???', 'Who am I.', { dur: 2 });
  await say('GORM', 'You hear that, lads? He doesn\'t remember. He takes the sun out of the sky and he doesn\'t even remember.');
  await say('GORM', 'Give back the Hour, Cael, and I\'ll make it quick. For old times.');
  C.close(iso.a, { fov: 30, h: 1.95 });
  await say('ISOLDE', 'Gorm, wait — he doesn\'t know! He doesn\'t know what he—');
  C.close(gorm, { fov: 30, h: 2.0, dist: 3, side: 0.3 });
  await say('GORM', 'Then he dies not knowing. LOOSE!');
  // fire arrows
  AU.setMood('boss');
  for (let i = 0; i < 10; i++) { setTimeout(() => { AU.swing(false); }, i * 120); }
  C.shot({ from: V3(3, 3, -14), to: V3(2, 2.5, -20), look: V3(0, 0.5, -24), dur: 2.5, fov: 44 });
  await E.wait(1.2);
  const fires = [];
  for (let i = 0; i < 6; i++) { fires.push(w.fire(rand(-1.4, 1.4), -12 - i * 5, 0.7, { noSnap: true, y: 0.1, int: 8 })); AU.thud(0.3); await E.wait(0.12); }
  AU.boom(0.8); E.shake = 0.7;
  // isolde falls
  const tIso = tiles.find(t => Math.abs(t.z - -27) < 2.1);
  tIso.fall = 1;
  iso.a.play('Jump_Idle', { loop: true });
  let isoY = 0, isoV = 0, isoFall = true;
  const fallF = E.add((dt) => { if (!isoFall) return; const k = dt * (E.stillOn ? 0 : 1); isoV -= 14 * k; isoY += isoV * k; iso.a.pos.y = isoY; });
  C.shot({ from: V3(2.6, 1.2, -24), to: V3(2.4, 0.4, -25), look: V3(0.8, -0.5, -27), dur: 1.5, fov: 40 });
  await say('ISOLDE', 'CAEL—!', { dur: 0.7, keep: true });
  // QTE
  let saved = false;
  for (let tries = 0; tries < 5 && !saved; tries++) {
    if (tries > 0) { isoY = 0; isoV = 0; iso.a.pos.y = 0; C.fade(0, 0.5); await E.waitReal(0.5); }
    E.slowmo(0.2, 3);
    C.prompt('<kbd>E</kbd> STOP THE HOUR', true);
    let ok = false;
    await E.until(() => { if (E.wasPressed('e')) ok = true; return ok || isoY < -6; });
    C.prompt(null);
    if (ok) saved = true;
    else { await C.fade(1, 0.6); C.toast('Press E to stop time.', 3); }
  }
  C.clearSub();
  E.slowmo(1, 0);
  E.stillOn = true; AU.stillEnter(); E.flash(0.7); ring(P.a.pos, 0xffd890, 24, 1.2);
  await E.waitReal(0.6);
  C.orbit(V3(0.8, -0.8, -27), 4, 1, 0.5, 1.8, 5, { fov: 40, lookOff: V3(0, 0.5, 0) });
  await E.waitReal(2.2);
  await think('Hold. Everything hold.', { dur: 2.4 });
  cine(false); G.noAttack = true; snapCam(); G.lockStill = true; P.stillT = 99; P.stillStart = E.time;
  C.obj('Catch her');
  await interact(V3(0.6, 0, -25.8), 'Catch her hand', 2.4);
  G.control = false; P.state = 'script'; P.a.lookAtNow(V3(0.8, 0, -27));
  P.a.play('PickUp', { loop: false, force: true });
  await E.waitReal(0.6);
  isoFall = false; E.remove(fallF);
  const up0 = iso.a.pos.y; let tt = 0;
  await new Promise(res => { const f = E.add((dt, rdt) => { tt += rdt; iso.a.pos.y = up0 + (0.05 - up0) * Math.min(1, tt / 0.8); iso.a.pos.z = -27 + Math.min(1, tt / 0.8) * 2.4; if (tt > 0.8) { E.remove(f); res(); } }); });
  G.lockStill = false; P.stillT = 0.01; await E.waitReal(0.2);
  if (E.stillOn) P.endStill();
  iso.a.play('Idle');
  G.noAttack = false;
  C.obj(null);
  // ---------- run! ----------
  let front = -16, running = true, fell = false;
  const collapse = E.add((dt) => {
    if (running) front -= 4.6 * dt;
    for (const t of tiles) { if (t.z > front && !t.fall) { t.fall = 1; AU.thud(0.25); sparks(V3(0, 0, t.z), 0x5a4030, 10, 3, 5); } }
    for (const t of tiles) if (t.fall) { t.vy -= 18 * dt; t.m.position.y += t.vy * dt; t.m.rotation.x += t.rot * dt; t.m.rotation.z += t.rot * 0.5 * dt; }
    const pz = G.player.a.pos.z; if (running && pz > front - 0.6 && pz < G0 && pz > G1 && !fell) { fell = true; }
  });
  // collapse walkway too
  w.h = (x, z) => (z < Math.min(front, G0 + 1.2) && z > G1 - 1.2 && Math.abs(x) < 2.3) ? 0.05 : baseH(x, z);
  iso.state = 'idle'; walkTo(iso.a, 0.6, -56, { speed: 5.6 });
  cine(false); snapCam();
  C.obj('RUN');
  await say('ISOLDE', 'Don\'t thank me — RUN!', { dur: 1.6 });
  await E.until(() => P.a.pos.z < G1 - 3 || fell);
  if (fell) {
    // fall: let the player drop, then put him across (story forgives, once)
    G.control = false; P.state = 'script'; P.a.play('Jump_Idle');
    await C.fade(1, 0.6); placePlayer(0, -50, Math.PI); P.a.play('Idle'); await C.fade(0, 0.6);
    C.toast('The hour caught you. Barely.', 3);
  }
  running = false;
  for (const t of tiles) if (!t.fall) { t.fall = 1; }
  for (const f of fires) f.on = false;
  E.shake = 1; AU.boom(1);
  // ---------- across the chasm ----------
  cine(true); AU.setMood('none');
  placePlayer(0, -52, 0); iso.a.pos.set(1.6, w.h(1.6, -53), -53); iso.state = 'script'; iso.a.lookAtNow(V3(0, 0, 10));
  C.shot({ from: V3(-2, 1.5, -56), to: V3(-1.5, 1.7, -57), look: V3(0, 2.5, 15), dur: 5, fov: 30 });
  await E.wait(1);
  C.close(gorm, { fov: 30, h: 2.0, dist: 3 });
  await say('GORM', 'There\'s no road the Hour can\'t find you on, Cael!');
  await say('GORM', 'The Abbey won\'t save you. Osric won\'t save you. Ask him! Ask the old man what you did!');
  for (const m of men) drop(m); drop(gorm);
  C.close(iso.a, { fov: 30, h: 1.95, dolly: 0.2 });
  AU.setMood('sad');
  await say('ISOLDE', '...You caught me.');
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'You\'d have done the same.');
  C.close(iso.a, { fov: 28, dolly: 0.2 });
  await E.wait(1);
  await say('ISOLDE', 'No. I don\'t think I would have.', { dur: 3 });
  await C.fade(1, 2.5);
  E.remove(collapse);
}

// ====================== CHAPTER III: THE ABBEY OF HOURS ======================
function abbeyWorld() {
  const w = setWorld({
    seed: 51, amp: 0, bump: 0,
    sky: { top: 0x1a1220, mid: 0x5a2a2a, hor: 0xe07038, sunC: 0xffa050, sunDir: V3(0.5, 0.25, -1), sunSize: 14 },
    fog: { color: 0x2a1c1c, density: 0.022 },
    hemi: { sky: 0x6a5870, ground: 0x2a1c14, int: 0.65 }, sun: { color: 0xffa060, int: 2.4 },
    groundCfg: { c1: 0x2a2420, c2: 0x3a302a, c3: 0x1a1614 },
    bounds: { x0: -8.6, x1: 8.6, z0: -46, z1: 2 }, ash: 500, camFloor: 0.6,
    grade: { sat: 0.85, contrast: 1.1 },
  });
  for (let x = -8; x <= 8; x += 4) for (let z = 0; z >= -48; z -= 4) w.add((x + z) % 12 === 0 ? 'floor_tile_large_rocks' : 'floor_tile_large', x, z, { noSnap: true, shadow: false });
  for (let z = 0; z >= -48; z -= 4) {
    w.add(z % 8 === 0 ? 'wall_window_open' : 'wall', -10.2, z, { rot: Math.PI / 2, noSnap: true });
    w.add(z % 8 === 0 ? 'wall_archedwindow_open' : 'wall_cracked', 10.2, z, { rot: -Math.PI / 2, noSnap: true });
    w.add(z % 8 === 0 ? 'wall_window_open' : 'wall', -10.2, z, { rot: Math.PI / 2, noSnap: true, y: 4 });
    w.add('wall', 10.2, z, { rot: -Math.PI / 2, noSnap: true, y: 4 });
  }
  for (let x = -8; x <= 8; x += 4) { w.add(x === 0 ? 'wall_doorway' : 'wall', x, 2.4, { rot: Math.PI, noSnap: true }); w.add('wall', x, -49.6, { noSnap: true }); w.add('wall', x, -49.6, { noSnap: true, y: 4 }); w.add('wall', x, 2.4, { rot: Math.PI, noSnap: true, y: 4 }); }
  for (let z = -4; z >= -44; z -= 8) for (const s of [-1, 1]) { w.add('pillar_decorated', s * 6.6, z, { noSnap: true, rot: s > 0 ? -Math.PI / 2 : Math.PI / 2, r: 0.9 }); w.add(z % 16 === 4 ? 'banner_patternA_red' : 'banner_thin_red', s * 9.6, z - 4, { rot: s > 0 ? -Math.PI / 2 : Math.PI / 2, noSnap: true, y: 1.5 }); }
  for (let z = -6; z >= -42; z -= 8) for (const s of [-1, 1]) { w.add('candle_triple', s * 5.6, z, { noSnap: true }); }
  for (const [x, z] of [[-5, -10], [4.5, -30], [-3, -36]]) w.add('rubble_half', x, z, { noSnap: true, rot: rand(0, 6), scale: 0.6, r: 1.2 });
  w.add('table_long_broken', 4, -16, { noSnap: true, rot: 0.3, r: 1.4 }); w.add('chair', 2.6, -15, { noSnap: true, rot: 2 });
  for (let z = -8; z >= -40; z -= 16) w.shaft(-7, 12, z, { len: 16, r: 3.2, color: 0xffb070, a: 0.1, tilt: [0, 0, -0.5] });
  for (let z = -4; z >= -44; z -= 10) w.light(0, 3, z, 0xffa060, 6, 14, 0.25);
  // the great bell, fallen
  const bell = makeBell(1.6); bell.position.set(0, 0.2, -42.5); bell.rotation.set(0.35, 0.4, 0.2); w.addObj(bell); w.collider(0, -42.5, 3.2);
  w.add('shrine_candles', -4, -45, { noSnap: true }); w.add('shrine_candles', 4, -45, { noSnap: true });
  w.light(0, 2, -40, 0xffc080, 10, 12, 0.2);
  return w;
}
export async function CH3() {
  let w = abbeyWorld();
  const P = G.player;
  placePlayer(0, 0, Math.PI);
  let iso = ally('Rogue_Hooded', 1.4, 1, { show: ['Knife', 'Knife_Offhand'], yaw: Math.PI }); iso.follow = true;
  const osric = npc('Mage', 0, -38, { yaw: Math.PI, anim: 'Sit_Floor_Idle', tint: 0xb0a8c0, show: ['2H_Staff'] });
  cine(true); AU.setMood('none'); AU.wind(0.05);
  C.shot({ from: V3(0, 6, 1), to: V3(0, 3, -12), look: V3(0, 2, -40), dur: 9, fov: 46 });
  C.fade(0, 2.5);
  await C.card('CHAPTER III', 'THE ABBEY OF HOURS', '', 4);
  cine(false); G.walkOnly = true; snapCam(); AU.setMood('calm');
  await goal(0, -33, 3, 'Approach the bell');
  cine(true); iso.follow = false;
  walkTo(iso.a, 2.2, -32).then(() => iso.a.lookAtNow(osric.pos));
  C.shot({ from: V3(-3, 1.8, -32), to: V3(-2.4, 1.7, -33), look: V3(0, 1, -38), dur: 5, fov: 36 });
  await say('???', 'I wondered when you would come back, Ser Cael.');
  osric.play('Sit_Floor_StandUp', { loop: false, force: true }); await E.wait(1.1); osric.play('Idle'); osric.lookAtNow(P.pos);
  C.ots(P.a, osric, { side: 1, fov: 34 });
  await say('CAEL', 'You know me.');
  C.close(osric, { fov: 30, dolly: 0.2 });
  await say('OSRIC', 'I blessed your marriage in this hall. I rang the bell when your daughter was born.');
  C.close(P.a, { fov: 28, dolly: 0.3 });
  AU.setMood('none');
  await E.wait(1.4);
  await say('CAEL', '...Daughter.', { dur: 2.2 });
  C.close(osric, { fov: 30 });
  await say('OSRIC', 'Elin.', { dur: 2.2 });
  C.close(iso.a, { fov: 30, dolly: 0.15 });
  await E.wait(1.2);
  C.ots(P.a, osric, { side: -1, fov: 34 });
  await say('OSRIC', 'There are things a man cannot be told. He has to walk them himself.');
  await say('OSRIC', 'The Hour remembers, even when you cannot. Put your hand on the bell.');
  cine(false); G.walkOnly = true;
  await interact(V3(0, 0, -40), 'Touch the bell', 3.2);
  cine(true); P.a.lookAtNow(V3(0, 0, -42)); P.a.play('Interact', { loop: false, force: true });
  await E.wait(0.6); AU.bell(0.9, 98); E.flash(1); E.shake = 0.3;
  await C.fade(1, 0.4);
  // ---------- MEMORY WALK ----------
  await memories();
  // back
  w = abbeyWorld();
  placePlayer(0, -39, Math.PI);
  iso = ally('Rogue_Hooded', 2.2, -36, { show: ['Knife', 'Knife_Offhand'] }); iso.a.lookAtNow(P.pos);
  const os = ally('Mage', -2, -38, { tint: 0xb0a8c0, show: ['2H_Staff'], style: 'magic', name: 'Osric' }); os.a.lookAtNow(P.pos);
  cine(true); P.a.play('Sit_Floor_Idle'); P.state = 'script';
  C.fade(0, 0.8); E.flash(0.8);
  C.close(P.a, { fov: 32, h: 1.3, dist: 2.4, dolly: 0.2 });
  AU.setMood('sad');
  await E.wait(1.5);
  await say('CAEL', 'I did this.', { dur: 2.6 });
  P.a.play('Sit_Floor_StandUp', { loop: false, force: true }); await E.wait(1.1); P.a.play('Idle');
  C.ots(P.a, os.a, { side: 1, fov: 34 });
  await say('OSRIC', 'The grey fever took her at dusk, on the last day of the year. You carried her up the Tower of Vael.');
  await say('OSRIC', 'And when the great bell began to ring her hour... you reached out and you seized it.');
  await say('OSRIC', 'You stopped the Hour. And the whole world stopped with her.');
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'Then she\'s... alive?');
  C.close(os.a, { fov: 30, dolly: 0.2 });
  await say('OSRIC', 'She is held. Neither living nor dead. Like every soul in Ashvale.');
  await say('OSRIC', 'That is why the dead walk, Cael. Nothing can end while you hold that moment. Not her. Not anything.');
  C.close(iso.a, { fov: 30 });
  await say('ISOLDE', 'So it\'s true. All of it. Gorm was right.');
  C.ots(P.a, iso.a, { side: -1, fov: 34 });
  await say('CAEL', 'Gorm. You know him.');
  C.close(iso.a, { fov: 28, dolly: 0.2 });
  await E.wait(1);
  await say('ISOLDE', '...He hired me. To find you and bring you to him.');
  await say('ISOLDE', 'He said you were a monster who\'d stolen the sun. He didn\'t say why.');
  // horns
  AU.setMood('none'); AU.thud(1); E.shake = 0.5; await E.wait(0.6); AU.thud(1); E.shake = 0.5;
  C.close(os.a, { fov: 32 });
  await say('OSRIC', 'And now he has followed you here. Into my house.');
  await say('OSRIC', 'Draw your sword, knight. Whatever you decide about the Hour, you will not decide it dead.');
  // ---------- the siege ----------
  AU.setMood('combat');
  os.fights = true; iso.fights = true; os.state = 'idle'; iso.state = 'idle';
  C.obj('Hold the abbey');
  await fight(async (ctx) => {
    for (let i = 0; i < 4; i++) { ctx.spawn('bellwright', rand(-3, 3), rand(-2, 0), {}); await ctx.wait(0.8); }
    await ctx.until(() => ctx.alive() < 2);
    for (let i = 0; i < 4; i++) { ctx.spawn(i % 2 ? 'bellwright' : 'warrior', rand(-4, 4), rand(-3, 0), {}); await ctx.wait(0.7); }
    ctx.spawn('mage', -6, -3, {}); ctx.spawn('mage', 6, -3, {});
    await ctx.cleared();
  }, { onRetry: () => { G.player.setPos(0, -30, Math.PI); } });
  os.fights = false; iso.fights = false;
  C.obj(null); AU.setMood('none');
  await E.wait(1.2);
  // ---------- Gorm enters ----------
  cine(true);
  placePlayer(0, -20, Math.PI); P.a.lookAtNow(V3(0, 0, 0));
  os.state = 'script'; iso.state = 'script';
  os.a.pos.set(-2.4, 0, -22); iso.a.pos.set(2.4, 0, -22.5); os.a.lookAtNow(V3(0, 0, 0)); iso.a.lookAtNow(V3(0, 0, 0)); os.a.play('Idle'); iso.a.play('Idle');
  const gorm = npc('Barbarian', 0, 1.5, { yaw: Math.PI, show: ['2H_Axe', 'Barbarian_Hat'], scale: 1.18 });
  const men = [-3, 3, -5, 5].map((x, i) => npc('Knight', x, 0.5 + (i > 1 ? 1 : 0), { yaw: Math.PI, show: ['1H_Sword', 'Rectangle_Shield', 'Knight_Helmet'], tint: 0x9a4a3e }));
  C.shot({ from: V3(0, 0.6, -10), to: V3(0, 0.8, -11), look: V3(0, 2.6, 1), dur: 5, fov: 30 });
  AU.thud(0.8);
  walkTo(gorm, 0, -10, { speed: 2.2, anim: 'Walking_A' });
  for (const m of men) walkTo(m, m.pos.x, m.pos.z - 9, { speed: 2.2, anim: 'Walking_B' });
  AU.setMood('tension');
  await E.wait(3.5);
  C.ots(P.a, gorm, { side: 1, fov: 32, h: 2.4 });
  await E.wait(1.5);
  await say('GORM', 'Look at me, brother. Look at me. You know me.');
  C.close(P.a, { fov: 28, dolly: 0.3 });
  await E.wait(1);
  await say('CAEL', '...Gorm.');
  C.close(gorm, { fov: 30, h: 2.0 });
  await say('GORM', 'There it is.');
  await say('GORM', 'I held her at her naming, Cael. I taught her to whistle. I loved her too.');
  await say('GORM', 'And I am telling you, as the last man alive who still loves you: let her go.');
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'I can\'t.');
  C.close(gorm, { fov: 30, h: 2.0, dolly: 0.2 });
  await say('GORM', 'Then I\'ll make you.');
  await say('GORM', 'Isolde. Good work. You brought him right where I needed him.');
  C.close(iso.a, { fov: 30 });
  await say('ISOLDE', 'That was before I knew why.');
  // osric's stand
  C.ots(gorm, os.a, { side: -1, fov: 34 });
  os.a.play('Spellcast_Raise', { loop: false, force: true });
  await say('OSRIC', 'Through the crypt, Cael. The old road runs to the Tower.');
  AU.boom(0.9); E.flash(0.6); sparks(gorm.pos.clone().add(V3(0, 1.5, 0)), 0x7ad0ff, 60, 9, 5, 3); ring(gorm.pos, 0x7ad0ff, 6, 0.6);
  gorm.play('Hit_B', { loop: false, force: true });
  { const t0 = E.time; const f = E.add(dt => { gorm.pos.z += 2.6 * dt; if (E.time - t0 > 1) E.remove(f); }); }
  C.close(os.a, { fov: 32, dolly: 0.2 });
  await say('OSRIC', 'GO! The Hour cannot hold forever. And neither can I.');
  // death
  const m0 = men[0]; walkTo(m0, os.a.pos.x - 0.4, os.a.pos.z + 1.3, { speed: 5 }).then(() => m0.play('1H_Melee_Attack_Stab', { loop: false, force: true }));
  await E.wait(1.1);
  AU.hit(false); os.a.play('Death_A', { loop: false, force: true }); E.slowmo(0.3, 1.2);
  C.shot({ from: os.a.pos.clone().add(V3(1.6, 0.6, -1.6)), to: os.a.pos.clone().add(V3(1.2, 0.5, -1.2)), look: os.a.pos.clone().add(V3(0, 0.6, 0)), dur: 4, fov: 34 });
  AU.setMood('sad');
  await E.wait(2);
  await say('OSRIC', 'Ring it... for her...', { dur: 2.4 });
  await E.wait(0.8);
  C.close(P.a, { fov: 30 });
  await say('CAEL', 'OSRIC!');
  // isolde
  C.ots(P.a, iso.a, { side: -1, fov: 34 });
  await say('ISOLDE', 'Cael, I— I didn\'t know. Not then. I swear on my father\'s bells I didn\'t know.');
  C.close(iso.a, { fov: 28, dolly: 0.2 });
  const c = await C.choice('Isolde', ['"Come with me."', '"Get out of my sight."'], 12, 0);
  if (c === 0) {
    G.flags.forgave = true; G.flags.trust = (G.flags.trust || 0) + 1;
    C.close(P.a, { fov: 30 }); await say('CAEL', 'Come with me. Now.');
    C.close(iso.a, { fov: 30 }); await say('ISOLDE', '...Thank you.');
    C.toast('Isolde will remember that.');
  } else {
    G.flags.forgave = false;
    C.close(P.a, { fov: 30 }); await say('CAEL', 'Get out of my sight.');
    C.close(iso.a, { fov: 28, dolly: 0.2 }); await E.wait(1); await say('ISOLDE', '...I understand.');
    C.toast('Isolde will remember that.');
  }
  C.shot({ from: V3(5, 3, -30), to: V3(4, 3.5, -34), look: V3(0, 1.5, -20), dur: 4, fov: 42 });
  await say('GORM', 'CAEL! There\'s nowhere left to run but up!');
  await C.fade(1, 2);
  for (const m of men) drop(m); drop(gorm);
}

async function memories() {
  const w = setWorld({
    seed: 61, amp: 0.6, bump: 0.3,
    sky: { top: 0xf8e8c8, mid: 0xf0d6a0, hor: 0xffe2b0, sunC: 0xfff0d0, sunDir: V3(0, 0.3, -1), sunSize: 8, stars: 0, clouds: 0.6 },
    fog: { color: 0xe6cc9c, density: 0.035 },
    hemi: { sky: 0xfff0d8, ground: 0x8a7050, int: 1.0 }, sun: { color: 0xffe0b0, int: 1.6 },
    groundCfg: { c1: 0xb89a68, c2: 0xd0b480, c3: 0x8a7450 },
    grass: { count: 9000, area: 30, x: 0, z: -14, color: 0xe8c878, color2: 0xb89048, glow: 0x5a4420 },
    bounds: { x0: -10, x1: 10, z0: -60, z1: 6 }, ash: 900, ashColor: 0xffe8b0, ashMode: 'ember',
    grade: { sat: 0.7, contrast: 1.05 }, exposure: 1.1,
  });
  E.grade.uniforms.uMem.value = 0.6;
  const P = G.player; placePlayer(0, 4, Math.PI);
  const shards = [{ z: -12 }, { z: -32 }, { z: -52 }];
  for (const s of shards) s.o = orb(0, 1.6, s.z, 0xfff0c0, 2.2);
  cine(false); G.walkOnly = true; snapCam(); AU.setMood('theme');
  await C.fade(0, 1.5);
  think('Where am I?', { dur: 2.4 });
  // ---- memory 1: the field ----
  await goal(0, -9, 3.2, 'Follow the light', { marker: false });
  cine(true); shards[0].o.visible = false; E.flash(0.7); AU.bell(0.3, 196);
  const elin = pose('Rogue', 0.8, -13, -2.4, 'Cheer', 0.35, { scale: 0.72, tint: 0xfff0d8 });
  const yc = pose('Knight', -0.8, -12.4, 2.2, 'Sit_Floor_Idle', 0.3, { show: [] });
  ghost(elin, 0xffd890, 0.85); ghost(yc, 0xffd890, 0.75);
  C.orbit(V3(0, 0, -12.7), 4.2, 1.4, 2.2, 3.4, 12, { fov: 36, lookOff: V3(0, 1.0, 0) });
  await say('ELIN', 'One... two... three! Papa, you\'re not counting!');
  await say('CAEL', 'I\'m counting. Every hour, the Abbey rings. And every hour, I come home to you.');
  await say('ELIN', 'Every single one?');
  await say('CAEL', 'Every single one. I promise.');
  await E.wait(0.8);
  cine(false); snapCam();
  // ---- memory 2: the oath ----
  await goal(0, -29, 3.2, 'Follow the light', { marker: false });
  cine(true); shards[1].o.visible = false; E.flash(0.7); AU.bell(0.3, 164);
  const gb = makeBell(0.8); gb.position.set(0, 3.4, -36); w.addObj(gb);
  const g1 = pose('Barbarian', 1.2, -33.5, -2.6, 'Cheer', 0.5, { show: ['2H_Axe'], scale: 1.12 });
  const c1 = pose('Knight', -1.2, -33.5, 2.6, 'Cheer', 0.5, { show: ['1H_Sword'] });
  ghost(g1, 0xffd890, 0.8); ghost(c1, 0xffd890, 0.8);
  C.orbit(V3(0, 0, -33.5), 5, 1.6, -0.5, 0.6, 12, { fov: 38, lookOff: V3(0, 1.8, 0) });
  await say('GORM', 'Brothers of the Bell. We guard the hours.');
  await say('CAEL', 'Every one of them.');
  await say('GORM', 'Even the bad ones, Cael. Especially the bad ones.');
  await E.wait(0.6);
  cine(false); snapCam();
  // ---- memory 3: the tower ----
  await goal(0, -49, 3.2, 'Follow the light', { marker: false });
  cine(true); shards[2].o.visible = false; E.flash(0.9); AU.bell(0.4, 110);
  AU.setMood('none');
  const tb = makeBell(1.1); tb.position.set(0, 4.6, -56); tb.rotation.z = 0.25; w.addObj(tb);
  const ck = pose('Knight', 0, -54, Math.PI * 0.95, 'Sit_Floor_Idle', 0.2, { show: [] });
  const el = pose('Rogue', 0.9, -53.3, -Math.PI / 2, 'Lie_Idle', 0.1, { scale: 0.72, tint: 0xfff0d8 });
  ghost(ck, 0xffd890, 0.8); ghost(el, 0xffd890, 0.8);
  E.grade.uniforms.uMem.value = 0.9;
  C.shot({ from: V3(2.6, 1.2, -50.5), to: V3(1.8, 1.1, -51.4), look: V3(0.4, 0.8, -53.6), dur: 16, fov: 34, ease: t => t });
  await E.wait(1);
  await say('ELIN', 'Papa... it\'s getting dark.', { dur: 3 });
  await say('CAEL', 'No. No, it isn\'t. Look, the sun\'s still up. See?');
  await say('ELIN', 'Count the bells with me...', { dur: 3 });
  AU.bell(0.8, 98);
  await say('CAEL', 'One...', { dur: 2.4 });
  AU.bell(0.8, 98);
  await say('CAEL', 'Two...', { dur: 2.0 });
  await say('CAEL', 'No. No, don\'t. Stay. STAY!', { dur: 2.6 });
  // the third toll begins... and stops
  AU.bell(0.9, 98); await E.waitReal(0.25);
  AU.muffle(true); E.stillOn = true; E.flash(1); E.shake = 0.4;
  await E.waitReal(2.5);
  C.shot({ from: V3(0, 14, -50), to: V3(0, 30, -40), look: V3(0, 0, -54), dur: 6, fov: 40 });
  await E.waitReal(3.5);
  await C.fade(1, 1.6);
  E.stillOn = false; AU.muffle(false);
  E.grade.uniforms.uMem.value = 0;
  G.walkOnly = false;
}
