// Montagne en pixel art 2,5D (voxels) qui tourne lentement : chaque rang est un camp sur le sentier,
// ton drapeau grimpe avec tes LP. Rendu en basse résolution puis agrandi sans lissage.
// v4.4 : plus grande, zoomable (molette / boutons), camps physiques (tente, feu, bannière),
// bornes de division visibles en zoom, étiquettes lisibles et décor qui change selon l'event actif.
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
  let climb = null; // { from, to, start, dur, down, meters, onEnd }
  const snow = Array.from({ length: 80 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, s: 0.2 + Math.random() * 0.5 }));
  const clouds = Array.from({ length: 7 }, (_, i) => ({ a: i * 0.9 + Math.random() * 0.5, r: 17 + Math.random() * 9, h: MAXH * (0.55 + Math.random() * 0.6), w: 22 + Math.random() * 26 }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let flashT = 0;
  let focusId = null; let hits = []; const appear = new Map(), leaving = new Map(), lastLbl = new Map(); let down = null;
  let aim = null;
  // zoome sur un joueur et tourne la montagne pour qu'il soit face à toi
  const focusOn = (id) => {
    focusId = id; zTarget = Math.max(zTarget, 2.8);
    const m = state.markers.find((x) => x.id === id); if (!m) return;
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
      if (tree[i][j]) {
        const X = ctr[0], Y = ctr[1]; const k = zoom;
        R(X, Y - 2 * k, k, 2 * k, '#5a3d24');
        g.fillStyle = C[i][j] > 0.5 ? '#2f6b35' : '#285c2e';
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
  // perso sur la montagne : le champion choisi (portrait carré sur un petit corps), sinon Clawd
  function drawAvatar(m, t) {
    const ph = m.me ? 0 : m.t * 40;
    const bob = reduce.matches ? 0 : Math.round(Math.abs(Math.sin(t / 220 + ph)) * -zoom);
    const [X, Y0] = at(m.t); const Y = Y0 + bob; const k = Math.max(1, zoom * 1.05);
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
      const sp = getImg(f.sprite);
      if (sp.complete && sp.naturalWidth) {
        const br = reduce.matches ? 0 : Math.sin(t / 380 + ph);
        const px = k, h = sp.naturalHeight * px * (1 + 0.04 * br), w = sp.naturalWidth * px * (1 - 0.02 * br); // gros pixels, taille d'un perso de la montagne
        g.imageSmoothingEnabled = false; g.drawImage(sp, X - w / 2, Y0 - h + k * 0.5, w, h);
        if (f.shiny && !reduce.matches && (t % 1400) < 120) { g.fillStyle = '#fde68a'; R(X + w / 3, Y0 - h * 0.8, k, k); }
        return true;
      }
    }
    const im = getImg(f.icon);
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
  function tallGrass(t) {
    const k = Math.max(1, zoom);
    for (const [i, j] of grass) {
      const [X, Y] = project(i - cx, j - cx, H[i][j]);
      if (X < -10 || X > LW + 10 || Y < -10 || Y > LH + 10) continue;
      const sw = reduce.matches ? 0 : Math.round(Math.sin(t / 300 + i + j) * k * 0.6);
      R(X - 2 * k, Y - 3 * k, k, 3 * k, '#4ade80'); R(X + sw, Y - 4 * k, k, 4 * k, '#22c55e'); R(X + 2 * k, Y - 3 * k, k, 3 * k, '#86efac');
    }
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
    const foc = (focusId && state.markers.find((m) => m.id === focusId)) || me;
    const k = Math.min(1, (zoom - 1) / 0.9);
    let target = [0, 0, FH];
    if (foc) { const [i, j] = pathAt(Math.min(1, foc.t)); target = [i - cx, j - cx, H[i][j] + 4]; }
    const fw = [target[0] * k, target[1] * k, FH + (target[2] - FH) * k];
    focus = focus.map((v, n) => v + (fw[n] - v) * ease(0.25));
    pf = raw(focus[0], focus[1], focus[2]);

    const ev = state.event?.type;
    const labels = [];
    meIdx = me ? Math.round(Math.min(1, me.t) * (path.length - 1)) : -1;
    // nuages accrochés au monde : ils tournent avec la montagne et grossissent au zoom
    const cl = clouds.map((c) => { if (!reduce.matches) c.a += 0.0012 * fs; const p = project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h); return { c, p }; });
    const cloud = ({ c, p }, alpha) => { const w = c.w * zoom * 0.8, X = p[0] - w / 2, Y = p[1]; g.fillStyle = `rgba(226,232,255,${alpha})`; R(X, Y, w, 3 * zoom); R(X + w * 0.15, Y - 2 * zoom, w * 0.6, 2 * zoom); R(X + w * 0.3, Y - 4 * zoom, w * 0.3, 2 * zoom); };
    for (const x of cl) if (x.p[2] < 0) cloud(x, 0.16);
    // tout ce qui est posé sur la montagne est dessiné avec sa case : le relief peut le cacher
    anchors = new Map();
    const atCell = (t) => pathAt(Math.min(1, Math.max(0, t)));
    for (const c of state.camps) { const [i, j] = atCell(c.t); anchor(i, j, () => drawCamp(c, t)); }
    for (const p of PROPS) anchor(p.cell[0], p.cell[1], () => drawProp(p, t));
    if (zoom >= 1.45) for (const d of state.divisions) { const [i, j] = atCell(d.t); anchor(i, j, () => drawDivision(d)); }
    for (const m of state.markers) { const [i, j] = atCell(m.t); anchor(i, j, () => drawMarker(m, t)); }
    state.graves.forEach((gr, n) => { const [i, j] = graveCell(atCell(gr.t), n); gr.cell = [i, j]; anchor(i, j, () => drawGrave(i, j, gr, t)); });
    if (ev === 'role' && me) { const [i, j] = groundNear(...atCell(me.t)); anchor(i, j, () => labels.push(signpost(i, j, state.event.role))); }
    if (ev === 'pc') { const [i, j] = groundNear(...atCell(0.012)); anchor(i, j, () => labels.push(pcBuilding(i, j))); }
    if ((ev === 'gift' || ev === 'candy') && me) { const [i, j] = groundNear(...atCell(me.t)); anchor(i, j, () => gift(t, i, j)); }
    drawTerrain();
    if (ev === 'tallGrass') tallGrass(t);
    if (ev === 'superBall') labels.push(floatingBall(t));
    if (ev === 'teamRocket') labels.push(balloon(t, `Team Jailbreak${state.event.name ? ` : ${state.event.name} enlevé` : ''}`));
    for (const x of cl) if (x.p[2] >= 0) cloud(x, 0.12);
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of snow) { f.y += f.s * fs; f.x += Math.sin((t / 900) + f.y * 0.05) * 0.15 * fs; if (f.y > LH) { f.y = -2; f.x = Math.random() * LW; } if (f.x > LW) f.x -= LW; g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); }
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
    for (const l of extra) chip(l.x, l.y, l.text, l.color, { bold: true, size: 12 });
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
    if (!wrap.isConnected) return;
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
    update(s) { state = { camps: [], markers: [], divisions: [], event: null, graves: [], ...s }; if (reduce.matches) draw(performance.now()); },
  };
  return api;
}
