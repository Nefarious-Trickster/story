import { E } from './engine.js';
// Save data and chapter runner. Chapters live in chN.js and are loaded on demand.
const KEY = 'glasscounty.save';
export const SAVE = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } },
  set(o) { const s = { ...this.get(), ...o }; localStorage.setItem(KEY, JSON.stringify(s)); return s; },
};
export const CHAPTERS = [['I', 'Night Bell'], ['II', 'Lowgate'], ['III', 'Camp'], ['IV', 'The Rows'], ['V', 'The Rat'], ['VI', 'Outside'], ['VII', 'Clearance'], ['VIII', 'The Last Row']];
// how far this save has got (older saves only know their current chapter)
export function reached() { const s = SAVE.get(); return s.finished ? CHAPTERS.length - 1 : Math.max(s.reached || 0, s.chapter || 0); }
// start chapter i over, with the choices that were made before it
export function jumpTo(i) {
  const s = SAVE.get(); const st = (s.starts || {})[i] || (i === 0 ? { honor: 0, flags: {} } : { honor: s.honor || 0, flags: s.flags || {} });
  const cps = {}; for (let k = 1; k <= CHAPTERS.length; k++) cps['cp' + k] = 0;
  SAVE.set({ ...cps, chapter: i, honor: st.honor, flags: { ...st.flags } });
}
export const STORY = {
  honor: 0, flags: {},
  retry() { sessionStorage.setItem('gc.retry', '1'); location.reload(); },
  checkpoint(key, i) { SAVE.set({ [key]: i, honor: this.honor, flags: this.flags }); },
  honorLine() { const h = this.honor; return h > 4 ? 'People in the Basin speak well of you.' : h > 1 ? 'You have a decent name.' : h < -3 ? 'People keep their distance.' : h < 0 ? 'Some people have doubts about you.' : 'Nobody has made up their mind about you yet.'; },
  async run(ch = 0) {
    const s = SAVE.get(); this.honor = s.honor || 0; this.flags = s.flags || {};
    const CH = [() => import('./ch1.js'), () => import('./ch2.js'), () => import('./ch3.js'), () => import('./ch4.js'), () => import('./ch5.js'), () => import('./ch6.js'), () => import('./ch7.js'), () => import('./ch8.js')];
    for (let i = ch; i < CH.length; i++) { const sv = SAVE.get(); SAVE.set({ chapter: i, reached: Math.max(sv.reached || 0, i), starts: { ...(sv.starts || {}), [i]: { honor: this.honor, flags: JSON.parse(JSON.stringify(this.flags)) } } }); if (i > 0 || this.flags.deadline || (s.cp1 || 0) > 4) { this.flags.deadline = true; if (window.P) window.P.dl.unlocked = true; } const m = await CH[i](); await m.default(this); SAVE.set({ chapter: i + 1, honor: this.honor, flags: this.flags }); }
    SAVE.set({ finished: true, reached: CH.length - 1 });
    document.getElementById('menu').classList.remove('off');
    document.querySelector('#menu .tag').textContent = 'The end. Thanks for playing.';
    document.getElementById('play').textContent = 'Start over'; document.getElementById('cont').style.display = 'none'; document.getElementById('chap').style.display = '';
    await new Promise(() => {});
  },
};
