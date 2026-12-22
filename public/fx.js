// Effets sonores (synthétisés, aucun fichier audio) et animations partagés par l'app et les overlays.

import { ac, bus, noiseBuffer, midi as N } from '/audio.js';

let muted = localStorage.getItem('nuzlol-mute') === '1';
export const isMuted = () => muted;
export function setMuted(v) { muted = v; localStorage.setItem('nuzlol-mute', v ? '1' : '0'); dispatchEvent(new CustomEvent('nuzlol-mute', { detail: v })); }
document.addEventListener('pointerdown', () => { try { ac(); } catch { /* pas d'audio */ } }, { once: true });

// Sons « modernes » : cloches FM, plucks filtrés, nappes, souffles. Tout passe par une réverb douce.
const now = () => ac().currentTime;
function env(g, t, a, peak, d, sustain = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
}
// cloche / clochette : synthèse FM
function bell(n, start, { dur = 1.2, vol = 0.12, ratio = 3.5, index = 2.2, pan = 0 } = {}) {
  const c = ac(); const t = now() + start; const f = N(n);
  const car = c.createOscillator(); const mod = c.createOscillator(); const mg = c.createGain(); const g = c.createGain();
  car.frequency.value = f; mod.frequency.value = f * ratio;
  mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.6);
  mod.connect(mg).connect(car.frequency);
  env(g, t, 0.006, vol, dur);
  const p = c.createStereoPanner(); p.pan.value = pan;
  car.connect(g).connect(p).connect(bus(OUT));
  car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
}
// pluck : triangle + scie à travers un filtre qui se referme
function pluck(n, start, { dur = 0.35, vol = 0.1, bright = 3800, type = 'triangle', pan = 0 } = {}) {
  const c = ac(); const t = now() + start;
  const o = c.createOscillator(); const o2 = c.createOscillator(); const f = c.createBiquadFilter(); const g = c.createGain();
  o.type = type; o2.type = 'sawtooth'; o.frequency.value = N(n); o2.frequency.value = N(n) * 1.003;
  const g2 = c.createGain(); g2.gain.value = 0.25;
  f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(bright, t); f.frequency.exponentialRampToValueAtTime(300, t + dur);
  env(g, t, 0.004, vol, dur);
  const p = c.createStereoPanner(); p.pan.value = pan;
  o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(p).connect(bus(OUT));
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}
// nappe : scies désaccordées, attaque lente
function pad(notes, start, { dur = 1.6, vol = 0.05, cutoff = 1800, attack = 0.25 } = {}) {
  const c = ac(); const t = now() + start;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff * 0.4, t); f.frequency.linearRampToValueAtTime(cutoff, t + attack + 0.3);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(bus(OUT));
  for (const n of notes) for (const d of [-6, 6]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = N(n); o.detune.value = d;
    o.connect(f); o.start(t); o.stop(t + dur + 0.05);
  }
}
// souffle : bruit filtré qui balaie
function whoosh(start, { dur = 0.5, from = 400, to = 4000, vol = 0.08, q = 1.2 } = {}) {
  const c = ac(); const t = now() + start;
  const s = c.createBufferSource(); s.buffer = noiseBuffer(); s.loop = true;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus(OUT)); s.start(t); s.stop(t + dur + 0.05);
}
// coup sourd
function thump(start, { vol = 0.25, from = 140, to = 45, dur = 0.22 } = {}) {
  const c = ac(); const t = now() + start;
  const o = c.createOscillator(); const g = c.createGain();
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, 0.003, vol, dur); o.connect(g).connect(bus(OUT)); o.start(t); o.stop(t + dur + 0.05);
}
function sparkle(start, base = 84, n = 7, step = 0.045) {
  const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  for (let i = 0; i < n; i++) bell(base + sc[Math.floor(Math.random() * sc.length)], start + i * step, { dur: 0.6, vol: 0.035, ratio: 4.1, index: 1.2, pan: Math.random() * 1.4 - 0.7 });
}
let OUT = 'sfx';
// play(fn, 'cine') : le son passe par le volume « Cinématiques » au lieu de « Interface »
const play = (fn, b = 'sfx') => () => { if (muted) return; OUT = b; try { fn(); } catch { /* audio indisponible */ } finally { OUT = 'sfx'; } };

