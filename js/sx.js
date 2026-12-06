// story helpers
import { THREE, E, V3, clamp, angDiff, rand } from './engine.js';
import { Actor } from './actor.js';
import { World, glowTex } from './world.js';
import { G, Player, Ally, clearEnemies, snapCam, sparks, ring } from './combat.js';
import { C } from './cine.js';
import { AU } from './audio.js';
import { A } from './assets.js';

export { THREE, E, V3, C, AU, G, rand, clamp, sparks, ring };

G.npcs = [];
export function setWorld(cfg) {
  if (G.world) G.world.dispose();
  clearEnemies();
  for (const n of G.npcs) n.dispose(); G.npcs = [];
  for (const a of G.allies) a.a.dispose(); G.allies = [];
  G.hitTargets = null; G.interact = null; C.prompt(null); C.obj(null); C.boss(null);
  G.world = new World(cfg);
  if (!G.player) G.player = new Player();
  return G.world;
}
export function npc(model, x, z, o = {}) {
  const a = new Actor(model, o); a.pos.set(x, G.world.h(x, z) + (o.y || 0), z); if (o.yaw !== undefined) a.setYaw(o.yaw);
  a.play(o.anim || 'Idle'); a.frozenBy = o.resist ?? 0; G.npcs.push(a); return a;
}
export function ally(model, x, z, o = {}) {
  const al = new Ally(model, o); al.a.pos.set(x, G.world.h(x, z), z); if (o.yaw !== undefined) al.a.setYaw(o.yaw); al.a.play('Idle'); return al;
}
export function drop(actor) { const i = G.npcs.indexOf(actor); if (i >= 0) G.npcs.splice(i, 1); actor.dispose(); }
// walk an actor to a point (game time)
export function walkTo(a, x, z, o = {}) {
  const sp = o.speed ?? 2.3; const anim = o.anim ?? (sp > 3.5 ? 'Running_B' : 'Walking_A');
  a.play(anim, { speed: o.aspeed ?? (sp > 3.5 ? 0.85 : 1) });
  return new Promise(res => {
    const f = E.add((dt) => {
      if (!a.alive) { E.remove(f); res(); return; }
      const ldt = dt * a.timeFactor(); const t = V3(x, 0, z);
      const d = Math.hypot(x - a.pos.x, z - a.pos.z);
      if (d < 0.15) { E.remove(f); if (o.end !== false) a.play(o.end || 'Idle'); res(); return; }
      a.face(t, 8, ldt); a.pos.addScaledVector(V3(x - a.pos.x, 0, z - a.pos.z).normalize(), Math.min(d, sp * ldt));
      a.pos.y = G.world.h(a.pos.x, a.pos.z) + (o.y || 0);
    });
  });
}
export function turnTo(a, p, dur = 0.6) {
  return new Promise(res => {
    let t = 0; const f = E.add((dt) => { t += dt; a.face(p.pos || p, 7, dt); if (t >= dur) { E.remove(f); res(); } });
  });
}
export function cine(on) {
  C.letterbox(on); C.hud(!on); G.control = !on;
  if (on) { G.player.state = G.player.state === 'dead' ? 'dead' : 'free'; if (!E.stillOn) G.player.a.play('Idle'); C.prompt(null); }
  else { E.camMode = 'follow'; C.stop(); if (G.player.state === 'script') G.player.state = 'free'; }
}
export async function play() { E.camMode = 'follow'; C.stop(); cine(false); }
export function placePlayer(x, z, yaw) { G.player.setPos(x, z, yaw); G.camYaw = yaw; snapCam(); }

