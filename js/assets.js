import { THREE, E } from './engine.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const FILES = {
  Knight: 376480, Rogue_Hooded: 315672, Rogue: 334096, Mage: 307520, Barbarian: 330928,
  Skeleton_Warrior: 368608, Skeleton_Mage: 266924, Skeleton_Rogue: 332316, Skeleton_Minion: 3428900,
  props: 4182064, Horse: 181808, Stork: 76852
};
export const A = { g: {}, clips: {}, props: {} };

export async function loadAll(onProgress) {
  const loader = new GLTFLoader();
  const total = Object.values(FILES).reduce((a, b) => a + b, 0);
  const got = {};
  const report = () => onProgress(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / total));
  await Promise.all(Object.keys(FILES).map(n => new Promise((res, rej) => {
    loader.load(`./assets/${n}.glb`, g => { got[n] = FILES[n]; report(); A.g[n] = g; res(); },
      x => { got[n] = Math.min(FILES[n], x.loaded || 0); report(); }, rej);
  })));
  for (const c of A.g.Skeleton_Minion.animations) { if (c.duration < 0.05) c.duration = 0.1; A.clips[c.name] = c; }
  for (const s of A.g.props.scenes) A.props[s.name] = s;
  // material tune: matte storybook look
  const tune = o => o.traverse(m => {
    if (m.isMesh) {
      m.castShadow = true; m.receiveShadow = true;
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of ms) { if (mat.metalness !== undefined) { mat.metalness = Math.min(mat.metalness, 0.15); mat.roughness = Math.max(mat.roughness, 0.75); } }
    }
  });
  Object.values(A.g).forEach(g => g.scenes.forEach(tune));
}

const WEAPONS = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet',
  '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug', 'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff',
  'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'];

// clone a character with its own materials
export function makeChar(name, { show = [], hide = [], tint = null } = {}) {
  const src = A.g[name].scene;
  const root = SkeletonUtils.clone(src);
  const mats = [];
  root.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.material = o.material.clone();
      o.material.emissive = new THREE.Color(0, 0, 0);
      if (tint) o.material.color.multiply(new THREE.Color(tint));
      mats.push(o.material);
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false;
    }
    if (WEAPONS.includes(o.name)) o.visible = show.includes(o.name);
    if (hide.includes(o.name)) o.visible = false;
  });
  return { root, mats };
}

export function prop(name, scale = 1) {
  const s = A.props[name];
  if (!s) { console.warn('no prop', name); return new THREE.Group(); }
  const g = s.clone(true);
  g.scale.setScalar(scale);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
