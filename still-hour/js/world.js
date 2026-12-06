import { THREE, E, V3, clamp, rand } from './engine.js';
import { prop } from './assets.js';

// ---------- noise ----------
function hash(x, z, s) { const n = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, s = 0, oct = 4) { let f = 0, a = 0.5, fr = 1; for (let i = 0; i < oct; i++) { f += a * vnoise(x * fr, z * fr, s + i * 13); fr *= 2.03; a *= 0.5; } return f; }
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const SKY_VS = `varying vec3 vDir;void main(){vDir=normalize((modelMatrix*vec4(position,0.)).xyz);vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);gl_Position=p.xyww;}`;
const SKY_FS = `uniform vec3 top,mid,hor,sunC,sunDir;uniform float sunSize,time,stars,clouds,still;varying vec3 vDir;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.1;a*=.5;}return s;}
void main(){vec3 d=normalize(vDir);float y=d.y;
 vec3 c=mix(hor,mid,smoothstep(-.02,.18,y));c=mix(c,top,smoothstep(.15,.75,y));
 c=mix(c,hor*.35,smoothstep(0.,-.25,y));
 float sd=dot(d,normalize(sunDir));
 float disc=smoothstep(1.-sunSize*.0009,1.-sunSize*.0006,sd);
 float halo=pow(max(sd,0.),18.)*.55+pow(max(sd,0.),220.)*1.4+pow(max(sd,0.),4.)*.18;
 c+=sunC*halo;
 // clouds: long streaks near horizon
 vec2 cp=d.xz/(max(y,.04)+.15);
 float cl=fb(cp*vec2(.9,2.6)+vec2(time*.004*(1.-still),0.));
 cl=smoothstep(.45,.85,cl)*smoothstep(.0,.08,y)*(1.-smoothstep(.35,.7,y))*clouds;
 vec3 cc=mix(mid*.5,sunC*1.1,pow(max(sd,0.),3.)*.9+.1);
 c=mix(c,cc,cl*.85);
 float st=step(.9985,h(floor(d.xz*vec2(380.,380.)/(y+.2))))*smoothstep(.2,.6,y)*stars;
 c+=vec3(st);
 c+=sunC*disc*3.5;
 gl_FragColor=vec4(c,1.);}`;

