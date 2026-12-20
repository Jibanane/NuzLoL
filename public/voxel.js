// Montagne en pixel art 2,5D (voxels) qui tourne lentement : chaque rang est un camp sur le sentier,
// ton drapeau grimpe avec tes LP. Rendu en basse résolution puis agrandi sans lissage.
const N = 40;                 // cellules par côté
const LW = 400, LH = 250;     // résolution interne (pixels « réels » du pixel art)
const TILE = 6.3;             // largeur d'une cellule à l'écran (pixels internes)
const UNIT = 2.4;             // hauteur d'un cube
const MAXH = 34;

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
const pathAt = (t) => path[Math.max(0, Math.min(path.length - 1, Math.round(t * (path.length - 1))))];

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
  const canvas = document.createElement('canvas');
  canvas.className = 'voxel';
  canvas.width = LW; canvas.height = LH;
  const g = canvas.getContext('2d');
  let angle = 0.6, vel = 0.0016, drag = null, raf = 0, last = 0;
  let state = { progress: 0, camps: [], markers: [] };
  const snow = Array.from({ length: 70 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, s: 0.2 + Math.random() * 0.5 }));
  const clouds = Array.from({ length: 4 }, (_, i) => ({ x: Math.random() * LW, y: 18 + i * 16 + Math.random() * 10, w: 30 + Math.random() * 40, s: 0.05 + Math.random() * 0.08 }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, a: angle }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) angle = drag.a + (e.clientX - drag.x) * 0.01; });
  canvas.addEventListener('pointerup', () => { drag = null; });

  function project(wx, wy, h, cs, sn) {
    const rx = wx * cs - wy * sn, ry = wx * sn + wy * cs;
    return [LW / 2 + (rx - ry) * TILE * 0.72, LH * 0.6 + (rx + ry) * TILE * 0.36 - h * UNIT, rx + ry];
  }

  function draw(t) {
    g.clearRect(0, 0, LW, LH);
    // nuages pixel
    for (const c of clouds) {
      c.x = (c.x + c.s) % (LW + c.w); const x = Math.round(c.x - c.w);
      g.fillStyle = 'rgba(220,226,255,.18)'; g.fillRect(x, c.y, c.w, 3); g.fillRect(x + 5, c.y - 2, c.w - 12, 2);
    }
    const cs = Math.cos(angle), sn = Math.sin(angle);
    // tri des cellules de l'arrière vers l'avant
    const cells = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (H[i][j] > 0) {
      const wx = i - cx, wy = j - cx; cells.push([i, j, wx * sn + wy * cs + wx * cs - wy * sn]);
    }
    cells.sort((a, b) => a[2] - b[2]);
    const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    const light = [0.6, -0.8];
    for (const [i, j] of cells) {
      const h = H[i][j]; const wx = i - cx, wy = j - cx;
      const isPath = onPath.has(i * N + j);
      const col = colorFor(h, C[i][j], isPath);
      const top = corners.map(([a, b]) => project(wx + a, wy + b, h, cs, sn));
      // faces latérales visibles (normale vers la caméra)
      for (let e = 0; e < 4; e++) {
        const [a1, b1] = corners[e], [a2, b2] = corners[(e + 1) % 4];
        const nx = (a1 + a2), ny = (b1 + b2); // normale de l'arête (non normalisée)
        const rnx = nx * cs - ny * sn, rny = nx * sn + ny * cs;
        if (rnx + rny <= 0) continue;
        const ni = i + Math.sign(nx), nj = j + Math.sign(ny);
        const nh = H[ni]?.[nj] ?? 0;
        if (nh >= h) continue;
        const p1 = top[e], p2 = top[(e + 1) % 4];
        const drop = (h - nh) * UNIT;
        const lit = 0.55 + 0.25 * Math.max(0, (rnx * light[0] + rny * light[1]) / Math.hypot(rnx, rny));
        const sideCol = h >= 25 ? [200, 208, 228] : h >= 16 ? [110, 112, 126] : [92, 70, 52];
        g.fillStyle = css(shade(sideCol, C[i][j]), lit);
        g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p2[0], p2[1] + drop); g.lineTo(p1[0], p1[1] + drop); g.closePath(); g.fill();
      }
      g.fillStyle = css(col);
      g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let k = 1; k < 4; k++) g.lineTo(top[k][0], top[k][1]); g.closePath(); g.fill();
      if (tree[i][j]) {
        const [x, y] = project(wx, wy, h, cs, sn); const X = Math.round(x), Y = Math.round(y);
        g.fillStyle = '#5a3d24'; g.fillRect(X, Y - 2, 1, 2);
        g.fillStyle = C[i][j] > 0.5 ? '#2f6b35' : '#285c2e';
        g.fillRect(X - 2, Y - 4, 5, 2); g.fillRect(X - 1, Y - 6, 3, 2); g.fillRect(X, Y - 8, 1, 2);
      }
    }
    // camps des rangs
    for (const c of state.camps) {
      const [i, j] = pathAt(c.t); const [x, y] = project(i - cx, j - cx, H[i][j], cs, sn); const X = Math.round(x), Y = Math.round(y);
      g.fillStyle = c.reached ? c.color : 'rgba(40,48,80,.85)';
      g.fillRect(X - 3, Y - 2, 7, 2); g.fillRect(X - 2, Y - 4, 5, 2); g.fillRect(X - 1, Y - 6, 3, 2); g.fillRect(X, Y - 7, 1, 1);
      g.fillStyle = '#0b1020'; g.fillRect(X, Y - 2, 1, 2);
    }
    // marqueurs (toi + joueurs du salon)
    const bob = reduce.matches ? 0 : Math.round(Math.sin(t / 300) * 1);
    for (const m of [...state.markers].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))) {
      const [i, j] = pathAt(Math.min(1, m.t)); const [x, y] = project(i - cx, j - cx, H[i][j], cs, sn); const X = Math.round(x), Y = Math.round(y) + bob;
      g.fillStyle = '#e8ecff'; g.fillRect(X, Y - 12, 1, 12);
      g.fillStyle = m.color; g.fillRect(X + 1, Y - 12, 6, 2); g.fillRect(X + 1, Y - 10, 4, 2);
      if (m.me) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(X - 1, Y - 15, 3, 1); g.fillRect(X, Y - 16, 1, 3); }
    }
    // neige qui tombe
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of snow) { f.y += f.s; f.x += Math.sin((t / 900) + f.y * 0.05) * 0.15; if (f.y > LH) { f.y = -2; f.x = Math.random() * LW; } g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); }
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!canvas.isConnected) return;
    if (t - last < 40) return; last = t;
    if (!drag && !reduce.matches) angle += vel * 2.4;
    draw(t);
  }
  raf = requestAnimationFrame(loop);
  return {
    canvas,
    update(s) { state = s; if (reduce.matches) draw(performance.now()); },
  };
}
