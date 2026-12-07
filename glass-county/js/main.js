import { THREE, E, start, V3, ACTIONS, BIND, keyName, keyOf, saveBinds, resetBinds } from './engine.js';
import { loadAll } from './assets.js';
import { buildWorld, SPOTS } from './places.js';
import { SKY, MAP } from './world.js';
import { Player } from './player.js';
import { Horse } from './horse.js';
import { Mover } from './nav.js';
import { AU } from './audio.js';
import { C } from './cine.js';
import { G } from './combat.js';
import { STORY, SAVE, CHAPTERS, reached, jumpTo } from './story.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
window.E = E; window.G = G; window.C = C; window.SKY = SKY; window.SPOTS = SPOTS; window.MAP = MAP; window.AU = AU;
start();

(async () => {
  await loadAll(p => { $('loadbar').style.width = (p * 85) + '%'; });
  $('loadtxt').textContent = 'BUILDING THE BASIN';
  await new Promise(r => setTimeout(r, 30));
  buildWorld(p => { $('loadbar').style.width = (85 + p * 15) + '%'; });
  const P = new Player(); window.P = P;
  const dime = new Horse({ name: 'Dime', coat: 'dime', machineLeg: true, blanket: 0x2a4a5a }); window.DIME = dime;
  P.horse = dime;
  dime.onStep = (h, v) => AU.hoof(v > 6 ? 1.3 : 0.8, h.pos.distanceTo(E.camera.position));
  // Dime comes when called (routes round buildings and walls)
  const dimeNav = new Mover(0.9);
  E.add(dt => {
    if (dime.rider || !dime.called) return;
    const t = dime.called.pos, d = dime.dist(t);
    if (d < 3.5) { dime.called = null; dimeNav.reset(); dime.drive(dt, 0, 0); AU.snort(); return; }
    const s = dimeNav.target(dime.pos, t, dt); dimeNav.unstick(dime.pos, d > 25 ? 8 : 4, dt, t);
    const want = Math.atan2(s.x - dime.pos.x, s.z - dime.pos.z);
    const turn = Math.max(-1.5, Math.min(1.5, ((want - dime.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 2));
    dime.turnRate = turn; dime.drive(dt, d > 25 ? 8 : 4, turn);
  });
  $('loadtxt').textContent = ''; $('load').style.display = 'none';
  const pb = $('play'); pb.disabled = false; pb.textContent = (SAVE.get().chapter || SAVE.get().cp1) ? 'New game' : 'Play';
  if (SAVE.get().chapter || SAVE.get().cp1) { $('cont').style.display = ''; }
  if (sessionStorage.getItem('gc.jump')) { $('cont').textContent = 'Start Chapter ' + sessionStorage.getItem('gc.jump'); sessionStorage.removeItem('gc.jump'); }
  if (sessionStorage.getItem('gc.retry')) { sessionStorage.removeItem('gc.retry'); $('cont').textContent = 'Retry from checkpoint'; $('cont').style.display = ''; pb.style.display = 'none'; }
  if (Q.get('test')) { $('menu').classList.add('off'); $('fade').style.opacity = 0; window.__READY = true; return; }
  window.__READY = true;
  let started = false;
  const go = async (fresh) => {
    // a second start (from the end screen) gets a clean page: the old chapter's world is still loaded
    if (started) { if (fresh) SAVE.set({ chapter: 0, cp1: 0, honor: 0, flags: {} }); sessionStorage.setItem('gc.jump', CHAPTERS[SAVE.get().chapter || 0][0]); location.reload(); return; }
    started = true;
    AU.init(); $('menu').classList.add('off'); E.wantLock = true;
    try { E.canvas.requestPointerLock(); } catch (_) {}
    if (fresh) SAVE.set({ chapter: 0, cp1: 0, honor: 0, flags: {} });
    await STORY.run(SAVE.get().chapter || 0);
  };
  pb.onclick = () => go(true); $('cont').onclick = () => go(false);
  // chapter select: any chapter this save has reached
  const cb = $('chap'), cs = $('chsel');
  if (reached() > 0 && pb.style.display !== 'none') cb.style.display = '';
  const showPick = on => { $('menu').classList.toggle('pick', on); cs.classList.toggle('on', on); };
  cb.onclick = () => {
    cs.innerHTML = ''; const top = reached();
    CHAPTERS.forEach(([n, t], i) => {
      const r = document.createElement('div'); r.className = 'row' + (i > top ? ' lock' : '');
      const k = document.createElement('i'); k.textContent = n; r.appendChild(k); r.appendChild(document.createTextNode(i > top ? '—' : t));
      if (i <= top) r.onclick = () => { showPick(false); jumpTo(i); go(false); };
      cs.appendChild(r);
    });
    const b = document.createElement('div'); b.className = 'back'; b.textContent = 'Back'; b.onclick = () => showPick(false); cs.appendChild(b);
    showPick(true);
  };
})();

// pause
// controls / rebinding
let waitAct = null, boundAt = 0;
function drawKeys() {
  const box = $('keys'); box.innerHTML = '';
  const use = {}; for (const [k] of ACTIONS) if (k !== 'mark' && k !== 'skip') (use[BIND[k]] = use[BIND[k]] || []).push(k);
  for (const [k, label] of ACTIONS) {
    const d = document.createElement('div'); const b = document.createElement('b');
    b.textContent = waitAct === k ? 'press…' : keyName(BIND[k]);
    if (k !== 'mark' && k !== 'skip' && use[BIND[k]].length > 1) { b.className = 'dup'; d.title = 'Also used by another control'; }
    d.appendChild(b); d.appendChild(document.createTextNode(' ' + label));
    if (waitAct === k) d.className = 'wait';
    d.onclick = e => { e.stopPropagation(); if (performance.now() - boundAt < 400) return; waitAct = k; drawKeys(); };
    box.appendChild(d);
  }
  const m = document.createElement('div'); m.innerHTML = '<b>Mouse</b> look'; m.style.cursor = 'default'; box.appendChild(m);
  const pz = document.createElement('div'); pz.innerHTML = '<b>Esc</b> pause'; pz.style.cursor = 'default'; box.appendChild(pz);
}
function bindTo(key) { if (!waitAct) return; BIND[waitAct] = key; saveBinds(); waitAct = null; boundAt = performance.now(); drawKeys(); }
addEventListener('keydown', e => {
  if (!waitAct) return; e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { waitAct = null; drawKeys(); return; }
  bindTo(keyOf(e));
}, true);
addEventListener('mousedown', e => {
  if (!waitAct) return;
  if (e.target.tagName === 'BUTTON') { waitAct = null; drawKeys(); return; }
  const k = ['LMB', 'MMB', 'RMB', 'M4', 'M5'][e.button]; if (!k) return;
  e.preventDefault(); e.stopImmediatePropagation(); bindTo(k);
}, true);
$('resetkeys').onclick = () => { resetBinds(); waitAct = null; drawKeys(); };
drawKeys();

function setPause(on) {
  if (E.camMode !== 'follow' && on && !E.paused) { /* allow pause in cutscenes too */ }
  E.paused = on; $('pause').classList.toggle('on', on); waitAct = null; drawKeys();
  $('honor').textContent = STORY.honorLine ? STORY.honorLine() : '';
  if (on && document.pointerLockElement) document.exitPointerLock();
  if (!on && E.wantLock) { try { E.canvas.requestPointerLock(); } catch (_) {} }
}
addEventListener('keydown', e => { if ((e.key === 'Escape' || (e.key === 'p' && !Object.values(BIND).includes('p'))) && $('menu').classList.contains('off')) setPause(!E.paused); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && E.wantLock && !E.paused && !E.selfUnlock && $('menu').classList.contains('off') && !$('choices').classList.contains('on')) setPause(true); E.selfUnlock = false; });
$('resume').onclick = () => setPause(false);
$('restartch').onclick = () => { setPause(false); location.reload(); };
$('retry').onclick = () => { $('dead').classList.remove('on'); STORY.retry && STORY.retry(); };
