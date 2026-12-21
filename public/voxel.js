// Montagne en pixel art 2,5D (voxels) qui tourne lentement : chaque rang est un camp sur le sentier,
// ton drapeau grimpe avec tes LP. Rendu en basse résolution puis agrandi sans lissage.
// v4.4 : plus grande, zoomable (molette / boutons), camps physiques (tente, feu, bannière),
// bornes de division visibles en zoom, étiquettes lisibles et décor qui change selon l'event actif.
const N = 40;                 // cellules par côté
const LW = 480, LH = 330;     // résolution interne (pixels « réels » du pixel art)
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
const pathAt = (t) => path[Math.max(0, Math.min(path.length - 1, Math.round(t * (path.length - 1))))];
// hautes herbes (event) : quelques cellules basses fixes
const grass = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (H[i][j] > 0 && H[i][j] < 9 && !onPath.has(i * N + j) && C[i][j] > 0.62) grass.push([i, j]);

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
  const over = document.createElement('canvas'); over.className = 'voxlabels';
  const ui = document.createElement('div'); ui.className = 'voxui';
  ui.innerHTML = '<button data-z="-1" title="Dézoomer">−</button><button data-z="1" title="Zoomer">+</button><button data-z="me" title="Zoomer sur ton drapeau">Me centrer</button><button data-z="0" title="Vue d\'ensemble">Vue globale</button>';
  const hint = document.createElement('div'); hint.className = 'voxhint'; hint.textContent = 'Molette : zoom · glisser : tourner';
  wrap.append(canvas, over, ui, hint);
  const g = canvas.getContext('2d'); const o = over.getContext('2d');
  let angle = 0.6, vel = 0.0016, drag = null, raf = 0, last = 0;
  const FH = 3; // hauteur du point visé en vue globale (centre la montagne)
  let zoom = 1, zTarget = 1, focus = [0, 0, FH];
  let state = { camps: [], markers: [], divisions: [], event: null };
  const snow = Array.from({ length: 80 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, s: 0.2 + Math.random() * 0.5 }));
  const clouds = Array.from({ length: 5 }, (_, i) => ({ x: Math.random() * LW, y: 18 + i * 16 + Math.random() * 10, w: 30 + Math.random() * 40, s: 0.05 + Math.random() * 0.08 }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let flashT = 0;

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, a: angle }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag) angle = drag.a + (e.clientX - drag.x) * 0.01; });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zTarget = Math.max(ZMIN, Math.min(ZMAX, zTarget * Math.exp(-e.deltaY * 0.0015))); }, { passive: false });
  canvas.addEventListener('dblclick', () => { zTarget = zTarget > 1.5 ? 1 : 2.6; });
  ui.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const z = b.dataset.z;
    zTarget = z === 'me' ? 2.8 : z === '0' ? 1 : Math.max(ZMIN, Math.min(ZMAX, zTarget * (z === '1' ? 1.4 : 1 / 1.4)));
  });

  // projection : monde -> écran interne (avec zoom centré sur le point suivi)
  let cs = 1, sn = 0, pf = [0, 0];
  const raw = (wx, wy, h) => { const rx = wx * cs - wy * sn, ry = wx * sn + wy * cs; return [(rx - ry) * TILE * 0.72, (rx + ry) * TILE * 0.36 - h * UNIT, rx + ry]; };
  const project = (wx, wy, h) => { const p = raw(wx, wy, h); return [LW / 2 + (p[0] - pf[0]) * zoom, LH * 0.5 + (p[1] - pf[1]) * zoom, p[2]]; };
  const at = (t, lift = 0) => { const [i, j] = pathAt(Math.min(1, Math.max(0, t))); return project(i - cx, j - cx, H[i][j] + lift); };
  const R = (x, y, w, h, col) => { if (col) g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };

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
      if (ctr[0] < -m || ctr[0] > LW + m || ctr[1] < -m || ctr[1] > LH + h * UNIT * zoom + m) continue;
      const isPath = onPath.has(i * N + j);
      const col = colorFor(h, C[i][j], isPath);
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
    }
  }

  // un camp physique : replat, tente à la couleur du rang, feu de camp et grande bannière
  function drawCamp(c, t) {
    const [X, Y] = at(c.t); const k = Math.max(1, zoom * 1.15);
    const col = c.reached ? c.color : '#3a4366';
    // replat de pierre
    g.fillStyle = 'rgba(0,0,0,.28)'; R(X - 9 * k, Y - k, 18 * k, 2 * k);
    R(X - 8 * k, Y - 2 * k, 16 * k, 2 * k, c.reached ? '#8a7356' : '#4a4f63');
    // tente (triangle en escalier)
    for (let r = 0; r < 6; r++) R(X - 7 * k + r * k, Y - 3 * k - r * k, (11 - r * 2) * k, k, col);
    R(X - 3 * k, Y - 4 * k, 2 * k, 2 * k, '#0b1020');
    // bannière
    R(X + 5 * k, Y - 15 * k, k, 13 * k, '#e8ecff');
    const wave = reduce.matches ? 0 : Math.round(Math.sin(t / 260 + c.t * 9) * k);
    R(X + 6 * k, Y - 15 * k, 6 * k, 2 * k, col); R(X + 6 * k, Y - 13 * k + wave * 0.5, 5 * k, 2 * k, col); R(X + 6 * k, Y - 11 * k, 3 * k, k, col);
    // feu de camp si atteint
    if (c.reached) {
      const f = reduce.matches ? 0 : (Math.sin(t / 90 + c.t * 30) > 0 ? 1 : 0);
      R(X - 9 * k, Y - 2 * k, 3 * k, k, '#5a3d24');
      R(X - 8.5 * k, Y - (3 + f) * k, 2 * k, (1 + f) * k, '#fb923c'); R(X - 8 * k, Y - (4 + f) * k, k, k, '#fde68a');
    }
  }

  function drawDivision(d) {
    const [X, Y] = at(d.t); const k = Math.max(1, zoom * 0.9);
    R(X - k, Y - 4 * k, 2 * k, 4 * k, d.reached ? '#f5e7c6' : '#6b7280'); R(X - 1.5 * k, Y - 5 * k, 3 * k, k, d.reached ? d.color : '#4b5563');
  }

  function drawMarker(m, t) {
    const bob = reduce.matches ? 0 : Math.round(Math.sin(t / 300 + (m.me ? 0 : 2)) * zoom);
    const [X, Y0] = at(m.t); const Y = Y0 + bob; const k = Math.max(1, zoom * (m.me ? 1.1 : 0.9));
    R(X, Y - 14 * k, k, 14 * k, '#e8ecff');
    R(X + k, Y - 14 * k, 7 * k, 2 * k, m.color); R(X + k, Y - 12 * k, 5 * k, 2 * k, m.color); R(X + k, Y - 10 * k, 3 * k, k, m.color);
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
  function pcBuilding() {
    const [X, Y] = at(0.012); const k = Math.max(1, zoom * 1.2); const x0 = X - 22 * k;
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
  function gift(t, m) {
    if (!m) return null;
    const [X, Y] = at(m.t); const k = Math.max(1, zoom); const x = X - 9 * k;
    R(x, Y - 5 * k, 6 * k, 5 * k, '#a78bfa'); R(x + 2.5 * k, Y - 5 * k, k, 5 * k, '#fde68a'); R(x - k, Y - 6 * k, 8 * k, k, '#fde68a');
    if (!reduce.matches && Math.sin(t / 200) > 0.6) R(x + 7 * k, Y - 9 * k, k, k, '#fff');
    return null;
  }
  function signpost(m, role) {
    if (!m) return null;
    const [X, Y] = at(m.t); const k = Math.max(1, zoom); const x = X + 9 * k;
    R(x, Y - 9 * k, k, 9 * k, '#7c4a24'); R(x - 3 * k, Y - 9 * k, 8 * k, 3 * k, '#d6a85c');
    return { x: x + k, y: Y - 12 * k, text: `Poste imposé${role ? ` : ${role}` : ''}`, color: '#fde68a' };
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
    zoom += (zTarget - zoom) * 0.18; if (Math.abs(zTarget - zoom) < 0.002) zoom = zTarget;
    cs = Math.cos(angle); sn = Math.sin(angle);
    // point suivi : centre de la montagne, puis ton drapeau quand on zoome
    const me = state.markers.find((m) => m.me);
    const k = Math.min(1, (zoom - 1) / 0.9);
    let target = [0, 0, FH];
    if (me) { const [i, j] = pathAt(Math.min(1, me.t)); target = [i - cx, j - cx, H[i][j] + 4]; }
    const fw = [target[0] * k, target[1] * k, FH + (target[2] - FH) * k];
    focus = focus.map((v, n) => v + (fw[n] - v) * 0.25);
    pf = raw(focus[0], focus[1], focus[2]);

    for (const c of clouds) {
      c.x = (c.x + c.s) % (LW + c.w); const x = Math.round(c.x - c.w);
      g.fillStyle = 'rgba(220,226,255,.18)'; g.fillRect(x, c.y, c.w, 3); g.fillRect(x + 5, c.y - 2, c.w - 12, 2);
    }
    const ev = state.event?.type;
    drawTerrain();
    const labels = [];
    if (ev === 'tallGrass') tallGrass(t);
    if (zoom >= 1.45) for (const d of state.divisions) drawDivision(d);
    for (const c of state.camps) drawCamp(c, t);
    if (ev === 'pc') labels.push(pcBuilding());
    if (ev === 'gift' || ev === 'candy') gift(t, me);
    if (ev === 'role') labels.push(signpost(me, state.event.role));
    for (const m of [...state.markers].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))) drawMarker(m, t);
    if (ev === 'superBall') labels.push(floatingBall(t));
    if (ev === 'teamRocket') labels.push(balloon(t, `Team Rocket${state.event.name ? ` : ${state.event.name} enlevé` : ''}`));
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of snow) { f.y += f.s; f.x += Math.sin((t / 900) + f.y * 0.05) * 0.15; if (f.y > LH) { f.y = -2; f.x = Math.random() * LW; } g.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); }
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
    const chip = (x, y, text, color, opt = {}) => {
      o.font = `${opt.bold ? 800 : 600} ${opt.size || 12}px Inter, system-ui, sans-serif`;
      const tw = o.measureText(text).width; const pw = tw + 14, ph = (opt.size || 12) + 9;
      const X = Math.round(ox + x * s - pw / 2), Y = Math.round(oy + y * s - ph);
      if (X > w || X + pw < 0 || Y > h || Y + ph < 0) return;
      o.globalAlpha = opt.dim ? 0.55 : 1;
      o.fillStyle = 'rgba(8,12,26,.82)'; o.strokeStyle = color; o.lineWidth = opt.bold ? 2 : 1.2;
      o.beginPath(); o.roundRect(X, Y, pw, ph, ph / 2); o.fill(); o.stroke();
      o.fillStyle = opt.text || '#fff'; o.textBaseline = 'middle'; o.fillText(text, X + 7, Y + ph / 2 + 0.5);
      o.globalAlpha = 1;
    };
    const k = Math.max(1, zoom * 1.15);
    for (const c of state.camps) { const [X, Y] = at(c.t); chip(X + 4 * k, Y - 17 * k, c.label, c.color, { dim: !c.reached && !c.next, bold: c.next, size: zoom > 1.6 ? 13 : 11 }); }
    if (zoom >= 1.6) for (const d of state.divisions) { const [X, Y] = at(d.t); chip(X, Y - 6 * Math.max(1, zoom * 0.9), d.label, d.color, { dim: !d.reached, size: 10 }); }
    for (const m of state.markers) { if (!m.label) continue; const [X, Y] = at(m.t); chip(X + 3, Y - 20 * Math.max(1, zoom * (m.me ? 1.1 : 0.9)), m.label, m.color, { bold: m.me, size: m.me ? 13 : 11 }); }
    for (const l of extra) chip(l.x, l.y, l.text, l.color, { bold: true, size: 12 });
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!wrap.isConnected) return;
    if (t - last < 40) return; last = t;
    if (!drag && !reduce.matches) angle += vel * 2.4 * (zoom > 1.3 ? 0.35 : 1);
    draw(t);
  }
  raf = requestAnimationFrame(loop);
  return {
    canvas: wrap,
    update(s) { state = { camps: [], markers: [], divisions: [], event: null, ...s }; if (reduce.matches) draw(performance.now()); },
  };
}
