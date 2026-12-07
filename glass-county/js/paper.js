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
export const PAGES = {}; // pages added by later chapters: i -> draw(ctx, W, H)
export function drawPage(i) {
  const W = 640, H = 460; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); paperBG(ctx, W, H, !PAGES[i]);
  if (PAGES[i]) { PAGES[i](ctx, W, H); return cv; }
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
  } else if (i >= 6) drawPage5(i, ctx, W, H);
  return cv;
}
// ---------- Chapter V paper ----------
export function ink(ctx, txt, x, y, font, a = 0.82, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = font; ctx.fillStyle = `rgba(30,28,40,${a})`; ctx.fillText(txt, 0, 0); ctx.restore(); }
function sketchHorse(ctx, x, y, s, flip = 1) { // a quick side-on horse in pencil, the way a kid draws one he's looked at a lot
  const P = (pts, w, a) => pencil(ctx, pts.map(([u, v]) => [x + u * s * flip, y + v * s]), w, a);
  P([[-40, -30], [30, -32], [44, -44], [58, -60], [70, -56], [66, -46], [52, -34], [46, -14], [36, -4], [-34, -2], [-46, -16], [-40, -30]], 1.8, 0.8);
  for (const lx of [-34, -24, 26, 36]) P([[lx, -4], [lx + 2, 40]], 1.6, 0.75);
  P([[-44, -24], [-58, -4], [-56, 14]], 1.4, 0.6); P([[58, -60], [54, -70]], 1.2, 0.6);
}
function drawPage5(i, ctx, W, H) {
  if (i === 6) { // the paper band from round a bundle of scrip
    ctx.fillStyle = '#3a3430'; ctx.fillRect(0, 0, W, H); for (let k = 0; k < 2000; k++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; ctx.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.04); ctx.fillStyle = '#d9cfb4'; ctx.fillRect(-280, -92, 560, 184);
    ctx.strokeStyle = 'rgba(40,60,90,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(-268, -80, 536, 160);
    logo(ctx, -224, -30, 26, 2); ink(ctx, 'HALVORSEN-TEAGUE  ·  LOWGATE OFFICE', -184, -40, 'bold 20px Arial');
    ink(ctx, 'PAID OUT', -184, -6, 'bold 16px Arial', 0.7); ink(ctx, '40 SCRIP', -84, -6, 'bold 24px Georgia');
    ink(ctx, 'WINDOW 2', -184, 30, '16px Arial', 0.7); ink(ctx, '27  ·  16:10', -84, 30, 'bold 22px Courier New');
    ink(ctx, 'CHIT', -184, 62, '16px Arial', 0.7); ink(ctx, '4471', -84, 62, 'bold 22px Courier New');
    ctx.restore();
  } else if (i === 7) { // Teo: the horses at night, and somebody at one of them
    ctx.fillStyle = 'rgba(40,38,44,0.08)'; ctx.fillRect(0, 0, W, H);
    pencil(ctx, [[40, 300], [600, 296]], 2.2, 0.8); for (const x of [60, 330, 590]) pencil(ctx, [[x, 300], [x, 380]], 2, 0.75); // the rail
    sketchHorse(ctx, 140, 330, 1.25); sketchHorse(ctx, 300, 334, 1.2); sketchHorse(ctx, 470, 330, 1.3, -1);
    // the man: tall, a hat, one arm in the bag on the middle horse's flank
    const mx = 340, my = 238; pencil(ctx, [[mx - 22, my - 104], [mx + 22, my - 104]], 3, 0.85); pencil(ctx, [[mx - 12, my - 104], [mx - 10, my - 124], [mx + 10, my - 124], [mx + 12, my - 104]], 2.4, 0.85);
    pencil(ctx, [[mx, my - 104], [mx - 2, my - 90]], 1.4, 0.6); const coat = [[mx - 4, my - 90], [mx - 22, my - 60], [mx - 28, my + 40], [mx + 26, my + 40], [mx + 18, my - 60], [mx + 4, my - 90]]; pencil(ctx, coat, 2.2, 0.85);
    pencil(ctx, [[mx - 18, my - 58], [mx - 46, my - 6], [mx - 52, my + 26]], 2, 0.8); pencil(ctx, [[mx - 12, my + 40], [mx - 12, my + 96]], 2, 0.8); pencil(ctx, [[mx + 12, my + 40], [mx + 14, my + 96]], 2, 0.8);
    for (let k = 0; k < 40; k++) { const x = mx - 26 + Math.random() * 50, y = my - 80 + Math.random() * 110; pencil(ctx, [[x, y], [x + 8, y + 12]], 1, 0.35); } // he shaded the coat in
    pencil(ctx, [[300, 296], [302, 270], [318, 270], [316, 296]], 1.6, 0.7); // the bag
    ink(ctx, 'the night we got back', 40, 50, 'italic 22px Comic Sans MS, cursive', 0.6, -0.02);
    ink(ctx, 'no moon', 470, 70, 'italic 18px Comic Sans MS, cursive', 0.5, 0.03); pencil(ctx, [[540, 90], [552, 100], [554, 116], [544, 128]], 1.2, 0.4);
  } else if (i === 8) { // Gil's chit book: carbon stubs, Company paper
    ctx.fillStyle = '#c9bea2'; ctx.fillRect(0, 0, W, H);
    logo(ctx, 60, 50, 20, 1.6); ink(ctx, 'H-T  BEARER CHITS  ·  BOOK 89', 92, 58, 'bold 18px Arial', 0.7);
    const rows = [['4468', '40', '13'], ['4469', '40', '20'], ['4470', '12', '22'], ['4471', '40', '27'], ['4472', '', '']];
    rows.forEach(([n, amt, d], k) => {
      const y = 110 + k * 66; ctx.strokeStyle = 'rgba(40,40,60,0.35)'; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(40, y + 44); ctx.lineTo(W - 40, y + 44); ctx.stroke(); ctx.setLineDash([]);
      ink(ctx, 'No. ' + n, 50, y + 24, 'bold 20px Courier New', 0.75);
      if (amt) { ink(ctx, amt + ' scrip', 220, y + 24, '20px Courier New', 0.6); ink(ctx, 'day ' + d, 380, y + 24, '20px Courier New', 0.6); ink(ctx, 'W2', 520, y + 24, '20px Courier New', 0.5); }
      else ink(ctx, '(blank)', 220, y + 24, 'italic 18px Georgia', 0.35);
    });
  } else if (i === 9) { // the pay window log, copied out in the clerk's small careful hand
    ink(ctx, 'LOWGATE OFFICE — WINDOW 2 — DAY 27', 40, 34, 'bold 17px Arial', 0.7);
    const cols = ['TIME', 'CHIT', 'AMT', 'TO']; [40, 130, 230, 310].forEach((x, k) => ink(ctx, cols[k], x, 70, 'bold 14px Arial', 0.55));
    const rows = [['09:40', '4402', '12', 'Hollis, feed acct'], ['11:05', '4410', '6', 'Mrs. Tarr'], ['13:30', '4433', '20', 'livery (Bo)'], ['16:10', '4471', '40', 'bearer. a man, tall. hat.'], ['17:45', '4479', '8', 'Ma B. (bar)']];
    rows.forEach((r, k) => { const y = 110 + k * 52; [40, 130, 230, 310].forEach((x, j) => ink(ctx, r[j], x, y, 'italic 19px Georgia', k === 3 ? 0.9 : 0.62)); });
    ctx.strokeStyle = 'rgba(150,40,30,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(330, 110 + 3 * 52 - 7, 290, 22, 0, 0, Math.PI * 2); ctx.stroke(); // Ma ringed it
    ink(ctx, '— copied, P.', 430, 400, 'italic 16px Georgia', 0.5);
  } else if (i === 10 || i === 11) { // Mercy's catalog: a whole house, sent in crates
    ctx.fillStyle = '#e4dcc4'; ctx.fillRect(0, 0, W, H);
    ink(ctx, 'THE HOMESTEAD  No. 4', 60, 60, 'bold 30px Georgia', 0.8); ink(ctx, 'Shipped complete. Thirty crates. Any man can raise it in a week.', 60, 92, 'italic 16px Georgia', 0.65);
    const hx = 200, hy = 330; pencil(ctx, [[hx - 120, hy], [hx - 120, hy - 110], [hx, hy - 190], [hx + 120, hy - 110], [hx + 120, hy], [hx - 120, hy]], 2.2, 0.75);
    pencil(ctx, [[hx - 20, hy], [hx - 20, hy - 60], [hx + 20, hy - 60], [hx + 20, hy]], 1.8, 0.7); for (const wx of [-80, 60]) pencil(ctx, [[hx + wx, hy - 80], [hx + wx + 30, hy - 80], [hx + wx + 30, hy - 50], [hx + wx, hy - 50], [hx + wx, hy - 80]], 1.6, 0.7);
    pencil(ctx, [[hx - 160, hy + 4], [hx + 170, hy + 4]], 1.4, 0.5);
    ['Four rooms and a porch', 'Pine floors', 'Glass in every window', 'Price on request'].forEach((t, k) => ink(ctx, t, 380, 200 + k * 30, '17px Georgia', 0.6));
    ctx.fillStyle = 'rgba(160,140,100,0.5)'; ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 70, 0); ctx.lineTo(W, 70); ctx.fill(); // she folded the corner down
    if (i === 11) ink(ctx, 'go on, then', 380, 380, 'italic 26px Georgia', 0.75, -0.05);
  }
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
