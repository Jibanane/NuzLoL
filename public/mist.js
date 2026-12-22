// Brume noire côté interface : panneau de suivi, tutoriel, cinématiques et section de la console admin.
import { edge, skinOf } from '/stages.js';
import { ico, itemIco } from '/icons.js';
import { voiceline } from '/voice.js';
import { VIEGO, VIEGO_PAL } from '/viego.js';

// ---------- textes du tutoriel (à réécrire ici) ----------
// {corrompus} est remplacé par « Ahri et Garen sont corrompus. »
const TUTO_TEXT = [
  { title: 'World Event : la Brume noire', text: 'Viego, le World Boss, s\'empare de la montagne pour 3 parties. Le PC est fermé jusqu\'à son départ.' },
  { title: 'Tes champions corrompus', text: '{corrompus}Gagne avec un corrompu pour le guérir. Il reçoit un fragment d\'Isolde, qui le sauvera de sa prochaine défaite.' },
  { title: 'La jauge de brume', text: 'Elle monte quand tu perds, et quand tu joues un champion qui n\'est pas corrompu. Garde-la le plus bas possible.' },
  { title: 'Le World Boss', text: 'Viego débarque pour la 3e partie. Plus la jauge est haute, moins tu choisis ton champion.',
    cards: [['w', 'Jauge 0', 'Tu joues qui tu veux'], ['m', 'Jauge 1', 'Un corrompu, au choix'], ['m', 'Jauge 2', 'Un corrompu parmi deux'], ['l', 'Jauge 3 et plus', 'Un corrompu imposé']] },
  { title: 'La récompense', text: 'Gagne les 3 parties avec un champion corrompu à chaque fois, et Viego lui-même rejoint ton équipe.',
    cards: [['w', 'Jauge 0', 'La Lame du roi déchu, et les fragments restent'], ['m', 'Jauge 1', 'La Lame aussi, mais Viego enlève 1 champion pour 1 partie'], ['l', 'Jauge 2 et plus', 'Rien, et Viego enlève autant de champions que la jauge, pour autant de parties']] },
];

// ---------- texture de brume ----------
// Bruit doux qui se répète sans couture, calculé une fois, utilisé par toutes les fenêtres de l'événement (variable CSS --fogtex).
function fogTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); const d = x.createImageData(size, size);
  const layer = (cells) => { const v = Float32Array.from({ length: cells * cells }, Math.random); const at = (i, j) => v[(j % cells) * cells + (i % cells)]; const sm = (q) => q * q * (3 - 2 * q);
    return (px, py) => { const fx = (px / size) * cells, fy = (py / size) * cells, i = Math.floor(fx), j = Math.floor(fy), u = sm(fx - i), w = sm(fy - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w; }; };
  const L = [[3, 0.5], [6, 0.27], [12, 0.14], [24, 0.09]].map(([n, k]) => [layer(n), k]);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const n = L.reduce((a, [f, k]) => a + f(px, py) * k, 0); const o = (py * size + px) * 4;
    d.data[o] = 150; d.data[o + 1] = 240; d.data[o + 2] = 205; d.data[o + 3] = Math.max(0, Math.min(255, (n - 0.4) * 620));
  }
  x.putImageData(d, 0, 0); document.documentElement.style.setProperty('--fogtex', `url(${c.toDataURL()})`);
}
export const MIST_TOP = '<div class="mist-top" aria-hidden="true"><div class="mfx"><i></i><i></i></div></div>'; // la bordure de la Brume : elle coule du haut de la fenêtre
export const FOG = '<div class="mfx" aria-hidden="true"><i></i><i></i></div>';
// jauge : un tube de brume, qui se remplit de « from » à « to »
export function gaugeTube(from, to) {
  const max = Math.max(5, to); const pc = (n) => `${(100 * n) / max}%`;
  return `<div class="gtube g${Math.min(3, to)} ${to > from ? 'rise' : ''}" style="--from:${pc(from)};--to:${pc(to)}" role="img" aria-label="Jauge de brume : ${to}"><i></i>${Array.from({ length: max - 1 }, (_, i) => `<s style="left:${pc(i + 1)}"></s>`).join('')}</div>`;
}

