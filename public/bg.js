// Fond animé : paysage de route au crépuscule, en couches avec parallaxe.
// Ciel qui change doucement, étoiles, nuages, montagnes enneigées, hautes herbes qui ondulent,
// lucioles et silhouettes de balls qui flottent. Volontairement sombre pour garder l'interface lisible.
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const cv = document.createElement('canvas');
cv.id = 'bgscene';
cv.setAttribute('aria-hidden', 'true');
document.body.prepend(cv);
const g = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, t0 = performance.now(), last = 0, raf = 0;
let mx = 0, my = 0, tmx = 0, tmy = 0;

// données générées une fois (graine fixe pour un décor stable)
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const stars = Array.from({ length: 140 }, () => ({ x: rnd(), y: rnd() * 0.55, r: rnd() * 1.4 + 0.3, p: rnd() * 6.28, s: rnd() * 1.5 + 0.5 }));
const clouds = Array.from({ length: 7 }, (_, i) => ({ x: rnd(), y: 0.08 + rnd() * 0.3, w: 160 + rnd() * 220, sp: 4 + rnd() * 6, a: 0.05 + rnd() * 0.06, i }));
const flies = Array.from({ length: 34 }, () => ({ x: rnd(), y: 0.55 + rnd() * 0.45, p: rnd() * 6.28, sp: 0.3 + rnd() * 0.7, c: rnd() < 0.5 ? '255,214,102' : '134,239,172' }));
const balls = Array.from({ length: 5 }, (_, i) => ({ x: 0.1 + i * 0.2 + rnd() * 0.1, y: 0.2 + rnd() * 0.5, r: 14 + rnd() * 22, sp: 0.5 + rnd(), p: rnd() * 6.28, rot: rnd() * 6.28 }));
function ridge(n, base, amp, rough) {
  const pts = []; let y = 0;
  for (let i = 0; i <= n; i++) { y += (rnd() - 0.5) * rough; y *= 0.85; pts.push(base - Math.abs(Math.sin(i * 0.9 + rnd())) * amp + y * amp * 0.4); }
  return pts;
}
const layers = [
  { pts: ridge(14, 0.62, 0.30, 1.2), col: ['#26305e', '#161d3d'], snow: true, par: 6 },
  { pts: ridge(18, 0.70, 0.20, 1.6), col: ['#1b2550', '#121834'], snow: true, par: 12 },
  { pts: ridge(26, 0.80, 0.12, 2.0), col: ['#132040', '#0c1328'], snow: false, par: 20 },
];
const grass = Array.from({ length: 220 }, () => ({ x: rnd(), h: 18 + rnd() * 46, w: 3 + rnd() * 4, p: rnd() * 6.28, d: rnd() }));

function fit() {
  DPR = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  draw(performance.now());
}

function sky(t) {
  // cycle lent crépuscule -> nuit -> aube (4 min)
  const k = (Math.sin(t / 38000) + 1) / 2;
  const top = mix([12, 16, 40], [30, 22, 70], k);
  const mid = mix([28, 34, 84], [92, 44, 96], k);
  const low = mix([52, 40, 92], [214, 104, 92], k * 0.75);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, rgb(top)); gr.addColorStop(0.45, rgb(mid)); gr.addColorStop(0.72, rgb(low)); gr.addColorStop(1, '#0b1020');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return k;
}
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

function drawBall(x, y, r, rot, a) {
  g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a;
  g.lineWidth = Math.max(2, r * 0.12); g.strokeStyle = 'rgba(255,255,255,.55)';
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r * 0.32, 0); g.moveTo(r * 0.32, 0); g.lineTo(r, 0); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.3, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(239,68,68,.35)'; g.beginPath(); g.arc(0, 0, r - g.lineWidth / 2, Math.PI, 0); g.lineTo(r * 0.3, 0); g.arc(0, 0, r * 0.3, 0, Math.PI, true); g.closePath(); g.fill();
  g.restore();
}

