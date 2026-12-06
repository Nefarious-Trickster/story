import { E, start } from './engine.js';
import { loadAll } from './assets.js';
import { AU } from './audio.js';
import { G } from './combat.js';
import { SAVE } from './sx.js';
import { CHAPTERS } from './story.js';

const $ = id => document.getElementById(id);
start();
let running = false;

loadAll(p => { $('load').firstElementChild.style.width = (p * 100) + '%'; })
  .then(() => {
    $('bNew').disabled = false; $('bNew').textContent = 'Begin';
    $('loadt').textContent = ''; $('load').style.visibility = 'hidden';
    const s = SAVE.get(); if (s && s.ch > 0) { $('bCont').style.display = ''; $('bCont').textContent = 'Continue — ' + (CHAPTERS[s.ch]?.title || ''); }
    let auto = null; try { auto = sessionStorage.getItem('stillhour_auto'); sessionStorage.removeItem('stillhour_auto'); } catch (e) { }
    if (auto !== null && s) begin(s.ch, s.flags);
  })
  .catch(e => { $('loadt').textContent = 'Failed to load: ' + e; });

$('bNew').onclick = () => begin(0, {});
$('bCont').onclick = () => { const s = SAVE.get(); begin(s.ch, s.flags || {}); };

async function begin(ch, flags) {
  if (running) return; running = true;
  AU.init();
  G.flags = { ...flags };
  $('title').classList.add('off');
  E.wantLock = true;
  for (let i = ch; i < CHAPTERS.length; i++) {
    SAVE.set({ ch: i, flags: G.flags });
    await CHAPTERS[i].run();
    window.__chDone = true; if (window.__only) return;
  }
}
window.__go = (ch, flags = {}) => begin(ch, flags);
window.__G = G; window.__E = E;

// pause
function setPause(on) {
  if (!running) return;
  E.paused = on; $('pause').classList.toggle('on', on);
  if (AU.ctx) on ? AU.ctx.suspend() : AU.ctx.resume();
}
let lastAutoPause = 0;
addEventListener('keydown', e => { if ((e.key === 'Escape' && performance.now() - lastAutoPause > 400) || e.key === 'p' || e.key === 'P') setPause(!E.paused); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && running && G.control && !E.paused && !E.selfUnlock) { setPause(true); lastAutoPause = performance.now(); } E.selfUnlock = false; });
$('bRes').onclick = () => setPause(false);
$('bRestart').onclick = () => { try { sessionStorage.setItem('stillhour_auto', '1'); } catch (e) { } location.reload(); };
$('bAgain').onclick = () => location.reload();
