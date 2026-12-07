import { THREE, E, V3, ease, clamp, BIND, K } from './engine.js';
const keys = h => h.replace(/\{(\w+)\}/g, (m, a) => a in BIND ? `<b>${K(a)}</b>` : m);
import { AU } from './audio.js';
import { ACTORS } from './actor.js';
import { HORSES } from './horse.js';
import { guard, newShot, clearTo } from './camguard.js';

const $ = id => document.getElementById(id);
const camLook = V3();
let shotFn = null;
const ray = new THREE.Raycaster();

export const C = {
  look: camLook,
  letterbox(on) { $('bars').classList.toggle('on', on); },
  async fade(to, dur = 1.2) { const f = $('fade'); f.style.transition = `opacity ${dur}s ease`; f.style.opacity = to; await E.waitReal(dur); },
  async card(n, t, s = '', hold = 4) {
    const c = $('card'); c.querySelector('.n').textContent = n; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s;
    c.classList.add('on'); await E.waitReal(hold); c.classList.remove('on'); await E.waitReal(1.6);
  },
  hud(on) { $('hud').classList.toggle('on', on); },
  obj(t) { const o = $('obj'); if (!t) { o.classList.remove('on'); return; } o.textContent = t; o.classList.add('on'); C._obj = t; },
  prompt(html) { const p = $('prompt'); if (!html) { p.classList.remove('on'); return; } p.innerHTML = keys(html); p.classList.add('on'); },
  hint(html, dur = 6) { const h = $('hint'); h.innerHTML = keys(html); h.classList.add('on'); clearTimeout(this._ht); this._ht = setTimeout(() => h.classList.remove('on'), dur * 1000); },
  toast(t, dur = 4) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('on'), dur * 1000); },
  // ----- dialogue -----
  // who: display name. o.a = speaking actor (looks at o.to, gestures). o.dur override. o.ambient = during gameplay (no skip, no wait unless o.wait)
  async say(who, text, o = {}) {
    const s = $('sub'); s.querySelector('.who').textContent = who || ''; s.querySelector('.line').textContent = text;
    s.classList.toggle('amb', !!o.ambient); s.classList.add('on');
    if (o.a) { if (o.to) o.a.lookAt(o.to, 1); if (o.gesture !== false && !o.a.ride && !o.a.busy) o.a.playUpper(o.gesture || 'Idle_Talking_Loop', { fade: 0.35 }); }
    if (window.__onSay) await window.__onSay(who, text);
    const dur = o.dur ?? Math.max(1.6, text.split(/\s+/).length * 0.32 + 0.9);
    let t = 0, skip = false;
    const f = E.add((dt, rdt) => { t += rdt; if (!o.ambient && t > 0.35 && (E.hit('skip') || E.hit('shoot') || E.hit('interact') || E.wasPressed('Enter'))) skip = true; });
    await E.until(() => skip || t >= dur);
    E.remove(f);
    if (o.a && o.gesture !== false && !o.a.ride && !o.a.busy) o.a.playUpper(o.a.layers.L.name, { fade: 0.4 });
    if (!o.keep) { s.classList.remove('on'); await E.waitReal(o.gap ?? 0.18); }
  },
  clearSub() { $('sub').classList.remove('on'); },
  async choice(q, opts, timeout = 0, def = 0) {
    if (document.pointerLockElement) { E.selfUnlock = true; document.exitPointerLock(); }
    const box = $('choices'); box.innerHTML = '';
    if (q) { const qd = document.createElement('div'); qd.className = 'q'; qd.textContent = q; box.appendChild(qd); }
    let pick = -1;
    opts.forEach((o, i) => { const b = document.createElement('button'); b.innerHTML = `<span class="k">${i + 1}</span>`; b.appendChild(document.createTextNode(o)); b.onclick = e => { e.stopPropagation(); pick = i; }; box.appendChild(b); });
    let bar = null; if (timeout) { const tm = document.createElement('div'); tm.className = 'timer'; bar = document.createElement('div'); tm.appendChild(bar); box.appendChild(tm); }
    box.classList.add('on'); AU.tick && AU.tick2();
    if (window.__onChoice) { const p = await window.__onChoice(q, opts); if (p != null) pick = p; }
    let t = 0;
    const f = E.add((dt, rdt) => { t += rdt; for (let i = 0; i < opts.length; i++) if (E.wasPressed(String(i + 1))) pick = i; if (bar) bar.style.width = Math.max(0, 100 - t / timeout * 100) + '%'; if (timeout && t >= timeout && pick < 0) pick = def; });
    await E.until(() => pick >= 0); E.remove(f);
    box.classList.remove('on'); await E.waitReal(0.3);
    return pick;
  },
  // ----- camera primitives -----
  cut(pos, look, fov) {
    E.camMode = 'cine'; shotFn = null; newShot();
    E.camera.position.copy(pos); camLook.copy(look); E.camera.lookAt(camLook);
    if (fov) { E.camera.fov = fov; E.camera.updateProjectionMatrix(); }
  },
  // move between framings; from/to/look may be functions (tracking)
  shot(o) {
    E.camMode = 'cine'; newShot();
    const dur = o.dur ?? 4, ez = o.ease || ease, v = x => typeof x === 'function' ? x() : x;
    const p0 = v(o.from).clone(), l0 = v(o.lf ?? o.look).clone(), f0 = o.fov0 ?? o.fov ?? E.camera.fov, f1 = o.fov ?? f0;
    let t = 0;
    return new Promise(res => {
      shotFn = (dt, rdt) => {
        t += o.real ? rdt : dt; const k = ez(clamp(t / dur, 0, 1));
        // moving endpoints (functions) are read every frame, so a tracking shot keeps up with people walking
        const a0 = typeof o.from === 'function' ? o.from() : p0, b0 = typeof (o.lf ?? o.look) === 'function' ? (o.lf ?? o.look)() : l0;
        const p1 = v(o.to ?? o.from), l1 = v(o.lt ?? o.look ?? o.lf);
        E.camera.position.lerpVectors(a0, p1, k); camLook.lerpVectors(b0, l1, k);
        E.camera.fov = f0 + (f1 - f0) * k; E.camera.updateProjectionMatrix();
        if (o.hand) { const s = o.hand; E.camera.position.x += Math.sin(E.time * 0.9) * 0.03 * s; E.camera.position.y += Math.sin(E.time * 1.3) * 0.02 * s; }
        E.camera.lookAt(camLook);
        if (t >= dur && !o.hold) { shotFn = null; res(); } else if (t >= dur) res();
      };
      if (o.noWait) res();
    });
  },
  // follow a moving subject (riding scenes): camera offset in subject's frame
  track(subject, off, lookOff = V3(0, 1.5, 0), fov = 45, o = {}) {
    E.camMode = 'cine'; newShot(); const cur = E.camera.position.clone(); let first = true;
    shotFn = (dt) => {
      const yaw = subject.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
      const want = V3(subject.pos.x + off.x * c + off.z * s, subject.pos.y + off.y, subject.pos.z - off.x * s + off.z * c);
      if (first) { cur.copy(want); first = false; } else cur.lerp(want, Math.min(1, dt * (o.stiff ?? 3)));
      const gy = E.world.height(cur.x, cur.z) + 0.6; if (cur.y < gy) cur.y = gy;
      E.camera.position.copy(cur); camLook.set(subject.pos.x + lookOff.x * c + lookOff.z * s, subject.pos.y + lookOff.y, subject.pos.z - lookOff.x * s + lookOff.z * c);
      E.camera.lookAt(camLook); E.camera.fov = fov; E.camera.updateProjectionMatrix();
    };
  },
  // ----- framing helpers (all use real head-bone positions) -----
  // close-up: camera in front of `a`, offset to the side, slightly above eye line. o.at = who they're talking to (camera sits near that line)
  close(a, o = {}) {
    const eye = a.headPos(), at = o.at && (o.at.pos || o.at); // `at` may be a person or a spot
    const f = at ? V3(at.x - a.pos.x, 0, at.z - a.pos.z).normalize() : a.forward();
    const right = V3(f.z, 0, -f.x); const dist = o.dist ?? 1.9, side = o.side ?? 0.45;
    const cands = [[side, 1], [side * 1.8, 1], [-side, 1], [side, 0.75], [-side * 1.8, 1], [side * 2.6, 0.9], [-side * 2.6, 0.9], [0.2, 0.6]];
    const pos = this.pick(cands.map(([sd, dm]) => eye.clone().addScaledVector(f, dist * dm).addScaledVector(right, sd).add(V3(0, o.up ?? 0.02, 0))), eye, [a]);
    const look = eye.clone().add(V3(0, -0.04, 0)).addScaledVector(right, -(o.frame ?? 0.1));
    if (o.dolly) return this.shot({ from: pos, to: pos.clone().lerp(eye, o.dolly), look, dur: o.dur ?? 6, fov: o.fov ?? 30, ease: t => t, noWait: true, hold: true, hand: 1 });
    this.cut(pos, look, o.fov ?? 30);
  },
  // over-the-shoulder: behind `a`'s shoulder looking at `b`'s face
  ots(a, b, o = {}) {
    const ha = a.headPos(), hb = b.headPos();
    // too far apart for a shoulder shot: the face would be tiny, so go in close on it instead
    if (!o.dolly && Math.hypot(hb.x - ha.x, hb.z - ha.z) > 3.4) return this.close(b, { at: a, fov: o.fov });
    const dir = V3(hb.x - ha.x, 0, hb.z - ha.z).normalize(); const right = V3(dir.z, 0, -dir.x);
    const sd = o.side ?? 1;
    const cands = [[0.55, 0.9], [0.75, 1.1], [0.45, 0.7], [-0.55, 0.9], [-0.75, 1.1], [1.0, 1.4]].map(([s, back]) =>
      ha.clone().addScaledVector(dir, -back).addScaledVector(right, s * sd).add(V3(0, o.up ?? 0.08, 0)));
    const pos = this.pick(cands, hb, [a, b]);
    const look = hb.clone().add(V3(0, -0.05, 0)).addScaledVector(right, 0.12 * sd);
    if (o.dolly) return this.shot({ from: pos, to: pos.clone().addScaledVector(dir, o.dolly), look, dur: o.dur ?? 6, fov: o.fov ?? 34, ease: t => t, noWait: true, hold: true, hand: 1 });
    this.cut(pos, look, o.fov ?? 34);
  },
  // two-shot from the side of the pair
  two(a, b, o = {}) {
    const ha = a.headPos(), hb = b.headPos(); const mid = ha.clone().lerp(hb, 0.5);
    const d = V3(hb.x - ha.x, 0, hb.z - ha.z); const span = d.length(); d.normalize(); const n = V3(d.z, 0, -d.x).multiplyScalar(o.side ?? 1);
    const dist = o.dist ?? Math.max(3.2, span * 1.9);
    const cands = [0, 0.35, -0.35, 0.7, -0.7].map(t => mid.clone().addScaledVector(n, dist * Math.cos(t)).addScaledVector(d, dist * Math.sin(t)).add(V3(0, o.up ?? 0.1, 0)));
    const pos = this.pick(cands, mid, [a, b]);
    const look = mid.clone().add(V3(0, o.lookDown ?? -0.25, 0));
    if (o.dolly) return this.shot({ from: pos, to: pos.clone().lerp(mid, o.dolly), look, dur: o.dur ?? 6, fov: o.fov ?? 36, ease: t => t, noWait: true, hold: true, hand: 1 });
    this.cut(pos, look, o.fov ?? 36);
  },
  // choose the first camera position with a clear view of target
  pick(cands, target, skip = []) {
    for (const c of cands) { const gy = E.world.height(c.x, c.z) + 0.4; if (c.y < gy) c.y = gy; if (!this.blocked(c, target, skip)) return c; }
    // every candidate is blocked: slide each one in toward the target until it clears, keep the one that stays furthest out
    let best = null, bk = 0;
    for (const c of cands) {
      for (let k = 0.85; k >= 0.3; k -= 0.11) {
        const q = target.clone().lerp(c, k); const gy = E.world.height(q.x, q.z) + 0.4; if (q.y < gy) q.y = gy;
        if (!this.blocked(q, target, skip)) { if (k > bk) { bk = k; best = q; } break; }
      }
    }
    return best || cands[0];
  },
  stop() { shotFn = null; },
  blocked(from, to, skip = []) {
    if (E.world.camClear && E.world.camClear(from, to) < 0.98) return true;
    if (!clearTo(to, from)) return true;
    // props and structures
    const d = to.clone().sub(from); const len = d.length(); ray.set(from, d.normalize()); ray.far = len - 0.25;
    if (ray.intersectObjects(E.world.blockers, false).length) return true;
    // terrain bump between
    for (let i = 1; i < 8; i++) { const p = from.clone().lerp(to, i / 8); if (E.world.height(p.x, p.z) > p.y - 0.1) return true; }
    // other characters (capsules)
    for (const ac of ACTORS) {
      if (skip.includes(ac) || !ac.root.visible) continue; const p = ac.pos;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14 * 0.95; const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
        if (Math.hypot(x - p.x, z - p.z) < 0.45 && y > p.y - 0.1 && y < p.y + 2.0) return true;
      }
    }
    // horses: a fat capsule along the body (head and neck included)
    for (const h of HORSES) {
      if (!h.root || !h.root.visible) continue; const f = h.forward(); const p = h.pos;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14 * 0.95; const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
        const dx = x - p.x, dz = z - p.z; const along = clamp(dx * f.x + dz * f.z, -1.1, 1.6);
        if (Math.hypot(dx - f.x * along, dz - f.z * along) < 0.55 && y > p.y + 0.3 && y < p.y + 2.3) return true;
      }
    }
    return false;
  },
  update(dt, rdt) { if (shotFn && E.camMode === 'cine') shotFn(dt, rdt); },
};
E.add((dt, rdt) => C.update(dt, rdt));
E.preRender = () => guard(camLook);

// soft key light that rides with the camera during cutscenes so faces read in shade and at night
const fill = new THREE.PointLight(0xffe6cc, 0, 14, 1.6); fill.userData.keep = true; E.scene.add(fill); let fillK = 0;
E.add((dt, rdt) => {
  fillK += ((E.camMode === 'cine' ? 1 : 0.35) - fillK) * Math.min(1, rdt * 3);
  // sit the light between camera and subject, nearer the subject, so a shoulder in the foreground doesn't blow out
  const toCam = E.camera.position.clone().sub(camLook); const dl = toCam.length();
  fill.position.copy(camLook).addScaledVector(toCam.normalize(), Math.min(2.6, dl * 0.7)).add(V3(0, 0.9, 0));
  fill.intensity = fillK * (E.fillMul ?? 9) * (E.camMode === 'cine' ? 1 : 0);
});