// ---------- mots expliqués ----------
// Surligne les mots importants d'un texte (terms, dans worlds-info.js), une fois chacun par page. Le survol ouvre leur explication.
export function markTerms(text, terms = [], esc = (x) => x) {
  const list = [...terms].sort((a, b) => b[0].length - a[0].length); if (!list.length) return text;
  const done = new Set(); const safe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(?<![\\p{L}])(${list.map(([w]) => safe(w)).join('|')})(?![\\p{L}])`, 'gu'), (w) => {
    const tip = list.find(([x]) => x === w)[1]; if (done.has(tip)) return w; done.add(tip);
    return `<b class="wt-term" tabindex="0" data-mtip="term" data-tip="${esc(tip.includes('|') ? `info:${tip}` : tip)}">${w}</b>`;
  });
}

// ---------- fenêtre de tutoriel ----------
// Partagée par tous les World Events : steps = [{title, text, cards?}], vis = une illustration par page, color = teinte de l'event.
export function tutoWindow({ steps, vis, sfx, esc, type = null, color = null, terms = [], onPage = null }) {
  document.getElementById('weTuto')?._close();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return new Promise((done) => {
    const m = document.createElement('div'); m.id = 'weTuto'; if (color) { m.className = 'we'; m.style.setProperty('--wc', color); } m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Tutoriel du World Event');
    m.innerHTML = `<div class="wt-veil">${FOG}</div><div class="wt-box ${type ? skinOf(type) : ''}"><div class="wt-fog">${FOG}<div class="wt-glow"></div></div>${Array.from({ length: 10 }, (_, n) => `<span class="wt-ash" style="left:${5 + n * 10}%;animation-delay:${-n * 0.83}s;animation-duration:${6 + (n * 7) % 5}s"></span>`).join('')}${type ? edge(type) : ''}<div class="wt-page"></div>
      <div class="wt-nav"><button class="wt-b" data-wt="end">Passer</button><div class="wt-dots">${steps.map((s, n) => `<button data-wt="${n}" aria-label="${esc(s.title)}"></button>`).join('')}</div><button class="wt-b" data-wt="prev">Retour</button><button class="wt-b main" data-wt="next">Suivant</button></div></div>`;
    const box = m.querySelector('.wt-box'), page = m.querySelector('.wt-page'), $w = (k) => m.querySelector(`[data-wt="${k}"]`);
    let i = 0, busyPage = false, over = null;
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); };
    const close = () => { if (m.classList.contains('out')) return; removeEventListener('keydown', key); sfx.mistClose(); m.classList.add('out'); setTimeout(() => { m.remove(); done(); }, still ? 0 : 480); };
    const draw = () => {
      const s = steps[i];
      page.innerHTML = `<div class="wt-vis v${i}">${vis[i]}</div><h3>${s.title}</h3><p>${markTerms(s.text, terms, esc)}</p>${s.cards ? `<div class="wt-cards">${s.cards.map(([cls, t, x], n) => `<div class="${cls}" style="--n:${n}"><b>${t}</b><span>${x}</span></div>`).join('')}</div>` : ''}`;
      m.querySelectorAll('.wt-dots button').forEach((b, n) => b.classList.toggle('on', n <= i));
      $w('prev').style.visibility = i ? '' : 'hidden'; $w('next').textContent = i === steps.length - 1 ? 'Compris' : 'Suivant';
      const at = i; setTimeout(() => { if (i === at && m.isConnected && !m.classList.contains('out')) onPage?.(at); }, 250);
    };
    // la page se dissout dans la brume, la suivante en sort
    const go = (n) => {
      if (n >= steps.length) return close(); if (n < 0 || n === i || busyPage) return;
      busyPage = true; sfx.mistPage(); box.classList.add('turn');
      setTimeout(() => { i = n; draw(); box.classList.remove('turn'); busyPage = false; }, still ? 0 : 260);
    };
    m.addEventListener('click', (e) => { const a = e.target.closest('[data-wt]')?.dataset.wt; if (a) { if (a === 'end') close(); else go(a === 'next' ? i + 1 : a === 'prev' ? i - 1 : Number(a)); } });
    m.addEventListener('pointerover', (e) => { const h = e.target.closest('.wt-b, .wt-dots button, .wt-cards > div, .wt-vis > *'); if (h && h !== over) sfx.mistHover(); over = h; });
    // une lueur suit la souris dans la brume
    box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(); box.style.setProperty('--mx', `${e.clientX - r.left}px`); box.style.setProperty('--my', `${e.clientY - r.top}px`); });
    addEventListener('keydown', key); m._close = close; draw(); document.body.append(m); sfx.mistPage(); $w('next').focus({ preventScroll: true });
  });
}

const MODE_TXT = {
  free: 'La brume n\'a aucune prise sur ton équipe : joue le champion que tu veux.',
  corrupted: 'Tu dois jouer un champion corrompu, au choix.',
  duel: 'La roue a désigné deux corrompus : joue l\'un des deux.',
  forced: 'La roue t\'impose ce corrompu.',
};
export const CORRUPT_TIP = 'info:Corrompu|Viego murmure à son oreille. Gagne une partie avec lui pour briser l\'emprise : un fragment d\'Isolde le protégera.';
export const FRAG_TIP = 'info:Fragment d\'Isolde|La brume ne peut ni le corrompre ni l\'emporter. S\'il perd, le fragment se brisera à sa place.';
const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
// ce qui arrive si l'événement se termine avec cette jauge
export function mistEnding(g) {
  if (g === 0) return { cls: 'win', title: 'Viego est repoussé', text: 'Lame du roi déchu, et les fragments d\'Isolde restent. Trois victoires avec des corrompus ? Viego te rejoint.' };
  if (g === 1) return { cls: 'mid', title: 'Viego est repoussé de justesse', text: 'Lame du roi déchu, mais les fragments disparaissent et 1 champion est enlevé pour 1 partie.' };
  return { cls: 'lose', title: 'Viego l\'emporte', text: `Aucune récompense, les fragments disparaissent et ${g} champions sont enlevés pour ${g} parties. Les porteurs de fragment sont protégés, et il t'en reste toujours au moins un.` };
}

