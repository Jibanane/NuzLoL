// Moteur audio partagé : un contexte, une réverbération douce, deux bus (sons / musique) avec leur volume.
let ctx = null;
let nodes = null;
const LS = (k, d) => { const v = localStorage.getItem(k); return v == null ? d : Number(v); };
export const vol = { sfx: LS('nuzlol-vol-sfx', 0.7), music: LS('nuzlol-vol-music', 0.35), cine: LS('nuzlol-vol-cine', 0.8) };

export function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
    master.connect(comp).connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 2.6, 2.4);
    const verbGain = ctx.createGain(); verbGain.gain.value = 0.32;
    verb.connect(verbGain).connect(master);
    const sfx = ctx.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
    const music = ctx.createGain(); music.gain.value = vol.music; music.connect(master);
    const sfxVerb = ctx.createGain(); sfxVerb.gain.value = 0.5; sfxVerb.connect(verb); sfx.connect(sfxVerb);
    const musicVerb = ctx.createGain(); musicVerb.gain.value = 0.55; musicVerb.connect(verb); music.connect(musicVerb);
    // cinématiques (capture, mort, niveau, évolution…) : leur propre volume
    const cine = ctx.createGain(); cine.gain.value = vol.cine; cine.connect(master);
    const cineVerb = ctx.createGain(); cineVerb.gain.value = 0.5; cineVerb.connect(verb); cine.connect(cineVerb);
    nodes = { master, verb, sfx, music, cine };
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export const bus = (name) => { ac(); return nodes[name]; };

export function setVolume(name, v) {
  vol[name] = Math.max(0, Math.min(1, v));
  localStorage.setItem(`nuzlol-vol-${name}`, String(vol[name]));
  if (nodes) nodes[name].gain.setTargetAtTime(vol[name], ctx.currentTime, 0.05);
}

// réponse impulsionnelle synthétique (salle douce)
function impulse(c, seconds, decay) {
  const len = Math.floor(c.sampleRate * seconds);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 200 ? i / 200 : 1);
  }
  return b;
}

let noiseBuf = null;
export function noiseBuffer() {
  const c = ac();
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
