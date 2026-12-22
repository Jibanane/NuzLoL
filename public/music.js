// Musique d'ambiance : lofi chill façon 8-bit, générée en direct (mélodies originales, jamais deux fois la même).
// Accords jazzy doux, basse ronde, lead « pulse » filtré avec vibrato, batterie feutrée avec swing,
// craquements de vinyle et léger flottement de bande.
import { ac, bus, noiseBuffer, midi } from '/audio.js';
import { isMuted } from '/fx.js';

// ambiances : la musique de base, et son remix sombre pour les World Events (plus lent, en mineur), qui se tend face au World Boss
// drums : pas de la mesure où tombe la grosse caisse ; snare, hat : idem ; toll : cloche toutes les n mesures (0 : aucune), high : cloche plus aiguë ; lead : octave du motif
const MOODS = {
  calm: { bpm: 76, lp: 3200, wind: 0 },
  mist: { bpm: 58, lp: 1900, wind: 0.05, drums: [0, 3], snare: [12], hat: [], toll: 2, high: 0, lead: -12 },
  boss: { bpm: 66, lp: 2600, wind: 0.07, drums: [0, 3, 8, 11, 14], snare: [12], hat: [], toll: 2, high: 0, lead: -12, pulse: true },
  // ceux-ci ont leur propre arrangement (REMIX, plus bas) ; la version « Boss » joue à la dernière partie. bar : pas par mesure (12 = valse)
  ice: { bpm: 48, lp: 5200, wind: 0.12, remix: 'ice' }, iceBoss: { bpm: 56, lp: 5200, wind: 0.15, remix: 'ice', tense: true },
  masks: { bpm: 104, lp: 4200, wind: 0.02, bar: 12, remix: 'masks' }, masksBoss: { bpm: 118, lp: 4200, wind: 0.04, bar: 12, remix: 'masks', tense: true },
  death: { bpm: 56, lp: 2600, wind: 0.05, remix: 'death' }, deathBoss: { bpm: 64, lp: 3000, wind: 0.07, remix: 'death', tense: true },
  market: { bpm: 108, lp: 3400, wind: 0.015, swing: 0.32, remix: 'market' }, marketBoss: { bpm: 122, lp: 3400, wind: 0.015, swing: 0.32, remix: 'market', tense: true },
  sun: { bpm: 54, lp: 2900, wind: 0.08, drums: [0, 6, 8], snare: [], hat: [4, 12], toll: 2, high: 12, lead: 0 }, // procession dans le désert
  time: { bpm: 60, lp: 2600, wind: 0.03, drums: [], snare: [], hat: [0, 4, 8, 12], toll: 2, high: 24, lead: 0 }, // tic, tac
};
let mood = 'calm', wanted = 'calm', wind = null, tone = null;
let STEP = 60 / MOODS.calm.bpm / 4; // double-croche
const SWING = 0.18;            // décalage des contretemps
// progressions (degrés en notes MIDI, voicings 7e/9e)
const PROGS = [
  [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],      // Fmaj7 Em7 Dm7 Cmaj7
  [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]],      // Dm7 G7 Cmaj7 Am7
  [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]],      // Am7 Fmaj7 Cmaj7 Gmaj7
  [[52, 55, 59, 62], [57, 60, 64, 67], [50, 53, 57, 60], [55, 58, 62, 65]],      // Em7 Am7 Dm7 Gm7
];
const SCALE = [0, 2, 4, 7, 9]; // pentatonique de do

let playing = false, timer = null, nextTime = 0, step = 0, bar = 0, prog = PROGS[0], motif = [], out = null, wobble = null, crackleSrc = null;
const rnd = Math.random;

