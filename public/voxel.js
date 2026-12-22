// Montagne en pixel art 2,5D (voxels) qui tourne lentement : chaque rang est un camp sur le sentier,
// ton drapeau grimpe avec tes LP. Rendu en basse résolution puis agrandi sans lissage.
// v4.4 : plus grande, zoomable (molette / boutons), camps physiques (tente, feu, bannière),
// bornes de division visibles en zoom, étiquettes lisibles et décor qui change selon l'event actif.
import { BOSSES, MARKET_BOAT, KIN_LAMB, KIN_WOLF, THEMES } from '/bosses.js';

const N = 40;                 // cellules par côté
const LH = 330; let LW = 480; // résolution interne ; la largeur suit le cadre pour ne jamais couper la montagne
const TILE = 11;               // largeur d'une cellule à l'écran (pixels internes, zoom 1)
const UNIT = 3.4;             // hauteur d'un cube
const MAXH = 34;
const ZMIN = 1, ZMAX = 3.6;

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// --- terrain ---
const H = []; const C = []; const tree = [];
const cx = (N - 1) / 2;
for (let i = 0; i < N; i++) {
  H[i] = []; C[i] = []; tree[i] = [];
  for (let j = 0; j < N; j++) {
    const dx = i - cx, dy = j - cx; const r = Math.hypot(dx, dy) / (N / 2);
    const ang = Math.atan2(dy, dx);
    const ridge = 0.12 * Math.sin(ang * 3 + 0.6) + 0.07 * Math.sin(ang * 5 + 2.1) + 0.05 * Math.sin(dx * 0.7) * Math.cos(dy * 0.6);
    let h = Math.max(0, 1 - r * (1 + ridge * 0.9));
    h = Math.pow(h, 1.35) * MAXH + (rnd() - 0.5) * 1.6;
    if (r > 0.98) h = 0;
    H[i][j] = Math.max(0, Math.round(h));
    C[i][j] = rnd();
    tree[i][j] = H[i][j] > 1 && H[i][j] < 13 && rnd() < 0.22;
  }
}
// Rivage : jusqu'où on peut courir dans chaque direction sans quitter l'île (son contour est irrégulier).
const RIM = Array.from({ length: 180 }, (_, n) => {
  const a = (n / 180) * Math.PI * 2; let r = 0;
  while (r < N / 2 && H[Math.round(cx + Math.cos(a) * (r + 0.25))]?.[Math.round(cx + Math.sin(a) * (r + 0.25))] > 0) r += 0.25;
  return r;
});
// le point le plus étroit des environs, puis une moyenne : la course reste ronde, sans à-coups ni trou
const RIM_MIN = RIM.map((_, n) => Math.min(...[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((d) => RIM[(n + d + 180) % 180])));
const RUN = RIM.map((_, n) => { let m = 0; for (let d = -5; d <= 5; d++) m += RIM_MIN[(n + d + 180) % 180]; return m / 11 - 0.6; });
const rimAt = (a) => { const f = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * 180, n = Math.floor(f), q = f - n; return RUN[n % 180] * (1 - q) + RUN[(n + 1) % 180] * q; };
// sentier en spirale de la base au sommet
const path = []; const onPath = new Set();
for (let k = 0; k <= 600; k++) {
  const t = k / 600; const r = (N / 2 - 2) * (1 - t) * 0.92; const th = t * Math.PI * 5.2 + 0.4;
  const i = Math.round(cx + r * Math.cos(th)), j = Math.round(cx + r * Math.sin(th));
  const key = i * N + j;
  if (!onPath.has(key) && H[i]?.[j] > 0) { onPath.add(key); path.push([i, j]); tree[i][j] = false; }
}
const pathIdx = new Map(path.map(([i, j], k) => [i * N + j, k]));
const pathAt = (t) => path[Math.max(0, Math.min(path.length - 1, Math.round(t * (path.length - 1))))];
// décors LoL qui apparaissent quand on zoome : une case voisine du sentier, à une hauteur donnée
const PROPS = [
  { t: 0.015, name: 'Tourelle', sp: ['..bb..', '.bccb.', '.bbbb.', '..gg..', '..gg..', '.gggg.', 'gggggg'], pal: { b: '#3b82f6', c: '#bfdbfe', g: '#64748b' } },
  { t: 0.07, name: 'Gromp', sp: ['.g..g.', 'gggggg', 'gyggyg', 'gggggg', '.g..g.'], pal: { g: '#65a30d', y: '#fde047' } },
  { t: 0.12, name: 'Champignon', sp: ['.pppp.', 'pgppgp', 'pppppp', '..ww..', '..ww..'], pal: { p: '#7c3aed', g: '#4ade80', w: '#e5e7eb' } },
  { t: 0.18, name: 'Balise', sp: ['.yy.', 'yrry', '.yy.', '.bb.', '.bb.', 'bbbb'], pal: { y: '#facc15', r: '#ef4444', b: '#57534e' } },
  { t: 0.25, name: 'Buff bleu', sp: ['..cc..', '.cbbc.', 'cbbbbc', '.bwwb.', '.b..b.'], pal: { b: '#1d4ed8', c: '#93c5fd', w: '#e0f2fe' } },
  { t: 0.32, name: 'Fruit de miel', sp: ['.yy.', 'yooy', '.yy.', '.gg.', 'g..g'], pal: { y: '#fde68a', o: '#f59e0b', g: '#16a34a' } },
  { t: 0.39, name: 'Buff rouge', sp: ['r.rr.r', '.rrrr.', 'rryyrr', '.rrrr.', '.r..r.'], pal: { r: '#b91c1c', y: '#fbbf24' } },
  { t: 0.46, name: 'Forge', sp: ['..oo..', '.oyyo.', '..oo..', 'aaaaaa', '.aaaa.', '..aa..'], pal: { o: '#f97316', y: '#fde047', a: '#475569' } },
  { t: 0.53, name: 'Balise', sp: ['.yy.', 'yrry', '.yy.', '.bb.', '.bb.', 'bbbb'], pal: { y: '#facc15', r: '#ef4444', b: '#57534e' } },
  { t: 0.6, name: 'Héraut', sp: ['.pppp.', 'pwppwp', 'pppppp', '.p..p.'], pal: { p: '#9333ea', w: '#f0abfc' } },
  { t: 0.68, name: 'Poro', sp: ['.wwww.', 'wbwwbw', 'wwppww', '.wwww.'], pal: { w: '#f8fafc', b: '#1e293b', p: '#f472b6' } },
  { t: 0.75, name: 'Œuf de glace', sp: ['.cc.', 'cwcc', 'cccc', 'cccc', '.cc.'], pal: { c: '#7dd3fc', w: '#f0f9ff' } },
  { t: 0.82, name: 'Poro', sp: ['.wwww.', 'wbwwbw', 'wwppww', '.wwww.'], pal: { w: '#f8fafc', b: '#1e293b', p: '#f472b6' } },
  { t: 0.9, name: 'Fosse du Baron', sp: ['.pppp.', 'pvvvvp', 'pvkkvp', 'pvvvvp', '.pppp.'], pal: { p: '#581c87', v: '#a855f7', k: '#1e1b4b' } },
  { t: 1, name: 'Nexus', sp: ['..cc..', '.cwwc.', 'cwccwc', '.cwwc.', '..cc..', '.gggg.'], pal: { c: '#38bdf8', w: '#e0f2fe', g: '#94a3b8' } },
].map((p) => {
  const [i, j] = pathAt(p.t);
  let best = [i, j];
  for (const [di, dj] of [[2, 0], [0, 2], [-2, 0], [0, -2], [1, 1], [-1, -1]]) { const a = i + di, b = j + dj; if (H[a]?.[b] > 0 && !onPath.has(a * N + b) && Math.abs(H[a][b] - H[i][j]) < 4) { best = [a, b]; break; } }
  if (p.t === 1) best = [i, j];
  tree[best[0]][best[1]] = false;
  return { ...p, cell: best };
});
// détails qui apparaissent au zoom : fleurs, buissons, petits sapins
const DECO = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  if (!(H[i][j] > 0 && H[i][j] < 18) || onPath.has(i * N + j) || tree[i][j]) continue;
  const r = rnd(); if (r > 0.55) continue;
  DECO.push([i, j, r < 0.2 ? 'tree' : r < 0.38 ? 'flower' : 'bush', ['#f472b6', '#facc15', '#f8fafc', '#a78bfa', '#fb923c'][Math.floor(rnd() * 5)], rnd()]);
}
const DECO_AT = new Map(DECO.map((d) => [d[0] * N + d[1], d]));
// hautes herbes (event) : quelques cellules basses fixes
const grass = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (H[i][j] > 0 && H[i][j] < 9 && !onPath.has(i * N + j) && C[i][j] > 0.62) grass.push([i, j]);

// mascotte de Claude Code (avatar par défaut) : petit bloc orange en pixel art, deux yeux, des bras et quatre pattes qui trottinent
// Clawd, la mascotte de Claude Code : bloc orange, deux yeux, deux bras, quatre pattes (marche en alternant les pattes)
const CLAWD_BODY = ['..oooooooo..', '..okooooko..', 'oooooooooooo', 'oooooooooooo', '..oooooooo..', '..oooooooo..', '..o.o..o.o..'];
const CLAWD = [[...CLAWD_BODY, '..o....o....'], [...CLAWD_BODY, '....o....o..']];
const CLAWD_BLINK = (rows) => rows.map((r, i) => (i === 1 ? r.replace(/k/g, 'o') : r));
const CLAUDE_PAL = { o: '#d97757', k: '#1f1e1d' };
function colorFor(h, v, isPath) {
  if (isPath) return shade([176, 138, 90], v);
  if (h <= 0) return null;
  if (h < 3) return shade([94, 168, 76], v);
  if (h < 10) return shade([62, 138, 64], v);
  if (h < 16) return shade([52, 108, 58], v);
  if (h < 21) return shade([118, 120, 134], v);
  if (h < 25) return shade([150, 152, 166], v);
  return shade([232, 238, 252], v * 0.5);
}
const shade = (c, v) => c.map((x) => Math.max(0, Math.min(255, Math.round(x * (0.92 + v * 0.16)))));
const css = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

