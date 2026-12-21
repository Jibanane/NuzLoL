// Intro de bienvenue : le laboratoire du Professeur Claude, la musique d'intro et le choix du starter
// parmi trois balls. Chaque starter arrive avec un skin et sa réplique de sélection du jeu (chargée en direct).
import { sfx, burst } from '/fx.js';
import { ac, bus } from '/audio.js';
import { startIntroMusic, stopIntroMusic } from '/intromusic.js';
import { spriteUrl } from '/sprites.js';

// Clawd en blouse de scientifique : o = orange, k = yeux, g = lunettes, w = blouse, s = ombre de blouse, b = stylo
const PROF = [
  '..oooooooo..',
  '..gkgoogkg..',
  'wwwwwoowwwww',
  'wswbwoowswww',
  '..wwsoowsw..',
  '..wwwoowww..',
  '..o.o..o.o..',
  '..o.o..o.o..',
];
const PROF_PAL = { o: '#d97757', k: '#1f1e1d', g: '#9ca3af', w: '#f8fafc', s: '#cbd5e1', b: '#3b82f6' };

function drawProf(cv, t, talking) {
  const k = 12; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
  const blink = (t % 3400) < 130; const hop = talking ? Math.round(Math.abs(Math.sin(t / 110)) * 1) : 0;
  const rows = PROF.map((r, i) => (i === 1 && blink ? r.replace(/k/g, 'o') : r));
  // ombre au sol
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(2 * k, (rows.length + 0.3) * k, 8 * k, k * 0.6);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; g.fillStyle = PROF_PAL[ch]; g.fillRect(x * k, (y - hop) * k + k, k, k); }));
}

// petit « bip » de dialogue (original)
function blip(n) {
  try {
    const c = ac(); const t = c.currentTime; const o = c.createOscillator(); const g = c.createGain();
    o.type = 'square'; o.frequency.value = 520 + (n % 5) * 40; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(bus('sfx')); o.start(t); o.stop(t + 0.06);
  } catch { /* audio indisponible */ }
}