function makeMotif() {
  // 2 mesures de 16 pas : quelques notes, beaucoup d'air
  const m = [];
  let deg = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < 32; i++) {
    const strong = i % 4 === 0;
    if (rnd() < (strong ? 0.45 : 0.16)) {
      deg = Math.max(0, Math.min(9, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(rnd() * 7)]));
      const len = rnd() < 0.3 ? 4 : rnd() < 0.6 ? 2 : 1;
      m.push({ i, deg, len });
    }
  }
  return m;
}
const degToNote = (deg) => 72 + Math.floor(deg / 5) * 12 + SCALE[deg % 5];

function chain() {
  const c = ac();
  if (out) return out;
  out = c.createGain(); out.gain.value = 0;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.4; // son « cassette »
  out.connect(lp).connect(bus('music')); tone = lp;
  // flottement de bande : LFO très lent sur le détune
  wobble = c.createOscillator(); wobble.frequency.value = 0.35;
  const wg = c.createGain(); wg.gain.value = 7; wobble.connect(wg); wobble.start();
  wobble.out = wg;
  // craquements de vinyle
  const s = c.createBufferSource(); s.buffer = crackleBuffer(c); s.loop = true;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
  const cg = c.createGain(); cg.gain.value = 0.05;
  s.connect(hp).connect(cg).connect(out); s.start(); crackleSrc = s;
  // vent du remix : bruit filtré dont la hauteur va et vient
  const w = c.createBufferSource(); w.buffer = noiseBuffer(); w.loop = true;
  const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 1.6;
  const wl = c.createOscillator(); wl.frequency.value = 0.07; const wlg = c.createGain(); wlg.gain.value = 190; wl.connect(wlg).connect(wf.frequency); wl.start();
  wind = c.createGain(); wind.gain.value = 0; w.connect(wf).connect(wind).connect(out); w.start();
  applyMood();
  return out;
}
function crackleBuffer(c) {
  const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() < 0.0009 ? (Math.random() * 2 - 1) : 0) + (Math.random() * 2 - 1) * 0.012;
  return b;
}
let pulseWave = null;
function pulse(c) {
  if (!pulseWave) {
    const n = 32; const re = new Float32Array(n); const im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25) * Math.exp(-k / 10); // pulse 25 % adouci
    pulseWave = c.createPeriodicWave(re, im);
  }
  return pulseWave;
}

function voice(t, n, dur, { kind = 'pulse', vol = 0.05, cutoff = 2000, attack = 0.01, vib = 0 } = {}) {
  const c = ac();
  const o = c.createOscillator();
  if (kind === 'pulse') o.setPeriodicWave(pulse(c)); else o.type = kind;
  o.frequency.value = midi(n);
  wobble.out.connect(o.detune);
  if (vib) { const l = c.createOscillator(); const lg = c.createGain(); l.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + dur * 0.6); l.connect(lg).connect(o.detune); l.start(t); l.stop(t + dur + 0.1); }
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur * 0.7), dur * 0.25);
  o.connect(f).connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.6);
}
function drum(t, type) {
  const c = ac();
  if (type === 'kick') {
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.35);
    return;
  }
  const s = c.createBufferSource(); s.buffer = noiseBuffer();
  const f = c.createBiquadFilter(); const g = c.createGain();
  if (type === 'snare') { f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); }
  else { f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(type === 'hatO' ? 0.03 : 0.02, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'hatO' ? 0.16 : 0.05)); }
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.25);
}

