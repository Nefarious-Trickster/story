// Paper things: Teo's notebook pages, the pump manual, Gil's canteen, Pruitt's ledger.
import { THREE, E, AU, scene } from './sx.js';

// ---------- paper things: Teo's notebook, the pump manual, Gil's canteen ----------
export function pencil(ctx, pts, w = 1.6, a = 0.75) {
  for (let k = 0; k < 2; k++) {
    ctx.strokeStyle = `rgba(40,38,44,${a * (k ? 0.45 : 1)})`; ctx.lineWidth = w * (k ? 0.7 : 1); ctx.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + (Math.random() - 0.5) * 1.6 * (k + 1), jy = y + (Math.random() - 0.5) * 1.6 * (k + 1); i ? ctx.lineTo(jx, jy) : ctx.moveTo(jx, jy); });
    ctx.stroke();
  }
}
export function logo(ctx, x, y, r, w = 2.2) { // the Company mark: a ring, an H whose crossbar runs out into a T
  const L = (a, b) => pencil(ctx, [a, b], w);
  const ring = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2; ring.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } pencil(ctx, ring, w);
  L([x - r * 0.45, y - r * 0.55], [x - r * 0.45, y + r * 0.55]); L([x + r * 0.05, y - r * 0.55], [x + r * 0.05, y + r * 0.55]);
  L([x - r * 0.45, y], [x + r * 0.62, y]); L([x + r * 0.62, y - r * 0.5], [x + r * 0.62, y + r * 0.6]); L([x + r * 0.35, y - r * 0.5], [x + r * 0.9, y - r * 0.5]);
}
export function paperBG(ctx, W, H, lines = true) {
  ctx.fillStyle = '#e8e0cc'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(120,100,70,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  if (lines) { ctx.strokeStyle = 'rgba(90,120,160,0.25)'; ctx.lineWidth = 1; for (let y = 40; y < H; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } }
}
export function drawPage(i) {
  const W = 640, H = 460; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); paperBG(ctx, W, H);
  if (i === 0) { // a corridor between walls, one-point perspective, a strip of light along the top
    const vx = W * 0.52, vy = H * 0.42;
    for (const s of [-1, 1]) {
      const x0 = vx + s * 290; pencil(ctx, [[x0, 20], [vx + s * 26, vy - 46]]); pencil(ctx, [[x0, H - 20], [vx + s * 26, vy + 30]]); pencil(ctx, [[vx + s * 26, vy - 46], [vx + s * 26, vy + 30]]);
      for (let k = 1; k < 6; k++) { const t = k / 6; const x = x0 + (vx + s * 26 - x0) * t; pencil(ctx, [[x, 20 + (vy - 46 - 20) * t], [x, H - 20 + (vy + 30 - H + 20) * t]], 1.1, 0.5); }
      pencil(ctx, [[x0, H - 120], [vx + s * 26, vy + 14]], 2.8, 0.7); pencil(ctx, [[x0, H - 112], [vx + s * 26, vy + 16]], 1.2, 0.4); // a strip light along each wall, about head height
    }
    pencil(ctx, [[vx - 26, vy + 30], [vx + 26, vy + 30]]);
    for (let k = 0; k < 30; k++) { const x = vx - 280 + Math.random() * 560; pencil(ctx, [[x, H - 30 - Math.random() * 20], [x + 10, H - 26 - Math.random() * 20]], 0.8, 0.3); }
  } else if (i === 1) { // two hands, one wearing a ring, holding a pen
    const hand = (cx, cy, flip, ring) => {
      const f = flip; const palm = []; for (let k = 0; k <= 24; k++) { const t = k / 24 * Math.PI * 2; palm.push([cx + Math.cos(t) * 52, cy + Math.sin(t) * 64]); } pencil(ctx, palm, 1.8);
      for (let n = 0; n < 4; n++) { const bx = cx - 36 + n * 24, by = cy - 58; const len = [62, 78, 74, 58][n]; pencil(ctx, [[bx - 9, by + 6], [bx - 10, by - len], [bx, by - len - 10], [bx + 10, by - len], [bx + 9, by + 6]], 1.6); if (ring && n === 2) { pencil(ctx, [[bx - 11, by - 20], [bx + 11, by - 20]], 3, 0.9); pencil(ctx, [[bx - 11, by - 26], [bx + 11, by - 26]], 3, 0.9); } }
      pencil(ctx, [[cx + f * 46, cy + 10], [cx + f * 92, cy - 20], [cx + f * 104, cy - 8], [cx + f * 54, cy + 36]], 1.6);
    };
    hand(W * 0.32, H * 0.6, -1, true); hand(W * 0.66, H * 0.62, 1, false);
    pencil(ctx, [[W * 0.36, H * 0.4], [W * 0.62, H * 0.26]], 4, 0.8);
    ctx.font = 'italic 18px Georgia'; ctx.fillStyle = 'rgba(40,38,44,0.6)'; ctx.fillText('?', W * 0.86, H * 0.2);
  } else if (i === 2) { // the mark, over and over
    logo(ctx, W * 0.5, H * 0.48, 92, 3);
    for (const [x, y, r] of [[90, 80, 30], [540, 90, 26], [110, 380, 24], [560, 360, 32], [300, 400, 18], [420, 60, 16]]) logo(ctx, x, y, r, 1.4);
  } else if (i === 3) { // Ezra: a lumpy head, long hair, a beard
    const cx = W * 0.5, cy = H * 0.46; const head = []; for (let k = 0; k <= 30; k++) { const t = k / 30 * Math.PI * 2; const r = 1 + 0.08 * Math.sin(t * 3) + 0.05 * Math.sin(t * 5); head.push([cx + Math.cos(t) * 110 * r, cy + Math.sin(t) * 140 * r]); } pencil(ctx, head, 2);
    for (let k = 0; k < 14; k++) { const x = cx - 120 + k * 3; pencil(ctx, [[cx - 70 + k * 2, cy - 120], [x - 20, cy + 40 + k * 4]], 1.2, 0.6); pencil(ctx, [[cx + 70 - k * 2, cy - 120], [cx + 140 - k * 3, cy + 40 + k * 4]], 1.2, 0.6); }
    for (let k = 0; k < 26; k++) { const x = cx - 60 + k * 4.6; pencil(ctx, [[x, cy + 40], [x + (Math.random() - 0.5) * 10, cy + 120 + Math.random() * 30]], 1.1, 0.6); }
    pencil(ctx, [[cx - 40, cy - 30], [cx - 30, cy - 34]], 3); pencil(ctx, [[cx + 30, cy - 34], [cx + 40, cy - 30]], 3);
    pencil(ctx, [[cx - 4, cy - 20], [cx - 10, cy + 10], [cx + 4, cy + 12]], 1.6);
    ctx.font = 'italic 22px Georgia'; ctx.fillStyle = 'rgba(40,38,44,0.7)'; ctx.fillText('EZRA', cx - 30, H - 24);
  } else if (i === 4) { // Pruitt's ledger: the dead, one to a line, in his hand
    ctx.font = 'italic 21px Georgia'; ctx.fillStyle = 'rgba(30,28,40,0.78)';
    const names = ['Ruth Ann Seale', 'Dutch', 'M. Okonjo', 'the Petrie boy', 'Hob Lindqvist', 'Danny (no last name)', 'Sister Fay', 'Walt Greer', 'Dale Ochoa', 'Ezra Coyle'];
    names.forEach((n, k) => { ctx.save(); ctx.translate(48 + Math.random() * 6, 62 + k * 39); ctx.rotate((Math.random() - 0.5) * 0.02); ctx.fillText(n, 0, 0); ctx.restore(); });
    ctx.strokeStyle = 'rgba(150,40,30,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(36, 20); ctx.lineTo(36, H - 10); ctx.stroke();
  } else if (i === 5) { // the inside of the back cover: one number, gone over and over
    ctx.fillStyle = '#5a4634'; ctx.fillRect(0, 0, W, H); for (let k = 0; k < 3000; k++) { ctx.fillStyle = `rgba(20,14,8,${Math.random() * 0.12})`; ctx.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    ctx.fillStyle = '#d8ccb0'; ctx.fillRect(70, 60, W - 140, H - 120);
    ctx.font = '64px Georgia'; for (let k = 0; k < 7; k++) { ctx.fillStyle = `rgba(36,32,44,${0.12 + k * 0.05})`; ctx.fillText('0 6 1 1', 196 + (Math.random() - 0.5) * 4, 262 + (Math.random() - 0.5) * 4); }
    ctx.font = 'italic 15px Georgia'; ctx.fillStyle = 'rgba(36,32,44,0.4)'; ctx.fillText('bacon. coffee if they have it. matches', 110, 110);
  }
  return cv;
}
export async function notebook(pages, lines) {
  let el = document.getElementById('notebook');
  if (!el) { el = document.createElement('div'); el.id = 'notebook'; el.style.cssText = 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%) rotate(-1.5deg);width:min(50vw,600px);z-index:14;opacity:0;transition:opacity .4s;box-shadow:0 18px 50px rgba(0,0,0,.55);pointer-events:none;'; document.body.appendChild(el); }
  const show = i => { el.innerHTML = ''; const cv = drawPage(i); cv.style.cssText = 'width:100%;display:block;border-radius:3px'; el.appendChild(cv); };
  let cur = -1;
  for (const [pi, l] of lines) {
    if (pi !== cur) { if (cur >= 0) { el.style.opacity = 0; await E.waitReal(0.35); } show(pi); cur = pi; el.style.opacity = 1; AU.click(); await E.waitReal(0.6); }
    await scene([[l[0], l[1], { shot: 'keep' }]]);
  }
  await E.waitReal(0.6); el.style.opacity = 0; await E.waitReal(0.4);
}
export function page() { // the pump manual Mercy reads from, as a flat sheet on the ground
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 340; const ctx = cv.getContext('2d'); paperBG(ctx, 256, 340, false);
  ctx.fillStyle = 'rgba(30,30,40,0.85)'; ctx.font = 'bold 15px Arial'; ctx.fillText('HALVORSEN-TEAGUE', 40, 46); logo(ctx, 24, 40, 12, 1.4);
  ctx.font = '11px Arial'; for (let y = 76; y < 320; y += 16) { ctx.fillStyle = 'rgba(30,30,40,0.55)'; ctx.fillRect(22, y, 140 + Math.random() * 70, 6); }
  ctx.font = 'bold 12px Arial'; ctx.fillStyle = 'rgba(30,30,40,0.8)'; ctx.fillText('PRESSURE', 22, 70);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }));
}
export function canteenMesh() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const ctx = cv.getContext('2d'); ctx.fillStyle = '#5a6458'; ctx.fillRect(0, 0, 128, 128);
  ctx.globalAlpha = 0.9; ctx.fillStyle = '#c8ccc0'; ctx.beginPath(); ctx.arc(64, 64, 40, 0, 7); ctx.fill(); ctx.globalAlpha = 1; logo(ctx, 64, 64, 30, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20), [new THREE.MeshStandardMaterial({ color: 0x4a5448, roughness: 0.6, metalness: 0.4 }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x4a5448 })]);
  body.rotation.x = Math.PI / 2; body.castShadow = true; g.add(body);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a2a })); cap.position.y = 0.15; g.add(cap);
  return g;
}
