import { THREE, E, clamp, lerp } from './engine.js';
import { A } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- noise ----------
function hash(x, z, s) { const h = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, z, s = 0) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, s = 0, oct = 4) { let f = 0, a = 0.5, fr = 1; for (let i = 0; i < oct; i++) { f += a * vnoise(x * fr, z * fr, s + i * 13); fr *= 2.03; a *= 0.5; } return f; }
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- layout (metres). The Basin is the inner square; the Rows fill the band around it. ----------
export const MAP = {
  half: 1100, inner: 760, rim: 1060, cell: 16,
  camp: { x: 560, z: 470, r: 52 },
  canyon: [[318, 262], [360, 300], [392, 318], [430, 352], [470, 380], [500, 420], [528, 446]],
  gate: { x: -120, z: -760 },
  salvage: { x: -136, z: -856 },
  lookout: { x: -300, z: -470 },
  lowgate: { x: -520, z: 300 },
  tower: { x: -640, z: 520 },
  river: x => 120 + 90 * Math.sin(x / 260) + 30 * Math.sin(x / 97),
  ford: { x: 250 },
  camp2: { x: -30, z: 138, r: 34 }, // River Bend: where the crew moves after the raid on Breaker Canyon
  stranger: { x: 195, z: 238 },
};
const MESAS = [
  { x: -300, z: -470, r: 70, h: 26 }, { x: 180, z: -160, r: 46, h: 34 }, { x: 236, z: -120, r: 34, h: 28 },
  { x: -120, z: 380, r: 60, h: 20 }, { x: 420, z: -480, r: 80, h: 30 }, { x: -560, z: -220, r: 90, h: 24 }, { x: 40, z: 620, r: 50, h: 18 },
];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
  return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t];
}
function polyDist(px, pz, pts) { let best = 1e9, along = 0, acc = 0; for (let i = 0; i < pts.length - 1; i++) { const [d, t] = segDist(px, pz, ...pts[i], ...pts[i + 1]); const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (d < best) { best = d; along = acc + t * L; } acc += L; } return [best, along / acc]; }

function baseH(x, z) {
  let h = fbm(x / 420, z / 420, 1) * 16 - 8 + fbm(x / 70, z / 70, 2, 3) * 2.4;
  for (const M of MESAS) {
    const d = Math.hypot(x - M.x, z - M.z) / M.r + (fbm(x / 30, z / 30, 3, 2) - 0.5) * 0.25;
    h += M.h * sstep(1.0, 0.82, d) + 3 * sstep(1.6, 1.0, d);
  }
  // Lowgate sits on a levelled pad; the lift yard has its own pad to the north-west
  for (const [P, r, lvl] of [[MAP.lowgate, 150, 0.4], [MAP.tower, 70, 0.6]]) {
    const d = Math.hypot(x - P.x, z - P.z) / r + (fbm(x / 40, z / 40, 12, 2) - 0.5) * 0.12;
    h = lerp(h, lvl + fbm(x / 30, z / 30, 13, 2) * 0.5, sstep(1.0, 0.72, d));
  }
  // small camps keep the land's broad height but lose the bumps
  for (const [P, r] of [[MAP.camp2, 60], [MAP.stranger, 26]]) {
    const d = Math.hypot(x - P.x, z - P.z) / r; if (d > 1) continue;
    const lvl = fbm(P.x / 420, P.z / 420, 1) * 16 - 8 + fbm(x / 30, z / 30, 14, 2) * 0.4;
    h = lerp(h, lvl, sstep(1.0, 0.65, d));
  }
  // Breaker plateau (SE) with the canyon cut into it
  const c = MAP.camp; const pd = Math.hypot(x - c.x, z - c.z) / 300 + (fbm(x / 50, z / 50, 4, 3) - 0.5) * 0.2;
  const plateau = 34 * sstep(1.0, 0.85, pd);
  const [cd, along] = polyDist(x, z, MAP.canyon);
  const cw = 9 + 5 * fbm(x / 20, z / 20, 5, 2);
  const canyon = sstep(cw + 7, cw, cd);
  const bowl = sstep(c.r + 14, c.r, Math.hypot(x - c.x, z - c.z) + (fbm(x / 18, z / 18, 6, 2) - 0.5) * 16);
  const floor = lerp(0, 2, along) + fbm(x / 25, z / 25, 7, 2) * 1.2;
  h = h + plateau * (1 - Math.max(canyon, bowl));
  if (Math.max(canyon, bowl) > 0) h = lerp(h, Math.min(h, floor + (h - floor) * 0.0), Math.max(canyon, bowl));
  return h;
}
export function riverDepth(x, z) {
  if (Math.abs(x) > MAP.inner) return 0;
  const d = Math.abs(z - MAP.river(x)); const w = 9 + 4 * fbm(x / 60, 0, 8, 2);
  const ford = sstep(40, 10, Math.abs(x - MAP.ford.x));
  return (2.6 - 1.9 * ford) * sstep(w + 6, w * 0.5, d);
}
export function height(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  const rows = sstep(MAP.inner - 30, MAP.inner, m);
  let h = baseH(x, z) - riverDepth(x, z);
  return lerp(h, 0.2 + fbm(x / 40, z / 40, 9, 2) * 0.6, rows);
}
export function slope(x, z) { const e = 1.5; return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e); }