// ---------- remix « World Event » ----------
// Mêmes accords et même motif que la musique de base, passés de do majeur à do mineur.
const FLAT = { 4: 3, 6: 5, 9: 8, 11: 10 };
const dark = (n) => { const pc = n % 12; return n - pc + (FLAT[pc] ?? pc); };
function applyMood() {
  mood = wanted; const m = MOODS[mood]; STEP = 60 / m.bpm / 4;
  if (!tone) return;
  const now = ac().currentTime; tone.frequency.setTargetAtTime(m.lp, now, 0.8); wind.gain.setTargetAtTime(m.wind, now, 1.5);
}
// change d'ambiance à la fin de la mesure en cours
export function setMood(m) { wanted = MOODS[m] ? m : 'calm'; if (!playing) applyMood(); }
// cloche lointaine, légèrement fausse
function toll(t, n, vol) { [[0, 1], [12.3, 0.5], [18.9, 0.35], [27.6, 0.18]].forEach(([d, k]) => voice(t, n + d, STEP * 14 * (0.5 + k / 2), { kind: 'sine', vol: vol * k, cutoff: 3000, attack: 0.004 })); }
function scheduleDark(i, t) {
  const inBar = i % 16; const boss = mood === 'boss'; const M = MOODS[mood];
  const chord = prog[bar % 4].map(dark); const root = chord[0] - 24 < 26 ? chord[0] - 12 : chord[0] - 24;
  if (inBar === 0) {
    // chœur grave : deux voix désaccordées par note, attaque lente
    for (const n of chord) for (const d of [-0.07, 0.07]) voice(t, n - 12 + d, STEP * 16, { kind: 'sawtooth', vol: 0.014, cutoff: boss ? 900 : 620, attack: STEP * 4 });
    voice(t, root, STEP * 15, { kind: 'sawtooth', vol: 0.075, cutoff: 210, attack: 0.2 });
    voice(t, root + 12, STEP * 15, { kind: 'triangle', vol: 0.07, cutoff: 500, attack: 0.08 });
    if (M.toll && bar % M.toll === 0) toll(t, 48 + M.high + (chord[0] % 12), M.high ? 0.028 : 0.05);
  }
  // demi-ton qui frotte en fin de phrase
  if (bar % 4 === 3 && inBar === 8) { voice(t, 61, STEP * 5, { kind: 'pulse', vol: 0.016, cutoff: 1100, attack: 0.3 }); voice(t + STEP * 5, 60, STEP * 4, { kind: 'pulse', vol: 0.014, cutoff: 1000, attack: 0.1 }); }
  // battement de cœur dans la brume, tambours face au World Boss, et un rythme propre à certains events
  if (M.drums.includes(inBar)) drum(t, 'kick');
  if (M.snare.includes(inBar)) drum(t, 'snare');
  if (M.hat.includes(inBar)) drum(t, 'hat');
  if (mood === 'time' && inBar % 4 === 0) voice(t, inBar % 8 ? 79 : 84, STEP * 0.4, { kind: 'triangle', vol: 0.022, cutoff: 3000, attack: 0.002 }); // tic, tac
  if (M.pulse && inBar % 4 === 2) voice(t, root + 12, STEP * 1.4, { kind: 'sawtooth', vol: 0.05, cutoff: 420, attack: 0.005 });
  // le motif de base, une octave plus bas, en gamme sombre, avec un écho
  const mi = (bar % 2) * 16 + inBar;
  for (const n of motif) if (n.i === mi && (n.i % 4 === 0 || n.len > 1)) {
    const note = dark(degToNote(n.deg)) + M.lead;
    voice(t, note, STEP * n.len * 2, { kind: 'pulse', vol: 0.034, cutoff: 1300, attack: 0.03, vib: 18 });
    voice(t + STEP * 3, note, STEP * n.len * 1.6, { kind: 'triangle', vol: 0.014, cutoff: 900, attack: 0.05 });
  }
}