export function createMist({ champId, trophies, busy, terms, play, esc, img, cname, cine, sfx, burst, showWheel, toast, state }) {
  const pic = (k, cls = '', tag = '') => `<span class="mpic ${cls}" data-action="detail" data-key="${esc(k)}"><img src="${img(k)}" alt=""><b>${esc(cname(k))}</b>${tag ? `<small>${esc(tag)}</small>` : ''}</span>`;
  fogTexture();
  const list = (ks, last = 'et') => { const n = ks.map(cname); return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${last} ${n.at(-1)}` : n[0] || ''; };

  // ---------- jauge ----------
  // dernière valeur montrée au joueur : la jauge du panneau ne bouge qu'une fois les animations de fin de partie passées
  let shown = null;
  function gaugeNow(w) {
    const id = w.since, first = shown?.id !== id; const to = !first && busy() ? shown.g : w.gauge; const from = first ? to : shown.g;
    if (!first && to > from) { sfx.gauge(to); shown.rise = { from, to, until: performance.now() + 1800 }; }
    if (first) shown = { id }; shown.g = to;
    const rise = shown.rise && shown.rise.to === to && performance.now() < shown.rise.until ? shown.rise.from : to;
    return { from: rise, to };
  }

  // ---------- le récit ----------
  // Raconte où on en est, et ce que risque le joueur, sans un seul chiffre de règle.
  function story(run, bad) {
    const w = run.world; const b = (ks, last) => `<b>${esc(list(ks, last))}</b>`; const many = bad.length > 1;
    if (w.phase === 'viego') {
      const { mode, keys } = w.choice;
      return ['Viego est descendu de son trône de brume, sa lame à la main.', {
        free: 'La brume n\'a aucune prise sur ton équipe. Choisis librement qui ira le défier.',
        corrupted: 'Il veut voir l\'un des siens se battre : envoie un champion corrompu.',
        duel: `Il a pointé sa lame vers ${b(keys)}. Un seul ira se battre, à toi de dire lequel.`,
        forced: `Il a déjà choisi pour toi. Ce sera ${b(keys)}, et personne d'autre.`,
      }[mode], w.turns.length === 2 && w.turns.every((t) => t.win && t.kind === 'corrupted') && bad.length ? `Tu lui as déjà repris deux champions. Gagne encore avec ${bad.length > 1 ? 'un corrompu' : b(bad.map((c) => c.key))}, et le roi pliera le genou.` : w.gauge <= 1 ? 'Repousse-le, et sa lame sera à toi.' : 'La brume est trop épaisse : quoi qu\'il arrive, il ne repartira pas les mains vides.'];
    }
    const t = w.turns.at(-1); const k = t && `<b>${esc(cname(t.key))}</b>`;
    const past = !t ? 'La brume a tout avalé, et une voix s\'est glissée dans ton équipe.'
      : t.kind === 'corrupted' ? (t.win ? `${k} a échappé à la brume, un fragment d'Isolde serré contre le cœur.` : `La brume a emporté ${k}. Son spectre dérive désormais autour de la montagne.`)
        : t.win ? `${k} a gagné, mais Viego a profité du combat pour s'emparer des autres.` : run.champions[t.key]?.status === 'dead' ? `La brume a emporté ${k} et s'est refermée derrière son spectre.` : `Le fragment d'Isolde s'est brisé pour sauver ${k}.`;
    const now = bad.length ? `${b(bad.map((c) => c.key))} ${many ? 'n\'entendent' : 'n\'entend'} plus que Viego. Gagne avec ${many ? 'l\'un d\'eux' : 'ce champion'}, et la brume lâchera prise.` : 'Plus personne n\'entend l\'appel de Viego, mais il cherche encore une faille.';
    return [past, now, `Si tu ${bad.length ? `${many ? 'les' : 'l\''}${many ? ' ' : ''}abandonnes, ou si tu tombes` : 'tombes'}, elle s'épaissira et d'autres succomberont.${w.game ? ' Viego arrive juste après.' : ''}`];
  }

  // ---------- la frise : l'ascension vers Viego ----------
  const flame = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.5-6.5C10.5 8.5 12 6 12 2z" fill="currentColor"/><path d="M12 11c.6 2 2.6 2.8 2.6 5.2a2.6 2.6 0 0 1-5.2 0C9.4 14 11.5 13.5 12 11z" fill="#ecfdf5" opacity=".85"/></svg>';
  const viegoSvg = (here) => `<svg class="mt-viego ${here ? 'here' : ''}" viewBox="0 0 17 17" shape-rendering="crispEdges" aria-hidden="true">${VIEGO.map((row, y) => [...row].map((ch, x) => (ch === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${here ? VIEGO_PAL[ch] : ch === 'e' ? '#a7f3d0' : '#031c18'}"/>`)).join('')).join('')}</svg>`;
  const RIDGE = [[0, 222], [70, 206], [140, 196], [215, 204], [300, 176], [395, 182], [480, 158], [560, 168], [660, 130], [745, 138], [835, 112], [905, 140], [1000, 172]];
  const STOPS = [2, 6, 10]; // points de la crête où l'on s'arrête
  function trail(w) {
    const now = w.phase === 'viego' ? 2 : Math.min(1, w.game); const pts = (a) => a.map((p) => p.join(' ')).join(' L');
    const nodes = ['La première nuit', 'La deuxième nuit', 'Viego'].map((n, i) => {
      const [x, y] = RIDGE[STOPS[i]]; const t = w.turns[i]; const st = t ? (t.win ? 'won' : 'lost') : i === now ? 'on' : 'next';
      const sub = t ? (t.win ? `${esc(cname(t.key))} a vaincu` : `${esc(cname(t.key))} a perdu`) : i === 2 ? 'World Boss' : i === now ? 'C\'est maintenant' : i < now ? '' : 'À venir';
      return `<li class="${st} ${i === 2 ? 'boss' : ''}" style="left:${x / 10}%;top:${y}px">${i === 2 ? viegoSvg(w.phase === 'viego') : `<span class="mt-lamp">${t ? `<img src="${img(t.key)}" alt="">` : flame}</span>`}<b>${n}</b><small>${sub}</small></li>`;
    }).join('');
    return `<div class="mtrail" style="--thick:${Math.min(1, 0.4 + w.gauge * 0.15)}"><svg class="mt-land" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 150 L120 110 L230 138 L370 70 L470 104 L610 44 L720 92 L860 30 L1000 96 L1000 260 L0 260Z" fill="#0a2f2b" opacity=".55"/>
      <defs><linearGradient id="mtGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04201d"/><stop offset=".55" stop-color="#051a19"/><stop offset="1" stop-color="#071a1f" stop-opacity="0"/></linearGradient></defs><path d="M${pts(RIDGE)} L1000 260 L0 260Z" fill="url(#mtGround)"/><path d="M${pts(RIDGE)}" class="mt-path"/><path d="M${pts(RIDGE.slice(0, STOPS[now] + 1))}" class="mt-path lit"/></svg>${FOG}<ol>${nodes}</ol></div>`;
  }

  // ---------- panneau de suivi ----------
  // à l'horizon, rien ne s'affiche : c'est au joueur de remarquer la brume
  function panel(run, { compact = false } = {}) {
    const w = run.world; if (w?.type !== 'mist' || w.phase === 'horizon') return '';
    const bad = Object.values(run.champions).filter((c) => c.status === 'team' && c.corrupted).sort((a, b) => a.link - b.link);
    if (compact) return `<button class="mistbar" data-action="goEvent">${FOG}<b>World Event</b><span>${w.phase === 'viego' ? 'Viego, le World Boss, t\'attend au sommet' : 'La Brume noire recouvre la montagne'}</span>${gaugeTube(w.gauge, w.gauge)}</button>`;
    const g = gaugeNow(w);
    const tale = story(run, bad);
    const must = w.phase === 'viego' && ['duel', 'forced'].includes(w.choice.mode) ? w.choice.keys : [];
    return `<section class="panel mistpanel ph-${w.phase}">${FOG}${MIST_TOP}<div class="mhead"><div class="mtitle"><h2>World Event</h2><p>La Brume noire</p></div>
        <div class="mgauge g${Math.min(3, g.to)}"><div class="mgl"><span>Jauge de brume</span><b>${g.to}</b><button class="mhelp" data-action="mistTuto" aria-label="Revoir l'explication du World Event" title="Comment ça marche ?">?</button></div>${gaugeTube(g.from, g.to)}</div></div>
      ${trail(w)}
      <div class="mfoot"><div class="mstory"><p>${tale[0]}</p><p>${tale.slice(1).join(' ')}</p></div><div class="mside">${must.length ? `<div class="mpics">${must.map((k) => pic(k, 'bad')).join('')}</div>` : ''}${trophies('mist')}</div></div></section>`;
  }

  // ---------- tutoriel ----------
  // S'ouvre à l'arrivée de la brume, et depuis le bouton « ? » du panneau. La promesse se résout à la fermeture.
  function tuto(run) {
    const bad = Object.values(run?.champions || {}).filter((c) => c.status === 'team' && c.corrupted).map((c) => c.key);
    const vis = [`<div class="wt-ico">${ico('mist')}</div>`, bad.length ? faces(bad, 'bad') : `<div class="wt-ico">${ico('fragment')}</div>`, gaugeTube(0, 3), `<div class="wt-ico">${viegoSvg(true)}</div>`, `<div class="wt-ico">${itemIco('ruinedBlade')}</div>`];
    const who = bad.length ? `${list(bad)} ${bad.length > 1 ? 'sont corrompus' : 'est corrompu'}. ` : '';
    return tutoWindow({ sfx, esc, vis, terms: terms(), steps: TUTO_TEXT.map((s) => ({ ...s, text: s.text.replace('{corrompus}', esc(who)) })), onPage: (n) => (n === 2 ? sfx.gauge(3) : null) });
  }

  // ---------- étiquettes des cartes ----------
  const badge = (c) => (c.status === 'kidnapped' && c.kidnappedBy === 'viego' ? `<span class="mbadge bad" data-mtip="bad" data-tip="info:Prisonnier de Viego|Il erre sur la montagne, l'esprit pris dans la brume. Viego le relâchera, guéri, dans ${pl(c.kidnapLeft, 'partie')}.">${ico('mist')} ${c.kidnapLeft} p.</span>`
    : c.status !== 'dead' && c.corrupted ? `<span class="mbadge bad" data-mtip="bad" data-tip="${CORRUPT_TIP}">${ico('mist')}</span>`
      : c.fragment && c.status !== 'dead' ? `<span class="mbadge frag" data-mtip="frag" data-tip="${FRAG_TIP}">${ico('fragment')}</span>` : '');

  // ---------- cinématiques ----------
  const scene = (cls, html, ms) => cine(`<div class="mfog"><i></i><i></i><i></i></div><div class="reveal">${html}</div>`, `mist ${cls}`, ms);
  const faces = (ks, cls = '') => `<div class="mfaces">${ks.map((k, i) => `<figure class="${cls}" style="--i:${i}"><img src="${img(k)}" alt=""><figcaption>${esc(cname(k))}</figcaption></figure>`).join('')}</div>`;
  async function onFx(e) {
    if (e.step === 'arrive') { const shut = await play('mist', 'arrive'); sfx.mist(); await scene('', `<div class="txt">La brume recouvre la montagne</div>${faces(e.keys, 'bad')}<div class="muted">${esc(list(e.keys))} ${e.keys.length > 1 ? 'sont corrompus' : 'est corrompu'} par Viego.</div>`, 4200); await tuto(state()); shut(); }
    else if (e.step === 'turn') {
      if (e.healed) { sfx.evolution(); burst({ n: 90, star: true, colors: ['#a7f3d0', '#67e8f9', '#fff'] }); await scene('heal', `${faces([e.key], 'frag')}<div class="txt">${esc(cname(e.key))} est guéri</div><div class="muted">Il porte un fragment d'Isolde : immunisé, et sauvé de sa prochaine défaite.</div>`, 3200); }
      if (e.gain || e.corrupted.length) {
        if (e.gain) sfx.gauge(e.gauge); else sfx.corrupt();
        await scene('', `<div class="txt">${e.gain ? 'La brume s\'épaissit' : 'La brume cherche une autre proie'}</div>${gaugeTube(e.gauge - e.gain, e.gauge)}${e.corrupted.length ? `${faces(e.corrupted, 'bad')}<div class="muted">${esc(list(e.corrupted))} ${e.corrupted.length > 1 ? 'succombent' : 'succombe'} à l'appel de Viego.</div>` : ''}`, 3600);
        if (shown) shown.g = e.gauge; // le panneau ne rejoue pas ce que la cinématique vient de montrer
      }
    } else if (e.step === 'viego') {
      const shut = await play('mist', 'boss'); sfx.viego(); setTimeout(() => voiceline(champId('Viego'), { bus: 'cine' }), 1300); if (e.gauge) setTimeout(() => sfx.gauge(e.gauge), 700); await scene('viego', `<div class="mking">${ico('crown')}</div><div class="mboss">World Boss</div><div class="txt">Viego débarque</div>${gaugeTube(0, e.gauge)}${e.corrupted?.length ? `${faces(e.corrupted, 'bad')}<div class="muted">Plus personne ne l'écoutait : il s'empare de ${esc(list(e.corrupted))}.</div>` : ''}<div class="muted">${MODE_TXT[e.mode]}</div>`, e.corrupted?.length ? 5000 : 3800);
      shut(); await draw(e);
    } else if (e.step === 'redraw') { toast('Champion imposé banni ou pris', e.keys[0], 'death', `Viego désigne ${list(e.keys)}.`); sfx.warn(); }
    else if (e.step === 'end') await ending(e);
    else if (e.step === 'empty') toast('La brume se lève', null, '', 'Plus personne à corrompre. Le PC est ouvert pour refaire ton équipe.');
  }
  // jauge 2 et plus : la roue désigne les corrompus
  async function draw(e) {
    if (!['duel', 'forced'].includes(e.mode)) return;
    let pool = e.pool;
    for (const [i, k] of e.keys.entries()) {
      if (pool.length > 1) await showWheel(pool.map((key) => ({ key, weight: 1 })), k, { title: 'La roue de Viego', sub: e.mode === 'duel' ? `Corrompu ${i + 1} sur 2 : tu choisiras entre les deux` : 'Il joue la dernière partie, pas de choix', label: e.mode === 'duel' ? 'Désigné par Viego' : 'Imposé par Viego' });
      pool = pool.filter((x) => x !== k);
    }
  }
  async function ending(e) {
    const end = mistEnding(e.gauge); const perfect = e.legendary || e.item;
    setTimeout(() => voiceline(champId('Viego'), { bus: 'cine', kind: perfect ? 'angry' : 'ban', champ: 'Viego' }), 900);
    if (e.gauge <= 1) { sfx.shinyCapture(); burst({ n: 180, star: true, colors: ['#a7f3d0', '#f5c542', '#fff'] }); } else sfx.viego();
    await scene(`end ${end.cls}`, `<div class="txt">${end.title}</div><div class="muted">Jauge finale : ${e.gauge}. La brume se lève, ton équipe est guérie.</div>
      ${e.blade ? `<div class="rcards"><div class="rcard" style="animation-delay:.6s">${itemIco('ruinedBlade')}<b>Lame du roi déchu</b><span>dans ton sac</span></div>${e.item ? `<div class="rcard" style="animation-delay:.9s">${itemIco(e.item)}<b>Honor Ball</b><span>Viego est déjà chez toi</span></div>` : ''}${e.fragments.length ? `<div class="rcard" style="animation-delay:1.1s">${ico('fragment')}<b>${pl(e.fragments.length, 'fragment')}</b><span>${esc(list(e.fragments))}</span></div>` : ''}</div>` : ''}
      ${e.kidnapped.length ? `${faces(e.kidnapped, 'bad')}<div class="muted">${esc(list(e.kidnapped))} ${e.kidnapped.length > 1 ? 'sont enlevés' : 'est enlevé'} pour ${pl(e.games, 'partie')}.</div>` : ''}`, 4800);
    (await play('mist', 'leave'))();
  }

  // ---------- console admin ----------
  function dev(S, sel) {
    const run = S.run; const w = run?.world;
    // un autre World Event est en cours : ses propres boutons sont juste en dessous, ceux de la brume n'y feraient rien
    if (w && w.type !== 'mist') return `<section class="mdev"><h4>${ico('mist')} World Event · Brume noire</h4><div class="mdl">Indisponible pendant un autre World Event.</div></section>`;
    const b = (op, label, extra = '') => `<button class="small" data-action="mist" data-op="${op}" ${extra}>${label}</button>`;
    const g = (who, win, label, off) => `<button class="small ${win ? 'ok' : 'ko'}" data-action="mistGame" data-who="${who}" data-win="${win}" ${off ? 'disabled' : ''}>${label}</button>`;
    const cs = run ? Object.values(run.champions).filter((c) => c.status === 'team').sort((x, y) => x.link - y.link) : [];
    const n = { corrupted: cs.filter((c) => c.corrupted).length, fragment: cs.filter((c) => c.fragment).length }; n.healthy = cs.length - n.corrupted - n.fragment;
    const captives = run ? Object.values(run.champions).filter((c) => c.kidnappedBy === 'viego').length : 0;
    const phase = !w ? 'Pas de brume' : { horizon: 'À l\'horizon (le joueur ne voit rien)', mist: `Sur la montagne · partie ${w.game + 1} sur 3`, viego: 'Viego est là · partie 3 sur 3' }[w.phase];
    const row = (who, label) => `<div class="mdr"><span>${label} <i>${n[who]}</i></span>${g(who, 1, 'Victoire', !n[who])}${g(who, 0, 'Défaite', !n[who])}</div>`;
    return `<section class="mdev"><h4>${ico('mist')} World Event · Brume noire</h4>
      <div class="mdstate"><b>${phase}</b>${w && w.phase !== 'horizon' ? `<span>Jauge <button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge - 1}" ${w.gauge ? '' : 'disabled'}>−</button><b>${w.gauge}</b><button class="small" data-action="mist" data-op="gauge" data-n="${w.gauge + 1}">+</button></span>` : ''}${captives ? `<span>${pl(captives, 'prisonnier')}</span>` : ''}</div>
      <div class="mdl">Aller à</div><div class="row">${b('start', 'Horizon', w ? 'disabled' : '')}${b('arrive', 'Arrivée de la brume', w && w.phase !== 'horizon' ? 'disabled' : '')}${b('viego', w?.phase === 'viego' ? 'Refaire le tirage' : 'Arrivée de Viego')}${b('stop', 'Annuler tout', w ? '' : 'disabled')}</div>
      <div class="mdl">Jouer une partie avec</div>
      ${!w || w.phase === 'horizon' ? `<div class="mdr"><span>N'importe qui</span>${g('any', 1, 'Victoire', !cs.length)}${g('any', 0, 'Défaite', !cs.length)}</div>` : row('corrupted', 'Un corrompu') + row('healthy', 'Un autre') + row('fragment', 'Un porteur de fragment')}
      <div class="mdl">Terminer tout de suite avec une jauge de</div><div class="row">${[0, 1, 2, 3, 4].map((x) => b('end', String(x), `data-n="${x}" title="${esc(mistEnding(x).text)}"`)).join('')}${b('end', 'Run parfaite', 'data-n="0" data-perfect="1" title="Trois victoires avec des corrompus : Viego rejoint l\'équipe"')}</div>
      <div class="mdl">Champion</div><select id="mistChamp">${cs.map((c) => `<option value="${esc(c.key)}" ${c.key === sel ? 'selected' : ''}>${esc(cname(c.key))}${c.corrupted ? ' · corrompu' : c.fragment ? ' · fragment' : ''}</option>`).join('')}</select>
      <div class="row">${b('corrupt', 'Corrompre / guérir', `data-champ="1" ${w && w.phase !== 'horizon' ? '' : 'disabled'}`)}${b('fragment', 'Donner / retirer un fragment', 'data-champ="1"')}${b('spectre', 'En faire un spectre', `data-champ="1" ${w ? '' : 'disabled'}`)}</div>
      <div class="mdl">Préparer</div><div class="row">${b('fill', 'Remplir l\'équipe')}${b('blade', run?.blade ? 'Désactiver la Lame' : 'Activer la Lame')}${b('free', 'Libérer les prisonniers', captives ? '' : 'disabled')}</div></section>`;
  }
  return { panel, badge, onFx, dev, tuto };
}