// ---------- terrain mesh ----------
function terrainMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      tGround: { value: A.tex.dry_ground_rocks_d }, tDirt: { value: A.tex.brown_mud_dry_d }, tRock: { value: A.tex.cliff_side_d },
      tPeb: { value: A.tex.aerial_rocks_02_d }, tFine: { value: A.tex.dry_ground_01_d },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; attribute float aPath;varying float vPath;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal); vPath=aPath;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tGround,tDirt,tRock,tPeb,tFine; varying vec3 vW; varying vec3 vWN; varying float vPath;
      float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
      vec3 tri(sampler2D t, vec3 p, vec3 n, float s){vec3 w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;return texture2D(t,p.yz*s).rgb*w.x+texture2D(t,p.xz*s).rgb*w.y+texture2D(t,p.xy*s).rgb*w.z;}`)
      .replace('#include <map_fragment>', `
      vec2 uv=vW.xz;
      float n1=vn(uv/37.), n2=vn(uv/9.+7.), macro=vn(uv/160.);
      vec3 g=mix(texture2D(tGround,uv/6.).rgb, texture2D(tFine,uv/5.).rgb, smoothstep(.35,.7,n1));
      g=mix(g, texture2D(tPeb,uv/14.).rgb, smoothstep(.62,.8,vn(uv/55.+3.))*.8);
      vec3 dirt=texture2D(tDirt,uv/7.).rgb;
      g=mix(g,dirt,clamp(vPath,0.,1.));
      float st=1.-vWN.y;
      vec3 rock=tri(tRock,vW,vWN,1./11.)*vec3(1.05,.92,.8);
      vec3 col=mix(g, rock, smoothstep(.22,.42,st+n2*.08));
      col*=mix(.82,1.12,macro)*vec3(1.04,.98,.9);
      diffuseColor.rgb*=col;`);
  };
  return m;
}

export function buildTerrain() {
  const S = MAP.half * 2, N = 560;
  const geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, path = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z));
    path[i] = pathAmt(x, z);
  }
  geo.setAttribute('aPath', new THREE.BufferAttribute(path, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMat()); mesh.receiveShadow = true; mesh.castShadow = true;
  E.scene.add(mesh); return mesh;
}
// dirt trails: from the canyon mouth, across the ford, to the Rows gate and toward Lowgate
export const TRAILS = [
  [[318, 262], [280, 190], [255, 140], [250, 100], [220, 20], [120, -120], [60, -330], [-60, -560], [-120, -740]],
  [[528, 446], [560, 470]],
  [[250, 100], [80, 170], [-200, 230], [-420, 280], [-520, 300]],
  [[-120, -740], [-260, -600], [-330, -380]],
  [[-560, 312], [-580, 400], [-628, 480], [-640, 505]],
  [[-42, 198], [-36, 170], [-30, 150]],
];
export function pathAmt(x, z) {
  let a = 0; for (const t of TRAILS) { const [d] = polyDist(x, z, t); a = Math.max(a, sstep(7, 2.5, d + (vnoise(x / 6, z / 6, 11) - 0.5) * 3)); }
  const [cd] = polyDist(x, z, MAP.canyon); a = Math.max(a, sstep(12, 4, cd) * 0.7);
  return a;
}

// ---------- sky, sun, fog, time of day ----------
const KEYS = [ // hour, sunColor, sunI, hemiSky, hemiGround, hemiI, fog/horizon, zenith
  [16.0, 0xfff0d8, 3.2, 0xbcd0e0, 0xa88a68, 1.6, 0xd8c8b0, 0x6a8cb8],
  [17.6, 0xffc888, 3.0, 0xc8c0c0, 0x9a7a5a, 1.55, 0xf0b880, 0x6a88b8],
  [18.6, 0xff8a48, 2.0, 0xb8a0b0, 0x7a5644, 1.35, 0xe08858, 0x3a4878],
  [19.2, 0xb06a58, 0.6, 0x6a7ab0, 0x40363c, 1.0, 0x7a4a50, 0x1c2848],
  [20.0, 0x90a8d8, 0.7, 0x4a5a88, 0x24222a, 0.85, 0x26304a, 0x0c1428],
  [24.0, 0x8aa0d0, 0.75, 0x44547e, 0x201e26, 0.82, 0x1e283e, 0x0a1020],
];
export const SKY = { tod: 17.6 };
export function buildSky() {
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.near = 10; sc.far = 700;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  E.scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); E.scene.add(hemi);
  const fog = new THREE.FogExp2(0xd0b090, 0.0009); E.scene.fog = fog;
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uNight: { value: 0 }, uCity: { value: 0 } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `uniform vec3 uHor,uZen,uSun,uSunC;uniform float uNight,uCity;varying vec3 vD;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){float y=max(vD.y,0.);vec3 c=mix(uHor,uZen,pow(y,.55));
        float s=max(dot(vD,normalize(uSun)),0.);c+=uSunC*(pow(s,600.)*4.+pow(s,12.)*.35)*(1.-uNight*.7);
        vec3 q=floor(vD*420.);float st=step(.9975,h(q))*smoothstep(.0,.25,y)*uNight;c+=vec3(st*.9);
        // city glow beyond the north rim (the outside)
        float az=atan(vD.x,-vD.z);c+=uCity*vec3(.25,.55,.7)*exp(-y*14.)*smoothstep(1.3,.0,abs(az))*.6;
        c+=uCity*vec3(.6,.15,.45)*exp(-y*22.)*smoothstep(.8,.0,abs(az-.3))*.35;
        if(vD.y<0.)c=mix(uHor*.6,uHor,exp(vD.y*8.));
        gl_FragColor=vec4(c,1.);}`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), skyMat); dome.frustumCulled = false; E.scene.add(dome);
  // moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 8), new THREE.MeshBasicMaterial({ color: 0xdfe6f0, fog: false })); E.scene.add(moon);
  const S = { sun, hemi, fog, skyMat, dome, moon };
  E.add(() => updateSky(S));
  return S;
}
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function keyAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  const col = j => _c1.set(a[j]).lerp(_c2.set(b[j]), k).clone();
  return { sunC: col(1), sunI: lerp(a[2], b[2], k), sky: col(3), gnd: col(4), hemiI: lerp(a[5], b[5], k), hor: col(6), zen: col(7) };
}
function updateSky(S) {
  const t = SKY.tod, tm = t < 13 ? Math.min(24, 26 - t) : t; // mornings reuse the evening keys, mirrored around 13:00
  const K = keyAt(tm);
  // sun arc: sets in the west (-x) around 19:00
  const ang = (t - 13) / 12 * Math.PI; const el = Math.cos((t - 13) / 6.3 * Math.PI / 2) * 0.9;
  const sunDir = new THREE.Vector3(-Math.sin(ang) * 0.9, Math.max(el, -0.2), 0.35).normalize();
  const night = sstep(18.9, 19.8, tm); E.nightK = night;
  const moonDir = new THREE.Vector3(0.45, 0.55, 0.7).normalize();
  const lightDir = night > 0.5 ? moonDir : sunDir;
  const focus = E.focus || E.camera.position;
  S.sun.position.copy(focus).addScaledVector(lightDir, 400); S.sun.target.position.copy(focus);
  S.sun.color.copy(K.sunC); S.sun.intensity = K.sunI * (E.lightMul ?? 1);
  S.hemi.color.copy(K.sky); S.hemi.groundColor.copy(K.gnd); const cp = E.camera.position, inRows = sstep(740, 790, Math.max(Math.abs(cp.x), Math.abs(cp.z)));
  // inside the Rows the sun rarely reaches the floor; the pale walls bounce a lot of light around instead
  S.hemi.intensity = K.hemiI * (E.lightMul ?? 1) * (1 + 0.45 * inRows);
  S.fog.color.copy(K.hor); S.fog.density = lerp(0.0007, 0.0016, night) * (E.fogMul ?? 1);
  const u = S.skyMat.uniforms; u.uHor.value.copy(K.hor); u.uZen.value.copy(K.zen); u.uSun.value.copy(sunDir); u.uSunC.value.copy(K.sunC); u.uNight.value = night; u.uCity.value = night;
  S.dome.position.copy(E.camera.position);
  S.moon.position.copy(E.camera.position).addScaledVector(moonDir, 3000); S.moon.visible = night > 0.2;
  E.renderer.toneMappingExposure = lerp(1.0, 1.35, night);
}

// ---------- scatter: rocks, brush, dead trees ----------
export const COLLIDERS = []; // {x,z,r}
function rockGeo(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail); const p = g.attributes.position, r = rng(seed);
  const sx = 0.8 + r() * 0.6, sy = 0.5 + r() * 0.5, sz = 0.8 + r() * 0.6, o = r() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.75 + 0.45 * fbm(x * 1.3 + o, z * 1.3 + y * 0.7 + o, 12, 3);
    p.setXYZ(i, x * sx * n, Math.max(y * sy * n, -0.2), z * sz * n);
  }
  g.computeVertexNormals(); return g;
}
function triMat(tex, scale, tint = 0xffffff) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.92 });
  m.onBeforeCompile = sh => {
    sh.uniforms.tT = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW2;varying vec3 vN2;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wp2=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wp2=instanceMatrix*wp2;
        #endif
        vW2=(modelMatrix*wp2).xyz; vN2=normalize(mat3(modelMatrix)*objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tT;varying vec3 vW2;varying vec3 vN2;')
      .replace('#include <map_fragment>', `vec3 w=pow(abs(vN2),vec3(4.));w/=w.x+w.y+w.z;float s=${scale.toFixed(3)};
        diffuseColor.rgb*=texture2D(tT,vW2.yz*s).rgb*w.x+texture2D(tT,vW2.xz*s).rgb*w.y+texture2D(tT,vW2.xy*s).rgb*w.z;`);
  };
  return m;
}
export { triMat };

export function scatter() {
  const r = rng(7);
  const inBasin = (x, z, pad = 0) => Math.max(Math.abs(x), Math.abs(z)) < MAP.inner - 20 - pad;
  const nearCamp = (x, z, d) => Math.hypot(x - MAP.camp.x, z - MAP.camp.z) < d || Math.hypot(x - MAP.lowgate.x, z - MAP.lowgate.z) < 150 || Math.hypot(x - MAP.tower.x, z - MAP.tower.z) < 75 || Math.hypot(x - MAP.camp2.x, z - MAP.camp2.z) < 55 || Math.hypot(x - MAP.stranger.x, z - MAP.stranger.z) < 22;
  // boulders
  const rockM = triMat(A.tex.cliff_side_d, 1 / 4, 0xd8c8b8);
  const geos = [rockGeo(1), rockGeo(2), rockGeo(3), rockGeo(4)];
  const per = geos.map(() => []);
  for (let i = 0; i < 1400; i++) {
    const x = (r() * 2 - 1) * MAP.inner, z = (r() * 2 - 1) * MAP.inner;
    if (!inBasin(x, z) || pathAmt(x, z) > 0.2 || riverDepth(x, z) > 0.3 || nearCamp(x, z, 60)) continue;
    const sl = slope(x, z); const cluster = fbm(x / 120, z / 120, 21, 2);
    if (r() > cluster * 1.3 + sl * 0.8) continue;
    const s = (r() < 0.12 ? 3 + r() * 5 : 0.4 + r() * 1.6) * (sl > 0.4 ? 1.5 : 1);
    per[i % 4].push([x, z, s, r() * 6.28]);
    if (s > 1.2) COLLIDERS.push({ x, z, r: s * 0.9 });
  }
  per.forEach((list, k) => {
    const im = new THREE.InstancedMesh(geos[k], rockM, list.length); const m4 = new THREE.Matrix4();
    list.forEach(([x, z, s, a], i) => { m4.compose(new THREE.Vector3(x, height(x, z) - s * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.3, a, r() * 0.3)), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m4); });
    im.castShadow = im.receiveShadow = true; for (const o of chunked(im)) E.scene.add(o);
  });
  // sagebrush: clumps of jittered low-poly blobs, grey-green
  const bg = rockGeo(9, 1); const bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) bp.setY(i, Math.abs(bp.getY(i)) * 0.9);
  bg.computeVertexNormals();
  const brushM = new THREE.MeshStandardMaterial({ color: 0x7a7a5a, roughness: 1, flatShading: true });
  const bl = [];
  for (let i = 0; i < 9000; i++) {
    const x = (r() * 2 - 1) * MAP.inner, z = (r() * 2 - 1) * MAP.inner;
    if (!inBasin(x, z) || pathAmt(x, z) > 0.1 || slope(x, z) > 0.5 || riverDepth(x, z) > 0.1 || nearCamp(x, z, 35)) continue;
    if (r() > fbm(x / 60, z / 60, 22, 2) * 1.4) continue;
    bl.push([x, z, 0.3 + r() * 0.6]);
  }
  const bim = new THREE.InstancedMesh(bg, brushM, bl.length); const m4 = new THREE.Matrix4(), col = new THREE.Color();
  bl.forEach(([x, z, s], i) => {
    m4.compose(new THREE.Vector3(x, height(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(s * 1.3, s, s * 1.3)); bim.setMatrixAt(i, m4);
    bim.setColorAt(i, col.setHSL(0.14 + r() * 0.08, 0.15 + r() * 0.15, 0.32 + r() * 0.15));
  });
  bim.castShadow = true; bim.receiveShadow = true; for (const o of chunked(bim)) E.scene.add(o);
  // dead trees near the river and canyon
  const treeM = new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 1 });
  for (let i = 0; i < 70; i++) {
    const x = (r() * 2 - 1) * MAP.inner, z = MAP.river(x) + (r() * 2 - 1) * 70;
    if (!inBasin(x, z) || riverDepth(x, z) > 0.1 || pathAmt(x, z) > 0.1 || nearCamp(x, z, 60)) continue;
    const t = deadTree(r, treeM); t.position.set(x, height(x, z) - 0.2, z); t.rotation.y = r() * 6; t.scale.setScalar(0.8 + r() * 0.8); E.scene.add(t);
    COLLIDERS.push({ x, z, r: 0.6 });
  }
}
export function deadTree(r, mat) {
  const g = new THREE.Group();
  const branch = (len, rad, depth, parent) => {
    const geo = new THREE.CylinderGeometry(rad * 0.6, rad, len, 5, 1); geo.translate(0, len / 2, 0);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m);
    if (depth > 0) for (let k = 0; k < 2 + (r() < 0.4 ? 1 : 0); k++) {
      const c = new THREE.Group(); c.position.y = len * (0.55 + r() * 0.4); c.rotation.set((r() - 0.5) * 1.6, r() * 6, (r() - 0.5) * 1.6); m.add(c);
      branch(len * (0.5 + r() * 0.25), rad * 0.55, depth - 1, c);
    }
  };
  branch(3 + r() * 2.5, 0.22, 3, g);
  // one mesh per tree instead of one per branch (dozens of draw calls, in every shadow pass too)
  g.updateMatrixWorld(true); const geos = []; g.traverse(o => { if (o.isMesh) geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
  const out = new THREE.Group(); const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; m.receiveShadow = true; out.add(m);
  geos.length = 0; g.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  return out;
}
// merge plain sibling meshes (boxes, posts, cones) that share a material into one mesh: a building made of
// a hundred planks becomes a handful of draw calls. Groups keep working (moving or hiding a group still
// moves or hides what was in it); only meshes nobody holds on to are merged. lists: arrays of meshes to fix up.
const BAKE = new Set(['BoxGeometry', 'CylinderGeometry', 'ConeGeometry']);
export function bake(root, lists = [], only = null) { // only: a set of objects (or their parents) to limit it to
  const ok = o => !only || only.has(o) || only.has(o.parent);
  const parents = new Set(); root.traverse(o => { if (o.isMesh && o.parent && !o.userData.keep && ok(o)) parents.add(o.parent); });
  for (const par of parents) {
    const by = new Map();
    for (const o of par.children) {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || o.userData.keep || !BAKE.has(o.geometry.type) || !o.visible || !ok(o)) continue;
      const mt = o.material; if (Array.isArray(mt) || mt.transparent) continue;
      const k = mt.uuid + o.castShadow + o.receiveShadow + o.frustumCulled + (par.isScene ? '@' + Math.floor(o.position.x / 100) + ',' + Math.floor(o.position.z / 100) : ''); // loose pieces: by map tile, so they still cull
      let e = by.get(k); if (!e) by.set(k, e = []); e.push(o);
    }
    for (const src of by.values()) {
      if (src.length < 2) continue;
      const geos = src.map(o => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); });
      const m = new THREE.Mesh(mergeGeometries(geos), src[0].material); m.castShadow = src[0].castShadow; m.receiveShadow = src[0].receiveShadow; par.add(m);
      const gone = new Set(src);
      for (const L of lists) { let hit = false; for (let i = L.length - 1; i >= 0; i--) if (gone.has(L[i])) { L.splice(i, 1); hit = true; } if (hit) L.push(m); }
      for (const o of src) { par.remove(o); o.geometry.dispose(); }
      for (const g of geos) g.dispose();
    }
  }
}
// split a big InstancedMesh into map tiles so the camera and shadow passes can skip the tiles out of view
export function chunked(im, tile = 150) {
  const groups = new Map(), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); const k = Math.floor(p.x / tile) + ',' + Math.floor(p.z / tile); let l = groups.get(k); if (!l) groups.set(k, l = []); l.push(i); }
  const out = [];
  for (const ids of groups.values()) {
    const o = new THREE.InstancedMesh(im.geometry, im.material, ids.length);
    ids.forEach((id, j) => { im.getMatrixAt(id, m4); o.setMatrixAt(j, m4); if (im.instanceColor) { im.getColorAt(id, c); o.setColorAt(j, c); } });
    o.castShadow = im.castShadow; o.receiveShadow = im.receiveShadow; o.computeBoundingSphere(); out.push(o);
  }
  return out;
}

// ---------- river water ----------
export function buildRiver() {
  const pts = []; for (let x = -MAP.inner; x <= MAP.inner; x += 6) pts.push(x);
  const geo = new THREE.BufferGeometry(); const pos = [], idx = [];
  pts.forEach((x, i) => {
    const zc = MAP.river(x);
    for (const off of [-16, 16]) { const z = zc + off; pos.push(x, Math.min(baseH(x, zc) - 0.9, baseH(x, z) - 0.2), z); }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0x3a4a48, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.82 });
  const w = new THREE.Mesh(geo, m); w.receiveShadow = true; E.scene.add(w); return w;
}

// ---------- collision against scattered colliders ----------
export const BOXES = []; // oriented boxes {x,z,hw,hd,yaw} for buildings and walls
export function addBox(x, z, hw, hd, yaw = 0) { const b = { x, z, hw, hd, yaw, c: Math.cos(yaw), s: Math.sin(yaw), R: Math.hypot(hw, hd) }; BOXES.push(b); return b; }
// does the segment a-b pass through any building box? (boxes count as 4 m tall)
export function boxBlocks(a, b) {
  for (const B of BOXES) {
    if (B.lowOnly) continue;
    const ax = a.x - B.x, az = a.z - B.z, bx = b.x - B.x, bz = b.z - B.z;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, hl = Math.hypot(bx - ax, bz - az) / 2; if (mx * mx + mz * mz > (B.R + hl) * (B.R + hl)) continue;
    const lax = ax * B.c - az * B.s, laz = ax * B.s + az * B.c, lbx = bx * B.c - bz * B.s, lbz = bx * B.s + bz * B.c;
    let t0 = 0, t1 = 1; const dx = lbx - lax, dz = lbz - laz; let ok = true;
    for (const [p0, d, h] of [[lax, dx, B.hw], [laz, dz, B.hd]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p0) > h) { ok = false; break; } continue; }
      let u0 = (-h - p0) / d, u1 = (h - p0) / d; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) { ok = false; break; }
    }
    if (!ok) continue;
    const y = a.y + (b.y - a.y) * ((t0 + t1) / 2) - height(B.x, B.z); if (y < (B.top ?? 4.5)) return true;
  }
  return false;
}
// camera: how far along a-b before it enters a box flagged cam (tall buildings the camera mustn't pass into)
export function boxClearFrac(a, b) {
  const cb = BOXES.filter(B => B.cam && Math.hypot(B.x - a.x, B.z - a.z) < B.R + 12); if (!cb.length) return 1;
  const d = a.distanceTo(b), n = Math.max(2, Math.ceil(d / 0.4));
  for (let s = 1; s <= n; s++) {
    const k = s / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = a.y + (b.y - a.y) * k;
    for (const B of cb) { const dx = x - B.x, dz = z - B.z; const lx = dx * B.c - dz * B.s, lz = dx * B.s + dz * B.c; if (Math.abs(lx) < B.hw + 0.35 && Math.abs(lz) < B.hd + 0.35 && y - height(B.x, B.z) < (B.top ?? 4.5)) return (s - 1) / n; }
  }
  return 1;
}
export function pushOut(p, rad) {
  for (const b of BOXES) {
    const dx = p.x - b.x, dz = p.z - b.z; if (dx * dx + dz * dz > (b.R + rad) * (b.R + rad)) continue;
    // into the box's frame (yaw rotates local +z toward world (sin, cos))
    const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    const qx = clamp(lx, -b.hw, b.hw), qz = clamp(lz, -b.hd, b.hd);
    let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
    if (d >= rad) continue;
    let nx, nz, push;
    if (d > 1e-5) { nx = ox / d; nz = oz / d; push = rad - d; }
    else { const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; push = px + rad; } else { nx = 0; nz = Math.sign(lz) || 1; push = pz + rad; } }
    const wx = nx * b.c + nz * b.s, wz = -nx * b.s + nz * b.c;
    p.x += wx * push; p.z += wz * push;
  }
  for (const c of COLLIDERS) {
    const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, R = c.r + rad;
    if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2); p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; }
  }
}
