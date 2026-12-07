import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export { THREE };
const canvas = document.createElement('canvas');
document.body.prepend(canvas);
// no MSAA on the canvas: the scene is drawn into the composer's targets, so it would only smooth the final full-screen quad
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR_MAX = Math.min(devicePixelRatio, 1.5); let prNow = PR_MAX;
renderer.setPixelRatio(prNow);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(0, 3, 8);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.6, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uStill: { value: 0 }, uSat: { value: 0.92 }, uVig: { value: 0.75 },
    uGrain: { value: 0.06 }, uCA: { value: 0.0015 }, uContrast: { value: 1.08 }, uTint: { value: new THREE.Color(1, 1, 1) },
    uLift: { value: new THREE.Color(0.0, 0.0, 0.0) }, uRed: { value: 0 }, uFlash: { value: 0 }, uMem: { value: 0 }
  },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime,uStill,uSat,uVig,uGrain,uCA,uContrast,uRed,uFlash,uMem;uniform vec3 uTint,uLift;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 uv=vUv;vec2 c=uv-.5;float r=length(c);
    uv+=c*uStill*.004*sin(r*40.-uTime*6.);
    float ca=uCA+uStill*.005+uRed*.004;
    vec3 col;col.r=texture2D(tDiffuse,uv+c*ca).r;col.g=texture2D(tDiffuse,uv).g;col.b=texture2D(tDiffuse,uv-c*ca).b;
    float l=dot(col,vec3(.299,.587,.114));
    col=mix(vec3(l),col,uSat);
    vec3 dl=vec3(l*.78,l*.95,l*1.12);
    col=mix(col,dl,uStill*.8);
    col*=1.-uStill*.08*step(.5,fract(vUv.y*240.+uTime*30.));
    col+=uStill*vec3(.05,.35,.4)*smoothstep(.45,.85,r)*(.6+.4*sin(uTime*9.));
    vec3 mem=vec3(l*1.1,l*1.0,l*.82);col=mix(col,mem,uMem*.7);
    col=(col-.5)*uContrast+.5;
    col=col*uTint+uLift;
    col=mix(col,vec3(.45,.02,.0),uRed*smoothstep(.25,.75,r));
    col+=uFlash;
    col*=1.-uVig*smoothstep(.32,.9,r);
    col+=(h(uv*vec2(1731.,977.)+fract(uTime*7.))-.5)*uGrain;
    gl_FragColor=vec4(max(col,0.),1.);}`
});
composer.addPass(grade);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ---------- input ----------
const input = { keys: {}, pressed: new Set(), mdx: 0, mdy: 0, lmb: false, rmb: false, locked: false, enabled: true, sens: 1 };
const down = k => { if (!input.keys[k]) input.pressed.add(k); input.keys[k] = true; };
export const keyOf = e => e.code && /^(Digit|Numpad)\d$/.test(e.code) ? e.code.slice(-1) : e.key.length === 1 ? e.key.toLowerCase() : e.key;
addEventListener('keydown', e => {
  const k = keyOf(e);
  if (k === ' ' || k === 'Tab') e.preventDefault();
  down(k);
});
addEventListener('keyup', e => { input.keys[keyOf(e)] = false; });
addEventListener('blur', () => { input.keys = {}; input.lmb = input.rmb = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('contextmenu', e => e.preventDefault());
let dragging = false;
const MB = ['LMB', 'MMB', 'RMB', 'M4', 'M5'];
canvas.addEventListener('mousedown', e => {
  const k = MB[e.button]; if (k) down(k);
  if (e.button === 0) input.lmb = true; if (e.button === 2) input.rmb = true;
  if (e.button === 1 || e.button > 2) e.preventDefault();
  dragging = true;
  if (E.wantLock && !input.locked) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
});
addEventListener('mouseup', e => {
  const k = MB[e.button]; if (k) input.keys[k] = false;
  if (e.button === 0) input.lmb = false; if (e.button === 2) input.rmb = false;
  dragging = false;
});
addEventListener('mousemove', e => {
  if (input.locked || dragging || E.freeLook) { input.mdx += e.movementX; input.mdy += e.movementY; }
});
document.addEventListener('pointerlockchange', () => { input.locked = document.pointerLockElement === canvas; });

// ---------- bindings ----------
export const ACTIONS = [
  ['fwd', 'Move forward', 'w'], ['back', 'Move back', 's'], ['left', 'Move left', 'a'], ['right', 'Move right', 'd'],
  ['sprint', 'Run / gallop', 'Shift'], ['crouch', 'Crouch', 'c'], ['interact', 'Interact, mount', 'f'],
  ['aim', 'Aim', 'RMB'], ['shoot', 'Shoot', 'LMB'], ['reload', 'Reload', 'r'], ['holster', 'Holster / draw', 'x'],
  ['swap', 'Switch gun', '2'], ['melee', 'Punch', 'v'], ['cover', 'Take cover', 'q'], ['deadline', 'Deadline (hold)', 'e'],
  ['mark', 'Mark target in Deadline', 'LMB'], ['whistle', 'Whistle for Dime', 'h'], ['skip', 'Skip a line', ' '],
];
const BKEY = 'gc_binds_v1';
export const BIND = {};
for (const [k, , d] of ACTIONS) BIND[k] = d;
try { Object.assign(BIND, JSON.parse(localStorage.getItem(BKEY) || '{}')); } catch (_) {}
export function saveBinds() { try { localStorage.setItem(BKEY, JSON.stringify(BIND)); } catch (_) {} }
export function resetBinds() { for (const [k, , d] of ACTIONS) BIND[k] = d; saveBinds(); }
const KN = { ' ': 'Space', LMB: 'Left click', RMB: 'Right click', MMB: 'Middle click', M4: 'Mouse 4', M5: 'Mouse 5', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Control: 'Ctrl' };
export const keyName = k => KN[k] || (k && k.length === 1 ? k.toUpperCase() : k || '—');
export const K = act => keyName(BIND[act]);

// ---------- engine object ----------
export const E = {
  THREE, renderer, scene, camera, composer, bloom, grade, input, canvas,
  time: 0, dt: 0, gdt: 0, timeScale: 1, slowT: 0, slowScale: 1,
  still: 0, // 0..1 visual amount
  stillOn: false,
  updaters: new Set(),
  shake: 0, wantLock: false, freeLook: true, paused: false,
  camMode: 'follow', // follow | cine
  add(fn) { this.updaters.add(fn); return fn; },
  remove(fn) { this.updaters.delete(fn); },
  slowmo(scale, dur) { this.slowScale = scale; this.slowT = dur; },
  wasPressed(k) { return input.pressed.has(k); },
  held(act) { return !!input.keys[BIND[act]]; },
  hit(act) { return input.pressed.has(BIND[act]); },
  consume(act) { input.pressed.delete(BIND[act]); },
  flash(a = 0.6) { grade.uniforms.uFlash.value = Math.max(grade.uniforms.uFlash.value, a); },
  hurtFx(a = 0.7) { grade.uniforms.uRed.value = Math.max(grade.uniforms.uRed.value, a); },
};

// wait helpers that respect game time (paused => halts)
const waiters = [];
E.wait = (s) => new Promise(res => waiters.push({ t: s, res, real: false }));
E.waitReal = (s) => new Promise(res => waiters.push({ t: s, res, real: true }));
E.until = (fn, timeout = 0) => new Promise(res => { let t = 0; const f = (dt) => { t += dt || 0; if (fn() || (timeout && t >= timeout)) { E.remove(f); res(); } }; E.add(f); }); // optional timeout in game seconds

const clock = new THREE.Clock();
// dynamic resolution: drop the render scale when frames run long, raise it again when there is headroom
let frEMA = 16, lastNow = 0, slowFor = 0, fastFor = 0;
function autoRes() {
  const now = performance.now(), ms = lastNow ? now - lastNow : 16; lastNow = now;
  if (E.fixedDt || E.renderEvery || ms > 250) return; // tests, or a tab that was hidden
  frEMA += (ms - frEMA) * 0.05;
  if (frEMA > 24) { slowFor += ms; fastFor = Math.min(fastFor, 0); } else if (frEMA < 18.5) { fastFor += ms; slowFor = 0; } else { slowFor = 0; fastFor = Math.min(fastFor, 0); }
  let pr = prNow;
  if (slowFor > 1500 && prNow > 0.6) { pr = Math.max(0.6, prNow - 0.15); slowFor = 0; fastFor = -20000; } // don't bounce straight back up
  else if (fastFor > 8000 && prNow < PR_MAX) { pr = Math.min(PR_MAX, prNow + 0.1); fastFor = 0; }
  if (pr !== prNow) { prNow = pr; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); frEMA = 18; }
}
function loop() {
  requestAnimationFrame(loop);
  let rdt = Math.min(clock.getDelta(), 0.05); if (E.fixedDt) rdt = E.fixedDt;
  if (E.paused) { input.pressed.clear(); input.mdx = input.mdy = 0; composer.render(); return; }
  if (E.slowT > 0) { E.slowT -= rdt; if (E.slowT <= 0) E.slowScale = 1; }
  E.timeScale = E.slowScale;
  E.rdt = rdt;
  E.dt = rdt * E.timeScale;
  E.time += E.dt;
  for (let i = waiters.length - 1; i >= 0; i--) {
    const w = waiters[i]; w.t -= w.real ? rdt : E.dt;
    if (w.t <= 0) { waiters.splice(i, 1); w.res(); }
  }
  for (const f of [...E.updaters]) { try { f(E.dt, rdt); } catch (e) { console.error(e); showErr(e); } }
  // post fx decay
  const g = grade.uniforms;
  g.uTime.value += rdt;
  g.uFlash.value *= Math.pow(0.02, rdt);
  g.uRed.value *= Math.pow(0.15, rdt);
  E.still += ((E.stillOn ? 1 : 0) - E.still) * Math.min(1, rdt * 6);
  g.uStill.value = E.still;
  if (E.preRender) { try { E.preRender(E.dt, rdt); } catch (e) { console.error(e); showErr(e); } }
  // camera shake
  if (E.shake > 0.001) {
    const s = E.shake;
    camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; camera.position.z += (Math.random() - .5) * s * .5;
    E.shake *= Math.pow(0.004, rdt);
  }
  E.frame = (E.frame || 0) + 1;
  autoRes();
  if (!E.renderEvery || E.forceRender || E.frame % E.renderEvery === 0) { composer.render(); E.forceRender = false; }
  input.pressed.clear(); input.mdx = 0; input.mdy = 0;
}
export function start() { loop(); }

function showErr(e) {
  const el = document.getElementById('err');
  if (el && !el.textContent) el.textContent = String(e && e.stack || e).slice(0, 600);
}
addEventListener('error', e => showErr(e.error || e.message));
addEventListener('unhandledrejection', e => showErr(e.reason));

// ---------- math helpers ----------
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
export const rand = (a, b) => a + Math.random() * (b - a);
