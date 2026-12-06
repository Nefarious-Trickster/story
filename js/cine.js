import { THREE, E, V3, ease, clamp } from './engine.js';
import { AU } from './audio.js';

const $ = id => document.getElementById(id);
const camLook = V3();
let shotFn = null;

export const C = {
  look: camLook,
  letterbox(on) { $('bars').classList.toggle('on', on); },
  async fade(to, dur = 1.2) {
    const f = $('fade'); f.style.transition = `opacity ${dur}s ease`; f.style.opacity = to; await E.waitReal(dur);
  },
  async card(n, t, s = '', hold = 4) {
    const c = $('card'); c.querySelector('.n').textContent = n; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s;
    c.classList.add('on'); await E.waitReal(hold); c.classList.remove('on'); await E.waitReal(1.6);
  },
  hud(on) { $('hud').classList.toggle('on', on); },
  obj(t) { const o = $('obj'); if (!t) { o.classList.remove('on'); return; } o.textContent = t; o.classList.add('on'); },
  prompt(html, big = false) { const p = $('prompt'); if (!html) { p.classList.remove('on'); return; } p.innerHTML = html; p.classList.toggle('big', big); p.classList.add('on'); },
  toast(t, dur = 4) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('on'), dur * 1000); },
  boss(name, frac) { const b = $('boss'); if (name === null) { b.classList.remove('on'); return; } if (name) b.querySelector('.n').textContent = name; b.querySelector('.fill').style.width = (clamp(frac ?? 1, 0, 1) * 100) + '%'; b.classList.add('on'); },
  // ----- dialogue -----
  async say(who, text, o = {}) {
    const s = $('sub'); s.querySelector('.who').textContent = who || ''; s.querySelector('.line').textContent = text;
    s.classList.toggle('thought', !!o.thought); s.classList.add('on');
    const dur = o.dur ?? Math.max(2.2, text.length * 0.058 + 0.8);
    let t = 0, skip = false;
    const f = E.add((dt, rdt) => { t += rdt; if (t > 0.45 && (E.wasPressed('LMB') || E.wasPressed('Enter') || E.wasPressed('f'))) skip = true; });
    await E.until(() => skip || t >= dur);
    E.remove(f);
    if (!o.keep) { s.classList.remove('on'); await E.waitReal(0.28); }
  },
  clearSub() { $('sub').classList.remove('on'); },
  async choice(q, opts, timeout = 0, def = 0) {
    if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
    const box = $('choices'); box.innerHTML = '';
    const qd = document.createElement('div'); qd.className = 'q'; qd.textContent = q; box.appendChild(qd);
    let pick = -1;
    opts.forEach((o, i) => {
      const b = document.createElement('button'); b.innerHTML = `<span class="k">${i + 1}</span>`; b.appendChild(document.createTextNode(o));
      b.onclick = (e) => { e.stopPropagation(); pick = i; }; box.appendChild(b);
    });
    let bar = null;
    if (timeout) { const tm = document.createElement('div'); tm.className = 'timer'; bar = document.createElement('div'); tm.appendChild(bar); box.appendChild(tm); }
    box.classList.add('on'); AU.tick2();
    let t = 0;
    const f = E.add((dt, rdt) => {
      t += rdt; for (let i = 0; i < opts.length; i++) if (E.wasPressed(String(i + 1))) pick = i;
      if (bar) bar.style.width = Math.max(0, 100 - t / timeout * 100) + '%';
      if (timeout && t >= timeout && pick < 0) pick = def;
    });
    await E.until(() => pick >= 0); E.remove(f);
    box.classList.remove('on'); AU.tick2();
    await E.waitReal(0.35);
    return pick;
  },
  // ----- camera -----
  cut(pos, look, fov) {
    E.camMode = 'cine'; shotFn = null;
    E.camera.position.copy(pos); camLook.copy(look); E.camera.lookAt(camLook);
    if (fov) { E.camera.fov = fov; E.camera.updateProjectionMatrix(); }
  },
  // animate camera between two framings. from/to positions, lf/lt look targets. Can be functions returning vectors (for tracking)
  shot(o) {
    E.camMode = 'cine';
    const dur = o.dur ?? 4, ez = o.ease || ease;
    const v = x => typeof x === 'function' ? x() : x;
    const p0 = v(o.from).clone(), l0 = v(o.lf ?? o.look).clone();
    const f0 = o.fov0 ?? E.camera.fov, f1 = o.fov ?? f0;
    let t = 0;
    return new Promise(res => {
      shotFn = (dt, rdt) => {
        t += o.real ? rdt : dt; const k = ez(clamp(t / dur, 0, 1));
        const p1 = v(o.to ?? o.from), l1 = v(o.lt ?? o.look ?? o.lf);
        E.camera.position.lerpVectors(p0, p1, k); camLook.lerpVectors(l0, l1, k);
        E.camera.fov = f0 + (f1 - f0) * k; E.camera.updateProjectionMatrix();
        if (o.hand) { const s = o.hand; E.camera.position.x += Math.sin(E.time * 0.9) * 0.04 * s; E.camera.position.y += Math.sin(E.time * 1.3) * 0.03 * s; }
        E.camera.lookAt(camLook);
        if (t >= dur) { if (!o.hold) shotFn = null; res(); }
      };
      if (o.noWait) res();
    });
  },
  // orbit around a point
  orbit(c, r, h, a0, a1, dur, o = {}) {
    E.camMode = 'cine'; let t = 0;
    return new Promise(res => {
      shotFn = (dt) => {
        t += dt; const k = (o.ease || ease)(clamp(t / dur, 0, 1)); const a = a0 + (a1 - a0) * k;
        const cc = typeof c === 'function' ? c() : c;
        E.camera.position.set(cc.x + Math.sin(a) * r, cc.y + h + (o.dh || 0) * k, cc.z + Math.cos(a) * r);
        camLook.copy(cc).add(o.lookOff || V3(0, 1.4, 0)); E.camera.lookAt(camLook);
        if (o.fov) { E.camera.fov = o.fov; E.camera.updateProjectionMatrix(); }
        if (t >= dur) { if (!o.hold) shotFn = null; res(); }
      };
    });
  },
  // two-shot over the shoulder of a onto b
  ots(a, b, o = {}) {
    const side = (o.side ?? 1) * 1.9, dist = o.dist ?? 3.5, h = o.h ?? 2.3;
    const pa = a.pos, pb = b.pos; const dir = V3(pb.x - pa.x, 0, pb.z - pa.z).normalize(); const right = V3(dir.z, 0, -dir.x);
    const look = pb.clone().add(V3(0, (o.lookH ?? 1.65) * (b.root.scale.y || 1), 0));
    let pos = null;
    for (const [sm, dm] of [[1, 1], [1.7, 1], [1, 0.7], [-1, 1], [2.4, 0.8]]) {
      const c = pa.clone().addScaledVector(dir, -dist * dm).addScaledVector(right, side * 0.9 * sm).add(V3(0, h, 0));
      if (!pos) pos = c; if (!this.blocked(c, look, [a, b])) { pos = c; break; }
    }
    if (o.dolly) return this.shot({ from: pos, to: pos.clone().addScaledVector(dir, o.dolly), look, dur: o.dur ?? 6, fov: o.fov ?? 38, fov0: o.fov ?? 38, ease: t => t, noWait: true, hold: true, hand: 1 });
    this.cut(pos, look, o.fov ?? 38);
  },
  // close-up on an actor's face
  close(a, o = {}) {
    const f = a.forward(); const right = V3(f.z, 0, -f.x); const sc = a.root.scale.y;
    const eye = a.pos.clone().add(V3(0, (o.h ?? 1.72) * sc, 0));
    const sd = o.side ?? 0.6, sd0 = Math.abs(sd) < 0.3 ? 0.6 : sd;
    let pos = null;
    for (const [s2, dm] of [[sd, 1], [sd0 * 1.8, 1], [-sd0 * 1.8, 1], [sd0 * 1.4, 0.7], [-sd0 * 1.4, 0.7], [sd0 * 3, 0.85], [-sd0 * 3, 0.85], [sd * 0.6, 0.5], [sd0, 0.4]]) {
      const c = eye.clone().addScaledVector(f, (o.dist ?? 3.2) * sc * dm).addScaledVector(right, s2 * sc).add(V3(0, (o.up ?? 0.12) * sc, 0));
      if (!pos) pos = c; if (!this.blocked(c, eye, [a])) { pos = c; break; }
    }
    if (o.dolly) return this.shot({ from: pos, to: pos.clone().addScaledVector(f, -o.dolly), look: eye, dur: o.dur ?? 6, fov: o.fov ?? 32, fov0: o.fov ?? 32, ease: t => t, noWait: true, hold: true, hand: 1 });
    this.cut(pos, eye, o.fov ?? 32);
  },
  stop() { shotFn = null; },
  // is the line from camera to target blocked by another character?
  actors: null,
  geom: null,
  blocked(from, to, skip) {
    if (this.geom && this.geom(from, to)) return true;
    const list = this.actors ? this.actors() : [];
    for (const ac of list) {
      if (!ac || skip.includes(ac) || !ac.root || !ac.root.visible) continue;
      const sc = ac.root.scale.y || 1, p = ac.pos;
      for (let i = 0; i <= 12; i++) {
        const t = i / 12 * 0.9; const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
        if (Math.hypot(x - p.x, z - p.z) < 0.8 * sc && y > p.y - 0.1 && y < p.y + 2.6 * sc) return true;
      }
    }
    return false;
  },
  update(dt, rdt) { if (shotFn && E.camMode === 'cine') shotFn(dt, rdt); },
};
E.add((dt, rdt) => C.update(dt, rdt));