// ---------- remix propres aux events ----------
// Toujours les accords et le motif de la musique de base, en mineur, mais joués par un autre orchestre à chaque fois.
// n : pas dans la mesure, t : heure du pas, x : { chord, root, tense, note } ; note : la note du motif qui tombe sur ce pas
// aucune note d'un remix ne dépasse le do 6 (84) : plus haut, elles percent et résonnent
const soft = (n) => { while (n > 84) n -= 12; return n; };
const glass = (t, n, dur, vol) => { n = soft(n); voice(t, n, dur, { kind: 'sine', vol, cutoff: 2600, attack: 0.012 }); voice(t, n - 12, dur * 0.6, { kind: 'triangle', vol: vol * 0.35, cutoff: 1400, attack: 0.01 }); };
const REMIX = {
  // Lissandra : verre et souffle. Presque pas de rythme, des cristaux qui tombent, une note tenue au-dessus
  ice(n, t, { chord, root, tense, note }) {
    if (n === 0) {
      voice(t, root, STEP * 16, { kind: 'sine', vol: 0.07, cutoff: 300, attack: 0.4 });
      for (const c of chord) for (const d of [-0.05, 0.06]) voice(t, c + 12 + d, STEP * 17, { kind: 'triangle', vol: 0.011, cutoff: 2200, attack: STEP * 5 });
      if (bar % 2 === 0) voice(t, chord[3] + 12, STEP * 20, { kind: 'sine', vol: 0.014, cutoff: 2000, attack: STEP * 8, vib: 10 });
    }
    if (n >= 8 && n % 2 === 0) glass(t, chord[3 - ((n - 8) / 2)] + 12, STEP * 7, 0.019);
    if (note) { glass(t, note, STEP * 8, 0.034); glass(t + STEP * 3, note, STEP * 6, 0.011); }
    if (tense) { if (n === 0 || n === 3) drum(t, 'kick'); if (n % 2) voice(t, root + 12, STEP * 0.8, { kind: 'sawtooth', vol: 0.03, cutoff: 380, attack: 0.01 }); }
  },
  // Kindred : une valse de boîte à musique (Agneau) ; un violoncelle lui répond une mesure sur deux (Loup)
  masks(n, t, { chord, root, tense, note }) {
    const box = (at, m, vol) => { m = soft(m); voice(at, m, STEP * 4, { kind: 'sine', vol, cutoff: 2600, attack: 0.006 }); voice(at, m - 12, STEP * 2, { kind: 'triangle', vol: vol * 0.3, cutoff: 1500, attack: 0.004 }); };
    if (n === 0) { voice(t, root + 12, STEP * 9, { kind: 'triangle', vol: 0.1, cutoff: 700, attack: 0.01 }); drum(t, 'kick'); }
    if (n === 4 || n === 8) chord.slice(1).forEach((c, k) => box(t + k * 0.012, c + 12, 0.015));
    if (note) box(t, note, 0.05);
    if (bar % 2 && n === 2) { const g = chord[0] - 12; voice(t, g - 1, STEP * 2, { kind: 'sawtooth', vol: 0.026, cutoff: 700, attack: 0.05 }); voice(t + STEP * 1.6, g, STEP * 8, { kind: 'sawtooth', vol: tense ? 0.05 : 0.034, cutoff: tense ? 1100 : 750, attack: 0.06, vib: 22 }); }
    if (tense ? n % 2 === 0 : n === 10 || (n === 6 && bar % 2)) voice(t, 38 + (n % 4), STEP * 0.7, { kind: 'sine', vol: 0.11, cutoff: 500, attack: 0.002 }); // tambour de peau
    if (tense && (n === 4 || n === 8)) drum(t, 'hat');
  },
  // Mordekaiser : orgue et chœur d'hommes, enclume, marche lente
  death(n, t, { chord, root, tense, note }) {
    if (n === 0) {
      for (const c of chord.slice(0, 3)) { voice(t, c - 12, STEP * 15.5, { kind: 'square', vol: 0.013, cutoff: 1100, attack: 0.06 }); voice(t, c, STEP * 15.5, { kind: 'square', vol: 0.007, cutoff: 1500, attack: 0.08 }); for (const d of [-0.09, 0.08]) voice(t, c - 12 + d, STEP * 16, { kind: 'sawtooth', vol: 0.012, cutoff: 520, attack: STEP * 3, vib: 14 }); }
      voice(t, root, STEP * 15, { kind: 'sawtooth', vol: 0.09, cutoff: 190, attack: 0.05 });
      if (bar % 4 === 0) toll(t, 36 + (chord[0] % 12), 0.075);
    }
    if ([0, 6, 8, ...(tense ? [3, 11, 14] : [])].includes(n)) { drum(t, 'kick'); voice(t, 31, STEP * 1.6, { kind: 'sine', vol: 0.12, cutoff: 300, attack: 0.002 }); }
    if (n === 4 || n === 12) { drum(t, 'snare'); [83.4, 90.7, 95.1].forEach((m, k) => voice(t, m, 0.22 - k * 0.05, { kind: 'square', vol: 0.008, cutoff: 7000, attack: 0.001 })); } // enclume
    if (note) { voice(t, note - 24, STEP * 4, { kind: 'sawtooth', vol: 0.055, cutoff: tense ? 1100 : 760, attack: 0.04, vib: 10 }); voice(t, note - 12, STEP * 4, { kind: 'sawtooth', vol: 0.015, cutoff: 900, attack: 0.06 }); }
  },
  // Tahm Kench : petit orchestre de cabaret sur le fleuve, contrebasse qui marche, accordéon à contretemps
  market(n, t, { chord, root, tense, note }) {
    const walk = [root, chord[1] - 12 < root + 12 ? chord[1] - 12 : chord[1] - 24, root + 7, dark(prog[(bar + 1) % 4][0]) - 24 - 1];
    if (n % 4 === 0) { let b = walk[n / 4]; while (b < 31) b += 12; while (b > 48) b -= 12; voice(t, b, STEP * 2.6, { kind: 'triangle', vol: 0.15, cutoff: 620, attack: 0.006 }); drum(t, 'hat'); }
    if (n % 4 === 3) drum(t, 'hat');
    if (n === 4 || n === 12) drum(t, 'snare');
    if (n === 0 || (tense && n === 8)) drum(t, 'kick');
    if (n % 4 === 2) chord.slice(1).forEach((c, k) => { voice(t, c + 0.06, STEP * 1.1, { kind: 'pulse', vol: 0.016, cutoff: 2100, attack: 0.012 }); if (k === 2) voice(t, c + 12, STEP, { kind: 'pulse', vol: 0.007, cutoff: 2600, attack: 0.012 }); });
    if (note) { voice(t - STEP * 0.35 > ac().currentTime ? t - STEP * 0.35 : t, note - 13, STEP * 0.4, { kind: 'pulse', vol: 0.022, cutoff: 1500, attack: 0.01 }); voice(t, note - 12, STEP * 3, { kind: 'pulse', vol: 0.045, cutoff: 1700, attack: 0.02, vib: 26 }); } // clarinette
    if (bar % 4 === 3 && n === 14) { voice(t, 38, STEP * 1.8, { kind: 'sawtooth', vol: 0.05, cutoff: 420, attack: 0.02, vib: 90 }); } // un crapaud au loin
    if (tense && n % 8 === 6) voice(t, root - 1 < 28 ? root + 11 : root - 1, STEP * 1.6, { kind: 'sawtooth', vol: 0.05, cutoff: 360, attack: 0.02 });
  },
};
function scheduleRemix(n, t) {
  const M = MOODS[mood]; const len = M.bar || 16; const chord = prog[bar % 4].map(dark); let root = chord[0] - 24; if (root < 26) root += 12;
  const m = motif.find((q) => Math.floor((q.i * len) / 16) === (bar % 2) * len + n && (q.i % 4 === 0 || q.len > 1));
  REMIX[M.remix](n, t, { chord, root, tense: !!M.tense, note: m ? dark(degToNote(m.deg)) : 0 });
}

