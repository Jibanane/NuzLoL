// Effets sonores (synthétisés, aucun fichier audio) et animations partagés par l'app et les overlays.

let ctx = null;
let muted = localStorage.getItem('nuzlol-mute') === '1';
export const isMuted = () => muted;
export function setMuted(v) { muted = v; localStorage.setItem('nuzlol-mute', v ? '1' : '0'); }

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
document.addEventListener('pointerdown', () => { try { ac(); } catch { /* pas d'audio */ } }, { once: true });

function tone(freq, start, dur, { type = 'square', vol = 0.12, slide = 0, a = 0.01 } = {}) {
  const c = ac(); const t = c.currentTime + start;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise(start, dur, vol = 0.15) {
  const c = ac(); const t = c.currentTime + start;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(); const g = c.createGain(); s.buffer = b; g.gain.value = vol;
  s.connect(g).connect(c.destination); s.start(t);
}
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // note MIDI -> Hz

export const sfx = {
  click() { if (!muted) tone(880, 0, 0.05, { vol: 0.05 }); },
  tick() { if (!muted) tone(1400, 0, 0.03, { type: 'triangle', vol: 0.06 }); },
  capture() { if (muted) return; [72, 76, 79, 84].forEach((n, i) => tone(N(n), i * 0.09, 0.25, { vol: 0.1 })); tone(N(88), 0.38, 0.5, { type: 'triangle', vol: 0.12 }); },
  shake() { if (muted) return; [0, 0.45, 0.9].forEach((t) => { tone(220, t, 0.12, { type: 'triangle', vol: 0.12, slide: 0.6 }); noise(t, 0.08, 0.05); }); },
  click3() { if (!muted) tone(N(91), 0, 0.08, { vol: 0.1 }); },
  death() { if (muted) return; tone(N(64), 0, 0.3, { type: 'sawtooth', vol: 0.09, slide: 0.5 }); tone(N(57), 0.28, 0.45, { type: 'sawtooth', vol: 0.09, slide: 0.4 }); noise(0, 0.4, 0.08); },
  levelUp() { if (muted) return; [[67, 0], [67, 0.1], [67, 0.2], [72, 0.32]].forEach(([n, t]) => tone(N(n), t, 0.14, { vol: 0.1 })); [72, 76, 79].forEach((n) => tone(N(n), 0.5, 0.7, { type: 'triangle', vol: 0.07 })); },
  evolution() { if (muted) return; for (let i = 0; i < 12; i++) tone(N(60 + i * 2), i * 0.07, 0.2, { type: 'triangle', vol: 0.08 }); [72, 76, 79, 84].forEach((n) => tone(N(n), 0.9, 1.1, { vol: 0.06 })); },
  event() { if (muted) return; tone(N(76), 0, 0.15, { vol: 0.1 }); tone(N(71), 0.16, 0.15, { vol: 0.1 }); tone(N(76), 0.32, 0.3, { vol: 0.1 }); },
  rocket() { if (muted) return; [64, 63, 64, 63, 64, 59, 62, 60, 57].forEach((n, i) => tone(N(n), i * 0.11, 0.12, { type: 'sawtooth', vol: 0.06 })); },
  badge() { if (muted) return; [60, 64, 67, 72, 67, 72, 76].forEach((n, i) => tone(N(n), i * 0.12, 0.3, { vol: 0.09 })); },
  item() { if (!muted) [84, 88].forEach((n, i) => tone(N(n), i * 0.07, 0.15, { type: 'triangle', vol: 0.1 })); },
  warn() { if (!muted) [0, 0.18].forEach((t) => tone(330, t, 0.14, { vol: 0.08 })); },
  win() { if (muted) return; [72, 74, 76, 79].forEach((n, i) => tone(N(n), i * 0.08, 0.2, { vol: 0.08 })); },
};

// Confettis / étincelles sur un canvas plein écran.
let canvas = null; let parts = []; let raf = null;
function loop() {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  parts = parts.filter((p) => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= 0.99; p.life -= 1; p.rot += p.vr;
    g.save(); g.globalAlpha = Math.min(1, p.life / 30); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color;
    if (p.star) { g.beginPath(); for (let i = 0; i < 5; i++) { g.lineTo(Math.cos((i * 4 * Math.PI) / 5) * p.size, Math.sin((i * 4 * Math.PI) / 5) * p.size); } g.fill(); }
    else g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    g.restore();
  }
  raf = parts.length ? requestAnimationFrame(loop) : null;
}
export function burst({ x = innerWidth / 2, y = innerHeight / 2, n = 120, colors = ['#f5c542', '#ef4444', '#60a5fa', '#34d399', '#a78bfa', '#fff'], star = false, speed = 9, grav = 0.18 } = {}) {
  if (!canvas) {
    canvas = document.createElement('canvas');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 200 });
    document.body.append(canvas);
    const fit = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    fit(); addEventListener('resize', fit);
  }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2; const v = Math.random() * speed + 2;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, grav, life: 70 + Math.random() * 50, size: 6 + Math.random() * 7, color: colors[Math.floor(Math.random() * colors.length)], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, star: star || Math.random() < 0.2 });
  }
  if (!raf) raf = requestAnimationFrame(loop);
}

export function shakeScreen(el = document.body) {
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 600);
}