function draw(now) {
  const t = now - t0;
  mx += (tmx - mx) * 0.05; my += (tmy - my) * 0.05;
  const k = sky(t);
  // étoiles (plus visibles la nuit)
  for (const s of stars) {
    const a = (0.35 + 0.65 * Math.abs(Math.sin(t / 1000 * s.s + s.p))) * (1 - k * 0.7);
    g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    g.fillRect(s.x * W - mx * 2, s.y * H - my * 2, s.r, s.r);
  }
  // lune
  const moonX = W * 0.82 - mx * 3, moonY = H * 0.16 - my * 3;
  const halo = g.createRadialGradient(moonX, moonY, 10, moonX, moonY, 160);
  halo.addColorStop(0, 'rgba(255,240,200,.35)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = halo; g.fillRect(moonX - 160, moonY - 160, 320, 320);
  g.fillStyle = 'rgba(255,244,214,.9)'; g.beginPath(); g.arc(moonX, moonY, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.arc(moonX - 10, moonY - 6, 7, 0, 6.3); g.arc(moonX + 12, moonY + 10, 5, 0, 6.3); g.fill();
  // nuages
  for (const c of clouds) {
    const x = ((c.x * (W + c.w * 2) + t / 1000 * c.sp) % (W + c.w * 2)) - c.w - mx * 4;
    const y = c.y * H - my * 3;
    g.fillStyle = `rgba(220,225,255,${c.a})`;
    g.beginPath(); g.ellipse(x, y, c.w * 0.5, c.w * 0.12, 0, 0, 6.3); g.ellipse(x + c.w * 0.2, y - c.w * 0.07, c.w * 0.25, c.w * 0.1, 0, 0, 6.3); g.ellipse(x - c.w * 0.18, y - c.w * 0.04, c.w * 0.2, c.w * 0.08, 0, 0, 6.3); g.fill();
  }
  // balls flottantes (silhouettes)
  for (const b of balls) {
    const y = b.y * H + Math.sin(t / 1000 * b.sp + b.p) * 18 - my * 6;
    drawBall(b.x * W - mx * 6, y, b.r, b.rot + Math.sin(t / 2400 + b.p) * 0.3, 0.12);
  }
  // montagnes
  for (const L of layers) {
    const n = L.pts.length - 1; const off = -mx * L.par; const yo = -my * L.par * 0.4;
    const gr = g.createLinearGradient(0, H * 0.3, 0, H); gr.addColorStop(0, L.col[0]); gr.addColorStop(1, L.col[1]);
    g.fillStyle = gr; g.beginPath(); g.moveTo(-60 + off, H);
    for (let i = 0; i <= n; i++) g.lineTo(-60 + off + (i / n) * (W + 120), L.pts[i] * H + yo);
    g.lineTo(W + 60 + off, H); g.closePath(); g.fill();
    if (L.snow) {
      g.fillStyle = 'rgba(230,236,255,.22)';
      for (let i = 1; i < n; i++) {
        const y = L.pts[i] * H + yo;
        if (y < L.pts[i - 1] * H + yo && y < L.pts[i + 1] * H + yo) {
          const x = -60 + off + (i / n) * (W + 120); const dx = (W + 120) / n;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx * 0.22, y + 26); g.lineTo(x - dx * 0.08, y + 20); g.lineTo(x, y + 28); g.lineTo(x + dx * 0.1, y + 19); g.lineTo(x + dx * 0.22, y + 26); g.closePath(); g.fill();
        }
      }
    }
  }
  // brume
  const fog = g.createLinearGradient(0, H * 0.7, 0, H);
  fog.addColorStop(0, 'rgba(11,16,32,0)'); fog.addColorStop(1, 'rgba(11,16,32,.85)');
  g.fillStyle = fog; g.fillRect(0, H * 0.7, W, H * 0.3);
  // lucioles
  for (const f of flies) {
    const x = (f.x * W + Math.sin(t / 1000 * f.sp + f.p) * 40) - mx * 14;
    const y = f.y * H + Math.cos(t / 1300 * f.sp + f.p) * 24 - my * 8;
    const a = 0.25 + 0.75 * Math.max(0, Math.sin(t / 700 * f.sp + f.p * 2));
    const r = g.createRadialGradient(x, y, 0, x, y, 9); r.addColorStop(0, `rgba(${f.c},${(a * 0.9).toFixed(3)})`); r.addColorStop(1, `rgba(${f.c},0)`);
    g.fillStyle = r; g.fillRect(x - 9, y - 9, 18, 18);
  }
  // hautes herbes au premier plan
  const wind = Math.sin(t / 1800) * 0.5 + 0.5;
  for (const b of grass) {
    const x = b.x * (W + 40) - 20 - mx * 24; const base = H + 4;
    const sway = Math.sin(t / 900 + b.p + b.x * 6) * (6 + wind * 8);
    g.fillStyle = b.d < 0.5 ? '#0f2a22' : '#133528';
    g.beginPath(); g.moveTo(x - b.w, base); g.quadraticCurveTo(x + sway * 0.4, base - b.h * 0.6, x + sway, base - b.h); g.quadraticCurveTo(x + sway * 0.4 + 1, base - b.h * 0.5, x + b.w, base); g.fill();
  }
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - last < (document.body.classList.contains('lol-live') ? 500 : 33)) return; // ~30 i/s suffisent pour un fond
  last = now; draw(now);
}
function start() { cancelAnimationFrame(raf); if (reduce.matches || document.hidden) { draw(performance.now()); return; } raf = requestAnimationFrame(loop); }

addEventListener('resize', fit);
addEventListener('pointermove', (e) => { tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2; }, { passive: true });
document.addEventListener('visibilitychange', start);
reduce.addEventListener?.('change', start);
fit(); start();
