// Musiques d'arrivée et de départ des events : courtes, menaçantes, écrites à la main et jouées en direct.
// Elles suivent la mise en scène de la montagne (arrival.js) : tension, coup au moment où le boss apparaît, résonance.
import { ac, bus, noiseBuffer, midi, vol } from '/audio.js';
import { isMuted } from '/fx.js';

// root : note grave, line : le thème (notes MIDI, 0 = silence), beat : durée d'une note en secondes, voice : timbre du thème, hit : moment du coup (part de la durée)
const THEMES = {
  mist: { root: 26, line: [50, 51, 50, 45, 46, 45, 41, 40, 38], beat: 0.6, voice: 'choir', hit: 0.56, wave: true },
  viego: { root: 26, line: [50, 53, 57, 56, 53, 51, 50], beat: 0.6, voice: 'choir', hit: 0.78, heart: true },
  ice: { root: 33, line: [57, 58, 57, 64, 63, 57, 58, 52, 51, 45], beat: 0.66, voice: 'glass', hit: 0.76, wind: true },
  masks: { root: 31, line: [55, 58, 62, 61, 55, 58, 63, 62, 54, 57, 60, 61, 55], beat: 0.5, voice: 'box', hit: 0.76, waltz: true },
  death: { root: 24, line: [36, 37, 36, 42, 41, 36, 34, 36], beat: 0.86, voice: 'brass', hit: 0.84, anvil: true },
  market: { root: 29, line: [53, 56, 59, 58, 53, 52, 53, 47, 41], beat: 0.62, voice: 'reed', hit: 0.86, waltz: true },
};
let playing = null;

