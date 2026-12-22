// Mordekaiser assis sur son trône, en vrais voxels : il est posé dans le monde et tourne avec la montagne.
// Repère du modèle : x de gauche à droite (0 au milieu), y du dossier (0) vers les genoux, z vers le haut.
const COL = {
  t: [34, 41, 68], s: [21, 26, 47], e: [56, 66, 102], // pierre du trône : claire, sombre, arêtes
  a: [80, 92, 118], m: [136, 150, 176], d: [46, 55, 78], k: [14, 17, 30], // armure : plaque, arête polie, acier sombre, creux
  g: [46, 230, 208], w: [196, 255, 247], // flamme des âmes
};
const GLOW = new Set(['g', 'w']), ARMOR = new Set(['a', 'm', 'd']); // l'armure ressort sous le voile sombre de l'event

const vox = new Map(); const at = (x, y, z) => `${x},${y},${z}`;
const fill = (x0, x1, y0, y1, z0, z1, c) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) vox.set(at(x, y, z), c); };
// la même chose des deux côtés
const both = (x0, x1, ...r) => { fill(x0, x1, ...r); fill(-x1, -x0, ...r); };

// --- le trône ---
fill(-8, 8, 0, 11, 0, 0, 's'); fill(-7, 7, 0, 10, 1, 1, 't'); // deux marches
fill(-5, 5, 1, 6, 2, 6, 's'); fill(-5, 5, 6, 6, 6, 6, 'e');
fill(-5, 5, 0, 1, 2, 18, 't'); fill(-4, 4, 1, 1, 7, 17, 's'); fill(-5, 5, 0, 1, 18, 18, 'e');
both(6, 7, 0, 1, 2, 15, 't'); both(6, 7, 0, 1, 15, 15, 'e'); // montants
for (const [x, z] of [[0, 25], [3, 22], [5, 20]]) both(x, x, 0, 1, 19, z - 2, 't'), both(x, x, 0, 0, z - 1, z, 'e'); // la couronne de pointes
both(7, 7, 0, 0, 16, 18, 'e');
both(6, 7, 2, 8, 6, 7, 't'); both(6, 7, 7, 8, 2, 7, 't'); both(6, 7, 8, 8, 7, 7, 'e'); // accoudoirs
both(6, 7, 8, 8, 4, 4, 'g');
for (const [x, z] of [[0, 15], [0, 14], [0, 13], [0, 12], [0, 11], [1, 13], [2, 14], [2, 15], [1, 11], [2, 10], [3, 16]]) both(x, x, 0, 0, z, z, 'g'); // la rune, au dos

// --- lui ---
both(1, 3, 4, 8, 7, 8, 'a'); both(1, 3, 8, 8, 8, 9, 'm'); // cuisses et genouillères
both(1, 3, 8, 9, 2, 7, 'a'); both(2, 2, 9, 9, 3, 7, 'm'); both(1, 3, 8, 10, 2, 2, 'd'); both(1, 1, 8, 9, 3, 6, 'd');
fill(0, 0, 5, 8, 4, 7, 'k'); // la tunique tombe entre les jambes
fill(-3, 3, 2, 5, 7, 8, 'k'); fill(-3, 3, 2, 5, 9, 10, 'd'); // taille
fill(-4, 4, 2, 5, 11, 14, 'a'); fill(-3, 3, 6, 6, 11, 13, 'a'); fill(-2, 2, 6, 6, 10, 10, 'd'); // torse bombé
both(1, 3, 6, 6, 13, 13, 'm'); both(3, 3, 6, 6, 11, 12, 'd'); fill(0, 0, 6, 6, 10, 13, 'g'); both(1, 1, 6, 6, 12, 12, 'g'); fill(0, 0, 6, 6, 12, 12, 'w');
both(5, 8, 2, 6, 12, 15, 'a'); both(5, 7, 2, 6, 16, 16, 'a'); both(5, 8, 2, 6, 12, 12, 'd'); both(5, 8, 6, 6, 14, 14, 'm'); both(8, 8, 2, 6, 14, 14, 'm'); // épaulières massives
both(6, 6, 3, 3, 17, 18, 'm'); both(6, 6, 5, 5, 17, 18, 'm'); both(8, 8, 4, 4, 16, 17, 'm'); both(9, 9, 4, 4, 14, 14, 'm'); // leurs pointes
both(6, 7, 3, 5, 9, 11, 'd'); both(6, 7, 4, 8, 8, 9, 'a'); both(6, 7, 7, 9, 8, 10, 'd'); both(6, 7, 9, 9, 10, 10, 'm'); // bras posés sur les accoudoirs
// heaume : fente où brûlent les yeux, grille de mâchoire, couronne et cornes
fill(-2, 2, 3, 6, 15, 20, 'a'); fill(-1, 1, 7, 7, 15, 17, 'd'); fill(0, 0, 7, 7, 15, 19, 'm'); fill(-2, 2, 6, 6, 18, 18, 'k'); both(1, 2, 7, 7, 18, 18, 'g'); both(1, 2, 7, 7, 19, 19, 'm'); both(1, 1, 7, 7, 15, 15, 'k'); both(2, 2, 6, 6, 15, 17, 'k');
fill(-2, 2, 3, 3, 15, 19, 'd'); both(2, 2, 3, 5, 21, 22, 'm'); fill(0, 0, 6, 6, 21, 24, 'm'); fill(0, 0, 4, 5, 21, 22, 'm'); both(3, 3, 4, 5, 18, 21, 'm'); both(4, 4, 4, 4, 21, 23, 'm');
// Crépuscule, sa masse, plantée à côté de lui
fill(9, 9, 9, 9, 1, 13, 'k'); fill(8, 10, 8, 10, 13, 17, 'd'); fill(9, 9, 7, 11, 14, 16, 'm'); fill(7, 11, 9, 9, 14, 16, 'm'); fill(9, 9, 9, 9, 18, 19, 'm'); fill(8, 8, 10, 10, 14, 16, 'g'); fill(10, 10, 10, 10, 14, 16, 'g'); fill(10, 10, 8, 8, 14, 16, 'g'); fill(8, 8, 8, 8, 14, 16, 'g');
fill(8, 8, 9, 9, 9, 10, 'd');

