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

// Style console portable 8-bit : ondes « pulse » à rapport cyclique 12,5 / 25 / 50 %,
// canal « wave » triangulaire, bruit LFSR, et enveloppes de volume en paliers comme sur les vieilles consoles.
// Toutes les mélodies sont originales.
const waves = {};
function pulse(duty) {
  const c = ac();
  if (!waves[duty]) {
    const n = 64; const re = new Float32Array(n); const im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    waves[duty] = c.createPeriodicWave(re, im);
  }
  return waves[duty];
}
let master = null;
function out() {
  const c = ac();
  if (!master) {
    master = c.createGain(); master.gain.value = 0.9;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; // adoucit l'aigu
    master.connect(lp).connect(c.destination);
  }
  return master;
}
// note : n = note MIDI ; d = durée (s) ; duty 0.125/0.25/0.5 ou 'tri' ; env = vitesse de décroissance par palier
function note(n, start, d, { duty = 0.25, vol = 0.09, env = 0, sweep = 0, vib = 0 } = {}) {
  const c = ac(); const t = c.currentTime + start;
  const o = c.createOscillator(); const g = c.createGain();
  if (duty === 'tri') o.type = 'triangle'; else o.setPeriodicWave(pulse(duty));
  const f = N(n);
  o.frequency.setValueAtTime(f, t);
  if (sweep) o.frequency.exponentialRampToValueAtTime(Math.max(40, f * sweep), t + d);
  if (vib) { const l = c.createOscillator(); const lg = c.createGain(); l.frequency.value = 6; lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.05); }
  // enveloppe en paliers (16 niveaux)
  g.gain.setValueAtTime(vol, t);
  if (env) { const steps = Math.min(15, Math.floor(d / env)); for (let i = 1; i <= steps; i++) g.gain.setValueAtTime(vol * (1 - i / 16), t + i * env); }
  g.gain.setValueAtTime(vol * 0.6, t + d * 0.92); g.gain.linearRampToValueAtTime(0, t + d);
  o.connect(g).connect(out()); o.start(t); o.stop(t + d + 0.02);
}
let noiseBuf = null;
function lfsr(start, dur, { vol = 0.08, short = false, env = 0.02 } = {}) {
  const c = ac(); const t = c.currentTime + start;
  if (!noiseBuf || noiseBuf.short !== short) {
    const len = c.sampleRate; const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
    let r = 0x7fff; let v = 1; const step = Math.max(1, Math.floor(c.sampleRate / 16000));
    for (let i = 0; i < len; i++) { if (i % step === 0) { const bit = (r ^ (r >> 1)) & 1; r = (r >> 1) | (bit << 14); if (short) r = (r & ~0x40) | (bit << 6); v = r & 1 ? 1 : -1; } d[i] = v; }
    noiseBuf = b; noiseBuf.short = short;
  }
  const s = c.createBufferSource(); const g = c.createGain(); s.buffer = noiseBuf; s.loop = true;
  g.gain.setValueAtTime(vol, t); const steps = Math.min(15, Math.floor(dur / env)); for (let i = 1; i <= steps; i++) g.gain.setValueAtTime(vol * (1 - i / 16), t + i * env);
  g.gain.setValueAtTime(0, t + dur);
  s.connect(g).connect(out()); s.start(t); s.stop(t + dur + 0.02);
}
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // note MIDI -> Hz
// joue une suite [note, durée] (note null = silence) à partir de start
function seq(list, start = 0, opts = {}) { let t = start; for (const [n, d, o] of list) { if (n != null) note(n, t, d * 0.95, { ...opts, ...o }); t += d; } return t; }
const play = (fn) => () => { if (!muted) try { fn(); } catch { /* audio indisponible */ } };