// kind : 'arrive' | 'boss' | 'leave', dur en secondes. Renvoie de quoi l'arrêter en fondu.
export function omen(type, kind, dur) {
  playing?.(0.2); if (isMuted()) return () => {};
  const T = THEMES[kind === 'boss' ? 'viego' : type] || THEMES.ice; const c = ac(), t0 = c.currentTime + 0.05, end = t0 + dur; const away = kind === 'leave';
  const out = c.createGain(); out.gain.value = 0.9; out.connect(bus('cine'));
  // la musique d'ambiance s'efface pendant la scène, puis revient
  const amb = bus('music').gain; amb.setTargetAtTime(vol.music * 0.08, c.currentTime, 0.35);

  const tone = (t, n, d, { type: w = 'sawtooth', v = 0.05, cut = 700, to = cut, att = 0.05, det = 0, vib = 0 } = {}) => {
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = w; o.frequency.value = midi(n); o.detune.value = det;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.linearRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.setTargetAtTime(0.0001, t + Math.max(att, d * 0.6), d * 0.22);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.value = vib; l.connect(lg).connect(o.detune); l.start(t); l.stop(t + d + 1); }
    o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + d * 1.8 + 0.4);
  };
  const drum = (t, v, from = 120, to = 34, d = 0.5) => {
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + d * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
    hiss(t, 0.12, v * 0.22, 500, 160, 0.8);
  };
  const hiss = (t, d, v, from, to, q = 0.7) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuffer(); s.loop = true; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + 0.05);
  };
  const breath = (t, d, v, from, to, q, att = 0.6) => { // souffle : un bruit filtré, jamais assez large pour sonner comme de l'eau
    const s = c.createBufferSource(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuffer(); s.loop = true; s.playbackRate.value = 0.7; f.type = 'bandpass'; f.Q.value = q; f2.type = 'lowpass'; f2.frequency.value = 1500;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * att); g.gain.linearRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(f2).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + 0.05);
  };
  const moan = (t, a, b, d) => { for (const det of [-14, 0, 11]) { // plainte lointaine qui glisse vers le grave
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'triangle'; o.detune.value = det; o.frequency.setValueAtTime(midi(a), t); o.frequency.exponentialRampToValueAtTime(midi(b), t + d); l.frequency.value = 4.6; lg.gain.value = 22; l.connect(lg).connect(o.detune);
    f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 2; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(f).connect(g).connect(out); o.start(t); l.start(t); o.stop(t + d + 0.05); l.stop(t + d + 0.05);
  } };
  if (T.wave && away) breath(t0 + 0.6, dur - 0.8, 0.26, 260, 900, 2.2, 0.3); // la brume s'évapore dans un long soupir
  // le timbre du thème ; rien au-dessus du do 6, pour ne jamais percer les oreilles
  const VOICE = {
    choir: (t, n, d, v) => { for (const det of [-9, 7]) { tone(t, n, d * 1.5, { v: v * 0.55, cut: 520, to: 900, att: d * 0.35, det, vib: 12 }); } tone(t, n + 12, d * 1.4, { type: 'triangle', v: v * 0.5, cut: 1200, att: d * 0.4, vib: 14 }); },
    glass: (t, n, d, v) => { tone(t, n + 12, d * 2.4, { type: 'sine', v: v * 0.9, cut: 2400, att: 0.012 }); tone(t, n, d * 1.6, { type: 'triangle', v: v * 0.8, cut: 1200, att: 0.02 }); tone(t, n - 12, d * 1.3, { v: v * 0.5, cut: 420, att: 0.12, det: 6 }); },
    box: (t, n, d, v) => { tone(t, n + 12, d * 2, { type: 'sine', v: v * 1.1, cut: 2200, att: 0.005 }); tone(t, n, d, { type: 'triangle', v: v * 0.6, cut: 1300, att: 0.005 }); },
    brass: (t, n, d, v) => { for (const det of [-7, 0, 8]) tone(t, n, d * 1.15, { v: v * 0.7, cut: 260, to: 820, att: 0.09, det }); tone(t, n + 12, d, { type: 'square', v: v * 0.28, cut: 620, att: 0.1 }); },
    reed: (t, n, d, v) => { tone(t, n, d * 1.1, { type: 'square', v: v * 0.55, cut: 1100, att: 0.05, vib: 20 }); tone(t, n + 0.12, d * 1.1, { type: 'square', v: v * 0.4, cut: 900, att: 0.06, vib: 16 }); },
  }[T.voice];

  const hit = t0 + dur * (away ? 0.12 : T.hit);
  // bourdon : il s'ouvre à mesure que l'event arrive, il se referme quand il part
  const [lo, hi] = away ? [620, 90] : [90, 620]; for (const det of [-8, 9]) tone(t0, T.root, dur, { v: 0.085, cut: lo, to: hi, att: away ? 0.1 : dur * 0.3, det }); tone(t0, T.root + 12, dur, { type: 'triangle', v: 0.07, cut: 400, att: dur * 0.2 });
  // un frottement qui monte jusqu'au coup
  if (!away) { [0, 1, 6].forEach((d, i) => tone(t0 + dur * 0.3, T.root + 24 + d, hit - t0 - dur * 0.3, { v: 0.012 + i * 0.003, cut: 260, to: 1500, att: (hit - t0) * 0.5 })); hiss(hit - 1.7, 1.7, T.wind ? 0.16 : 0.1, 180, T.wind ? 2600 : 1500, 0.8); }
  if (T.wind) hiss(t0, dur, 0.06, 420, 900, 2);
  // le thème, lent puis pressé ; au départ, on n'en entend que la fin, qui s'éloigne
  const line = away ? T.line.slice(-5) : T.line; let t = away ? hit + 0.5 : t0 + 0.4; const stop = away ? end - 0.4 : hit - 0.1;
  for (const [i, n] of line.entries()) { const left = line.length - i, d = Math.min(T.beat, (stop - t) / Math.max(1, left)); if (d < 0.12) break; if (n) VOICE(t, n, d, away ? 0.075 * (1 - i / line.length * 0.7) : 0.06 + 0.03 * (i / line.length)); t += d; }
  // tambours : ils se rapprochent avant le coup, ils s'éloignent après
  if (away) for (let i = 0; i < 6; i++) drum(hit + 0.6 + i * 0.62 + i * i * 0.05, 0.26 * (1 - i / 7), 110, 36);
  else for (let x = t0 + 0.6, gap = T.heart ? 0.8 : 1.05; x < hit - 0.15; x += gap, gap = Math.max(0.17, gap * 0.87)) { const q = (x - t0) / (hit - t0); drum(x, 0.1 + 0.26 * q); if (T.waltz) { drum(x + gap / 3, 0.05 + 0.08 * q, 210, 90, 0.2); drum(x + (gap * 2) / 3, 0.05 + 0.08 * q, 210, 90, 0.2); } if (T.anvil && q > 0.3) [71.4, 78.7].forEach((n) => tone(x, n, 0.18, { type: 'square', v: 0.012 * q, cut: 2400, att: 0.002 })); }
  // le coup : le boss est là
  drum(hit, 0.55, 150, 24, 1.5); drum(hit + 0.03, 0.3, 80, 28, 1.1); hiss(hit, 0.7, 0.14, 2200, 140, 0.6);
  // la Brume noire : un souffle qui enfle, des murmures et des plaintes, puis une longue expiration quand elle s'abat
  if (T.wave && kind === 'arrive') {
    breath(t0, hit - t0 + 0.2, 0.3, 240, 620, 3); breath(t0 + 1, hit - t0 - 0.8, 0.12, 620, 1150, 7);
    for (let i = 0; i < 11; i++) { const x = t0 + 0.7 + i * 0.36; breath(x, 0.42, 0.05 + i * 0.008, 760 + (i * 311) % 620, 560 + (i * 173) % 480, 9); } // murmures
    for (const [x, n, m, d] of [[0.9, 57, 53, 1.8], [2.3, 60, 55, 1.6], [3.3, 63, 56, 1.5], [hit - t0 + 0.1, 58, 45, 2.6]]) moan(t0 + x, n, m, d);
    breath(hit - 0.1, 2.9, 0.42, 820, 170, 1.4, 0.12); breath(hit + 0.5, 2.6, 0.14, 1050, 380, 6, 0.4);
  }
  if (!away) for (const d of [0, 7, 12, 13, 18]) for (const det of [-6, 6]) tone(hit, T.root + 12 + d, Math.max(1, end - hit), { v: 0.03, cut: 1300, to: 260, att: 0.02, det });
  out.gain.setValueAtTime(0.9, Math.max(hit, end - 0.6)); out.gain.linearRampToValueAtTime(away ? 0 : 0.5, end + 0.8);

  let over = false; const timer = setTimeout(() => stopAll(0.8), (dur + 0.6) * 1000);
  function stopAll(fade = 0.4) {
    if (over) return; over = true; clearTimeout(timer); if (playing === stopAll) playing = null; const n = c.currentTime;
    out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0, n, fade / 3); amb.setTargetAtTime(vol.music, n + 0.2, 1); setTimeout(() => out.disconnect(), fade * 1000 + 400);
  }
  return (playing = stopAll);
}