function schedule(i, t) {
  if (MOODS[mood].remix) return scheduleRemix(i, t);
  if (mood !== 'calm') return scheduleDark(i, t);
  const inBar = i % 16;
  const chord = prog[bar % 4];
  // accords : un « rhodes » doux au premier temps, rappel léger au 3e
  if (inBar === 0) chord.forEach((n, k) => voice(t + k * 0.012, n, STEP * 15, { kind: 'triangle', vol: 0.032, cutoff: 1400, attack: 0.04 }));
  if (inBar === 10 && rnd() < 0.6) chord.slice(1).forEach((n) => voice(t, n + 12, STEP * 4, { kind: 'pulse', vol: 0.012, cutoff: 1100, attack: 0.02 }));
  // basse
  if (inBar === 0) voice(t, chord[0] - 12, STEP * 6, { kind: 'triangle', vol: 0.11, cutoff: 600 });
  if (inBar === 7 && rnd() < 0.7) voice(t, chord[0] - 12 + (rnd() < 0.5 ? 7 : 12), STEP * 2, { kind: 'triangle', vol: 0.08, cutoff: 600 });
  if (inBar === 10) voice(t, chord[0] - 12, STEP * 4, { kind: 'triangle', vol: 0.09, cutoff: 600 });
  // batterie feutrée (boom-bap lent)
  if (inBar === 0 || inBar === 10 || (inBar === 7 && rnd() < 0.3)) drum(t, 'kick');
  if (inBar === 4 || inBar === 12) drum(t, 'snare');
  if (inBar % 2 === 0) drum(t, inBar === 14 && rnd() < 0.4 ? 'hatO' : 'hat');
  // mélodie : motif répété, varié de temps en temps
  const mi = (bar % 2) * 16 + inBar;
  for (const n of motif) if (n.i === mi && !(bar % 8 >= 6 && rnd() < 0.5)) voice(t, degToNote(n.deg), STEP * n.len * 1.6, { kind: 'pulse', vol: 0.03, cutoff: 1800, attack: 0.015, vib: 12 });
}

