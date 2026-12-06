import { THREE, E, start, V3 } from './engine.js';
import { loadAll } from './assets.js';
import { buildWorld, SPOTS } from './places.js';
import { SKY, MAP } from './world.js';
import { Player } from './player.js';
import { Horse } from './horse.js';
import { AU } from './audio.js';
import { C } from './cine.js';
import { G } from './combat.js';
import { STORY, SAVE } from './story.js';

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
  // Dime comes when called
  E.add(dt => {
    if (dime.rider || !dime.called) return;
    const t = dime.called.pos, d = dime.dist(t);
    if (d < 3.5) { dime.called = null; dime.drive(dt, 0, 0); AU.snort(); return; }
    const want = Math.atan2(t.x - dime.pos.x, t.z - dime.pos.z);
    const turn = Math.max(-1.5, Math.min(1.5, ((want - dime.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 2));
    dime.turnRate = turn; dime.drive(dt, d > 25 ? 8 : 4, turn);
  });
  $('loadtxt').textContent = ''; $('load').style.display = 'none';
  const pb = $('play'); pb.disabled = false; pb.textContent = (SAVE.get().chapter || SAVE.get().cp1) ? 'New game' : 'Play';
  if (SAVE.get().chapter || SAVE.get().cp1) { $('cont').style.display = ''; }
  if (sessionStorage.getItem('gc.retry')) { sessionStorage.removeItem('gc.retry'); $('cont').textContent = 'Retry from checkpoint'; $('cont').style.display = ''; pb.style.display = 'none'; }
  if (Q.get('test')) { $('menu').classList.add('off'); $('fade').style.opacity = 0; window.__READY = true; return; }
  window.__READY = true;
  const go = async (fresh) => {
    AU.init(); $('menu').classList.add('off'); E.wantLock = true;
    try { E.canvas.requestPointerLock(); } catch (_) {}
    if (fresh) SAVE.set({ chapter: 0, cp1: 0, honor: 0, flags: {} });
    await STORY.run(SAVE.get().chapter || 0);
  };
  pb.onclick = () => go(true); $('cont').onclick = () => go(false);
})();

// pause
function setPause(on) {
  if (E.camMode !== 'follow' && on && !E.paused) { /* allow pause in cutscenes too */ }
  E.paused = on; $('pause').classList.toggle('on', on);
  $('honor').textContent = STORY.honorLine ? STORY.honorLine() : '';
  if (on && document.pointerLockElement) document.exitPointerLock();
  if (!on && E.wantLock) { try { E.canvas.requestPointerLock(); } catch (_) {} }
}
addEventListener('keydown', e => { if ((e.key === 'Escape' || e.key === 'p') && $('menu').classList.contains('off')) setPause(!E.paused); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && E.wantLock && !E.paused && !E.selfUnlock && $('menu').classList.contains('off') && !$('choices').classList.contains('on')) setPause(true); E.selfUnlock = false; });
$('resume').onclick = () => setPause(false);
$('restartch').onclick = () => { setPause(false); location.reload(); };
$('retry').onclick = () => { $('dead').classList.remove('on'); STORY.retry && STORY.retry(); };
