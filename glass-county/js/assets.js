import { THREE } from './engine.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Models ship as gzip+base64 text (tools/pack.py). Sizes in bytes drive the loading bar.
const FILES = {
  Eyebrows_Female: 533208, Eyebrows_Regular: 421300, Female_Peasant: 829020, Female_Ranger: 1703956, Hair_Beard: 421564, Hair_Buns: 600796, Hair_Buzzed: 420476, Hair_BuzzedFemale: 416012, Hair_Long: 597976, Hair_SimpleParted: 435960, Horse: 120936, Cow: 132448, Male_Peasant: 1179200, Male_Ranger: 1615024, Superhero_Female_FullBody: 1245036, Superhero_Male_FullBody: 1160276, UAL1_Standard: 3614064, UAL2_Standard: 4065296, barrel_stove: 385464, folding_wooden_stool: 383256, metal_jerrycan: 710068, metal_toolbox: 554556, old_military_crate: 441688, portable_generator: 971296, portable_searchlight: 530928, pot_enamel_01: 390380, rock_face_01: 838724, wooden_barrels_01: 1849832, wooden_bucket_01: 398816, wooden_crate_01: 366052, wooden_lantern_01: 601544, wooden_picnic_table: 637480,
};
const TEX = ['dry_ground_rocks', 'aerial_rocks_02', 'brown_mud_dry', 'cliff_side', 'concrete_slab_wall', 'corrugated_iron_02', 'brown_planks_05', 'dry_ground_01'];

export const A = { g: {}, clips: {}, tex: {}, guns: {} };

async function fetchPacked(path, onBytes) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
  const reader = r.body.getReader(); const parts = []; let len = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); len += value.length; onBytes(len); }
  const txt = new TextDecoder().decode(await new Blob(parts).arrayBuffer());
  const bin = Uint8Array.from(atob(txt.trim()), c => c.charCodeAt(0));
  return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function loadAll(onProgress) {
  const loader = new GLTFLoader();
  const total = Object.values(FILES).reduce((a, b) => a + b, 0) + 70000 + TEX.length * 2 * 270000;
  const got = {};
  const report = () => onProgress(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / total));
  const tl = new THREE.TextureLoader();
  const jobs = Object.keys(FILES).map(async n => {
    const buf = await fetchPacked(`./assets/packed/${n}.txt`, b => { got[n] = Math.min(FILES[n], b); report(); });
    A.g[n] = await new Promise((res, rej) => loader.parse(buf, './assets/', res, rej));
    got[n] = FILES[n]; report();
  });
  jobs.push((async () => {
    const buf = await fetchPacked('./assets/packed/guns.txt', b => { got.guns = b; report(); });
    A.gunData = JSON.parse(new TextDecoder().decode(buf));
  })());
  for (const t of TEX) for (const k of ['d', 'n']) jobs.push(new Promise(res => tl.load(`./assets/tex/${t}_${k}.jpg`, tx => {
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8; if (k === 'd') tx.colorSpace = THREE.SRGBColorSpace;
    A.tex[`${t}_${k}`] = tx; got[t + k] = 270000; report(); res();
  }, undefined, () => res())));
  await Promise.all(jobs);
  for (const g of [A.g.UAL1_Standard, A.g.UAL2_Standard]) for (const c of g.animations) A.clips[c.name] = c;
  buildClips();
  for (const [n, parts] of Object.entries(A.gunData)) A.guns[n] = parts;
  Object.keys(FILES).forEach(n => A.g[n].scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }));
}

// derived clips: root motion stripped, reversed, etc.
function buildClips() {
  // in-place versions: remove root/pelvis horizontal translation so code drives movement
  for (const c of Object.values(A.clips)) {
    for (const tr of c.tracks) {
      if (/^(root)\.position$/.test(tr.name)) { const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 2] = 0; } }
    }
  }
}

// ---------- people ----------
const SKIN = { pale: 0xf0d6c4, light: 0xe2b99a, tan: 0xc08a64, brown: 0x8a5a3c, dark: 0x5a3a28 };
const HAIR = { black: 0x1a1512, brown: 0x4a3324, auburn: 0x6a2e1c, blond: 0xb89a6a, grey: 0x8a8780, white: 0xd8d4cc, dirty: 0x6a5a48 };