function tick() {
  const c = ac();
  if (nextTime < c.currentTime - 0.2) nextTime = c.currentTime + 0.05; // rattrapage après une pause
  while (nextTime < c.currentTime + 0.25) {
    const swing = step % 2 ? STEP * (mood === 'calm' ? SWING : MOODS[mood].swing || 0) : 0;
    schedule(step, nextTime + swing);
    nextTime += STEP; step++;
    if (step >= (MOODS[mood].bar || 16)) {
      step = 0;
      bar++; if (wanted !== mood) applyMood();
      if (bar % 8 === 0) { prog = PROGS[Math.floor(rnd() * PROGS.length)]; motif = makeMotif(); }
      else if (bar % 4 === 0 && rnd() < 0.5) motif = makeMotif();
    }
  }
}

export function startMusic() {
  if (playing) return;
  const c = ac(); chain(); applyMood();
  playing = true;
  out.gain.cancelScheduledValues(c.currentTime); out.gain.setTargetAtTime(1, c.currentTime, 1.2); // fondu d'entrée
  if (!motif.length) motif = makeMotif();
  nextTime = c.currentTime + 0.1; step = 0;
  timer = setInterval(tick, 60);
}
export function stopMusic() {
  if (!playing) return;
  playing = false; clearInterval(timer);
  const c = ac(); out.gain.setTargetAtTime(0, c.currentTime, 0.4);
}
export const musicOn = () => localStorage.getItem('nuzlol-music') !== '0';
export function setMusicOn(v) { localStorage.setItem('nuzlol-music', v ? '1' : '0'); if (v && !isMuted()) startMusic(); else stopMusic(); }

// démarre au premier clic (les navigateurs bloquent l'audio avant)
document.addEventListener('pointerdown', () => { if (musicOn() && !isMuted()) startMusic(); }, { once: true });
addEventListener('nuzlol-mute', (e) => { if (e.detail) stopMusic(); else if (musicOn()) startMusic(); });
// moins de bruit quand l'onglet est caché
document.addEventListener('visibilitychange', () => { if (!out) return; const c = ac(); out.gain.setTargetAtTime(document.hidden ? 0.0001 : playing ? 1 : 0, c.currentTime, 0.5); });