export const sfx = {
  click: play(() => pluck(79, 0, { dur: 0.12, vol: 0.05, bright: 2500 })),
  // ouverture d'une fiche : souffle qui monte + accord de cloches
  open: play(() => { whoosh(0, { dur: 0.28, from: 500, to: 5000, vol: 0.05, q: 0.8 }); [76, 83, 88].forEach((n, i) => bell(n, 0.05 + i * 0.035, { dur: 0.7, vol: 0.05, index: 1.4, pan: (i - 1) * 0.4 })); }),
  // fermeture : souffle qui redescend + petite note grave
  close: play(() => { whoosh(0, { dur: 0.22, from: 4000, to: 400, vol: 0.04, q: 0.8 }); pluck(64, 0.04, { dur: 0.2, vol: 0.06, bright: 1600 }); bell(71, 0.06, { dur: 0.4, vol: 0.03, index: 1 }); }),
  tick: play(() => bell(96, 0, { dur: 0.08, vol: 0.03, ratio: 2, index: 0.6 })),
  // « vwip » : glissando doux et rond vers le haut, puis petite bulle (bulle d'info)
  vwip: play(() => {
    const c = ac(); const t = now();
    const o = c.createOscillator(); const g = c.createGain(); const f = c.createBiquadFilter();
    o.type = 'sine'; o.frequency.setValueAtTime(N(67), t); o.frequency.exponentialRampToValueAtTime(N(86), t + 0.09);
    f.type = 'lowpass'; f.frequency.value = 3200;
    env(g, t, 0.01, 0.06, 0.16); o.connect(f).connect(g).connect(bus(OUT)); o.start(t); o.stop(t + 0.22);
    whoosh(0, { dur: 0.12, from: 1200, to: 6000, vol: 0.018, q: 0.7 });
    bell(91, 0.07, { dur: 0.25, vol: 0.025, ratio: 2, index: 0.5 });
  }),
  // roulette de skins : petit clic sec
  slot: play(() => pluck(88, 0, { dur: 0.05, vol: 0.035, bright: 5000 })),
  shake: play(() => {
    whoosh(0, { dur: 0.35, from: 600, to: 3000, vol: 0.06 });
    [0.45, 0.95, 1.45].forEach((t, i) => { thump(t, { vol: 0.18 }); pluck(55 + i, t, { dur: 0.1, vol: 0.05, bright: 1200 }); });
  }, 'cine'),
  click3: play(() => { thump(0, { vol: 0.15, from: 200 }); bell(91, 0.02, { dur: 0.5, vol: 0.06 }); }),
  capture: play(() => {
    [72, 76, 79, 84].forEach((n, i) => bell(n, i * 0.08, { dur: 1.4, vol: 0.09, pan: (i - 1.5) * 0.3 }));
    pad([60, 64, 67, 71, 74], 0.05, { dur: 2.2, vol: 0.035, cutoff: 2600 });
    pluck(48, 0, { dur: 0.8, vol: 0.12, bright: 900 });
    sparkle(0.35, 86, 9);
  }, 'cine'),
  // capture shiny : remix plus spectaculaire du son de capture (montée, accord plus large, pluie d'étincelles)
  shinyCapture: play(() => {
    whoosh(0, { dur: 0.6, from: 300, to: 9000, vol: 0.07, q: 0.6 });
    [72, 76, 79, 84, 88, 91].forEach((n, i) => bell(n, 0.15 + i * 0.06, { dur: 1.8, vol: 0.08, ratio: 3.01, index: 2.6, pan: (i - 2.5) * 0.28 }));
    pad([60, 64, 67, 71, 74, 79], 0.1, { dur: 3.2, vol: 0.045, cutoff: 4200, attack: 0.35 });
    pluck(36, 0.12, { dur: 1.2, vol: 0.14, bright: 700 });
    sparkle(0.5, 88, 14, 0.04); sparkle(1.1, 93, 10, 0.05);
  }, 'cine'),
  // suspense avant un shiny : la ball tremble, un souffle monte
  suspense: play(() => { whoosh(0, { dur: 1.3, from: 200, to: 2400, vol: 0.05, q: 2.5 }); [0, 0.32, 0.6, 0.84, 1.04, 1.2].forEach((t, i) => pluck(60 + i * 2, t, { dur: 0.09, vol: 0.05, bright: 2000 })); }, 'cine'),
  // « shling » d'étoile
  shling: play(() => { whoosh(0, { dur: 0.14, from: 6000, to: 16000, vol: 0.03, q: 4 }); bell(103, 0, { dur: 0.8, vol: 0.05, ratio: 5.2, index: 1.6 }); bell(108, 0.05, { dur: 0.7, vol: 0.04, ratio: 4.1, index: 1.2, pan: 0.3 }); [112, 115, 110, 117].forEach((n, i) => bell(n, 0.1 + i * 0.045, { dur: 0.35, vol: 0.022, ratio: 6.3, index: 0.8, pan: i % 2 ? -0.4 : 0.4 })); }),
  // envoi au PC : petit bip qui descend et se range
  pcSend: play(() => { [84, 79, 76, 72].forEach((n, i) => pluck(n, i * 0.06, { dur: 0.12, vol: 0.06, bright: 4000, type: 'square' })); whoosh(0.05, { dur: 0.35, from: 5000, to: 600, vol: 0.04 }); bell(91, 0.32, { dur: 0.5, vol: 0.04, ratio: 2, index: 0.7 }); }),
  // danger (reset) : de plus en plus grave et tendu selon l'étape
  // dégonflage + « ouf » : l'air sort, puis deux notes qui se posent et un petit carillon rassurant
  phew: play(() => {
    whoosh(0, { dur: 0.55, from: 2600, to: 180, vol: 0.06, q: 2.2 });
    [76, 72, 69, 64].forEach((n, i) => pluck(n, 0.04 + i * 0.07, { dur: 0.14, vol: 0.05, bright: 1500 - i * 250 }));
    pad([60, 64, 67], 0.36, { dur: 0.9, vol: 0.035, cutoff: 1400, attack: 0.08 });
    bell(84, 0.42, { dur: 0.7, vol: 0.035, ratio: 2, index: 0.6 });
  }),
  // retrait du favori : l'étoile s'éteint (notes qui redescendent, souffle qui se referme)
  unstar: play(() => { whoosh(0, { dur: 0.25, from: 9000, to: 1500, vol: 0.025, q: 3 }); [100, 96, 91].forEach((n, i) => bell(n, i * 0.06, { dur: 0.35, vol: 0.03, ratio: 3.1, index: 0.7, pan: (1 - i) * 0.3 })); pluck(67, 0.2, { dur: 0.18, vol: 0.04, bright: 1200 }); }),
  // survol des boutons et onglets : petit « tic » feutré et aigu
  hover: play(() => { pluck(91, 0, { dur: 0.05, vol: 0.022, bright: 6000 }); bell(103, 0.005, { dur: 0.12, vol: 0.012, ratio: 3, index: 0.5 }); }),
  // ouverture du mode Casu
  casu: play(() => { whoosh(0, { dur: 0.35, from: 400, to: 4000, vol: 0.05 }); [72, 76, 79, 83, 88].forEach((n, i) => pluck(n, 0.05 + i * 0.05, { dur: 0.25, vol: 0.05, bright: 3500 })); bell(95, 0.32, { dur: 0.8, vol: 0.04, ratio: 2, index: 0.8 }); }),
  danger: (step = 1) => { if (muted) return; try {
    const base = 64 - step * 3;
    pad([base, base + 1, base + 6], 0, { dur: 0.9 + step * 0.2, vol: 0.03 + step * 0.006, cutoff: 800 + step * 300, attack: 0.04 });
    [0, 0.14].forEach((t) => pluck(base + 12, t, { dur: 0.18, vol: 0.06, bright: 1800, type: 'sawtooth' }));
    if (step >= 4) { thump(0.05, { vol: 0.3, from: 120, to: 30, dur: 0.5 }); whoosh(0, { dur: 0.8, from: 3000, to: 200, vol: 0.06 }); }
  } catch { /* audio */ } },
  death: play(() => {
    pad([57, 60, 64], 0, { dur: 2.0, vol: 0.04, cutoff: 900, attack: 0.05 });
    [69, 67, 64, 57].forEach((n, i) => bell(n, i * 0.22, { dur: 1.2, vol: 0.06, ratio: 1.41, index: 1.5 }));
    whoosh(0, { dur: 1.2, from: 3000, to: 200, vol: 0.05 });
    thump(0, { vol: 0.2, from: 90, to: 35, dur: 0.6 });
  }, 'cine'),
  levelUp: play(() => {
    [67, 71, 74, 79, 83].forEach((n, i) => pluck(n, i * 0.065, { dur: 0.4, vol: 0.08, bright: 4500, pan: (i - 2) * 0.25 }));
    bell(86, 0.33, { dur: 1.4, vol: 0.08 });
    pad([55, 59, 62, 66], 0.3, { dur: 1.6, vol: 0.03, cutoff: 3000 });
    sparkle(0.4, 88, 6);
  }, 'cine'),
  evolution: play(() => {
    whoosh(0, { dur: 2.0, from: 200, to: 6000, vol: 0.07, q: 3 });
    for (let i = 0; i < 12; i++) bell(60 + i * 2, i * 0.13, { dur: 0.6, vol: 0.04, pan: Math.sin(i) * 0.6 });
    pad([60, 67, 72, 76, 79], 1.6, { dur: 2.6, vol: 0.045, cutoff: 3200, attack: 0.08 });
    [72, 79, 84, 88].forEach((n, i) => bell(n, 1.6 + i * 0.05, { dur: 2.0, vol: 0.07 }));
    sparkle(1.7, 90, 10);
  }, 'cine'),
  event: play(() => { bell(81, 0, { dur: 0.7, vol: 0.08 }); bell(88, 0.12, { dur: 0.9, vol: 0.08 }); }, 'cine'),
  rocket: play(() => {
    whoosh(0, { dur: 0.6, from: 300, to: 2500, vol: 0.08 });
    [[45, 0], [45, 0.25], [48, 0.5], [44, 0.75]].forEach(([n, t]) => pluck(n, t, { dur: 0.35, vol: 0.12, bright: 1400, type: 'sawtooth' }));
    pad([57, 60, 63], 0, { dur: 1.4, vol: 0.03, cutoff: 1200 });
    bell(75, 0.75, { dur: 1.2, vol: 0.05, ratio: 1.41, index: 3 });
  }, 'cine'),
  // Brume noire : souffle grave qui enfle, nappe sombre
  mist: play(() => {
    whoosh(0, { dur: 2.6, from: 120, to: 900, vol: 0.12, q: 0.5 });
    pad([38, 45, 50, 53], 0, { dur: 3.4, vol: 0.05, cutoff: 700, attack: 1 });
    [74, 69, 65].forEach((n, i) => bell(n, 0.8 + i * 0.5, { dur: 2, vol: 0.035, ratio: 1.41, index: 2, pan: (i - 1) * 0.5 }));
  }, 'cine'),
  // arrivée d'un World Boss : la même entrée sombre pour tous, avec une signature propre à chacun
  world: (type) => play(() => {
    whoosh(0, { dur: 2.2, from: 140, to: type === 'ice' ? 5200 : 1400, vol: 0.09, q: 0.6 });
    const root = { ice: 45, masks: 48, death: 36, market: 43, list: 38, scythe: 37, sun: 45, time: 48, conquest: 36 }[type] ?? 40;
    pad(({ sun: [0, 7, 12, 19], masks: [0, 7, 14, 15], time: [0, 6, 12, 18] }[type] || [0, 7, 12, 15]).map((n) => root + n), 0, { dur: 3.2, vol: 0.045, cutoff: type === 'sun' || type === 'ice' ? 1800 : 800, attack: 0.8 });
    ({
      ice: () => [96, 91, 87, 84].forEach((n, i) => bell(n, 0.5 + i * 0.16, { dur: 1.8, vol: 0.035, ratio: 2.76, index: 1.2, pan: (i - 1.5) * 0.4 })),
      masks: () => [72, 75, 79, 74, 77, 82].forEach((n, i) => bell(n, 0.5 + i * 0.2, { dur: 1.1, vol: 0.045, ratio: 3, index: 0.8, pan: i % 2 ? 0.5 : -0.5 })),
      death: () => { [0.4, 1.2, 2].forEach((t) => thump(t, { vol: 0.3, from: 90, to: 26, dur: 0.8 })); bell(48, 0.4, { dur: 3, vol: 0.06, ratio: 1.41, index: 3 }); },
      market: () => { [55, 58, 62, 58, 55].forEach((n, i) => pluck(n, 0.4 + i * 0.22, { dur: 0.3, vol: 0.09, bright: 900 })); bell(79, 1.7, { dur: 1.6, vol: 0.05 }); },
      list: () => { [0.4, 0.95].forEach((t) => pluck(38, t, { dur: 0.5, vol: 0.12, bright: 700, type: 'sawtooth' })); whoosh(1.4, { dur: 0.5, from: 5000, to: 300, vol: 0.09, q: 1.4 }); thump(1.85, { vol: 0.3, from: 160, to: 30, dur: 0.5 }); },
      scythe: () => { whoosh(0.6, { dur: 0.45, from: 700, to: 7000, vol: 0.1, q: 2.5 }); [61, 60, 54].forEach((n, i) => bell(n, 1 + i * 0.22, { dur: 1.8, vol: 0.055, ratio: 1.41, index: 3.2 })); },
      sun: () => [57, 64, 69, 73, 76].forEach((n, i) => bell(n, 0.4 + i * 0.18, { dur: 2.4, vol: 0.05, ratio: 2, index: 1.1 })),
      time: () => { for (let i = 0; i < 7; i++) pluck(i % 2 ? 84 : 79, 0.3 + i * (0.42 - i * 0.03), { dur: 0.06, vol: 0.07, bright: 3200 }); bell(72, 2.2, { dur: 2.4, vol: 0.06, ratio: 1.41, index: 1.6 }); },
      conquest: () => { [0.3, 0.55, 0.8, 1.3, 1.55, 1.8].forEach((t) => thump(t, { vol: 0.28, from: 130, to: 40, dur: 0.35 })); [48, 55, 60].forEach((n, i) => pluck(n, 0.8 + i * 0.5, { dur: 0.6, vol: 0.09, bright: 1100, type: 'sawtooth' })); },
    }[type] || (() => {}))();
  }, 'cine')(),
  // sons de l'interface d'un event : page, hover, close, pick, ask, good, bad. Chaque boss a sa matière.
  we: (type, kind) => (WE_SFX[type]?.[kind] || (() => sfx[{ page: 'mistPage', hover: 'mistHover', close: 'mistClose', pick: 'click', ask: 'mistPage', good: 'levelUp', bad: 'corrupt' }[kind]]()))(),
  // jauge de brume : le souffle, l'accord et le cœur deviennent plus graves, plus denses et plus pressants à chaque cran
  gauge: (level = 1) => play(() => {
    const L = Math.max(1, Math.min(5, level)); const dur = 1.5; const beats = 2 + L;
    whoosh(0, { dur, from: 90, to: 500 + L * 420, vol: 0.05 + L * 0.018, q: 0.7 });
    pad([38, 45, 46, 51, 52].slice(0, 1 + L).map((n) => n - (L > 3 ? 2 : 0)), 0, { dur: dur + 0.9, vol: 0.026 + L * 0.007, cutoff: 450 + L * 260, attack: 0.9 });
    for (let i = 0; i < beats; i++) thump(dur * (1 - Math.pow(1 - i / beats, 1.5)), { vol: 0.1 + L * 0.03, from: 95, to: 32, dur: 0.3 });
    thump(dur, { vol: 0.2 + L * 0.04, from: 130, to: 26, dur: 0.8 });
    bell(57 - L * 2, dur, { dur: 2.2, vol: 0.04 + L * 0.008, ratio: 1.41, index: 2 + L * 0.5 });
  }, 'cine')(),
  // survol d'un champion corrompu : une voix qui remonte des profondeurs, un glas étouffé
  whisper: play(() => {
    whoosh(0, { dur: 0.55, from: 1800, to: 160, vol: 0.06, q: 2.4 }); whoosh(0.18, { dur: 0.7, from: 2600, to: 700, vol: 0.022, q: 7 });
    pad([38, 44, 45], 0, { dur: 1.8, vol: 0.032, cutoff: 520, attack: 0.3 });
    bell(50, 0.1, { dur: 2, vol: 0.05, ratio: 1.41, index: 3 }); bell(49, 0.42, { dur: 1.6, vol: 0.03, ratio: 1.41, index: 2.4 });
    thump(0.1, { vol: 0.16, from: 80, to: 30, dur: 0.5 });
  }),
  // fragment d'Isolde : la même brume, mais une note claire la traverse
  isolde: play(() => { whoosh(0, { dur: 0.5, from: 500, to: 3200, vol: 0.03, q: 2 }); [69, 76, 81].forEach((n, i) => bell(n, i * 0.09, { dur: 1.5, vol: 0.035, ratio: 2.01, index: 0.9, pan: (i - 1) * 0.4 })); }),
  // tutoriel du World Event : page qui se dissipe, survol, fermeture
  mistPage: play(() => { whoosh(0, { dur: 0.75, from: 260, to: 1700, vol: 0.06, q: 0.7 }); pad([50, 57, 62], 0, { dur: 1.5, vol: 0.02, cutoff: 800, attack: 0.2 }); bell(74, 0.16, { dur: 1.3, vol: 0.03, ratio: 1.41, index: 1.6 }); bell(69, 0.3, { dur: 1.3, vol: 0.022, ratio: 1.41, index: 1.4 }); }),
  mistHover: play(() => { whoosh(0, { dur: 0.26, from: 500, to: 1500, vol: 0.024, q: 1.4 }); bell(62, 0, { dur: 0.5, vol: 0.018, ratio: 1.41, index: 1.2 }); }),
  mistClose: play(() => { whoosh(0, { dur: 0.7, from: 1600, to: 140, vol: 0.06, q: 0.7 }); bell(57, 0.05, { dur: 1.2, vol: 0.03, ratio: 1.41, index: 1.8 }); }),
  corrupt: play(() => {
    whoosh(0, { dur: 0.9, from: 2400, to: 150, vol: 0.09, q: 0.7 });
    [57, 56, 50].forEach((n, i) => bell(n, i * 0.16, { dur: 1.3, vol: 0.06, ratio: 1.41, index: 3 }));
    thump(0.05, { vol: 0.2, from: 100, to: 35, dur: 0.5 });
  }, 'cine'),
  viego: play(() => {
    [0, 0.45, 0.9].forEach((t) => thump(t, { vol: 0.26, from: 110, to: 32, dur: 0.5 }));
    pad([38, 41, 45, 48], 0.1, { dur: 3.2, vol: 0.06, cutoff: 1100, attack: 0.6 });
    whoosh(0.9, { dur: 1.1, from: 300, to: 5000, vol: 0.07 });
    [62, 65, 69, 68].forEach((n, i) => bell(n, 1 + i * 0.2, { dur: 1.8, vol: 0.05, ratio: 1.41, index: 2.6 }));
  }, 'cine'),
  badge: play(() => {
    [[72, 0], [76, 0.12], [79, 0.24], [84, 0.42]].forEach(([n, t]) => bell(n, t, { dur: 1.6, vol: 0.09 }));
    pad([60, 64, 67, 72], 0.4, { dur: 2.2, vol: 0.04, cutoff: 3000 });
    thump(0.42, { vol: 0.15 });
    sparkle(0.5, 88, 10);
  }, 'cine'),
  item: play(() => { bell(84, 0, { dur: 0.6, vol: 0.07 }); bell(91, 0.08, { dur: 0.8, vol: 0.07 }); }),
  warn: play(() => { pluck(50, 0, { dur: 0.18, vol: 0.09, bright: 900 }); pluck(50, 0.16, { dur: 0.22, vol: 0.09, bright: 900 }); }),
  win: play(() => [72, 76, 79, 84].forEach((n, i) => pluck(n, i * 0.06, { dur: 0.35, vol: 0.07 })), 'cine'),
  // l'avatar grimpe : petits pas qui montent, puis un accord en arrivant
  climb: play(() => { [0, 0.22, 0.44, 0.66, 0.88, 1.1].forEach((t, i) => pluck(67 + i * 2, t, { dur: 0.12, vol: 0.045, bright: 2200 })); bell(84, 1.35, { dur: 0.9, vol: 0.06 }); bell(88, 1.42, { dur: 0.9, vol: 0.05 }); }),
  // descente : glissade qui siffle vers le bas puis petit choc
  fall: play(() => { const c = ac(); const t = now(); const o = c.createOscillator(); const g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(N(84), t); o.frequency.exponentialRampToValueAtTime(N(55), t + 0.55); env(g, t, 0.02, 0.07, 0.6); o.connect(g).connect(bus(OUT)); o.start(t); o.stop(t + 0.7); whoosh(0, { dur: 0.5, from: 3000, to: 300, vol: 0.04 }); thump(0.6, { vol: 0.2 }); pluck(48, 0.62, { dur: 0.25, vol: 0.06, bright: 900 }); }),
  achievement: play(() => {
    [[76, 0], [79, 0.1], [83, 0.2], [88, 0.32]].forEach(([n, t]) => bell(n, t, { dur: 1.5, vol: 0.08, pan: (t - 0.16) * 2 }));
    pad([64, 68, 71, 76], 0.3, { dur: 2, vol: 0.035, cutoff: 3500 });
    sparkle(0.35, 91, 8);
  }, 'cine'),
};

