// Champion en pixel art 2,5D : l'illustration (skin compris) est réduite en gros pixels,
// puis affichée comme une plaque épaisse qui pivote doucement et flotte, façon montagne voxel.
const DD = 'https://ddragon.leagueoflegends.com/cdn';
const PW = 46, PH = 84;          // taille de l'illustration en « pixels »
const LW = 96, LH = 120;         // résolution interne du canvas
export function createPixelChamp({ shiny = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pixchamp'; canvas.width = LW; canvas.height = LH;
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
  const art = document.createElement('canvas'); art.width = PW; art.height = PH;
  const a = art.getContext('2d'); a.imageSmoothingEnabled = true;
  const edge = document.createElement('canvas'); edge.width = PW; edge.height = PH;
  const e = edge.getContext('2d');
  let ready = false; let cur = ''; let timer = 0; let glint = shiny;
  const sparks = Array.from({ length: 10 }, () => ({ x: Math.random() * LW, y: Math.random() * LH, p: Math.random() * 6 }));
  function load(key, num = 0) {
    const id = `${key}_${num}`; if (id === cur) return; cur = id; ready = false;
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      // recadrage sur le haut du corps puis réduction : les gros pixels viennent de là
      a.clearRect(0, 0, PW, PH);
      a.drawImage(im, 0, 0, im.width, im.height * 0.86, 0, 0, PW, PH);
      // bord de la plaque : version sombre de l'illustration
      e.clearRect(0, 0, PW, PH); e.drawImage(art, 0, 0); e.globalCompositeOperation = 'source-atop'; e.fillStyle = 'rgba(8,10,24,.72)'; e.fillRect(0, 0, PW, PH); e.globalCompositeOperation = 'source-over';
      ready = true;
    };
    im.onerror = () => { if (num) load(key, 0); };
    im.src = `${DD}/img/champion/loading/${encodeURIComponent(key)}_${num}.jpg`;
  }
  // 15 images par seconde suffisent à ce style, et rien n'est dessiné tant que la carte n'est pas à l'écran
  function frame() {
    const seen = canvas.isConnected && canvas.offsetParent !== null && !document.hidden;
    timer = setTimeout(frame, seen ? 66 : 400); if (!seen) return;
    const t = performance.now();
    g.clearRect(0, 0, LW, LH);
    const ang = Math.sin(t / 1400) * 0.55;          // pivote de gauche à droite
    const bob = Math.round(Math.sin(t / 700) * 2);  // flotte
    const sx = Math.max(0.18, Math.abs(Math.cos(ang)));
    const w = Math.round(PW * sx); const x0 = Math.round((LW - w) / 2); const y0 = 12 + bob;
    // ombre au sol
    g.fillStyle = 'rgba(0,0,0,.35)';
    const sw = Math.round(w * 0.9); for (let i = 0; i < 3; i++) g.fillRect(Math.round(LW / 2 - sw / 2 + i * 3), LH - 10 + i, sw - i * 6, 1);
    if (!ready) { g.fillStyle = "#1b2442"; g.fillRect(x0, y0, w, PH); return; }
    // épaisseur : on empile des copies sombres décalées du côté caché
    const depth = Math.round(Math.abs(Math.sin(ang)) * 6) + 1; const dir = Math.sign(Math.sin(ang)) || 1;
    for (let d = depth; d >= 1; d--) g.drawImage(edge, x0 + dir * d, y0 + Math.round(d / 3), w, PH);
    g.drawImage(art, x0, y0, w, PH);
    // cadre pixel
    g.fillStyle = glint ? '#e5e4e2' : '#0b1020';
    g.fillRect(x0, y0, w, 1); g.fillRect(x0, y0 + PH - 1, w, 1); g.fillRect(x0, y0, 1, PH); g.fillRect(x0 + w - 1, y0, 1, PH);
    // reflet qui balaie la plaque
    const sweep = ((t / 18) % (w + 40)) - 20;
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (let yy = 0; yy < PH; yy++) { const xx = Math.round(sweep - yy * 0.35); if (xx >= 0 && xx < w - 2) g.fillRect(x0 + xx, y0 + yy, 2, 1); }
    if (glint) {
      for (const p of sparks) { const on = Math.sin(t / 300 + p.p) > 0.6; if (on) { g.fillStyle = '#fff'; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); g.fillStyle = 'rgba(229,228,226,.7)'; g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); } }
    }
  }
  frame();
  return { canvas, set(key, num = 0, sh = false) { glint = sh; load(key, num || 0); }, stop() { clearTimeout(timer); } };
}