// objective marker: light pillar
export function marker(x, z, color = 0xffd890) {
  const geo = new THREE.CylinderGeometry(0.35, 0.9, 30, 16, 1, true); geo.translate(0, 15, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 } },
    vertexShader: 'varying float vY;void main(){vY=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 c;uniform float t;varying float vY;void main(){gl_FragColor=vec4(c,(1.-vY)*(.22+.08*sin(t*3.)));}' });
  const m = new THREE.Mesh(geo, mat); m.position.set(x, G.world.h(x, z), z); E.scene.add(m);
  const f = E.add((dt) => { mat.uniforms.t.value += dt; });
  return { remove() { E.scene.remove(m); E.remove(f); } };
}
export async function goal(x, z, r = 3, label, o = {}) {
  if (label) C.obj(label);
  const mk = o.marker === false ? null : marker(x, z);
  G.goalPos = { x, z };
  await E.until(() => G.player.a.dist(V3(x, 0, z)) < r);
  G.goalPos = null;
  if (mk) mk.remove();
}
export function interact(at, label, r = 2.6) {
  return new Promise(res => { G.interact = { at: at.pos || at, label, r, fn: res }; G._iNear = false; });
}
// light-weight timed subtitle sequence while playing
export async function talk(lines) { for (const l of lines) { if (typeof l === 'function') { await l(); continue; } await C.say(l[0], l[1], l[2] || {}); } }

// a bronze bell built on a lathe
export function makeBell(scale = 1, color = 0x8a6a3a) {
  const pts = [];
  const prof = [[0.0, 3.2], [0.55, 3.15], [0.9, 2.9], [1.05, 2.4], [1.1, 1.6], [1.25, 0.9], [1.55, 0.35], [1.75, 0.08], [1.8, 0], [1.66, 0.02], [1.45, 0.3], [1.15, 0.85], [0.98, 1.6], [0.92, 2.35], [0.78, 2.8], [0.4, 3.0], [0, 3.05]];
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 48);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  const clap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), m.material); clap.position.y = 0.4; g.add(clap);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6), m.material); rod.position.y = 1.7; g.add(rod);
  g.scale.setScalar(scale);
  return g;
}
// glowing orb (memory shard etc)
export function orb(x, y, z, color = 0xffd890, s = 1.6) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(s); E.scene.add(sp); G.world.objs.push(sp);
  const ph = Math.random() * 6; G.world.ups.push((dt) => { sp.scale.setScalar(s * (1 + Math.sin(E.time * 3 + ph) * 0.12)); });
  return sp;
}
// freeze an actor in a pose (for memories)
export function pose(model, x, z, yaw, clip, t = 0.5, o = {}) {
  const a = new Actor(model, o); a.pos.set(x, G.world.h(x, z) + (o.y || 0), z); a.setYaw(yaw);
  const act = a.play(clip, { loop: false, fade: 0 }); act.time = a.clipDur(clip) * t; a.mixer.update(0); act.paused = true;
  G.npcs.push(a); return a;
}
export function ghost(a, color = 0xffd890, op = 0.55) {
  for (const m of a.mats) { m.transparent = true; m.opacity = op; m.emissive.set(color).multiplyScalar(0.55); m.depthWrite = false; }
  a.flashA = 0; a.update = ((u) => function (dt) { this.mixer.update(dt * this.timeFactor()); })(a.update);
}
// save
export const SAVE = {
  get() { try { return JSON.parse(localStorage.getItem('stillhour') || 'null'); } catch (e) { return null; } },
  set(v) { try { localStorage.setItem('stillhour', JSON.stringify(v)); } catch (e) { } },
};
// horse helper
export function horse(x, z, yaw = 0) {
  const g = A.g.Horse; const root = g.scene.clone(true);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); o.material.color.multiplyScalar(0.32); o.material.roughness = 0.8; } });
  root.scale.setScalar(0.0135);
  const grp = new THREE.Group(); grp.add(root); grp.position.set(x, G.world.h(x, z), z); grp.rotation.y = yaw; E.scene.add(grp); G.world.objs.push(grp);
  const mixer = new THREE.AnimationMixer(root); const act = mixer.clipAction(g.animations[0]); act.play();
  const h = { g: grp, mixer, act, speed: 1 };
  G.world.ups.push((dt) => mixer.update(dt * h.speed * (E.stillOn ? 0 : 1)));
  return h;
}
export { Actor };
