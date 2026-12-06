import { THREE, E, V3, C, AU, G, rand, sparks, ring, setWorld, npc, ally, drop, walkTo, turnTo, cine, play, placePlayer, goal, interact, talk, marker, makeBell, orb, Actor } from './sx.js';
import { fight, Enemy, snapCam } from './combat.js';
import { prop } from './assets.js';
import { CH2, CH3 } from './story2.js';
import { CH4, FINALE } from './story3.js';

const ELIN = '';
const say = (w, t, o) => C.say(w, t, o);
const think = (t, o = {}) => C.say('', t, { thought: true, ...o });

// ====================== PROLOGUE ======================
async function prologue() {
  const w = setWorld({
    seed: 3, amp: 2.2,
    sky: { top: 0x120d1c, mid: 0x4a2430, hor: 0xf07a3a, sunC: 0xffa050, sunDir: V3(0.08, 0.03, -1), sunSize: 18, stars: 0.5 },
    fog: { color: 0x5a3832, density: 0.021 },
    hemi: { sky: 0x7a6080, ground: 0x2a1810, int: 0.8 }, sun: { color: 0xff9248, int: 3.0 },
    groundCfg: { c1: 0x3a302a, c2: 0x5e4c3a, c3: 0x221c19 },
    grass: { count: 7000, area: 46, color: 0x7d6a46, color2: 0x4a3a28, avoid: (x, z) => Math.abs(x) < 2.2 && z > -20 },
    flat: [{ x: 0, z: -26, r: 11 }, { x: 0, z: 20, r: 5 }],
    bounds: { x0: -30, x1: 30, z0: -38, z1: 28 },
    grade: { sat: 0.85, contrast: 1.1 }, exposure: 1.05,
  });
  // battlefield graves
  const graves = ['gravestone', 'grave_A', 'grave_B', 'gravemarker_A', 'gravemarker_B', 'gravemarker_A'];
  for (let i = 0; i < 70; i++) {
    const x = rand(-26, 26), z = rand(-16, 24); if (Math.abs(x) < 3) continue;
    const n = graves[i % graves.length];
    w.add(n, x, z, { rot: rand(-0.4, 0.4) + (Math.random() < .5 ? 0 : Math.PI), rz: rand(-0.15, 0.15), r: n.startsWith('grave_') ? 0.9 : 0.4 });
  }
  for (let i = 0; i < 26; i++) { const x = rand(-26, 26), z = rand(-16, 24); if (Math.abs(x) < 2.5) continue; w.add(['bone_A', 'skull', 'ribcage', 'sword_shield_broken'][i % 4], x, z, { rot: rand(0, 6), rx: i % 4 === 3 ? 0.3 : 0, scale: i % 4 === 1 ? 0.5 : 1 }); }
  for (let i = 0; i < 22; i++) { const a = rand(0, 6.28), r = rand(22, 34); const x = Math.sin(a) * r, z = Math.cos(a) * r - 4; w.add(['tree_dead_large', 'tree_dead_medium', 'tree_dead_small', 'tree_dead_large_decorated'][i % 4], x, z, { rot: rand(0, 6), scale: rand(1.4, 2.4), r: 0.8 }); }
  for (let i = -5; i <= 5; i++) { if (Math.abs(i) < 1) continue; w.add(i % 3 ? 'fence_broken' : 'fence', i * 4.2, 26, { rot: rand(-.1, .1) }); }
  // ruined chapel
  const cz = -28;
  [['wall_broken', -4, cz - 4, 0], ['wall_archedwindow_open', 0, cz - 4, 0], ['wall_cracked', 4, cz - 4, 0], ['wall', -6, cz, Math.PI / 2], ['wall_broken', -6, cz + 4, Math.PI / 2], ['wall_window_open', 6, cz, -Math.PI / 2], ['rubble_half', 6, cz + 5, Math.PI / 2]].forEach(([n, x, z, r]) => w.add(n, x, z, { rot: r, y: -0.05 }));
  w.wall(-6, cz - 4, 6, cz - 4); w.wall(-6, cz - 4, -6, cz + 6); w.wall(6, cz - 4, 6, cz + 3);
  for (const [x, z] of [[-6, cz - 4], [6, cz - 4], [-6, cz + 6.2], [6, cz + 6.2]]) w.add('d_pillar', x, z, { r: 0.8 });
  w.add('shrine_candles', 0, cz - 2.4, { r: 0.7 }); w.add('candle_triple', -1.4, cz - 2.6); w.add('candle_triple', 1.5, cz - 2.2, { rot: 2 });
  w.add('coffin_decorated', -3.2, cz + 1, { rot: 0.2, r: 1.2 }); w.add('rubble_large', 9, cz + 3, { rot: 0.4, r: 2.5 });
  w.light(0, 1.8, cz - 2, 0xffa860, 10, 12, 0.3);
  w.add('lantern_standing', 2.8, cz + 6.5); w.light(2.8, 1, cz + 6.5, 0xffb070, 4, 8, 0.4);

  const P = G.player; P.a.frozenBy = 1;
  const sword = P.a.model.getObjectByName('1H_Sword'), shield = P.a.model.getObjectByName('Round_Shield');
  sword.visible = false; shield.visible = false;
  placePlayer(0, 20, Math.PI);
  G.stillAllowed = false; P.hour = 0;

  // ---------- cold open ----------
  cine(true); AU.setMood('none'); AU.wind(0.09);
  E.camMode = 'cine';
  P.a.play('Lie_Pose'); P.state = 'script';
  await E.waitReal(1.2);
  AU.bell(0.55, 98);
  await E.waitReal(2.2);
  await think('Papa.', { dur: 2.2 });
  await think('Papa, wake up.', { dur: 2.6 });
  C.shot({ from: V3(3.2, 1.0, 23.2), to: V3(2.4, 1.2, 22.4), look: V3(0, 0.4, 20), dur: 9, fov: 30, fov0: 30, ease: t => t });
  C.fade(0, 3);
  await E.wait(2.5);
  await think('It\'s still the same hour, Papa.', { dur: 3.2 });
  AU.setMood('calm');
  await E.wait(0.5);
  C.shot({ from: V3(3.5, 1.6, 23.5), to: V3(4.5, 3.2, 26), lf: V3(0, 0.8, 20), lt: V3(0, 1.6, 18), dur: 6, fov: 40, fov0: 34 });
  await P.a.once('Lie_StandUp', { speed: 0.8 });
  P.a.play('Idle');
  C.shot({ from: V3(-2.5, 2.1, 22.6), to: V3(-1.6, 2.0, 21.8), look: V3(0, 2, 19), dur: 4, fov: 34, ease: t => t });
  await think('Ash. Everywhere, ash.');
  // reveal the sun
  C.shot({ from: V3(0.6, 2.2, 23.4), to: V3(0.9, 5.5, 26.5), lf: V3(0, 2, 18), lt: V3(0, 4, -40), dur: 7, fov: 46, fov0: 38 });
  await E.wait(1.2);
  await think('The sun sits on the edge of the world... and it does not move.');
  await think('How long have I been lying here?');
  await E.wait(1.2);
  cine(false); G.walkOnly = true; snapCam();
  C.prompt('<kbd>W A S D</kbd> walk &nbsp; <kbd>MOUSE</kbd> look &nbsp;(click to capture the mouse)');
  setTimeout(() => C.prompt(null), 7000);
  C.obj('Find a weapon');
  const swordProp = w.add('sword_shield_broken', 0.6, 8, { rot: 0.3, rx: 0.15 });
  w.light(0.6, 1.4, 8, 0xffc890, 3, 6, 0.1);
  await E.wait(5);
  think('My name... my name is Cael.', { dur: 3 });
  await interact(V3(0.6, 0, 8), 'Take up the sword', 2.4);
  G.control = false; P.state = 'script';
  P.a.lookAtNow(V3(0.6, 0, 8));
  P.a.play('PickUp', { loop: false, force: true });
  await E.wait(0.8); swordProp.visible = false; sword.visible = true; shield.visible = true; AU.clang(false);
  await E.wait(0.6); P.state = 'free'; G.control = true;
  think('My hand remembers it, even if I don\'t.');
  G.walkOnly = false;
  C.obj('Go to the chapel');
  await goal(0, -6, 6, 'Go to the chapel', { marker: false });

  // ---------- first blood ----------
  cine(true);
  const e1 = new Enemy('minion', -3.5, -10, { dormant: true }), e2 = new Enemy('minion', 3, -11, { dormant: true });
  C.shot({ from: V3(-1, 0.5, -5), to: V3(-1.6, 0.6, -6), look: V3(-1, 0.7, -10.5), dur: 3.5, fov: 34, fov0: 34 });
  await E.wait(0.6); AU.setMood('tension');
  e1.rise('Skeletons_Awaken_Floor_Long'); AU.bell(0.35, 73);
  await E.wait(1.6); e2.rise();
  C.shot({ from: V3(1.5, 1.2, -4.5), to: V3(1.8, 1.6, -3.5), lf: V3(2, 1.2, -10), lt: V3(0, 1.5, -10), dur: 3 });
  await E.wait(2.6);
  await say('CAEL', 'Stay down. Whatever you are, stay down.');
  AU.setMood('combat');
  C.prompt('<kbd>LEFT CLICK</kbd> strike &nbsp; click repeatedly to chain blows');
  await fight(async (ctx) => {
    await ctx.cleared();
  });
  C.prompt(null);
  // ---------- guard lesson ----------
  AU.setMood('tension');
  await E.wait(1.2);
  cine(true);
  const wr = new Enemy('warrior', 0, -18, { dormant: 'Skeleton_Inactive_Standing_Pose', over: { guard: 0.15 } });
  C.shot({ from: V3(1.2, 1.4, -11), to: V3(0.4, 1.8, -12.5), look: V3(0, 2.2, -18), dur: 3, fov: 32, fov0: 36 });
  await E.wait(0.8); wr.rise('Skeletons_Awaken_Standing'); AU.roar(0.3);
  await E.wait(1.6);
  await think('This one wears a soldier\'s steel. Someone\'s soldier, once.');
  AU.setMood('combat');
  C.prompt('<kbd>RIGHT CLICK</kbd> guard &nbsp;·&nbsp; guard just as the blow lands to <b>PARRY</b>');
  C.toast('White glint: guard or parry. Red glint: dodge with SPACE.', 9);
  await fight(async (ctx) => {
    await ctx.cleared();
  });
  C.prompt(null);
  await think('They keep coming. Like the ground is giving them back.');
  C.obj('Reach the chapel');
  await goal(0, -21, 4, 'Reach the chapel');

  // ---------- overwhelm ----------
  cine(true); AU.setMood('none');
  placePlayer(0, -21, Math.PI);
  C.shot({ from: V3(0, 1.8, -17), to: V3(0, 2.2, -16), look: V3(0, 1.6, -27), dur: 3, fov: 40 });
  await say('CAEL', 'Is anyone there?');
  await E.wait(0.4);
  AU.bell(0.7, 65);
  await E.wait(1.2);
  const ring1 = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.3, r = rand(6, 9); ring1.push(new Enemy(i % 4 === 0 ? 'warrior' : 'minion', Math.sin(a) * r, -21 + Math.cos(a) * r, { dormant: true })); }
  C.orbit(V3(0, 0, -21), 9, 3, 0.2, 1.8, 5, { fov: 46 });
  for (const e of ring1) { e.rise(Math.random() < .5 ? 'Skeletons_Awaken_Floor' : 'Spawn_Ground_Skeletons'); await E.wait(0.25); }
  AU.setMood('boss');
  await E.wait(2.5);
  await say('CAEL', 'Gods...', { dur: 1.6 });
  G.dmgMul = 1.6;
  let scripted = false;
  await fight(async (ctx) => {
    const t0 = E.time;
    await ctx.until(() => E.time - t0 > 16 || G.player.hp < 45 || ctx.alive() < 4);
    scripted = true;
  }, { onRetry: () => { } });
  if (scripted) {
    // knockdown
    G.control = false; P.state = 'script'; G.godMode = true;
    E.slowmo(0.25, 1.5);
    P.a.play('Hit_B', { loop: false, force: true });
    AU.hit(false); E.hurtFx(1); E.shake = 0.6;
    await E.wait(0.4);
    P.a.play('Sit_Floor_Down', { loop: false, force: true, speed: 0.7 });
    C.letterbox(true); C.hud(false);
    // all enemies close in for the kill
    const foes = G.enemies.filter(e => e.alive);
    for (const e of foes) { e.state = 'script'; e.a.lookAtNow(P.pos); }
    foes.slice(0, 4).forEach((e, i) => { const a = i / 4 * 6.28 + 0.4; e.a.pos.set(P.pos.x + Math.sin(a) * 1.9, e.a.pos.y, P.pos.z + Math.cos(a) * 1.9); e.a.lookAtNow(P.pos); e.a.play(i % 2 ? '1H_Melee_Attack_Chop' : '2H_Melee_Attack_Chop', { loop: false, force: true, speed: 0.6 }); });
    E.camMode = 'cine';
    C.shot({ from: P.pos.clone().add(V3(2.2, 1.1, 1.6)), to: P.pos.clone().add(V3(1.6, 0.9, 1.2)), look: P.pos.clone().add(V3(0, 1.2, 0)), dur: 1.0, fov: 40 });
    AU.setMood('none');
    await E.wait(0.42);
    // THE STILLNESS
    E.stillOn = true; AU.stillEnter(); E.flash(0.8); E.slowScale = 1; E.slowT = 0;
    ring(P.pos, 0xffd890, 25, 1.5);
    await E.waitReal(1.6);
    C.orbit(() => P.pos, 4.2, 1.8, 0.8, 2.6, 9, { fov: 44, lookOff: V3(0, 1.3, 0) });
    await E.waitReal(1.5);
    await think('Not yet, Papa.', { dur: 3 });
    await E.waitReal(0.5);
    await think('...What is this?', { dur: 2.4 });
    await P.a.once('Sit_Floor_StandUp', { speed: 0.8 });
    P.a.play('Idle_Combat');
    await think('The world has stopped. Everything but me.', { dur: 3 });
    G.godMode = false; G.dmgMul = 1;
    for (const e of foes) { if (e.alive) e.state = 'idle'; }
    G.stillAllowed = true; G.lockStill = true; P.state = 'free'; P.stillT = 99; P.stillStart = E.time;
    cine(false); E.camMode = 'follow'; snapCam();
    C.prompt('The world is still. <b>Strike them</b> while it holds.');
    let marked = 0; const t0 = E.time;
    await E.until(() => { marked = G.enemies.filter(e => e.alive && e.marked).length; return marked >= 4 || E.time - t0 > 14; });
    C.prompt('Press <kbd>E</kbd> to let time resume', true);
    G.lockStill = false;
    await E.until(() => !E.stillOn || E.time - t0 > 30);
    if (E.stillOn) P.endStill();
    C.prompt(null);
    AU.setMood('combat');
    C.toast('Fill the Hour by striking and parrying. Press E to stop time again.', 7);
    P.hour = 60;
    await fight(async (ctx) => { await ctx.cleared(); });
  }
  G.dmgMul = 1;
  // ---------- title drop ----------
  await E.wait(1.2);
  cine(true); AU.setMood('none');
  P.a.play('Idle');
  await E.wait(0.6);
  await say('CAEL', 'What... am I?', { dur: 2.6 });
  AU.setMood('theme');
  C.shot({ from: P.pos.clone().add(V3(-1.2, 1.7, 2.4)), to: P.pos.clone().add(V3(-3, 14, 16)), lf: P.pos.clone().add(V3(0, 1.6, 0)), lt: V3(0, 6, -120), dur: 11, fov: 48, fov0: 36 });
  await E.wait(5);
  const card = C.card('', 'THE STILL HOUR', '', 6.5);
  await E.wait(9);
  await card;
  // the watcher on the ridge
  const iso = npc('Rogue_Hooded', 15, 8, { yaw: -2.4, show: ['Knife'] });
  C.cut(V3(16.6, w.h(15, 8) + 2.6, 10), P.pos.clone().add(V3(0, 1.2, 0)), 30);
  C.shot({ from: V3(16.8, w.h(15, 8) + 2.4, 10.2), to: V3(16.2, w.h(15, 8) + 2.3, 9.4), look: V3(5, 1, -12), dur: 6, fov: 30, ease: t => t });
  await E.wait(1);
  await say('???', 'Huh. So the stories are true.');
  await say('???', 'Forty days of looking, and there you are. Swinging at the dead like they owe you money.');
  await C.fade(1, 2);
  drop(iso);
}