// réplique de sélection du champion : client LoL (CommunityDragon) en français, sinon en anglais
function voiceline(id) {
  if (!id) return;
  const urls = [`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/fr_fr/v1/champion-choose-vo/${id}.ogg`,
    `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-choose-vo/${id}.ogg`];
  const vol = Number(localStorage.getItem('nuzlol-vol-sfx') ?? 0.7);
  if (localStorage.getItem('nuzlol-mute') === '1') return;
  const tryAt = (i) => { if (i >= urls.length) return; const a = new Audio(urls[i]); a.volume = Math.min(1, 0.4 + vol * 0.6); a.addEventListener('error', () => tryAt(i + 1), { once: true }); a.play().catch(() => tryAt(i + 1)); };
  tryAt(0);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * opts : { champs, getState, api, img, loadArt(key, skin), loadSkins(key), ballSvg(i), defaultName, preview, onDone }
 */
export function runIntro(opts) {
  const { champs, getState, api, img, loadArt, splashArt, loadSkins, ballSvg, preview, classFr = {}, classBeats = {} } = opts;
  document.getElementById('intro')?.remove();
  const root = document.createElement('div'); root.id = 'intro';
  root.innerHTML = `<div class="in-lab"><div class="in-wall"></div><div class="in-floor"></div><div class="in-shelf l"></div><div class="in-shelf r"></div><div class="in-window"></div></div>
    <div class="in-title"><div class="in-logo"><span>Nuz</span><b>LoL</b></div><div class="in-press">Clique pour commencer</div></div>
    <canvas class="in-prof" width="144" height="120"></canvas>
    <div class="in-table"><div class="in-balls"></div></div>
    <div class="in-reveal"></div>
    <div class="in-box hidden"><b class="in-who">Professeur Claude</b><div class="in-text"></div><i class="in-next">▼</i></div>
    <button class="in-skip">Passer</button>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  const prof = $('.in-prof'); let talking = false; let raf = 0;
  const loop = (t) => { raf = requestAnimationFrame(loop); drawProf(prof, t, talking); };
  raf = requestAnimationFrame(loop);
  let ended = false;
  const finish = () => {
    if (ended) return; ended = true; stopIntroMusic(); root.classList.add('out'); cancelAnimationFrame(raf);
    setTimeout(() => { root.remove(); opts.onDone?.(); }, 700);
  };
  $('.in-skip').addEventListener('click', (e) => { e.stopPropagation(); if (preview || getState()?.run?.status === 'active') finish(); else skipToBalls(); });
  let skipToBalls = () => {};

  // dialogue : machine à écrire, clic ou Entrée pour avancer
  const box = $('.in-box'); const txt = $('.in-text');
  let skipped = false; let pending = null;
  function say(text) {
    if (skipped) return Promise.resolve();
    return new Promise((resolve) => {
      pending = () => { clearInterval(iv); root.removeEventListener('click', next); removeEventListener('keydown', next); resolve(); };
      box.classList.remove('hidden'); talking = true; let i = 0; let done = false; txt.textContent = '';
      const iv = setInterval(() => { i++; txt.textContent = text.slice(0, i); if (i % 3 === 0 && text[i - 1] !== ' ') blip(i); if (i >= text.length) { clearInterval(iv); done = true; talking = false; box.classList.add('ready'); } }, 26);
      const next = (e) => {
        if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return;
        if (e.target.closest?.('input,button,.in-ball')) return;
        e.preventDefault?.();
        if (!done) { clearInterval(iv); txt.textContent = text; done = true; talking = false; box.classList.add('ready'); return; }
        root.removeEventListener('click', next); removeEventListener('keydown', next); box.classList.remove('ready'); sfx.click(); resolve();
      };
      setTimeout(() => { root.addEventListener('click', next); addEventListener('keydown', next); }, 50);
    });
  }
  function askName(def) {
    if (skipped) return Promise.resolve(def || 'Dresseur');
    return new Promise((resolve) => {
      pending = () => resolve(def || 'Dresseur');
      box.classList.remove('hidden'); txt.innerHTML = `<div class="in-name"><input maxlength="24" placeholder="Ton nom de dresseur" value="${esc(def)}"><button class="primary">C'est moi !</button></div>`;
      const inp = txt.querySelector('input'); inp.focus(); inp.select();
      const ok = () => { const v = inp.value.trim() || 'Dresseur'; sfx.click(); resolve(v.slice(0, 24)); };
      txt.querySelector('button').addEventListener('click', ok); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // écran titre : un clic débloque le son et lance la musique
  $('.in-title').addEventListener('click', async () => {
    $('.in-title').classList.add('gone'); sfx.open(); startIntroMusic();
    root.classList.add('lab'); await wait(900);
    prof.classList.add('in'); await wait(700);
    await story();
  }, { once: true });

  async function story() {
    let state = getState(); let name = state?.run?.trainer || opts.defaultName || '';
    const fresh = !preview && (!state?.run || state.run.status === 'starter');
    skipToBalls = () => { if (!fresh || skipped) return; skipped = true; box.classList.add('hidden'); pending?.(); };
    await say('Bonjour ! Bienvenue dans le monde de NuzLoL !');
    await say('Je m\'appelle Claude, mais tout le monde ici m\'appelle le Professeur Claude.');
    await say('Ce monde est peuplé de champions. Certains les combattent, d\'autres les capturent pour gravir la grande montagne des rangs.');
    await say('Mais attention : ici, chaque champion n\'a qu\'une seule vie. S\'il tombe au combat, il ne revient jamais.');
    if (!state?.run) {
      await say('Au fait, comment t\'appelles-tu ?');
      name = await askName(name);
    }
    await say(`${name || 'Dresseur'} ! Quel joli nom. Ton aventure vers le sommet commence aujourd'hui.`);
    await say('Sur cette table, il y a trois balls. Chacune renferme un champion. Choisis bien : ce sera ton tout premier compagnon !');
    box.classList.add('hidden'); skipped = false;
    await balls(name || 'Dresseur');
  }

  let ballsStarted = false;
  async function balls(name) {
    if (ballsStarted) return; ballsStarted = true;
    box.classList.add('hidden');
    let state = getState();
    let choices;
    if (!preview && !state?.run) {
      await api('/api/run/new', { trainer: name }).catch(() => null);
      for (let i = 0; i < 50 && !getState()?.run?.pending?.starter; i++) await wait(100);
      state = getState();
    }
    const real = !preview && state?.run?.status === 'starter' && state.run.pending?.starter;
    if (real) choices = state.run.pending.starter.choices.slice(0, 3);
    else { const keys = Object.keys(champs); choices = champs.Akali ? ['Akali'] : []; while (choices.length < 3) { const k = keys[Math.floor(Math.random() * keys.length)]; if (!choices.includes(k)) choices.push(k); } }
    // un skin pour chaque starter (tiré une fois, sans les chromas)
    const skins = {};
    await Promise.all(choices.map(async (k) => { const list = ((await loadSkins(k).catch(() => null)) || []).filter((x) => x.num > 0); skins[k] = list.length ? list[Math.floor(Math.random() * list.length)] : { num: 0, name: 'Classique' }; }));
    root.classList.add('table'); prof.classList.add('aside');
    const wrap = $('.in-balls');
    // les 3 places existent dès le départ (invisibles) : les balls apparaissent de gauche à droite sans rien décaler
    const balls = [0, 1, 2].map((i) => {
      const b = document.createElement('button'); b.className = 'in-ball wait'; b.dataset.i = i; b.innerHTML = ballSvg(0); wrap.append(b);
      b.addEventListener('click', () => open(i));
      b.addEventListener('pointerenter', () => { if (!b.classList.contains('wait')) sfx.hover?.(); });
      return b;
    });
    for (let i = 0; i < 3; i++) { await wait(i ? 380 : 500); balls[i].classList.remove('wait'); sfx.click3?.(); }
    const reveal = $('.in-reveal');
    let busy = false;
    const opened = new Set();
    async function open(i) {
      if (busy) return; busy = true;
      const k = choices[i]; const c = champs[k] || { name: k }; const sk = skins[k];
      const b = wrap.children[i];
      const first = !opened.has(i); // la voiceline ne se joue qu'à la première ouverture de la ball
      if (!opened.has(i)) {
        b.classList.add('wobble'); sfx.shake?.(); await wait(1100);
        b.classList.remove('wobble');
        const r = b.getBoundingClientRect(); burst({ x: r.left + r.width / 2, y: r.top + r.height / 2, n: 70, star: true });
        root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 450); sfx.capture?.();
        // la ball laisse place au champion : sprite 2.5D (ou portrait pixelisé) devant le splash de son skin
        const sp = spriteUrl(k);
        b.classList.add('opened'); opened.add(i);
        b.innerHTML = `<span class="in-tile" style="--sp:url('${splashArt(k, sk.num)}')">${sp ? `<img class="in-sprite" src="${sp}" alt="">` : `<img class="in-sprite pixfb" src="${img(k)}" alt="">`}</span><span class="in-nm">${esc(c.name)}</span>`;
      } else sfx.open();
      reveal.innerHTML = `<div class="in-card" style="--art:url('${loadArt(k, sk.num)}')"><div class="in-art"></div><button class="in-x" title="Fermer" aria-label="Fermer">✕</button>
        <div class="in-foot"><div class="in-info"><img src="${img(k)}" alt=""><div><b>${esc(c.name)}</b><span>${esc(c.title || '')}</span><em>Skin : ${esc(sk.name)}</em></div></div>
        <div class="in-acts"><button class="primary in-pick">Je te choisis !</button></div></div></div>`;
      reveal.classList.add('on'); if (first) setTimeout(() => voiceline(c.id), 350);
      const close = (e) => { e?.stopPropagation(); sfx.close(); reveal.classList.remove('on'); reveal.removeEventListener('click', outside); busy = false; };
      // clic à côté de la fiche = fermer
      const outside = (e) => { if (!e.target.closest('.in-card')) close(e); };
      reveal.querySelector('.in-x').addEventListener('click', close);
      setTimeout(() => reveal.addEventListener('click', outside), 50);
      reveal.querySelector('.in-pick').addEventListener('click', async (e) => {
        e.stopPropagation(); reveal.removeEventListener('click', outside); reveal.querySelector('.in-pick').disabled = true; sfx.capture?.();
        if (real) await api('/api/run/starter', { key: k, skin: sk.num || null }).catch(() => null);
        reveal.classList.remove('on'); root.classList.remove('table'); prof.classList.remove('aside');
        await say(`Excellent choix ! ${c.name} a l'air d'être fait pour toi.`);
        await say('Prends bien soin de lui. Capture d\'autres champions, grimpe la montagne… et reviens me voir au sommet !');
        finish();
      });
    }
  }
  return { close: finish };
}
