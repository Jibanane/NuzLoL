// Musique de l'intro (laboratoire du Professeur Claude) : lofi pêchu, façon intro de jeu d'aventure.
// Composition originale : progression I–vi–IV–V en ré majeur, mélodie écrite pour NuzLoL, arpèges, basse, batterie.
import { ac, bus, noiseBuffer, midi } from '/audio.js';
import { isMuted } from '/fx.js';

const BPM = 118;
const STEP = 60 / BPM / 4;
const SWING = 0.08;
const CHORDS = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]]; // Dmaj7 Bm7 Gmaj7 A7
// mélodie (pas de 16e dans la mesure, note MIDI, durée en pas) sur 8 mesures
const MEL = [
  [[0, 74, 2], [2, 78, 2], [4, 81, 4], [8, 79, 2], [10, 78, 2], [12, 76, 4]],
  [[0, 74, 2], [2, 76, 2], [4, 78, 2], [6, 74, 2], [8, 71, 6], [14, 73, 2]],
  [[0, 74, 2], [2, 71, 2], [4, 79, 4], [8, 78, 2], [10, 76, 2], [12, 74, 4]],
  [[0, 76, 3], [3, 73, 1], [4, 76, 2], [6, 78, 2], [8, 81, 8]],
  [[0, 74, 2], [2, 78, 2], [4, 81, 4], [8, 83, 2], [10, 81, 2], [12, 78, 4]],
  [[0, 78, 2], [2, 76, 2], [4, 74, 2], [6, 76, 2], [8, 78, 4], [12, 71, 4]],
  [[0, 79, 2], [2, 78, 2], [4, 76, 2], [6, 74, 2], [8, 76, 2], [10, 79, 2], [12, 83, 4]],
  [[0, 81, 4], [4, 78, 2], [6, 76, 2], [8, 74, 8]],
];

let playing = false, timer = null, nextTime = 0, step = 0, out = null;

function voice(t, n, dur, { kind = 'square', vol = 0.04, cutoff = 2200, attack = 0.008, vib = 0 } = {}) {
  const c = ac(); const o = c.createOscillator(); o.type = kind; o.frequency.value = midi(n);
  if (vib) { const l = c.createOscillator(); const lg = c.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg).connect(o.detune); l.start(t); l.stop(t + dur + 0.2); }
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur * 0.75), dur * 0.22);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.5);
}
function drum(t, type) {
  const c = ac();
  if (type === 'kick') {
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    g.gain.setValueAtTime(0.34, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.3); return;
  }
  const s = c.createBufferSource(); s.buffer = noiseBuffer(); const f = c.createBiquadFilter(); const g = c.createGain();
  if (type === 'snare') { f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 0.7; g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); }
  else { f.type = 'highpass'; f.frequency.value = 7500; g.gain.setValueAtTime(type === 'hatO' ? 0.035 : 0.022, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'hatO' ? 0.14 : 0.04)); }
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.2);
}

function schedule(i, t) {
  const inBar = i % 16; const bar = Math.floor(i / 16); const chord = CHORDS[bar % 4];
  const intro = bar < 2; // deux mesures d'intro : arpèges seuls
  // arpège brillant en doubles-croches
  voice(t, chord[[0, 1, 2, 3, 2, 1][inBar % 6]] + 12, STEP * 0.9, { kind: 'triangle', vol: 0.022, cutoff: 3200 });
  // nappe douce au début de la mesure
  if (inBar === 0) chord.forEach((n, k) => voice(t + k * 0.01, n, STEP * 15, { kind: 'sawtooth', vol: 0.008, cutoff: 900, attack: 0.08 }));
  if (intro) { if (inBar % 4 === 0) drum(t, 'hat'); return; }
  // basse qui rebondit (fondamentale / quinte / octave)
  if (inBar % 2 === 0) voice(t, chord[0] - 24 + [0, 0, 12, 0, 7, 0, 12, 7][inBar / 2], STEP * 1.6, { kind: 'triangle', vol: 0.12, cutoff: 700 });
  // batterie
  if (inBar === 0 || inBar === 8 || inBar === 10) drum(t, 'kick');
  if (inBar === 4 || inBar === 12) drum(t, 'snare');
  if (inBar === 15 && bar % 4 === 3) drum(t, 'snare');
  if (inBar % 2 === 0) drum(t, inBar === 6 || inBar === 14 ? 'hatO' : 'hat');
  // mélodie
  const m = MEL[(bar - 2) % 8];
  for (const [at, n, len] of m) if (at === inBar) { voice(t, n, STEP * len, { kind: 'square', vol: 0.035, cutoff: 2600, vib: 10 }); voice(t, n - 12, STEP * len, { kind: 'triangle', vol: 0.02, cutoff: 1800 }); }
}

function tick() {
  const c = ac();
  if (nextTime < c.currentTime - 0.2) nextTime = c.currentTime + 0.05;
  while (nextTime < c.currentTime + 0.25) { schedule(step, nextTime + (step % 2 ? STEP * SWING : 0)); nextTime += STEP; step++; }
}

export function startIntroMusic() {
  if (playing || isMuted()) return;
  const c = ac(); playing = true; step = 0;
  out = c.createGain(); out.gain.setValueAtTime(0.0001, c.currentTime); out.gain.exponentialRampToValueAtTime(1, c.currentTime + 1.2);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(600, c.currentTime); lp.frequency.exponentialRampToValueAtTime(9000, c.currentTime + 3);
  out.connect(lp).connect(bus('music'));
  nextTime = c.currentTime + 0.1; tick(); timer = setInterval(tick, 60);
}
export function stopIntroMusic(fade = 1.2) {
  if (!playing) return; playing = false; clearInterval(timer);
  const c = ac(); const o = out; o.gain.setTargetAtTime(0.0001, c.currentTime, fade / 4); setTimeout(() => o.disconnect(), fade * 1000 + 300);
}
