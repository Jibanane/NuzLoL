// Montagne en pixel art 2,5D (voxels) qui tourne lentement : chaque rang est un camp sur le sentier,
// ton drapeau grimpe avec tes LP. Rendu en basse résolution puis agrandi sans lissage.
// v4.4 : plus grande, zoomable (molette / boutons), camps physiques (tente, feu, bannière),
// bornes de division visibles en zoom, étiquettes lisibles et décor qui change selon l'event actif.
import { drawMorde, MORDE_H } from '/morde.js';
import { BOSSES, MARKET_BOAT, KIN_LAMB, KIN_WOLF, THEMES } from '/bosses.js';

const N = 40;                 // cellules par côté
const LH = 330; let LW = 480; // résolution interne ; la largeur suit le cadre pour ne jamais couper la montagne
const TILE = 11;               // largeur d'une cellule à l'écran (pixels internes, zoom 1)
const UNIT = 3.4;             // hauteur d'un cube
const MAXH = 34;
const ZMIN = 1, ZMAX = 3.6, WIDE = 0.82; // WIDE : recul pendant l'arrivée et le départ d'un event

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
// Pacte de Glace : neige sur les pentes, glace vive plus haut, glace noire tout en haut
const ICE = {
  snow: { top: [236, 245, 255], side: [176, 196, 224], path: 0.6 },
  ice: { top: [128, 204, 242], side: [66, 138, 190], path: 0.8, shine: 'rgba(240,249,255,.6)' },
  black: { top: [26, 34, 62], side: [15, 20, 42], path: 1, shine: 'rgba(96,165,250,.6)' },
};
const iceZone = (h, v) => { const y = h + (v - 0.5) * 3; return y >= 24 ? ICE.black : y >= 14.5 ? ICE.ice : ICE.snow; };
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
  // mise en scène d'une arrivée ou d'un départ : les intensités suivent un scénario au lieu de glisser vers leur cible
  const HIT = 0.56; // Brume noire : moment où la vague frappe la montagne (le même que dans omen.js)
  let show = null; // { type, kind: 'arrive' | 'boss' | 'leave', dur, start, p, done }
  const part = (p, a, b) => { const q = Math.max(0, Math.min(1, (p - a) / (b - a))); return q * q * (3 - 2 * q); };
  const SHOW = {
    mist: (p) => ({ wall: part(p, 0, 0.5), over: part(p, HIT, 0.96), king: 0 }), // la brume s'installe derrière la vague
    ice: (p) => ({ wall: part(p, 0, 0.6), over: Math.max(0, Math.min(1, (p - 0.06) / 0.6)), king: part(p, 0.7, 0.92) }),
    masks: (p) => ({ far: 1 - part(p, 0.6, 1), wall: part(p, 0.1, 0.6), over: part(p, 0.14, 0.66), king: part(p, 0.7, 0.9) }),
    death: (p) => ({ far: part(p, 0, 0.12), wall: part(p, 0.15, 0.7), over: part(p, 0.16, 0.72), king: part(p, 0.24, 0.92) }),
    market: (p) => ({ far: 1 - part(p, 0.3, 0.6), wall: part(p, 0, 0.5), over: part(p, 0, 0.45), king: part(p, 0.12, 0.95) }),
  };
  const BOSS_IN = (p) => ({ wall: 1, over: 1, king: part(p, 0.25, 0.85) }); // Viego : la brume est déjà là, il en descend
  function stageAt(now) {
    const p = show.p = Math.max(0, Math.min(1, (now - show.start) / show.dur)); const q = show.kind === 'leave' ? 1 - p : p;
    const f = show.kind === 'boss' ? BOSS_IN(q) : (SHOW[show.type] || SHOW.ice)(q);
    Object.assign(fog, { far: 0, ...f }); if (show.kind === 'leave') { fog.far = 0; if (show.type === 'mist') { fog.king = part(q, 0.6, 1); fog.over = 1 - part(p, 0.12, 0.92); } } // la brume s'évapore sur place
    if (p >= 1) { const d = show.done; show = null; d?.(); }
  }
  let climb = null; // { from, to, start, dur, down, meters, onEnd }
  const snow = Array.from({ length: 80 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, s: 0.2 + Math.random() * 0.5 }));
  const clouds = Array.from({ length: 7 }, (_, i) => ({ a: i * 0.9 + Math.random() * 0.5, r: 17 + Math.random() * 9, h: MAXH * (0.55 + Math.random() * 0.6), w: 22 + Math.random() * 26 }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let flashT = 0;
  let curtain = false; let focusId = null; let hits = []; const appear = new Map(), leaving = new Map(), lastLbl = new Map(); let down = null;
  let aim = null;
  // zoome sur un joueur et tourne la montagne pour qu'il soit face à toi
  const BOSS_T = 1; // au sommet, visible de tous les côtés
  const spot = (id) => state.markers.find((x) => x.id === id) || (id === 'boss' && fog.king > 0 && fog.type !== 'market' ? { t: BOSS_T, lift: fog.type === 'death' ? 16 : 0 } : null) || (state.walkers || []).find((x) => x.id === id && x.t != null);
  const focusOn = (id) => {
    focusId = id; zTarget = Math.max(zTarget, 2.8);
    const m = spot(id); if (!m) return;
    const [i, j] = pathAt(Math.min(1, m.t)); const [wx, wy] = id === 'boss' && fog.type === 'death' ? [0.45, 1] : [i - cx, j - cx]; // Mordekaiser : vu de trois quarts, de face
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
  const at = (t, lift = 0) => { const [i, j] = pathAt(Math.min(topT(), Math.max(0, t))); return project(i - cx, j - cx, H[i][j] + lift); };
  // rectangles aux bords arrondis de façon cohérente : deux morceaux qui se touchent n'ont jamais de fente entre eux
  const R = (x, y, w, h, col) => { if (col) g.fillStyle = col; const x0 = Math.round(x), y0 = Math.round(y); g.fillRect(x0, y0, Math.max(1, Math.round(x + w) - x0), Math.max(1, Math.round(y + h) - y0)); };
  // case de sol voisine du chemin (jamais le chemin, jamais le vide) pour planter un décor dessus
  const groundNear = (i, j) => { for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [0, 2]]) { const a = i + di, b = j + dj; if (H[a]?.[b] > 0 && !onPath.has(a * N + b) && Math.abs(H[a][b] - H[i][j]) <= 2) return [a, b]; } return [i, j]; };

  let anchors = new Map(); let meIdx = -1;
  const anchor = (i, j, fn) => { const k = i * N + j; if (!anchors.has(k)) anchors.set(k, []); anchors.get(k).push(fn); };
  function drawTerrain(t) {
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
      const zone = L?.ice ? iceZone(h, C[i][j]) : null;
      // la neige tombe d'abord au sommet, puis gagne le rivage
      const lay = !L ? 0 : L.ice ? Math.max(0, Math.min(1, fog.over * 1.7 - (1 - h / MAXH) * 0.7)) : fog.over;
      if (L) { const q = lay * L.amt * (isPath ? (zone ? zone.path : 0.35) : 1), to = zone ? zone.top : L.top; for (let n = 0; n < 3; n++) col[n] = Math.round(col[n] + (Math.min(255, to[n] * (0.9 + C[i][j] * 0.2)) - col[n]) * q); }
      const split = crackOn(); if (split > 0.01 && crackMap().at.has(i * N + j)) for (let n = 0; n < 3; n++) col[n] = Math.round(col[n] + ([18, 26, 40][n] - col[n]) * 0.62 * split); // la terre noircit le long des fissures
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
        const sideTo = zone ? zone.side : L?.side; if (sideTo) for (let n = 0; n < 3; n++) sideCol[n] += (sideTo[n] - sideCol[n]) * lay * L.amt;
        g.fillStyle = css(shade(sideCol, C[i][j]), lit);
        g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p2[0], p2[1] + drop); g.lineTo(p1[0], p1[1] + drop); g.closePath(); g.fill();
        if (zone?.shine && lay > 0.6 && C[i][j] > 0.35) { // un reflet court le long de la glace
          const a = C[i][j] * 0.6, X1 = p1[0] + (p2[0] - p1[0]) * a, Y1 = p1[1] + (p2[1] - p1[1]) * a; g.fillStyle = zone.shine; g.fillRect(Math.round(X1), Math.round(Y1), Math.max(1, Math.round(zoom)), Math.max(1, Math.round(drop * 0.8)));
        }
      }
      g.fillStyle = css(col);
      g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let k = 1; k < 4; k++) g.lineTo(top[k][0], top[k][1]); g.closePath(); g.fill();
      drawCracks(i, j, h, t);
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
        const icy = L?.ice && lay > 0.6; // sous la neige, plus de fleurs ni de vert
        if (icy && d[2] === 'flower') { /* recouverte */ } else if (d[2] === 'flower') { R(X, Y - 2 * k, k * 0.6, 2 * k, '#3f7d3a'); R(X - 0.5 * k, Y - 3 * k, 1.5 * k, 1.2 * k, d[3]); }
        else if (d[2] === 'bush') { R(X - 2 * k, Y - 2 * k, 4 * k, 2 * k, icy ? '#b9d3ea' : '#2f7a39'); R(X - k, Y - 3 * k, 2 * k, k, icy ? '#f8fbff' : '#3f9a4a'); }
        else { R(X, Y - 1.5 * k, k, 1.5 * k, '#5a3d24'); R(X - 1.5 * k, Y - 3.5 * k, 4 * k, 2 * k, icy ? '#c3d9ee' : '#2a6a33'); R(X - 0.5 * k, Y - 5.5 * k, 2 * k, 2 * k, icy ? '#f8fbff' : '#2f7a39'); }
        g.globalAlpha = 1;
      }
      if (fns) for (const f of fns) f();
    }
  }

  // un camp physique : replat, tente à la couleur du rang, feu de camp et grande bannière
  function drawCamp(c, t) {
    const [X0, Y0] = at(c.t); const X = Math.round(X0), Y = Math.round(Y0); const k = Math.max(1, zoom * 1.15);
    const col = c.reached ? c.color : '#3a4366';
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
  // image d'un mort : à peine floue, bleuie par le royaume de Mordekaiser
  const GHOST = '#2ee6d0'; const ghosts2 = new Map();
  function ghosted(src) {
    const im = getImg(src); if (!im.complete || !im.naturalWidth) return im;
    let c = ghosts2.get(src);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
      x.filter = 'blur(2px) saturate(.6)'; x.drawImage(im, 0, 0, 96, 96); x.filter = 'none'; x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(12,60,84,.34)'; x.fillRect(0, 0, 96, 96); x.fillStyle = 'rgba(46,230,208,.14)'; x.fillRect(0, 0, 96, 96);
      Object.assign(c, { complete: true, naturalWidth: 96, naturalHeight: 96 }); ghosts2.set(src, c);
    }
    return c;
  }
  // contour en halo autour du portrait d'un mort
  const ghostRing = (x, y, w, h, k) => { g.save(); g.shadowColor = GHOST; g.shadowBlur = 7 * k; g.fillStyle = GHOST; for (let n = 0; n < 2; n++) R(x - 0.7 * k, y - 0.7 * k, w + 1.4 * k, h + 1.4 * k); g.restore(); };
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
      const sp = f.ghost ? ghosted(f.sprite) : f.corrupted ? tinted(f.sprite) : getImg(f.sprite);
      if (sp.complete && sp.naturalWidth) {
        const br = reduce.matches ? 0 : Math.sin(t / 380 + ph);
        const px = k, h = sp.naturalHeight * px * (1 + 0.04 * br), w = sp.naturalWidth * px * (1 - 0.02 * br); // gros pixels, taille d'un perso de la montagne
        g.imageSmoothingEnabled = false; g.drawImage(sp, X - w / 2, Y0 - h + k * 0.5, w, h);
        if (f.shiny && !reduce.matches && (t % 1400) < 120) { g.fillStyle = '#fde68a'; R(X + w / 3, Y0 - h * 0.8, k, k); }
        return true;
      }
    }
    const im = f.ghost ? ghosted(f.icon) : f.corrupted ? tinted(f.icon) : getImg(f.icon);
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
    if (f.ghost) ghostRing(hx, hy, hs, hs, k * 0.8);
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
      const f = reduce.matches ? 0 : Math.round(Math.sin(t / 160 + i * 2)); g.globalAlpha = fog.over * 0.9; R(X - 1.5 * k, Y - (10 + f) * k, 3 * k, (3 + f) * k, '#0d9488'); R(X - 0.5 * k, Y - (12 + f) * k, k, 3 * k, '#ccfbf1'); g.globalAlpha = 1; return;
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
    if (fog.type === 'death') { fog.dir = state.mist?.dir ?? fog.dir ?? 0; return; } // pas de brume : le pied de la montagne se fissure
    const dir = state.mist?.dir ?? fog.dir ?? 0; fog.dir = dir;
    if (fog.type === 'market') return; // seulement un bateau (drawBoat)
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
  // Brume noire : une vague de fumée spectrale se lève au large, comme pendant la Ruination. Son cœur est noir, sa crête luit,
  // des visages et des griffes en sortent. Elle s'abat sur la montagne, l'engloutit, puis se dissipe.
  // Profil, du pied (côté île) au dos (côté large) : [avancée vers le large, hauteur]
  const CREST = [[-4, 0], [1, 0.14], [3.4, 0.36], [3, 0.6], [-0.5, 0.8], [-4.6, 0.78], [-7.6, 0.62], [-6.8, 0.84], [-2.5, 1], [3, 0.98], [8, 0.78], [13, 0.5], [19, 0.24], [27, 0.04]];
  const onCrest = (v) => { const f = Math.max(0, Math.min(0.9999, v)) * (CREST.length - 1), i = Math.floor(f), q = f - i; return [CREST[i][0] + (CREST[i + 1][0] - CREST[i][0]) * q, CREST[i][1] + (CREST[i + 1][1] - CREST[i][1]) * q]; };
  // volutes de fumée douce, creusées par un bruit pour qu'aucune ne soit ronde ; 0 = cœur presque noir, 1 = brume, 2 = lueur de la crête
  let billows = null;
  const billow = (n) => (billows ||= [['2,14,19', '9,44,46'], ['7,50,50', '26,122,106'], ['30,140,112', '150,255,214']].flatMap(([low, high], k) => [0, 1].map((m) => {
    const S = 56, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d'); const mix = (q) => low.split(',').map((v, i) => Math.round(v * (1 - q) + high.split(',')[i] * q)).join(',');
    const cell = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 19 + m * 57) * 43758.5; return v - Math.floor(v); };
    const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), e = u - i, f = v - j, a = e * e * (3 - 2 * e), b = f * f * (3 - 2 * f); return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b; };
    for (let py = 0; py < S; py += 1) for (let px = 0; px < S; px += 1) {
      const u = px / S - 0.5, v = py / S - 0.5, f = noise(px / 11, py / 11) * 0.6 + noise(px / 5, py / 5) * 0.4, d = Math.hypot(u, v * 1.15) * 2;
      const a = Math.max(0, Math.min(1, (1.08 - d) * 1.5 - (1 - f) * 0.95)); if (a < 0.04) continue;
      const lit = Math.max(0, Math.min(1, (f - 0.35) * 1.5 - v * 0.9)); x.fillStyle = `rgba(${mix(Math.round(lit * 5) / 5)},${Math.round(a * 6) / 6 * (k === 2 ? 0.6 : 0.8)})`; x.fillRect(px, py, 1, 1);
    }
    return c;
  })))[n];
  const FACE = ['...ggggg...', '..ggggggg..', '.ggggggggg.', '.gddgggddg.', '.gdwdgdwdg.', '.gddgggddg.', '..gggdggg..', '...ggggg...', '...gdddg...', '...gdddg...', '....ddd....', '....ggg....'];
  let wave = [];
  function breaker(t) {
    const q = show.p, dir = fog.dir ?? 0, c = Math.cos(dir), s = Math.sin(dir); wave = [];
    const SHORE = 16, HALF = 35, run = part(q, 0, HIT) * 0.35 + 0.65 * Math.min(1, q / HIT) ** 2.2, hit = Math.max(0, (q - HIT) / (1 - HIT)), past = Math.min(1, hit / 0.72); // elle accélère jusqu'au choc
    const world = (along, side) => [c * along - s * side, s * along + c * side]; const ground = (x, y) => H[Math.round(x + cx)]?.[Math.round(y + cx)] || 0;
    const rnd = (n) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
    const up = part(q, 0, HIT * 0.8), x0 = 50 - (50 - SHORE) * run - (1 - (1 - past) ** 2) * 36, tall = (7 + 34 * up) * (1 - past) ** 1.3, fade = part(q, 0.01, 0.12) * (1 - part(past, 0.5, 1));
    const put = (x, y, h, w, a, n, lift = 0) => { const p = project(x, y, h); wave.push({ z: p[2] + lift, x, y, draw() { g.globalAlpha = Math.min(1, a) * (n > 3 ? 0.62 : 1); if (n > 3) g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = false; const W = w * zoom; g.drawImage(billow(n), Math.round(p[0] - W / 2), Math.round(p[1] - W * 0.4), Math.round(W), Math.round(W * 0.8)); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }); };
    // un point de la vague : v le long du profil, k d'un bord à l'autre (-1 à 1)
    const at3 = (v, k, out = 0) => { const [d, h] = onCrest(v), edge = Math.cos(k * Math.PI / 2) ** 0.6, sway = Math.sin(k * 9 + t / 420) * 1.3 + Math.sin(k * 21 - t / 260) * 0.7; const [x, y] = world(x0 + (1 - edge) * 13 + sway + (d - out) * (0.45 + 0.55 * up), k * HALF); const gr = ground(x, y); return [x, y, Math.max(tall * edge * h * (1 + 0.1 * Math.sin(k * 14 + t / 340)) + out * 0.25, gr ? gr + 1 : 0), edge]; };
    if (past < 1) {
      // la fumée roule : elle monte par le dos, passe la crête et retombe devant
      for (let n = 0; n < 540; n++) {
        const u = (rnd(n) + t / 5200) % 1, v = 1 - u, k = (((n * 0.618) % 1) - 0.5) * 2, [x, y, h, edge] = at3(v, k), crest = 1 - Math.min(1, Math.abs(v - 0.58) / 0.16), r = rnd(n + 500);
        const kind = crest > 0.2 && r < 0.8 ? 2 : crest > 0 || r < 0.36 ? 1 : 0; put(x, y, h, (kind === 2 ? 44 + r * 34 : 74 + r * 46) * (0.5 + 0.5 * edge), fade * Math.min(1, u * 7, v * 9) * (kind === 2 ? 0.9 : 0.96), kind * 2 + n % 2);
      }
      // des griffes de brume jaillissent de la crête vers la montagne
      const reach = part(q, HIT * 0.3, HIT) * (1 - past);
      for (let m = 0; m < 11; m++) { const k = -0.8 + m * 0.16 + Math.sin(t / 1300 + m) * 0.03, len = 9 + rnd(m) * 9; for (let j = 0; j < 12; j++) { const f = j / 11, [x, y, h] = at3(0.5, k + Math.sin(t / 380 + m * 2 + f * 4) * 0.03 * f, f * len * reach); put(x, y, h * (1 + 0.16 * Math.sin(f * Math.PI)) - f * f * 9 * reach, 46 * (1 - f * 0.72), fade * reach * (1 - f * 0.4), f > 0.3 ? 5 : 3, 0.4); } }
      // des visages hurlent dans la vague
      for (let m = 0; m < 6; m++) {
        const life = (t / 2300 + m * 0.37) % 1, k = -0.68 + ((m * 0.618) % 1) * 1.36, [x, y, h] = at3(0.3 + 0.18 * life, k, 2 + life * 5), p = project(x, y, h), a = fade * up * Math.sin(life * Math.PI) * 0.6, z = Math.max(1, Math.round((2.6 + rnd(m) * 1.6) * zoom)), open = Math.round(life * 2);
        wave.push({ z: p[2] + 1.5, x, y, draw() { FACE.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; g.globalAlpha = a * (ch === 'g' ? 0.8 - j * 0.03 : 1); g.fillStyle = ch === 'g' ? '#7ff0c8' : ch === 'w' ? '#f0fff8' : '#04211f'; g.fillRect(Math.round(p[0]) + (i - 5) * z, Math.round(p[1]) + (j - 6 + (j > 9 ? open : 0)) * z, z, z * (j === 9 ? 1 + open : 1)); })); g.globalAlpha = 1; } });
      }
    }
    // le choc : la brume jaillit en panaches au-dessus du sommet, puis retombe en s'effilochant
    if (hit > 0 && hit < 0.9) for (let n = 0; n < 130; n++) {
      const u = (n * 0.618) % 1, w = (n * 0.414) % 1, e = (hit - w * 0.05) * 3.4; if (e < 0) continue; const [x, y] = world(SHORE - 6 - e * (4 + w * 12), ((n * 0.27) % 1 - 0.5) * 40 * (0.7 + e * 0.3));
      const h = Math.max(ground(x, y) + 1, 6 + w * 12 + (20 + u * 34) * (1 - Math.exp(-e * 2.4)) - e * e * 3.5); put(x, y, h, (50 + ((n * 7) % 44)) * (0.6 + e * 0.5), Math.min(1, e * 6) * (1 - part(hit, 0.3, 0.9)) * 0.85, (n % 5 < 2 ? 2 : n % 5 < 4 ? 1 : 0) * 2 + n % 2, 2);
    }
    // des âmes filent devant elle
    for (let n = 0; n < 16; n++) {
      const life = (t / 1900 + n * 0.31) % 1, k = (((n * 0.414) % 1) - 0.5) * 1.7, a = fade * Math.sin(life * Math.PI); if (a < 0.02) continue;
      for (let j = 0; j < 9; j++) { const l = life - j * 0.012, [x, y] = world(x0 + 6 - l * 34, k * HALF + Math.sin(l * 9 + n) * 3), p = project(x, y, Math.max(ground(x, y) + 2, tall * (0.35 + 0.6 * rnd(n)) + Math.sin(l * 12 + n) * 2)); const z = Math.max(1, Math.round((j < 2 ? 3 : 2) * zoom)); wave.push({ z: p[2], x, y, draw() { g.globalAlpha = a * (1 - j / 9); g.fillStyle = j < 2 ? '#e6fff5' : '#5eead4'; g.fillRect(Math.round(p[0]), Math.round(p[1]), z, z); g.globalAlpha = 1; } }); }
    }
    wave.sort((m, n) => m.z - n.z);
    // au-dessus de l'île, chaque morceau se dessine avec sa case : le relief le cache comme il faut
    wave = wave.filter((p) => { const i = Math.round(p.x + cx), j = Math.round(p.y + cx); if (!H[i]?.[j]) return true; anchor(i, j, p.draw); return false; });
  }
  // le départ : des volutes montent du sol partout sur la montagne, s'amincissent et disparaissent
  function steam(t) {
    wave = []; const p = show.p;
    for (let n = 0; n < 150; n++) {
      const start = ((n * 0.618) % 1) * 0.6, e = (p - start) / 0.38; if (e <= 0 || e >= 1) continue; const a = n * 2.4, r = 19 * Math.sqrt((n * 0.414) % 1), x = Math.cos(a) * r + Math.sin(t / 900 + n) * e * 2, y = Math.sin(a) * r, gr = H[Math.round(x + cx)]?.[Math.round(y + cx)] || 0;
      const [X, Y, z] = project(x, y, gr + 2 + e * 24), w = (26 + (n * 7) % 26) * (1 - e * 0.35) * zoom, al = Math.sin(Math.min(1, e * 1.25) * Math.PI) * 0.55 * (1 - part(p, 0.8, 1));
      const draw = () => { g.globalAlpha = Math.max(0, al); g.imageSmoothingEnabled = false; g.drawImage(billow(2 + n % 4), Math.round(X - w / 2), Math.round(Y - w * 0.7), Math.round(w), Math.round(w * (0.8 + e * 0.9))); g.globalAlpha = 1; }; // elle s'étire en montant
      const i = Math.round(x + cx), j = Math.round(y + cx); if (H[i]?.[j]) anchor(i, j, draw); else wave.push({ z, draw });
    }
  }
  const drawWave = (front) => { for (const p of wave) if (p.z >= 0 === front) p.draw(); };
  // Viego se lève : une bouffée traverse l'île et se dissipe
  function surge(t) {
    const q = show.p, peak = 0.5 * Math.sin(Math.PI * q); if (peak < 0.01) return;
    const dir = fog.dir ?? 0, c = Math.cos(dir), s = Math.sin(dir);
    for (let n = 0; n < 170; n++) {
      const u = (n * 0.618) % 1, side = (((n * 0.414) % 1) - 0.5) * 46, along = 40 - part(q, 0.08 + u * 0.18, 0.55 + u * 0.2) * (34 + u * 44), r = Math.hypot(along, side);
      const h = Math.max(0, 1 - r / 22) * MAXH * (0.35 + 0.75 * ((n * 0.27) % 1)) + 2 + Math.sin(t / 700 + n) * 0.8; const [X, Y] = project(c * along - s * side, s * along + c * side, h);
      drawPuff(n % 3, X, Y, (62 + (n * 13) % 50) * zoom, Math.min(0.92, peak));
    }
  }
  // le mur de brume, loin derrière la montagne : il roule lentement, des yeux s'y allument
  function mistWall(t) {
    if (fog.type === 'mist') return; const k = fog.wall * theme().thick; if (k < 0.01) return; const deep = theme().puff[2], eyes = theme().puff[0];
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
  const SKY = { blizzard: [['#ffffff', '#dbeafe'], -2.6, 1.5, 2, 1], petals: [['#ddd6fe', '#f0abfc', '#e9d5ff'], 0.5, 0.45, 2, 1], souls: [['#a7f3ec', '#2ec4c6'], 0.1, -0.35, 1, 2, 1], fireflies: [['#fde68a', '#fbbf24'], 0.12, -0.08, 1, 1, 1], rain: [['#93a9bd', '#64748b'], -0.7, 4.2, 1, 4], embers: [['#fb7185', '#f97316', '#fde68a'], 0.3, -0.7, 1, 1, 1], sand: [['#fcd34d', '#d6a53a'], 2.4, 0.25, 2, 1], frozen: [['#bfdbfe', '#fde68a'], 0, 0, 1, 1, 1] };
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
    const k = Math.max(1, zoom); const [X, Y] = p; const dead = fog.type === 'death'; const im = w.icon && (dead ? ghosted : tinted)(w.icon);
    const hs = 11 * k, x0 = X - hs / 2, y0 = Y - hs; const wave = (n) => (reduce.matches ? 0 : Math.sin(t / 420 + i * 2 - n * 0.75));
    const a = 0.74 + (reduce.matches ? 0 : 0.12 * Math.sin(t / 900 + i));
    const au = g.createRadialGradient(X, Y - hs / 2, hs * 0.3, X, Y - hs / 2, hs * 1.25); const gc = fog.type === 'death' ? '103,232,240' : '110,231,183'; au.addColorStop(0, `rgba(${gc},.34)`); au.addColorStop(1, `rgba(${gc},0)`);
    g.fillStyle = au; g.fillRect(X - hs * 1.3, Y - hs * 1.8, hs * 2.6, hs * 2.6);
    // jambes : deux filets qui partent du bas du corps, vers l'arrière, et s'effacent
    const sp = Math.abs(dir), sens = -Math.sign(dir || 1);
    for (const leg of [-1, 1]) for (let n = 0; n < 11; n++) {
      const th = (n < 4 ? 2.2 : n < 8 ? 1.6 : 1) * k;
      const lx = X + leg * 2.8 * k - th / 2 + sens * sp * n * k + (1 - sp) * wave(n) * n * 0.14 * k;
      const ly = Y - k + n * (1 - 0.45 * sp) * k + sp * wave(n + leg) * n * 0.13 * k;
      g.fillStyle = `rgba(${dead ? '103,232,220' : '167,243,208'},${a * (1 - n / 12)})`; R(lx, ly, th, th);
    }
    g.globalAlpha = Math.min(1, a + 0.12); if (dead) { ghostRing(x0 + k, y0, hs - 2 * k, hs, k * 0.8); ghostRing(x0, y0 + k, hs, hs - 2 * k, k * 0.8); }
    // corps aux coins arrondis : trois bandes du portrait, sans cadre
    const band = (dx, dy, w, h) => { if (im?.complete && im.naturalWidth) { const q = im.naturalWidth / hs; g.imageSmoothingEnabled = false; g.drawImage(im, dx * q, dy * q, w * q, h * q, x0 + dx, y0 + dy, w, h); } else R(x0 + dx, y0 + dy, w, h, '#1f6f5c'); };
    band(2 * k, 0, hs - 4 * k, k); band(k, k, hs - 2 * k, k); band(0, 2 * k, hs, hs - 3 * k); band(k, hs - k, hs - 2 * k, k);
    g.globalAlpha = 1;
  }
  // position continue sur le sentier (les prisonniers marchent sans à-coups)
  const along = (t) => { const f = Math.max(0, Math.min(1, t)) * (path.length - 1), a = path[Math.floor(f)], b = path[Math.min(path.length - 1, Math.ceil(f))], q = f % 1; const mix = (x, y) => x + (y - x) * q; return project(mix(a[0], b[0]) - cx, mix(a[1], b[1]) - cx, mix(H[a[0]][a[1]], H[b[0]][b[1]])); };
  function drawCaptive(w, t) {
    w.pos = along(w.t); drawAvatar({ t: w.t, pos: w.pos, fav: { icon: w.icon, sprite: w.sprite, corrupted: w.color === '#34d399', ghost: w.color === GHOST }, color: w.color }, t);
    const k = Math.max(1, zoom); // fumerolles
    if (w.kind === 'frozen') { // pris dans un bloc de glace, planté sur le sentier
      const [X, Y] = w.pos; g.fillStyle = 'rgba(186,230,253,.42)'; R(X - 7 * k, Y - 15 * k, 14 * k, 16 * k); R(X - 5 * k, Y - 18 * k, 9 * k, 3 * k);
      g.fillStyle = 'rgba(240,249,255,.85)'; R(X - 7 * k, Y - 15 * k, k, 14 * k); R(X - 5 * k, Y - 18 * k, 7 * k, k); R(X + 2 * k, Y - 11 * k, k, 5 * k); R(X + 3 * k, Y - 13 * k, k, 2 * k);
      return;
    }
    g.fillStyle = w.color; if (!reduce.matches) for (let q = 0; q < 3; q++) { const f = (t / 900 + q / 3) % 1; g.globalAlpha = 0.7 * (1 - f); R(w.pos[0] + (q - 1) * 4 * k + Math.sin(f * 6 + q) * k, w.pos[1] - (4 + f * 14) * k, k, k); } g.globalAlpha = 1;
  }
  // le sommet éclate quand le boss en sort
  function shards(X, Y, k, f) {
    for (let n = 0; n < 26; n++) {
      const a = Math.PI * (1.08 + 0.84 * ((n * 0.618) % 1)), v = 14 + (n * 7) % 22, x = X + Math.cos(a) * v * f * k * 1.5, y = Y + Math.sin(a) * v * f * k * 1.7 + f * f * 26 * k;
      g.globalAlpha = Math.max(0, 1 - f); R(x, y, k * (1 + (n % 3) * 0.6), k * (1 + (n % 2)), `rgb(${theme().puff[n % 2]})`);
    }
    g.globalAlpha = 1;
  }
  function drawBoss(t) {
    if (fog.type === 'market') return null; // Tahm Kench reste sur son bateau
    if (fog.type === 'death') return throneLabel();
    const { rows, pal } = BOSSES[fog.type], C = theme();
    const [X, Y0] = at(BOSS_T); const k = Math.max(1.5, zoom * 1.25); const f = fog.king;
    const rise = show && fog.type !== 'mist'; // il sort du sommet ; Viego, lui, descend de la brume
    const Y = Y0 + (rise ? (1 - f) * 19 * k : -(1 - f) * 40) - (reduce.matches ? 0 : (1 + Math.sin(t / 420)) * 0.8 * k * f);
    if (rise && f > 0.01 && f < 0.98) shards(X, Y0, k, f);
    g.save(); if (rise) { g.beginPath(); g.rect(0, 0, LW, Y0 + k); g.clip(); }
    g.globalAlpha = rise ? Math.min(1, f * 4) : f;
    const pulse = reduce.matches ? 1 : 0.85 + 0.15 * Math.sin(t / 300);
    const au = g.createRadialGradient(X, Y - 9 * k, 1, X, Y - 9 * k, 22 * k * pulse); au.addColorStop(0, `${C.color}8c`); au.addColorStop(1, `${C.color}00`);
    g.fillStyle = au; g.fillRect(X - 24 * k, Y - 33 * k, 48 * k, 48 * k);
    g.fillStyle = 'rgba(0,0,0,.4)'; R(X - 5 * k, Y0 - 0.5 * k, 10 * k, 1.5 * k);
    sprite(X + 2 * k, Y, k, rows, pal);
    if (!reduce.matches) for (let q = 0; q < 6; q++) { const e = (t / 1300 + q / 6) % 1; g.fillStyle = `rgba(${C.puff[0]},${0.8 * (1 - e) * f})`; R(X + Math.sin(q * 2.1 + e * 3) * 8 * k, Y - e * 26 * k, k * 0.8, k * 0.8); }
    g.globalAlpha = 1; g.restore();
    return { x: X + k, y: Y - 20 * k, text: `World Boss · ${state.mist?.boss || ''}`, color: C.color, id: 'boss', bold: true };
  }
  // le bateau du Marché accoste au pied de la montagne, du côté où sa lanterne brillait
  function drawBoat(t) {
    const dir = fog.dir ?? 0, f = fog.king, seen = Math.max(fog.far, Math.min(1, f * 1.6)); const r = N / 2 + 0.5 + (1 - f) * 8.5; const k = Math.max(1.3, zoom * 1.1) * (0.5 + 0.5 * f);
    const [X, Y0, depth] = project(Math.cos(dir) * r, Math.sin(dir) * r, 0); const Y = Y0 + (reduce.matches ? 0 : Math.round(Math.sin(t / 800) * 1.2 * k));
    return { depth, draw() {
      g.globalAlpha = seen;
      const l = g.createRadialGradient(X, Y - 14 * k, 1, X, Y - 14 * k, 20 * k); l.addColorStop(0, 'rgba(251,191,36,.45)'); l.addColorStop(1, 'rgba(251,191,36,0)'); g.fillStyle = l; g.fillRect(X - 20 * k, Y - 34 * k, 40 * k, 40 * k);
      sprite(X - 4 * k, Y - 2 * k, k, BOSSES.market.rows, BOSSES.market.pal); sprite(X, Y + 5 * k, k * 1.25, MARKET_BOAT.rows, MARKET_BOAT.pal);
      g.fillStyle = 'rgba(190,220,255,.35)'; for (let q = -2; q <= 2; q++) R(X + q * 6 * k + (reduce.matches ? 0 : Math.sin(t / 600 + q) * 2 * k), Y + (5 + (q & 1)) * k, 4 * k, k * 0.7);
      g.globalAlpha = 1;
      if (f > 0.5) labels.push({ x: X, y: Y - 22 * k, text: 'Tahm Kench', color: '#fbbf24', id: 'boss', bold: true });
    } };
  }
  // les deux têtes de la lune de Kindred
  const MOON_LAMB = ['.ss.........ss.', '.sps.......sps.', '.spps.....spps.', '..sss.....sss..', '...............', '...kkk...kkk...', '..kkbkk.kkbkk..', '...kkk...kkk...', '...............', '......kkk......', '.......k.......'];
  const MOON_WOLF = ['.d...........d.', '.dd.........dd.', '.ddd.......ddd.', '..dd.......dd..', '...............', '..bbb.....bbb..', '...bbb...bbb...', '...............', '.....ddddd.....', '....ddkkkdd....', '....dwdwdwd....', '....w.w.w.w....'];
  // décor lointain de l'event, derrière la montagne
  function backdrop(t) {
    const k = fog.over; if (k < 0.01) return;
    // les lunes ont leur place dans le ciel : on tourne la montagne pour les voir, ou non
    const moon = ['market', 'death', 'masks'].includes(fog.type);
    const X = moon ? skyX(MOON) : LW * 0.73 + (raw(0, 0, 0)[0] - pf[0]) * zoom, Y = moon ? LH * (curtain ? 0.2 : 0.11) : LH * 0.17 + (zoom - 1) * 18; const still = reduce.matches;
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
    else if (fog.type === 'masks') { // la lune de Kindred, partagée comme un yin et yang : Agneau en blanc, Loup en noir, un œil chacun
      glow(110, '44'); disc(25, '#8b7bd8'); const D = 23, u = 1, px = Math.round(X), py = Math.round(Y);
      for (let y = -D; y <= D; y += u) for (let x = -D; x <= D; x += u) {
        if (x * x + y * y > D * D - D * 0.6) continue; const up = x * x + (y + D / 2) ** 2, lo = x * x + (y - D / 2) ** 2, h = (D / 2) ** 2;
        const lamb = up <= h ? true : lo <= h ? false : x < 0; g.fillStyle = lamb ? (x + y > 14 || up > h * 0.86 && x > 6 ? '#dfe3f5' : '#f8fafc') : (x * x + y * y > (D - 3) ** 2 ? '#35306b' : '#1b1838'); g.fillRect(px + x, py + y, u, u);
      }
      const P = (rows, x0, y0, pal) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(px + x0 + x, py + y0 + y, 1, 1); } }));
      P(MOON_LAMB, -7, -21, { k: '#312e5e', b: '#60a5fa', p: '#f9a8d4', s: '#c3cbe6' }); P(MOON_WOLF, -7, 3, { d: '#5b4fa8', b: '#7dd3fc', w: '#f1f5f9', k: '#0f0d22' });
    } else if (fog.type === 'ice') { // aurore boréale : trois rideaux de colonnes qui ondulent
      for (let c = 0; c < 3; c++) for (let x = 0; x < LW; x += 3) {
        const s = still ? 0 : t / (2600 + c * 900); const y = LH * (0.08 + c * 0.075) + Math.sin(x / 38 + s + c * 2) * 11 + Math.sin(x / 17 - s * 1.3) * 4; const h = 22 + 14 * Math.sin(x / 23 + s * 1.7 + c);
        const a = k * (0.1 + 0.12 * (0.5 + 0.5 * Math.sin(x / 31 - s * 2 + c * 3))); g.fillStyle = ['rgba(94,234,212,', 'rgba(125,211,252,', 'rgba(196,181,253,'][c] + a + ')'; g.fillRect(x, Math.round(y), 3, Math.round(h)); g.fillStyle = `rgba(240,249,255,${a * 1.4})`; g.fillRect(x, Math.round(y + h), 3, 2);
      }
    } else if (fog.type === 'death') { // la lune malade du Royaume des Morts
      glow(110, '3a'); disc(22, '#1c5f74'); disc(18, '#8ff0e6'); g.fillStyle = '#2f8f9d'; g.fillRect(Math.round(X) - 10, Math.round(Y) - 6, 7, 6); g.fillRect(Math.round(X) + 3, Math.round(Y) - 6, 7, 6); g.fillRect(Math.round(X) - 5, Math.round(Y) + 7, 2, 6); g.fillRect(Math.round(X) - 1, Math.round(Y) + 7, 2, 6); g.fillRect(Math.round(X) + 3, Math.round(Y) + 7, 2, 6);
    } else if (fog.type === 'market') { // pleine lune sur le fleuve
      glow(100, '38'); disc(22, '#b98a3a'); disc(20, '#fde68a'); g.fillStyle = '#eacb6a'; g.fillRect(Math.round(X) - 12, Math.round(Y) - 6, 8, 6); g.fillRect(Math.round(X) + 5, Math.round(Y) + 4, 6, 5); g.fillRect(Math.round(X) - 2, Math.round(Y) + 11, 5, 3);
    }
    g.globalAlpha = 1;
    if ((fog.type === 'conquest' || fog.type === 'death') && !still) for (let q = 0; q < 7; q++) { // corbeaux
      const a = t / 5200 + q * 0.9, x = (moon ? LW / 2 : X) + Math.cos(a) * (70 + q * 9), y = Y + 10 + Math.sin(a * 1.3) * 16 + q * 3, up = Math.floor(t / 160 + q) % 2; g.fillStyle = `rgba(10,6,8,${0.9 * k})`; g.fillRect(Math.round(x), Math.round(y), 3, 2); g.fillRect(Math.round(x) - 3, Math.round(y) - (up ? 2 : -1), 3, 1); g.fillRect(Math.round(x) + 3, Math.round(y) - (up ? 2 : -1), 3, 1);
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
    // des aiguilles de glace ont crevé le sol, et le pic est couronné de glace noire
    ice() { blackPeak(); for (let q = 0; q < 14; q++) plant(ring(q * 0.449 + 0.2, N / 2 - 1.8 - (q % 4) * 2.3), (X, Y, k) => { const hh = (9 + (q * 5) % 8) * fog.over; [[-3, 0.55, 2], [2, 0.7, 2], [-1, 1, 3]].forEach(([dx, m, w]) => { const h = hh * m; R(X + dx * k, Y - h * k, w * k, h * k, '#7cc4ea'); R(X + dx * k, Y - h * k, k, h * k, '#f0f9ff'); R(X + (dx + (w - 1) / 2) * k, Y - (h + 2) * k, k, 2 * k, '#e0f2fe'); }); }); },
    // lampions, grand feu, et la chasse qui ne finit jamais : Agneau devant, Loup derrière
    masks(t) {
      const cols = [['#f1f5f9', '#ffffff', '191,219,254'], ['#a855f7', '#f0abfc', '192,132,252'], ['#f472b6', '#fbcfe8', '244,114,182']];
      for (let q = 0; q < 11; q++) plant(ring(q * 0.571 + 0.1, N / 2 - 2 - (q % 3) * 2.6), lantern(t, q, cols));
      const [fi, fj] = groundNear(...pathAt(0.03)); plant([fi, fj], (X, Y, k) => { const f = flick(t, 1), f2 = flick(t, 5); halo(X, Y - 6 * k, 26 * k, '167,139,250', 0.5); R(X - 5 * k, Y - 2 * k, 10 * k, 2 * k, '#3b2a1c'); R(X - 4 * k, Y - (8 + f) * k, 8 * k, (6 + f) * k, '#7c3aed'); R(X - 3 * k, Y - (11 + f2) * k, 5 * k, (9 + f2) * k, '#c084fc'); R(X - k, Y - (9 + f) * k, 3 * k, (7 + f) * k, '#f5f3ff'); for (let q = 0; q < 5; q++) { const e = reduce.matches ? q / 5 : (t / 1500 + q / 5) % 1; R(X + Math.sin(q * 3 + e * 4) * 6 * k, Y - (10 + e * 22) * k, k, k, '#e9d5ff'); } });
      const a = reduce.matches ? 0.8 : t / 4200; [[0, KIN_LAMB, { w: '#ffffff', k: '#312e5e', b: '#7dd3fc' }], [-0.34, KIN_WOLF, { k: '#1b1836', w: '#e2e8f0', b: '#7dd3fc' }]].forEach(([d, rows, pal]) => { const r = rimAt(a + d), x = Math.cos(a + d) * r, y = Math.sin(a + d) * r, i = Math.round(cx + x), j = Math.round(cx + y); anchor(i, j, () => { const [X, Y] = project(x, y, H[i][j]); const k = Math.max(1.5, zoom * 1.1); g.globalAlpha = fog.over; halo(X, Y - 4 * k, 10 * k, d ? '99,102,241' : '224,231,255', 0.5); sprite(X, Y - (reduce.matches ? 0 : Math.abs(Math.sin(t / 130 + d * 9)) * 2 * k), k, rows, pal); g.globalAlpha = 1; }); });
    },
    // la porte du Royaume des Morts, et ses crânes qui brûlent
    death(t) {
      castle();
      const [gi, gj] = groundNear(...pathAt(0.05)); plant([gi, gj], (X, Y, k) => { const p = reduce.matches ? 1 : 0.85 + 0.15 * Math.sin(t / 420); halo(X, Y - 12 * k, 34 * k * p, '46,230,208', 0.5); const b = g.createLinearGradient(0, Y - 90 * k, 0, Y - 14 * k); b.addColorStop(0, 'rgba(46,230,208,0)'); b.addColorStop(1, 'rgba(120,240,228,.4)'); g.fillStyle = b; g.fillRect(X - 4 * k, Y - 90 * k, 8 * k, 76 * k); sprite(X, Y + k, k * 1.5, GATE, { k: '#20263a', a: '#4a5573', g: '#2ee6d0', l: '#0f766e', w: p > 0.9 ? '#dffcf7' : '#8ff0e6' }); });
      for (let q = 0; q < 10; q++) plant(ring(q * 0.628 + 0.35, N / 2 - 2 - (q % 3) * 2.4), (X, Y, k) => { const f = flick(t, q); halo(X, Y - 9 * k, 8 * k, '46,230,208', 0.4); R(X, Y - 7 * k, k, 7 * k, '#111613'); R(X - 1.5 * k, Y - 10 * k, 4 * k, 3 * k, '#d3dae6'); R(X - k, Y - 9 * k, k, k, '#0b2530'); R(X + k, Y - 9 * k, k, k, '#0b2530'); R(X - k, Y - (12 + f) * k, 3 * k, (2 + f) * k, '#14b8a6'); R(X, Y - (13 + f) * k, k, k, '#dffcf7'); });
    },
    // étals, caisses et lampions, du rivage jusqu'à mi-pente
    market(t) {
      const cols = [['#f59e0b', '#fef3c7', '251,191,36'], ['#dc2626', '#fecaca', '248,113,113'], ['#4d8b57', '#d9f99d', '134,239,172']];
      for (let q = 0; q < 10; q++) plant(ring(q * 0.628, N / 2 - 1.8 - (q % 3) * 2.6), lantern(t, q, cols));
      const dir = fog.dir ?? 0; for (const [q, da] of [-0.42, 0.4, 0.85].entries()) plant(ring(dir + da, N / 2 - 2.4), (X, Y, k) => { const c = ['#b91c1c', '#d97706', '#4d7c0f'][q]; R(X - 6 * k, Y - 8 * k, k, 8 * k, '#4a2a14'); R(X + 5 * k, Y - 8 * k, k, 8 * k, '#4a2a14'); R(X - 6 * k, Y - 4 * k, 12 * k, 4 * k, '#7c4a24'); for (let n = 0; n < 7; n++) { R(X - 7 * k + n * 2 * k, Y - 11 * k, 2 * k, (3 + (n & 1)) * k, n & 1 ? '#fef3c7' : c); } R(X - 4 * k, Y - 6 * k, 2 * k, 2 * k, '#fbbf24'); R(X - k, Y - 6 * k, 2 * k, 2 * k, '#86efac'); R(X + 2 * k, Y - 6 * k, 2 * k, 2 * k, '#f472b6'); });
    },
  };
  // ---- ce qui a sa place dans le monde et tourne avec la montagne ----
  const MOON = 0.9; // direction des lunes dans le ciel
  // un astre dans cette direction : sa position à l'écran, loin hors cadre quand il est derrière nous
  const skyRel = (a) => { const rx = Math.cos(a) * cs - Math.sin(a) * sn, ry = Math.cos(a) * sn + Math.sin(a) * cs; return [(rx - ry) / Math.SQRT2, (rx + ry) / Math.SQRT2]; }; // [vers la droite, vers nous]
  const skyX = (a) => { const [side, near] = skyRel(a); return near > 0.1 ? -9999 : LW / 2 + side * LW * 0.72 * (1 + (zoom - 1) * 0.3); };
  // la mer autour de l'île : vagues posées sur l'eau, et reflet de la lune sous elle
  const SEA = { death: { deep: '14,116,128', glint: ['167,243,236', '45,212,200'], a: 0.62 }, market: { deep: '34,58,84', glint: ['186,208,232', '253,230,138'], a: 0.5 } };
  const WAVES = Array.from({ length: 130 }, (_, i) => ({ a: i * 2.39996, r: 19.5 + ((i * 0.618) % 1) * 14, w: 3 + (i * 7) % 5, p: i * 1.7 }));
  function sea(t) {
    const S = SEA[fog.type], k = fog.over; if (!S || k < 0.01) return; const still = reduce.matches;
    const [X, Y] = project(0, 0, 0); const rad = 35 * TILE * 0.72 * Math.SQRT2 * zoom;
    g.save(); g.translate(X, Y); g.scale(1, 0.5); const l = g.createRadialGradient(0, 0, rad * 0.4, 0, 0, rad); l.addColorStop(0, `rgba(${S.deep},${S.a * k})`); l.addColorStop(0.6, `rgba(${S.deep},${S.a * 0.7 * k})`); l.addColorStop(1, `rgba(${S.deep},0)`); g.fillStyle = l; g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.fill(); g.restore();
    for (const [n, w] of WAVES.entries()) {
      const a = w.a + (still ? 0 : Math.sin(t / 2600 + w.p) * 0.02); const [x, y] = project(Math.cos(a) * w.r, Math.sin(a) * w.r, 0);
      if (x < -20 || x > LW + 20 || y < 0 || y > LH) continue;
      g.fillStyle = `rgba(${S.glint[n % 5 ? 0 : 1]},${k * (1 - (w.r - 19) / 16) * (0.16 + (still ? 0.1 : 0.2 * Math.max(0, Math.sin(t / 700 + w.p))))})`; R(x - (w.w * zoom) / 2, y, w.w * zoom, Math.max(1, zoom * 0.8));
    }
    const [, near] = skyRel(MOON); const v = Math.max(0, Math.min(1, 0.35 - near * 1.2)); if (v < 0.01) return; // le reflet ne se voit que face à la lune
    for (let r = 18; r < 34; r += 0.8) { const [x, y] = project(Math.cos(MOON) * r, Math.sin(MOON) * r, 0); const w = (30 - (r - 18) * 1.1 + (still ? 0 : Math.sin(t / 420 + r * 2.1) * 5)) * zoom; g.fillStyle = `rgba(${S.glint[1]},${k * v * 0.34 * (1 - (r - 18) / 18)})`; R(x - w / 2 + (still ? 0 : Math.sin(t / 600 + r) * 2), y, w, Math.max(1, 1.4 * zoom)); }
  }
  // un pavé posé dans le monde : ses deux faces visibles et son dessus, éclairés comme le terrain
  function box(x, y, w, h0, h1, col, win, dim = 0) { // dim : faces sans fenêtre, un bit chacune
    if (h1 <= h0) return; const e = w / 2; const c = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => [a + x, b + y]); const top = c.map(([a, b]) => project(a, b, h1)); const drop = (h1 - h0) * UNIT * zoom;
    for (let q = 0; q < 4; q++) {
      const nx = [0, 1, 0, -1][q], ny = [-1, 0, 1, 0][q]; const rx = nx * cs - ny * sn, ry = nx * sn + ny * cs; if (rx + ry <= 0) continue;
      const a = top[q], b = top[(q + 1) % 4]; g.fillStyle = css(col, 0.62 + 0.3 * Math.max(0, rx * 0.6 - ry * 0.8));
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0], b[1] + drop); g.lineTo(a[0], a[1] + drop); g.closePath(); g.fill();
      if (win && !(dim >> q & 1)) for (const [u, down, ww, hh] of win) { // la fenêtre suit la face, pas la caméra
        const f = drop - down * UNIT * zoom; if (f <= 0) continue; const X = a[0] + (b[0] - a[0]) * u, Y = a[1] + (b[1] - a[1]) * u + down * UNIT * zoom; const dx = (b[0] - a[0]) * ww / 2, dy = (b[1] - a[1]) * ww / 2, tall = Math.min(f, hh * UNIT * zoom); g.fillStyle = theme().color; g.beginPath(); g.moveTo(X - dx, Y - dy); g.lineTo(X + dx, Y + dy); g.lineTo(X + dx, Y + dy + tall); g.lineTo(X - dx, Y - dy + tall); g.closePath(); g.fill(); }
    }
    g.fillStyle = css(col, 1.12); g.beginPath(); top.forEach((p, q) => g[q ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill();
  }
  // la nécropole : des tours dressées dans l'eau tout autour de l'île
  const TOWERS = Array.from({ length: 17 }, (_, i) => ({ a: (i / 17) * Math.PI * 2 + ((i * 0.618) % 1) * 0.25, r: 26 + ((i * 5) % 4) * 1.5, w: 1.3 + ((i * 3) % 4) * 0.4, h: 6 + ((i * 7) % 11) * 1.1, dim: [5, 6, 9, 3, 12, 10][i % 6] }));
  function necropolis(t, front) {
    if (fog.type !== 'death' || fog.over < 0.01) return;
    const list = TOWERS.map((o) => { const x = Math.cos(o.a) * o.r, y = Math.sin(o.a) * o.r; return { ...o, x, y, z: raw(x, y, 0)[2] }; }).filter((o) => o.z >= 0 === front).sort((p, q) => p.z - q.z);
    const up = 1 - Math.pow(1 - fog.over, 3);
    for (const o of list) { // elles sortent de l'eau, puis ne bougent plus
      const h = o.h * up; const lit = [[0.3, 2.5, 0.16, 1.4], [0.7, 5.5, 0.16, 1.4], ...(o.h > 14 ? [[0.35, 9.5, 0.16, 1.4]] : [])]; g.globalAlpha = Math.min(1, fog.over * 1.5);
      const c = front ? [[24, 42, 64], [31, 54, 78], [19, 33, 52]] : [[30, 36, 62], [38, 45, 76], [24, 29, 50]]; // devant, le voile de l'event n'est pas passé dessus
      box(o.x, o.y, o.w, -1, h, c[0], lit, o.dim); box(o.x, o.y, o.w * 1.25, h, h + 0.9 * up, c[1]); box(o.x, o.y, o.w * 0.8, h + 0.9 * up, h + 2.6 * up, c[0]); box(o.x, o.y, o.w * 0.5, h + 2.6 * up, h + 4.4 * up, c[1]); box(o.x, o.y, o.w * 0.18, h + 4.4 * up, h + 7.5 * up, c[2]); g.globalAlpha = 1;
      const [X, Y] = project(o.x, o.y, 0); g.fillStyle = `rgba(167,243,236,${0.3 * fog.over})`; const w = o.w * 9 * zoom; R(X - w / 2, Y + o.w * 3 * zoom, w, Math.max(1, zoom * 0.8));
    }
  }
  // ---- le château de Mordekaiser : il sort du sommet, le trône sur son toit ----
  // Il est bâti case par case, comme le terrain : chaque pan de mur part du sol et le relief le cache normalement.
  const ROOF = 42; const DARK = [30, 36, 62], WALL = [44, 52, 84], TRIM = [64, 75, 114];
  const sunk = () => (1 - fog.king) * 30; // de combien il est encore enfoncé dans la montagne
  const keepAt = (dx, dy) => { const x = Math.abs(dx), y = Math.abs(dy), far = Math.max(x, y), near = Math.min(x, y);
    if (far > 3.6) return null;
    if (far < 3) return { top: ROOF, col: WALL, trim: [ROOF - 1.2, ROOF], win: near === 1.5 ? [[35.5, 39.5]] : [] }; // le donjon, qui porte le trône
    if (near > 3) return { top: 40, col: DARK, trim: [37, 38], win: [[31, 33.5]], spire: 47 }; // les quatre tours d'angle
    return near > 2 ? { top: 36, col: DARK, trim: [34.8, 36], win: [] } : { top: near === 0.5 ? 34 : 32.5, col: WALL, trim: null, win: [], door: dy === 3.5 && near === 0.5 }; }; // le rempart ; la porte est du côté où Mordekaiser regarde
  const KEEP = new Map(); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const c = keepAt(i - cx, j - cx); if (c) KEEP.set(i * N + j, c); }
  const castleOn = () => fog.type === 'death' && fog.king > 0.01;
  // le sentier s'arrête aux portes du château tant qu'il est là : personne n'est enterré dans ses murs
  const GATE_T = (() => { let k = path.length - 1; while (k > 0 && KEEP.has(path[k][0] * N + path[k][1])) k--; return k / (path.length - 1); })();
  const topT = () => (castleOn() ? GATE_T : 1);
  function castle() {
    if (!castleOn()) return; const s = sunk(); const topOf = (i, j) => Math.max(H[i]?.[j] ?? 0, (KEEP.get(i * N + j)?.top ?? 0) - s);
    for (const [key, c] of KEEP) { const i = Math.floor(key / N), j = key % N, top = c.top - s; if (top <= H[i][j]) continue;
      anchors.set(key, [() => {
        const x = i - cx, y = j - cx, lo = H[i][j];
        for (let q = 0; q < 4; q++) {
          const nx = [0, 1, 0, -1][q], ny = [-1, 0, 1, 0][q]; const rx = nx * cs - ny * sn, ry = nx * sn + ny * cs; if (rx + ry <= 0) continue;
          const from = Math.max(lo, topOf(i + nx, j + ny)); if (from >= top) continue; const k = 0.62 + 0.3 * Math.max(0, rx * 0.6 - ry * 0.8);
          const a = [x + (nx - ny) / 2, y + (ny + nx) / 2], b = [x + (nx + ny) / 2, y + (ny - nx) / 2]; // les deux arêtes de la face
          const face = (h0, h1, u0, u1, col) => { h0 = Math.max(from, h0); h1 = Math.min(top, h1); if (h1 <= h0) return; const m = (u, h) => project(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, h); g.fillStyle = col; g.beginPath(); [m(u0, h0), m(u1, h0), m(u1, h1), m(u0, h1)].forEach((p, n) => g[n ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill(); };
          face(from, top, -0.03, 1.03, css(c.col, k)); if (c.trim) face(c.trim[0] - s, c.trim[1] - s, -0.03, 1.03, css(TRIM, k));
          if ((nx && Math.abs(x) > Math.abs(y) - 0.1) || (ny && Math.abs(y) > Math.abs(x) - 0.1)) for (const [w0, w1] of c.win) face(w0 - s, w1 - s, 0.3, 0.7, theme().color);
          if (c.door && ny > 0) { face(from, 31.5 - s, -0.02, 1.02, '#5eead4'); face(from, 30.4 - s, -0.02, 1.02, '#d9fff9'); }
        }
        g.fillStyle = css(c.trim ? TRIM : c.col, 1.12); g.beginPath(); [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([p, q], n) => { const m = project(x + p, y + q, top); g[n ? 'lineTo' : 'moveTo'](m[0], m[1]); }); g.closePath(); g.fill();
        if (c.spire) { box(x, y, 0.72, top, c.spire - 3.5 - s, DARK); box(x, y, 0.34, Math.max(top, c.spire - 3.5 - s), c.spire - s, TRIM); }
      }]);
    }
    // le trône se dessine avec la case du toit la plus proche de nous : les tours de devant passent devant lui
    let best = null, z = -1e9; for (const [key, c] of KEEP) if (c.top === ROOF) { const i = Math.floor(key / N), j = key % N, d = raw(i - cx, j - cx, 0)[2]; if (d > z) { z = d; best = key; } }
    if (anchors.has(best)) anchors.get(best).push(() => {
      const t = performance.now(), A = cs + sn, B = cs - sn, h0 = ROOF - s; const p = reduce.matches ? 1 : 0.85 + 0.15 * Math.sin(t / 420); const a = Math.min(1, Math.max(0, (fog.king - 0.3) / 0.3));
      const [X, Y] = project(0, 0, h0 + 10); g.globalAlpha = a; halo(X, Y, 34 * zoom * p, '46,230,208', 0.4); g.globalAlpha = 1;
      const lit = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => { const rx = x * cs - y * sn, ry = x * sn + y * cs; return 0.72 + 0.34 * Math.max(0, rx * 0.6 - ry * 0.8); });
      drawMorde(g, { px: project, v: 0.27, vh: 0.72, h0, A, B, lit, alpha: a, flame: p });
      if (!reduce.matches) for (let q = 0; q < 7; q++) { const e = (t / 1700 + q / 7) % 1; g.fillStyle = `rgba(167,243,236,${0.8 * (1 - e) * a})`; R(X + Math.sin(q * 2.1 + e * 3) * 17 * zoom, Y + (26 - e * 62) * zoom, Math.max(1, zoom), Math.max(1, zoom)); }
    });
  }
  function throneLabel() { const [X, Y] = project(0, 0, ROOF - sunk() + MORDE_H * 0.72 + 1); return { x: X, y: Y, text: `World Boss · ${state.mist?.boss || ''}`, color: theme().color, id: 'boss', bold: true }; }
  // les craquelures au pied de la montagne, du côté d'où viendra Mordekaiser : le royaume des morts luit dessous
  let cracks = { dir: null, at: new Map(), heart: null };
  function crackMap() {
    const dir = fog.dir ?? 0; if (cracks.dir === dir) return cracks;
    const at = new Map(); const rnd2 = (n) => { const v = Math.sin(n * 127.1 + dir * 311.7) * 43758.5453; return v - Math.floor(v); };
    const R0 = rimAt(dir) - 0.4; const heart = [Math.cos(dir) * (R0 - 2.4), Math.sin(dir) * (R0 - 2.4)];
    const walk = (x, y, a, len, w, n) => { for (let q = 0; q < len; q++) {
      const b = a + (rnd2(n * 17 + q) - 0.5) * 1.5, nx = x + Math.cos(b) * 0.85, ny = y + Math.sin(b) * 0.85; const i = Math.round(cx + (x + nx) / 2), j = Math.round(cx + (y + ny) / 2); if (!(H[i]?.[j] > 0)) return;
      const key = i * N + j; if (!at.has(key)) at.set(key, []); at.get(key).push([x, y, nx, ny, w * (1 - (q / len) * 0.6)]); x = nx; y = ny;
      if (n < 20 && q === 2) walk(x, y, b + (rnd2(n + q * 3) > 0.5 ? 0.95 : -0.95), 3, w * 0.7, n * 20 + q + 20);
    } };
    for (let n = 0; n < 6; n++) walk(heart[0], heart[1], dir + (n / 6) * Math.PI * 2 + rnd2(n) * 0.5, 4 + Math.floor(rnd2(n + 9) * 3), 1.9, n + 1);
    cracks = { dir, at, heart }; return cracks;
  }
  const crackOn = () => (fog.type === 'death' ? Math.max(fog.far, fog.over) : 0);
  function drawCracks(i, j, h, t) {
    const a = crackOn(); if (a < 0.01) return; const segs = crackMap().at.get(i * N + j); if (!segs) return;
    const pulse = reduce.matches ? 0.95 : 0.84 + 0.16 * Math.sin(t / 620); g.lineCap = 'square';
    for (const [col, m] of [[`rgba(6,10,20,${0.95 * a})`, 2.6], [`rgba(20,184,166,${a * pulse})`, 1.5], [`rgba(204,251,241,${a * pulse})`, 0.75]]) { g.strokeStyle = col; for (const [x1, y1, x2, y2, w] of segs) { const p = project(x1, y1, h), q = project(x2, y2, h); g.lineWidth = Math.max(m > 2 ? 2 : 1, w * m * zoom * 0.9); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); } }
  }
  // la lueur qui monte des fissures
  function crackGlow(t) {
    const a = crackOn(); if (a < 0.01) return; const { heart, at } = crackMap(); const i = Math.round(cx + heart[0]), j = Math.round(cx + heart[1]); if (!H[i]?.[j]) return;
    const cells = [...at.keys()];
    anchor(i, j, () => { const [X, Y] = project(heart[0], heart[1], H[i][j]); g.globalAlpha = a; halo(X, Y, 30 * zoom, '46,230,208', reduce.matches ? 0.3 : 0.26 + 0.1 * Math.sin(t / 620)); g.globalAlpha = 1; });
    if (!reduce.matches) for (let q = 0; q < 9; q++) { const c = cells[(q * 7) % cells.length], e = (t / 2600 + q / 9) % 1, ci = Math.floor(c / N), cj = c % N; anchor(ci, cj, () => { const [X, Y] = project(ci - cx, cj - cx, H[ci][cj] + e * 7); g.fillStyle = `rgba(167,243,236,${a * 0.9 * (1 - e)})`; R(X + Math.sin(e * 6 + q) * 2, Y, Math.max(1, zoom), Math.max(1.5, 1.6 * zoom)); }); }
  }
  // Pacte de Glace : des lames de glace noire hérissent le pic
  function blackPeak() {
    for (let q = 0; q < 9; q++) { const a = q * 0.698 + 0.3, r = 1.6 + (q % 3) * 1.5; const i = Math.round(cx + Math.cos(a) * r), j = Math.round(cx + Math.sin(a) * r); if (!H[i]?.[j]) continue;
      anchor(i, j, () => { const [X, Y] = project(i - cx, j - cx, H[i][j]); const k = Math.max(1.2, zoom * 1.1), hh = (11 + (q * 5) % 9) * k * fog.over, w = (2.4 + (q % 2)) * k, lean = Math.cos(a - Math.PI / 4 + angle) * 3 * k;
        const tri = (x0, x1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(X + x0, Y + k); g.lineTo(X + lean, Y - hh); g.lineTo(X + x1, Y + k); g.closePath(); g.fill(); };
        tri(-w, w, '#0b1024'); tri(-w, -w * 0.1, '#27365f'); g.strokeStyle = 'rgba(125,195,255,.75)'; g.lineWidth = Math.max(1, zoom * 0.6); g.beginPath(); g.moveTo(X - w * 0.1, Y + k); g.lineTo(X + lean, Y - hh); g.stroke(); }); }
  }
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
    const k = Math.max(0, Math.min(1, (zoom - 1) / 0.9));
    // le château de Mordekaiser dépasse du sommet : le point visé monte avec lui (et le sol tremble pendant qu'il sort)
    const castle = fog.type === 'death' ? fog.king : 0; const fh = FH + castle * 16;
    let target = [0, 0, fh];
    if (foc) { const [i, j] = pathAt(Math.min(1, foc.t)); target = [i - cx, j - cx, H[i][j] + 4 + (foc.lift || 0)]; }
    const fw = [target[0] * k, target[1] * k, fh + (target[2] - fh) * k];
    focus = focus.map((v, n) => v + (fw[n] - v) * ease(0.25));
    pf = raw(focus[0], focus[1], focus[2]);
    if (castle > 0.02 && castle < 0.97 && !reduce.matches || (show?.type === 'ice' && fog.king > 0.02 && fog.king < 0.8)) pf = [pf[0] + Math.sin(t / 23) * 1.3, pf[1] + Math.sin(t / 31) * 0.9];

    if (show?.type === 'mist' && show.kind === 'arrive') { const k = Math.exp(-Math.max(0, show.p - HIT) * 16) * (show.p >= HIT ? 6 : 0) + (show.p < HIT ? show.p ** 4 * 8 : 0); pf = [pf[0] + Math.sin(t / 19) * k, pf[1] + Math.sin(t / 27) * k * 0.8]; } // le sol gronde, puis encaisse

    const ev = state.event?.type;
    labels = [];
    meIdx = me ? Math.round(Math.min(1, me.t) * (path.length - 1)) : -1;
    // nuages accrochés au monde : ils tournent avec la montagne et grossissent au zoom
    const cl = clouds.map((c) => { if (!reduce.matches) c.a += 0.0012 * fs; const p = project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h); return { c, p }; });
    const cloud = ({ c, p }, alpha) => { const w = c.w * zoom * 0.8, X = p[0] - w / 2, Y = p[1]; g.fillStyle = `rgba(226,232,255,${alpha})`; R(X, Y, w, 3 * zoom); R(X + w * 0.15, Y - 2 * zoom, w * 0.6, 2 * zoom); R(X + w * 0.3, Y - 4 * zoom, w * 0.3, 2 * zoom); };
    const mist = state.mist; const slide = (key, to) => { fog[key] += (to - fog[key]) * (reduce.matches ? 1 : ease(key === 'king' && fog.type !== 'death' ? 0.06 : 0.025)); if (Math.abs(to - fog[key]) < 0.004) fog[key] = to; };
    if (show) { fog.type = show.type; stageAt(performance.now()); } else { slide('far', mist?.phase === 'horizon' ? 1 : 0); slide('wall', mist && mist.phase !== 'horizon' ? 1 : 0); slide('over', mist && mist.phase !== 'horizon' ? 1 : 0); slide('king', bossHere(mist) ? 1 : 0);
    if (mist) fog.type = mist.type; }
    sea(t); backdrop(t); farMist(t); mistWall(t); necropolis(t, false);
    const boat = fog.type === 'market' && (fog.king > 0.01 || fog.far > 0.01) ? drawBoat(t) : null; if (boat?.depth < 0) boat.draw();
    for (const x of cl) if (x.p[2] < 0) cloud(x, 0.16);
    const pf2 = fog.over > 0.01 ? puffs.map((c, n) => { if (!reduce.matches) c.a += 0.0022 * c.v * fs; if (fog.type === 'mist' && show?.kind === 'leave') { // elle s'évapore : chaque nappe monte, s'étire et s'efface à son tour
        const e = part(show.p, ((n * 0.618) % 1) * 0.5, 0.45 + ((n * 0.618) % 1) * 0.5); return { c, p: project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h + e * (16 + n % 9)), a: (1 - e) ** 1.4 }; }
      if (fog.type !== 'mist' || !show || show.kind === 'boss') return { c, p: project(Math.cos(c.a) * c.r, Math.sin(c.a) * c.r, c.h), a: fog.over };
      const q = part(fog.over * 1.7 - ((n * 0.618) % 1) * 0.7, 0, 1), d = (fog.dir ?? 0) + (((n * 0.37) % 1) - 0.5) * 1.5, x = Math.cos(d) * 44, y = Math.sin(d) * 44; // elle roule du large jusqu'à sa place
      return { c, p: project(x + (Math.cos(c.a) * c.r - x) * q, y + (Math.sin(c.a) * c.r - y) * q, c.h * (0.25 + 0.75 * q)), a: Math.min(1, q * 1.8) }; }) : [];
    const puff = ({ c, p, a: q }, a) => drawPuff(c.n, p[0], p[1], c.w * zoom * 1.35, a * q);
    for (const x of pf2) if (x.p[2] < 0) puff(x, 0.8 * theme().thick);
    const walkers = state.walkers || []; const ghosts = walkers.filter((w) => w.kind === 'spectre').map((w, i) => orbit(w, i, t));
    for (const x of ghosts) if (x.p[2] < 0) drawSpectre(x, t);
    // tout ce qui est posé sur la montagne est dessiné avec sa case : le relief peut le cacher
    anchors = new Map(); if (fog.type === 'conquest' && fog.over > 0.01) warBanners(t); if (fog.over > 0.01) SCENERY[fog.type]?.(t); if (fog.type === 'death') crackGlow(t); if (show?.type === 'mist' && show.kind !== 'boss') { if (show.kind === 'arrive') breaker(t); else steam(t); drawWave(false); }
    const atCell = (t) => pathAt(Math.min(topT(), Math.max(0, t)));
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
    drawTerrain(t);
    if (fog.over > 0.01) { // voile coloré sur tout ce qui est déjà dessiné, puis la brume qui passe devant
      g.globalCompositeOperation = 'source-atop';
      const [d1, d2] = theme().tint; g.fillStyle = `rgba(${d1},${(theme().veil ?? 0.34) * fog.over})`; g.fillRect(0, 0, LW, LH); g.fillStyle = `rgba(${d2},${0.13 * fog.over})`; g.fillRect(0, 0, LW, LH);
      g.globalCompositeOperation = 'source-over';
      for (const x of pf2) if (x.p[2] >= 0) puff(x, (0.62 * theme().thick) / Math.max(1, zoom * 0.75));
    }
    if (show?.type === 'mist') { if (show.kind === 'arrive' || show.kind === 'leave') drawWave(true); else surge(t); }
    farLanterns(t, true); necropolis(t, true);
    if (boat && boat.depth >= 0) boat.draw();
    if (fog.king > 0.01) labels.push(drawBoss(t));
    for (const x of ghosts) if (x.p[2] >= 0) drawSpectre(x, t);
    for (const w of walkers) if (w.kind !== 'spectre' && w.pos && at(w.t)[2] >= 0) labels.push({ x: w.pos[0], y: w.pos[1] - 19 * Math.max(1, zoom), text: w.label, color: w.color, id: w.id, soft: true });
    if (zoom >= 1.3) for (const x of ghosts) if (x.p[2] >= 0) labels.push({ x: x.p[0], y: x.p[1] - 11 * Math.max(1, zoom), text: x.w.label, color: '#6ee7b7', soft: true });
    if (ev === 'superBall') labels.push(floatingBall(t));
    if (rocket && !behind) rocket();
    for (const x of cl) if (x.p[2] >= 0) cloud(x, 0.12);
    if (fog.over > 0.35 && theme().snow) weather(t); else { g.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of snow) { f.y += f.s * fs; f.x += Math.sin((t / 900) + f.y * 0.05) * 0.15 * fs; if (f.y > LH) { f.y = -2; f.x = Math.random() * LW; } if (f.x > LW) f.x -= LW; g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); } }
    if (ev === 'flash') lightning(t);
    if (show || curtain) { o.clearRect(0, 0, over.width, over.height); hits = []; } else drawLabels(labels.filter(Boolean), me);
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
    if (climb && me) { const [X, Y] = at(me.t); const p = climb.p || 0; chip(X + 24 * zoom * 0.4, Y - 30 * zoom - p * 14, climb.label || `${climb.meters > 0 ? '+' : '−'}${Math.abs(climb.meters).toLocaleString('fr-FR')} m`, climb.down ? '#ef4444' : '#34d399', { bold: true, size: 15, text: climb.down ? '#fecaca' : '#bbf7d0', key: 'alt' }); }
    for (const l of extra) chip(l.x, l.y, l.text, l.color, { bold: !l.soft, size: l.soft ? 11 : 12, id: l.id });
    // étiquettes qui viennent de disparaître : petite animation de sortie (180 ms) à leur dernière place
    for (const key of appear.keys()) if (!shown.has(key)) { appear.delete(key); if (lastLbl.has(key) && !reduce.matches) leaving.set(key, now); }
    for (const [key, t0] of leaving) {
      const q = (now - t0) / 180; const l = lastLbl.get(key);
      if (q >= 1 || !l) { leaving.delete(key); lastLbl.delete(key); continue; }
      chip(l[0], l[1], l[2], l[3], { ...l[4], out: q });
    }
  }

  // position d'un perso à l'écran (en pixels de la fenêtre), pour y accrocher une bulle : null s'il n'est pas là
  function where(id) {
    const m = show || curtain ? null : spot(id); const w = over.clientWidth, h = over.clientHeight; if (!m || !w) return null;
    const [X, Y] = at(m.t); const s = Math.min(w / LW, h / LH), up = 21 * Math.max(1, zoom * 1.1);
    return { x: (w - LW * s) / 2 + (X + 3) * s, top: (h - LH * s) / 2 + (Y - up) * s - 24, w, h }; // top : au-dessus de son étiquette
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    // 30 images par seconde au plus, et 4 pendant une partie : le jeu passe avant la montagne
    if (!wrap.isConnected || document.body.classList.contains('hush') || t - last < (show ? 32 : document.body.classList.contains('lol-live') || (document.body.classList.contains('eco') && !climb && !drag) ? 250 : 32)) return;
    fs = last ? Math.min(3, (t - last) / 40) : 1; last = t; fit();
    if (aim != null && !drag) { let d = aim - angle; d = Math.atan2(Math.sin(d), Math.cos(d)); angle += d * ease(0.12); if (Math.abs(d) < 0.01) aim = null; }
    else if (!drag && !reduce.matches) angle += vel * 2.4 * fs * (zoom > 1.3 ? 0.35 : 1);
    draw(t); api.onFrame?.();
  }
  raf = requestAnimationFrame(loop);
  const api = {
    canvas: wrap,
    zoomMe() { focusId = null; zTarget = 2.8; },
    focus(id) { focusOn(id); },
    where,
    // joue l'arrivée ou le départ d'un event, vu de loin ; la promesse se résout à la fin. finish() saute à la fin.
    stage(type, kind, dur) {
      const dir = state.mist?.dir ?? fog.dir ?? 0; fog.dir = dir; fog.ready = true; focusId = null; aim = null; zTarget = zoom = type === 'mist' && kind === 'arrive' ? 0.68 : WIDE; focus = [0, 0, FH];
      // la montagne se présente du bon côté : le bateau et le château devant nous, la brume derrière
      const face = (x, y) => Math.atan2(x - y, x + y); const turn = (vel * 2.4 * dur) / 40;
      if (type === 'market') angle = face(Math.cos(dir), Math.sin(dir)) - 0.45 - turn; else if (type === 'death') angle = face(0.45, 1) - turn; else if (type === 'mist') angle = face(Math.cos(dir), Math.sin(dir)) + 2.1; // la vague arrive de côté, un peu en retrait : on la voit de profil
      return new Promise((done) => { show = { type, kind, dur, start: performance.now(), p: 0, done }; });
    },
    finish() { if (show) show.start = -1e9; },
    curtain(on) { curtain = on; if (!on) zTarget = 1; }, // plus aucune étiquette tant que la scène est ouverte
    // fait marcher l'avatar (montée) ou glisser (descente) ; tierUp : zoom sur le nouveau camp à l'arrivée
    climb(from, to, { meters = 0, tierUp = false, label = null, onEnd } = {}) {
      if (reduce.matches || from === to) { onEnd?.(); return; }
      const down = to < from; focusId = null; aim = null; zTarget = Math.max(zTarget, 2.5);
      climb = { from, to, start: performance.now() + 500, dur: down ? 1100 : Math.min(3600, 1400 + Math.abs(to - from) * 9000), down, meters, label, onEnd: () => { if (tierUp) { zTarget = 3.4; setTimeout(() => { zTarget = 2.6; }, 1600); } onEnd?.(); } };
    },
    update(s) { state = { camps: [], markers: [], divisions: [], event: null, graves: [], walkers: [], mist: null, ...s }; if (!fog.ready) { fog.ready = true; const m = state.mist; fog.far = m?.phase === 'horizon' ? 1 : 0; fog.wall = fog.over = m && m.phase !== 'horizon' ? 1 : 0; fog.king = bossHere(m) ? 1 : 0; if (m) { fog.type = m.type; fog.dir = m.dir; } } if (reduce.matches) draw(performance.now()); },
  };
  return api;
}