export class World {
  constructor(cfg) {
    this.cfg = cfg; this.objs = []; this.colliders = []; this.camBlockers = []; this.segs = []; this.lights = []; this.ups = []; this.fires = [];
    this.flat = cfg.flat || []; this.seed = cfg.seed || 1; this.amp = cfg.amp ?? 3; this.bump = cfg.bump ?? 1; this.heightFn = cfg.heightFn;
    const S = E.scene;
    S.fog = new THREE.FogExp2(new THREE.Color(cfg.fog?.color ?? 0x3a2a26), cfg.fog?.density ?? 0.018);
    S.background = new THREE.Color(cfg.fog?.color ?? 0x3a2a26);
    E.renderer.toneMappingExposure = cfg.exposure ?? 1.0;
    E.bloom.strength = cfg.bloom ?? 0.55;
    const g = E.grade.uniforms, gr = cfg.grade || {};
    g.uSat.value = gr.sat ?? 0.9; g.uContrast.value = gr.contrast ?? 1.08; g.uTint.value.set(gr.tint ?? 0xffffff); g.uLift.value.set(gr.lift ?? 0x000000);
    g.uVig.value = gr.vig ?? 0.75; g.uMem.value = 0;
    // sky
    const sk = cfg.sky || {};
    this.sunDir = (sk.sunDir || V3(-0.6, 0.06, -1)).clone().normalize();
    if (sk.on !== false) {
      this.skyMat = new THREE.ShaderMaterial({
        vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(sk.top ?? 0x1a1426) }, mid: { value: new THREE.Color(sk.mid ?? 0x5a2e32) }, hor: { value: new THREE.Color(sk.hor ?? 0xe0703a) },
          sunC: { value: new THREE.Color(sk.sunC ?? 0xffa860) }, sunDir: { value: this.sunDir }, sunSize: { value: sk.sunSize ?? 14 }, time: { value: 0 }, stars: { value: sk.stars ?? 0.4 }, clouds: { value: sk.clouds ?? 1 }, still: { value: 0 } }
      });
      const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), this.skyMat);
      sky.renderOrder = -10; sky.frustumCulled = false;
      this.addObj(sky); this.sky = sky;
    }
    // lights
    const hemi = new THREE.HemisphereLight(cfg.hemi?.sky ?? 0x6a5a78, cfg.hemi?.ground ?? 0x2a1c14, (cfg.hemi?.int ?? 0.9) * 1.9);
    this.addObj(hemi); this.hemi = hemi;
    const fill = new THREE.DirectionalLight(cfg.fill ?? 0x9a8cb0, cfg.fillInt ?? 0.9);
    fill.position.copy(this.sunDir).multiplyScalar(-50).setY(30); this.addObj(fill); this.fill = fill;
    const sun = new THREE.DirectionalLight(cfg.sun?.color ?? 0xffa060, cfg.sun?.int ?? 2.6);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 200;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    this.addObj(sun); this.addObj(sun.target); this.sun = sun;
    this.shadowFocus = V3();
    // ground
    if (cfg.ground !== false) this.buildGround(cfg.groundCfg || {});
    if (cfg.grass) this.buildGrass(cfg.grass);
    this.buildAsh(cfg.ash ?? 1400, cfg.ashColor ?? 0xd8c8b8, cfg.ashMode || 'ash');
    this.upd = E.add((dt) => this.update(dt));
    this.bounds = cfg.bounds || null;
  }
  addObj(o) { E.scene.add(o); this.objs.push(o); return o; }
  h(x, z) {
    let y = (fbm(x * 0.025, z * 0.025, this.seed) - 0.5) * 2 * this.amp + (fbm(x * 0.11, z * 0.11, this.seed + 5) - 0.5) * 0.5 * this.bump;
    for (const f of this.flat) {
      const d = Math.hypot(x - f.x, z - f.z);
      const k = sstep(f.r, f.r + (f.fall ?? 12), d);
      y = (f.y ?? 0) * (1 - k) + y * k;
    }
    if (this.heightFn) y = this.heightFn(x, z, y);
    return y;
  }
  buildGround(gc) {
    const size = gc.size ?? 420, seg = gc.seg ?? 170;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    const c1 = new THREE.Color(gc.c1 ?? 0x3b3129), c2 = new THREE.Color(gc.c2 ?? 0x5a4a3a), c3 = new THREE.Color(gc.c3 ?? 0x24201d), tmp = new THREE.Color();
    const cx = gc.x ?? 0, cz = gc.z ?? 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx, z = p.getZ(i) + cz; const y = this.h(x, z); p.setY(i, y); p.setX(i, x); p.setZ(i, z);
      const n = fbm(x * 0.06, z * 0.06, this.seed + 9);
      tmp.copy(c1).lerp(c2, clamp(n * 1.6 - 0.3, 0, 1)).lerp(c3, clamp((fbm(x * 0.2, z * 0.2, 3) - 0.55) * 3, 0, 1));
      if (gc.low !== undefined && y < gc.low) tmp.lerp(new THREE.Color(gc.lowC ?? 0x0c0a0a), clamp((gc.low - y) / 6, 0, 1));
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    m.receiveShadow = true; this.addObj(m); this.ground = m;
  }
  buildGrass(gc) {
    const blade = new THREE.PlaneGeometry(0.06, 0.55, 1, 3); blade.translate(0, 0.27, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1, emissive: new THREE.Color(gc.glow ?? 0x2a1e10) });
    mat.onBeforeCompile = s => {
      s.uniforms.uT = { value: 0 }; this.grassU = s.uniforms;
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp=instanceMatrix*vec4(0.,0.,0.,1.);float k=uv.y*uv.y;transformed.x+=sin(uT*1.7+wp.x*.35+wp.z*.2)*.22*k;transformed.z+=cos(uT*1.3+wp.z*.3)*.12*k;`);
    };
    const n = gc.count ?? 6000; const im = new THREE.InstancedMesh(blade, mat, n);
    const d = new THREE.Object3D(), c = new THREE.Color(), base = new THREE.Color(gc.color ?? 0x8a7a52), tip = new THREE.Color(gc.color2 ?? 0x5a4a32);
    const ar = gc.area ?? 60, cx = gc.x ?? 0, cz = gc.z ?? 0;
    for (let i = 0; i < n; i++) {
      let x, z, tries = 0;
      do { x = cx + rand(-ar, ar); z = cz + rand(-ar, ar); tries++; } while (gc.avoid && gc.avoid(x, z) && tries < 8);
      d.position.set(x, this.h(x, z) - 0.05, z); d.rotation.set(rand(-.2, .2), rand(0, 6.28), rand(-.2, .2));
      const s = rand(0.6, 1.5) * (fbm(x * .08, z * .08, 2) > .45 ? 1.2 : .6); d.scale.set(s, s * rand(0.7, 1.3), s);
      d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.copy(base).lerp(tip, Math.random()));
    }
    im.receiveShadow = true; this.addObj(im); this.grass = im;
  }
  buildAsh(n, color, mode) {
    if (!n) return;
    const geo = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = rand(-40, 40); pos[i * 3 + 1] = rand(0, 22); pos[i * 3 + 2] = rand(-40, 40); seed[i] = Math.random(); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const ember = mode === 'ember';
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: ember ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { c: { value: new THREE.Color(color) }, sz: { value: ember ? 7 : 5 } },
      vertexShader: `attribute float seed;varying float vS;uniform float sz;void main(){vS=seed;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=sz*(0.5+seed)*(30./-mv.z);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 c;varying float vS;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c*(0.7+vS*.6),(1.-d*2.)*${ember ? '0.95' : '0.55'});}`
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.addObj(pts);
    this.ash = { pts, n, ember };
  }
  // place a prop
  add(name, x, z, o = {}) {
    const obj = typeof name === 'string' ? prop(name, o.scale ?? 1) : name;
    obj.position.set(x, (o.y ?? 0) + (o.noSnap ? 0 : this.h(x, z)), z);
    if (o.rot !== undefined) obj.rotation.y = o.rot;
    if (o.rx) obj.rotation.x = o.rx; if (o.rz) obj.rotation.z = o.rz;
    if (o.tint) obj.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.multiply(new THREE.Color(o.tint)); } });
    if (o.shadow === false) obj.traverse(m => { if (m.isMesh) m.castShadow = false; });
    this.addObj(obj);
    if (o.r) this.colliders.push({ x, z, r: o.r });
    // big solid props block the follow camera
    if (o.camBlock !== false) {
      obj.updateMatrixWorld(true); const sz = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
      if (sz.y > 1.6 && Math.max(sz.x, sz.z) > 1.4) this.camBlockers.push(obj);
    }
    return obj;
  }
  wall(x1, z1, x2, z2, r = 0.6) { this.segs.push({ x1, z1, x2, z2, r }); }
  collider(x, z, r) { const c = { x, z, r }; this.colliders.push(c); return c; }
  light(x, y, z, color = 0xffa040, int = 8, dist = 14, flicker = 0.25) {
    const l = new THREE.PointLight(color, int, dist, 1.6); l.position.set(x, y, z); this.addObj(l);
    this.lights.push({ l, base: int, flicker, ph: Math.random() * 10 }); return l;
  }
  fire(x, z, s = 1, o = {}) {
    const y = (o.y ?? 0) + (o.noSnap ? 0 : this.h(x, z));
    const g = new THREE.Group(); g.position.set(x, y, z); this.addObj(g);
    const tex = fireTex();
    const parts = [];
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: i % 3 ? 0xff8a30 : 0xffd080, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      sp.userData = { ph: Math.random(), sp: rand(0.8, 1.4), x: rand(-.25, .25) * s, z: rand(-.25, .25) * s };
      g.add(sp); parts.push(sp);
    }
    const l = o.light === false ? null : this.light(x, y + 1.2 * s, z, 0xff8a3a, (o.int ?? 14) * s, 18 * s, 0.35);
    const f = { g, parts, s, l, on: true }; this.fires.push(f); return f;
  }
  shaft(x, y, z, o = {}) {
    const len = o.len ?? 14, r = o.r ?? 2.2;
    const geo = new THREE.CylinderGeometry(o.r0 ?? 0.4, r, len, 24, 1, true); geo.translate(0, -len / 2, 0);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { c: { value: new THREE.Color(o.color ?? 0xffc080) }, a: { value: o.a ?? 0.12 } },
      vertexShader: `varying float vY,vD;varying vec3 vN;varying vec3 vV;void main(){vY=uv.y;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 c;uniform float a;varying float vY,vD;varying vec3 vN;varying vec3 vV;void main(){float f=pow(abs(dot(vN,vV)),1.5);gl_FragColor=vec4(c,a*f*vY*vY*smoothstep(1.5,6.,vD));}` });
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (o.tilt) m.rotation.set(o.tilt[0], o.tilt[1] || 0, o.tilt[2] || 0);
    this.addObj(m); return m;
  }
  // collision resolution for a moving body
  push(p, r = 0.5) {
    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const s of this.segs) {
      const vx = s.x2 - s.x1, vz = s.z2 - s.z1, L = vx * vx + vz * vz;
      const t = clamp(((p.x - s.x1) * vx + (p.z - s.z1) * vz) / L, 0, 1);
      const qx = s.x1 + vx * t, qz = s.z1 + vz * t, dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz), m = s.r + r;
      if (d < m && d > 1e-4) { p.x = qx + dx / d * m; p.z = qz + dz / d * m; }
    }
    const b = this.bounds;
    if (b) {
      if (b.fn) b.fn(p);
      else if (b.r) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d > b.r) { p.x = b.x + dx / d * b.r; p.z = b.z + dz / d * b.r; } }
      else { p.x = clamp(p.x, b.x0, b.x1); p.z = clamp(p.z, b.z0, b.z1); }
    }
  }
  update(dt) {
    const t = E.time, cam = E.camera.position, frozen = E.stillOn;
    if (this.skyMat) { this.skyMat.uniforms.time.value = t; this.sky.position.copy(cam); }
    if (this.grassU && !frozen) this.grassU.uT.value += dt;
    // shadow follows focus
    const f = this.shadowFocus;
    this.sun.position.copy(f).addScaledVector(this.sunDir, 90); this.sun.position.y = Math.max(this.sun.position.y, f.y + 18);
    this.sun.target.position.copy(f);
    for (const L of this.lights) {
      if (L.flicker && !frozen) L.l.intensity = L.base * (1 - L.flicker * 0.5 + L.flicker * (Math.sin(t * 13 + L.ph) * .3 + Math.sin(t * 7.3 + L.ph * 2) * .4 + Math.random() * .3));
    }
    for (const F of this.fires) {
      if (!F.on) { F.g.visible = false; continue; } F.g.visible = true;
      for (const sp of F.parts) {
        if (!frozen) sp.userData.ph = (sp.userData.ph + dt * sp.userData.sp * 0.9) % 1;
        const ph = sp.userData.ph, s = F.s;
        sp.position.set(sp.userData.x * (1 - ph), ph * 1.9 * s, sp.userData.z * (1 - ph));
        const sc = (1 - ph) * 1.3 * s + 0.2; sp.scale.set(sc, sc * 1.3, 1);
        sp.material.opacity = Math.sin(ph * Math.PI) * 0.9;
      }
    }
    if (this.ash) {
      const p = this.ash.pts.geometry.attributes.position, a = p.array, n = this.ash.n, em = this.ash.ember;
      if (!frozen) {
        for (let i = 0; i < n; i++) {
          const k = i * 3;
          a[k] += (Math.sin(t * 0.7 + i) * 0.4 + 0.6) * dt * (em ? 0.3 : 1.0);
          a[k + 1] += (em ? 0.8 : -0.35) * dt * (0.5 + (i % 7) / 7);
          a[k + 2] += Math.cos(t * 0.5 + i * 1.3) * 0.3 * dt;
          // wrap around camera
          if (a[k] - cam.x > 40) a[k] -= 80; if (a[k] - cam.x < -40) a[k] += 80;
          if (a[k + 2] - cam.z > 40) a[k + 2] -= 80; if (a[k + 2] - cam.z < -40) a[k + 2] += 80;
          if (a[k + 1] < cam.y - 10) a[k + 1] += 26; if (a[k + 1] > cam.y + 16) a[k + 1] -= 26;
        }
        p.needsUpdate = true;
      }
    }
    for (const u of this.ups) u(dt);
  }
  dispose() {
    E.remove(this.upd);
    for (const o of this.objs) { E.scene.remove(o); }
    this.objs = [];
  }
}

let _fireTex = null;
function fireTex() {
  if (_fireTex) return _fireTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,200,120,.6)'); g.addColorStop(1, 'rgba(255,80,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); _fireTex = new THREE.CanvasTexture(c); return _fireTex;
}
export function glowTex() { return fireTex(); }