export function createVoxelMountain() {
  const wrap = document.createElement('div'); wrap.className = 'voxwrap';
  const canvas = document.createElement('canvas'); canvas.className = 'voxel';
  canvas.width = LW; canvas.height = LH;
  const fit = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; const nw = Math.max(320, Math.min(1000, Math.round(LH * w / h))); if (nw !== LW) { LW = nw; canvas.width = LW; } };
  const over = document.createElement('canvas'); over.className = 'voxlabels';
  const hint = document.createElement('div'); hint.className = 'voxhint'; hint.textContent = 'Molette : zoom · double-clic : sur toi · glisser : tourner';
  wrap.append(canvas, over, hint);
  const g = canvas.getContext('2d'); const o = over.getContext('2d');
  let angle = 0.6, vel = 0.0016, drag = null, raf = 0, last = 0;
  // fs : durée de l'image en « pas » de 40 ms, pour une animation fluide à n'importe quelle fréquence d'écran
  let fs = 1; const ease = (k) => 1 - Math.pow(1 - k, fs);
  const FH = 3; // hauteur du point visé en vue globale (centre la montagne)
  let zoom = 1, zTarget = 1, focus = [0, 0, FH];
  let state = { camps: [], markers: [], divisions: [], event: null, graves: [] };
  // World Events : intensités qui glissent vers leur cible (banc au loin, mur, brouillard sur la montagne, Viego au sommet)
  const fog = { far: 0, wall: 0, over: 0, king: 0, ready: false, type: 'mist' }; // type : World Event dont on montre l'ambiance (gardé pendant le fondu de sortie)
  const puffs = Array.from({ length: 58 }, (_, i) => { const h = MAXH * (0.02 + 0.75 * ((i * 0.618) % 1)); const q = Math.abs(Math.sin(i * 127.1 + 3) * 43758.5) % 1; return { a: q * Math.PI * 2, r: 6 + (N / 2) * (1 - h / MAXH) * 1.05, h, w: 34 + (i * 7) % 30, v: 0.5 + ((i * 5) % 7) / 8, n: i % 3 }; });
  let climb = null; // { from, to, start, dur, down, meters, onEnd }
  const snow = Array.from({ length: 80 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, s: 0.2 + Math.random() * 0.5 }));
  const clouds = Array.from({ length: 7 }, (_, i) => ({ a: i * 0.9 + Math.random() * 0.5, r: 17 + Math.random() * 9, h: MAXH * (0.55 + Math.random() * 0.6), w: 22 + Math.random() * 26 }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let flashT = 0;
  let focusId = null; let hits = []; const appear = new Map(), leaving = new Map(), lastLbl = new Map(); let down = null;
  let aim = null;
  // zoome sur un joueur et tourne la montagne pour qu'il soit face à toi
  const BOSS_T = 1; // au sommet, visible de tous les côtés
  const spot = (id) => state.markers.find((x) => x.id === id) || (id === 'boss' && fog.king > 0 && fog.type !== 'market' ? { t: BOSS_T } : null) || (state.walkers || []).find((x) => x.id === id && x.t != null);
  const focusOn = (id) => {
    focusId = id; zTarget = Math.max(zTarget, 2.8);
    const m = spot(id); if (!m) return;
    const [i, j] = pathAt(Math.min(1, m.t)); const wx = i - cx, wy = j - cx;
    aim = Math.atan2(wx - wy, wx + wy);
  };

  canvas.addEventListener('pointerdown', (e) => { aim = null; down = { x: e.clientX, y: e.clientY }; drag = { x: e.clientX, a: angle }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) angle = drag.a + (e.clientX - drag.x) * 0.01; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, () => { drag = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); // la molette ne fait que zoomer ici, jamais défiler la page
     zTarget = Math.max(ZMIN, Math.min(ZMAX, zTarget * Math.exp(-e.deltaY * 0.0015))); }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (focusId) { focusId = null; zTarget = 2.6; return; } zTarget = zTarget > 1.5 ? 1 : 2.6; });
  // clic sur la bulle (ou le perso) d'un joueur : la caméra zoome et le suit
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const r = over.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    const h = hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (h) { focusOn(h.id); api.onPick?.(h.id); }
  });
  canvas.addEventListener('pointermove', (e) => { if (drag) return; const r = over.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; canvas.style.cursor = hits.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ? 'pointer' : ''; });


  // projection : monde -> écran interne (avec zoom centré sur le point suivi)
  let cs = 1, sn = 0, pf = [0, 0];
  const raw = (wx, wy, h) => { const rx = wx * cs - wy * sn, ry = wx * sn + wy * cs; return [(rx - ry) * TILE * 0.72, (rx + ry) * TILE * 0.36 - h * UNIT, rx + ry]; };
  const project = (wx, wy, h) => { const p = raw(wx, wy, h); return [LW / 2 + (p[0] - pf[0]) * zoom, LH * 0.5 + (p[1] - pf[1]) * zoom, p[2]]; };
  const at = (t, lift = 0) => { const [i, j] = pathAt(Math.min(1, Math.max(0, t))); return project(i - cx, j - cx, H[i][j] + lift); };
  // rectangles aux bords arrondis de façon cohérente : deux morceaux qui se touchent n'ont jamais de fente entre eux
  const R = (x, y, w, h, col) => { if (col) g.fillStyle = col; const x0 = Math.round(x), y0 = Math.round(y); g.fillRect(x0, y0, Math.max(1, Math.round(x + w) - x0), Math.max(1, Math.round(y + h) - y0)); };
  // case de sol voisine du chemin (jamais le chemin, jamais le vide) pour planter un décor dessus
  const groundNear = (i, j) => { for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [0, 2]]) { const a = i + di, b = j + dj; if (H[a]?.[b] > 0 && !onPath.has(a * N + b) && Math.abs(H[a][b] - H[i][j]) <= 2) return [a, b]; } return [i, j]; };

  let anchors = new Map(); let meIdx = -1;
  const anchor = (i, j, fn) => { const k = i * N + j; if (!anchors.has(k)) anchors.set(k, []); anchors.get(k).push(fn); };
  function drawTerrain() {
    const cells = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (H[i][j] > 0) {
      const wx = i - cx, wy = j - cx; cells.push([i, j, wx * sn + wy * cs + wx * cs - wy * sn]);
    }
    cells.sort((a, b) => a[2] - b[2]);
    const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    const light = [0.6, -0.8];
    const m = TILE * zoom * 1.5;
    for (const [i, j] of cells) {
      const h = H[i][j]; const wx = i - cx, wy = j - cx;
      const ctr = project(wx, wy, h);
      const fns = anchors.get(i * N + j);
      if (ctr[0] < -m || ctr[0] > LW + m || ctr[1] < -m || ctr[1] > LH + h * UNIT * zoom + m) { if (fns) for (const f of fns) f(); continue; }
      const isPath = onPath.has(i * N + j);
      // le chemin déjà parcouru s'illumine en doré
      const col = isPath && pathIdx.get(i * N + j) <= meIdx ? shade([236, 196, 104], C[i][j]) : colorFor(h, C[i][j], isPath);
      const L = fog.over > 0.01 && theme().land; // le sol change de couleur pendant l'event
      if (L) { const q = fog.over * L.amt * (isPath ? 0.35 : 1); for (let n = 0; n < 3; n++) col[n] = Math.round(col[n] + (L.top[n] * (0.9 + C[i][j] * 0.2) - col[n]) * q); }
      const top = corners.map(([a, b]) => project(wx + a, wy + b, h));
      for (let e = 0; e < 4; e++) {
        const [a1, b1] = corners[e], [a2, b2] = corners[(e + 1) % 4];
        const nx = (a1 + a2), ny = (b1 + b2);
        const rnx = nx * cs - ny * sn, rny = nx * sn + ny * cs;
        if (rnx + rny <= 0) continue;
        const nh = H[i + Math.sign(nx)]?.[j + Math.sign(ny)] ?? 0;
        if (nh >= h) continue;
        const p1 = top[e], p2 = top[(e + 1) % 4];
        const drop = (h - nh) * UNIT * zoom;
        const lit = 0.55 + 0.25 * Math.max(0, (rnx * light[0] + rny * light[1]) / Math.hypot(rnx, rny));
        const sideCol = h >= 25 ? [200, 208, 228] : h >= 16 ? [110, 112, 126] : [92, 70, 52];
        g.fillStyle = css(shade(sideCol, C[i][j]), lit);
        g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p2[0], p2[1] + drop); g.lineTo(p1[0], p1[1] + drop); g.closePath(); g.fill();
      }
      g.fillStyle = css(col);
      g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let k = 1; k < 4; k++) g.lineTo(top[k][0], top[k][1]); g.closePath(); g.fill();
      if (tree[i][j] && L?.dead && fog.over > 0.5) { // arbres morts
        const X = ctr[0], Y = ctr[1]; const k = zoom; g.fillStyle = '#1c1f1a'; R(X, Y - 7 * k, k, 7 * k); R(X - 2 * k, Y - 6 * k, 2 * k, k); R(X - 2 * k, Y - 8 * k, k, 2 * k); R(X + k, Y - 4 * k, 2 * k, k); R(X + 2 * k, Y - 6 * k, k, 2 * k);
      } else if (tree[i][j]) {
        const X = ctr[0], Y = ctr[1]; const k = zoom;
        R(X, Y - 2 * k, k, 2 * k, '#5a3d24');
        g.fillStyle = L?.tree && fog.over > 0.5 ? L.tree[C[i][j] > 0.5 ? 0 : 1] : C[i][j] > 0.5 ? '#2f6b35' : '#285c2e';
        R(X - 2 * k, Y - 4 * k, 5 * k, 2 * k); R(X - k, Y - 6 * k, 3 * k, 2 * k); R(X, Y - 8 * k, k, 2 * k);
      }
      const d = zoom >= 1.4 && DECO_AT.get(i * N + j);
      if (d) {
        const X = ctr[0] + (d[4] - 0.5) * TILE * zoom * 0.5, Y = ctr[1]; const k = Math.max(1, zoom * 0.7);
        g.globalAlpha = Math.min(1, (zoom - 1.4) / 0.4);
        if (d[2] === 'flower') { R(X, Y - 2 * k, k * 0.6, 2 * k, '#3f7d3a'); R(X - 0.5 * k, Y - 3 * k, 1.5 * k, 1.2 * k, d[3]); }
        else if (d[2] === 'bush') { R(X - 2 * k, Y - 2 * k, 4 * k, 2 * k, '#2f7a39'); R(X - k, Y - 3 * k, 2 * k, k, '#3f9a4a'); }
        else { R(X, Y - 1.5 * k, k, 1.5 * k, '#5a3d24'); R(X - 1.5 * k, Y - 3.5 * k, 4 * k, 2 * k, '#2a6a33'); R(X - 0.5 * k, Y - 5.5 * k, 2 * k, 2 * k, '#2f7a39'); }
        g.globalAlpha = 1;
      }
      if (fns) for (const f of fns) f();
    }
  }

  // un camp physique : replat, tente à la couleur du rang, feu de camp et grande bannière
  function drawCamp(c, t) {
    const [X0, Y0] = at(c.t); const X = Math.round(X0), Y = Math.round(Y0); const k = Math.max(1, zoom * 1.15);
    const col = c.reached ? c.color : c.master ? '#6b21a8' : '#3a4366'; // le camp Master reste violet même pas atteint
    // replat de pierre
    g.fillStyle = 'rgba(0,0,0,.28)'; R(X - 9 * k, Y - k, 18 * k, 2 * k);
    R(X - 8 * k, Y - 2 * k, 16 * k, 2 * k, c.reached ? '#8a7356' : '#4a4f63');
    // tente (triangle en escalier)
    for (let r = 0; r < 6; r++) R(X - 7 * k + r * k, Y - 3 * k - r * k, (11 - r * 2) * k, k, col);
    R(X - 3 * k, Y - 4 * k, 2 * k, 2 * k, '#0b1020');
    // bannière
    R(X + 5 * k, Y - 15 * k, k, 13 * k, '#e8ecff');
    flag(X + 5 * k, Y - 15 * k, k, 5, 4, col, t, c.t * 9);
    // feu de camp si atteint
    if (c.reached) {
      const f = reduce.matches ? 0 : (Math.sin(t / 90 + c.t * 30) > 0 ? 1 : 0);
      R(X - 9 * k, Y - 2 * k, 3 * k, k, '#5a3d24');
      R(X - 8.5 * k, Y - (3 + f) * k, 2 * k, (1 + f) * k, '#fb923c'); R(X - 8 * k, Y - (4 + f) * k, k, k, '#fde68a');
    }
  }

  // sprite pixel art : dessiné une fois en taille réelle, puis agrandi d'un bloc (zoom fluide, sans fentes)
  const spriteCache = new Map();
  function sprite(X, Y, k, rows, pal) {
    const key = rows.join('|') + JSON.stringify(pal);
    let off = spriteCache.get(key);
    if (!off) {
      off = document.createElement('canvas'); off.width = rows[0].length; off.height = rows.length;
      const c2 = off.getContext('2d');
      rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { c2.fillStyle = pal[ch]; c2.fillRect(x, y, 1, 1); } }));
      spriteCache.set(key, off);
    }
    const w = off.width * k, h = off.height * k;
    g.imageSmoothingEnabled = false;
    g.drawImage(off, X - w / 2, Y - h, w, h);
  }
  function drawProp(p, t) {
    const a = Math.min(1, (zoom - 1.5) / 0.5); if (a <= 0) return;
    const [i, j] = p.cell; const [X, Y] = project(i - cx, j - cx, H[i][j]);
    const k = Math.max(1, zoom * 0.8); const bob = p.name === 'Poro' && !reduce.matches ? Math.round(Math.abs(Math.sin(t / 250 + p.t * 20)) * -k) : 0;
    g.globalAlpha = a; g.fillStyle = 'rgba(0,0,0,.25)'; R(X - 3 * k, Y - 0.5 * k, 6 * k, k);
    sprite(X, Y + bob, k, p.sp, p.pal); g.globalAlpha = 1;
  }
  // ton avatar : le portrait en jeu du champion favori, pixelisé, sur un petit corps qui marche ; sinon un petit Claude
  const imgs = new Map();
  const getImg = (src) => { let im = imgs.get(src); if (!im) { im = new Image(); im.src = src; imgs.set(src, im); } return im; };
  // image d'un champion corrompu : assombrie et verdie, calculée une seule fois
  const tints = new Map();
  function tinted(src) {
    const im = getImg(src); if (!im.complete || !im.naturalWidth) return im;
    let c = tints.get(src);
    if (!c) {
      c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(4,47,40,.45)'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = 'rgba(52,211,153,.38)'; x.fillRect(0, 0, c.width, c.height);
      Object.assign(c, { complete: true, naturalWidth: c.width, naturalHeight: c.height }); tints.set(src, c);
    }
    return c;
  }
  // perso sur la montagne : le champion choisi (portrait carré sur un petit corps), sinon Clawd
  function drawAvatar(m, t) {
    const ph = m.me ? 0 : m.t * 40;
    const bob = reduce.matches ? 0 : Math.round(Math.abs(Math.sin(t / 220 + ph)) * -zoom);
    const [X, Y0] = m.pos || at(m.t); const Y = Y0 + bob; const k = Math.max(1, zoom * 1.05);
    g.fillStyle = 'rgba(0,0,0,.35)'; R(X - 4 * k, Y - 0.5 * k, 8 * k, 1.5 * k);
    const f = m.me ? state.fav : m.fav;
    if (!f) {
      const step = reduce.matches ? 0 : Math.floor(t / 260 + ph) % 2; const kk = Math.max(1, zoom * 0.8);
      const blink = !reduce.matches && ((t + ph * 500) % 3200) < 140;
      sprite(X, Y - (step ? 1 : 0), kk, blink ? CLAWD_BLINK(CLAWD[step]) : CLAWD[step], CLAUDE_PAL);
      return true;
    }
    // sprite 2.5D pixelisé du champion (prototype), avec une respiration en idle
    if (f.sprite) {
      const sp = f.corrupted ? tinted(f.sprite) : getImg(f.sprite);
      if (sp.complete && sp.naturalWidth) {
        const br = reduce.matches ? 0 : Math.sin(t / 380 + ph);
        const px = k, h = sp.naturalHeight * px * (1 + 0.04 * br), w = sp.naturalWidth * px * (1 - 0.02 * br); // gros pixels, taille d'un perso de la montagne
        g.imageSmoothingEnabled = false; g.drawImage(sp, X - w / 2, Y0 - h + k * 0.5, w, h);
        if (f.shiny && !reduce.matches && (t % 1400) < 120) { g.fillStyle = '#fde68a'; R(X + w / 3, Y0 - h * 0.8, k, k); }
        return true;
      }
    }
    const im = f.corrupted ? tinted(f.icon) : getImg(f.icon);
    // la photo de profil EST le corps : bras et jambes de stickman en pixels, directement autour du cadre
    const step = reduce.matches ? 0 : Math.floor(t / 200 + ph) % 2; const ink = '#0b1020';
    const hs = 10 * k; const hx = X - hs / 2, hy = Y - 4 * k - hs;
    // jambes (pas alternés) et pieds
    R(X - 2 * k, Y - 4 * k, k, 2 * k, ink); R(X - (2 + step) * k, Y - 2 * k, k, 2 * k, ink); R(X - (3 + step) * k, Y - k, k, k, ink);
    R(X + k, Y - 4 * k, k, 2 * k, ink); R(X + (2 - step) * k, Y - 2 * k, k, 2 * k, ink); R(X + (3 - step) * k, Y - k, k, k, ink);
    // bras qui se balancent, mains en couleur du joueur
    const ay = hy + hs * 0.45, sw = step ? 1 : -1;
    R(hx - k, ay, k, k, ink); R(hx - 2 * k, ay + sw * k, k, k, ink); R(hx - 3 * k, ay + 2 * sw * k, k, k, m.color);
    R(hx + hs, ay, k, k, ink); R(hx + hs + k, ay - sw * k, k, k, ink); R(hx + hs + 2 * k, ay - 2 * sw * k, k, k, m.color);
    if (im.complete && im.naturalWidth) { g.imageSmoothingEnabled = false; g.drawImage(im, hx, hy, hs, hs); }
    else R(hx, hy, hs, hs, '#334155');
    g.strokeStyle = f.shiny ? '#f5c542' : m.me ? '#0b1020' : m.color; g.lineWidth = 1; g.strokeRect(Math.round(hx) + 0.5, Math.round(hy) + 0.5, Math.round(hs) - 1, Math.round(hs) - 1);
    return true;
  }
  function drawDivision(d) {
    const [X, Y] = at(d.t); const k = Math.max(1, zoom * 0.9);
    R(X - k, Y - 4 * k, 2 * k, 4 * k, d.reached ? '#f5e7c6' : '#6b7280'); R(X - 1.5 * k, Y - 5 * k, 3 * k, k, d.reached ? d.color : '#4b5563');
  }

  // drapeau qui ondule colonne par colonne : tissu continu, sans trous
  function flag(X, Ytop, k, w, h, col, t, phase = 0) {
    for (let c = 0; c < w; c++) {
      const dy = reduce.matches ? 0 : Math.round(Math.sin(t / 240 - c * 0.8 + phase) * 0.6 * c / w * k) ;
      const hh = h - (c === w - 1 ? 1 : 0);
      R(X + k + c * k, Ytop + dy, k, hh * k, col);
      if (c % 2) { g.fillStyle = 'rgba(0,0,0,.14)'; R(X + k + c * k, Ytop + dy, k, hh * k); }
    }
  }
  // tombes des champions morts, plantées à côté du chemin là où ils sont tombés
  function graveCell([i, j], n) {
    const opts = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2]];
    for (let q = 0; q < opts.length; q++) { const [di, dj] = opts[(q + n * 3) % opts.length]; const a = i + di, b = j + dj; if (H[a]?.[b] > 0 && !onPath.has(a * N + b)) return [a, b]; }
    return groundNear(i, j);
  }
  function drawGrave(i, j, gr, t) {
    const [X0, Y0] = project(i - cx, j - cx, H[i][j]); const k = Math.max(0.8, zoom * 0.9); const X = X0, Y = Y0 + 1;
    g.fillStyle = 'rgba(0,0,0,.3)'; R(X - 3 * k, Y - 0.5 * k, 6 * k, k);
    R(X - 2 * k, Y - 6 * k, 4 * k, 6 * k, '#8b93a7'); R(X - 1.5 * k, Y - 7 * k, 3 * k, k, '#8b93a7'); R(X - 2 * k, Y - 6 * k, k, 6 * k, '#a8b0c4');
    R(X - 0.5 * k, Y - 5 * k, k, 3 * k, '#4b5263'); R(X - 1.5 * k, Y - 4.2 * k, 3 * k, k, '#4b5263');
    if (gr.shiny) R(X + 1.2 * k, Y - 7.5 * k, k * 0.8, k * 0.8, '#fde68a');
    // petite flamme de bougie qui vacille
    if (fog.type === 'death' && fog.over > 0.3) { // les morts répondent à l'appel : une âme brûle sur chaque tombe
      const f = reduce.matches ? 0 : Math.round(Math.sin(t / 160 + i * 2)); g.globalAlpha = fog.over * 0.9; R(X - 1.5 * k, Y - (10 + f) * k, 3 * k, (3 + f) * k, '#65a30d'); R(X - 0.5 * k, Y - (12 + f) * k, k, 3 * k, '#d9f99d'); g.globalAlpha = 1; return;
    }
    if (!reduce.matches && zoom > 1.6) { const f = Math.sin(t / 120 + i) > 0; R(X + 2.6 * k, Y - 1.6 * k, k * 0.7, k * 1.4, '#e2e8f0'); R(X + 2.6 * k, Y - (f ? 2.8 : 2.5) * k, k * 0.7, k, f ? '#fbbf24' : '#f97316'); }
  }
  function drawMarker(m, t) {
    if ((m.me || m.avatar) && drawAvatar(m, t)) return;
    const bob = reduce.matches ? 0 : Math.round(Math.sin(t / 300 + (m.me ? 0 : 2)) * zoom);
    const [X0, Y0] = at(m.t); const X = Math.round(X0), Y = Math.round(Y0) + bob; const k = Math.max(1, zoom * (m.me ? 1.1 : 0.9));
    R(X - k, Y - k, 3 * k, k, '#4a2e16');
    R(X, Y - 14 * k, k, 14 * k, '#e8ecff');
    flag(X, Y - 14 * k, k, 6, 4, m.color, t, m.t * 7);
    if (m.me) { R(X - k, Y - 17 * k, 3 * k, k, 'rgba(255,255,255,.9)'); R(X, Y - 18 * k, k, 3 * k); }
  }

  // ---- World Events : l'ambiance (couleurs dans bosses.js) ----
  const theme = () => THEMES[fog.type] || THEMES.mist;
  // nappe de brume en pixels tramés, dessinée une fois par event puis agrandie
  const puffCache = {};
  const puffSprites = () => (puffCache[fog.type] ||= [0, 1, 2].map((n) => {
    const cols = theme().puff;
    const c = document.createElement('canvas'); c.width = 44; c.height = 16; const x = c.getContext('2d');
    const blobs = [[10 + n * 3, 10, 8, 5], [22, 8 - n, 11, 7], [33 - n * 2, 10, 8, 5]];
    for (let py = 0; py < 16; py++) for (let px = 0; px < 44; px++) {
      const d = Math.min(...blobs.map(([bx, by, rx, ry]) => Math.hypot((px - bx) / rx, (py - by) / ry)));
      if (d > 1 || (d > 0.72 && (px + py) % 2) || (d > 0.88 && py % 2)) continue;
      x.fillStyle = d < 0.4 ? `rgba(${cols[0]},.55)` : d < 0.72 ? `rgba(${cols[1]},.6)` : `rgba(${cols[2]},.7)`; x.fillRect(px, py, 1, 1);
    }
    return c;
  }));
  const drawPuff = (n, X, Y, w, a) => { if (a <= 0.01) return; g.globalAlpha = a; g.imageSmoothingEnabled = false; g.drawImage(puffSprites()[n], Math.round(X - w / 2), Math.round(Y - w * 0.2), Math.round(w), Math.round(w * 0.36)); g.globalAlpha = 1; };
  // la brume qui approche : un banc sombre posé derrière l'île, dans une seule direction. On ne le voit
  // que lorsque la montagne est tournée de façon à l'avoir juste derrière elle.
  const farPuffs = Array.from({ length: 16 }, (_, i) => ({ da: (((i * 0.618) % 1) - 0.5) * 1.3, r: 21 + (i % 4) * 2, h: ((i * 5) % 7) * 1.3 - 5, w: 80 + ((i * 29) % 50), n: i % 3 }));
  // Festival des Masques : pas de brume, seulement de minuscules lanternes qui flottent autour de la montagne
  const FAR_LANTERNS = Array.from({ length: 16 }, (_, i) => ({ a: i * 2.39996, r: 20 + (i % 4) * 1.6, h: 3 + ((i * 7) % 16) * 1.5, v: 1 + (i % 3) * 0.25, c: [['#fef3c7', '#f59e0b'], ['#fdf4ff', '#c026d3'], ['#ffffff', '#818cf8']][i % 3], g: ['251,191,36', '217,70,239', '129,140,248'][i % 3] }));
  function farLanterns(t, front) {
    if (fog.type !== 'masks' || fog.far < 0.01) return;
    const still = reduce.matches; const k = Math.max(1, Math.round(zoom * 0.8));
    for (const [i, l] of FAR_LANTERNS.entries()) {
      const a = l.a + (still ? 0 : (t / 42000) * l.v); const [X, Y, depth] = project(Math.cos(a) * l.r, Math.sin(a) * l.r, l.h + (still ? 0 : Math.sin(t / 1700 + i * 1.9) * 0.9));
      if (depth >= 0 !== front) continue;
      const q = still ? 0.9 : 0.8 + 0.2 * Math.sin(t / 500 + i * 2.3);
      g.globalAlpha = fog.far * q; halo(X + k / 2, Y + k, 8 * k, l.g, 0.5);
      g.globalAlpha = fog.far * q; R(X, Y - 2 * k, k, k, '#3b2a1c'); R(X - k, Y - k, 3 * k, 3 * k, l.c[1]); R(X, Y - k, k, 3 * k, l.c[0]); R(X, Y + 2 * k, k, k, l.c[1]); g.globalAlpha = 1;
    }
  }
  function farMist(t) {
    if (fog.far < 0.01) return;
    if (fog.type === 'masks') { fog.dir = state.mist?.dir ?? fog.dir ?? 0; farLanterns(t, false); return; }
    const dir = state.mist?.dir ?? fog.dir ?? 0; fog.dir = dir;
    const facing = -project(Math.cos(dir), Math.sin(dir), 0)[2] / Math.SQRT2; // 1 : pile derrière la montagne
    const v = Math.max(0, Math.min(1, (facing - 0.72) / 0.24)); const a = v * v * (3 - 2 * v) * fog.far;
    if (a < 0.01) return;
    const drift = reduce.matches ? 0 : Math.sin(t / 6000) * 0.03;
    for (const p of farPuffs) { const [X, Y] = project(Math.cos(dir + p.da + drift) * p.r, Math.sin(dir + p.da + drift) * p.r, p.h); drawPuff(p.n, X, Y, p.w * zoom, a * 0.34); }
    if (fog.type === 'mist') return;
    // un signe propre à l'event, tout petit au loin : une lueur qui vacille
    const [X, Y] = project(Math.cos(dir) * 24, Math.sin(dir) * 24, 1); const q = reduce.matches ? 0.6 : 0.5 + 0.5 * Math.sin(t / 700) * Math.sin(t / 1900);
    g.globalAlpha = a * q * 0.75; g.fillStyle = theme().color; g.fillRect(Math.round(X), Math.round(Y), 2, 2); g.globalAlpha = 1;
  }
  // le mur de brume, loin derrière la montagne : il roule lentement, des yeux s'y allument
  function mistWall(t) {
    const k = fog.wall * theme().thick; if (k < 0.01) return; const deep = theme().puff[2], eyes = theme().puff[0];
    const drift = reduce.matches ? 0 : t / 90; const base = LH * (1.02 - 0.56 * k) + (zoom - 1) * 26;
    const gr = g.createLinearGradient(0, base - 70, 0, LH); gr.addColorStop(0, `rgba(${deep},0)`); gr.addColorStop(0.35, `rgba(${deep},${0.55 * k})`); gr.addColorStop(1, `rgba(${deep},${0.85 * k})`);
    g.fillStyle = gr; g.fillRect(0, base - 70, LW, LH - base + 70);
    for (let row = 0; row < 8; row++) for (let i = 0; i < 9; i++) {
      const span = LW + 160; const x = (((i * span) / 9 + drift * (0.5 + row * 0.35) - angle * 60 * (row + 1) * 0.4) % span + span) % span - 80;
      const y = base - 42 + row * 24 + Math.sin(i * 2.1 + row + drift / 30) * 9;
      drawPuff((i + row) % 3, x, y, 120 + ((i * 37 + row * 23) % 60), k * Math.min(0.95, 0.42 + row * 0.13));
    }
    if (!reduce.matches && !['ice', 'sun', 'time', 'market'].includes(fog.type)) for (let i = 0; i < 6; i++) { // paires d'yeux
      const q = (t / 1000 + i * 1.7) % 7; if (q > 1.6) continue;
      const a = Math.sin((q / 1.6) * Math.PI) * k; const x = LW * ((i * 0.37 + 0.06) % 1), y = base - 24 + ((i * 17) % 30);
      g.fillStyle = `rgba(${eyes},${a})`; g.fillRect(Math.round(x), Math.round(y), 2, 1); g.fillRect(Math.round(x) + 5, Math.round(y), 2, 1);
    }
  }
  // le temps qu'il fait pendant l'event : [couleurs, vitesse x, vitesse y, largeur, hauteur, vacille]
  const SKY = { blizzard: [['#ffffff', '#dbeafe'], -2.6, 1.5, 2, 1], petals: [['#ddd6fe', '#f0abfc', '#e9d5ff'], 0.5, 0.45, 2, 1], souls: [['#bef264', '#84a83c'], 0.1, -0.35, 1, 2, 1], fireflies: [['#fde68a', '#fbbf24'], 0.12, -0.08, 1, 1, 1], rain: [['#93a9bd', '#64748b'], -0.7, 4.2, 1, 4], embers: [['#fb7185', '#f97316', '#fde68a'], 0.3, -0.7, 1, 1, 1], sand: [['#fcd34d', '#d6a53a'], 2.4, 0.25, 2, 1], frozen: [['#bfdbfe', '#fde68a'], 0, 0, 1, 1, 1] };
  const weather = (t) => {
    const [cols, vx, vy, w, h, blink] = SKY[theme().snow]; const wave = reduce.matches ? 0 : 1; const step = theme().snow === 'frozen' && Math.floor(t / 2600) % 3 === 2 ? -1.6 : 0; // l'heure brisée : la neige reste en l'air, puis remonte
    snow.forEach((f, n) => {
      f.x += ((vx * (0.6 + f.s)) + Math.sin(t / 900 + n) * 0.12) * fs * wave; f.y += (vy + step) * (0.5 + f.s) * fs * wave;
      if (f.x < 0) f.x += LW; if (f.x > LW) f.x -= LW; if (f.y < 0) f.y += LH; if (f.y > LH) f.y -= LH;
      g.globalAlpha = blink ? 0.35 + 0.6 * Math.abs(Math.sin(t / 700 + n * 1.7)) : 0.8; g.fillStyle = cols[n % cols.length]; g.fillRect(Math.round(f.x), Math.round(f.y), w, h);
    });
    g.globalAlpha = 1;
  };
  let labels = [];
  const bossHere = (m) => !!m && m.phase !== 'horizon' && (m.type !== 'mist' || m.phase === 'viego');
  // spectres : ils dérivent lentement autour de la montagne, sans jamais toucher le sol
  const orbit = (w, i, t) => {
    const still = reduce.matches; const a = (still ? 0 : t / 30000) + i * 2.4; const rr = 15 + (i % 3) * 2;
    const h = 14 + (i % 4) * 2.4 + (still ? 0 : Math.sin(t / 1500 + i * 1.9) * 1.3);
    const p = project(Math.cos(a) * rr, Math.sin(a) * rr, h), q = project(Math.cos(a + 0.05) * rr, Math.sin(a + 0.05) * rr, h);
    return { w, p, i, dir: Math.max(-1, Math.min(1, (q[0] - p[0]) / (7 * zoom))) }; // dir : sens et force du mouvement à l'écran
  };
  // le portrait du champion, translucide, sans bras ; ses jambes traînent derrière lui comme un voile
  function drawSpectre({ w, p, i, dir }, t) {
    const k = Math.max(1, zoom); const [X, Y] = p; const im = w.icon && tinted(w.icon);
    const hs = 11 * k, x0 = X - hs / 2, y0 = Y - hs; const wave = (n) => (reduce.matches ? 0 : Math.sin(t / 420 + i * 2 - n * 0.75));
    const a = 0.74 + (reduce.matches ? 0 : 0.12 * Math.sin(t / 900 + i));
    const au = g.createRadialGradient(X, Y - hs / 2, hs * 0.3, X, Y - hs / 2, hs * 1.25); au.addColorStop(0, 'rgba(110,231,183,.34)'); au.addColorStop(1, 'rgba(110,231,183,0)');
    g.fillStyle = au; g.fillRect(X - hs * 1.3, Y - hs * 1.8, hs * 2.6, hs * 2.6);
    // jambes : deux filets qui partent du bas du corps, vers l'arrière, et s'effacent
    const sp = Math.abs(dir), sens = -Math.sign(dir || 1);
    for (const leg of [-1, 1]) for (let n = 0; n < 11; n++) {
      const th = (n < 4 ? 2.2 : n < 8 ? 1.6 : 1) * k;
      const lx = X + leg * 2.8 * k - th / 2 + sens * sp * n * k + (1 - sp) * wave(n) * n * 0.14 * k;
      const ly = Y - k + n * (1 - 0.45 * sp) * k + sp * wave(n + leg) * n * 0.13 * k;
      g.fillStyle = `rgba(167,243,208,${a * (1 - n / 12)})`; R(lx, ly, th, th);
    }
    g.globalAlpha = Math.min(1, a + 0.12);
    // corps aux coins arrondis : trois bandes du portrait, sans cadre
    const band = (dx, dy, w, h) => { if (im?.complete && im.naturalWidth) { const q = im.naturalWidth / hs; g.imageSmoothingEnabled = false; g.drawImage(im, dx * q, dy * q, w * q, h * q, x0 + dx, y0 + dy, w, h); } else R(x0 + dx, y0 + dy, w, h, '#1f6f5c'); };
    band(2 * k, 0, hs - 4 * k, k); band(k, k, hs - 2 * k, k); band(0, 2 * k, hs, hs - 3 * k); band(k, hs - k, hs - 2 * k, k);
    g.globalAlpha = 1;
  }
  // position continue sur le sentier (les prisonniers marchent sans à-coups)
  const along = (t) => { const f = Math.max(0, Math.min(1, t)) * (path.length - 1), a = path[Math.floor(f)], b = path[Math.min(path.length - 1, Math.ceil(f))], q = f % 1; const mix = (x, y) => x + (y - x) * q; return project(mix(a[0], b[0]) - cx, mix(a[1], b[1]) - cx, mix(H[a[0]][a[1]], H[b[0]][b[1]])); };
  function drawCaptive(w, t) {
    w.pos = along(w.t); drawAvatar({ t: w.t, pos: w.pos, fav: { icon: w.icon, sprite: w.sprite, corrupted: w.color === '#34d399' }, color: w.color }, t);
    const k = Math.max(1, zoom); // fumerolles
    if (w.kind === 'frozen') { // pris dans un bloc de glace, planté sur le sentier
      const [X, Y] = w.pos; g.fillStyle = 'rgba(186,230,253,.42)'; R(X - 7 * k, Y - 15 * k, 14 * k, 16 * k); R(X - 5 * k, Y - 18 * k, 9 * k, 3 * k);
      g.fillStyle = 'rgba(240,249,255,.85)'; R(X - 7 * k, Y - 15 * k, k, 14 * k); R(X - 5 * k, Y - 18 * k, 7 * k, k); R(X + 2 * k, Y - 11 * k, k, 5 * k); R(X + 3 * k, Y - 13 * k, k, 2 * k);
      return;
    }
    g.fillStyle = w.color; if (!reduce.matches) for (let q = 0; q < 3; q++) { const f = (t / 900 + q / 3) % 1; g.globalAlpha = 0.7 * (1 - f); R(w.pos[0] + (q - 1) * 4 * k + Math.sin(f * 6 + q) * k, w.pos[1] - (4 + f * 14) * k, k, k); } g.globalAlpha = 1;
  }
  function drawBoss(t) {
    if (fog.type === 'market') return null; // Tahm Kench reste sur son bateau
    const { rows, pal } = BOSSES[fog.type], C = theme();
    const [X, Y0] = at(BOSS_T); const k = Math.max(1.5, zoom * 1.25); const f = fog.king;
    const Y = Y0 - (1 - f) * 40 - (reduce.matches ? 0 : (1 + Math.sin(t / 420)) * 0.8 * k);
    g.globalAlpha = f;
    const pulse = reduce.matches ? 1 : 0.85 + 0.15 * Math.sin(t / 300);
    const au = g.createRadialGradient(X, Y - 9 * k, 1, X, Y - 9 * k, 22 * k * pulse); au.addColorStop(0, `${C.color}8c`); au.addColorStop(1, `${C.color}00`);
    g.fillStyle = au; g.fillRect(X - 24 * k, Y - 33 * k, 48 * k, 48 * k);
    g.fillStyle = 'rgba(0,0,0,.4)'; R(X - 5 * k, Y0 - 0.5 * k, 10 * k, 1.5 * k);
    sprite(X + 2 * k, Y, k, rows, pal);
    if (!reduce.matches) for (let q = 0; q < 6; q++) { const e = (t / 1300 + q / 6) % 1; g.fillStyle = `rgba(${C.puff[0]},${0.8 * (1 - e) * f})`; R(X + Math.sin(q * 2.1 + e * 3) * 8 * k, Y - e * 26 * k, k * 0.8, k * 0.8); }
    g.globalAlpha = 1;
    return { x: X + k, y: Y - 20 * k, text: `World Boss · ${state.mist?.boss || ''}`, color: C.color, id: 'boss', bold: true };
  }
  // le bateau du Frog Market accoste au pied de la montagne, du côté où sa lanterne brillait
  function drawBoat(t) {
    const dir = fog.dir ?? 0, f = fog.king; const r = N / 2 + 0.5 + (1 - f) * 16; const k = Math.max(1.3, zoom * 1.1);
    const [X, Y0, depth] = project(Math.cos(dir) * r, Math.sin(dir) * r, 0); const Y = Y0 + (reduce.matches ? 0 : Math.round(Math.sin(t / 800) * 1.2 * k));
    return { depth, draw() {
      g.globalAlpha = Math.min(1, f * 1.6);
      const l = g.createRadialGradient(X, Y - 14 * k, 1, X, Y - 14 * k, 20 * k); l.addColorStop(0, 'rgba(251,191,36,.45)'); l.addColorStop(1, 'rgba(251,191,36,0)'); g.fillStyle = l; g.fillRect(X - 20 * k, Y - 34 * k, 40 * k, 40 * k);
      sprite(X - 4 * k, Y - 2 * k, k, BOSSES.market.rows, BOSSES.market.pal); sprite(X, Y + 5 * k, k * 1.25, MARKET_BOAT.rows, MARKET_BOAT.pal);
      g.fillStyle = 'rgba(190,220,255,.35)'; for (let q = -2; q <= 2; q++) R(X + q * 6 * k + (reduce.matches ? 0 : Math.sin(t / 600 + q) * 2 * k), Y + (5 + (q & 1)) * k, 4 * k, k * 0.7);
      g.globalAlpha = 1;
      labels.push({ x: X, y: Y - 22 * k, text: 'Tahm Kench', color: '#fbbf24', id: 'boss', bold: true });
    } };
  }
  // décor lointain de l'event, derrière la montagne
  function backdrop(t) {
    const k = fog.over; if (k < 0.01) return;
    // les lunes restent haut dans le coin du ciel, même en zoomant : la montagne ne passe jamais devant
    const moon = fog.type === 'market' || fog.type === 'death';
    const X = moon ? LW * 0.88 : LW * 0.73 + (raw(0, 0, 0)[0] - pf[0]) * zoom, Y = moon ? LH * 0.12 : LH * 0.17 + (zoom - 1) * 18; const still = reduce.matches;
    g.globalAlpha = k;
    const glow = (r, a) => { const l = g.createRadialGradient(X, Y, 1, X, Y, r); l.addColorStop(0, `${theme().color}${a}`); l.addColorStop(1, `${theme().color}00`); g.fillStyle = l; g.fillRect(X - r, Y - r, r * 2, r * 2); };
    const disc = (r, col) => { g.fillStyle = col; for (let y = -r; y <= r; y += 2) { const w = Math.floor(Math.sqrt(r * r - y * y) / 2) * 2; g.fillRect(Math.round(X - w), Math.round(Y + y), w * 2, 2); } };
    if (fog.type === 'sun') { // le Disque solaire et ses rayons, un cran allumé par victoire
      glow(120, '66'); const n = state.mist?.notches ?? 0;
      for (let q = 0; q < 12; q++) { const a = q * Math.PI / 6 + (still ? 0 : t / 14000); const on = q % 4 < 1 ? true : n >= (q % 4); g.fillStyle = on ? '#fde68a' : '#8a5a1c'; for (let r = 38; r < 50; r += 2) g.fillRect(Math.round(X + Math.cos(a) * r), Math.round(Y + Math.sin(a) * r), 2, 2); }
      disc(32, '#b45309'); disc(28, '#f59e0b'); disc(18, '#fde047'); disc(9, '#fffbeb');
    } else if (fog.type === 'time') { // un cadran dont les aiguilles reviennent en arrière
      glow(100, '44'); disc(36, '#8a6a24'); disc(32, '#0f2747'); g.fillStyle = '#d6a53a';
      for (let q = 0; q < 12; q++) { const a = q * Math.PI / 6; g.fillRect(Math.round(X + Math.cos(a) * 27) - 1, Math.round(Y + Math.sin(a) * 27) - 1, 3, 3); }
      const hand = (a, len, w, col) => { g.fillStyle = col; for (let r = 0; r < len; r += 1) g.fillRect(Math.round(X + Math.cos(a) * r - w / 2), Math.round(Y + Math.sin(a) * r - w / 2), w, w); };
      const s = still ? 1 : -t / 1000; hand(s * 0.12, 14, 3, '#f1f5f9'); hand(s * 0.7, 23, 2, '#93c5fd');
    } else if (fog.type === 'scythe' || fog.type === 'conquest' || fog.type === 'list') { glow(80, '40'); disc(22, fog.type === 'list' ? '#475569' : '#7f1d1d'); disc(18, fog.type === 'list' ? '#94a3b8' : '#dc2626'); }
    else if (fog.type === 'masks') { // les deux masques se tournent autour
      glow(90, '3a'); const a = still ? 0.4 : t / 5000;
      const M = [['#f8fafc', '#312e5e'], ['#1e1b3a', '#7dd3fc']]; M.forEach(([bg, eye], n) => { const mx = Math.round(X + Math.cos(a + n * Math.PI) * 28), my = Math.round(Y + Math.sin(a + n * Math.PI) * 12); g.fillStyle = bg; [[8, 0], [10, 2], [10, 4], [9, 6], [8, 8], [6, 10], [4, 12]].forEach(([w, y]) => g.fillRect(mx - w, my + y - 6, w * 2, 2)); g.fillStyle = eye; g.fillRect(mx - 6, my - 1, 4, 2); g.fillRect(mx + 2, my - 1, 4, 2); });
    } else if (fog.type === 'ice') { // aurore boréale : trois rideaux de colonnes qui ondulent
      for (let c = 0; c < 3; c++) for (let x = 0; x < LW; x += 3) {
        const s = still ? 0 : t / (2600 + c * 900); const y = LH * (0.08 + c * 0.075) + Math.sin(x / 38 + s + c * 2) * 11 + Math.sin(x / 17 - s * 1.3) * 4; const h = 22 + 14 * Math.sin(x / 23 + s * 1.7 + c);
        const a = k * (0.1 + 0.12 * (0.5 + 0.5 * Math.sin(x / 31 - s * 2 + c * 3))); g.fillStyle = ['rgba(94,234,212,', 'rgba(125,211,252,', 'rgba(196,181,253,'][c] + a + ')'; g.fillRect(x, Math.round(y), 3, Math.round(h)); g.fillStyle = `rgba(240,249,255,${a * 1.4})`; g.fillRect(x, Math.round(y + h), 3, 2);
      }
    } else if (fog.type === 'death') { // la nécropole du Royaume des morts, et sa lune malade
      glow(120, '3a'); disc(24, '#4d6b1f'); disc(20, '#a3c94a'); g.fillStyle = '#5f7d28'; g.fillRect(Math.round(X) - 10, Math.round(Y) - 6, 7, 6); g.fillRect(Math.round(X) + 3, Math.round(Y) - 6, 7, 6); g.fillRect(Math.round(X) - 5, Math.round(Y) + 7, 2, 6); g.fillRect(Math.round(X) - 1, Math.round(Y) + 7, 2, 6); g.fillRect(Math.round(X) + 3, Math.round(Y) + 7, 2, 6);
      const base = LH * 0.62 + (zoom - 1) * 26; for (let q = 0; q < 15; q++) { const w = 14 + (q * 7) % 13, h = 46 + (q * 37) % 62, x = Math.round(((q * 43 - angle * 26) % (LW + 60) + LW + 60) % (LW + 60) - 30); g.fillStyle = '#0c1712'; g.fillRect(x, base - h, w, h + 60); g.fillRect(x + 3, base - h - 7, w - 6, 7); g.fillRect(x + (w >> 1) - 1, base - h - 16, 2, 10); if (still || Math.sin(t / 900 + q * 2) > -0.4) { g.fillStyle = '#84cc16'; g.fillRect(x + 4, base - h + 9, 2, 4); g.fillRect(x + w - 6, base - h + 20, 2, 4); } }
    } else if (fog.type === 'market') { // pleine lune sur le fleuve
      glow(100, '38'); disc(26, '#b98a3a'); disc(23, '#fde68a'); g.fillStyle = '#eacb6a'; g.fillRect(Math.round(X) - 12, Math.round(Y) - 6, 8, 6); g.fillRect(Math.round(X) + 5, Math.round(Y) + 4, 6, 5); g.fillRect(Math.round(X) - 2, Math.round(Y) + 11, 5, 3);
      for (let q = 0; q < 16; q++) { const y = LH * 0.7 + q * 7 + (zoom - 1) * 20, w = 10 + q * 3 + (still ? 0 : Math.sin(t / 500 + q * 1.3) * 7); g.fillStyle = `rgba(253,230,138,${k * (0.2 - q * 0.011)})`; g.fillRect(Math.round(X - w + (still ? 0 : Math.sin(t / 700 + q) * 4)), Math.round(y), Math.round(w * 2), 2); }
    }
    g.globalAlpha = 1;
    if ((fog.type === 'conquest' || fog.type === 'death') && !still) for (let q = 0; q < 7; q++) { // corbeaux
      const a = t / 5200 + q * 0.9, x = X + Math.cos(a) * (70 + q * 9), y = Y + 10 + Math.sin(a * 1.3) * 16 + q * 3, up = Math.floor(t / 160 + q) % 2; g.fillStyle = `rgba(10,6,8,${0.9 * k})`; g.fillRect(Math.round(x), Math.round(y), 3, 2); g.fillRect(Math.round(x) - 3, Math.round(y) - (up ? 2 : -1), 3, 1); g.fillRect(Math.round(x) + 3, Math.round(y) - (up ? 2 : -1), 3, 1);
    }
  }
  // ---- décor planté sur l'île pendant l'event : il tourne avec la montagne et se cache derrière elle ----
  const ring = (a, r) => { const i = Math.round(cx + Math.cos(a) * r), j = Math.round(cx + Math.sin(a) * r); return H[i]?.[j] && !onPath.has(i * N + j) ? [i, j] : null; };
  const plant = (cell, fn) => { if (cell) anchor(cell[0], cell[1], () => { const [X, Y] = project(cell[0] - cx, cell[1] - cx, H[cell[0]][cell[1]]); g.globalAlpha = fog.over; fn(X, Y, Math.max(1.5, zoom * 1.25)); g.globalAlpha = 1; }); };
  const halo = (X, Y, r, col, a) => { const l = g.createRadialGradient(X, Y, 1, X, Y, r); l.addColorStop(0, `rgba(${col},${a})`); l.addColorStop(1, `rgba(${col},0)`); g.fillStyle = l; g.fillRect(X - r, Y - r, r * 2, r * 2); };
  const flick = (t, q) => (reduce.matches ? 0 : Math.round(Math.sin(t / 110 + q * 2.3)));
  const lantern = (t, q, cols) => (X, Y, k) => { const s = reduce.matches ? 0 : Math.sin(t / 700 + q) * 0.8 * k; R(X, Y - 13 * k, k, 13 * k, '#3b2a1c'); R(X, Y - 13 * k, 4 * k, k, '#3b2a1c'); const c = cols[q % cols.length]; halo(X + 3.5 * k + s, Y - 9.5 * k, 9 * k, c[2], 0.42); R(X + 2 * k + s, Y - 12 * k, 3 * k, k, '#1f1510'); R(X + 1.5 * k + s, Y - 11 * k, 4 * k, 4 * k, c[0]); R(X + 2.5 * k + s, Y - 10 * k, 2 * k, 2 * k, c[1]); R(X + 2 * k + s, Y - 7 * k, 3 * k, k, '#1f1510'); };
  const GATE = ['....g........g....', '...ggg......ggg...', '...kkk......kkk...', '..kkkkkkkkkkkkkk..', '..kkakkkggkkkakk..', '..kkkkllllllkkkk..', '..kakkllllllkkak..', '..kkkllwwwwllkkk..', '..kkklwwwwwwlkkk..', '..kkklwwwwwwlkkk..', '..kakllwwwwllkak..', '..kkklwwwwwwlkkk..', '..kkkllwwwwllkkk..', '..kkklwwwwwwlkkk..', '..kakllwwwwllkak..', '.kkkkllwwwwllkkkk.', 'kkakkllllllllkkakk'];
  const SCENERY = {
    // des aiguilles de glace ont crevé le sol
    ice() { for (let q = 0; q < 14; q++) plant(ring(q * 0.449 + 0.2, N / 2 - 1.8 - (q % 4) * 2.3), (X, Y, k) => { const hh = (9 + (q * 5) % 8) * fog.over; [[-3, 0.55, 2], [2, 0.7, 2], [-1, 1, 3]].forEach(([dx, m, w]) => { const h = hh * m; R(X + dx * k, Y - h * k, w * k, h * k, '#7cc4ea'); R(X + dx * k, Y - h * k, k, h * k, '#f0f9ff'); R(X + (dx + (w - 1) / 2) * k, Y - (h + 2) * k, k, 2 * k, '#e0f2fe'); }); }); },
    // lampions, grand feu, et la chasse qui ne finit jamais : Agneau devant, Loup derrière
    masks(t) {
      const cols = [['#f1f5f9', '#ffffff', '191,219,254'], ['#a855f7', '#f0abfc', '192,132,252'], ['#f472b6', '#fbcfe8', '244,114,182']];
      for (let q = 0; q < 11; q++) plant(ring(q * 0.571 + 0.1, N / 2 - 2 - (q % 3) * 2.6), lantern(t, q, cols));
      const [fi, fj] = groundNear(...pathAt(0.03)); plant([fi, fj], (X, Y, k) => { const f = flick(t, 1), f2 = flick(t, 5); halo(X, Y - 6 * k, 26 * k, '167,139,250', 0.5); R(X - 5 * k, Y - 2 * k, 10 * k, 2 * k, '#3b2a1c'); R(X - 4 * k, Y - (8 + f) * k, 8 * k, (6 + f) * k, '#7c3aed'); R(X - 3 * k, Y - (11 + f2) * k, 5 * k, (9 + f2) * k, '#c084fc'); R(X - k, Y - (9 + f) * k, 3 * k, (7 + f) * k, '#f5f3ff'); for (let q = 0; q < 5; q++) { const e = reduce.matches ? q / 5 : (t / 1500 + q / 5) % 1; R(X + Math.sin(q * 3 + e * 4) * 6 * k, Y - (10 + e * 22) * k, k, k, '#e9d5ff'); } });
      const a = reduce.matches ? 0.8 : t / 4200; [[0, KIN_LAMB, { w: '#ffffff', k: '#312e5e', b: '#7dd3fc' }], [-0.34, KIN_WOLF, { k: '#1b1836', w: '#e2e8f0', b: '#7dd3fc' }]].forEach(([d, rows, pal]) => { const r = rimAt(a + d), x = Math.cos(a + d) * r, y = Math.sin(a + d) * r, i = Math.round(cx + x), j = Math.round(cx + y); anchor(i, j, () => { const [X, Y] = project(x, y, H[i][j]); const k = Math.max(1.5, zoom * 1.1); g.globalAlpha = fog.over; halo(X, Y - 4 * k, 10 * k, d ? '99,102,241' : '224,231,255', 0.5); sprite(X, Y - (reduce.matches ? 0 : Math.abs(Math.sin(t / 130 + d * 9)) * 2 * k), k, rows, pal); g.globalAlpha = 1; }); });
    },
    // la porte du Royaume des morts, et ses crânes qui brûlent
    death(t) {
      const [gi, gj] = groundNear(...pathAt(0.05)); plant([gi, gj], (X, Y, k) => { const p = reduce.matches ? 1 : 0.85 + 0.15 * Math.sin(t / 420); halo(X, Y - 12 * k, 34 * k * p, '163,230,53', 0.5); const b = g.createLinearGradient(0, Y - 90 * k, 0, Y - 14 * k); b.addColorStop(0, 'rgba(163,230,53,0)'); b.addColorStop(1, 'rgba(190,242,100,.4)'); g.fillStyle = b; g.fillRect(X - 4 * k, Y - 90 * k, 8 * k, 76 * k); sprite(X, Y + k, k * 1.5, GATE, { k: '#232b2b', a: '#4b5a58', g: '#a3e635', l: '#4d7c0f', w: p > 0.9 ? '#ecfccb' : '#bef264' }); });
      for (let q = 0; q < 10; q++) plant(ring(q * 0.628 + 0.35, N / 2 - 2 - (q % 3) * 2.4), (X, Y, k) => { const f = flick(t, q); halo(X, Y - 9 * k, 8 * k, '163,230,53', 0.4); R(X, Y - 7 * k, k, 7 * k, '#111613'); R(X - 1.5 * k, Y - 10 * k, 4 * k, 3 * k, '#d6d9c4'); R(X - k, Y - 9 * k, k, k, '#1a2e05'); R(X + k, Y - 9 * k, k, k, '#1a2e05'); R(X - k, Y - (12 + f) * k, 3 * k, (2 + f) * k, '#84cc16'); R(X, Y - (13 + f) * k, k, k, '#ecfccb'); });
    },
    // étals, caisses et lampions, du rivage jusqu'à mi-pente
    market(t) {
      const cols = [['#f59e0b', '#fef3c7', '251,191,36'], ['#dc2626', '#fecaca', '248,113,113'], ['#4d8b57', '#d9f99d', '134,239,172']];
      for (let q = 0; q < 10; q++) plant(ring(q * 0.628, N / 2 - 1.8 - (q % 3) * 2.6), lantern(t, q, cols));
      const dir = fog.dir ?? 0; for (const [q, da] of [-0.42, 0.4, 0.85].entries()) plant(ring(dir + da, N / 2 - 2.4), (X, Y, k) => { const c = ['#b91c1c', '#d97706', '#4d7c0f'][q]; R(X - 6 * k, Y - 8 * k, k, 8 * k, '#4a2a14'); R(X + 5 * k, Y - 8 * k, k, 8 * k, '#4a2a14'); R(X - 6 * k, Y - 4 * k, 12 * k, 4 * k, '#7c4a24'); for (let n = 0; n < 7; n++) { R(X - 7 * k + n * 2 * k, Y - 11 * k, 2 * k, (3 + (n & 1)) * k, n & 1 ? '#fef3c7' : c); } R(X - 4 * k, Y - 6 * k, 2 * k, 2 * k, '#fbbf24'); R(X - k, Y - 6 * k, 2 * k, 2 * k, '#86efac'); R(X + 2 * k, Y - 6 * k, 2 * k, 2 * k, '#f472b6'); });
    },
  };
  // étendards de Noxus plantés tout autour de la montagne
  function warBanners(t) {
    for (let q = 0; q < 10; q++) { const a = q * Math.PI / 5 + 0.3; const i = Math.round(cx + Math.cos(a) * (N / 2 - 1.6)), j = Math.round(cx + Math.sin(a) * (N / 2 - 1.6)); if (!H[i]?.[j]) continue; anchor(i, j, () => { const [X, Y] = project(i - cx, j - cx, H[i][j]); const k = Math.max(1, zoom); g.globalAlpha = fog.over; R(X, Y - 13 * k, k, 13 * k, '#3f2a14'); flag(X, Y - 13 * k, k, 6, 5, '#b91c1c', t, q); g.globalAlpha = 1; }); }
  }

  // ---- décors d'event ----
  function balloon(t, label) {
    const a = t / 2600; const rr = 23;
    const p = project(Math.cos(a) * rr, Math.sin(a) * rr, MAXH + 8 + Math.sin(t / 700) * 2);
    const k = Math.max(1, zoom * 1.2); const X = p[0], Y = p[1];
    const rows = [6, 10, 12, 12, 12, 10, 8, 6, 4];
    rows.forEach((w, r) => { for (let x = 0; x < w; x++) R(X - (w / 2) * k + x * k, Y - 22 * k + r * 2 * k, k, 2 * k, (Math.floor(x / 2) % 2) ? '#111827' : '#d946ef'); });
    R(X - 2 * k, Y - 22 * k + 4 * k, 4 * k, 4 * k, '#fde68a'); // écusson
    R(X - 3 * k, Y - 4 * k, k, 3 * k, '#cbd5e1'); R(X + 2 * k, Y - 4 * k, k, 3 * k, '#cbd5e1');
    R(X - 3 * k, Y - k, 6 * k, 3 * k, '#7c4a24');
    return { x: X, y: Y - 26 * k, text: label, color: '#f0abfc' };
  }
  function pcBuilding(i, j) {
    const [X, Y] = project(i - cx, j - cx, H[i][j]); const k = Math.max(1, zoom * 1.2); const x0 = Math.round(X - 7 * k);
    R(x0, Y - 8 * k, 14 * k, 8 * k, '#f1f5f9'); R(x0 - k, Y - 11 * k, 16 * k, 3 * k, '#ef4444'); R(x0 + k, Y - 13 * k, 12 * k, 2 * k, '#dc2626');
    R(x0 + 5 * k, Y - 5 * k, 4 * k, 5 * k, '#60a5fa'); R(x0 + 6 * k, Y - 10 * k, 2 * k, k, '#fff');
    return { x: x0 + 7 * k, y: Y - 16 * k, text: 'Centre Pokémon ouvert', color: '#fca5a5' };
  }
  function floatingBall(t) {
    const p = project(0, 0, MAXH + 12 + Math.sin(t / 400) * 1.5); const k = Math.max(1, zoom * 1.3); const X = p[0], Y = p[1];
    for (let r = -3; r <= 3; r++) { const w = 7 - Math.abs(r) * (Math.abs(r) > 2 ? 2 : 1); R(X - w * k / 2, Y + r * k, w * k, k, r < 0 ? '#2563eb' : r === 0 ? '#111' : '#f4f4f4'); }
    R(X - 3 * k, Y - 2 * k, k, k, '#ef4444'); R(X + 2 * k, Y - 2 * k, k, k, '#ef4444'); R(X - 0.5 * k, Y - 0.5 * k, k, k, '#fff');
    return { x: X, y: Y - 7 * k, text: 'Super Ball : drops doublés', color: '#93c5fd' };
  }
  // chaque touffe est dessinée avec sa case : le relief devant elle la cache
  function tallGrass(t) {
    const k = Math.max(1, zoom);
    for (const [i, j] of grass) anchor(i, j, () => {
      const [X, Y] = project(i - cx, j - cx, H[i][j]);
      if (X < -10 || X > LW + 10 || Y < -10 || Y > LH + 10) return;
      const sw = reduce.matches ? 0 : Math.round(Math.sin(t / 300 + i + j) * k * 0.6);
      R(X - 2 * k, Y - 3 * k, k, 3 * k, '#4ade80'); R(X + sw, Y - 4 * k, k, 4 * k, '#22c55e'); R(X + 2 * k, Y - 3 * k, k, 3 * k, '#86efac');
    });
  }
  function gift(t, i, j) {
    const [X, Y] = project(i - cx, j - cx, H[i][j]); const k = Math.max(1, zoom); const x = Math.round(X - 3 * k);
    R(x, Y - 5 * k, 6 * k, 5 * k, '#a78bfa'); R(x + 2.5 * k, Y - 5 * k, k, 5 * k, '#fde68a'); R(x - k, Y - 6 * k, 8 * k, k, '#fde68a');
    if (!reduce.matches && Math.sin(t / 200) > 0.6) R(x + 7 * k, Y - 9 * k, k, k, '#fff');
    return null;
  }
  function signpost(i, j, role) {
    const [X0, Y0] = project(i - cx, j - cx, H[i][j]); const X = Math.round(X0), Y = Math.round(Y0) + 1; const k = Math.max(1, zoom);
    R(X - k, Y - k, 3 * k, k, '#4a2e16'); // pied enfoncé dans le sol
    R(X, Y - 9 * k, k, 9 * k, '#7c4a24'); R(X - 3 * k, Y - 9 * k, 8 * k, 3 * k, '#d6a85c'); R(X - 2 * k, Y - 8 * k, 6 * k, k, '#7c4a24');
    return { x: X + k, y: Y - 12 * k, text: `Poste imposé${role ? ` : ${role}` : ''}`, color: '#fde68a' };
  }
  function lightning(t) {
    if (reduce.matches) return;
    if (t - flashT > 4200 + Math.random() * 2000) flashT = t;
    const d = t - flashT;
    if (d < 260) {
      g.fillStyle = `rgba(255,255,255,${0.35 * (1 - d / 260)})`; g.fillRect(0, 0, LW, LH);
      if (d < 140) { g.fillStyle = '#fef9c3'; let x = LW * 0.78, y = 0; for (let s = 0; s < 8; s++) { const nx = x + (s % 2 ? 4 : -3); g.fillRect(Math.round(x), Math.round(y), 2, 9); x = nx; y += 9; } }
    }
  }

  function draw(t) {
    g.clearRect(0, 0, LW, LH);
    zoom += (zTarget - zoom) * ease(0.18); if (Math.abs(zTarget - zoom) < 0.002) zoom = zTarget;
    cs = Math.cos(angle); sn = Math.sin(angle);
    // point suivi : centre de la montagne, puis ton drapeau quand on zoome
    const me = state.markers.find((m) => m.me);
    // l'avatar marche de son ancienne position vers la nouvelle (ou glisse en arrière)
    if (climb && me) {
      const p = Math.min(1, (performance.now() - climb.start) / climb.dur);
      const e = climb.down ? p * p : (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
      climb.p = p; me.t = climb.from + (climb.to - climb.from) * e;
      if (p >= 1) { const cb = climb.onEnd; climb = null; me.t = me.t; cb?.(); }
    }
    const foc = (focusId && spot(focusId)) || me;
    const k = Math.min(1, (zoom - 1) / 0.9);
    let target = [0, 0, FH];
    if (foc) { const [i, j] = pathAt(Math.min(1, foc.t)); target = [i - cx, j - cx, H[i][j] + 4]; }
    const fw = [target[0] * k, target[1] * k, FH + (target[2] - FH) * k];
    focus = focus.map((v, n) => v + (fw[n] - v) * ease(0.25));
    pf = raw(focus[0], focus[1], focus[2]);

    const ev = state.event?.type;
    labels = [];
    meIdx = me ? Math.round(Math.min(1, me.t) * (path.length - 1)) : -1;
    // nuages accrochés au monde : ils tournent avec la montagne et grossissent au zoom
    const cl = clouds.map((c) => { if (!reduce.matches) c.a += 0.0012 * fs; const p = project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h); return { c, p }; });
    const cloud = ({ c, p }, alpha) => { const w = c.w * zoom * 0.8, X = p[0] - w / 2, Y = p[1]; g.fillStyle = `rgba(226,232,255,${alpha})`; R(X, Y, w, 3 * zoom); R(X + w * 0.15, Y - 2 * zoom, w * 0.6, 2 * zoom); R(X + w * 0.3, Y - 4 * zoom, w * 0.3, 2 * zoom); };
    const mist = state.mist; const slide = (key, to) => { fog[key] += (to - fog[key]) * (reduce.matches ? 1 : ease(key === 'king' ? 0.06 : 0.025)); if (Math.abs(to - fog[key]) < 0.004) fog[key] = to; };
    slide('far', mist?.phase === 'horizon' ? 1 : 0); slide('wall', mist && mist.phase !== 'horizon' ? 1 : 0); slide('over', mist && mist.phase !== 'horizon' ? 1 : 0); slide('king', bossHere(mist) ? 1 : 0);
    if (mist) fog.type = mist.type;
    backdrop(t); farMist(t); mistWall(t);
    const boat = fog.type === 'market' && fog.king > 0.01 ? drawBoat(t) : null; if (boat?.depth < 0) boat.draw();
    for (const x of cl) if (x.p[2] < 0) cloud(x, 0.16);
    const pf2 = fog.over > 0.01 ? puffs.map((c) => { if (!reduce.matches) c.a += 0.0022 * c.v * fs; return { c, p: project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h) }; }) : [];
    const puff = ({ c, p }, a) => drawPuff(c.n, p[0], p[1], c.w * zoom * 1.35, a * fog.over);
    for (const x of pf2) if (x.p[2] < 0) puff(x, 0.8 * theme().thick);
    const walkers = state.walkers || []; const ghosts = walkers.filter((w) => w.kind === 'spectre').map((w, i) => orbit(w, i, t));
    for (const x of ghosts) if (x.p[2] < 0) drawSpectre(x, t);
    // tout ce qui est posé sur la montagne est dessiné avec sa case : le relief peut le cacher
    anchors = new Map(); if (fog.type === 'conquest' && fog.over > 0.01) warBanners(t); if (fog.over > 0.01) SCENERY[fog.type]?.(t);
    const atCell = (t) => pathAt(Math.min(1, Math.max(0, t)));
    for (const c of state.camps) { const [i, j] = atCell(c.t); anchor(i, j, () => drawCamp(c, t)); }
    for (const p of PROPS) anchor(p.cell[0], p.cell[1], () => drawProp(p, t));
    if (zoom >= 1.45) for (const d of state.divisions) { const [i, j] = atCell(d.t); anchor(i, j, () => drawDivision(d)); }
    for (const m of state.markers) { const [i, j] = atCell(m.t); anchor(i, j, () => drawMarker(m, t)); }
    state.graves.forEach((gr, n) => { const [i, j] = graveCell(atCell(gr.t), n); gr.cell = [i, j]; anchor(i, j, () => drawGrave(i, j, gr, t)); });
    // prisonniers des World Boss : ils arpentent le sentier, chacun sur son tronçon (les gelés ne bougent plus)
    walkers.filter((w) => w.kind !== 'spectre').forEach((w, i) => {
      const q = reduce.matches || w.kind === 'frozen' ? 0.5 : (t / 52000 + i * 0.41) % 1; const tri = q < 0.5 ? q * 2 : 2 - q * 2;
      w.t = 0.12 + ((i * 0.29) % 0.5) + tri * 0.3; const [a, b] = atCell(w.t); anchor(a, b, () => drawCaptive(w, t));
    });
    if (ev === 'role' && me) { const [i, j] = groundNear(...atCell(me.t)); anchor(i, j, () => labels.push(signpost(i, j, state.event.role))); }
    if (ev === 'pc') { const [i, j] = groundNear(...atCell(0.012)); anchor(i, j, () => labels.push(pcBuilding(i, j))); }
    if ((ev === 'gift' || ev === 'candy') && me) { const [i, j] = groundNear(...atCell(me.t)); anchor(i, j, () => gift(t, i, j)); }
    if (ev === 'tallGrass') tallGrass(t);
    // le ballon passe derrière la montagne quand il est du côté caché
    const rocket = ev === 'teamRocket' ? () => labels.push(balloon(t, `Team One${state.event.name ? ` : ${state.event.name} enlevé` : ''}`)) : null;
    const behind = rocket && project(Math.cos(t / 2600), Math.sin(t / 2600), 0)[2] < 0;
    if (behind) rocket();
    drawTerrain();
    if (fog.over > 0.01) { // voile coloré sur tout ce qui est déjà dessiné, puis la brume qui passe devant
      g.globalCompositeOperation = 'source-atop';
      const [d1, d2] = theme().tint; g.fillStyle = `rgba(${d1},${0.34 * fog.over})`; g.fillRect(0, 0, LW, LH); g.fillStyle = `rgba(${d2},${0.13 * fog.over})`; g.fillRect(0, 0, LW, LH);
      g.globalCompositeOperation = 'source-over';
      for (const x of pf2) if (x.p[2] >= 0) puff(x, (0.62 * theme().thick) / Math.max(1, zoom * 0.75));
    }
    farLanterns(t, true);
    if (boat && boat.depth >= 0) boat.draw();
    if (fog.king > 0.01) labels.push(drawBoss(t));
    for (const x of ghosts) if (x.p[2] >= 0) drawSpectre(x, t);
    for (const w of walkers) if (w.kind !== 'spectre' && w.pos) labels.push({ x: w.pos[0], y: w.pos[1] - 19 * Math.max(1, zoom), text: w.label, color: w.color, id: w.id, soft: true });
    if (zoom >= 1.3) for (const x of ghosts) if (x.p[2] >= 0) labels.push({ x: x.p[0], y: x.p[1] - 11 * Math.max(1, zoom), text: x.w.label, color: '#6ee7b7', soft: true });
    if (ev === 'superBall') labels.push(floatingBall(t));
    if (rocket && !behind) rocket();
    for (const x of cl) if (x.p[2] >= 0) cloud(x, 0.12);
    if (fog.over > 0.35 && theme().snow) weather(t); else { g.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of snow) { f.y += f.s * fs; f.x += Math.sin((t / 900) + f.y * 0.05) * 0.15 * fs; if (f.y > LH) { f.y = -2; f.x = Math.random() * LW; } if (f.x > LW) f.x -= LW; g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); } }
    if (ev === 'flash') lightning(t);
    drawLabels(labels.filter(Boolean), me);
  }

  // étiquettes nettes (haute résolution) par-dessus le pixel art
  function drawLabels(extra, me) {
    const w = over.clientWidth, h = over.clientHeight; if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (over.width !== Math.round(w * dpr)) { over.width = Math.round(w * dpr); over.height = Math.round(h * dpr); }
    o.setTransform(dpr, 0, 0, dpr, 0, 0); o.clearRect(0, 0, w, h);
    // le canvas pixel est affiché en « contain » : même échelle et même décalage pour les étiquettes
    const s = Math.min(w / LW, h / LH); const ox = (w - LW * s) / 2, oy = (h - LH * s) / 2;
    hits = [];
    const now = performance.now(), shown = new Set();
    const chip = (x, y, text, color, opt = {}) => {
      o.font = `${opt.bold ? 800 : 600} ${opt.size || 12}px Inter, system-ui, sans-serif`;
      const tw = o.measureText(text).width; const pw = tw + 14, ph = (opt.size || 12) + 9;
      const X = Math.round(ox + x * s - pw / 2), Y = Math.round(oy + y * s - ph);
      if (X > w || X + pw < 0 || Y > h || Y + ph < 0) return;
      if (opt.id) hits.push({ x: X, y: Y, w: pw, h: ph, id: opt.id }, { x: ox + x * s - 3 - 12 * s * zoom / 2, y: Y + ph, w: 12 * s * zoom, h: 20 * s * zoom, id: opt.id });
      // petit « bump » d'apparition : l'étiquette pop (0.55 → 1.1 → 1) quand elle redevient visible
      const key = opt.key || opt.id || text;
      let a, bump;
      if (opt.out != null) { a = 1 - opt.out; bump = 1 - 0.4 * opt.out; } // sortie : rétrécit et s'efface
      else {
        shown.add(key); leaving.delete(key);
        if (!appear.has(key)) appear.set(key, reduce.matches ? now - 1e4 : now);
        a = Math.min(1, (now - appear.get(key)) / 260);
        bump = a >= 1 ? 1 : (a < 0.6 ? 0.55 + 0.55 * (a / 0.6) : 1.1 - 0.1 * ((a - 0.6) / 0.4));
        lastLbl.set(key, [x, y, text, color, { ...opt, id: undefined, key }]);
      }
      o.save();
      if (bump !== 1) { const cxp = X + pw / 2, cyp = Y + ph; o.translate(cxp, cyp); o.scale(bump, bump); o.translate(-cxp, -cyp); }
      o.globalAlpha = (opt.dim ? 0.55 : 1) * (opt.fade ?? 1) * (opt.out != null ? a : Math.min(1, a * 2.5));
      o.fillStyle = 'rgba(8,12,26,.82)'; o.strokeStyle = color; o.lineWidth = opt.bold ? 2 : 1.2;
      o.beginPath(); o.roundRect(X, Y, pw, ph, ph / 2); o.fill(); o.stroke();
      o.fillStyle = opt.text || '#fff'; o.textBaseline = 'middle'; o.fillText(text, X + 7, Y + ph / 2 + 0.5);
      o.restore();
    };
    const k = Math.max(1, zoom * 1.15);
    for (const c of state.camps) { const [X, Y, dz] = at(c.t); if (dz < -1) continue; chip(X + 4 * k, Y - 17 * k, c.label, c.color, { dim: !c.reached && !c.next, bold: c.next, size: zoom > 1.6 ? 13 : 11, fade: Math.min(1, (dz + 1) / 4), key: 'c:' + c.label }); }
    for (const m of state.markers) { if (!m.label) continue; const [X, Y, dz] = at(m.t); if (!m.me && m.id !== focusId && dz < -1) continue; const av = m.me || m.avatar; chip(X + 3, Y - (av ? 21 : 20) * Math.max(1, zoom * (av ? 1.1 : 0.9)), m.label, m.color, { bold: m.me || (focusId && m.id === focusId), size: m.me || m.id === focusId ? 13 : 11, id: m.id }); }
    if (zoom >= 1.9) for (const gr of state.graves) { if (!gr.cell) continue; const [X, Y, dz] = project(gr.cell[0] - cx, gr.cell[1] - cx, H[gr.cell[0]][gr.cell[1]]); if (dz < 0) continue; chip(X, Y - 9 * zoom, `✝ ${gr.label}`, '#94a3b8', { size: 10, dim: true, key: 'g:' + gr.label }); }
    if (climb && me) { const [X, Y] = at(me.t); const p = climb.p || 0; chip(X + 24 * zoom * 0.4, Y - 30 * zoom - p * 14, `${climb.meters > 0 ? '+' : '−'}${Math.abs(climb.meters).toLocaleString('fr-FR')} m`, climb.down ? '#ef4444' : '#34d399', { bold: true, size: 15, text: climb.down ? '#fecaca' : '#bbf7d0', key: 'alt' }); }
    for (const l of extra) chip(l.x, l.y, l.text, l.color, { bold: !l.soft, size: l.soft ? 11 : 12, id: l.id });
    // étiquettes qui viennent de disparaître : petite animation de sortie (180 ms) à leur dernière place
    for (const key of appear.keys()) if (!shown.has(key)) { appear.delete(key); if (lastLbl.has(key) && !reduce.matches) leaving.set(key, now); }
    for (const [key, t0] of leaving) {
      const q = (now - t0) / 180; const l = lastLbl.get(key);
      if (q >= 1 || !l) { leaving.delete(key); lastLbl.delete(key); continue; }
      chip(l[0], l[1], l[2], l[3], { ...l[4], out: q });
    }
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    // 30 images par seconde au plus, et 4 pendant une partie : le jeu passe avant la montagne
    if (!wrap.isConnected || t - last < (document.body.classList.contains('lol-live') ? 250 : 32)) return;
    fs = last ? Math.min(3, (t - last) / 40) : 1; last = t; fit();
    if (aim != null && !drag) { let d = aim - angle; d = Math.atan2(Math.sin(d), Math.cos(d)); angle += d * ease(0.12); if (Math.abs(d) < 0.01) aim = null; }
    else if (!drag && !reduce.matches) angle += vel * 2.4 * fs * (zoom > 1.3 ? 0.35 : 1);
    draw(t);
  }
  raf = requestAnimationFrame(loop);
  const api = {
    canvas: wrap,
    zoomMe() { focusId = null; zTarget = 2.8; },
    focus(id) { focusOn(id); },
    // fait marcher l'avatar (montée) ou glisser (descente) ; tierUp : zoom sur le nouveau camp à l'arrivée
    climb(from, to, { meters = 0, tierUp = false, onEnd } = {}) {
      if (reduce.matches || from === to) { onEnd?.(); return; }
      const down = to < from; focusId = null; aim = null; zTarget = Math.max(zTarget, 2.5);
      climb = { from, to, start: performance.now() + 500, dur: down ? 1100 : Math.min(3600, 1400 + Math.abs(to - from) * 9000), down, meters, onEnd: () => { if (tierUp) { zTarget = 3.4; setTimeout(() => { zTarget = 2.6; }, 1600); } onEnd?.(); } };
    },
    update(s) { state = { camps: [], markers: [], divisions: [], event: null, graves: [], walkers: [], mist: null, ...s }; if (!fog.ready) { fog.ready = true; const m = state.mist; fog.far = m?.phase === 'horizon' ? 1 : 0; fog.wall = fog.over = m && m.phase !== 'horizon' ? 1 : 0; fog.king = bossHere(m) ? 1 : 0; if (m) { fog.type = m.type; fog.dir = m.dir; } } if (reduce.matches) draw(performance.now()); },
  };
  return api;
}