// ====================== CHAPTER I: LANTERNFALL ======================
async function ch1() {
  const R = 24;
  const w = setWorld({
    seed: 11, amp: 1.6,
    sky: { top: 0x161020, mid: 0x5a2a2c, hor: 0xe86a34, sunC: 0xff9040, sunDir: V3(-0.5, 0.04, -1), sunSize: 15, stars: 0.6 },
    fog: { color: 0x3c2a2a, density: 0.026 },
    hemi: { sky: 0x6a5878, ground: 0x2a1a12, int: 0.75 }, sun: { color: 0xff8a48, int: 2.4 },
    groundCfg: { c1: 0x3b3227, c2: 0x544633, c3: 0x29221b },
    grass: { count: 4500, area: 34, color: 0x6d6040, color2: 0x45392a, avoid: (x, z) => Math.hypot(x, z) < 6 || (Math.abs(x) < 2.5) },
    flat: [{ x: 0, z: 0, r: 30, fall: 20 }],
    bounds: { x: 0, z: 0, r: 40 },
    grade: { sat: 0.88, contrast: 1.08 }, exposure: 1.0,
  });
  // palisade ring
  const segN = 20;
  for (let i = 0; i < segN; i++) {
    const th = i / segN * Math.PI * 2; const x = Math.sin(th) * (R + 2), z = Math.cos(th) * (R + 2);
    w.add(i === 0 ? 'wall_straight_gate' : 'wall_straight', x, z, { rot: th, scale: 4.2, y: -0.2 });
    if (i !== 0) { const hw = 4.3; w.wall(x - Math.cos(th) * hw, z + Math.sin(th) * hw, x + Math.cos(th) * hw, z - Math.sin(th) * hw, 0.9); }
  }
  // buildings
  const B = [['building_church_red', 0, -17, 0, 6.5, 3.6], ['building_home_A_red', -13, -9, 0.9, 5.5, 2.4], ['building_home_B_red', 14, -8, -0.9, 5.2, 2.6], ['building_tavern_red', -15, 6, 1.9, 5.2, 3.0], ['building_blacksmith_red', 15, 7, -1.8, 5.2, 3.2], ['building_home_A_red', -8, 16, 2.6, 5.2, 2.3], ['building_home_B_red', 9, 16, -2.6, 5, 2.5], ['building_windmill_red', -19, -2, 1.4, 6, 3], ['building_market_red', 7, -15, -0.4, 4.6, 3.4]];
  for (const [n, x, z, r, s, cr] of B) w.add(n, x, z, { rot: r, scale: s, r: cr, y: -0.15 });
  w.add('building_well_red', 0, 0, { scale: 4.2, r: 1.5, y: -0.1 });
  for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), r = rand(31, 48); w.add(['tree_dead_large', 'tree_dead_medium', 'tree_pine_orange_large', 'tree_dead_large_decorated'][i % 4], Math.sin(a) * r, Math.cos(a) * r, { rot: rand(0, 6), scale: rand(1.6, 2.6), tint: 0x7a7060 }); }
  [['barrel_large', -5, -6], ['crates_stacked', 5.5, -5], ['wheelbarrow', -6, 9], ['keg', 11, 2], ['bench', -4, 3], ['bench', 4, -2.5]].forEach(([n, x, z], i) => w.add(n, x, z, { rot: rand(0, 6), scale: n === 'wheelbarrow' ? 6 : n === 'barrel_large' || n === 'keg' ? 0.6 : 1, r: 0.8 }));
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.5; w.add('post_lantern', Math.sin(a) * 20, Math.cos(a) * 20, { rot: a + Math.PI }); w.light(Math.sin(a) * 18.8, 3, Math.cos(a) * 18.8, 0xffa850, 5, 10, 0.3); }
  w.fire(-3.5, 6, 0.8);
  // the three lanterns
  const L = [[-9, 4], [9, 4], [0, -9]].map(([x, z], i) => {
    const rot = Math.atan2(-x, -z);
    w.add('post_lantern', x, z, { rot, r: 0.5 });
    const head = V3(x + Math.sin(rot) * 1.2, w.h(x, z) + 2.9, z + Math.cos(rot) * 1.2);
    const l = w.light(head.x, head.y, head.z, 0xffb060, 14, 16, 0.2); const rec = w.lights[w.lights.length - 1];
    const gl = orb(head.x, head.y - 0.3, head.z, 0xffc070, 2.2);
    return { a: { pos: V3(x, w.h(x, z), z) }, alive: true, hp: 100, l, rec, gl, base: 14, blocked() { if (!this.alive) return; this.hp -= 12; AU.clang(false); sparks(head, 0xffb050, 12, 3); this.upd(); }, upd() { const k = Math.max(0, this.hp / 100); this.rec.base = this.base * (0.25 + 0.75 * k); this.gl.material.opacity = 0.2 + 0.8 * k; if (this.hp <= 0 && this.alive) { this.alive = false; this.rec.base = 0; this.gl.visible = false; sparks(head, 0x555555, 30, 2, 6, -1, 1.5); AU.sweep('lowpass', 900, 100, 0.8, 0.5); C.toast('A lantern has gone dark.', 3); } } };
  });

  const P = G.player; G.stillAllowed = true;
  placePlayer(0, 34, Math.PI);
  const iso = ally('Rogue_Hooded', 1.6, 35, { show: ['Knife', 'Knife_Offhand'], name: 'Isolde', yaw: Math.PI });
  // villagers
  const bram = npc('Mage', -2.5, 3, { yaw: 2.6, tint: 0xa08a70, show: ['2H_Staff'] });
  const vill = [npc('Rogue', -4.6, 7.6, { yaw: 2.8, anim: 'Sit_Floor_Idle', tint: 0xb8a088 }), npc('Barbarian', -2.2, 8.4, { yaw: -2.8, anim: 'Sit_Floor_Idle', tint: 0x8a7a68, hide: ['Barbarian_Hat'] }), npc('Knight', -2.5, 21, { yaw: 0.3, show: ['2H_Sword'], tint: 0x7a7468 }), npc('Knight', 2.6, 21.4, { yaw: -0.3, show: ['2H_Sword'], tint: 0x7a7468 }), npc('Rogue', 12, -3, { yaw: -1.6, anim: 'Idle', tint: 0x9a8a9a })];
  const rook = npc('Knight', 7, -3.5, { yaw: -1.2, anim: 'Sit_Floor_Idle', tint: 0x9a4a3e });

  // ---------- arrival ----------
  cine(true); AU.setMood('none'); C.fade(0, 2.5);
  const cardP = C.card('CHAPTER I', 'LANTERNFALL', 'Hollowmere, the last lit village on the Ashen Road.', 4.5);
  C.shot({ from: V3(-14, 10, 52), to: V3(-6, 6, 44), lf: V3(0, 4, 10), lt: V3(0, 2, 24), dur: 10, fov: 42 });
  await cardP;
  AU.setMood('calm');
  // walk & talk
  cine(false); G.walkOnly = true; iso.follow = true; snapCam();
  C.obj('Walk with the stranger to Hollowmere');
  const walkTalk = talk([
    ['THE STRANGER', 'You fight like a man who\'s done it in his sleep.'],
    ['CAEL', 'You were watching me.'],
    ['THE STRANGER', 'I was deciding whether you were worth the walk. Name\'s Isolde. Sellsword.'],
    ['ISOLDE', 'Someone paid me to find a knight in a field of graves and bring him to the Abbey of Hours. Imagine my surprise when he was real.'],
    ['CAEL', 'Who paid you?'],
    ['ISOLDE', 'Someone with more coin than sense. Keep walking.'],
    ['CAEL', 'The sun. How long has it been like this?'],
    ['ISOLDE', 'Forty days. Same red hour, forty days running. Nobody sleeps right anymore. And the dead don\'t stay down.'],
    ['ISOLDE', 'You don\'t remember any of it, do you?'],
    ['CAEL', 'A name. Cael. That\'s all I have.'],
    ['ISOLDE', 'Well, Cael. Do me a favor. Don\'t stop time in front of the villagers. They spook easy.'],
  ]);
  await goal(0, 17, 3.5, 'Walk with the stranger to Hollowmere');
  await walkTalk;
  C.obj('Speak with the village elder');
  await interact(bram, 'Speak with the elder', 3);
  // ---------- elder ----------
  cine(true); iso.follow = false;
  P.a.lookAtNow(bram.pos); bram.lookAtNow(P.pos);
  walkTo(iso.a, bram.pos.x + 2.2, bram.pos.z + 2.8).then(() => iso.a.lookAtNow(bram.pos));
  C.ots(G.player.a, bram, { side: 1, fov: 36 });
  await say('BRAM', 'Strangers. Keep to the light, and keep your blades sheathed. Lanterns are all that stand between Hollowmere and the dark.');
  C.ots(bram, G.player.a, { side: -1, fov: 36 });
  await say('CAEL', 'Lanterns keep the dead away?');
  C.ots(G.player.a, bram, { side: 1, fov: 36, dolly: 0.6 });
  await say('BRAM', 'When the Hour stopped, the dead in our churchyard sat up and walked. We learned fast. Light holds them back.');
  await say('BRAM', 'But the lanterns gutter when the Toll comes.');
  C.ots(bram, G.player.a, { side: -1, fov: 36 });
  await say('CAEL', 'The Toll?');
  C.close(bram, { dist: 3.8, h: 1.9, fov: 30, dolly: 0.3 });
  await say('BRAM', 'A bell that isn\'t there. You\'ll hear it. Then they come.');
  await say('BRAM', 'We caught one of Gorm\'s red-cloaks skulking by the well. A Bellwright. Says the Hour is a man\'s doing, not the gods\'.');
  C.close(iso.a, { fov: 30, side: -0.5 });
  await say('ISOLDE', '...We shouldn\'t linger.');
  cine(false); C.obj('Speak with the prisoner (optional)');
  iso.follow = true;
  // ---------- prisoner (optional) ----------
  let toll = false, talking = false;
  const tollTimer = E.wait(26).then(() => E.until(() => !talking)).then(() => { toll = true; });
  const talkRook = interact(rook, 'Speak with the prisoner', 2.8).then(async () => {
    if (toll) return;
    talking = true;
    cine(true); iso.follow = false; P.a.lookAtNow(rook.pos);
    walkTo(iso.a, rook.pos.x - 2, rook.pos.z + 2.2).then(() => iso.a.lookAtNow(rook.pos));
    rook.lookAtNow(P.pos);
    C.close(rook, { fov: 32, h: 1.2, up: 0.2, side: 0.8 });
    await say('PRISONER', 'Water. Please, I...');
    await E.wait(0.3);
    rook.play('Sit_Floor_StandUp', { loop: false, force: true });
    await say('PRISONER', 'No. No, no, no. It\'s you.');
    C.ots(rook, P.a, { side: -1, fov: 34 });
    await say('PRISONER', 'The Stillborn Knight.');
    C.ots(P.a, rook, { side: 1, fov: 34 });
    await say('CAEL', 'You know me?');
    await say('PRISONER', 'Every Bellwright knows your face. Gorm drew it on every wall from here to Vael. You did this! You stopped the—');
    C.close(iso.a, { fov: 30 });
    await say('ISOLDE', 'That\'s enough.');
    C.close(rook, { fov: 32, h: 2, side: -0.6 });
    await say('PRISONER', 'Ask her who she rides for, knight. Go on. Ask her.');
    C.ots(P.a, iso.a, { side: -1, fov: 34 });
    await say('ISOLDE', 'He\'s raving. Forty days without sleep will do that.');
    rook.play('Sit_Floor_Idle');
    G.flags.metRook = true;
    cine(false); iso.follow = true; C.obj(null);
    talking = false; toll = true;
  });
  await Promise.race([tollTimer, talkRook.then(() => E.wait(4))]);
  G.interact = null; C.prompt(null);
  // ---------- THE TOLL ----------
  cine(true); iso.follow = false;
  AU.setMood('none');
  await E.wait(0.5);
  for (let i = 0; i < 3; i++) {
    AU.bell(0.8, 61.7);
    E.shake = 0.15;
    for (const l of L) { l.base *= 0.6; l.upd(); }
    for (const ll of w.lights) if (!L.some(l => l.rec === ll)) ll.base *= 0.7;
    if (i === 0) C.shot({ from: V3(-11.5, 1.6, 6.5), to: V3(-11, 2.2, 5.5), look: V3(-9.4, 3, 4.6), dur: 2.5, fov: 34 });
    if (i === 1) C.close(bram, { dist: 3.8, h: 1.9, fov: 30, dolly: 0.3 });
    if (i === 2) C.shot({ from: V3(0, 14, 30), to: V3(0, 18, 34), look: V3(0, 0, 0), dur: 3, fov: 50 });
    await E.wait(1.9);
  }
  E.scene.fog.density = 0.034;
  for (const l of L) l.upd();
  C.close(bram, { dist: 3.8, h: 1.9, fov: 34, side: -0.6 });
  await say('BRAM', 'The Toll! Everyone inside! Knight, keep the lanterns burning, or we\'re all dead!');
  for (const v of vill) drop(v); drop(bram);
  rook.visible = false; rook.root.visible = false;
  AU.setMood('combat');
  iso.fights = true;
  C.obj('Defend the lanterns');
  const lanternsAlive = () => L.filter(l => l.alive).length;
  let failed = false;
  await fight(async (ctx) => {
    for (const l of L) { l.alive = true; l.hp = 100; l.base = 11; l.gl.visible = true; l.upd(); }
    const wave = async (list) => {
      const out = [];
      for (const [t, toL] of list) {
        const a = rand(0, 6.28), r = rand(17, 21);
        const e = ctx.spawn(t, Math.sin(a) * r, Math.cos(a) * r, { rise: true });
        if (toL !== undefined) e.fixedTarget = L[toL];
        out.push(e); await ctx.wait(0.35);
      }
      return out;
    };
    C.obj('Defend the lanterns — wave 1 of 3');
    await wave([['minion', 0], ['minion', 1], ['minion'], ['minion', 2], ['minion']]);
    await ctx.until(() => !G.enemies.some(e => e.alive) || lanternsAlive() === 0);
    if (lanternsAlive() === 0) { G.player.die(); await ctx.wait(9); }
    await ctx.wait(1.5);
    C.obj('Defend the lanterns — wave 2 of 3'); AU.bell(0.5, 61.7);
    await wave([['rogue', 1], ['minion', 0], ['rogue'], ['minion', 2], ['minion'], ['mage']]);
    await ctx.until(() => !G.enemies.some(e => e.alive) || lanternsAlive() === 0);
    if (lanternsAlive() === 0) { G.player.die(); await ctx.wait(9); }
    await ctx.wait(1.5);
    C.obj('Defend the lanterns — wave 3 of 3'); AU.bell(0.7, 61.7);
    await wave([['warrior', 2], ['minion', 0], ['mage'], ['warrior'], ['rogue', 1], ['minion'], ['mage', 0]]);
    await ctx.until(() => !G.enemies.some(e => e.alive) || lanternsAlive() === 0);
    if (lanternsAlive() === 0) { G.player.die(); await ctx.wait(9); }
  }, { onRetry: () => { iso.a.pos.set(2, 0, 2); } });
  iso.fights = false;
  C.obj(null); AU.setMood('none');
  E.scene.fog.density = 0.026;
  for (const ll of w.lights) if (!L.some(l => l.rec === ll)) ll.base /= 0.343;
  for (const l of L) { l.base = 14; l.hp = 100; l.alive = true; l.gl.visible = true; l.upd(); }
  await E.wait(1.5);
  // ---------- the judgement ----------
  cine(true);
  placePlayer(0, 4.2, Math.PI);
  iso.a.pos.set(-2.4, 0, 5); iso.a.lookAtNow(V3(0, 0, 0)); iso.state = 'script';
  const bram2 = npc('Mage', 3.2, 2.6, { yaw: -2, tint: 0xa08a70, show: ['2H_Staff'] });
  const man = npc('Barbarian', -2.6, -1.4, { yaw: 1.6, tint: 0x8a7a68, hide: ['Barbarian_Hat'] });
  const crowd = [npc('Rogue', -4.5, 0.5, { yaw: 1.2, tint: 0xb8a088 }), npc('Knight', 4.6, -1, { yaw: -1.4, show: ['2H_Sword'], tint: 0x7a7468 }), npc('Rogue', 2.6, -3.4, { yaw: -0.4, tint: 0x9a8a9a })];
  rook.root.visible = true; rook.pos.set(0, w.h(0, 0), 1.2); rook.setYaw(0); rook.play('Sit_Floor_Idle');
  P.a.lookAtNow(rook.pos);
  AU.setMood('tension');
  C.shot({ from: V3(6, 2.4, 6), to: V3(5, 2.1, 5), look: V3(0, 1, 1.2), dur: 5, fov: 40, ease: t => t });
  await say('VILLAGER', 'He opened the gate! While you were out there bleeding for us, he opened the gate and let them in!');
  await say('VILLAGER', 'Gilly\'s boy is dead because of him.');
  C.ots(P.a, bram2, { side: -1, fov: 34 });
  await say('BRAM', 'In Hollowmere, the one who\'s wronged passes judgment.');
  await say('BRAM', 'But the Toll came here following you, knight. So the judgment is yours.');
  C.close(rook, { fov: 30, h: 1.25, up: 0.3, dist: 3.2, side: 0.5, dolly: 0.3 });
  await say('ROOK', 'Do it. Go on.');
  await say('ROOK', 'Gorm will ring the bell over your grave anyway. He\'s the only one of us who remembers what you did.');
  C.close(P.a, { fov: 30, dolly: 0.25 });
  AU.heartbeat();
  const pick = await C.choice('The Bellwright\'s fate', ['Spare him. Let him go.', 'Execute him.'], 14, 0);
  if (pick === 0) {
    G.flags.spareRook = true;
    C.ots(P.a, rook, { side: 1, fov: 34 });
    await say('CAEL', 'Get up.');
    rook.play('Sit_Floor_StandUp', { loop: false, force: true });
    await say('CAEL', 'Go back to Gorm. Tell him I\'m coming to ask him myself.');
    C.close(rook, { fov: 32, h: 1.25, up: 0.3, dist: 3.2, dolly: 0.3 });
    await say('ROOK', '...You\'re not what he said you\'d be.');
    walkTo(rook, 0, 30, { speed: 5 }).then(() => drop(rook));
    await E.wait(1.2);
    C.close(iso.a, { fov: 30, side: -0.5 });
    await say('ISOLDE', 'Mercy. Huh. Didn\'t have you down for that.');
    C.toast('Rook will remember that.');
  } else {
    G.flags.spareRook = false;
    C.close(P.a, { fov: 30, side: -0.6 });
    await say('CAEL', 'Look away, all of you.');
    C.shot({ from: V3(-6, 6, 10), to: V3(-7, 9, 12), look: V3(0, 5, -25), dur: 4, fov: 42 });
    await E.wait(0.9); AU.swing(true); await E.wait(0.15); AU.hit(false); AU.bell(0.3, 73);
    await E.wait(1.2);
    drop(rook);
    C.close(iso.a, { fov: 30, side: -0.5 });
    await say('ISOLDE', '...Well. That\'s one way to answer a question.');
    C.toast('Hollowmere will remember that.');
  }
  await E.wait(0.6);
  C.ots(P.a, bram2, { side: -1, fov: 36 });
  AU.setMood('sad');
  await say('BRAM', 'There are two horses in the stable. Take them. Take the Road of Bells to the Abbey of Hours.');
  await say('BRAM', 'The monks there kept the hours of the world, once. Maybe they can give us one back.');
  // memory flicker
  C.close(P.a, { fov: 28, dolly: 0.3 });
  await E.wait(0.8);
  E.flash(0.9); AU.bell(0.4, 220);
  await think('Count the bells with me, Papa.', { dur: 2.6 });
  P.a.play('Hit_A', { loop: false, force: true, speed: 0.5 });
  C.close(iso.a, { fov: 30 });
  await say('ISOLDE', 'Cael? You alright?');
  C.close(P.a, { fov: 30 });
  await say('CAEL', '...A girl\'s voice. Counting bells.');
  await say('ISOLDE', 'We\'re all hearing bells these days. Come on. Long road.');
  await C.fade(1, 2);
  for (const c of crowd) drop(c); drop(bram2); drop(man);
}

export const CHAPTERS = [
  { title: 'Prologue', run: prologue },
  { title: 'I. Lanternfall', run: ch1 },
  { title: 'II. The Road of Bells', run: CH2 },
  { title: 'III. The Abbey of Hours', run: CH3 },
  { title: 'IV. Brothers', run: CH4 },
  { title: 'V. The Still Hour', run: FINALE },
];