const ting = (n, t = 0, vol = 0.04, pan = 0) => bell(n, t, { dur: 1.5, vol, ratio: 2.76, index: 1.1, pan }); // verre
const box = (n, t = 0, vol = 0.045) => bell(n, t, { dur: 0.9, vol, ratio: 3, index: 0.7, pan: t % 0.2 ? 0.3 : -0.3 }); // boîte à musique
const skin = (t = 0, vol = 0.22) => thump(t, { vol, from: 190, to: 62, dur: 0.22 }); // tambour de peau
const iron = (t = 0, vol = 0.05, n = 71) => { bell(n, t, { dur: 0.9, vol, ratio: 1.41, index: 5 }); thump(t, { vol: vol * 3.4, from: 120, to: 34, dur: 0.35 }); }; // enclume
const coin = (t = 0, vol = 0.05) => { bell(93, t, { dur: 0.3, vol, ratio: 2.4, index: 0.9 }); bell(98, t + 0.06, { dur: 0.6, vol, ratio: 2.4, index: 0.9 }); };
const croak = (t = 0, vol = 0.1) => [0, 0.05, 0.1, 0.15].forEach((d, i) => pluck(35 + (i > 1 ? 2 : 0), t + d, { dur: 0.06, vol, bright: 700, type: 'sawtooth' }));
const WE_SFX = {
  ice: {
    page: play(() => { whoosh(0, { dur: 0.7, from: 900, to: 6500, vol: 0.035, q: 1.2 }); [84, 91, 96].forEach((n, i) => ting(n, i * 0.09, 0.028, (i - 1) * 0.4)); }),
    hover: play(() => ting(96, 0, 0.016)),
    close: play(() => { [96, 91, 84].forEach((n, i) => ting(n, i * 0.06, 0.022)); whoosh(0, { dur: 0.5, from: 5000, to: 500, vol: 0.03 }); }),
    pick: play(() => { ting(88, 0, 0.04); whoosh(0, { dur: 0.09, from: 5000, to: 9000, vol: 0.04, q: 3 }); }),
    ask: play(() => { whoosh(0, { dur: 1.8, from: 200, to: 2600, vol: 0.07, q: 0.8 }); pad([45, 52, 57, 60], 0, { dur: 2.6, vol: 0.035, cutoff: 1500, attack: 0.6 }); ting(81, 0.5, 0.05); }, 'cine'),
    good: play(() => { [72, 79, 84, 88, 91, 96].forEach((n, i) => ting(n, i * 0.08, 0.045, (i - 2.5) * 0.25)); pad([60, 67, 72, 76], 0.1, { dur: 2, vol: 0.03, cutoff: 4000 }); }, 'cine'),
    bad: play(() => { [0, 0.07, 0.11, 0.24, 0.3].forEach((t, i) => whoosh(t, { dur: 0.05, from: 3000 + i * 900, to: 1200, vol: 0.13, q: 2 })); thump(0.24, { vol: 0.32, from: 150, to: 30, dur: 0.7 }); [87, 86, 80].forEach((n, i) => ting(n, 0.3 + i * 0.12, 0.045)); }, 'cine'), // la glace craque
  },
  masks: {
    page: play(() => { skin(0, 0.14); skin(0.13, 0.1); [79, 82, 86].forEach((n, i) => box(n, 0.05 + i * 0.11, 0.032)); }),
    hover: play(() => box(91, 0, 0.016)),
    close: play(() => { [86, 82, 79].forEach((n, i) => box(n, i * 0.08, 0.026)); skin(0.24, 0.12); }),
    pick: play(() => { skin(0, 0.2); box(86, 0.02, 0.035); }),
    ask: play(() => { [0, 0.2, 0.4, 0.55, 0.7].forEach((t, i) => skin(t, 0.14 + i * 0.04)); [72, 75, 79, 84].forEach((n, i) => box(n, 0.7 + i * 0.14, 0.05)); }, 'cine'),
    good: play(() => { [72, 75, 79, 84, 87, 91].forEach((n, i) => box(n, i * 0.12, 0.055)); pad([60, 67, 72, 75], 0.2, { dur: 2.2, vol: 0.03, cutoff: 2600 }); }, 'cine'), // Agneau
    bad: play(() => { [0, 0.16, 0.32].forEach((t) => skin(t, 0.3)); [33, 34, 39].forEach((n) => pluck(n, 0.36, { dur: 0.9, vol: 0.12, bright: 900, type: 'sawtooth' })); whoosh(0.36, { dur: 0.8, from: 260, to: 1500, vol: 0.12, q: 3 }); whoosh(0.95, { dur: 0.1, from: 6000, to: 900, vol: 0.12, q: 1 }); }, 'cine'), // Loup
  },
  death: {
    page: play(() => { iron(0, 0.03, 64); pad([36, 43, 48], 0, { dur: 1.3, vol: 0.03, cutoff: 700, attack: 0.1 }); }),
    hover: play(() => bell(76, 0, { dur: 0.22, vol: 0.016, ratio: 1.41, index: 4 })),
    close: play(() => { whoosh(0, { dur: 0.6, from: 900, to: 90, vol: 0.09 }); thump(0.38, { vol: 0.3, from: 110, to: 28, dur: 0.5 }); }),
    pick: play(() => iron(0, 0.045, 69)),
    ask: play(() => { [0, 0.5, 1].forEach((t) => iron(t, 0.05, 59)); pad([36, 43, 48, 51], 0, { dur: 3, vol: 0.05, cutoff: 900, attack: 0.5 }); }, 'cine'),
    good: play(() => { iron(0, 0.05, 71); pad([48, 55, 60, 64, 67], 0.1, { dur: 2.8, vol: 0.05, cutoff: 2600, attack: 0.5 }); whoosh(0.1, { dur: 1.4, from: 200, to: 4200, vol: 0.06, q: 1.5 }); bell(79, 1.1, { dur: 2, vol: 0.05 }); }, 'cine'),
    bad: play(() => { for (let i = 0; i < 9; i++) bell(78 + (i * 5) % 9, i * 0.055, { dur: 0.12, vol: 0.03, ratio: 1.41, index: 5, pan: i % 2 ? 0.4 : -0.4 }); iron(0.58, 0.09, 52); pad([36, 37, 42], 0.55, { dur: 2, vol: 0.05, cutoff: 600 }); }, 'cine'), // les chaînes, puis la porte
  },
  market: {
    page: play(() => { [62, 66, 69].forEach((n, i) => pluck(n, i * 0.07, { dur: 0.22, vol: 0.06, bright: 2200 })); coin(0.2, 0.022); }),
    hover: play(() => pluck(81, 0, { dur: 0.05, vol: 0.03, bright: 3500 })),
    close: play(() => { [69, 66, 62].forEach((n, i) => pluck(n, i * 0.07, { dur: 0.2, vol: 0.05, bright: 1700 })); }),
    pick: play(() => coin(0, 0.045)),
    ask: play(() => { croak(0, 0.24); croak(0.36, 0.2); [57, 62, 65, 69].forEach((n, i) => pluck(n, 0.7 + i * 0.12, { dur: 0.35, vol: 0.15, bright: 1800 })); coin(1.2, 0.09); }, 'cine'),
    good: play(() => { [0, 0.09, 0.17, 0.26, 0.38, 0.52].forEach((t) => coin(t, 0.085)); [62, 66, 69, 74].forEach((n, i) => pluck(n, i * 0.1, { dur: 0.4, vol: 0.13, bright: 3000 })); }, 'cine'),
    bad: play(() => { croak(0, 0.24); whoosh(0.3, { dur: 0.28, from: 1400, to: 160, vol: 0.2, q: 2 }); thump(0.55, { vol: 0.6, from: 230, to: 40, dur: 0.4 }); croak(0.95, 0.17); }, 'cine'), // gloups
  },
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
  if (!raf) delete document.body.dataset.burst;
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
  document.body.dataset.burst = '1';
  if (!raf) raf = requestAnimationFrame(loop);
}

export function shakeScreen(el = document.body) {
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 600);
}