export const sfx = {
  // curseur de menu : petit « tic » aigu
  click: play(() => note(84, 0, 0.035, { duty: 0.5, vol: 0.05 })),
  tick: play(() => note(91, 0, 0.025, { duty: 0.125, vol: 0.05 })),
  // lancer de ball, puis trois secousses
  shake: play(() => {
    note(88, 0, 0.25, { duty: 0.5, vol: 0.06, sweep: 0.25 });
    [0.45, 0.95, 1.45].forEach((t) => { lfsr(t, 0.09, { vol: 0.07, short: true }); note(52, t, 0.08, { duty: 0.5, vol: 0.08, sweep: 0.7 }); });
  }),
  click3: play(() => { lfsr(0, 0.05, { vol: 0.09, short: true }); note(96, 0.02, 0.06, { duty: 0.125, vol: 0.07 }); }),
  // capture réussie : petite fanfare en deux voix
  capture: play(() => {
    const t = seq([[72, 0.1], [76, 0.1], [79, 0.1], [84, 0.2], [null, 0.05], [83, 0.1], [84, 0.38]], 0, { duty: 0.25, vol: 0.08, env: 0.03 });
    seq([[60, 0.3], [67, 0.25], [64, 0.13], [67, 0.45]], 0, { duty: 'tri', vol: 0.13 });
    note(88, t - 0.3, 0.35, { duty: 0.125, vol: 0.04, vib: 0.01 });
  }),
  // champion K.O. : chute de fréquence + bruit
  death: play(() => {
    note(76, 0, 0.6, { duty: 0.5, vol: 0.08, sweep: 0.2, env: 0.04 });
    note(64, 0.05, 0.6, { duty: 0.125, vol: 0.05, sweep: 0.25 });
    lfsr(0.5, 0.35, { vol: 0.05, env: 0.025 });
  }),
  // montée de niveau : arpège majeur sautillant
  levelUp: play(() => {
    seq([[67, 0.08], [71, 0.08], [74, 0.08], [79, 0.16], [null, 0.04], [74, 0.08], [79, 0.4]], 0, { duty: 0.25, vol: 0.08, env: 0.03 });
    seq([[55, 0.24], [59, 0.2], [62, 0.48]], 0, { duty: 'tri', vol: 0.12 });
  }),
  // évolution : trille qui monte, puis accord
  evolution: play(() => {
    for (let i = 0; i < 16; i++) note(60 + (i % 2 ? 4 : 0) + Math.floor(i / 2) * 2, i * 0.06, 0.06, { duty: 0.125, vol: 0.06 });
    seq([[72, 0.15], [76, 0.15], [79, 0.15], [84, 0.6, { vib: 0.012 }]], 1.0, { duty: 0.25, vol: 0.08, env: 0.04 });
    seq([[48, 0.45], [60, 0.6]], 1.0, { duty: 'tri', vol: 0.13 });
  }),
  // événement : « ! » au-dessus de la tête
  event: play(() => { note(88, 0, 0.06, { duty: 0.5, vol: 0.06 }); note(93, 0.07, 0.12, { duty: 0.5, vol: 0.06 }); }),
  // la Team Rocket : riff mineur menaçant
  rocket: play(() => {
    seq([[57, 0.12], [57, 0.12], [60, 0.12], [63, 0.24], [62, 0.12], [60, 0.12], [56, 0.36]], 0, { duty: 0.5, vol: 0.06, env: 0.03 });
    seq([[45, 0.48], [44, 0.24], [41, 0.48]], 0, { duty: 'tri', vol: 0.13 });
    [0, 0.24, 0.48, 0.72].forEach((t) => lfsr(t, 0.05, { vol: 0.05, short: true }));
  }),
  // nouveau badge : fanfare
  badge: play(() => {
    seq([[67, 0.12], [67, 0.06], [67, 0.06], [72, 0.24], [76, 0.12], [74, 0.12], [72, 0.12], [79, 0.5]], 0, { duty: 0.25, vol: 0.08, env: 0.04 });
    seq([[48, 0.24], [55, 0.24], [52, 0.24], [55, 0.24], [60, 0.5]], 0, { duty: 'tri', vol: 0.13 });
    [0, 0.24, 0.48, 0.72].forEach((t) => lfsr(t, 0.04, { vol: 0.04, short: true }));
  }),
  // objet obtenu
  item: play(() => { seq([[79, 0.08], [84, 0.08], [88, 0.2]], 0, { duty: 0.25, vol: 0.07, env: 0.03 }); note(60, 0, 0.36, { duty: 'tri', vol: 0.1 }); }),
  // avertissement : double buzz grave
  warn: play(() => { note(48, 0, 0.09, { duty: 0.5, vol: 0.07 }); note(48, 0.13, 0.12, { duty: 0.5, vol: 0.07 }); }),
  win: play(() => seq([[72, 0.07], [76, 0.07], [79, 0.07], [84, 0.25]], 0, { duty: 0.25, vol: 0.07, env: 0.03 })),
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