// Pour chaque colonne : ses faces visibles, regroupées en bandes de même couleur
const has = (x, y, z) => vox.has(at(x, y, z)); const cols = new Map();
for (const [key, c] of vox) { const [x, y, z] = key.split(',').map(Number); const k = `${x},${y}`; if (!cols.has(k)) cols.set(k, { x, y, z: [] }); cols.get(k).z.push([z, c]); }
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const COLUMNS = [...cols.values()].map(({ x, y, z }) => {
  z.sort((a, b) => a[0] - b[0]);
  const sides = DIRS.map(([dx, dy]) => { const runs = []; for (const [h, c] of z) { if (has(x + dx, y + dy, h)) continue; const l = runs.at(-1); if (l && l[1] === h && l[2] === c) l[1] = h + 1; else runs.push([h, h + 1, c]); } return runs; });
  return { x, y: y - 5, sides, tops: z.filter(([h]) => !has(x, y, h + 1)).map(([h, c]) => [h + 1, c]) };
});

// px(x, y, h) : place à l'écran d'un point du monde. Le modèle regarde vers les y positifs du monde.
// v : côté d'un voxel, vh : sa hauteur ; A et B : de combien les axes x et y viennent vers la caméra ; lit : éclairage des quatre faces
export function drawMorde(g, { px, v, vh, h0, A, B, lit, alpha = 1, flame = 1 }) {
  const list = COLUMNS.map((c) => [c.x * A + c.y * B, c]).sort((p, q) => p[0] - q[0]);
  const o = px(0, 0, h0), ex = px(v, 0, h0), ey = px(0, v, h0), ez = px(0, 0, h0 + vh);
  const X = [ex[0] - o[0], ex[1] - o[1]], Y = [ey[0] - o[0], ey[1] - o[1]], Z = [ez[0] - o[0], ez[1] - o[1]];
  const P = (x, y, z) => [o[0] + x * X[0] + y * Y[0] + z * Z[0], o[1] + x * X[1] + y * Y[1] + z * Z[1]];
  const tone = (c, k) => { const q = COL[c]; const n = GLOW.has(c) ? 0.95 + 0.25 * flame : k * (ARMOR.has(c) ? 1.5 : 0.95); return `rgb(${Math.min(255, Math.round(q[0] * n))},${Math.min(255, Math.round(q[1] * n))},${Math.min(255, Math.round(q[2] * n))})`; };
  const quad = (a, b, c, d) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); };
  g.globalAlpha = alpha; const e = 0.54; // un cheveu de plus qu'une demi-case : pas de fente entre deux faces
  for (const [, c] of list) {
    DIRS.forEach(([dx, dy], n) => {
      if (dx * A + dy * B <= 0) return;
      const p = dx ? [[dx / 2, -e], [dx / 2, e]] : [[-e, dy / 2], [e, dy / 2]];
      for (const [z0, z1, col] of c.sides[n]) { g.fillStyle = tone(col, lit[n]); quad(P(c.x + p[0][0], c.y + p[0][1], z0 - 0.04), P(c.x + p[1][0], c.y + p[1][1], z0 - 0.04), P(c.x + p[1][0], c.y + p[1][1], z1 + 0.04), P(c.x + p[0][0], c.y + p[0][1], z1 + 0.04)); }
    });
    for (const [z, col] of c.tops) { g.fillStyle = tone(col, 1.14); quad(P(c.x - e, c.y - e, z), P(c.x + e, c.y - e, z), P(c.x + e, c.y + e, z), P(c.x - e, c.y + e, z)); }
  }
  g.globalAlpha = 1;
}
export const MORDE_H = 26; // hauteur du modèle, en voxels