// the outfit textures carry their own colours (the Ranger set is green); a tint should repaint the cloth, keeping only the texture's light and dark
function recolor(mt) {
  mt.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
      vec4 sdc = texture2D(map, vMapUv); float lum = dot(sdc.rgb, vec3(.299, .587, .114));
      diffuseColor *= vec4(mix(sdc.rgb, vec3(pow(lum, .8)) * 1.55, .88), sdc.a);
    #endif`).replace('#include <color_fragment>', `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      float vl = dot(vColor.rgb, vec3(.299, .587, .114)); diffuseColor.rgb *= mix(vColor.rgb, vec3(pow(vl, .7)) * 1.35, .9);
    #endif`); };
  mt.customProgramCacheKey = () => 'recolor';
}
// exact part name first, then the longest key that is a prefix of it (Arms -> Arms_1)
function tintFor(tint, part) { if (tint[part] != null) return tint[part]; let best = null, bl = 0; for (const k in tint) if (part.startsWith(k + '_') && k.length > bl) { best = tint[k]; bl = k.length; } return best; }
export function person(spec) {
  const sex = spec.sex || 'Male';
  const body = SkeletonUtils.clone(A.g[`Superhero_${sex}_FullBody`].scene);
  const root = new THREE.Group(); root.add(body);
  const bones = {}; body.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const mats = [];
  const tintMats = (mesh, color, kind) => {
    const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.material = ms.map(m => {
      const c = m.clone(); mats.push(c);
      if (color != null) c.color = new THREE.Color(color);
      if (kind === 'skin') { c.roughness = 0.62; }
      if (kind === 'cloth') { c.roughness = Math.max(c.roughness ?? 0.8, 0.75); c.metalness = Math.min(c.metalness ?? 0, 0.2); }
      return c;
    });
    if (mesh.material.length === 1) mesh.material = mesh.material[0];
  };
  const skin = SKIN[spec.skin || 'light'] ?? spec.skin;
  // bare body: keep the head and neck only; outfits supply the rest (including visible skin)
  body.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (/Eye/.test(o.name)) return;
    if (/Eyebrow|^Face\.001$/.test(o.name)) { o.visible = false; return; }
    tintMats(o, skin, 'skin');
    maskToHead(o);
  });
  const graft = (name, tint, kind) => {
    if (!name) return [];
    const c = SkeletonUtils.clone(A.g[name].scene); const list = [];
    c.traverse(o => { if (o.isSkinnedMesh) list.push(o); });
    for (const m of list) {
      const sk = new THREE.Skeleton(m.skeleton.bones.map(b => bones[b.name]), m.skeleton.boneInverses);
      body.add(m); m.bind(sk, m.bindMatrix); m.frustumCulled = false;
      tintMats(m, null, kind);
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      for (const mt of ms) {
        if (/Regular|skin/i.test(mt.name) || (mt.map && /Regular/.test(mt.map.name || ''))) mt.color = new THREE.Color(skin);
        else if (tint && tintFor(tint, m.name.replace(/^(Male|Female)_\w+?_/, '')) != null) { mt.color = new THREE.Color(tintFor(tint, m.name.replace(/^(Male|Female)_\w+?_/, ''))); recolor(mt); }
        else if (tint && tint.all) { mt.color = new THREE.Color(tint.all); if (kind === 'cloth') recolor(mt); }
      }
      if (spec.hide && spec.hide.some(h => m.name.includes(h))) m.visible = false;
    }
    return list;
  };
  graft(`${sex}_${spec.outfit || 'Peasant'}`, spec.tint, 'cloth');
  const hairCol = HAIR[spec.hairColor || 'brown'] ?? spec.hairColor;
  for (const h of [].concat(spec.hair || [])) graft(h, { all: hairCol }, 'hair');
  graft(sex === 'Female' ? 'Eyebrows_Female' : 'Eyebrows_Regular', { all: hairCol }, 'hair');
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const s = spec.height ? spec.height / (sex === 'Male' ? 1.87 : 1.79) : 1;
  body.scale.setScalar(s * (spec.scale || 1));
  return { root, body, bones, mats };
}

function maskToHead(o) {
  const g = o.geometry = o.geometry.clone();
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name);
  const keep = new Set(names.map((n, i) => /^(Head|neck_01)$/.test(n) ? i : -1).filter(i => i >= 0));
  const ok = v => { let best = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > best) { best = w; bi = si.getComponent(v, k); } } return keep.has(bi); };
  const idx = g.index.array, out = [];
  for (let t = 0; t < idx.length; t += 3) if (ok(idx[t]) && ok(idx[t + 1]) && ok(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  g.setIndex(out);
}

// ---------- guns ----------
const gunCache = {};
export function gun(name, scale = 1) {
  if (!gunCache[name]) {
    const g = new THREE.Group();
    for (const part of A.guns[name]) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(part.p, 3)); geo.computeVertexNormals();
      const c = part.c; const dark = (c[0] + c[1] + c[2]) / 3;
      const metal = dark < 0.35 || /metal/i.test(part.n || '');
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0], c[1], c[2]).multiplyScalar(0.8), roughness: metal ? 0.42 : 0.8, metalness: metal ? 0.6 : 0.0, flatShading: true });
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; g.add(mesh);
    }
    // normalise: longest axis -> length 1
    const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
    const L = Math.max(sz.x, sz.y, sz.z); g.children.forEach(m => { m.geometry.translate(-ctr.x, -ctr.y, -ctr.z); m.geometry.scale(1 / L, 1 / L, 1 / L); });
    gunCache[name] = { g, axis: sz.x >= sz.z ? 'x' : 'z' };
  }
  const { g, axis } = gunCache[name];
  const c = g.clone(); const w = new THREE.Group(); w.add(c);
  if (axis === 'x') c.rotation.y = -Math.PI / 2; // barrel along +z
  w.scale.setScalar(scale);
  return w;
}

// ---------- props ----------
export function prop(name, scale = 1) {
  const p = A.g[name].scene.clone(true); p.scale.setScalar(scale);
  p.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return p;
}
