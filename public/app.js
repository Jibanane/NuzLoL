// Interface du NuzLoL (sans framework).
import { veil, unveil, view, wheelWins, fallenOf } from '/veil.js';
import { sfx, burst, shakeScreen, isMuted, setMuted } from '/fx.js';
import { vol, setVolume } from '/audio.js';
import { musicOn, setMusicOn, setMood } from '/music.js';
import { ico, itemIco } from '/icons.js';
import { spriteUrl } from '/sprites.js';
import { voiceline } from '/voice.js';
import { createMist, CORRUPT_TIP, FRAG_TIP, FOG, MIST_TOP } from '/mist.js';
import { createWorlds, isWorld, isFirst } from '/worlds.js';
import { createArrival } from '/arrival.js';
import { edge, skinOf } from '/stages.js';
import { createRivals } from '/rivals.js';
import { createProfiles } from '/profile.js';
import { createItemUse } from '/useitem.js';
import { WIN_STEPS, winTier, winHeight, heightWins, trail } from '/climb.js';
import { THEMES as WORLD_THEMES, bossSvg } from '/bosses.js';
import { createPatchnote } from '/patchnote.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null;            // dernier état reçu
let champs = {};         // clé -> {name, title, tags}
let version = '16.24.1';
let tab = location.hash.slice(1) || 'mountain';
let wheelOpen = false;
let devOpen = localStorage.getItem('nuzlol-dev') === '1';
let detailKey = null; let honorMode = false; let dexArm = 0; let copyArm = 0;
let dexFilter = 'all';
let dexSearch = '';

const DD = 'https://ddragon.leagueoflegends.com/cdn';
const img = (key) => `${DD}/${version}/img/champion/${encodeURIComponent(key)}.png`;
const splash = (key, stage = 0) => `${DD}/img/champion/splash/${encodeURIComponent(key)}_${skinFor(key, stage)?.num ?? 0}.jpg`;
const itemImg = (id) => `${DD}/${version}/img/item/${id}.png`;
const cname = (key) => champs[key]?.name || key;
const POS_FR = { top: 'Top', jungle: 'Jungle', middle: 'Mid', bottom: 'ADC', utility: 'Support' };
const SOURCES = { starter: 'Starter', drop: 'Drop', wheel: 'Roue', egg: 'Œuf', trade: 'Échange', blade: 'Lame du roi déchu', mist: 'Brume noire', world: 'World Event', market: 'Le Marché', list: 'Carnet du noyé' };
const QUEUES = { 400: 'Draft normale', 420: 'Classée Solo/Duo', 440: 'Classée Flex', 480: 'Partie rapide (Swiftplay)', 490: 'Partie rapide (ancienne)', 450: 'ARAM', 1700: 'Arena' };
const PHASES = { None: 'Accueil', Lobby: 'Salon', Matchmaking: 'Recherche', ReadyCheck: 'Partie trouvée', ChampSelect: 'Sélection', GameStart: 'Chargement', InProgress: 'En partie', WaitingForStats: 'Fin de partie', PreEndOfGame: 'Fin de partie', EndOfGame: 'Fin de partie' };
const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
const TIER_COLORS = { IRON: '#7c7c85', BRONZE: '#b0703c', SILVER: '#c7cdd6', GOLD: '#f5c542', PLATINUM: '#3fb9a7', EMERALD: '#10b981', DIAMOND: '#60a5fa', MASTER: '#9333ea', GRANDMASTER: '#ef4444', CHALLENGER: '#fde68a' };
const cap = (x) => (x ? x[0].toUpperCase() + x.slice(1) : x);
const tipInfo = (title, text) => (text ? `info:${title}|${text}` : '');
const STATUS_TIP = {
  team: 'Dans ton équipe : tu peux le jouer en classée.',
  pc: 'Rangé au PC : il ne gagne pas d\'XP et ne peut pas être joué. Passe par un Centre Pokémon pour le ramener.',
  pension: 'À la Pension : il gagne un peu d\'XP à chaque partie sans risquer de mourir.',
  dead: 'Mort au combat : il ne peut plus être joué de toute la run.',
  gone: 'Il est parti, négligé trop longtemps ou échangé.',
  revenant: 'Réanimé par Mordekaiser : tu peux le jouer quand tu veux, le temps de son sursis. Il ne prend pas de place dans l\'équipe.',
  kidnapped: 'Kidnappé par la Team One ! Il est indisponible jusqu\'à ta prochaine victoire, puis il revient tout seul.',
};
const SOURCE_TIP = { starter: 'Ton premier champion, choisi chez le Professeur Claude.', drop: 'Attrapé grâce à un drop en fin de partie.', wheel: 'Gagné à la roulette.', egg: 'Éclos d\'un œuf.', trade: 'Reçu par échange.', blade: 'Capturé d\'office par la Lame du roi déchu.', mist: 'Champion légendaire gagné en repoussant Viego.', world: 'Champion légendaire gagné en réussissant un World Event.', market: 'Gagné à la roue de Tahm Kench.', list: 'Son nom était écrit dans le Carnet du noyé.' };
const STATUS_FR = { team: 'Équipe', pc: 'PC', pension: 'Pension', dead: 'Mort', gone: 'Parti', kidnapped: 'Kidnappé', revenant: 'Réanimé' };

// prisonnier d'un World Boss (la Team One, elle, rend le champion à la prochaine victoire)
const captorOf = (c) => (c.status !== 'kidnapped' ? null : c.kidnappedBy === 'viego' ? 'Viego' : S.worlds[c.kidnappedBy]?.boss || null);
const captive = (c) => !!captorOf(c);
const statusFr = (c) => (captive(c) ? `Prisonnier de ${captorOf(c)}` : c.exiled && c.status === 'dead' ? 'Âme exilée' : STATUS_FR[c.status]);
const statusTip = (c) => (captive(c) && c.kidnappedBy !== 'viego' ? (c.kidnapLeft ? `Retenu par ${captorOf(c)}. Il revient dans ${c.kidnapLeft} partie${c.kidnapLeft > 1 ? 's' : ''}.` : 'Un ami du salon peut le libérer en gagnant avec un champion de la même classe.') : captive(c) ? `Enlevé par Viego, il erre sur la montagne. Il revient guéri dans ${c.kidnapLeft} partie${c.kidnapLeft > 1 ? 's' : ''}.` : STATUS_TIP[c.status]);

async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { toast(d.error || 'Erreur', null, 'death'); sfx.warn(); throw new Error(d.error); }
  return d;
}

// ---------- flux temps réel ----------
let firstState = true;
async function boot() {
  const cat = await (await fetch('/api/catalog')).json();
  version = cat.version;
  for (const c of cat.champions) champs[c.key] = c;
  const es = new EventSource('/api/stream');
  es.addEventListener('state', (e) => {
    const prev = S; S = view(e.data);
    if (prev?.update?.version && S.update?.version && prev.update.version !== S.update.version) toast('Mise à jour installée', null, 'gold', S.update.latest?.message || '');
    if (!firstState && prev && S.lol.pickWarning && S.lol.pickWarning !== prev.lol.pickWarning) sfx.warn();
    // une vraie partie tourne : les décors animés du site ralentissent pour lui laisser la machine
    document.body.classList.toggle('lol-live', !S.lol.fake && ['GameStart', 'InProgress', 'Reconnect'].includes(S.lol.phase));
    const first = firstState; firstState = false;
    render();
    if (!cine.some((x) => x.rank === RANK.world)) syncMood();
    sessionTrack(prev, first);
    if (first) {
      const fresh = !S.run || S.run.status === 'starter';
      if (!localStorage.getItem('nuzlol-intro') && fresh) setTimeout(() => startIntro(false), 300);
      else { if (!localStorage.getItem('nuzlol-intro')) localStorage.setItem('nuzlol-intro', '1'); if (!localStorage.getItem('nuzlol-tuto2')) setTimeout(() => showTuto(0), 700); }
    }
  });
  es.addEventListener('fx', (e) => onFx(JSON.parse(e.data)));
  es.addEventListener('error', () => { $('#lolStatus').innerHTML = '<span class="dot warn"></span>App déconnectée…'; });
}

// ---------- économie : LoL passe avant les décors ----------
// LoL est ouvert et le joueur n'est pas sur NuzLoL (ni clavier, ni souris) : les décors tournent au ralenti et les
// animations en boucle se figent. Tout repart dès qu'il revient. Les cinématiques, elles, ne sont pas touchées.
let seenAt = Date.now(); const paused = new Set();
const isEco = () => !!S?.lol.connected && !document.hasFocus() && Date.now() - seenAt > 3000;
function eco() {
  const on = isEco(); document.body.classList.toggle('eco', on);
  if (on) { for (const a of document.getAnimations()) if (a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity && !a.effect.target?.closest?.('.cine, .wheelmodal')) { a.pause(); paused.add(a); } }
  else if (paused.size) { for (const a of paused) if (a.playState === 'paused') a.play(); paused.clear(); }
}
const back = () => { seenAt = Date.now(); if (document.body.classList.contains('eco')) eco(); };
for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus']) addEventListener(ev, back, { passive: true });
setInterval(eco, 1500);

// ---------- la roue toute seule ----------
// Elle attend que le joueur soit revenu sur NuzLoL : fenêtre au premier plan, sans interruption pendant le délai réglé.
// Une fenêtre seulement visible (deuxième écran) ne suffit pas.
const here = () => !document.hidden && document.hasFocus();
const wheelWaits = () => { const r = S?.run; return r?.status === 'active' && r.rules.auto.spinWheel && r.pending.wheels.length > 0 && !(r.bag.honorBall > 0); };
let hereSince = 0; let spinSent = false;
async function autoSpin() {
  if (spinSent || wheelOpen || !here() || !wheelWaits()) { hereSince = 0; return; }
  hereSince ||= Date.now();
  if (Date.now() - hereSince < Math.max(0, S.run.rules.auto.spinDelay) * 1000) return;
  hereSince = 0; spinSent = true;
  try { await api('/api/run/wheel', { auto: true }); } catch { /* déjà affiché */ } finally { spinSent = false; }
}
setInterval(autoSpin, 250);

// ---------- Bilan de la soirée (quand LoL se ferme) ----------
let bootSnap = null;
function sessSnap() {
  const r = S.run; if (!r) return null;
  return { at: Date.now(), run: r.createdAt, counted: r.counters.counted, wins: r.counters.wins, losses: r.counters.losses, ladder: ladder(r.lastRank), rank: r.lastRank,
    champs: Object.fromEntries(Object.values(r.champions).map((c) => [c.key, { st: c.status, games: c.games, wins: c.wins, kills: c.kills, level: c.level }])) };
}
function sessionTrack(prev, first) {
  if (!S.run || S.run.status === 'starter') return;
  if (first) bootSnap = sessSnap();
  if (S.lol.demo || S.profile === 'admin') return; // la soirée se compte sur la vraie run
  const old = JSON.parse(localStorage.getItem('nuzlol-session') || 'null');
  const stale = !old || old.run !== S.run.createdAt || Date.now() - old.at > 12 * 3600e3;
  // LoL vient de s'ouvrir (ou l'app démarre avec LoL déjà ouvert) : photo de départ de la soirée
  if (S.lol.connected && stale) localStorage.setItem('nuzlol-session', JSON.stringify(sessSnap()));
  // le rang de départ est le premier lu dans le client : ce qui a bougé pendant que NuzLoL était fermé ne compte pas
  if (S.lol.connected && S.lol.rankRead && !stale && !old.ranked) localStorage.setItem('nuzlol-session', JSON.stringify({ ...old, ...(S.run.counters.counted === old.counted && !offGames(old).length ? { rank: S.run.lastRank, ladder: ladder(S.run.lastRank) } : {}), ranked: true }));
  // LoL vient de se fermer : bilan si au moins une partie a compté
  if (prev?.lol?.connected && !S.lol.connected && old && !stale) {
    localStorage.removeItem('nuzlol-session');
    if (S.run.counters.counted > old.counted || offGames(old).length || ladder(S.run.lastRank) !== old.ladder) queueCine(() => showSession(old), RANK.end);
  }
}
// parties de la soirée jouées avec le suivi en pause : elles ne comptent pas dans la run
const offGames = (old) => (S.untracked || []).filter((g) => g.at >= old.at);
function showSession(old, preview = false) {
  const r = S.run; if (!r || !old) return;
  const isApex = (x) => ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x?.tier);
  const rkName = (x) => (x ? `${S.tiers[x.tier] || x.tier}${x.division && !isApex(x) ? ' ' + x.division : ''}` : 'Non classé');
  const off = offGames(old); const offWins = off.filter((g) => g.win).length; const counted = r.counters.counted - old.counted;
  const games = counted + off.length, wins = r.counters.wins - old.wins + offWins, losses = r.counters.losses - old.losses + off.length - offWins;
  const wr = games ? Math.round((100 * wins) / games) : 0;
  const lp = old.ladder == null ? 0 : (ladder(r.lastRank) ?? old.ladder) - old.ladder;
  const all = Object.values(r.champions);
  const caught = all.filter((c) => !old.champs[c.key]);
  const died = all.filter((c) => c.status === 'dead' && old.champs[c.key] && old.champs[c.key].st !== 'dead');
  const lvRows = all.map((c) => ({ c, from: old.champs[c.key]?.level ?? 1, to: c.level })).filter((x) => x.to > x.from);
  const ups = lvRows.reduce((n, x) => n + x.to - x.from, 0);
  const score = (c) => { const o = old.champs[c.key] || { games: 0, wins: 0, kills: 0 }; return { g: c.games - o.games, w: c.wins - o.wins, k: c.kills - o.kills }; };
  const played = all.map((c) => ({ c, ...score(c) })).filter((x) => x.g > 0).sort((a, b) => (b.w * 3 + b.k * 0.5 + b.g) - (a.w * 3 + a.k * 0.5 + a.g));
  const mvp = played[0]; const kills = played.reduce((n, x) => n + x.k, 0);
  const log = (r.log || []).filter((l) => (l.type === 'win' || l.type === 'loss') && l.t >= old.at).slice(-counted || undefined)
    .concat(off.map((g) => ({ type: g.win ? 'win' : 'loss', t: g.at, msg: '', off: true, data: { key: g.champion, kda: g.kda } }))).sort((a, b) => a.t - b.t);
  const mins = Math.max(1, Math.round((Date.now() - old.at) / 60000));
  const dur = mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}` : `${mins} min`;
  const since = new Date(old.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const nm = (c) => esc(c.nickname || cname(c.key));
  const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const verdict = games === 0 ? 'Aucune partie jouée pendant cette session.' : died.length ? 'Session rude : on pense aux disparus.' : isCasu(r) ? (wins > 0 ? 'Session positive, on avance.' : 'Pas de victoire cette fois, on remonte la prochaine fois.') : lp >= 100 ? 'Grosse session, la montagne a reculé !' : lp > 0 ? 'Session positive, on avance.' : lp === 0 ? 'Session à l\'équilibre.' : 'Petite glissade, on remonte la prochaine fois.';
  // montagne en Casu : le résumé montre les camps gagnés aux victoires, le rang reste dans sa tuile
  const casu = isCasu(r); const won = r.counters.wins - old.wins; const camp = (w) => ({ tier: TIERS[winTier(w)] || null, wins: w });
  let emb = 0;
  const rkBadge = (x, cls) => { const base = x && !x.tier; const col = x && !base ? TIER_COLORS[x.tier] : '#64748b'; const id = `emb${++emb}${Date.now() % 1e5}`; const letter = base ? '⛺' : x ? esc((S.tiers[x.tier] || x.tier).slice(0, 1)) : '?'; const div = x && !isApex(x) ? esc(x.division || '') : '';
    return `<div class="sr-rank ${cls}" style="--tc:${col}"><svg class="sr-emb" viewBox="0 0 64 70" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="${col}"/><stop offset="1" stop-color="#0b1020" stop-opacity=".85"/></linearGradient></defs>
      <path d="M4 22 L14 14 L10 4 L22 10 L32 2 L42 10 L54 4 L50 14 L60 22 L54 30 L58 44 L32 68 L6 44 L10 30 Z" fill="${col}" opacity=".35"/>
      <path d="M32 8 L52 18 L52 42 L32 62 L12 42 L12 18 Z" fill="url(#${id})" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
      <path d="M32 14 L47 21.5 L47 40 L32 55 L17 40 L17 21.5 Z" fill="none" stroke="#0b1020" stroke-opacity=".45" stroke-width="1.5"/>
      <text x="32" y="35" text-anchor="middle" dominant-baseline="central" font-family="Fredoka, Inter, sans-serif" font-weight="700" font-size="22" fill="#fff" stroke="#0b1020" stroke-width="3" paint-order="stroke">${letter}</text>
      ${div ? `<rect x="20" y="58" width="24" height="11" rx="5.5" fill="#0b1020" stroke="${col}" stroke-width="1.5"/><text x="32" y="63.8" text-anchor="middle" dominant-baseline="central" font-family="Inter, sans-serif" font-weight="800" font-size="8" fill="#fff">${div}</text>` : ''}</svg><b>${esc(base ? 'Camp de base' : rkName(x))}</b><small>${x?.wins != null ? pl(x.wins, 'victoire') : x ? `${x.leaguePoints} LP` : '—'}</small></div>`; };
  const R0 = 44, C0 = 2 * Math.PI * R0;
  const empty = (t) => `<div class="sr-empty">${t}</div>`;
  const details = {
    games: log.length ? log.map((l) => { const k = l.data?.key; const kc = Number((l.msg.match(/\((\d+) kill/) || [])[1] || 0); return `<div class="sr-game ${l.type}"><span class="sr-res">${l.type === 'win' ? 'V' : 'D'}</span>${k ? `<img src="${img(k)}" alt="">` : ''}<b>${esc(k ? (r.champions[k]?.nickname || cname(k)) : '')}</b>${l.off ? '<small class="sr-off">hors run</small>' : ''}<span class="grow"></span>${l.data?.kda ? `<span class="sr-kda"><b>${l.data.kda.k}</b>/<b class="d">${l.data.kda.d}</b>/<b>${l.data.kda.a}</b><small>${((l.data.kda.k + l.data.kda.a) / Math.max(1, l.data.kda.d)).toFixed(1)} KDA</small></span>` : `<span class="sr-k">${ico('kills')} ${kc}</span>`}<small>${new Date(l.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small></div>`; }).join('') : empty('Aucune partie.'),
    lp: `<div class="sr-lpbox">${rkBadge(old.rank, 'from')}<div class="sr-arrow ${lp >= 0 ? 'up' : 'down'}"><b>${lp > 0 ? '+' : lp < 0 ? '−' : ''}${Math.abs(lp)} LP</b><i></i></div>${rkBadge(r.lastRank, 'to')}</div>`,
    kills: played.length ? played.map((x) => `<div class="sr-bar"><img src="${img(x.c.key)}" alt=""><b>${nm(x.c)}</b><div class="sr-track"><i style="--w:${kills ? Math.round((100 * x.k) / kills) : 0}%"></i></div><span>${x.k}</span></div>`).join('') : empty('Aucun kill.'),
    caught: caught.length ? `<div class="sr-chips">${caught.map((c) => `<span class="sr-chip ${c.shiny ? 'shiny' : ''}"><img src="${img(c.key)}" alt="">${nm(c)}${c.shiny ? ' ✦' : ''}</span>`).join('')}</div>` : empty('Pas de capture cette fois.'),
    levels: lvRows.length ? lvRows.map((x) => `<div class="sr-lv"><img src="${img(x.c.key)}" alt=""><b>${nm(x.c)}</b><span class="grow"></span><span class="sr-lvn">${x.from}</span><i>→</i><span class="sr-lvn up">${x.to}</span></div>`).join('') : empty('Pas de niveau gagné.'),
    dead: died.length ? `<div class="sr-chips">${died.map((c) => `<span class="sr-chip dead"><img src="${img(c.key)}" alt="">✝ ${nm(c)}<small>${esc(c.deathReason || '')}</small></span>`).join('')}</div>` : empty('Aucune perte, bien joué.'),
  };
  const tile = (id, val, label, sub, cls = '') => `<button class="sr-tile ${cls}" data-sr="${id}"><b>${val}</b><small>${label}</small><span>${sub}</span><em class="sr-more">Détails</em></button>`;
  let m = $('#sessModal'); if (!m) { m = document.createElement('div'); m.id = 'sessModal'; m.className = 'modal'; document.body.append(m); }
  m.innerHTML = `<div class="box sessbox">
    <button class="close" data-action="closeSession">${ico('close')}</button>
    <div class="sr-head"><span class="ball"></span><div><h2>Résumé de fin de session</h2><div class="muted small">${dur} de jeu · depuis ${since}${preview ? ' · aperçu' : ''}${off.length ? ` · ${pl(off.length, 'partie')} hors run (suivi en pause)` : ''}</div></div></div>
    <p class="sr-verdict">${verdict}</p>
    <div class="sr-hero">
      <div class="sr-wr"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="${R0}"/><circle class="fg" cx="50" cy="50" r="${R0}" stroke-dasharray="${C0}" stroke-dashoffset="${C0 * (1 - wr / 100)}"/></svg><div><b>${wr}%</b><small>victoires</small></div></div>
      ${casu ? `${rkBadge(camp(old.wins), 'from')}<div class="sr-arrow up"><b>+${pl(Math.max(0, won), 'victoire')}</b><i></i></div>${rkBadge(camp(r.counters.wins), 'to')}`
        : `${rkBadge(old.rank, 'from')}<div class="sr-arrow ${lp >= 0 ? 'up' : 'down'}"><b>${lp > 0 ? '+' : lp < 0 ? '−' : ''}${Math.abs(lp)} LP</b><i></i></div>${rkBadge(r.lastRank, 'to')}`}
    </div>
    <div class="sr-tiles">
      ${tile('games', games, pl(games, 'partie').replace(/^\d+ /, ''), `<em class="w">${wins} V</em> · <em class="l">${losses} D</em>`)}
      ${tile('lp', `${lp > 0 ? '+' : lp < 0 ? '−' : ''}${Math.abs(lp)}`, 'LP', `${esc(rkName(r.lastRank))}`, lp > 0 ? 'up' : lp < 0 ? 'down' : '')}
      ${tile('kills', kills, 'kills', games ? counted ? `${(kills / counted).toFixed(1)} par partie` : 'suivi en pause' : '—')}
      ${tile('caught', caught.length, pl(caught.length, 'capture').replace(/^\d+ /, ''), caught.length ? `${caught.filter((c) => c.shiny).length} chromatique${caught.filter((c) => c.shiny).length > 1 ? 's' : ''}` : 'aucune', '')}
      ${tile('levels', ups, pl(ups, 'niveau').replace(/^\d+ /, '').replace('niveaus', 'niveaux'), `${lvRows.length} champion${lvRows.length > 1 ? 's' : ''}`)}
      ${tile('dead', died.length, pl(died.length, 'mort').replace(/^\d+ /, ''), died.length ? 'RIP' : 'aucune perte', died.length ? 'down' : '')}
    </div>
    <div class="sr-detail"></div>
    ${mvp ? `<div class="sr-mvp" style="--sp:url('${cardSplash(mvp.c)}')"><img src="${img(mvp.c.key)}" alt=""><div><small>MVP de la session</small><b>${nm(mvp.c)}</b><span>${pl(mvp.g, 'partie')} · ${pl(mvp.w, 'victoire')} · ${pl(mvp.k, 'kill')}</span></div><span class="sr-crown">👑</span></div>` : ''}
    ${played.length > 1 ? `<div class="sr-played"><small>Joués</small>${played.map((x) => `<span title="${nm(x.c)} : ${pl(x.g, 'partie')}"><img src="${img(x.c.key)}" alt=""><i>${x.g}</i></span>`).join('')}</div>` : ''}
    <button class="primary sr-ok" data-action="closeSession">À la prochaine !</button></div>`;
  // clic sur une stat : son détail se déplie dessous (re-clic pour replier)
  const det = m.querySelector('.sr-detail');
  m.querySelectorAll('.sr-tile').forEach((t) => t.addEventListener('click', () => {
    const on = t.classList.contains('on'); m.querySelectorAll('.sr-tile').forEach((x) => x.classList.remove('on'));
    if (on) { det.classList.remove('open'); return; }
    t.classList.add('on'); sfx.open?.();
    det.innerHTML = `<div class="sr-dbody">${details[t.dataset.sr]}</div>`; det.classList.remove('open'); void det.offsetWidth; det.classList.add('open');
  }));
  m.querySelectorAll('.sr-tile').forEach((t) => t.addEventListener('pointerenter', () => sfx.hover?.()));
  m.addEventListener('click', (e) => { if (e.target === m) { m.classList.add('closing'); setTimeout(() => m.remove(), 260); } });
  sfx.badge?.();
}

// Intro du Professeur Claude (première ouverture, ou rejouée depuis la console dev)
async function startIntro(preview) {
  const { runIntro } = await import('/intro.js');
  runIntro({
    champs, getState: () => S, api, img, ballSvg, loadSkins, preview, classFr: S.classFr, classBeats: S.classBeats,
    splashArt: (k, n) => `${DD}/img/champion/splash/${encodeURIComponent(k)}_${n || 0}.jpg`,
    loadArt: (k, n) => `${DD}/img/champion/loading/${encodeURIComponent(k)}_${n || 0}.jpg`,
    defaultName: S.trainer || S.lol.summoner?.name?.split('#')[0] || '',
    onDone: () => { localStorage.setItem('nuzlol-intro', '1'); render(); if (!preview && !localStorage.getItem('nuzlol-tuto2')) { const go = () => (cineBusy || cine.length ? setTimeout(go, 400) : showTuto(0)); setTimeout(go, 800); } },
  });
}

// Fin de partie : tout passe l'un après l'autre, jamais deux choses en même temps.
// D'abord ce qui touche ta partie (mort, captures, niveaux), puis la progression, les events, et enfin le World Event.
const RANK = { game: 0, capture: 1, progress: 2, event: 3, world: 4, end: 5 };
const cine = [];
let cineBusy = false; let onScreen = null; // ce qui est affiché en ce moment
// stage : 'in' | 'out', la montagne se met en scène pour l'arrivée ou le départ d'un event
function queueCine(fn, rank = RANK.game, isToast = false, stage = null) {
  let i = cine.length; while (i > 0 && cine[i - 1].rank > rank) i--;
  cine.splice(i, 0, { fn, rank, isToast, stage });
  if (!cineBusy) nextCine();
}
// petites notifications : elles s'empilent entre elles, mais laissent le temps d'être lues avant la suite
const queueToast = (rank, fn) => queueCine(async () => { fn(); await wait(cine[0]?.isToast ? 600 : cine.length ? 2600 : 300); }, rank, true);
async function nextCine() {
  if (!cine.length) { cineBusy = false; onScreen = null; checkNick(); worldAsk(); return; }
  cineBusy = true;
  // un event n'arrive et ne part que sous les yeux du joueur : on attend qu'il revienne sur NuzLoL et ferme sa fenêtre
  while (cine[0].stage && (!here() || $('.modal'))) await wait(250);
  // la roue lancée toute seule arrive un peu après le retour du joueur : le World Event l'attend
  if (cine[0].rank >= RANK.world) {
    await wait(150);
    for (let n = 0; n < 40 && cine[0].rank >= RANK.world && wheelWaits(); n += here() ? 1 : 0) await wait(200);
  }
  const it = onScreen = cine.shift();
  if (!it.isToast) document.querySelectorAll('#toasts .toast').forEach((t) => t.classList.add('out'));
  if (it.rank === RANK.world) syncWorld();
  try { await it.fn(); } catch { /* animation interrompue */ }
  onScreen = null; if (it.rank === RANK.world) render(); // le panneau se met à jour après la cinématique
  nextCine();
}
// une décision de World Event s'ouvre toute seule une fois les animations finies (et les surnoms donnés), une seule fois
let askReady = false;
function worldAsk() {
  if (!askReady || cineBusy || wheelOpen || $('#nickModal') || $('#weTuto') || $('#tuto') || $('#patch') || document.hidden) return;
  askReady = false; worlds.open();
}
// le World Event tel que le joueur l'a vu : la montagne et la musique ne changent qu'à son tour dans la file
let seenWorld = null;
const leaving = () => (onScreen?.stage === 'out' && !onScreen.gone) || cine.some((x) => x.stage === 'out'); // il occupe encore la montagne jusqu'à sa scène de départ
function worldShown() {
  if (!cine.some((x) => x.rank === RANK.world) && !leaving()) seenWorld = S?.run?.status === 'active' ? S.run.world : null;
  return seenWorld;
}
const misty = (w) => (w && w.phase !== 'horizon' ? w : null); // à l'horizon, l'interface ne dit rien
function syncMood() { const w = S?.run?.status === 'active' ? misty(S.run.world) : null; setMood(!w ? 'calm' : WORLD_THEMES[w.type].mood[Number(w.type === 'mist' ? w.phase === 'viego' : w.type === 'market' ? w.phase === 'debt' : w.turns.length >= 2)]); }
function syncWorld() {
  if (leaving()) return;
  seenWorld = S?.run?.status === 'active' ? S.run.world : null;
  syncMood();
  if (tab === 'mountain') mountVoxel().catch(() => {});
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function reveal(key) { if (unveil(key)) { S = view(); render(); } }
function onFx(effects) {
  if (effects.some((e) => e.type === 'world' || e.source === 'market')) askReady = true;
  for (const k of wheelWins(effects)) veil(k, fallenOf(effects)); // il rejoint l'équipe à l'écran quand la roue s'arrête
  for (const e of effects) {
    if (e.type === 'wheelSpun') { const market = effects.some((x) => x.type === 'capture' && x.source === 'market' && x.key === e.result); queueCine(() => showWheel(e.candidates, e.result, market ? { title: 'La roue de Tahm Kench', sub: '10 fois plus de chances de shiny', label: 'Gagné au Marché' } : {}).finally(() => reveal(e.result)), market ? RANK.world : RANK.capture); }
    else if (e.type === 'joker') queueCine(() => showWheel(e.candidates.map((key) => ({ key, weight: 1 })), e.key, { title: 'Roue joker', sub: `Tous tes champions sont bannis ou pris${POS_FR[e.position] ? ` · poste ${POS_FR[e.position]}` : ''}`, label: 'Joue pour cette partie' }), RANK.game);
    else if (e.type === 'capture') queueCine(async () => { while (document.getElementById('intro')) await new Promise((r) => setTimeout(r, 200)); return catchAnim(e.key, e.shiny, e.source); }, ['mist', 'world', 'market'].includes(e.source) ? RANK.world : RANK.capture);
    else if (e.type === 'death') queueCine(() => deathAnim(e.key, e.reason), e.afterWheel ? RANK.capture : RANK.game);
    else if (e.type === 'levelUp') queueCine(() => levelAnim(e.key, e.level, e.reward), RANK.progress);
    else if (e.type === 'evolution') queueCine(() => evoAnim(e.key, e.stage), RANK.progress);
    else if (e.type === 'badge') queueCine(() => badgeAnim(e.tier), RANK.progress);
    else if (e.type === 'mist') { if (e.step !== 'horizon') queueCine(() => mist.onFx(e), RANK.world, false, ['arrive', 'viego'].includes(e.step) ? 'in' : e.step === 'end' ? 'out' : null); } // l'approche reste silencieuse
    else if (e.type === 'world') { if (!['horizon', 'help'].includes(e.step)) { queueCine(() => worlds.onFx(e), RANK.world, false, isFirst(e, S?.run) ? 'in' : e.step === 'end' ? 'out' : null); } }
    else if (worlds.fx[e.type]) queueCine(() => worlds.fx[e.type](e), e.type === 'rewind' || e.type === 'revive' ? RANK.world : RANK.game);
    else if (e.type === 'solar') queueToast(RANK.progress, () => { sfx.item(); toast('L\'Éclat solaire brille', null, 'gold', `${e.xp} XP pour tout le reste de l'équipe.`); });
    else if (e.type === 'loan') queueToast(RANK.event, () => { sfx.event(); toast(`${e.from} te prête ${cname(e.key)}`, e.key, 'gold', 'Joue-le pour ta prochaine partie : personne ne meurt s\'il perd.'); });
    else if (e.type === 'fragmentBreak') queueCine(() => fragmentAnim(e.key), RANK.game);
    else if (e.type === 'rescued' && e.from === 'viego') queueToast(RANK.world, () => { sfx.capture(); toast(`${cname(e.key)} est de retour`, e.key, 'gold', 'Viego l\'a relâché, il est guéri.'); });
    else if (e.type === 'event') queueCine(() => eventAnim(e.event), RANK.event);
    else if (e.type === 'rescued' && e.from) queueToast(RANK.world, () => { sfx.capture(); toast(`${cname(e.key)} est de retour`, e.key, 'gold', e.from === 'escape' ? 'Il ne te restait plus personne : il s\'est échappé.' : `${S.worlds[e.from]?.boss || 'Le World Boss'} l'a relâché.`); });
    else if (e.type === 'gone') queueToast(RANK.game, () => { sfx.death(); toast(`${cname(e.key)} est parti`, e.key, 'death'); });
    else if (e.type === 'item') queueCine(() => sfx.item(), RANK.capture);
    else if (e.type === 'loadout') { if (e.ok) sfx.item(); else sfx.warn(); toast(e.ok ? `Runes de ${cname(e.key)} importées` : `Runes de ${cname(e.key)} non importées`, e.key, e.ok ? 'gold' : 'death', e.ok ? 'La page NuzLoL est active dans le client.' : `Raison : ${e.text}.`); }
    else if (e.type === 'wheelReady') queueToast(RANK.capture, () => { sfx.event(); toast('Roue disponible !', null, 'capture', S?.run?.rules.auto.spinWheel && !(S.run.bag.honorBall > 0) ? 'La roue va tourner…' : 'Lance la roue quand tu veux.'); });
    else if (e.type === 'runOver') queueCine(async () => { sfx.death(); await wait(400); toast('Run terminée', null, 'death'); }, RANK.end);
    else if (e.type === 'void') queueToast(RANK.game, () => { sfx.warn(); toast('Partie à vide', null, 'death', e.reason); });
    else if (e.type === 'achievement') queueCine(() => trophyAnim(e), e.id === 'mist' || e.id.startsWith('world') ? RANK.world : RANK.progress);
    else if (e.type === 'skinWon') queueCine(() => skinRoulette(e.key, e.candidates, e.result), RANK.progress);
    else if (e.type === 'skinTicket') queueToast(RANK.progress, () => { sfx.item(); toast(`${cname(e.key)} gagne un Ticket skin`, e.key, 'gold', 'Ouvre sa fiche et clique sur la palette.'); });
    else if (e.type === 'trainerReward') queueCine(() => trainerAnim(e), RANK.progress);
    else if (e.type === 'arena') queueCine(() => arenaAnim(e), RANK.progress);
    else if (e.type === 'sash') queueCine(() => sashAnim(e.key), RANK.game);
    else if (e.type === 'effective') queueToast(RANK.game, () => { toast(`Super efficace ! ×${e.n}`, e.key, 'gold', 'Kills sur des classes faibles face à ton champion : XP bonus.'); });
    else if (e.type === 'friendRank') { if (localStorage.getItem('nuzlol-friendnotif') !== '0') queueToast(RANK.event, () => { sfx.event(); toast(`${e.name.split('#')[0]} ${e.up ? 'monte' : 'descend'} : ${e.to}`, null, e.up ? 'gold' : '', e.from ? `Avant : ${e.from}` : 'Rang mis à jour'); }); }
    else if (e.type === 'rival') queueToast(RANK.event, () => { sfx.warn(); toast(e.ahead ? `${e.name || 'Ton rival'} te dépasse !` : `Tu dépasses ${e.name || 'ton rival'} !`, null, e.ahead ? 'death' : 'gold', 'Sur la montagne des rangs.'); });
    else if (e.type === 'tradeOffer') queueToast(RANK.event, () => { sfx.event(); toast(`${e.from} te propose un échange`, e.give?.key, 'gold', `${cname(e.give?.key)} contre ton ${cname(e.want)}. Va dans Multijoueur.`); });
    else if (e.type === 'tradeRefused') queueToast(RANK.event, () => { sfx.warn(); toast(`${e.from} a refusé ton échange`, null, 'death'); });
  }
}

// ---------- rendu ----------
// On ne remplace le HTML que s'il a changé, et jamais pendant un clic :
// sinon le bouton disparaît entre l'appui et le relâchement et le clic est perdu.
function setHTML(el, html) { if (el._html !== html) { el.innerHTML = html; el._html = html; } }
let pointerHeld = false; let renderLater = false;
document.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
const release = () => { pointerHeld = false; if (renderLater) { renderLater = false; setTimeout(render, 0); } };
document.addEventListener('pointerup', release, true);
document.addEventListener('pointercancel', release, true);
const TAB_ICO = { team: 'team', wheel: 'wheel', mountain: 'mountain', trainer: 'trainer', pc: 'pc', bag: 'bag', dead: 'grave', dex: 'dex', trophies: 'trophy', log: 'log', multi: 'multi', rules: 'rules', manual: 'manual' };
document.querySelectorAll('#tabs button').forEach((b) => { const i = b.querySelector('i'); if (i && TAB_ICO[b.dataset.tab]) i.innerHTML = ico(TAB_ICO[b.dataset.tab]); });
document.querySelector('[data-action="displayMenu"]').innerHTML = ico('palette');
document.querySelector('header [data-action="devToggle"]').innerHTML = ico('tool');
document.querySelector('header [data-action="goTab"][data-t="rules"]').innerHTML = ico('rules');
function render() {
  if (!S) return;
  if (pointerHeld) { renderLater = true; return; }
  const run = S.run;
  const l = S.lol;
  $('#lolStatus').innerHTML = l.demo
    ? '<span class="dot warn"></span>Mode démo'
    : `<span class="dot ${l.connected ? 'on' : ''}"></span>${l.connected ? `LoL connecté · ${esc(PHASES[l.phase] || l.phase || '')}` : l.fake ? 'Partie simulée' : 'LoL non détecté'}`;
  const tb = $('#trackBtn');
  tb.classList.toggle('off', !S.tracking);
  tb.innerHTML = S.tracking ? '<span class="dot on"></span>Suivi ON' : '⏸ Suivi OFF';
  tb.dataset.tip = tipInfo(S.tracking ? 'Suivi des parties activé' : 'Suivi en pause', S.tracking ? 'NuzLoL compte tes parties classées. Clique pour mettre en pause : les parties jouées pendant la pause ne compteront pas, même en fond.' : 'Aucune partie n\'est suivie, même en fond. Clique pour reprendre.');
  const rs = $('#roomStatus');
  if (S.room) { rs.classList.remove('hidden'); rs.innerHTML = `<span class="dot ${S.room.online ? 'on' : 'warn'}"></span>Salon ${esc(S.room.code)} · ${(S.room.players || []).length} joueur(s)`; }
  else rs.classList.add('hidden');
  // bascule en un clic vers la sauvegarde admin : visible dès que la console a été ouverte une fois
  const sb = $('#saveBtn'), adm = S.profile === 'admin';
  document.body.classList.toggle('admin', adm);
  sb.classList.toggle('hidden', !adm && localStorage.getItem('nuzlol-dev') == null);
  sb.dataset.p = adm ? 'normal' : 'admin';
  setHTML(sb, `${ico('save')} ${adm ? 'Admin' : 'Ma run'}`);
  sb.dataset.tip = tipInfo(adm ? 'Sauvegarde admin' : 'Vraie sauvegarde', adm ? 'Clique pour revenir à ta vraie run et à ton vrai Pokédex.' : 'Clique pour passer sur la sauvegarde admin : une copie à part, où tu peux tricher sans rien changer à ta vraie run ni à ton Pokédex.');
  const u = S.update || {};
  $('#updStatus').innerHTML = u.status === 'available' ? '<button class="small gold" data-action="updInstall">⬆ Mise à jour dispo</button>'
    : u.status === 'restart' ? '<span class="pill">Redémarre l\'app pour finir la mise à jour</span>'
      : u.status === 'error' ? `<span class="pill" title="${esc(u.error)}">⚠ Mises à jour</span>` : '';
  setHTML($('#muteBtn'), ico(isMuted() ? 'mute' : 'sound'));
  const fav = run?.favorite && ['team', 'pc', 'pension', 'kidnapped', 'dead'].includes(run.champions[run.favorite]?.status) ? run.favorite : null;
  const we = misty(run?.world);
  const evName = we ? S.worlds[we.type].name.replace(/^La Brume/, 'Brume') : run?.event?.name;
  setHTML($('#stats'), run && run.status !== 'starter' ? [
    `<button class="pill hb trainer" data-action="goTab" data-t="trainer" title="Ton profil de dresseur">${fav ? `<img class="pfp" src="${img(fav)}" alt="">` : `<span class="pfp none">${ico('trainer')}</span>`}<b>${esc(run.trainer)}</b>${run.rules.trainer?.enabled ? `<small class="lvchip">Niv. ${S.trainerLevel}</small>` : ''}</button>`,
    `<button class="pill hb" data-action="goTab" data-t="log" title="Tes statistiques">Parties ${run.counters.counted} · <b class="w">${run.counters.wins}V</b> <b class="l">${run.counters.losses}D</b></button>`,
    isCasu(run) ? `<button class="pill hb" data-action="rankZoom" style="border-color:${campColor(run.counters.wins)}" title="Voir ton perso sur la montagne">${esc(campName(run.counters.wins))} · ${plWins(run.counters.wins)}</button>`
      : run.lastRank ? `<button class="pill hb" data-action="rankZoom" style="border-color:${TIER_COLORS[run.lastRank.tier]}" title="Voir ton perso sur la montagne">${esc(S.tiers[run.lastRank.tier] || run.lastRank.tier)} ${esc(run.lastRank.division || '')} · ${run.lastRank.leaguePoints} LP</button>` : '',
    evName ? `<button class="pill hb evpill" ${we ? `style="--wc:${WORLD_THEMES[we.type].color}"` : ''} data-action="goTab" data-t="mountain" title="${esc(we ? 'World Event en cours' : run.event.text || '')}">${ico(we ? we.type : 'star')} ${esc(evName)}</button>` : '',
    ...activeItems(run).map((x) => `<button class="pill hb using" data-action="goTab" data-t="bag" data-tip="${tipInfo(`${x.name} : en cours`, x.text)}" aria-label="${esc(x.name)} en cours d'utilisation">${itemIco(x.k, '')}<i></i></button>`),
    `<button class="pill hb" data-action="goTab" data-t="wheel">${ico('wheel')} ${esc(nextCapture(run).replace('🎯 ', ''))}</button>`,
  ].join('') : '');

  const bn = $('#banners');
  if (!bn.contains(document.activeElement) || !document.activeElement.matches('input,select,textarea')) setHTML(bn, banners());
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const bagCount = run ? Object.values(run.bag || {}).reduce((a, b) => a + b, 0) : 0;
  $('#bagCount').textContent = bagCount || '';
  $('#bagCount').classList.toggle('hidden', !bagCount);
  // pastille de notification sur Roulette quand une roue attend
  const wn = run?.pending?.wheels?.length || 0; $('#wheelCount').textContent = wn || ''; $('#wheelCount').classList.toggle('hidden', !wn);
  const v = $('#view');
  const focused = document.activeElement && v.contains(document.activeElement) && document.activeElement.matches('input,select,textarea');
  if (!(focused && ['rules', 'multi', 'manual', 'bag', 'dex'].includes(tab))) {
    const free = { dex: dexView, trophies: trophiesView };
    setHTML(v, free[tab] ? free[tab]() : !run ? newRunView() : run.status === 'starter' ? starterView() : ({
      team: teamView, wheel: wheelView, trainer: trainerView, mountain: mountainView, pc: pcView, bag: bagView, dead: deadView, log: logView, multi: multiView, rules: rulesView, manual: manualView,
    }[tab] || mountainView)());
  }
  eventBg(run);
  renderDev();
  if (detailKey) renderDetail();
  if (tab === 'mountain' && run && run.status !== 'starter') mountVoxel();
  if (tab === 'team' && run && run.status !== 'starter') mountPix();
  afterRender();
  worlds.refresh(); profiles.refresh();
  checkNick();
}

// fond du site qui change quand un event est actif
const BALLOON = '<svg viewBox="0 0 40 56" class="balloon"><defs><clipPath id="bc"><ellipse cx="20" cy="18" rx="17" ry="18"/></clipPath></defs><g clip-path="url(#bc)"><rect width="40" height="40" fill="#d946ef"/>' + [0, 1, 2, 3].map((i) => `<rect x="${4 + i * 9}" width="4.5" height="40" fill="#111827"/>`).join('') + '</g><circle cx="20" cy="17" r="5" fill="#fde68a"/><path d="M8 32 L15 44 M32 32 L25 44" stroke="#cbd5e1" stroke-width="1"/><rect x="14" y="44" width="12" height="8" rx="1.5" fill="#7c4a24"/></svg>';
function eventBg(run) {
  const type = run?.status !== 'active' ? '' : misty(run.world) ? (isWorld(run.world) ? `we-${run.world.type}` : `mist-${run.world.phase}`) : run.event?.type || '';
  let el = $('#evbg'); if (!el) { el = document.createElement('div'); el.id = 'evbg'; document.body.prepend(el); }
  if (el.dataset.t === type) return; el.dataset.t = type; document.body.dataset.event = type;
  el.style.setProperty('--wc', type.startsWith('we-') ? WORLD_THEMES[run.world.type].color : '');
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  el.innerHTML = type.startsWith('we-') ? `<div class="evb-we"></div>${many(16, (i) => `<span class="evb-p" style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;animation-duration:${11 + (i * 5) % 9}s;animation-delay:${-i * 1.9}s;--s:${0.6 + (i % 4) * 0.3}"></span>`)}`
    : type.startsWith('mist') ? `<div class="evb-mist"></div>${many(7, (i) => `<span class="evb-fog" style="top:${8 + i * 14}%;animation-duration:${46 + i * 9}s;animation-delay:${-i * 13}s;--s:${0.7 + (i % 3) * 0.35}"></span>`)}`
    : type === 'teamRocket' ? `<div class="evb-balloon">${BALLOON}</div><div class="evb-balloon far">${BALLOON}</div>`
    : type === 'superBall' ? many(9, (i) => `<span class="evb-glow" style="left:${8 + i * 13}%;animation-delay:${-i * 2.3}s;--s:${0.6 + (i % 3) * 0.25}"></span>`)
    : type === 'tallGrass' ? `<div class="evb-grass"></div>${many(9, (i) => `<span class="evb-leaf" style="left:${5 + i * 11}%;animation-delay:${-i * 1.7}s"></span>`)}`
    : type === 'pc' ? `<div class="evb-pc"></div>${many(6, (i) => `<span class="evb-cross" style="left:${10 + i * 15}%;animation-delay:${-i * 2}s"></span>`)}`
    : type === 'flash' ? '<div class="evb-flash"></div>'
    : type === 'role' ? '<div class="evb-role"></div>'
    : type === 'rival' ? many(5, (i) => `<span class="evb-spark" style="top:${15 + i * 16}%;animation-delay:${-i * 1.3}s"></span>`) : '';
}
function nextCapture(run) {
  const r = run.rules; const c = run.counters;
  const left = r.capture.placementGames - c.counted;
  if (run.pending?.wheels?.length) return `🎯 Roulette prête !`;
  if (left > 0) return `🎯 Roulette à chaque ${r.capture.lostOnDefeat ? 'victoire' : 'partie, gagnée ou perdue'} (${left} partie${left > 1 ? 's' : ''})`;
  if (r.capture.lpStep > 0 && c.captureMilestone != null && run.lastRank) return `🎯 Roulette au prochain palier de ${r.capture.lpStep} LP`;
  const n = Math.max(1, r.capture.winsStep - c.winsSinceCapture);
  return `🎯 Roulette dans ${n} victoire${n > 1 ? 's' : ''}`;
}

// objets utilisés dont l'effet attend encore : une icône en haut du site, un ruban sur leur carte du sac
function activeItems(run) {
  if (run?.status !== 'active') return [];
  const it = (k, text) => ({ k, name: S.items[k].name, text });
  return [
    run.boost?.superBall && it('superBall', 'Chances de drop doublées à ta prochaine partie.'),
    run.blade && it('ruinedBlade', 'Le premier adversaire que tu tues et que tu n\'as jamais eu est capturé d\'office.'),
    run.boost?.solar && it('solarShard', 'L\'XP de ta prochaine partie va aussi à tout le reste de l\'équipe.'),
    run.drowned?.length && it('drownedList', `${run.drowned.map(cname).join(', ')} : capture assurée dès que tu ${run.drowned.length > 1 ? 'les' : 'le'} tues.`),
  ].filter(Boolean);
}
function banners() {
  const run = S.run; const out = [];
  if (S.profile === 'admin') {
    const live = !S.lol.fake && ['ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(S.lol.phase);
    out.push(`<div class="banner adminbar ${live ? 'warn pulse' : ''}">${ico('save')}<b>Sauvegarde admin</b><span>${live ? 'Attention, une vraie partie est en cours : elle comptera ici et pas sur ta vraie run.' : 'Rien de ce que tu fais ici ne touche ta vraie run ni ton Pokédex.'}</span><button class="primary small" data-action="devProfile" data-p="normal">Revenir à ma vraie run</button></div>`);
  }
  if (S.run?.joker?.lent && S.run.status === 'active') out.push(`<div class="banner"><img class="bimg" src="${img(S.run.joker.key)}" alt=""><b>${esc(S.run.joker.from || 'Un ami')} te prête ${esc(cname(S.run.joker.key))}</b><span class="muted">Tu peux le jouer pour ta prochaine partie. Elle compte, et personne ne meurt si tu perds.</span></div>`);
  else if (S.run?.joker && S.run.status === 'active') out.push(`<div class="banner"><img class="bimg" src="${img(S.run.joker.key)}" alt=""><b>🃏 Joker : ${esc(cname(S.run.joker.key))}</b><span class="muted">Tous tes champions étaient bannis ou pris. Joue-le pour cette partie : la partie compte, mais il ne gagne pas d'XP, ne meurt pas et ne rejoint pas l'équipe.</span></div>`);
  if (!S.tracking) out.push(`<div class="banner warn"><b>⏸ Suivi en pause</b><span class="muted">Tes parties ne comptent pas dans la run. Ton rang et le résumé de fin de session, eux, continuent.</span><span class="grow"></span><button class="primary small" data-action="toggleTracking">Reprendre le suivi</button></div>`);
  if (S.lol.overlayStatus === 'installing') out.push(`<div class="banner"><b>🖥 Installation de l'overlay en jeu…</b><span class="muted">Première fois seulement, ça prend environ une minute.</span></div>`);
  else if (S.lol.overlayStatus === 'error' && !S.lol.overlay) out.push(`<div class="banner warn"><b>🖥 L'overlay en jeu n'a pas pu démarrer.</b><span class="muted">${esc(S.lol.overlayError || '')}</span><span class="grow"></span><button class="primary small" data-action="overlayStart">Réessayer</button></div>`);
  // overlay lancé mais LoL en plein écran exclusif : rien ne peut s'afficher par-dessus
  if (S.lol.overlay && S.lol.windowMode === 0 && !sessionStorage.getItem('nuzlol-fsok')) out.push(`<div class="banner warn"><b>🖥 LoL est en plein écran : l'overlay ne peut pas s'afficher par-dessus le jeu.</b><span class="muted">Le mode « Sans bordure » rend pareil (plein écran, même résolution) et laisse l'overlay passer.</span><span class="grow"></span><button class="primary small" data-action="borderless">Passer LoL en Sans bordure</button><button class="small" data-action="fsDismiss">Plus tard</button></div>`);
  if (S.lol.pickWarning) out.push(`<div class="banner warn pulse"><b>⚠ ${esc(S.lol.pickWarning)}</b></div>`);
  else if (S.lol.pickHint) out.push(`<div class="banner misthint">${ico(misty(S.run?.world)?.type || 'mist')}<b>${esc(S.lol.pickHint)}</b></div>`);
  if (S.lol.liveKills && run) {
    const k = Object.entries(S.lol.liveKills);
    out.push(`<div class="banner live"><b>🔴 En partie</b>${k.length ? k.map(([c, n]) => `<span class="chip"><img src="${img(c)}" alt="">${esc(cname(c))} ×${n} <i>${dropPct(run, c, n)}</i></span>`).join('') : '<span class="muted">Pas encore de kill.</span>'}</div>`);
  }
  if (!run) return out.join('');
  // la roue et l'Honor Ball ne s'affichent que dans l'onglet Roulette (pastille sur l'onglet)
  if (S.saveNotice) out.push(`<div class="banner over">⚠ <span>${esc(S.saveNotice)}</span></div>`);
  if (S.pendingGame) out.push(killsForm());
  if (run.world && run.status === 'active' && tab !== 'mountain') out.push(mist.panel(run, { compact: true }) || worlds.panel(run, { compact: true }));
  if (run.event) {
    const ev = run.event; const rocket = ev.type === 'teamRocket';
    const ICON = { pc: '🏥', role: '🧭', flash: '⚡', superBall: '🔵', tallGrass: '🌿', rival: '⚔' };
    out.push(`<div class="evpop ${rocket ? 'rocket' : ''}"><div class="evico">${rocket ? (ev.key ? `<img src="${img(ev.key)}" alt="">` : '') + `<span class="r-logo">${JB_LOGO}</span>` : `<span>${ICON[ev.type] || '✨'}</span>`}</div>
      <div class="grow"><div class="evtitle">${esc(ev.name)} · <span>Événement en cours</span></div><div class="evtext">${esc(ev.text)}</div></div>
      <div class="evleft">${rocket ? 'Gagne la<br>prochaine partie' : 'Prochaine<br>partie'}</div></div>`);
  }
  if (run.arena && run.status === 'active' && tab === 'mountain') out.push(`<div class="banner arena" style="--c:${TIER_COLORS[run.arena.tier]}"><span class="aico">🏟</span><b>Arène ${esc(S.tiers[run.arena.tier] || run.arena.tier)}</b><span>${esc(run.arena.challenge.text)}</span></div>`);
  if (run.pcOpen && tab === 'pc') out.push(run.world?.type === 'market'
    ? '<div class="banner event">🐸 <b>Le Marché</b><span>Le PC est ouvert tant que le bateau est là.</span></div>'
    : '<div class="banner event">🏥 <b>Centre Pokémon</b><span>Le PC est ouvert jusqu\'à la prochaine partie.</span><span class="grow"></span><button class="small" data-action="closePc">Fermer le PC</button></div>');
  if (run.status === 'over') out.push('<div class="banner over">☠ <b>Run terminée.</b><span class="grow"></span><button class="primary" data-action="newRunPrompt">Nouvelle run</button></div>');
  return out.join('');
}

const liveCaught = (run, key) => Object.values(run.live || {}).some((g) => g.caught[key]);
function dropPct(run, key, n) {
  if (liveCaught(run, key)) return 'capturé';
  if (run.champions[key]) return 'possédé';
  if (run.drowned?.includes(key)) return 'Carnet !';
  if (run.blade && Object.keys(S.lol.liveKills || {}).find((k) => S.lol.liveKills[k] > 0 && !run.champions[k]) === key) return 'Lame !';
  const r = run.rules.drops;
  const flat = run.event?.type === 'tallGrass' ? 0.03 : 0;
  const mult = (run.event?.type === 'superBall' ? 2 : 1) * (run.boost?.superBall ? 2 : 1);
  let miss = 1; // un tirage par kill
  for (let i = 0; i < n; i++) miss *= 1 - Math.min(r.max, (r.base + i * r.perExtraKill + flat) * mult);
  return `${Math.round((1 - miss) * 100)} %`;
}

function killsForm() {
  const g = S.pendingGame;
  return `<div class="banner capture" style="display:block"><b>Partie terminée avec ${esc(cname(g.champion))} (${g.win ? 'victoire' : 'défaite'}).</b>
    <div class="muted">L'app n'a pas pu suivre la partie en direct. Indique combien de fois tu as tué chaque adversaire${g.totalKills != null ? ` (total : ${g.totalKills})` : ''}.</div>
    <form id="killsForm"><div class="kills">${(g.enemies || []).map((k) => `<label><img src="${img(k)}" alt="">${esc(cname(k))}<input type="number" min="0" max="50" value="0" name="${esc(k)}"></label>`).join('')}</div>
    <div class="row"><button class="primary" type="submit">Valider la partie</button><button type="button" data-action="skipGame">Ignorer cette partie</button></div></form></div>`;
}

// niveau maximum : un champion transcendé peut dépasser la limite
const capOf = (c) => S.run.rules.levels.max + (c.ascended ? S.ascendedLevels : 0);
const badges = (c) => mist.badge(c) || worlds.badge(c);
function card(c, opts = {}) {
  const run = S.run;
  const maxLv = capOf(c);
  const pct = c.level >= maxLv ? 100 : Math.round(100 * c.xp / S.xpTable[c.level - 1]);
  const tags = [
    c.legendary ? '<span class="tag legend">🌟 Légendaire</span>' : '',
    c.held ? `<span class="tag held" title="${esc(S.items[c.held]?.name)}">${itemIco(c.held, S.items[c.held]?.icon)} ${esc(S.items[c.held]?.name)}</span>` : '',
    c.stage ? `<span class="tag gold">${'★'.repeat(c.stage)}</span>` : '',
    c.fallen ? '<span class="tag angry">En sursis</span>' : '',
    c.resting ? '<span class="tag tired">😴 Refuse</span>' : '',
    c.status === 'kidnapped' && !captive(c) ? `<span class="tag kid" data-tip="${esc(tipInfo('Kidnappé', STATUS_TIP.kidnapped))}">⛓ Kidnappé</span>` : '',
    c.status === 'gone' ? '<span class="tag angry">Parti</span>' : '',
  ].join('');
  const dead = c.status === 'dead' || c.status === 'gone';
  return `<div class="card ${c.frozen ? 'frozen' : ''} ${c.status === 'revenant' ? 'revenant' : ''} ${c.corrupted && !dead ? 'corrupted' : c.fragment && !dead ? 'fragmented' : ''} ${c.shiny ? 'shiny' : ''} ${c.legendary ? 'legendary' : ''} stage${c.stage} ${dead ? 'dead' : ''} ${S.lol.pick === c.key ? 'picked' : ''}" ${['team', 'pc', 'pension'].includes(c.status) && run.status === 'active' ? 'draggable="true"' : ''} data-action="detail" data-key="${esc(c.key)}" style="--splash:url('${cardSplash(c)}');--load:url('${loadArt(c)}')">
    <div class="art"></div>${badges(c)}
    ${(c.ribbons || []).length ? `<div class="cribbons" data-tip="ribbons:${esc(c.key)}">${c.ribbons.map((rb) => `<i style="color:${RIB_COL[rb.replace('Ruban ', '')] || 'var(--gold)'}">${ico('ribbon')}</i>`).join('')}</div>` : ''}
    <div class="top"><div class="pwrap"><img class="portrait" src="${img(c.key)}" alt=""><span class="lvbadge">${c.level}</span></div>
      <div class="grow"><div class="name">${c.shiny ? PLAT : ''}${esc(c.nickname || cname(c.key))}</div><div class="nick">${c.nickname ? esc(cname(c.key)) : (dead && c.epitaph ? '' : '&nbsp;')}${dead && c.epitaph ? ` · « ${esc(c.epitaph)} »` : ''}</div>
      <div class="src src-${esc(c.source)}">${esc(SOURCES[c.source] || c.source)} · partie ${c.caughtGame}</div>
      <div class="cstats"><span>${ico('games')}<b>${c.games}</b></span><span>${ico('win')}<b>${c.wins}</b></span><span>${ico('kills')}<b>${c.kills}</b></span></div></div></div>
    ${run.rules.levels.enabled ? `<div class="xp" title="${c.xp} / ${S.xpTable[c.level - 1]} XP"><div style="width:${pct}%"></div></div>` : ''}
    <div class="tags">${tags}</div>
  </div>`;
}
// pendant la roue des skins, on garde l'ancien splash jusqu'à la fermeture
const skinHold = new Map();
const cardSplash = (c) => { if (skinHold.has(c.key)) c = { ...c, skin: skinHold.get(c.key) }; return c.skin != null ? `${DD}/img/champion/splash/${encodeURIComponent(c.key)}_${c.skin}.jpg` : splash(c.key, c.stage); };
// fondu entre l'ancien et le nouveau splash, sur la fiche et les cartes du champion
function skinCrossfade(key, oldUrl) {
  const sel = [`.card[data-key="${CSS.escape(key)}"] .art`, `.tslot[data-key="${CSS.escape(key)}"]`]; if (detailKey === key) sel.push('.dhead');
  document.querySelectorAll(sel.join(',')).forEach((el) => { const o = document.createElement('div'); o.className = 'skinxf'; o.style.backgroundImage = `url('${oldUrl}')`; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.append(o); setTimeout(() => o.remove(), 1500); });
}
const pcIsOpen = (run) => !(run.world?.type === 'mist' && run.world.phase !== 'horizon') && (run.rules.team.pcAccess === 'always' || run.pcOpen);
function moveButtons(c) {
  const run = S.run; const acts = [];
  if (run.status !== 'active') return '';
  if (c.fallen) return '<div class="mvrow muted small">Tombé au combat : il meurt dès que la roue a tourné.</div>';
  const pcOk = pcIsOpen(run);
  if (c.corrupted) return '<div class="mvrow muted small">Corrompu par Viego : il ne peut pas quitter l\'équipe.</div>';
  if (S.locks[c.key]) return `<div class="mvrow muted small">${esc(S.locks[c.key])}</div>`;
  const b = (to, label) => `<button class="mvb" data-action="move" data-key="${esc(c.key)}" data-to="${to}">${label}</button>`;
  if (c.status === 'team') { if (run.rules.pension.enabled) acts.push(b('pension', 'Envoyer à la Pension')); if (pcOk) acts.push(b('pc', 'Ranger au PC')); }
  if (c.status === 'pc' && pcOk) acts.push(b('team', 'Mettre dans l\'équipe'));
  if (c.status === 'pension') acts.push(b('team', 'Reprendre de la Pension'));
  return acts.length ? `<div class="mvrow">${acts.join('')}</div>` : '';
}

const byStatus = (st) => Object.values(S.run.champions).filter((c) => (Array.isArray(st) ? st.includes(c.status) : c.status === st)).sort((a, b) => a.link - b.link);

function teamView() {
  if (itemUse.active()) return itemUse.view(); // un objet en main : on choisit qui le reçoit
  const team = byStatus(['team', 'kidnapped']); const back = byStatus('revenant');
  const size = S.run.rules.team.size;
  return `<div class="panel teampanel"><h2>Équipe <span class="count">${team.length}/${size}</span> <span class="grow"></span><button class="small" data-action="recap" title="Télécharger une image de ta run">📸 Récap</button></h2>
    <div class="teamwrap">${pickHero()}<div class="grid team2 n${team.length}">${team.map((c) => card(c)).join('')}</div></div></div>
    ${back.length ? `<div class="panel"><h3 class="revh">${ico('death')} Réanimés par Mordekaiser <span class="muted small">hors équipe, à jouer quand tu veux</span></h3><div class="grid team2 revgrid">${back.map((c) => card(c)).join('')}</div></div>` : ''}
    ${teamInsights(team)}`;
}
// titres gagnés par un champion selon ce qu'il a accompli dans la run
function champTitles(c, all = Object.values(S.run.champions)) {
  const r = S.run.rules; const out = [];
  const score = (x) => (x.kills || 0) + 3 * (x.wins || 0);
  const alive = all.filter((x) => ['team', 'pc', 'pension', 'kidnapped', 'revenant'].includes(x.status));
  const best = alive.reduce((a, x) => (score(x) > score(a || { kills: -1 }) ? x : a), null);
  const wr = c.games ? c.wins / c.games : 0;
  if (best && best.key === c.key && score(c) > 0) out.push(['Carry', '#f5c542', 'Le champion qui porte la run : le plus de victoires et de kills parmi les champions encore en vie.']);
  if (c.source === 'starter') out.push(['Le Premier', '#60a5fa', 'Le starter : il est là depuis le début de l\'aventure.']);
  if (c.kills >= 15) out.push(['Boucher', '#ef4444', `${c.kills} kills au compteur.`]);
  if (c.games >= 5 && wr >= 0.6) out.push(['Increvable', '#34d399', `${Math.round(wr * 100)} % de victoires sur ${c.games} parties.`]);
  if (c.wins >= 10) out.push(['Machine à gagner', '#34d399', `${c.wins} victoires avec lui.`]);
  if (c.games >= 20) out.push(['Vétéran', '#a78bfa', `${c.games} parties jouées.`]);
  if (c.level >= capOf(c)) out.push(['Maître', '#f5c542', 'Niveau maximum atteint.']);
  if (c.inARow >= 2) out.push(['En feu', '#fb923c', `Joué ${c.inARow} fois d'affilée.`]);
  if (c.rescued) out.push(['Rescapé', '#f472b6', 'Libéré des griffes de la Team One.']);
  if (c.shiny) out.push(['Chromatique', '#fde68a', 'Un shiny, une chance sur 100.']);
  if (!c.games) out.push(['Recrue', '#94a3b8', 'Pas encore joué : il attend son heure.']);
  if (c.sinceLastPlayed >= r.neglect.warnAfter && c.status === 'team') out.push(['Délaissé', '#94a3b8', `Pas joué depuis ${c.sinceLastPlayed} parties.`]);
  return out;
}
const titleChips = (c, all) => champTitles(c, all).map(([t, col, txt]) => `<span class="ttl" style="--tc:${col}" data-tip="${esc(tipInfo(t, txt))}">${esc(t)}</span>`).join('');
function teamInsights(team) {
  if (!team.length) return '';
  const all = Object.values(S.run.champions);
  const games = team.reduce((a, c) => a + c.games, 0); const wins = team.reduce((a, c) => a + c.wins, 0);
  const kills = team.reduce((a, c) => a + c.kills, 0); const lv = team.reduce((a, c) => a + c.level, 0);
  const score = (x) => (x.kills || 0) + 3 * (x.wins || 0);
  const carry = [...team].sort((a, b) => score(b) - score(a))[0];
  const stat = (v, l, c) => `<span class="tsi" style="--c:${c}"><b>${v}</b>${l}</span>`;
  return `<div class="panel tinsight2">
    <div class="tsline">${stat(lv, 'niveaux', '#f5c542')}${stat((lv / team.length).toFixed(1), 'niv. moyen', '#60a5fa')}${stat(`${games ? Math.round((100 * wins) / games) : 0} %`, 'victoires', '#34d399')}${stat(kills, 'kills', '#ef4444')}
      <span class="grow"></span>${score(carry) > 0 ? `<span class="tcarry2" data-action="detail" data-key="${esc(carry.key)}"><img src="${img(carry.key)}" alt=""><small>Carry</small><b>${esc(carry.nickname || cname(carry.key))}</b></span>` : ''}</div>
    <div class="ttgrid">${team.map((c) => { const t = titleChips(c, all); return `<div class="trow2" data-action="detail" data-key="${esc(c.key)}"><img src="${img(c.key)}" alt=""><b>${esc(c.nickname || cname(c.key))}</b><div class="ttls">${t || '<span class="muted small">—</span>'}</div></div>`; }).join('')}</div>
  </div>`;
}
let pixHero = null;
function pickHero() {
  const c = S.run.champions[S.lol.pick];
  if (!c) return '';
  return `<div class="pickhero ${c.shiny ? 'shiny' : ''}"><small>Sélectionné</small><div id="pixSlot"></div><b>${c.shiny ? PLAT : ''}${esc(c.nickname || cname(c.key))}</b><span>Niv. ${c.level}${c.stage ? ' ' + '★'.repeat(c.stage) : ''}</span></div>`;
}
async function mountPix() {
  const slot = $('#pixSlot'); if (!slot) return;
  const c = S.run.champions[S.lol.pick]; if (!c) return;
  pixHero ||= import('/pixelchamp.js').then((m) => m.createPixelChamp());
  const ph = await pixHero; const sl = $('#pixSlot'); if (!sl) return;
  ph.set(c.key, c.skin ?? skinFor(c.key, c.stage)?.num ?? 0, c.shiny);
  if (ph.canvas.parentNode !== sl) sl.append(ph.canvas);
}
function pcView() {
  const pc = byStatus('pc'); const pen = byStatus('pension'); const r = S.run.rules;
  return `<div class="panel pcbox"><h2><span class="hico2">${ico('pcbox')}</span>PC <span class="count">${pc.length}</span> <span class="muted sub">${S.run.world?.type === 'mist' && S.run.world.phase !== 'horizon' ? 'Fermé par la Brume noire jusqu\'au départ de Viego' : r.team.pcAccess === 'always' ? 'Échanges libres' : S.run.pcOpen ? 'Ouvert' : 'Fermé : accessible avec l\'event Centre Pokémon'}</span></h2>
    ${pc.length ? `<div class="grid">${pc.map((c) => card(c)).join('')}</div>` : '<div class="empty">Le PC est vide. Au-delà de 6 champions, les captures arrivent ici.</div>'}</div>
    ${r.pension.enabled ? `<div class="panel pcbox pension"><h2 data-tip="${esc(tipInfo('Pension', `Jusqu'à ${r.pension.slots} champions. Ils ne jouent pas et ne peuvent pas mourir, mais gagnent +1 niveau toutes les ${r.pension.levelEvery} parties. Avec 2 champions dedans, un œuf apparaît toutes les ${r.pension.eggEvery} parties. Reprends un champion pour le remettre dans l'équipe.`))}"><span class="hico2">${ico('pension')}</span>Pension <span class="count">${pen.length}/${r.pension.slots}</span></h2>
    ${pen.length ? `<div class="grid">${pen.map((c) => card(c)).join('')}</div>` : '<div class="empty">Personne à la pension.</div>'}</div>` : ''}`;
}
// ---------- Pokédex ----------
const RARITY = { common: { n: 'Commun', c: '#94a3b8' }, rare: { n: 'Rare', c: '#60a5fa' }, epic: { n: 'Épique', c: '#a78bfa' }, legendary: { n: 'Légendaire', c: '#f5c542' } };
function dexView() {
  const dex = S.dex || {}; const run = S.run;
  const list = Object.values(champs).sort((a, b) => a.name.localeCompare(b.name));
  const state = (k) => {
    const c = run?.champions?.[k];
    if (c && (c.caughtAt || 0) >= (S.dexResetAt || 0)) return c.status === 'dead' || c.status === 'gone' ? 'dead' : 'run';
    const d = dex[k];
    return d?.runs?.length ? 'caught' : d?.seen ? 'seen' : 'unknown';
  };
  const counts = { all: list.length, run: 0, caught: 0, dead: 0, seen: 0, unknown: 0 };
  for (const c of list) counts[state(c.key)]++;
  const ever = list.filter((c) => dex[c.key]?.runs?.length).length;
  const q = dexSearch.toLowerCase();
  const shown = list.filter((c) => (dexFilter === 'all' || state(c.key) === dexFilter) && (!q || c.name.toLowerCase().includes(q)));
  const f = (id, label) => `<button class="small ${dexFilter === id ? 'on' : ''}" data-action="dexFilter" data-f="${id}">${label} <span class="count">${counts[id]}</span></button>`;
  return `<div class="panel"><h2>Pokédex <span class="count">${ever}/${list.length}</span> </h2>
    <div class="dexbar"><div style="width:${(100 * ever / list.length).toFixed(1)}%"></div></div>
    <div class="row" style="margin:12px 0">${f('all', 'Tous')}${f('run', '🟢 Dans la run')}${f('caught', '🔴 Déjà capturés')}${f('dead', '🪦 Morts (run)')}${f('seen', '👁 Croisés')}${f('unknown', '❔ Jamais vus')}
      <input id="dexSearch" class="grow" placeholder="Rechercher un champion…" value="${esc(dexSearch)}"></div>
    <div class="dex">${shown.map((c) => { const st = state(c.key); const d = dex[c.key]; return `<div class="dexcell ${st}" ${run?.champions?.[c.key] ? `data-action="detail" data-key="${esc(c.key)}"` : `data-action="dexInfo" data-key="${esc(c.key)}"`} title="${esc(c.name)}${d ? ` · capturé dans ${d.runs.length} run(s) · ${d.deaths} mort(s) · croisé ${d.seen} fois${d.maxLevel ? ` · niv. max ${d.maxLevel}` : ''}` : ''}">
      <img src="${img(c.key)}" alt="" loading="lazy">${d?.shiny ? '<i class="sh">✨</i>' : ''}${(S.legendaries || []).includes(c.key) ? '<i class="lg" title="Légendaire">🌟</i>' : ''}<span>${esc(c.name)}</span></div>`; }).join('') || '<div class="muted">Aucun champion.</div>'}</div></div>`;
}
document.addEventListener('input', (e) => { if (e.target.id === 'dexSearch') { dexSearch = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#dexSearch'); i?.focus(); i?.setSelectionRange(pos, pos); } });

// ---------- Succès ----------
function trophiesView() {
  const run = S.run; const got = run?.achievements || {}; const ever = S.trophies || {};
  const list = (S.achievements || []).filter((a) => !S.worlds[a.world]?.draft || got[a.id]); // ceux des events pas encore en jeu restent cachés
  const n = Object.keys(got).length;
  return `<div class="panel"><h2>Succès <span class="count">${n}/${list.length}</span> </h2>
    <div class="trophies">${list.map((a) => `<div class="trophy ${got[a.id] ? 'got' : ''}" ${a.world ? `tabindex="0" data-mtip="we" data-tip="ach:${a.id}"` : ''} style="--rc:${RARITY[a.rarity].c}">
      <div class="ti">${a.icon}</div><div class="grow"><b>${esc(a.name)}</b>${!got[a.id] && ever[a.id] ? ' <span title="Déjà obtenu dans une autre run">⭐</span>' : ''}<div class="muted small">${esc(a.text)}</div>
      <div class="rar">${RARITY[a.rarity].n}${got[a.id] ? ` · ${new Date(got[a.id]).toLocaleDateString('fr-FR')}` : ''}</div></div></div>`).join('')}</div></div>`;
}
// bulle d'un succès de World Event : le boss, l'event en deux phrases, et ce qu'il faut réussir
function achTip(id) {
  const a = (S.achievements || []).find((x) => x.id === id); const w = S.worlds[a?.world]; if (!w) return null;
  const at = S.run?.achievements?.[id];
  return { wc: WORLD_THEMES[a.world].color, type: a.world, html: `<div class="ath">${bossSvg(a.world)}<div><b>${esc(w.name)}</b><small>${w.small ? 'Event' : 'World Event'} de ${esc(w.boss)}</small></div></div><div>${esc(w.brief)}</div><div class="how">${esc(a.text)}${at ? ` Obtenu le ${new Date(at).toLocaleDateString('fr-FR')}.` : ''}</div>` };
}
async function trophyAnim(e) {
  sfx.achievement();
  const r = RARITY[e.rarity] || RARITY.common;
  const d = document.createElement('div');
  d.className = 'trophypop'; d.style.setProperty('--rc', r.c);
  d.innerHTML = `<div class="ti">${e.icon}</div><div><small>Succès débloqué · ${r.n}</small><b>${esc(e.name)}</b><div class="muted">${esc(e.text)}</div></div>`;
  document.body.append(d);
  if (e.rarity === 'epic' || e.rarity === 'legendary') burst({ y: 90, n: 90, colors: [r.c, '#fff'], star: true });
  await wait(3200); d.classList.add('out'); await wait(450); d.remove();
}

// ---------- classement du salon ----------
function leaderboard(R) {
  const rows = (R.players || []).filter((p) => p.view).map((p) => {
    const v = p.view; const ch = v.champions || [];
    const alive = ch.filter((c) => ['team', 'pc', 'pension', 'kidnapped'].includes(c.status)).length;
    const caught = ch.filter((c) => c.source !== 'starter').length;
    const dead = ch.filter((c) => c.status === 'dead' || c.status === 'gone').length;
    const lv = ch.reduce((a, c) => a + (c.level || 0), 0);
    const score = (v.badges?.length || 0) * 100 + caught * 20 + lv * 5 + (v.achievements || 0) * 15 + (v.counters?.wins || 0) * 3 - dead * 10;
    return { p, v, alive, caught, dead, lv, score };
  }).sort((a, b) => b.score - a.score);
  if (rows.length < 1) return '';
  const medal = ['🥇', '🥈', '🥉'];
  return `<div class="panel"><h2>Classement du salon</h2>
    <div class="lb"><div class="lb-head"><span>#</span><span>Dresseur</span><span>Badges</span><span>Captures</span><span>Morts</span><span>Niveaux</span><span>Succès</span><span>Score</span></div>
    ${rows.map((r, i) => `<div class="lb-row ${r.p.id === R.me ? 'me' : ''}"><span class="pos">${medal[i] || i + 1}</span><span><b>${esc(r.p.name)}</b>${r.v.hardcore ? ' <span class="tag angry">Hardcore</span>' : ''}${r.v.status === 'over' ? ' <span class="muted small">(run finie)</span>' : ''}</span>
      <span>🏅 ${r.v.badges?.length || 0}</span><span>🔴 ${r.caught}</span><span>🪦 ${r.dead}</span><span>⬆ ${r.lv}</span><span>🏆 ${r.v.achievements || 0}</span><span class="sc">${r.score}</span></div>`).join('')}</div>
    <p class="muted small">Score : 100 par badge, 20 par capture, 5 par niveau, 15 par succès, 3 par victoire, −10 par mort.</p></div>`;
}

// ---------- récap de run en image ----------
function loadImg(src) { return new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
async function makeRecap() {
  const run = S.run; if (!run) return;
  const W = 1200, H = 675; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const champsAll = Object.values(run.champions).sort((a, b) => b.level - a.level || a.link - b.link);
  const top = champsAll[0];
  const bg = top ? await loadImg(splash(top.key)) : null;
  if (bg) { g.drawImage(bg, 0, 0, W, H); } else { g.fillStyle = '#1d2a5c'; g.fillRect(0, 0, W, H); }
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(11,16,32,.96)'); gr.addColorStop(0.6, 'rgba(11,16,32,.82)'); gr.addColorStop(1, 'rgba(11,16,32,.45)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ef4444'; g.fillRect(0, 0, W, 8);
  g.fillStyle = '#fff'; g.font = '900 54px system-ui, Segoe UI, sans-serif'; g.fillText('NuzLoL', 60, 100);
  g.fillStyle = '#f5c542'; g.font = '700 26px system-ui, Segoe UI, sans-serif'; g.fillText(`Run de ${run.trainer}${run.rules.hardcore ? ' · Hardcore' : ''}${run.status === 'over' ? ' · terminée' : ''}`, 60, 145);
  const dead = champsAll.filter((c) => c.status === 'dead' || c.status === 'gone').length;
  const stats = [['Parties', run.counters.counted], ['Victoires', run.counters.wins], ['Captures', champsAll.filter((c) => c.source !== 'starter').length], ['Morts', dead], ['Badges', run.badges.length], ['Succès', Object.keys(run.achievements || {}).length]];
  stats.forEach(([l, v], i) => { const x = 60 + (i % 3) * 190, y = 215 + Math.floor(i / 3) * 110; g.fillStyle = 'rgba(255,255,255,.08)'; roundRect(g, x, y, 170, 92, 16); g.fill(); g.fillStyle = '#fff'; g.font = '900 40px system-ui, sans-serif'; g.fillText(String(v), x + 18, y + 50); g.fillStyle = '#9fb0e0'; g.font = '600 17px system-ui, sans-serif'; g.fillText(l.toUpperCase(), x + 18, y + 78); });
  if (run.bestTier) { g.fillStyle = '#cfd6f5'; g.font = '700 22px system-ui, sans-serif'; g.fillText(`Meilleur rang : ${S.tiers[run.bestTier] || run.bestTier}`, 60, 470); }
  g.fillStyle = '#cfd6f5'; g.font = '700 20px system-ui, sans-serif'; g.fillText('ÉQUIPE', 60, 525);
  const team = champsAll.filter((c) => c.status === 'team').slice(0, 6);
  const imgs = await Promise.all(team.map((c) => loadImg(img(c.key))));
  team.forEach((c, i) => {
    const x = 60 + i * 100, y = 545;
    g.save(); roundRect(g, x, y, 84, 84, 14); g.clip();
    if (imgs[i]) g.drawImage(imgs[i], x, y, 84, 84); else { g.fillStyle = '#2a3560'; g.fillRect(x, y, 84, 84); g.fillStyle = '#fff'; g.font = '700 14px system-ui'; g.fillText(cname(c.key).slice(0, 8), x + 6, y + 48); }
    g.restore();
    g.fillStyle = c.stage >= 2 ? '#f5c542' : '#1e40af'; g.beginPath(); g.arc(x + 76, y + 76, 16, 0, 7); g.fill();
    g.fillStyle = c.stage >= 2 ? '#1a1200' : '#fff'; g.font = '800 15px system-ui'; g.textAlign = 'center'; g.fillText(String(c.level), x + 76, y + 81); g.textAlign = 'left';
  });
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '500 14px system-ui'; g.fillText(new Date().toLocaleDateString('fr-FR'), W - 140, H - 24);
  let url;
  try { url = cv.toDataURL('image/png'); } catch { toast('Image impossible (images bloquées)', null, 'death'); return; }
  const a = document.createElement('a'); a.href = url; a.download = `NuzLoL-${run.trainer}-${new Date().toISOString().slice(0, 10)}.png`; a.click();
  toast('Récap téléchargé', null, 'gold', 'Partage-le où tu veux !'); sfx.item();
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// Cimetière en pixel art : une tombe par champion tombé, bougie, épitaphe, nuit étoilée
const pixCache = new Map();
function pixelate(url, n = 18) {
  if (pixCache.has(url)) return pixCache.get(url);
  pixCache.set(url, null);
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.drawImage(im, 0, 0, n, n);
      pixCache.set(url, c.toDataURL());
      document.querySelectorAll(`img.pxi[data-src="${CSS.escape(url)}"]`).forEach((e) => { e.src = pixCache.get(url); e.classList.add('px'); });
    } catch { /* image sans CORS : on garde l'originale */ }
  };
  im.src = url;
  return null;
}
const pxImg = (url) => { const d = pixelate(url); return `<img class="pxi ${d ? 'px' : ''}" data-src="${esc(url)}" src="${esc(d || url)}" alt="">`; };
// Ce qui l'a emporté donne son allure à la tombe. Les morts d'avant cette version n'ont que la raison écrite.
const tombKind = (c) => c.diedWorld || (c.spectre || /Viego/.test(c.deathReason) ? 'mist' : /Lissandra/.test(c.deathReason) ? 'ice' : /Loup/.test(c.deathReason) ? 'masks' : /Tahm Kench/.test(c.deathReason) ? 'market' : /Mordekaiser/.test(c.deathReason) ? 'death' : '');
const TOMB_ICO = { ice: 'ice', mist: 'mist', masks: 'masks', death: 'death', market: 'market' };
const SKYLINE = `<svg class="cm-far" viewBox="0 0 1000 130" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 92h60v-6h70v-8h90v8h80v-10h120v6h90v-10h130v8h110v-6h90v10h80v-6h80v52H0z"/><path d="M470 84V44h12V30h10V16h6V4h4v12h6v14h10v14h12v40zM532 84V56h48v-8h8v8h12v28zM120 84V58h-14v-6h14V40h-8v-6h8V22h5v20h12v6h-12v10h10v6h-10v20zM806 84V60h-10v-6h10V38h-12v-6h12V20h5v26h14v6h-14v12h8v6h-8v14zM250 88V72h-8v-6h8v-8h6v8h8v6h-8v16zM690 86V72h-8v-6h8v-8h6v8h8v6h-8v14zM900 90V78h-6v-5h6v-7h5v7h6v5h-6v12z"/><path class="lit" d="M487 52h6v10h-6zM548 64h5v8h-5zM572 64h5v8h-5z"/></svg>`;
function deadView() {
  const d = byStatus(['dead', 'gone']).sort((a, b) => (b.diedAt || 0) - (a.diedAt || 0));
  const lost = d.filter((c) => c.status === 'dead' && c.exiled), buried = d.filter((c) => !lost.includes(c)); // les âmes exilées n'ont pas de tombe : elles errent au fond
  const ev = misty(S.run.world)?.type || '';
  const reason = (c) => c.status === 'gone' ? 'Parti de la pension' : c.deathReason ? cap(c.deathReason) : 'Tombé au combat';
  const day = (c) => (c.diedAt ? new Date(c.diedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const tomb = (c, i) => {
    const nm = esc(c.nickname || cname(c.key)), gone = c.status === 'gone', k = gone ? '' : tombKind(c);
    return `<div class="cm-tomb ${k ? `k-${k}` : ''} ${gone ? 'gone' : ''} ${c.shiny ? 'shiny' : ''}" data-action="detail" data-key="${esc(c.key)}" style="--d:${(i % 7) * 0.37}s">
      <div class="stone">
        <span class="rip">${k && TOMB_ICO[k] ? ico(TOMB_ICO[k]) : ''}${gone ? 'ADIEU' : 'R.I.P'}</span>
        <span class="tav">${pxImg(img(c.key))}</span>
        <b class="tnm">${c.shiny ? '✦ ' : ''}${nm}</b>
        <span class="twhy">${esc(reason(c))}</span>
        ${day(c) ? `<time>${day(c)}</time>` : ''}
        ${gone ? '' : `<button class="tep ${c.epitaph ? '' : 'tadd'}" data-action="epitaph" data-key="${esc(c.key)}" title="Graver une épitaphe">${c.epitaph ? `« ${esc(c.epitaph)} »` : 'Graver une épitaphe'}</button>`}
      </div>
      <div class="mound"></div>${gone ? '' : '<span class="candle"><i></i></span>'}${ev === 'death' ? '<span class="wisps"><i></i><i></i><i></i></span>' : ''}
    </div>`;
  };
  const soul = (c, i) => `<button class="cm-soul" data-action="detail" data-key="${esc(c.key)}" style="left:${5 + ((i * 37.7) % 84)}%;top:${10 + ((i * 41) % 62)}px;--d:${-(i * 1.7)}s" data-tip="${esc(tipInfo('Âme exilée', 'Mordekaiser a gardé son âme. Elle ne reviendra plus.'))}"><span>${pxImg(img(c.key))}</span><b>${esc(c.nickname || cname(c.key))}</b></button>`;
  return `<div class="panel cemetery ${ev ? `ev-${ev} ${skinOf(ev)}` : ''} ${lost.length ? 'haunted' : ''}" ${ev ? `style="--wc:${WORLD_THEMES[ev].color}"` : ''}><div class="cm-sky"><span class="cm-stars"></span><span class="cm-moon"></span></div>${SKYLINE}<div class="cm-ground"></div>${ev === 'mist' ? MIST_TOP : ev ? edge(ev) : ''}
    <h2 class="cm-title">Cimetière <span class="count">${d.length}</span></h2>
    ${lost.length ? `<div class="cm-souls">${lost.map(soul).join('')}</div>` : ''}
    ${buried.length ? `<div class="cm-yard">${buried.map(tomb).join('')}</div>` : lost.length ? '<div class="cm-yard"></div>' : '<div class="cm-empty"><div class="cm-tomb ghost"><div class="stone"><span class="rip">ICI</span><span class="twhy">Personne</span></div><div class="mound"></div></div><p>Personne n\'est tombé. Pour l\'instant.</p></div>'}
    <div class="cm-air" aria-hidden="true">${ev === 'mist' ? FOG : ''}</div></div>`;
}
function bagView() {
  const run = S.run;
  const using = new Set(activeItems(run).map((x) => x.k)); const off = S.itemsLocked;
  const shownItems = Object.entries(S.items).filter(([k, it]) => !it.world || run.bag[k] > 0 || using.has(k) || k === 'ruinedBlade'); // les objets des World Events se découvrent
  // objet à donner à un champion : il passe au bout de la souris (useitem.js)
  const hand = (k, label = 'Utiliser') => `<button class="small" data-action="handItem" data-item="${k}" ${!off && run.bag[k] && run.status === 'active' && itemUse.possible(k) ? '' : 'disabled'}>${label}</button>`;
  const use = (k, label, on = true) => `<button class="small" data-action="useWorld" data-item="${k}" ${!off && run.bag[k] && on ? '' : 'disabled'}>${label}</button>`;
  const friends = (S.room?.players || []).filter((p) => p.id !== S.room.me && p.view?.status === 'active');
  const WORLD_ACT = {
    trueIce: () => hand('trueIce'),
    lambMask: () => hand('lambMask'),
    deathMace: () => hand('deathMace'),
    goldCoin: () => `<select data-w="w-choice">${Object.entries(S.items).filter(([, x]) => !x.legendary).map(([i, x]) => `<option value="${i}">${esc(x.name)}</option>`).join('')}</select>${use('goldCoin', 'Échanger')}`,
    drownedList: () => `<select data-w="w-key">${Object.values(champs).filter((c) => !run.champions[c.key] && !run.drowned?.includes(c.key)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}</select>${use('drownedList', 'Écrire son nom')}`,
    solarShard: () => use('solarShard', run.boost?.solar ? 'Actif' : 'Utiliser', !run.boost?.solar),
    hourglass: () => use('hourglass', 'Annuler ma dernière partie', S.canRewind),
    banner: () => (friends.length ? `<select data-w="w-to" aria-label="Ami à qui prêter">${friends.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>${hand('banner', 'Prêter')}` : '<span class="muted small">Rejoins un salon pour prêter un champion</span>'),
  };
  return `<div class="panel bagpanel"><h2><span class="hico2 bagico">${ico('backpack')}</span>Sac</h2>
    ${off ? '<div class="baglock">Partie en cours : tes objets sont bloqués jusqu\'au résultat.</div>' : ''}
    <div class="bag">${shownItems.map(([k, it]) => {
      const act = WORLD_ACT[k] ? (run.bag[k] ? WORLD_ACT[k]() : '') : k === 'superBall' ? `<button class="small" data-action="useItem" data-item="superBall" ${!off && run.bag[k] && !run.boost?.superBall ? '' : 'disabled'}>Utiliser</button>`
        : k === 'candy' || k === 'buildDisc' ? hand(k)
        : k === 'ruinedBlade' ? `<button class="small" data-action="useItem" data-item="ruinedBlade" ${!off && run.bag[k] && !run.blade ? '' : 'disabled'}>${run.blade ? 'Active' : 'Activer'}</button>`
        : k === 'honorBall' || k === 'repel' || it.auto ? '<span class="muted small">Automatique</span>'
        : it.held ? hand(k, 'Équiper') : '';
      return `<div class="itemcard ${using.has(k) ? 'using' : run.bag[k] ? '' : 'empty-item'}"><div class="ico">${itemIco(k, it.icon)}</div><div class="grow">
        <div class="ihead"><b>${esc(it.name)}</b><span class="count">×${run.bag[k] || 0}</span></div>${using.has(k) ? '<span class="inuse"><i></i>En cours</span>' : ''}
        ${it.rarity || it.held ? `<div class="itags">${it.rarity ? `<span class="tag rar-${it.legendary ? 'l' : it.rarity === 'peu commun' ? 'uc' : 'c'}">${esc(cap(it.rarity))}</span>` : ''}${it.held ? '<span class="tag">Tenu</span>' : ''}</div>` : ''}
        <div class="muted">${esc(it.text)}</div></div>${act ? `<div class="iact">${act}</div>` : ''}</div>`;
    }).join('')}</div></div>
    <div class="panel"><h2>Récompenses de niveau</h2><div class="rewards">${rewardTrack()}</div></div>`;
}
function rewardTrack(c, nextLv) {
  // une carte par niveau, une ligne par gain, avec des mots simples : « Évolution », « Ruban », « Objet », « Ticket skin »
  return Object.entries(S.rewards).map(([lv, r]) => {
    const n = Number(lv); const got = c && c.level >= n; const next = n === nextLv;
    const rows = [
      r.note ? `<div class="rw"><span class="rw-i">${ballSvg(0)}</span><span>${esc(r.note)}</span></div>` : '',
      r.title ? `<div class="rw rw-evo"><span class="rw-i">★</span><b>${esc(r.title)}</b></div>` : '',
      r.ribbon ? `<div class="rw" style="--rc:${RIB_COL[r.ribbon.replace('Ruban ', '')] || '#a855f7'}"><span class="rw-i rib">${ico('ribbon')}</span><span>${esc(r.ribbon)}</span></div>` : '',
      r.item ? `<div class="rw"><span class="rw-i">${itemIco(r.item, S.items[r.item].icon)}</span><span>${esc(S.items[r.item].name)}</span></div>` : '',
      [3, 6, 9].includes(n) ? `<div class="rw"><span class="rw-i">${ico('palette')}</span><span>Ticket skin</span></div>` : '',
    ].join('');
    return `<div class="reward ${got ? 'got' : ''} ${next ? 'next' : ''}"><div class="rlv">Niveau ${lv}${got ? '<i class="rw-ok">✓</i>' : next ? '<i class="rw-nx">prochain</i>' : ''}</div>${rows}</div>`;
  }).join('');
}
function statsPanel() {
  const run = S.run; const c = run.counters; const ch = Object.values(run.champions);
  const res = run.log.filter((x) => x.type === 'win' || x.type === 'loss');
  let streak = 0; let bestW = 0; let bestL = 0; let curL = 0;
  for (const x of res) { if (x.type === 'win') { streak++; curL = 0; } else { curL++; streak = 0; } bestW = Math.max(bestW, streak); bestL = Math.max(bestL, curL); }
  const wr = c.counted ? Math.round((100 * c.wins) / c.counted) : 0;
  const kills = ch.reduce((a, x) => a + (x.kills || 0), 0);
  const dead = ch.filter((x) => x.status === 'dead');
  const life = (x) => Math.max(0, (x.status === 'dead' ? (x.diedGame ?? c.counted) : c.counted) - (x.caughtGame || 0));
  const days = (x) => Math.max(0, ((x.diedAt || Date.now()) - (x.caughtAt || Date.now())) / 86400000);
  const top = (f) => ch.slice().sort((a, b) => f(b) - f(a))[0];
  const most = top((x) => x.games || 0); const killer = top((x) => x.kills || 0); const surv = top(life);
  const tile = (v, label, col) => `<div class="stile" style="--c:${col}"><b>${v}</b><span>${label}</span></div>`;
  const nm = (x) => esc(x.nickname || cname(x.key));
  const rows = ch.slice().sort((a, b) => (b.games || 0) - (a.games || 0) || life(b) - life(a));
  return `<div class="panel statsbig"><h2>Statistiques de la run</h2>
    <div class="stiles">
      ${tile(c.counted, 'parties jouées', '#60a5fa')}${tile(c.wins, 'victoires', '#34d399')}${tile(c.losses, 'défaites', '#f87171')}${tile(`${wr} %`, 'de victoires', '#a3e635')}
      ${tile(c.voided || 0, 'parties à vide', '#94a3b8')}${tile(kills, 'kills', '#f5c542')}${tile(ch.length, 'champions capturés', '#a78bfa')}${tile(dead.length, 'morts', '#ef4444')}
      ${tile(ch.filter((x) => x.shiny).length, 'shiny', '#fde68a')}${tile(ch.filter((x) => x.stage > 0).length, 'évolutions', '#22d3ee')}${tile(run.badges.length, 'badges', '#fb923c')}${tile(bestW, 'meilleure série de victoires', '#4ade80')}
    </div>
    ${ch.length ? `<div class="srecords">
      ${most?.games ? `<div data-action="detail" data-key="${esc(most.key)}"><img src="${img(most.key)}" alt=""><span>Le plus joué</span><b>${nm(most)}</b><em>${most.games} parties</em></div>` : ''}
      ${killer?.kills ? `<div data-action="detail" data-key="${esc(killer.key)}"><img src="${img(killer.key)}" alt=""><span>Le plus de kills</span><b>${nm(killer)}</b><em>${killer.kills} kills</em></div>` : ''}
      ${surv ? `<div data-action="detail" data-key="${esc(surv.key)}"><img src="${img(surv.key)}" alt=""><span>Plus longue vie</span><b>${nm(surv)}</b><em>${life(surv)} parties</em></div>` : ''}
      ${bestL ? `<div><span class="sicon">${ico('streak')}</span><span>Pire série</span><b>${bestL} défaite${bestL > 1 ? 's' : ''}</b><em>d'affilée</em></div>` : ''}
    </div>
    <table class="stable"><thead><tr><th>Champion</th><th>Statut</th><th>Niv.</th><th>Parties</th><th>Victoires</th><th>Kills</th><th>Durée de vie</th></tr></thead><tbody>
      ${rows.map((x) => `<tr data-action="detail" data-key="${esc(x.key)}" class="${x.status === 'dead' ? 'dead' : ''}"><td><img src="${img(x.key)}" alt="">${nm(x)}</td><td>${esc(STATUS_FR[x.status] || x.status)}</td><td>${x.level}</td><td>${x.games || 0}</td><td>${x.wins || 0}${x.games ? ` <small>(${Math.round((100 * (x.wins || 0)) / x.games)} %)</small>` : ''}</td><td>${x.kills || 0}</td><td>${life(x)} partie${life(x) > 1 ? 's' : ''} <small>· ${days(x) < 1 ? "moins d'un jour" : `${Math.round(days(x))} j`}</small></td></tr>`).join('')}
    </tbody></table>` : ''}
  </div>`;
}
function logView() {
  const items = [...S.run.log].reverse();
  const icons = { death: '☠', capture: '🔴', evolution: '✨', badge: '🏅', event: '🎲', void: '⛔', neglect: '😠', obedience: '😴', win: '🏆', loss: '💀', level: '⬆', item: '🎒', dev: '🛠', run: '🎬', move: '↔', build: '🛡' };
  return `${statsPanel()}${timeline()}<div class="panel"><h2>Journal</h2><div class="log">${items.map((i) => `<div class="item ${esc(i.type)}"><time>${new Date(i.t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time><span class="li">${icons[i.type] || '•'}</span><span>${esc(i.msg)}</span></div>`).join('')}</div></div>
  ${S.history.length ? `<div class="panel"><h2>Runs précédentes</h2><div class="log">${[...S.history].reverse().map((h) => `<div class="item"><time>${new Date(h.endedAt).toLocaleDateString('fr-FR')}</time><span>${h.games} parties, ${h.wins} victoires, ${h.captures} captures${h.bestTier ? `, meilleur rang ${esc(S.tiers[h.bestTier] || h.bestTier)}` : ''}${h.abandoned ? ' (abandonnée)' : ''}</span></div>`).join('')}</div></div>` : ''}`;
}

// ---------- montagne des rangs ----------
const ladder = (r) => {
  if (!r || !TIERS.includes(r.tier)) return null;
  const t = TIERS.indexOf(r.tier);
  if (t >= 7) return 2800 + (r.leaguePoints || 0);
  return t * 400 + ({ IV: 0, III: 1, II: 2, I: 3 }[r.division] ?? 0) * 100 + (r.leaguePoints || 0);
};
const ALT = (l) => Math.round(l); // altitude en mètres : 1 LP cumulé depuis le Fer IV = 1 m
const ladderT = (l) => trail(l, isCasu(S.run));
// ce qui fait grimper : les victoires de la run (Casu, par défaut) ou le rang LoL
const isCasu = (run) => run?.climb !== 'ranked';
const heightOf = (x) => (isCasu(S.run) ? winHeight(x?.counters?.wins || 0) : ladder(x?.lastRank));
const plWins = (n) => `${n} victoire${Math.abs(n) > 1 ? 's' : ''}`;
const campName = (wins) => S.tiers[TIERS[winTier(wins)]] || 'Camp de base';
const campColor = (wins) => TIER_COLORS[TIERS[winTier(wins)]] || '#60a5fa';
const climbSwitch = (casu) => `<button class="climbsw ${casu ? '' : 'ranked'}" role="switch" aria-checked="${!casu}" aria-label="Grimper au rang plutôt qu'aux victoires" data-action="climbMode" data-tip="info:${casu ? 'Casu|Chaque victoire de ta run te fait grimper. Clique pour suivre ton rang à la place.' : 'Ranked|Ton rang LoL te fait grimper ou glisser. Clique pour compter tes victoires à la place.'}"><i></i><span>${ico('win')} Casu</span><span>${ico('mountain')} Ranked</span></button>`;
let voxel = null; let zoomMeNext = false;
function mountainView() {
  const run = S.run;
  const others = (S.room?.players || []).filter((p) => p.id !== S.room.me && p.view).map((p) => ({ id: p.id, name: p.name, rank: p.view.lastRank, wins: p.view.counters?.wins || 0 }));
  const casu = isCasu(run); const wins = run.counters.wins;
  const best = casu ? winTier(wins) : run.bestTier ? TIERS.indexOf(run.bestTier) : -1;
  const l = heightOf(run);
  const curT = casu ? winTier(wins) : run.lastRank ? Math.min(7, TIERS.indexOf(run.lastRank.tier)) : -1;
  // Casu : un cran par victoire entre deux camps
  const notches = (i) => (i === 7 ? `<span class="dv wide ${curT === 7 ? 'cur' : ''}"><i style="width:${curT === 7 ? 100 : 0}%"></i><b>${curT === 7 ? plWins(wins) : 'Le sommet'}</b></span>`
    : Array.from({ length: WIN_STEPS[i + 1] - WIN_STEPS[i] }, (_, k) => `<span class="dv ${wins > WIN_STEPS[i] + k ? 'full' : ''}"><i style="width:${wins > WIN_STEPS[i] + k ? 100 : 0}%"></i></span>`).join(''));
  // échelle des rangs : un palier par rang, chacun découpé en 4 divisions (IV → I), du Fer (en bas) à Maître+ (en haut)
  const stairs = TIERS.slice(0, 8).map((t, i) => {
    const st = i === curT ? 'here' : i <= best || (l != null && l >= (i + 1) * 400) ? 'ok' : i === Math.max(curT, best) + 1 ? 'next' : '';
    const divs = casu ? notches(i) : i < 7 ? ['IV', 'III', 'II', 'I'].map((d, k) => {
      const from = i * 400 + k * 100; const fill = l == null ? 0 : Math.max(0, Math.min(1, (l - from) / 100));
      return `<span class="dv ${fill >= 1 ? 'full' : fill > 0 ? 'cur' : ''}"><i style="width:${Math.round(fill * 100)}%"></i><b>${d}</b></span>`;
    }).join('') : `<span class="dv wide ${l != null && l >= 2800 ? 'cur' : ''}"><i style="width:${l != null && l >= 2800 ? Math.min(100, ((l - 2800) / 400) * 100) : 0}%"></i><b>${l != null && l >= 2800 ? `${l - 2800} LP` : 'LP illimités'}</b></span>`;
    return `<div class="stair ${st}" style="--c:${TIER_COLORS[t]}"><div class="stop"><span class="sname">${esc(S.tiers[t])}${i === 7 ? ' +' : ''}</span>${st === 'next' ? '<span class="snext">prochain</span>' : st === 'here' ? '<span class="snext here">tu es ici</span>' : ''}<em>${casu ? plWins(WIN_STEPS[i]) : `${ALT(i * 400).toLocaleString('fr-FR')} m`}</em></div><div class="dvs ${casu ? 'thin' : ''}">${divs}</div></div>`;
  }).reverse().join('');
  const ev = run.event;
  return `<div class="panel adventure"><h2>Aventure <span class="grow"></span>${climbSwitch(casu)}${misty(run.world) ? `<span class="evchip mistchip" style="--wc:${WORLD_THEMES[run.world.type].color}">${S.worlds[run.world.type].small ? 'Event' : 'World Event'} · ${esc(S.worlds[run.world.type].name)}</span>` : ev ? `<span class="evchip">${esc(ev.name)} actif</span>` : ''}</h2>
    <div class="adv">
      <div class="alt">
        ${casu ? `<div class="alt-now" style="--c:${campColor(wins)}"><small>Ton camp</small><b>${esc(campName(wins))}${curT === 7 ? ' +' : ''}</b><span>${plWins(wins)}${curT < 7 ? ` · plus que ${WIN_STEPS[curT + 1] - wins} pour ${esc(S.tiers[TIERS[curT + 1]])}` : ''}</span></div>`
    : `<div class="alt-now" style="--c:${run.lastRank ? TIER_COLORS[run.lastRank.tier] : '#60a5fa'}">${run.lastRank ? `<small>Ton rang</small><b>${esc(S.tiers[run.lastRank.tier])} ${esc(['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(run.lastRank.tier) ? '' : run.lastRank.division || '')}</b><span>${run.lastRank.leaguePoints} LP · ${ALT(l).toLocaleString('fr-FR')} m</span>` : '<small>Pas encore classé</small><b>Camp de base</b><span>Joue une classée pour grimper</span>'}</div>`}
        <div class="stairs">${stairs}</div>
      </div>
      <div class="vox" id="voxSlot"></div>
    </div>
  </div>
  ${mist.panel(run) || worlds.panel(run)}
  <div class="adv-row adv3">
    ${teamCard(run)}
    ${captureCard(run, ladder(run.lastRank))}
    ${rivalsCard(run, l, others)}
  </div>
  <div class="adv-row adv3">
    ${runStatsCard(run)}
    ${eventCard(run)}
    ${recentCard(run)}
  </div>`;
}
function teamCard(run) {
  const team = byStatus('team');
  const slots = Array.from({ length: run.rules.team.size }, (_, i) => team[i]);
  return `<div class="adv-card teamcard"><h4>${ico('team')} Équipe · ${team.length}/${run.rules.team.size}</h4><div class="tgrid">${slots.map((x, i) => {
    if (!x) return `<div class="tslot empty">${ballSvg(0)}</div>`;
    const pct = x.level >= capOf(x) ? 100 : Math.round(100 * x.xp / S.xpTable[x.level - 1]);
    const hue = ['#ef4444', '#60a5fa', '#34d399', '#f5c542', '#a78bfa', '#fb923c'][i % 6];
    return `<div class="tslot ${x.frozen ? 'frozen' : ''} ${x.corrupted ? 'corrupted' : x.fragment ? 'fragmented' : ''} ${x.shiny ? 'shiny' : ''} ${x.legendary ? 'legendary' : ''}" style="--splash:url('${cardSplash(x)}');--h:${hue}" data-action="detail" data-key="${esc(x.key)}">
      ${badges(x)}<span class="tlv">${x.level}</span>${x.held ? `<span class="theld">${itemIco(x.held, S.items[x.held]?.icon || '')}</span>` : ''}
      <div class="tname">${x.shiny ? PLAT : ''}${esc(x.nickname || cname(x.key))}</div><div class="txp"><div style="width:${pct}%"></div></div></div>`;
  }).join('')}</div></div>`;
}
function captureCard(run, l) {
  const r = run.rules; const c = run.counters;
  const left = r.capture.placementGames - c.counted;
  let pct = 0; let center = ''; let title = ''; let sub = ''; let dots = '';
  if (left > 0) {
    const any = !r.capture.lostOnDefeat;
    title = any ? 'Chaque partie lance la roulette' : 'Chaque victoire lance la roulette'; pct = (c.counted / r.capture.placementGames) * 100;
    center = `<b>${left}</b><span>partie${left > 1 ? 's' : ''}</span>`;
    sub = any ? 'Victoire ou défaite. Si tu perds, la roue tourne avant la mort de ton champion.' : `Encore ${left} partie${left > 1 ? 's' : ''} où chaque victoire lance la roue.`;
    dots = Array.from({ length: r.capture.placementGames }, (_, i) => `<i class="${i < c.counted ? 'on' : ''}"></i>`).join('');
  } else if (r.capture.lpStep > 0 && c.captureMilestone != null && run.lastRank) {
    const step = r.capture.lpStep; const next = c.captureMilestone; const from = next - step;
    pct = Math.max(0, Math.min(100, ((l - from) / step) * 100));
    title = `Palier de ${step} LP`; center = `<b>${Math.max(0, next - l)}</b><span>LP</span>`;
    sub = `Encore ${Math.max(0, next - l)} LP pour la prochaine roue (palier jamais atteint).`;
    dots = Array.from({ length: 5 }, (_, i) => `<i class="${i < (from / step) % 5 ? 'on' : ''}"></i>`).join('');
  } else {
    const n = r.capture.winsStep; const w = Math.min(n - 1, c.winsSinceCapture || 0);
    pct = (w / n) * 100; title = n > 1 ? `${n} victoires = 1 roulette` : '1 victoire = 1 roulette'; center = `<b>${n - w}</b><span>victoire${n - w > 1 ? 's' : ''}</span>`;
    sub = r.capture.lpStep > 0 ? 'Hors classée. Le rythme se règle dans les Règles.' : 'Le rythme se règle dans les Règles.';
    dots = Array.from({ length: n }, (_, i) => `<i class="${i < w ? 'on' : ''}"></i>`).join('');
  }
  const R0 = 42; const C0 = 2 * Math.PI * R0;
  const wheels = run.pending?.wheels?.length || 0;
  const caught = Object.keys(run.champions).length;
  const boost = run.event?.type === 'superBall' ? 'Drops ×2 (Super Ball)' : run.event?.type === 'tallGrass' ? '+3 % par kill (Hautes herbes)' : null;
  return `<div class="adv-card capcard"><h4>${ico('wheel')} Prochaine roulette</h4>
    <div class="caprow"><div class="capring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="${R0}"/><circle class="fg" cx="50" cy="50" r="${R0}" stroke-dasharray="${C0}" stroke-dashoffset="${C0 * (1 - pct / 100)}"/></svg><div>${center}</div></div>
      <div class="grow"><div class="captitle">${esc(title)}</div><div class="capdots">${dots}</div><div class="muted small">${esc(sub)}</div></div></div>
    <div class="capchips">
      <span class="${wheels ? 'hot' : ''}">${ico('wheel')} ${wheels} roue${wheels > 1 ? 's' : ''} en attente</span>
      <span>${ico('dex')} ${caught} capturé${caught > 1 ? 's' : ''}</span>
      <span>${ico('kills')} ${Math.round(r.drops.base * 100)} % de drop au 1er kill</span>
      ${boost ? `<span class="hot">${ico('star')} ${esc(boost)}</span>` : ''}
    </div></div>`;
}
function rivalsCard(run, mine, others) {
  const fr = run.friendRivals || [];
  const casu = isCasu(run);
  // Casu : les joueurs du salon et le rival fantôme se comparent en victoires ; un ami LoL n'a que son rang
  const winRow = (name, wins, cls, id) => { const d = wins - run.counters.wins;
    return `<div class="rvrow ${cls}" data-action="voxFocus" data-id="${esc(id)}" title="Voir sa fiche sur la montagne" style="--c:${campColor(wins)}"><i></i><div class="grow"><b>${esc(name)}</b><span>${esc(campName(wins))} · ${plWins(wins)}</span></div>
      <em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? `${d > 0 ? '+' : '−'}${plWins(Math.abs(d))}` : 'égalité'}</em></div>`; };
  const row = (name, lad, rank, cls = '', id = '') => {
    const tier = rank ? rank.tier : lad != null ? TIERS[Math.min(7, Math.floor(lad / 400))] : null;
    const diff = casu || mine == null || lad == null ? null : lad - mine;
    return `<div class="rvrow ${cls}" ${id ? `data-action="voxFocus" data-id="${esc(id)}" title="Voir sa fiche sur la montagne"` : ''} style="--c:${tier ? TIER_COLORS[tier] : '#64748b'}"><i></i><div class="grow"><b>${esc(name)}</b><span>${tier ? `${esc(S.tiers[tier] || tier)}${rank?.division && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(rank.tier) ? ' ' + esc(rank.division) : ''}${rank ? ` · ${rank.leaguePoints} LP` : ''}` : 'Pas classé'}</span></div>
      <em class="${diff == null ? '' : diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${casu ? (tier ? 'en classée' : '—') : diff == null ? '—' : diff > 0 ? `+${diff} LP` : diff < 0 ? `${diff} LP` : 'égalité'}</em></div>`;
  };
  return `<div class="adv-card rivals"><h4>${ico('swords')} Rivaux <span class="grow"></span><button class="small" data-action="rivalPick">${fr.length ? 'Changer' : 'Choisir'}</button></h4>
    ${fr.map((f) => { const p = casu && rivals.player(f); return p?.view ? winRow(f.name, p.view.counters?.wins || 0, 'friend', `friend:${f.puuid}`) : row(f.name, f.ladder, f.rank, 'friend', `friend:${f.puuid}`); }).join('')}
    ${run.rival ? casu ? winRow(`${run.rival.name} (rival fantôme)`, heightWins(run.rival.ladder), 'ghost', 'ghost') : row(`${run.rival.name} (rival fantôme)`, run.rival.ladder, null, 'ghost', 'ghost') : ''}
    ${others.filter((p) => !fr.some((f) => rivals.player(f)?.id === p.id)).map((p) => casu ? winRow(p.name, p.wins, 'room', `room:${p.id}`) : row(p.name, ladder(p.rank), p.rank, 'room', `room:${p.id}`)).join('')}
    ${!fr.length ? '<div class="muted small">Choisis 1 ou 2 amis de ta liste LoL : leur rang est suivi sur la montagne.</div>' : `<label class="switch mini" title="Petite notification dans l'appli quand un ami monte ou descend"><input type="checkbox" id="friendNotif" ${localStorage.getItem('nuzlol-friendnotif') !== '0' ? 'checked' : ''}><span></span><b>Notifs de mes amis en direct</b></label>`}
    ${S.season && run.rules.seasons?.enabled ? `<div class="seasonbox"><b>${S.season.icon} ${esc(S.season.name)}</b><span>${esc(S.season.text)}</span></div>` : ''}</div>`;
}
function runStatsCard(run) {
  const c = run.counters; const ch = Object.values(run.champions);
  const wr = c.counted ? Math.round((100 * c.wins) / c.counted) : 0;
  const kills = ch.reduce((a, x) => a + (x.kills || 0), 0);
  const dead = ch.filter((x) => x.status === 'dead').length;
  return `<div class="adv-card statcard"><h4>${ico('games')} Ta run</h4><div class="sgrid">
    <div style="--c:#60a5fa"><b>${c.counted}</b><span>parties</span></div>
    <div style="--c:#34d399"><b>${wr} %</b><span>de victoires</span></div>
    <div style="--c:#f5c542"><b>${kills}</b><span>kills</span></div>
    <div style="--c:#a78bfa"><b>${ch.length}</b><span>captures</span></div>
    <div style="--c:#ef4444"><b>${dead}</b><span>morts</span></div>
    <div style="--c:#fb923c"><b>${run.badges.length}</b><span>badges</span></div></div></div>`;
}
function eventCard(run) {
  const ev = run.event; const ar = run.arena;
  return `<div class="adv-card evcard"><h4>${ico('star')} En ce moment</h4>
    ${ev ? `<div class="evnow"><b>${esc(ev.name)}</b><span>${esc(ev.text || '')}</span><small>Visible sur la montagne</small></div>` : '<div class="muted small">Aucun event en cours. Un event peut tomber après chaque partie.</div>'}
    ${ar ? `<div class="evnow arena" style="--c:${TIER_COLORS[ar.tier] || '#f5c542'}"><b>Arène ${esc(S.tiers[ar.tier] || ar.tier)}</b><span>${esc(ar.text || ar.name || 'Défi en cours')}</span></div>` : ''}</div>`;
}
function recentCard(run) {
  const recent = [...run.log].reverse().filter((x) => !['dev', 'move'].includes(x.type)).slice(0, 5);
  return `<div class="adv-card"><h4>${ico('log')} Derniers événements</h4>${recent.map((x) => `<div class="adv-log ${esc(x.type)}"><i></i><span>${esc(x.msg)}</span><time>${new Date(x.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time></div>`).join('') || '<div class="muted">Rien pour l\'instant.</div>'}</div>`;
}
// choix des rivaux dans la liste d'amis
let rivalSel = null;
async function rivalPicker() {
  let m = $('#rivalModal'); if (!m) { m = document.createElement('div'); m.id = 'rivalModal'; m.className = 'modal'; document.body.append(m); }
  m.innerHTML = '<div class="box rivalbox"><h2>Choisis tes rivaux</h2><div class="muted">Chargement de ta liste d\'amis…</div></div>';
  const d = await fetch('/api/friends', { method: 'POST' }).then((x) => x.json()).catch(() => ({}));
  const list = d.friends;
  rivalSel = new Set((S.run.friendRivals || []).map((f) => f.puuid));
  const draw = () => {
    m.innerHTML = `<div class="box rivalbox"><button class="close" data-action="rivalClose">${ico('close')}</button><h2>${ico('swords')} Choisis 1 ou 2 rivaux</h2>
      <p class="muted small">Leur rang classé est relevé après chacune de tes parties et toutes les 10 minutes. Ils apparaissent sur la montagne.</p>
      ${!list ? '<div class="empty">Liste d\'amis introuvable : lance le client LoL puis réessaie.</div>' : `<input id="rivalSearch" placeholder="Rechercher un ami…">
      <div class="rvlist">${list.map((f) => `<button class="rvf ${rivalSel.has(f.puuid) ? 'on' : ''}" data-action="rivalToggle" data-p="${esc(f.puuid)}" data-n="${esc(f.name)}" data-i="${f.icon ?? ''}"><i class="${f.online ? 'online' : ''}"></i><span>${esc(f.name)}</span>${rivalSel.has(f.puuid) ? ico('check') : ''}</button>`).join('') || '<div class="empty">Aucun ami.</div>'}</div>`}
      <div class="row" style="justify-content:center;margin-top:12px"><button data-action="rivalClose">Annuler</button><button class="primary" data-action="rivalSave" ${list ? '' : 'disabled'}>Valider (${rivalSel.size}/2)</button></div></div>`;
    const q = $('#rivalSearch'); if (q) q.addEventListener('input', () => { const v = q.value.toLowerCase(); m.querySelectorAll('.rvf').forEach((b) => { b.style.display = b.dataset.n.toLowerCase().includes(v) ? '' : 'none'; }); });
  };
  rivalPicker.list = list; rivalPicker.draw = draw; draw();
}
const loadArt = (c) => `${DD}/img/champion/loading/${encodeURIComponent(c.key)}_${c.skin ?? skinFor(c.key, c.stage)?.num ?? 0}.jpg`;
function favArt(run) {
  const c = run.favorite && run.champions[run.favorite]; if (!c || ['traded', 'gone'].includes(c.status)) return null;
  return { src: loadArt(c), icon: img(c.key), shiny: c.shiny, sprite: spriteUrl(c.key) };
}
// perso choisi par un joueur du salon (son champion favori), sinon Clawd
function roomFav(v) {
  const c = v.favorite && (v.champions || []).find((x) => x.key === v.favorite);
  return c && !['traded', 'gone'].includes(c.status) ? { icon: img(c.key), shiny: c.shiny, sprite: spriteUrl(c.key) } : null;
}
async function mountVoxel() {
  const host = () => $('#voxSlot'); if (!host()) return null;
  voxel ||= import('/voxel.js').then((m) => m.createVoxelMountain());
  const vx = await voxel; if (!host()) return null;
  if (vx.canvas.parentNode !== host()) host().append(vx.canvas);
  vx.onPick ||= (id) => { sfx.open(); if (id === 'boss') goEvent(); if (rivals.has(id)) rivals.open(id, vx); else rivals.close(); }; // le World Boss mène à la fenêtre de son event
  const run = S.run; const colors = ['#ef4444', '#60a5fa', '#34d399', '#f5c542', '#a78bfa', '#fb923c'];
  const casu = isCasu(run); const wins = run.counters.wins;
  const best = casu ? winTier(wins) : run.bestTier ? TIERS.indexOf(run.bestTier) : -1;
  const l = heightOf(run);
  const rk = (x) => (x ? `${S.tiers[x.tier] || x.tier}${x.division && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x.tier) ? ' ' + x.division : ''} · ${x.leaguePoints} LP` : 'Pas classé');
  const markers = [{ t: ladderT(l ?? 0), color: colors[0], me: true, label: `${run.trainer} · ${casu ? plWins(wins) : rk(run.lastRank)}` },
    ...(S.room?.players || []).filter((p) => p.id !== S.room.me && p.view && !(run.friendRivals || []).some((f) => rivals.player(f)?.id === p.id)).map((p, i) => ({ id: `room:${p.id}`, avatar: true, fav: roomFav(p.view), t: ladderT(heightOf(p.view) ?? 0), color: colors[(i + 1) % 6], label: casu ? `${p.name} · ${plWins(p.view.counters?.wins || 0)}` : p.name })),
    ...(run.friendRivals || []).map((f, i) => { const v = rivals.player(f)?.view; const w = casu && v ? v.counters?.wins || 0 : null; // ami du salon : comparé en victoires, comme les autres joueurs
      return { id: `friend:${f.puuid}`, avatar: true, fav: roomFav(v || {}) || (f.icon ? { icon: `${DD}/${version}/img/profileicon/${f.icon}.png` } : null), t: ladderT((w != null ? heightOf(v) : f.ladder) ?? 0), color: ['#f472b6', '#22d3ee'][i], label: `${f.name.split('#')[0]} · ${w != null ? plWins(w) : rk(f.rank)}` }; }),
    ...(run.rival ? [{ id: 'ghost', t: ladderT(run.rival.ladder), color: '#cbd5e1', label: run.event?.type === 'rival' ? `${run.rival.name} te défie : XP ×2` : run.rival.name }] : [])];
  const nextT = Math.max(best, l == null ? -1 : Math.min(7, Math.floor(l / 400))) + 1;
  const divisions = [];
  if (casu) { for (let w = WIN_STEPS[0]; w < WIN_STEPS[7]; w += 5) if (!WIN_STEPS.includes(w)) divisions.push({ t: ladderT(winHeight(w)), label: plWins(w), color: TIER_COLORS[TIERS[winTier(w)]], reached: wins >= w }); } // une borne toutes les 5 victoires
  else for (let t = 0; t < 7; t++) ['IV', 'III', 'II', 'I'].forEach((d, k) => { if (k) divisions.push({ t: ladderT(t * 400 + k * 100), label: `${S.tiers[TIERS[t]]} ${d}`, color: TIER_COLORS[TIERS[t]], reached: l != null && l >= t * 400 + k * 100 }); });
  const ev = run.event ? { ...run.event, name: run.event.key ? (run.champions[run.event.key]?.nickname || cname(run.event.key)) : null } : null;
  const world = worldShown();
  const risen = (c) => c.status === 'revenant' && c.revivedGame === run.counters.counted; // les réanimés courent jusqu'à la prochaine partie
  vx.update({ camps: TIERS.slice(0, 8).map((t, i) => ({ t: ladderT(i * 400), color: TIER_COLORS[t], reached: i <= best || (l != null && l >= i * 400), next: i === nextT, label: `${S.tiers[t]}${i === 7 ? ' +' : ''}` })), markers, divisions, event: ev, fav: favArt(run),
    // World Event : phase en cours, spectres des morts et prisonniers des World Boss
    mist: world ? { type: world.type, boss: S.worlds[world.type].boss, phase: world.phase, gauge: world.gauge, notches: world.notches, dir: world.dir ?? (world.since * 1.7) % (Math.PI * 2) } : null, // dir : d'où vient la brume
    walkers: Object.values(run.champions).filter((c) => (world?.phase !== 'horizon' && ((c.spectre && world?.type === 'mist') || (c.status === 'dead' && !c.exiled && world?.type === 'death') || c.frozen)) || captive(c) || risen(c)).slice(0, 14).map((c) => ({ id: `w:${c.key}`, kind: captive(c) || c.status === 'revenant' ? 'captive' : c.frozen ? 'frozen' : 'spectre', color: c.frozen ? WORLD_THEMES.ice.color : c.status === 'revenant' ? WORLD_THEMES.death.color : c.kidnappedBy === 'viego' || !captive(c) ? '#34d399' : WORLD_THEMES[c.kidnappedBy].color, label: `${c.nickname || cname(c.key)}${captive(c) ? ` · captif${c.kidnapLeft ? ` ${c.kidnapLeft} partie${c.kidnapLeft > 1 ? 's' : ''}` : ''}` : c.frozen ? ' · gelé' : c.status === 'revenant' ? ' · réanimé' : ''}`, icon: img(c.key), sprite: spriteUrl(c.key) })),
    // tombes des champions morts, plantées à l'altitude où ils sont tombés
    graves: Object.values(run.champions).filter((c) => c.status === 'dead').map((c) => ({ t: ladderT(casu ? winHeight(c.diedWins ?? 0) : c.diedLadder ?? 0), label: c.nickname || cname(c.key), shiny: c.shiny })) });
  rivals.refresh();
  // l'avatar grimpe (ou glisse) de l'ancienne position à la nouvelle, avec l'altimètre
  const L = l ?? 0, lk = `nuzlol-last${casu ? 'W' : 'L'}:${S.profile === 'admin' ? 'admin:' : ''}${run.createdAt}`, prev = localStorage.getItem(lk);
  if (prev != null && Number(prev) !== L && !document.hidden && !$('#weStage')) {
    const P = Number(prev), camp = (x) => Math.min(7, Math.floor(x / 400)), tierUp = camp(L) > camp(P);
    const dw = heightWins(L) - heightWins(P);
    vx.climb(ladderT(P), ladderT(L), { meters: ALT(L) - ALT(P), tierUp, label: casu ? `${dw > 0 ? '+' : '−'}${plWins(Math.abs(dw))}` : null, onEnd: () => { if (tierUp) sfx.badge(); } });
    setTimeout(() => (L > P ? sfx.climb : sfx.fall)(), 500);
  }
  if (!$('#weStage')) localStorage.setItem(lk, String(L)); // la montée attend la fin de la scène
  if (zoomMeNext) { zoomMeNext = false; vx.zoomMe(); }
  return vx;
}
// ouvre la page Aventure sur la fenêtre de l'event en cours
function goEvent() {
  if (tab !== 'mountain') { tab = 'mountain'; location.hash = tab; render(); }
  setTimeout(() => { const p = $('.mistpanel'); if (!p) return; p.scrollIntoView({ behavior: 'smooth', block: 'center' }); p.classList.remove('look'); void p.offsetWidth; p.classList.add('look'); }, 120);
}

function multiView() {
  return profiles.view(localStorage.getItem('nuzlol-server') || '');
}

// ---------- règles ----------
const LABELS = {
  starter: ['Starter', { choices: 'Champions proposés', rerolls: 'Relances autorisées' }],
  queues: ['Files comptées', { allowed: 'Files' }],
  remakeSeconds: 'Durée minimale (s) : en dessous, remake ignoré',
  team: ['Équipe', { size: 'Taille de l\'équipe', pcAccess: 'Accès au PC' }],
  capture: ['Captures', { lpStep: 'Classée : une roulette tous les … LP au lieu des victoires (0 : désactivé)', wheelWeighting: 'Pondération de la roue', wheelPool: 'Contenu de la roue', wheelSize: 'Taille de la roue (champions)' }],
  drops: ['Drops par kill', { enabled: 'Activés', base: 'Chance au 1er kill sur un champion', perExtraKill: 'En plus à chaque nouveau kill sur lui', max: 'Chance maximale d\'un kill', onDefeat: 'Possibles en défaite' }],
  shiny: ['Shiny', { chance: 'Chance de shiny' }],
  death: ['Mort', { onDefeat: 'Défaite = mort du champion joué' }],
  voidGames: ['Parties à vide', { penaltyKillRandom: 'Pénalité : un champion de l\'équipe meurt au hasard' }],
  neglect: ['Négligence', { enabled: 'Activée', warnAfter: 'Mécontent après … parties sans jouer', leaveAfter: 'Part après … parties sans jouer' }],
  obedience: ['Obéissance', { enabled: 'Activée', maxInARow: 'Refuse après … parties d\'affilée' }],
  levels: ['Niveaux et évolutions', { enabled: 'Activés', max: 'Niveau max', xpWin: 'XP par victoire', xpLoss: 'XP par défaite', xpPerKill: 'XP par kill', evolutions: 'Niveaux d\'évolution', maxLevelDropBonus: 'Niveau max : bonus de drop', maxLevelShinyMultiplier: 'Niveau max : multiplicateur shiny' }],
  build: ['Build hérité', { inherit: 'Un champion capturé arrive avec le build de l\'adversaire', forcedFirstGame: '1re partie : objets imposés', bonusXp: 'Bonus d\'XP si respecté' }],
  pension: ['Pension', { enabled: 'Activée', slots: 'Places', levelEvery: '+1 niveau toutes les … parties', eggEvery: 'Œuf toutes les … parties (à deux)' }],
  events: ['Events aléatoires', { enabled: 'Activés', chance: 'Chance après chaque partie', pool: 'Events possibles' }],
  world: ['World Events', { enabled: 'Activés', chance: 'Chance après chaque partie', minTeam: 'Champions vivants nécessaires', smallWithin: 'Entre deux World Events : un petit event, garanti en … parties', pool: 'Events possibles' }],
  multiplayer: ['Multijoueur', { exclusive: 'Captures exclusives (un champion par salon)', soulLink: 'Lien d\'âme' }],
  auto: ['Automatisation', { spinWheel: 'La roue tourne toute seule', spinDelay: 'Délai une fois revenu sur NuzLoL (s)' }],
  hardcore: 'Mode Hardcore',
  legendary: ['Légendaires', { enabled: 'Réservés aux World Events' }],
  classes: ['Faiblesses de classe', { enabled: 'Activées', xpPerEffectiveKill: 'XP par kill super efficace' }],
  arenas: ['Arènes', { enabled: 'Un défi à réussir pour chaque badge' }],
  rival: ['Rival', { enabled: 'Un rival grimpe la montagne avec toi' }],
  seasons: ['Saisons', { enabled: 'Un bonus différent chaque semaine' }],
  trainer: ['Progression de dresseur', { enabled: 'Récompenses selon le niveau total' }],
};
function field(path, val) {
  const id = path.join('.');
  if (id === 'queues.allowed') return Object.entries(QUEUES).map(([q, n]) => `<label class="hint" style="border:0;justify-content:flex-start"><input type="checkbox" data-rule="${id}" data-q="${q}" ${val.includes(Number(q)) ? 'checked' : ''}>${n}</label>`).join('');
  if (id === 'events.pool') return Object.entries(S.events).map(([k, n]) => `<label class="hint" style="border:0;justify-content:flex-start"><input type="checkbox" data-rule="${id}" data-q="${k}" ${val.includes(k) ? 'checked' : ''}>${esc(n)}</label>`).join('');
  if (id === 'world.pool') return `<span class="wpool">${Object.entries(S.worlds).filter(([, w]) => !w.draft && !w.small).map(([k, w]) => `<label class="hint" style="border:0;justify-content:flex-start"><input type="checkbox" data-rule="${id}" data-q="${k}" ${val.includes(k) ? 'checked' : ''}>${ico(k)} ${esc(w.name)} <small class="muted">${esc(w.boss)}${w.when ? ` · ${esc(w.when)}` : ''}</small></label>`).join('')}</span>`;
  if (id === 'team.pcAccess') return `<select data-rule="${id}"><option value="always" ${val === 'always' ? 'selected' : ''}>Toujours</option><option value="event" ${val === 'event' ? 'selected' : ''}>Seulement pendant l'event Centre Pokémon</option></select>`;
  if (id === 'capture.wheelWeighting') return `<select data-rule="${id}"><option value="kills" ${val === 'kills' ? 'selected' : ''}>Selon les kills</option><option value="uniform" ${val === 'uniform' ? 'selected' : ''}>Uniforme</option></select>`;
  if (id === 'capture.wheelPool') return `<select data-rule="${id}"><option value="mixed" ${val === 'mixed' ? 'selected' : ''}>Tués + hasard (façon Splinter)</option><option value="kills" ${val === 'kills' ? 'selected' : ''}>Seulement les champions tués</option><option value="all" ${val === 'all' ? 'selected' : ''}>Totalement au hasard</option></select>`;
  if (Array.isArray(val)) return `<input data-rule="${id}" data-array="1" value="${esc(val.join(', '))}">`;
  if (typeof val === 'boolean') return `<input type="checkbox" data-rule="${id}" ${val ? 'checked' : ''}>`;
  if (typeof val === 'number') return `<input type="number" step="any" data-rule="${id}" value="${val}">`;
  return `<input data-rule="${id}" value="${esc(val)}">`;
}
// le rythme de la roulette a son propre panneau, en tête de l'onglet
const PACE = new Set(['capture.placementGames', 'capture.winsStep', 'capture.lostOnDefeat']);
function pacePanel(r, locked) {
  const c = r.capture; const off = locked ? 'disabled' : '';
  const step = (k, min, max, title, text) => `<div class="pace-row"><div class="grow"><b>${title}</b><span class="muted small">${text}</span></div>
    <div class="stepper"><button type="button" data-action="pace" data-k="${k}" data-v="${c[k] - 1}" aria-label="Moins" ${locked || c[k] <= min ? 'disabled' : ''}>−</button><output>${c[k]}</output><button type="button" data-action="pace" data-k="${k}" data-v="${c[k] + 1}" aria-label="Plus" ${locked || c[k] >= max ? 'disabled' : ''}>+</button></div></div>`;
  return `<div class="panel pace"><h2>Rythme de la roulette</h2>
    <p class="muted">${locked ? 'L\'hôte du salon fixe ce rythme.' : 'Le changement s\'applique tout de suite à ta run.'}</p>
    ${step('winsStep', 1, 20, 'Victoires pour une roulette', c.lpStep > 0 ? 'Hors classée. En classée, c\'est un palier de LP, à régler plus bas dans Captures.' : 'Dans toutes les files, classée comprise.')}
    ${step('placementGames', 0, 20, 'Premières parties avec roulette', 'Au début de la run, chacune de ces parties donne une roulette.')}
    <div class="pace-row"><div class="grow"><b>Même en cas de défaite</b><span class="muted small">Pour ces premières parties. La roue tourne avant la mort du champion, donc la run continue.</span></div>
      <label class="switch"><input type="checkbox" data-pace="lostOnDefeat" aria-label="Même en cas de défaite" ${c.lostOnDefeat ? '' : 'checked'} ${off}><span></span></label></div></div>`;
}
function rulesForm(rules) {
  return Object.entries(rules).map(([k, v]) => {
    const lab = LABELS[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const [title, sub] = lab || [k, {}];
      return `<fieldset><legend>${esc(title)}</legend>${Object.entries(v).filter(([k2]) => !PACE.has(`${k}.${k2}`)).map(([k2, v2]) => `<label><span>${esc(sub[k2] || k2)}</span><span class="row">${field([k, k2], v2)}</span></label>`).join('')}</fieldset>`;
    }
    return `<fieldset><legend>Divers</legend><label><span>${esc(lab || k)}</span>${field([k], v)}</label></fieldset>`;
  }).join('');
}
function readRules(container) {
  const out = {};
  const set = (path, v) => { const ks = path.split('.'); let o = out; for (const k of ks.slice(0, -1)) o = o[k] ??= {}; o[ks.at(-1)] = v; };
  const groups = {};
  container.querySelectorAll('[data-rule]').forEach((el) => {
    const p = el.dataset.rule;
    if (el.dataset.q) { groups[p] ??= []; if (el.checked) groups[p].push(p === 'queues.allowed' ? Number(el.dataset.q) : el.dataset.q); return; }
    if (el.type === 'checkbox') set(p, el.checked);
    else if (el.type === 'number') set(p, Number(el.value));
    else if (el.dataset.array) set(p, el.value.split(',').map((x) => x.trim()).filter(Boolean).map((x) => (isNaN(x) ? x : Number(x))));
    else set(p, el.value);
  });
  for (const [p, v] of Object.entries(groups)) set(p, v);
  return out;
}
// quand un World Event arrive, en clair, avec les réglages de la run
function worldRulesView(r) {
  const w = r.world, pc = (x) => `${Math.round(x * 100)} %`; if (!w.enabled || !r.events.enabled) return '';
  const on = Object.entries(S.worlds).filter(([k, x]) => !x.draft && !x.small && w.pool.includes(k)); const sm = r.events.pool.length;
  return `<div class="panel wrules"><h2>Quand arrive un World Event ?</h2>
    <p><b>${pc(w.chance)} de chances après chaque partie</b>, dès que tout ceci est réuni :</p>
    <ul><li>tu as au moins ${w.minTeam} champions vivants ;</li><li>aucun World Event n'est en cours ;</li><li>un petit event est tombé depuis le dernier World Event. S'il se fait attendre, il est garanti au bout de ${w.smallWithin} parties.</li></ul>
    <p>Les World Events possibles ont la même chance d'être tirés, et un event déjà vu laisse passer les autres d'abord.</p>
    <div class="wrl">${on.map(([k, x]) => `<div style="--wc:${WORLD_THEMES[k].color}">${bossSvg(k)}<div><b>${esc(x.name)}</b><span>${esc(x.boss)}. ${x.when ? `Demande ${esc(x.when)}.` : 'Sans autre condition.'}</span></div></div>`).join('')}</div>
    <p>Petits events : ${pc(r.events.chance)} de chances après chaque partie, ${r.events.pool.includes('market') ? `dont le Marché de Tahm Kench (1 petit event sur ${sm}, sans condition)` : 'sans le Marché'}.</p></div>`;
}
function rulesView() {
  const R = S.room; const locked = R && R.host !== R.me; const u = S.update || {};
  return `${pacePanel(S.run.rules, locked)}${worldRulesView(S.run.rules)}<div class="panel rules"><h2>Règles de la run</h2>
    <p class="muted">Valeurs par défaut inspirées des lives de Splinter. ${locked ? 'Tu es dans un salon : c\'est l\'hôte qui fixe les règles.' : 'Modifiables à tout moment ; en salon, l\'hôte les partage avec tout le monde.'}</p>
    <form id="rulesForm">${rulesForm(S.run.rules)}${locked ? '' : '<div class="row"><button class="primary" type="submit">Enregistrer</button><button type="button" data-action="rulesReset">Valeurs par défaut</button></div>'}</form></div>
    ${locked ? '' : `<div class="panel"><h2>Préréglages</h2><div class="presets">${Object.entries(S.presets || {}).map(([k, p]) => `<button class="preset ${k === 'hardcore' && S.run.rules.hardcore ? 'on' : ''}" data-action="preset" data-p="${k}"><b>${k === 'hardcore' ? '💀 ' : k === 'chill' ? '🌿 ' : '🎮 '}${esc(p.name)}</b><span class="muted small">${esc(p.text)}</span></button>`).join('')}</div></div>`}
    <div class="panel"><h2>Import dans LoL</h2>
      <p class="muted">Le build d'un champion part tout seul dans le client. Tes propres pages de runes et ensembles d'objets ne sont jamais modifiés. En Partie rapide, il n'y a pas de sélection : clique sur « Importer dans LoL » dans la fiche, puis choisis la page NuzLoL avant de lancer la file.</p>
      <div class="row" style="gap:22px"><label class="switch"><input type="checkbox" data-import="runes" ${S.settings?.runes ? 'checked' : ''}><span></span><b>Runes au verrouillage</b></label>
      <label class="switch"><input type="checkbox" data-import="build" ${S.settings?.build ? 'checked' : ''}><span></span><b>Build dans la boutique</b></label></div></div>
    <div class="panel"><h2>Discord</h2>
      <p class="muted">Envoie automatiquement tes captures, morts, évolutions, badges et succès dans un salon Discord. Sur Discord : Paramètres du salon › Intégrations › Webhooks › Nouveau webhook › Copier l'URL. L'adresse reste sur ton PC, elle n'est jamais partagée au salon NuzLoL.</p>
      <form id="discordForm" class="row priv"><input name="discord" class="grow" placeholder="${S.settings?.discord ? esc(S.settings.discord) : 'https://discord.com/api/webhooks/…'}" autocomplete="off"><button type="submit">Enregistrer</button>${S.settings?.discord ? '<button type="button" data-action="discordTest">Tester</button><button type="button" data-action="discordOff">Déconnecter</button>' : ''}</form></div>
    <div class="panel"><h2>Mises à jour automatiques</h2>
      <p class="muted">L'app se met à jour toute seule à chaque lancement depuis le dépôt GitHub ${esc(u.repo || '')}. Ta run n'est jamais touchée.
      Version installée : <code>${esc((u.version || 'inconnue').slice(0, 7))}</code>. État : ${esc({ uptodate: 'à jour', available: 'mise à jour disponible', installed: 'mise à jour installée', restart: 'redémarre l\'app', error: 'erreur : ' + (u.error || ''), disabled: 'désactivées', unknown: 'vérification…' }[u.status] || u.status)}</p>
      <form id="tokenForm" class="row"><input type="password" name="token" class="grow" placeholder="${u.hasToken ? 'Jeton enregistré (colle-en un nouveau pour le remplacer)' : 'Jeton GitHub (dépôt privé)'}" autocomplete="off"><button type="submit">Enregistrer le jeton</button><button type="button" data-action="updCheck">Vérifier maintenant</button></form>
      <p class="muted small">Jeton : sur github.com, Settings › Developer settings › Fine-grained tokens › Generate new token, accès au dépôt NuzLoL en lecture seule (Contents: Read).</p></div>
    <div class="panel"><h2>Run</h2><div class="row"><button data-action="recap">📸 Récap en image</button><button data-action="abandon">Abandonner la run</button><span class="muted">Une run abandonnée reste dans l'historique.</span></div></div>`;
}

function manualView() {
  const team = [...new Set([...(S.playable || []), ...byStatus('team').map((c) => c.key)])].map((key) => ({ key })); // réanimés et morts de Mordekaiser compris
  const list = Object.values(champs).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="panel"><h2>Saisir une partie à la main</h2>
    <p class="muted">Si l'app n'a pas vu une partie (client fermé, partie jouée ailleurs…), ajoute-la ici.</p>
    <form id="manualForm"><div class="row" style="margin-bottom:10px">
      <label>Champion joué <select name="champion">${team.map((c) => `<option value="${esc(c.key)}">${esc(cname(c.key))}</option>`).join('')}<option disabled>──────</option>${list.filter((c) => !S.run.champions[c.key]).map((c) => `<option value="${esc(c.key)}">${esc(c.name)} (hors équipe)</option>`).join('')}</select></label>
      <label>Résultat <select name="win"><option value="1">Victoire</option><option value="0">Défaite</option></select></label>
      <label>File <select name="queueId">${Object.entries(QUEUES).map(([q, n]) => `<option value="${q}">${n}</option>`).join('')}</select></label></div>
      <div class="muted">Kills par adversaire (champion : nombre), séparés par des virgules. Ex. : Ahri 2, Lee Sin 1</div>
      <input name="kills" style="width:100%;margin:6px 0 12px" placeholder="Ahri 2, Lee Sin 1">
      <button class="primary" type="submit">Ajouter la partie</button></form></div>`;
}

// Pas de run ou starter pas encore choisi : tout se passe dans l'intro du Professeur Claude
// (aucun champion n'est montré avant l'animation).
function newRunView() {
  return `<div class="panel hero"><div class="ball big spin-slow"></div><h2>Le Professeur Claude t'attend</h2>
    <p class="muted">Choisis ton nom de dresseur et ton premier champion pour lancer l'aventure.</p>
    <button class="primary" style="margin-top:14px" data-action="introGo">Commencer l'aventure</button></div>`;
}
const starterView = newRunView;

// ---------- fiche champion ----------
// fermeture de la fiche : la carte rétrécit et s'efface
function closeDetail() {
  sfx.close(); detailKey = null; const m = $('#detail'); if (!m) return;
  m.classList.add('closing'); setTimeout(() => { if (m.classList.contains('closing')) m.remove(); }, 220);
}
function renderDetail() {
  const c = S.run?.champions?.[detailKey];
  let m = $('#detail');
  if (!c) { if (m && !m.classList.contains('closing')) m.remove(); detailKey = null; return; }
  if (m?.classList.contains('closing')) { m.remove(); m = null; }
  if (!m) { m = document.createElement('div'); m.id = 'detail'; m.className = 'modal'; document.body.append(m); }
  const run = S.run; const maxLv = capOf(c);
  const pct = c.level >= maxLv ? 100 : Math.round(100 * c.xp / S.xpTable[c.level - 1]);
  const b = c.build; const ch = champs[c.key] || {};
  const mustBuild = c.buildFirstGameDone ? [] : (b?.items || []).filter((i) => i.legendary !== false).slice(0, run.rules.build.forcedFirstGame); // comme le moteur : les bottes ne comptent pas
  const winrate = c.games ? Math.round(100 * c.wins / c.games) : 0;
  const acc = c.stage >= 2 ? '#f5c542' : c.stage ? '#60a5fa' : '#34d399';
  const nextLv = Object.keys(S.rewards).map(Number).find((lv) => lv > c.level);
  const next = nextLv ? S.rewards[nextLv] : null;
  const nextTxt = next ? [next.title, next.ribbon, next.item && S.items[next.item].name].filter(Boolean).join(' · ') : '';
  const stat = (ic, val, label, col) => `<div style="--sc:${col}"><i>${ico(ic)}</i><b>${val}</b><span>${label}</span></div>`;
  const html = `<div class="box detail ${c.shiny ? 'shiny plat' : ''} stage${c.stage}" style="--acc:${acc}">
    <div class="dhead" style="background-image:linear-gradient(180deg,rgba(11,16,32,0) 25%,rgba(14,20,42,.96) 100%),url('${cardSplash(c)}')">
      <button class="skinbtn" data-action="skinMenu" data-key="${esc(c.key)}" title="Choisir le skin">${ico('palette')}${c.skinTickets ? `<i>${c.skinTickets}</i>` : ''}</button>
      <button class="close" data-action="closeDetail" aria-label="Fermer">✕</button>
      <div class="lvring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" pathLength="100" style="stroke-dasharray:${pct} 100"/></svg><div class="lvin"><small>Niv.</small><b>${c.level}</b></div></div>
      <div class="dtitle grow"><div class="dname">${c.shiny ? PLAT : ''}<span>${esc(c.nickname || cname(c.key))}</span><button class="pen" data-action="nick" data-key="${esc(c.key)}" title="Changer le surnom">${ico('pencil')}</button><button class="favbtn ${run.favorite === c.key ? 'on' : ''}" data-action="favorite" data-key="${esc(c.key)}" title="${run.favorite === c.key ? 'Ton champion favori (clique pour retirer)' : 'En faire ton champion favori : photo de profil et perso sur la montagne'}">${ico('star')}</button></div>
        <div class="dsub">${c.nickname ? `<b>${esc(cname(c.key))}</b> · ` : ''}${esc(ch.title || '')}${c.stage ? ` <span class="gold">${'★'.repeat(c.stage)}</span>` : ''}</div>
        <div class="row" style="margin-top:10px;gap:6px"><span class="stpill st-${esc(c.status)}" data-tip="${esc(tipInfo(statusFr(c), statusTip(c)))}">${esc(statusFr(c))}</span>${c.corrupted && !captive(c) && c.status !== 'dead' ? `<span class="tag corrupt" data-mtip="bad" data-tip="${CORRUPT_TIP}">Corrompu</span>` : ''}${c.fragment && c.status !== 'dead' ? `<span class="tag fragm" data-mtip="frag" data-tip="${FRAG_TIP}">Fragment d'Isolde</span>` : ''}${mist.badge(c) ? '' : worlds.badge(c)}${(ch.tags || []).map((t) => `<span class="role" style="--rc:${ROLE_COL[t] || '#475569'}">${esc(ROLE_FR[t] || t)}</span>`).join('')}
        <span class="tag" data-tip="${esc(tipInfo(SOURCES[c.source] || c.source, SOURCE_TIP[c.source] ? `${SOURCE_TIP[c.source]} Capturé à la partie ${c.caughtGame}.` : `Capturé à la partie ${c.caughtGame}.`))}">${esc(SOURCES[c.source] || c.source)} · partie ${c.caughtGame}</span>${c.legendary ? `<span class="tag legend" data-tip="${esc(tipInfo('Légendaire', 'Champion rare, obtenu grâce à un World Event : il compte double pour certains succès.'))}">🌟 Légendaire</span>` : ''}${skinFor(c.key, c.stage) ? `<span class="tag gold" data-tip="${esc(tipInfo('Skin d\'évolution', 'Skin débloqué en faisant évoluer ce champion.'))}">🎨 ${esc(skinFor(c.key, c.stage).name)}</span>` : ''}${titleChips(c)}${run.rules.multiplayer.soulLink ? `<span class="tag" data-tip="${esc(tipInfo('Lien d\'âme', 'Si ce champion meurt, son partenaire lié chez ton coéquipier meurt aussi.'))}">Lien d'âme n°${c.link + 1}</span>` : ''}</div></div>
    </div>
    <div class="dbody">
      <div class="dxp"><b>${c.level >= maxLv ? 'Niveau max' : `${c.xp} / ${S.xpTable[c.level - 1]} XP`}</b><div class="xp"><div style="width:${pct}%"></div></div><b>${c.level >= maxLv ? '🏆' : `Niv. ${c.level + 1}`}</b></div>
      ${c.level >= maxLv ? '<div class="muted small">Maître : +1 % de drop et shiny ×2 avec ce champion.</div>' : ''}
      ${next ? `<div class="dnext"><span class="ico">${ico('gift')}</span><div>Prochaine récompense au <b>niveau ${nextLv}</b><div>${esc(nextTxt)}</div></div></div>` : ''}
      <div class="dstats">${stat('games', c.games, 'Parties', '#60a5fa')}${stat('win', c.wins, 'Victoires', '#34d399')}${stat('rate', winrate + ' %', 'Winrate', winrate >= 50 ? '#34d399' : '#fb923c')}${stat('kills', c.kills, 'Kills', '#ef4444')}${stat('streak', c.inARow, "D'affilée", c.inARow >= run.rules.obedience.maxInARow - 1 ? '#fb923c' : '#a78bfa')}${stat('idle', c.sinceLastPlayed, 'Sans jouer', c.sinceLastPlayed >= run.rules.neglect.warnAfter ? '#ef4444' : '#94a3b8')}</div>
      ${detailExtras(c)}
      <div class="dsec dbuild" style="--sc:#a78bfa"><h3><em>${ico('shield')}</em>Build</h3>
      ${b && (b.items?.length || b.runes) ? `
        ${b.runes?.keystone ? `<div class="runes"><span class="ks">✦ ${esc(b.runes.keystone)}</span><span>${esc(b.runes.primary || '')}</span><span>${esc(b.runes.secondary || '')}</span></div>` : ''}
        <div class="items">${(b.items || []).map((i) => `<div class="it ${mustBuild.includes(i) ? 'forced' : ''}" title="${esc(i.name || i.id)}"><img src="${itemImg(i.id)}" alt=""><span>${esc(i.name || i.id)}</span></div>`).join('')}</div>
        <div class="row" style="margin-top:8px">${b.from ? `<span class="muted small priv">Build de ${esc(b.from)}</span>` : ''}<span class="grow"></span>${S.lol.connected && !['dead', 'gone'].includes(c.status) ? `<button class="small" data-action="lolImport" data-key="${esc(c.key)}">Importer dans LoL</button>` : ''}</div>`
        : `<div class="row"><span class="muted grow">Pas encore de build (starter, œuf ou partie sans données).${run.bag.buildDisc > 0 ? '' : ' Une Capsule Technique peut lui en débloquer un.'}</span>${run.bag.buildDisc > 0 && run.status === 'active' && !c.fallen && ['team', 'pc', 'pension'].includes(c.status) ? `<button class="small gold" data-action="discOn" data-key="${esc(c.key)}" ${lockAttr()}>${itemIco('buildDisc')} Débloquer son build (${run.bag.buildDisc})</button>` : ''}</div>`}</div>
      ${(c.ribbons || []).length ? `<div class="dsec" style="--sc:#f5c542"><h3><em>${ico('ribbon')}</em>Rubans</h3><div class="row">${c.ribbons.map((r) => `<span class="ribbon" style="--rc:${RIB_COL[r.replace('Ruban ', '')] || '#a855f7'}">${ico('ribbon')} ${esc(r)}</span>`).join('')}</div></div>` : ''}
      <div class="dsec" style="--sc:#60a5fa"><h3><em>${ico('star')}</em>Récompenses de niveau</h3><div class="rewards rw5">${rewardTrack(c, nextLv)}</div></div>
      ${c.status === 'dead' ? `<div class="dsec" style="--sc:#ef4444"><h3><em>${ico('grave')}</em>Épitaphe</h3><div>${c.epitaph ? `« ${esc(c.epitaph)} »` : '<span class="muted">Aucune.</span>'}</div></div>` : ''}
      ${moveButtons(c)}<div class="row" style="margin-top:16px">${c.status === 'dead' ? `<button class="small" data-action="epitaph" data-key="${esc(c.key)}">🪦 Épitaphe</button>` : ''}
        ${run.bag.candy > 0 && !c.fallen && ['team', 'pc', 'pension'].includes(c.status) && c.level < maxLv && !(c.ice > 0) ? `<button class="small gold" data-action="candyOn" data-key="${esc(c.key)}" ${lockAttr()}>🍬 Super Bonbon (${run.bag.candy})</button>` : ''}</div>
    </div></div>`;
  // ne réécrit la fiche que si son contenu change, et sans rejouer l'animation d'ouverture
  if (m._html === html) return;
  const again = m._key === detailKey; const sc = m.querySelector('.box')?.scrollTop || 0;
  m.innerHTML = html; m._html = html; m._key = detailKey;
  if (again) { const bx = m.querySelector('.box'); bx.classList.add('noanim'); bx.scrollTop = sc; }
}
const lockAttr = () => (S.itemsLocked ? 'disabled title="Pas d\'objet pendant une partie"' : '');
function detailExtras(c) {
  const run = S.run; const alive = !c.fallen && ['team', 'pc', 'pension'].includes(c.status);
  const held = c.held ? S.items[c.held] : null;
  const heldOpts = Object.entries(S.items).filter(([k, it]) => it.held && run.bag[k] > 0);
  const tags = champs[c.key]?.tags || [];
  const beats = [...new Set(tags.flatMap((t) => S.classBeats?.[t] || []))];
  const weak = Object.entries(S.classBeats || {}).filter(([, v]) => tags.some((t) => v.includes(t))).map(([k]) => k);
  const chip = (t) => `<span class="role" style="--rc:${ROLE_COL[t] || '#475569'}">${esc(S.classFr?.[t] || t)}</span>`;
  return `<div class="dgrid2">
    <div class="dsec heldsec" style="--sc:#34d399"><h3><em>${ico('bag')}</em>Objet tenu</h3>${!held && !(alive && run.status === 'active' && heldOpts.length) ? '<div class="heldnone">Aucun</div>' : ''}${held ? `<div class="heldbox"><span class="hico" data-tip="${esc(c.held)}">${itemIco(c.held, held.icon)}</span><div class="grow"><b>${esc(held.name)}</b><div class="muted small">${esc(held.text)}</div></div>${alive && run.status === 'active' ? `<button class="small" data-action="unequip" data-key="${esc(c.key)}" ${lockAttr()}>Retirer</button>` : ''}</div>` : ''}
      ${alive && run.status === 'active' && heldOpts.length ? `<div class="row" style="margin-top:8px">${heldOpts.map(([k, it]) => `<button class="small" data-tip="${k}" data-action="equip" data-item="${k}" data-key="${esc(c.key)}" ${lockAttr()}>${itemIco(k, it.icon)} Donner ${esc(it.name)} (${run.bag[k]})</button>`).join('')}</div>` : ''}</div>
    ${run.rules.classes?.enabled !== false && tags.length ? `<div class="dsec" style="--sc:#fb923c"><h3><em>${ico('swords')}</em>Faiblesses de classe</h3>
      <div class="small"><span class="muted">Super efficace contre</span> ${beats.map(chip).join(' ') || '—'}</div>
      <div class="small" style="margin-top:6px"><span class="muted">Craint</span> ${weak.map(chip).join(' ') || '—'}</div>
      </div>` : ''}
  </div>`;
}
const PLAT = '<svg class="plat-star" viewBox="0 0 24 24" aria-label="Shiny"><defs><linearGradient id="platg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7c2"/><stop offset=".45" stop-color="#f5c542"/><stop offset="1" stop-color="#b8860b"/></linearGradient></defs><path fill="url(#platg)" stroke="#7a5a10" stroke-width="1" d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>';
const ROLE_FR = { Fighter: 'Combattant', Tank: 'Tank', Mage: 'Mage', Assassin: 'Assassin', Marksman: 'Tireur', Support: 'Support' };
const ROLE_COL = { Fighter: '#c2410c', Tank: '#15803d', Mage: '#2563eb', Assassin: '#7c3aed', Marksman: '#b45309', Support: '#0e7490' };

// ---------- console dev ----------
// console dev : déplaçable (par la barre du haut), redimensionnable (coin en bas à droite) et réductible
function devPlace(d) {
  const st = JSON.parse(localStorage.getItem('nuzlol-devpos') || '{}');
  if (st.x != null) { d.style.left = `${Math.min(innerWidth - 120, Math.max(0, st.x))}px`; d.style.top = `${Math.min(innerHeight - 40, Math.max(0, st.y))}px`; d.style.right = 'auto'; d.style.bottom = 'auto'; }
  if (st.w) { d.style.width = `${st.w}px`; d.style.height = `${st.h}px`; }
  d.classList.toggle('mini', !!st.mini);
  if (st.y != null) d.style.maxHeight = `${innerHeight - Math.max(0, st.y) - 12}px`;
  new ResizeObserver(() => { if (!d.classList.contains('mini') && d.offsetWidth) devSave(d); }).observe(d);
}
function devSave(d) {
  const r = d.getBoundingClientRect(); const old = JSON.parse(localStorage.getItem('nuzlol-devpos') || '{}');
  localStorage.setItem('nuzlol-devpos', JSON.stringify({ x: r.left, y: r.top, w: d.classList.contains('mini') ? old.w : r.width, h: d.classList.contains('mini') ? old.h : r.height, mini: d.classList.contains('mini') }));
}
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest?.('#devPanel .devhead'); if (!h || e.target.closest('button')) return;
  const d = $('#devPanel'); const r = d.getBoundingClientRect(); const ox = e.clientX - r.left, oy = e.clientY - r.top;
  d.style.right = 'auto'; d.style.bottom = 'auto'; if (!d.style.height) d.style.height = `${r.height}px`;
  const mv = (ev) => { d.style.left = `${Math.min(innerWidth - 80, Math.max(0, ev.clientX - ox))}px`; d.style.top = `${Math.min(innerHeight - 36, Math.max(0, ev.clientY - oy))}px`; d.style.maxHeight = `${innerHeight - d.offsetTop - 12}px`; };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); d.classList.remove('dragging'); devSave(d); };
  d.classList.add('dragging'); addEventListener('pointermove', mv); addEventListener('pointerup', up); e.preventDefault();
});
let devWorld = 'ice'; // World Event choisi dans la console
function renderDev() {
  let d = $('#devPanel');
  if (!devOpen) { d?.remove(); return; }
  if (!d) { d = document.createElement('aside'); d.id = 'devPanel'; document.body.append(d); devPlace(d); }
  // on ne redessine pas sous les doigts du joueur, sauf si l'event ou la sauvegarde a changé : ses boutons seraient périmés
  const w0 = S.run?.world; const devSig = [S.profile, S.run?.status, S.run?.counters?.counted, w0?.type, w0?.phase, w0?.game, w0?.ask?.id].join();
  if (d.dataset.sig === devSig && d.contains(document.activeElement) && document.activeElement.matches('select,input')) return;
  d.dataset.sig = devSig;
  const run = S.run;
  const mine = run ? Object.values(run.champions).sort((a, b) => a.link - b.link) : [];
  const sel = d.querySelector('#devChamp')?.value;
  const selAdd = d.querySelector('#devAdd')?.value; const selMist = d.querySelector('#mistChamp')?.value; const selWorld = d.querySelector('#worldChamp')?.value;
  const kills = d.querySelector('#devKills')?.value ?? 4;
  const others = Object.values(champs).filter((c) => !run?.champions?.[c.key]).sort((a, b) => a.name.localeCompare(b.name));
  d.innerHTML = `<div class="devhead"><b>🛠 Console dev</b><span class="muted small">F2</span><span class="grow"></span><button class="small" data-action="devMin" title="${d.classList.contains('mini') ? 'Agrandir' : 'Réduire'}">${d.classList.contains('mini') ? '▢' : '—'}</button><button class="small" data-action="devToggle">✕</button></div>
    <section class="devprof"><h4>Sauvegarde</h4><div class="seg"><button class="${S.profile !== 'admin' ? 'on' : ''}" data-action="devProfile" data-p="normal">🎮 Ma vraie run</button><button class="${S.profile === 'admin' ? 'on' : ''}" data-action="devProfile" data-p="admin">🛠 Admin (test)</button></div>
      <div class="muted small">${S.profile === 'admin' ? 'Copie à part : ni ta vraie run, ni ton Pokédex, ni tes succès ne bougent.' : S.cheats ? 'Mode démo : tu peux tout essayer.' : 'Les triches sont bloquées ici. Un clic sur Admin et tu testes sur une copie, sans toucher à ta run ni à ton Pokédex.'}</div>
      ${S.profile === 'admin' ? '<button class="small" data-action="devCopy">Repartir d\'une copie de ma vraie run</button>' : ''}</section>
    <fieldset class="devlock" ${S.cheats ? '' : 'disabled'}>
    ${!run || run.status === 'starter' ? '<p class="muted">Lance une run et choisis ton starter pour tout débloquer.</p>' : ''}
    ${run?.status === 'active' ? mist.dev(S, selMist) + worlds.dev(devWorld, selWorld) : ''}
    <section><h4>Partie</h4><div class="row">
      <button data-action="devGame" data-win="1">🏆 Victoire</button><button data-action="devGame" data-win="0">💀 Défaite</button>
      <label class="small">Kills <input id="devKills" type="number" min="0" max="30" value="${esc(kills)}" style="width:60px"></label></div>
      <div class="row"><button class="small" data-action="devLive">🔴 Simuler « en partie »</button><button class="small" data-action="devLiveKill">⚔ Kill en direct</button><button class="small" data-action="devLiveCatch">Bandeau de capture</button><button class="small" data-action="devLiveOff">Fin de simu</button></div>
      <div class="muted small">Après une simu « en partie », Victoire ou Défaite reprend les kills faits en direct.</div></section>
    <section><h4>Champion</h4><select id="devChamp">${mine.map((c) => `<option value="${esc(c.key)}" ${c.key === sel ? 'selected' : ''}>${esc(cname(c.key))} · ${esc(STATUS_FR[c.status])} · niv. ${c.level}</option>`).join('')}</select>
      <div class="row"><button class="small" data-action="devC" data-a="kill">☠ Tuer</button><button class="small" data-action="devC" data-a="revive">✚ Ressusciter</button><button class="small" data-action="devC" data-a="levelUp">⬆ +1 niveau</button><button class="small" data-action="devC" data-a="xp" data-n="60">+60 XP</button>
      <button class="small" data-action="devC" data-a="shiny">✨ Shiny</button><button class="small" data-action="devC" data-a="neglect">😠 Négliger</button><button class="small" data-action="devC" data-a="rest">😴 Fatigue</button><button class="small" data-action="devC" data-a="remove">🗑 Retirer</button><button class="small" data-action="devPick">🎯 Le sélectionner</button></div>
      <div class="row"><button class="small" data-action="devC" data-a="ticket">🎟 +1 Ticket skin</button>${(() => { const k = sel || mine[0]?.key; const sk = k ? skinCache[k] : null; if (k && !sk) loadSkins(k); return !sk ? '<span class="muted small">Skins en chargement…</span>' : !sk.length ? '<span class="muted small">Liste de skins indisponible</span>' : `<select id="devSkin">${sk.map((x) => `<option value="${x.num}">${esc(x.name)}${run.champions[k]?.skins?.includes(x.num) ? ' ✓' : ''}</option>`).join('')}</select><button class="small" data-action="devSkin">🎨 Donner ce skin</button>`; })()}</div></section>
    <section><h4>Ajouter un champion</h4><div class="row"><select id="devAdd">${others.map((c) => `<option value="${esc(c.key)}" ${c.key === selAdd ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="small" data-action="devAdd">Ajouter</button><button class="small" data-action="devAdd" data-shiny="1">Ajouter ✨</button></div></section>
    <section><h4>Rang</h4><div class="row"><button class="small" data-action="devWins" data-n="-1">−1 victoire</button><button class="small" data-action="devWins" data-n="1">+1 victoire</button><button class="small" data-action="devWins" data-n="5">+5 victoires</button></div><div class="row"><button class="small" data-action="devRank" data-lp="-400">−1 rang</button><button class="small" data-action="devRank" data-lp="-100">−100 LP</button><button class="small" data-action="devRank" data-lp="100">+100 LP</button><button class="small" data-action="devRank" data-lp="400">+1 rang</button></div></section>
    <section><h4>Events</h4><div class="row">${Object.entries(S.events).map(([k, n]) => `<button class="small" data-action="devEvent" data-type="${k}">${esc(n)}</button>`).join('')}<button class="small" data-action="devD" data-a="clearEvent">Annuler l'event</button></div></section>
    <section><h4>Objets</h4><div class="row">${Object.entries(S.items).map(([k, it]) => `<button class="small" data-action="devGive" data-item="${k}">${itemIco(k, it.icon)} +1 ${esc(it.name)}</button>`).join('')}</div></section>
    <section><h4>Divers</h4><div class="row"><button class="small" data-action="devD" data-a="wheel">🎡 Roue de test</button><button class="small" data-action="devD" data-a="pc">🏥 Ouvrir/fermer le PC</button><button class="small" data-action="devD" data-a="arenaWin">🏟 Valider l'arène</button><button class="small" data-action="devRival" data-lp="200">🏃 Rival +200</button><button class="small" data-action="devRival" data-lp="-200">Rival −200</button><button class="small" data-action="devJoker">🃏 Roue joker</button><button class="small" data-action="devDexReset">📕 Reset mon Pokédex</button></div></section></fieldset>
    <section><h4>Aperçus</h4><div class="row"><a class="small btnlink" href="/overlay-test" target="_blank">🖥 Outil overlay</a><button class="small" data-action="devIntro">🎬 Lancer l'intro</button><button class="small" data-action="devSession">🌙 Bilan de la soirée</button><button class="small" data-action="devPatch" title="Recharge la page comme au premier lancement de cette version">📜 Premier lancement du patchnote</button></div></section>`;
}

// ---------- animations ----------
const COLORS = ['#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#e11d48', '#0ea5e9'];
// Roulette de capture façon Splinter : 12 champions, ceux que tu as tués pèsent plus lourd.
function showWheel(cands, result, opts = {}) {
  return new Promise((done) => {
    wheelOpen = true;
    const total = cands.reduce((t, c) => t + c.weight, 0);
    const m = document.createElement('div');
    m.className = 'modal wheelmodal';
    m.innerHTML = `<div class="box wheelbox"><div class="wtitle"><span class="ball spin"></span><div><b>${esc(opts.title || 'Roulette de capture')}</b><small>${esc(opts.sub || `${cands.length} champions · ${cands.filter((c) => c.killed).length} tués par toi (chances bonus)`)}</small></div></div>
      <div class="wheelwrap"><div class="wlights"></div><div class="pointer"></div><canvas width="900" height="900"></canvas></div>
      <div class="wnow"><img alt=""><span>…</span></div><div class="result"></div></div>`;
    document.body.append(m);
    const cv = m.querySelector('canvas'); const g = cv.getContext('2d');
    const ptr = m.querySelector('.pointer'); const now = m.querySelector('.wnow');
    let a0 = 0;
    const segs = cands.map((c, i) => { const a = (c.weight / total) * Math.PI * 2; const sg = { ...c, start: a0, end: a0 + a, color: COLORS[i % COLORS.length] }; a0 += a; return sg; });
    const images = Object.fromEntries(cands.map((c) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = img(c.key); return [c.key, im]; }));
    const R = 430; const C = 450;
    // la roue statique est dessinée une fois dans un canvas hors écran, puis tournée
    const base = document.createElement('canvas'); base.width = base.height = 900;
    function paintBase() {
      const b = base.getContext('2d');
      b.clearRect(0, 0, 900, 900); b.save(); b.translate(C, C);
      for (const sg of segs) {
        const grd = b.createRadialGradient(0, 0, 60, 0, 0, R);
        grd.addColorStop(0, '#0b1020'); grd.addColorStop(0.55, sg.color + 'aa'); grd.addColorStop(1, sg.color);
        b.beginPath(); b.moveTo(0, 0); b.arc(0, 0, R, sg.start, sg.end); b.closePath(); b.fillStyle = grd; b.fill();
        b.strokeStyle = 'rgba(11,16,32,.9)'; b.lineWidth = 5; b.stroke();
        const mid = (sg.start + sg.end) / 2; const span = sg.end - sg.start;
        const sz = Math.max(46, Math.min(104, span * R * 0.62));
        b.save(); b.rotate(mid); b.translate(R - sz / 2 - 18, 0); b.rotate(Math.PI / 2);
        b.save(); b.beginPath(); b.arc(0, 0, sz / 2, 0, Math.PI * 2); b.closePath(); b.fillStyle = '#0b1020'; b.fill(); b.clip();
        const im = images[sg.key];
        if (im.complete && im.naturalWidth) b.drawImage(im, -sz / 2, -sz / 2, sz, sz);
        else { b.fillStyle = '#fff'; b.font = `bold ${sz * 0.42}px system-ui`; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText(cname(sg.key).slice(0, 2), 0, 2); }
        b.restore();
        b.beginPath(); b.arc(0, 0, sz / 2, 0, Math.PI * 2); b.lineWidth = sg.killed ? 6 : 4; b.strokeStyle = sg.killed ? '#fde68a' : '#0b1020'; b.stroke();
        if (sg.killed) { // pastille « tué » : viseur blanc dans un rond rouge
          const bx = sz / 2 - 8, by = -sz / 2 + 8, br = 19; b.beginPath(); b.arc(bx, by, br, 0, Math.PI * 2); b.fillStyle = '#dc2626'; b.fill(); b.lineWidth = 3; b.strokeStyle = '#0b1020'; b.stroke();
          b.strokeStyle = '#fff'; b.lineWidth = 3.2; b.beginPath(); b.arc(bx, by, 9.5, 0, Math.PI * 2); b.stroke();
          b.beginPath(); b.moveTo(bx - 15, by); b.lineTo(bx - 4, by); b.moveTo(bx + 4, by); b.lineTo(bx + 15, by); b.moveTo(bx, by - 15); b.lineTo(bx, by - 4); b.moveTo(bx, by + 4); b.lineTo(bx, by + 15); b.stroke();
          b.fillStyle = '#fff'; b.beginPath(); b.arc(bx, by, 2.6, 0, Math.PI * 2); b.fill(); }
        b.restore();
        b.save(); b.rotate(mid); b.textAlign = 'right'; b.textBaseline = 'middle'; b.fillStyle = '#fff'; b.shadowColor = '#000'; b.shadowBlur = 6;
        b.font = `800 ${span > 0.5 ? 26 : 21}px system-ui`;
        b.fillText(cname(sg.key).slice(0, 12), R - sz - 34, 0);
        b.restore();
      }
      b.restore();
      // jante
      b.beginPath(); b.arc(C, C, R + 2, 0, Math.PI * 2); b.lineWidth = 14; b.strokeStyle = '#0b1020'; b.stroke();
      b.beginPath(); b.arc(C, C, R + 2, 0, Math.PI * 2); b.lineWidth = 4; b.strokeStyle = '#f5c542'; b.stroke();
    }
    function draw(rot) {
      g.clearRect(0, 0, 900, 900);
      g.save(); g.translate(C, C); g.rotate(rot); g.drawImage(base, -C, -C); g.restore();
      // pokéball au centre
      g.save(); g.translate(C, C);
      g.beginPath(); g.arc(0, 0, 70, Math.PI, 0); g.fillStyle = '#ef4444'; g.fill();
      g.beginPath(); g.arc(0, 0, 70, 0, Math.PI); g.fillStyle = '#f4f4f4'; g.fill();
      g.fillStyle = '#111'; g.fillRect(-70, -7, 140, 14);
      g.beginPath(); g.arc(0, 0, 70, 0, Math.PI * 2); g.lineWidth = 9; g.strokeStyle = '#111'; g.stroke();
      g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fillStyle = '#f4f4f4'; g.fill(); g.lineWidth = 8; g.stroke();
      g.restore();
    }
    const lights = m.querySelector('.wlights');
    lights.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="--a:${i * 15}deg;--d:${(i % 2) * 0.35}s"></i>`).join('');
    const target = segs.find((sg) => sg.key === result) || segs[0];
    const landing = target.start + (target.end - target.start) * (0.25 + Math.random() * 0.5);
    const turns = 8 + Math.floor(Math.random() * 3);
    const final = -Math.PI / 2 - landing + Math.PI * 2 * turns;
    const dur = 6800;
    let lastSeg = null;
    const ready = Promise.race([Promise.all(Object.values(images).map((im) => (im.complete ? 1 : new Promise((r) => { im.onload = r; im.onerror = r; })))), wait(1500)]);
    ready.then(() => {
      paintBase(); draw(0);
      const t0 = performance.now() + 450;
      (function frame(t) {
        const k = Math.max(0, Math.min(1, (t - t0) / dur));
        const e = 1 - Math.pow(1 - k, 3.6); // ralentit longtemps, comme une vraie roue
        const rot = final * e;
        draw(rot);
        const at = (((-Math.PI / 2 - rot) % (Math.PI * 2)) + Math.PI * 4) % (Math.PI * 2);
        const seg = segs.find((sg) => at >= sg.start && at < sg.end);
        if (seg && seg !== lastSeg) {
          lastSeg = seg; sfx.tick();
          ptr.classList.remove('flick'); void ptr.offsetWidth; ptr.classList.add('flick');
          now.querySelector('img').src = img(seg.key); now.querySelector('span').textContent = cname(seg.key);
        }
        if (k < 1) requestAnimationFrame(frame);
        else {
          m.classList.add('won'); reveal(result);
          lights.classList.add('won');
          m.querySelector('.result').innerHTML = `<div class="wwin" style="--splash:url('${splash(result)}')"><img src="${img(result)}" alt=""><div><small>${esc(opts.label || 'La roue a choisi')}</small><b>${esc(cname(result))}</b></div></div>`;
          sfx.win();
          burst({ y: innerHeight / 2, n: 120 });
          setTimeout(() => { m.classList.add('out'); setTimeout(() => { m.remove(); wheelOpen = false; done(); }, 350); }, 2200);
        }
      })(performance.now());
    });
  });
}

async function overlayCine(html, cls, ms, color = null) {
  const d = document.createElement('div'); if (color) d.style.setProperty('--wc', color);
  d.className = `cine ${cls}`;
  d.innerHTML = html;
  document.body.append(d);
  await wait(ms);
  d.classList.add('out');
  await wait(350);
  d.remove();
}

async function catchAnim(key, shiny, source) {
  if (shiny) return shinyCatchAnim(key, source);
  sfx.shake();
  setTimeout(() => sfx.click3(), 1350);
  setTimeout(() => { sfx.capture(); burst({ colors: shiny ? ['#f5c542', '#fff7c2', '#fde68a'] : undefined, star: shiny }); }, 1500);
  await overlayCine(`<div class="catchball"><span class="ball huge"></span></div><div class="reveal"><img src="${img(key)}" alt=""><div class="txt">${shiny ? '✨ ' : ''}${esc(cname(key))} capturé !</div><div class="muted">${esc(SOURCES[source] || '')}${shiny ? ' · Shiny !' : ''}</div></div>`, 'catch', 3000);
  toast(`${cname(key)} capturé${shiny ? ' ✨' : ''}`, key, 'capture', SOURCES[source]);
}

async function shinyCatchAnim(key, source) {
  // même début que d'habitude, puis la ball hésite, tremble encore… et éclate en lumière dorée
  sfx.shake();
  const d = document.createElement('div'); d.className = 'cine catch shinycatch';
  d.innerHTML = `<div class="catchball"><span class="ball huge"></span></div><div class="rays"></div><div class="flash"></div>
    <div class="reveal sh"><div class="shimg"><img src="${img(key)}" alt=""></div><div class="txt gold">${PLAT}${esc(cname(key))} est shiny !</div><div class="muted">${esc(SOURCES[source] || '')} · 1 chance sur ${source === 'market' ? 10 : 100}</div></div>`;
  document.body.append(d);
  await wait(1500); sfx.click3();
  await wait(500); d.classList.add('suspense'); sfx.suspense();
  await wait(1500); d.classList.add('burst'); sfx.shinyCapture();
  burst({ n: 220, star: true, colors: ['#f5c542', '#fff7c2', '#fde68a', '#ffffff', '#e5e4e2'], speed: 12 });
  setTimeout(() => burst({ n: 120, star: true, colors: ['#fde68a', '#fff'], speed: 7 }), 450);
  await wait(3200);
  d.classList.add('out'); await wait(350); d.remove();
  toast(`${cname(key)} capturé, et il est shiny !`, key, 'gold', SOURCES[source]);
}

async function deathAnim(key, reason) {
  sfx.death();
  shakeScreen(document.querySelector('main'));
  await overlayCine(`<div class="reveal"><img class="gray" src="${img(key)}" alt=""><div class="skull">☠</div><div class="txt">${esc(cname(key))} est mort</div><div class="muted">${esc(reason || '')}</div></div>`, 'death', 2200);
}

async function levelAnim(key, level, reward) {
  sfx.levelUp();
  burst({ n: 90, star: true, colors: ['#60a5fa', '#a78bfa', '#f5c542', '#fff'] });
  const r = reward ? [reward.ribbon && `<div class="rcard" style="animation-delay:.5s">🎗<b>${esc(reward.ribbon)}</b><span>ruban</span></div>`, reward.itemName && `<div class="rcard" style="animation-delay:.75s">${itemIco(reward.item, '🎁')}<b>${esc(reward.itemName)}</b><span>dans ton sac</span></div>`].filter(Boolean).join('') : '';
  await overlayCine(`<div class="reveal"><div class="lvring"><img src="${img(key)}" alt=""><span>${level}</span></div><div class="txt">${esc(cname(key))} passe niveau ${level} !</div><div class="rcards">${r}</div></div>`, 'level', r ? 2900 : 1900);
}

async function evoAnim(key, stage) {
  sfx.evolution();
  const sk = await Promise.race([loadSkins(key), wait(900)]).then(() => skinFor(key, stage)).catch(() => null);
  await overlayCine(`<div class="reveal"><div class="evo" ${sk ? `style="--splash:url('${splash(key, stage)}')"` : ''}><img src="${img(key)}" alt=""></div><div class="txt gold">Quoi ? ${esc(cname(key))} évolue !</div><div class="muted">${sk ? `Nouveau look : ${esc(sk.name)}` : stage >= 2 ? 'Évolution finale : passe-lui un chroma !' : 'Équipe-lui un nouveau skin !'}</div></div>`, 'evolution', 3000);
  burst({ n: 160, star: true, colors: ['#f5c542', '#fff7c2', '#fde68a', '#fff'] });
}

async function badgeAnim(tier) {
  sfx.badge();
  burst({ n: 150 });
  await overlayCine(`<div class="reveal"><div class="gb on huge" style="--c:${TIER_COLORS[tier]}"><span>${esc((S.tiers[tier] || tier).slice(0, 2))}</span></div><div class="txt">Badge ${esc(S.tiers[tier] || tier)} obtenu !</div><div class="muted">Un camp de plus sur la montagne.</div></div>`, 'badge', 2800);
}

async function eventAnim(ev) {
  if (ev.type === 'teamRocket') {
    sfx.rocket();
    await overlayCine(`<div class="reveal"><div class="r-logo huge">${JB_LOGO}</div><div class="txt">La Team One attaque !</div><div class="muted">${esc(ev.text)}</div></div>`, 'rocket', 3200);
  } else {
    sfx.event();
    await overlayCine(`<div class="reveal"><div class="evico">🎲</div><div class="txt">${esc(ev.name)}</div><div class="muted">${esc(ev.text)}</div></div>`, 'event', 2400);
  }
}

function toast(title, key, kind = '', sub = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = `${key ? `<img src="${img(key)}" alt="">` : ''}<div><b>${esc(title)}</b>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div>`;
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 5600);
  setTimeout(() => t.remove(), 6000);
}

// ---------- skins d'évolution ----------
// Chaque évolution change le splash du champion : skin du milieu à ★, le plus récent à ★★.
const skinCache = JSON.parse(localStorage.getItem('nuzlol-skins2') || '{}');
const skinLoading = new Set();
function skinFor(key, stage, skins = S?.run?.champions?.[key]?.skins) {
  if (!stage) return null;
  const sk = skinCache[key];
  if (!sk) { loadSkins(key); return null; }
  if (sk.length < 2) return null;
  // jamais deux fois le même skin : on saute ceux déjà gagnés au ticket, et ★★ ne reprend pas celui de ★
  const owned = new Set(skins || []);
  let i1 = Math.max(1, Math.floor((sk.length - 1) / 2)); while (i1 < sk.length && owned.has(sk[i1].num)) i1++;
  const s1 = sk[i1] || null;
  if (stage < 2) return s1;
  for (let i = sk.length - 1; i >= 1; i--) if (!owned.has(sk[i].num) && sk[i] !== s1) return sk[i];
  return s1;
}
async function loadSkins(key) {
  if (skinLoading.has(key) || skinCache[key]) return skinCache[key];
  skinLoading.add(key);
  try {
    const j = await (await fetch(`${DD}/${version}/data/fr_FR/champion/${encodeURIComponent(key)}.json`)).json();
    skinCache[key] = (j.data[key].skins || []).filter((x) => x.parentSkin == null).map((x) => ({ num: x.num, name: x.num === 0 ? 'Classique' : x.name })); // sans les chromas (pas d'illustration)
    localStorage.setItem('nuzlol-skins2', JSON.stringify(skinCache));
    render(); if (detailKey) renderDetail();
  } catch { skinCache[key] = []; }
  return skinCache[key];
}

// ---------- roulette ----------
function wheelView() {
  const run = S.run; const w = run.pending.wheels?.[0];
  const r = run.rules.capture;
  const hist = Object.values(run.champions).filter((c) => c.source === 'wheel').sort((a, b) => b.caughtGame - a.caughtGame);
  let cur = '';
  if (w) {
    const tot = w.candidates.reduce((t, c) => t + c.weight, 0);
    cur = `<div class="panel wheelnext ${honorMode && run.bag.honorBall > 0 ? 'honormode' : ''}"><h2 class="wn-head"><span class="wn-title">Roue disponible</span>${run.pending.wheels.length > 1 ? `<span class="wn-count">${run.pending.wheels.length} roues en attente</span>` : ''}<span class="grow"></span><span class="wn-hint">Appuie sur <kbd>Espace</kbd> pour la lancer</span><button class="spinbtn big" data-action="wheel"><span class="sb-ball"></span><span class="sb-txt">Lancer la roue</span></button></h2>
      <div class="wcands">${w.candidates.map((c) => `<div class="wc ${c.killed ? 'killed' : ''}" ${run.bag.honorBall > 0 ? `data-action="honor" data-key="${esc(c.key)}"` : ''}><em class="wc-pick">${itemIco('honorBall', '')}Choisir</em><img src="${img(c.key)}" alt=""><b>${esc(cname(c.key))}</b><span>${Math.round((100 * c.weight) / tot)} %</span>${c.killed ? `<i class="wc-kill">${ico('kills')} tué</i>` : ''}</div>`).join('')}</div>
      ${run.bag.honorBall > 0 ? `<div class="wn-honor">${itemIco('honorBall', '')}<span><b>Honor Ball × ${run.bag.honorBall}</b> · prends le champion que tu veux, sans tourner la roue.</span><span class="grow"></span><button class="hb-use" data-action="honorMode" ${lockAttr()}>${honorMode ? 'Annuler' : 'Utiliser une Honor Ball'}</button></div>` : ''}</div>`;
  } else cur = `<div class="panel hero"><div class="ball big spin-slow"></div><h2>Pas de roue en attente</h2><p class="muted">${esc(nextCapture(run).replace('🎯 ', ''))}.</p></div>`;
  return `${cur}
    <div class="panel"><h2>Gagnés à la roue <span class="count">${hist.length}</span></h2>${hist.length ? `<div class="grid">${hist.map((c) => card(c, { readonly: true })).join('')}</div>` : '<div class="muted">Aucun pour l\'instant.</div>'}</div>`;
}

// ---------- progression de dresseur ----------
function trainerInfo() {
  const total = S.trainerLevel || 0; const R = S.trainerRewards || [];
  const got = R.filter((x) => total >= x.at);
  const prev = got[got.length - 1]; const next = R.find((x) => total < x.at);
  const from = prev?.at || 0;
  const pct = next ? Math.round((100 * (total - from)) / (next.at - from)) : 100;
  return { total, title: prev?.title || 'Débutant', next, pct, from };
}
let resetStep = 0;
const RESET_Q = ['Tu veux vraiment reset ta run ?', 'Tous tes champions, objets et badges seront perdus. Sûr ?', 'Dernière chance : on efface tout ?'];
function resetBox() {
  return `<div class="resetq step${resetStep}"><b>${RESET_Q[resetStep - 1]}</b><div class="row"><button class="reset-yes" data-action="resetYes">Oui</button><button data-action="resetNo">Non</button></div></div>`;
}
function trainerView() {
  const run = S.run; const T = trainerInfo(); const R = S.trainerRewards || [];
  const max = R[R.length - 1]?.at || 200;
  const alive = Object.values(run.champions).filter((c) => c.level).sort((a, b) => b.level - a.level);
  return `<div class="panel trainer-hero"><div class="th-left"><div class="th-ring2"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" pathLength="100" style="stroke-dasharray:${Math.max(0.01, T.pct)} 100"/></svg><b>${T.total}</b></div></div>
      <div class="grow"><div class="th-title"><span class="priv">${esc(run.trainer)}</span>, <span class="gold">${esc(T.title)}</span></div>
      <div class="th-bar"><div style="width:${T.pct}%"></div></div>
      <div class="th-legend"><span>${T.from ? `Palier ${T.from}` : 'Départ'}</span><span class="grow">${T.next ? `Plus que <b>${T.next.at - T.total}</b> niveau${T.next.at - T.total > 1 ? 'x' : ''} pour devenir <b class="gold">${esc(T.next.title)}</b>` : '<b class="gold">Progression terminée, Légende !</b>'}</span><span>${T.next ? `Palier ${T.next.at}` : ''}</span></div></div></div>
    ${profiles.editor()}
    ${casuPanel(run)}
    <div class="panel"><h2>Récompenses de dresseur</h2>${trainerSteps(T, R)}</div>
    <div class="panel superball"><h2>Niveau des Champions</h2><div class="tcontrib">${alive.map((c) => `<span class="tc ${['dead', 'gone'].includes(c.status) ? 'dead' : ''}" data-action="detail" data-key="${esc(c.key)}"><img src="${img(c.key)}" alt=""><b>${c.level}</b></span>`).join('')}</div></div>
    ${run.rules.legendary?.enabled ? `<div class="panel legend"><h2>Légendaires 🌟 <span class="muted sub">Réussis un World Event pour en obtenir un.</span></h2>
      <div class="tcontrib">${(S.legendaries || []).filter((k) => champs[k]).map((k) => `<span class="tc lg ${run.champions[k] ? 'owned' : 'locked'}" title="${esc(cname(k))}"><img src="${img(k)}" alt="">${run.champions[k] ? '<b>✓</b>' : '<b>🔒</b>'}</span>`).join('')}</div></div>` : ''}
    <div class="resetcorner"><div id="resetZone">${resetStep === 0 ? '<button class="reset-btn" data-action="reset">Reset la run</button>' : resetBox()}</div></div>`;
}

// des balls de plus en plus prestigieuses le long de la route du dresseur (dessins originaux)
const BALLS = [
  { name: 'Poké Ball', k: 'poke' }, { name: 'Honor Ball', k: 'premier' }, { name: 'Super Ball', k: 'great' }, { name: 'Filet Ball', k: 'net' },
  { name: 'Rapide Ball', k: 'quick' }, { name: 'Sombre Ball', k: 'dusk' }, { name: 'Chrono Ball', k: 'timer' }, { name: 'Hyper Ball', k: 'ultra' },
  { name: 'Luxe Ball', k: 'luxury' }, { name: 'Master Ball', k: 'master' },
];
// dessins maison fidèles aux vraies balls : moitié haute à motif, bande, bouton, reflet
const BALL_TOP = {
  poke: '<rect width="40" height="20" fill="#e5322d"/><path d="M6 17q2-9 12-12" stroke="#ff8a80" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/>',
  premier: '<rect width="40" height="20" fill="#f8fafc"/><path d="M6 17q2-9 12-12" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  great: '<rect width="40" height="20" fill="#2f6fd6"/><path d="M2 20q0-10 7-17l6 3q-5 6-5 14z" fill="#e5322d"/><path d="M38 20q0-10-7-17l-6 3q5 6 5 14z" fill="#e5322d"/><path d="M14 9q2-3 6-4" stroke="#8fb8f5" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>',
  net: '<rect width="40" height="20" fill="#2bb5b0"/><g stroke="#111827" stroke-width="1.6" fill="none"><path d="M0 8h40M0 14h40M8 0v20M16 0v20M24 0v20M32 0v20"/></g>',
  quick: '<rect width="40" height="20" fill="#2f78d6"/><g fill="none" stroke="#facc15" stroke-width="2.6" stroke-linejoin="round"><path d="M20 2l5 9-5 9-5-9z"/><path d="M3 20q6-5 12-9M37 20q-6-5-12-9"/></g>',
  dusk: '<rect width="40" height="20" fill="#1f2a1f"/><g fill="#22c55e"><path d="M4 14q6-11 16-11v4q-8 0-12 9z"/><path d="M36 14q-6-11-16-11v4q8 0 12 9z"/></g><g fill="#f97316"><rect x="18" y="8" width="4" height="9"/></g>',
  timer: '<rect width="40" height="20" fill="#f8fafc"/><g fill="#e5322d"><rect x="2" y="15" width="36" height="3"/><rect x="5" y="9" width="30" height="3"/><rect x="10" y="3" width="20" height="3"/></g>',
  ultra: '<rect width="40" height="20" fill="#16181d"/><g fill="#facc15"><path d="M4 20q0-9 5-15l5 2q-3 6-3 13z"/><path d="M36 20q0-9-5-15l-5 2q3 6 3 13z"/></g>',
  luxury: '<rect width="40" height="20" fill="#16181d"/><rect y="13" width="40" height="4" fill="#e5322d"/><rect y="12" width="40" height="1.4" fill="#facc15"/><rect x="18" y="3" width="4" height="9" fill="#facc15"/>',
  master: '<rect width="40" height="20" fill="#7b2fbf"/><circle cx="9" cy="11" r="4" fill="#ec4899"/><circle cx="31" cy="11" r="4" fill="#ec4899"/><path d="M14 15V6l3 4 3-4 3 4 3-4v9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>',
};
const BALL_BOTTOM = { luxury: '#16181d' };
let ballUid = 0;
const ballImg = (i) => ballSvg(i);
function ballSvg(i) {
  const b = BALLS[Math.max(0, Math.min(BALLS.length - 1, i))]; const id = `bc${++ballUid}`;
  const band = b.k === 'premier' ? '#e5322d' : '#16181d';
  return `<svg class="pball" viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="20" cy="20" r="17"/></clipPath></defs>
    <g clip-path="url(#${id})"><g transform="translate(0 0)">${BALL_TOP[b.k]}</g><rect y="20" width="40" height="20" fill="${BALL_BOTTOM[b.k] || '#f1f5f9'}"/>
    <path d="M3 28q8 9 17 9" stroke="${BALL_BOTTOM[b.k] ? '#2a2d36' : '#cbd5e1'}" stroke-width="3" fill="none" opacity=".7"/></g>
    <path d="M3 20h34" stroke="${band}" stroke-width="3.4"/><circle cx="20" cy="20" r="17" fill="none" stroke="#111" stroke-width="2.2"/>
    <circle cx="20" cy="20" r="5.4" fill="#f8fafc" stroke="${band}" stroke-width="2.6"/><circle cx="20" cy="20" r="2.2" fill="none" stroke="#cbd5e1" stroke-width="1"/>
    <path d="M9 10q3-3 6-4" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55" fill="none"/></svg>`;
}
function trainerSteps(T, R) {
  // une vraie route d'étapes : la barre se remplit d'étape en étape
  const idx = R.findIndex((x) => T.total < x.at); const done = idx < 0 ? R.length : idx;
  const prevAt = done ? R[done - 1].at : 0; const nextAt = R[done]?.at;
  const part = nextAt ? (T.total - prevAt) / (nextAt - prevAt) : 0;
  const fill = R.length > 1 ? Math.min(100, ((Math.max(0, done - 1) + (done ? part : 0)) / (R.length - 1)) * 100) : 100;
  return `<div class="steps" style="--n:${R.length}"><div class="sline"><div style="width:${fill}%"></div></div>
    ${R.map((x, i) => { const st = i < done ? 'got' : i === done ? 'next' : ''; const it = S.items[x.item]; return `<div class="step ${st}">
      <div class="sdot sball" title="${esc(BALLS[Math.min(BALLS.length - 1, Math.round((i * (BALLS.length - 1)) / Math.max(1, R.length - 1)))].name)}">${ballImg(Math.round((i * (BALLS.length - 1)) / Math.max(1, R.length - 1)))}${i < done ? `<i class="sgot">${ico('check')}</i>` : ''}</div>
      <div class="slv">Niv. ${x.at}</div><div class="stt">${esc(x.title)}</div><div class="sit">${itemIco(x.item, it?.icon || '')}<span>${x.n ? `${x.n} × ` : ''}${esc(it?.name || '')}</span></div></div>`; }).join('')}</div>`;
}

// ---------- mode Casu ----------
let casuAnim = false;
function casuPanel(run) {
  const on = !!run.rules.casu?.enabled;
  const sw = `<label class="switch" title="Pour les nouveaux comptes qui montent au niveau 30"><input type="checkbox" id="casuOn" ${on ? 'checked' : ''}><span></span><b>Montée au niveau 30</b></label>`;
  if (!on) return `<div class="casu-off">${sw}</div>`;
  const lv = run.account?.level || 0; const steps = S.casuSteps || [];
  const doneSet = new Set(run.casuDone || []);
  const anim = casuAnim; casuAnim = false;
  return `<div class="panel casu ${anim ? 'appear' : ''}"><h2>${ico('mountain')} Objectifs du nouveau compte <span class="grow"></span>${sw}</h2>
    <div class="casu-lv"><b>${lv || '?'}</b><div class="grow"><div class="th-bar"><div style="width:${Math.min(100, (lv / 30) * 100)}%"></div></div></div><span>30</span></div>
    <div class="casu-steps">${steps.map((st, i) => { const ok = doneSet.has(st.lv); const lvOk = lv >= st.lv; const gOk = st.progress >= st.goal.n; const cur = !ok && steps.slice(0, i).every((p) => doneSet.has(p.lv)); return `<div class="cstep ${ok ? 'got' : cur ? 'next' : ''}">
      <div class="sdot">${ok ? ico('check') : `<b>${i + 1}</b>`}</div><div class="grow"><b>${esc(st.name)}</b>
      <div class="cgoal ${lvOk ? 'ok' : ''}">${lvOk ? ico('check') : '○'} Niveau ${st.lv} du compte</div>
      <div class="cgoal ${gOk ? 'ok' : ''}">${gOk ? ico('check') : '○'} ${esc(st.goal.text)} <em>${st.progress}/${st.goal.n}</em></div></div>
      <div class="cit">${itemIco(st.item, '')}<span>${esc(S.items[st.item]?.name || '')}</span></div></div>`; }).join('')}</div></div>`;
}
document.addEventListener('change', (e) => { if (e.target.id === 'friendNotif') { localStorage.setItem('nuzlol-friendnotif', e.target.checked ? '1' : '0'); sfx.click(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'casuOn') { if (e.target.checked) { casuAnim = true; sfx.casu(); } else sfx.close(); api('/api/run/casu', { on: e.target.checked }).catch(() => {}); } });

// Illustration de skin introuvable : on retombe sur le skin classique.
addEventListener('error', (e) => {
  const t = e.target; if (t?.tagName !== 'IMG' || t.dataset.fb) return;
  const m = t.src.match(/(\/img\/champion\/(?:loading|splash)\/[^_]+)_(\d+)\.jpg$/);
  if (m && m[2] !== '0') { t.dataset.fb = '1'; t.src = t.src.replace(/_\d+\.jpg$/, '_0.jpg'); }
}, true);

// ---------- skins : palette + ticket ----------
async function skinMenu(key) {
  const c = S.run.champions[key]; if (!c) return;
  const sk = (await loadSkins(key)) || [];
  const owned = [0, ...(c.skins || [])];
  let m = $('#skinModal'); if (!m) { m = document.createElement('div'); m.id = 'skinModal'; m.className = 'modal'; document.body.append(m); }
  const evo = skinFor(key, c.stage);
  const cur = c.skin ?? null;
  const tile = (num, name, on) => `<button class="sktile ${on ? 'on' : ''}" data-action="setSkin" data-key="${esc(key)}" data-num="${num}"><img src="${DD}/img/champion/loading/${encodeURIComponent(key)}_${num === '' ? (evo?.num ?? 0) : num}.jpg" alt="" loading="lazy"><span>${esc(name)}</span>${on ? `<i>${ico('check')}</i>` : ''}</button>`;
  const total = sk.filter((x) => x.num > 0).length; const got = (c.skins || []).filter((n) => n > 0).length;
  const pctS = total ? Math.round((100 * got) / total) : 0;
  m.innerHTML = `<div class="box skinbox"><button class="close" data-action="skinClose">${ico('close')}</button>
    <div class="skhead"><span class="skico">${ico('palette')}</span><div><h2>Skins de <span class="nickfont">${esc(c.nickname || cname(key))}</span></h2><div class="muted small">${esc(cname(key))}</div></div></div>
    <div class="skcount"><div class="skc-num"><b>${got}</b><span>/ ${total}</span></div><div class="grow"><div class="skc-bar"><div style="width:${pctS}%"></div></div><div class="small muted">${got ? `${pctS} % de la collection` : 'Aucun skin obtenu pour l\'instant'}</div></div>
      <button class="primary" data-action="skinRoll" data-key="${esc(key)}" ${c.skinTickets > 0 && S.run.status === 'active' && !S.itemsLocked ? '' : 'disabled'}>${ico('palette')} Ticket skin × ${c.skinTickets || 0}</button></div>
    <div class="sktiles">${tile(0, 'Classique', cur === 0 || (cur == null && !evo))}${evo ? tile('', evo.name, cur == null) : ''}${(c.skins || []).filter((n) => n !== 0).map((n) => tile(n, sk.find((x) => x.num === n)?.name || `Skin ${n}`, cur === n)).join('')}</div>
    <div class="muted small" style="text-align:center">Un ticket aux niveaux 3, 6 et 9 de chaque champion.</div></div>`;
}
function skinRoulette(key, cands, result) {
  // bande façon ouverture de caisse : les skins défilent et ralentissent sous le repère
  return new Promise((done) => {
    const m = document.createElement('div'); m.className = 'modal skinroll';
    const TW = 132; const n = 46; const win = n - 6;
    const pickR = () => cands[Math.floor(Math.random() * cands.length)];
    const list = Array.from({ length: n }, (_, i) => (i === win ? result : pickR()));
    m.innerHTML = `<div class="box"><h2>${ico('palette')} Ticket skin · ${esc(cname(key))}</h2><div class="strip"><div class="marker"></div><div class="track">${list.map((x) => `<div class="st"><img src="${DD}/img/champion/loading/${encodeURIComponent(key)}_${x.num}.jpg" alt=""><span>${esc(x.name)}</span></div>`).join('')}</div></div><div class="result"></div></div>`;
    document.body.append(m);
    const track = m.querySelector('.track'); const W = m.querySelector('.strip').clientWidth;
    const target = win * TW + TW / 2 - W / 2 + (Math.random() * 60 - 30);
    const t0 = performance.now(); const dur = 5200; let lastI = -1;
    (function f(t) {
      const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 4);
      const x = target * e; track.style.transform = `translateX(${-x}px)`;
      const i = Math.floor((x + W / 2) / TW); if (i !== lastI) { lastI = i; sfx.slot(); }
      if (k < 1) requestAnimationFrame(f);
      else {
        m.querySelectorAll('.st')[win].classList.add('won'); sfx.win(); burst({ n: 110, star: true });
        m.querySelector('.result').innerHTML = `<b class="gold">${esc(result.name)}</b> équipé sur ${esc(cname(key))} !`;
        setTimeout(() => {
          // fermeture : le fond se défloute et le splash du nouveau skin remplace l'ancien en fondu
          const c = S.run.champions[key]; const old = c ? cardSplash(c) : null;
          skinHold.delete(key); render();
          const neu = S.run.champions[key] ? cardSplash(S.run.champions[key]) : null;
          if (old && neu && old !== neu) skinCrossfade(key, old);
          m.classList.add('closing'); setTimeout(() => { m.remove(); done(); }, 450);
        }, 2400);
      }
    })(t0);
  });
}

// Scintillement des shiny : toutes les 5 s et quelques, de petites étoiles s'échappent du portrait.
setInterval(() => {
  document.querySelectorAll('.card.shiny .pwrap').forEach((w, i) => setTimeout(() => {
    if (!w.isConnected) return;
    for (let k = 0; k < 6; k++) {
      const st = document.createElement('i'); st.className = 'twinkle';
      const a = Math.random() * Math.PI * 2; const r = 26 + Math.random() * 22;
      st.style.setProperty('--tx', `${Math.cos(a) * r}px`); st.style.setProperty('--ty', `${Math.sin(a) * r}px`); st.style.animationDelay = `${k * 0.07}s`;
      w.append(st); setTimeout(() => st.remove(), 1400);
    }
  }, i * 400 + Math.random() * 900));
}, 5300);

function wheelTabs() { $('#tabs')?.querySelectorAll('button').forEach((b) => { b.style.transform = ''; b.style.opacity = ''; }); }
function centerTab() {}

// petit son de survol (boutons du haut et onglets), façon menus de console
let hoverEl = null; let hoverAt = 0;
document.addEventListener('pointerover', (e) => {
  const b = e.target.closest?.('header .hb, #tabs button, .card, .trophy, .tslot:not(.empty)'); if (!b || b === hoverEl) return;
  hoverEl = b; const t = performance.now(); if (t - hoverAt > 60) { hoverAt = t; sfx.hover(); }
});
document.addEventListener('pointerout', (e) => { if (hoverEl && !hoverEl.contains(e.relatedTarget)) hoverEl = null; });

// bulle des rubans : la liste des 4 rubans, ceux obtenus en couleur, le prochain mis en avant
const RIB_COL = { Bronze: '#cd7f32', Argent: '#cbd5e1', Or: '#f5c542', Platine: '#67e8f9', 'Médaille de Maître': '#c084fc' };
function ribbonTip(key) {
  const c = S?.run?.champions?.[key]; if (!c) return null;
  const all = Object.entries(S.rewards).filter(([, r]) => r.ribbon && /^Ruban /.test(r.ribbon)).map(([lv, r]) => ({ lv: Number(lv), name: r.ribbon }));
  const got = new Set(c.ribbons || []); const next = all.find((x) => !got.has(x.name));
  const rows = all.map((x) => { const col = RIB_COL[x.name.replace('Ruban ', '')] || '#f5c542'; const has = got.has(x.name);
    return `<div class="rrow ${has ? 'has' : ''} ${x === next ? 'nx' : ''}" style="--rc:${col}"><span class="rico">${ico('ribbon')}</span><b>${esc(x.name)}</b><small>${has ? 'obtenu' : `niveau ${x.lv}`}</small>${has ? '<i>✓</i>' : ''}</div>`; }).join('');
  return { ribbons: true, html: `<div class="tiph"><b>Rubans de ${esc(c.nickname || cname(c.key))}</b><span class="tag">${got.size}/${all.length}</span></div>${rows}<div class="rfoot">Un ruban se gagne en montant de niveau.</div>` };
}

// logo de la Team One : parodie maison du logo de T1 (lettres « T1 » penchées et taillées en biseau), redessinée à la main
const JB_LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="translate(4 0)" stroke-linejoin="miter"><path d="M7 15 L35 15 L32.5 24 L24.5 24 L19.5 49 L10.5 49 L15.5 24 L4.5 24 Z M40 15 L53 15 L46 49 L37 49 L41.8 26 L35.5 28.5 L37.2 20.5 Z" fill="#fff" stroke="#0b0b10" stroke-width="9"/><path d="M7 15 L35 15 L32.5 24 L24.5 24 L19.5 49 L10.5 49 L15.5 24 L4.5 24 Z M40 15 L53 15 L46 49 L37 49 L41.8 26 L35.5 28.5 L37.2 20.5 Z" fill="#fff" stroke="#fff" stroke-width="5.5"/><path d="M7 15 L35 15 L32.5 24 L24.5 24 L19.5 49 L10.5 49 L15.5 24 L4.5 24 Z" fill="#e2012d"/><path d="M40 15 L53 15 L46 49 L37 49 L41.8 26 L35.5 28.5 L37.2 20.5 Z" fill="#e2012d"/><path d="M9 17.5 L31.5 17.5 L31 19.3 L8.6 19.3 Z M41.4 17.5 L50.4 17.5 L50 19.3 L41 19.3 Z" fill="#ff6b81"/></g></svg>';
// ---------- bulle d'info des objets (après 1 s de survol) ----------
let tipTimer = null; let tipEl = null;
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest?.('[data-tip]'); if (!t || t === tipEl) return;
  clearTimeout(tipTimer); $('#itemTip')?.remove(); tipEl = t;
  tipTimer = setTimeout(() => {
    const tp = t.dataset.tip; const info = tp.startsWith('info:') ? tp.slice(5).split('|') : null;
    const it = (tp.startsWith('ach:') ? achTip(tp.slice(4)) : null) || S?.items?.[tp] || (tp.startsWith('rival:') ? rivals.tip(tp.slice(6)) : null) || (tp.startsWith('ribbons:') ? ribbonTip(tp.slice(8)) : null) || (tp.startsWith('ribbon:') ? { name: 'Rubans', icon: '', text: tp.slice(7) } : info ? { name: info[0], text: info.slice(1).join('|'), info: true } : null); if (!it || !t.isConnected) return;
    const r = t.getBoundingClientRect();
    const d = document.createElement('div'); d.id = 'itemTip';
    const mt = t.dataset.mtip; if (mt) d.className = `mtip ${mt}`; // World Event : bulle prise dans la brume
    if (it.ribbons) d.classList.add('rtip');
    const wc = it.wc || (mt === 'term' && t.closest('.we')?.style.getPropertyValue('--wc')); if (wc) { d.style.setProperty('--wc', wc); d.classList.add('we'); }
    if (it.rival) d.classList.add('rvtip');
    if (it.html) d.innerHTML = it.html; else d.innerHTML = `<div class="tiph">${it.info ? '' : itemIco(t.dataset.tip, it.icon)}<b>${esc(it.name)}</b>${it.rarity ? `<span class="tag rar-${it.rarity === 'peu commun' ? 'uc' : 'c'}">${esc(cap(it.rarity))}</span>` : ''}</div><div>${esc(it.text)}</div>`;
    if (mt) d.insertAdjacentHTML('afterbegin', '<div class="mfx"><i></i><i></i></div>');
    document.body.append(d);
    const w = d.offsetWidth; d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; d.style.top = `${r.top - d.offsetHeight - 10}px`;
    if (it.rival || r.top - d.offsetHeight - 10 < 8) d.style.top = `${r.bottom + 10}px`;
    (it.wc ? () => sfx.we(it.type, 'page') : mt === 'bad' ? sfx.whisper : mt === 'term' ? sfx.vwip : mt ? sfx.isolde : sfx.vwip)();
  }, t.dataset.mtip === 'term' ? 40 : t.dataset.mtip ? 180 : t.dataset.tip.startsWith('rival:') ? 120 : 500);
});
document.addEventListener('pointerout', (e) => {
  if (!tipEl || tipEl.contains(e.relatedTarget)) return;
  clearTimeout(tipTimer); tipEl = null; const d = $('#itemTip'); if (d) { d.classList.add('out'); setTimeout(() => d.remove(), 150); }
});

// ---------- Pokédex : fiche courte pour les champions hors de la run ----------
function dexInfo(key) {
  const ch = champs[key]; if (!ch) return;
  const d = S.dex?.[key];
  let m = $('#dexModal'); if (!m) { m = document.createElement('div'); m.id = 'dexModal'; m.className = 'modal'; document.body.append(m); }
  const leg = (S.legendaries || []).includes(key);
  const beats = [...new Set((ch.tags || []).flatMap((t) => S.classBeats?.[t] || []))];
  m.innerHTML = `<div class="box dexbox" style="--splash:url('${splash(key)}')"><button class="close" data-action="dexClose">${ico('close')}</button>
    <div class="dxh"><img src="${img(key)}" alt=""><div><h2>${leg ? '🌟 ' : ''}${esc(ch.name)}</h2><div class="dsub">${esc(ch.title || '')}</div>
    <div class="row" style="gap:6px;margin-top:6px">${(ch.tags || []).map((t) => `<span class="role" style="--rc:${ROLE_COL[t] || '#475569'}">${esc(ROLE_FR[t] || t)}</span>`).join('')}</div></div></div>
    <div class="dxstats"><div><b>${d?.seen || 0}</b><span>fois croisé</span></div><div><b>${d?.runs?.length || 0}</b><span>runs capturé</span></div><div><b>${d?.deaths || 0}</b><span>morts</span></div><div><b>${d?.maxLevel || '–'}</b><span>niveau max</span></div></div>
    ${beats.length ? `<div class="small" style="margin-top:10px"><span class="muted">Super efficace contre</span> ${beats.map((t) => `<span class="role" style="--rc:${ROLE_COL[t] || '#475569'}">${esc(ROLE_FR[t] || t)}</span>`).join(' ')}</div>` : ''}
    ${leg ? `<div class="muted small" style="margin-top:8px">Légendaire${S.run?.rules.legendary?.enabled ? ' : s\'obtient en réussissant un World Event' : ''}.</div>` : ''}</div>`;
}

// ---------- surnom obligatoire ----------
let nickOpen = null;
function checkNick() {
  if (!S?.run || cineBusy || wheelOpen || $('#tuto') || $('#weTuto') || $('#weAsk') || $('#patch')) return;
  const c = Object.values(S.run.champions).find((x) => x.nickPending && ['team', 'pc', 'pension'].includes(x.status));
  if (!c) { $('#nickModal')?.remove(); nickOpen = null; worldAsk(); return; }
  if (nickOpen === c.key || $('#nickModal.fading')) return;
  nickOpen = c.key;
  let m = $('#nickModal'); if (!m) { m = document.createElement('div'); m.id = 'nickModal'; m.className = 'modal'; document.body.append(m); }
  m.innerHTML = `<form class="box nickbox ${c.shiny ? 'plat' : ''}" id="nickForm" data-key="${esc(c.key)}"><img src="${img(c.key)}" alt=""><h2>${c.shiny ? PLAT : ''}Donne un surnom à ${esc(cname(c.key))}</h2>
    <input name="nick" maxlength="24" required autocomplete="off" placeholder="Surnom"><button class="primary" type="submit">Valider</button></form>`;
  setTimeout(() => m.querySelector('input')?.focus(), 50);
}

// ---------- petites fenêtres : écrire un texte, confirmer ----------
// Rendent une promesse : le texte (ou true) si on valide, null si on annule.
function askBox(cls, html, read) {
  return new Promise((done) => {
    $('#askModal')?._end(null);
    const m = document.createElement('div'); m.id = 'askModal'; m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<form class="box ${cls}">${html}</form>`; const f = m.firstChild, from = document.activeElement;
    const end = (v) => { if (!m.isConnected || m.classList.contains('fading')) return; removeEventListener('keydown', key, true); m.classList.add('fading'); if (v == null) sfx.close(); else sfx.item(); setTimeout(() => { m.remove(); from?.focus?.({ preventScroll: true }); }, 180); done(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(null); } else if (e.key === 'Enter' && !e.shiftKey && e.target.matches('#askModal textarea')) { e.preventDefault(); f.requestSubmit(); } };
    m._end = end; addEventListener('keydown', key, true);
    f.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); end(read(f)); });
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-no]')) end(null); });
    m.addEventListener('pointerover', (e) => { if (e.target.closest('button') && !e.target.closest('button').contains(e.relatedTarget)) sfx.hover(); });
    document.body.append(m); sfx.open(); const t = f.querySelector('input, textarea') || f.querySelector('.primary'); setTimeout(() => { t.focus(); t.select?.(); }, 40);
  });
}
const askNick = (c) => askBox(`nickbox ${c.shiny ? 'plat' : ''}`, `<img src="${img(c.key)}" alt=""><h2>${c.shiny ? PLAT : ''}Renomme ${esc(c.nickname || cname(c.key))}</h2>
  <input name="v" maxlength="24" autocomplete="off" placeholder="${esc(cname(c.key))}" value="${esc(c.nickname || '')}" aria-label="Surnom"><div class="askrow"><button type="button" data-no>Annuler</button><button class="primary" type="submit">Valider</button></div>`, (f) => f.v.value.trim());
const askEpitaph = (c) => askBox('epibox', `<div class="epistone k-${tombKind(c)}"><span class="rip">R.I.P</span><span class="tav">${pxImg(img(c.key))}</span><b class="tnm">${esc(c.nickname || cname(c.key))}</b>
  <textarea name="v" maxlength="80" rows="3" placeholder="Quelques mots pour lui…" aria-label="Épitaphe">${esc(c.epitaph || '')}</textarea></div><div class="askrow"><button type="button" data-no>Annuler</button><button class="primary" type="submit">Graver</button></div>`, (f) => f.v.value.replace(/\s+/g, ' ').trim());
const askOk = (title, text, ok = 'Confirmer') => askBox('okbox', `<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="askrow"><button type="button" data-no>Annuler</button><button class="primary" type="submit">${esc(ok)}</button></div>`, () => true);

// ---------- frise de la run ----------
function timeline() {
  const ICON = { capture: '🔴', death: '☠', badge: '🏅', evolution: '✨', event: '🎲', achievement: '🏆', run: '🎬' };
  const pts = S.run.log.filter((i) => ICON[i.type] && !/roue est prête|Roue disponible|Partie de capture/.test(i.msg)).slice(-60);
  if (pts.length < 2) return '';
  return `<div class="panel"><h2>Frise de la run </h2>
    <div class="frise">${pts.map((i) => `<div class="fp ${esc(i.type)}" title="${esc(i.msg)}"><div class="fdot">${i.key ? `<img src="${img(i.key)}" alt="">` : ''}<span>${ICON[i.type]}</span></div><time>${new Date(i.t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</time><small>${esc(i.msg.length > 42 ? i.msg.slice(0, 40) + '…' : i.msg)}</small></div>`).join('')}</div></div>`;
}

// ---------- échanges ----------
function tradesPanel(R) {
  const run = S.run; if (!run || run.status !== 'active') return '';
  const T = S.trades || { incoming: [], outgoing: [] };
  const mine = Object.values(run.champions).filter((c) => ['team', 'pc', 'pension'].includes(c.status));
  const others = (R.players || []).filter((p) => p.id !== R.me && p.view);
  const inc = T.incoming.map((o) => `<div class="trow"><img src="${img(o.give.key)}" alt=""><span><b>${esc(o.fromName)}</b> te propose <b>${esc(cname(o.give.key))}</b> (niv. ${o.give.level}${o.give.shiny ? ' ✨' : ''}) contre ton <b>${esc(cname(o.want))}</b></span><span class="grow"></span>
    <button class="small primary" data-action="tradeAnswer" data-id="${esc(o.id)}" data-ok="1">Accepter</button><button class="small" data-action="tradeAnswer" data-id="${esc(o.id)}">Refuser</button></div>`).join('');
  const out = T.outgoing.map((o) => `<div class="trow muted"><img src="${img(o.give.key)}" alt=""><span>En attente : ${esc(cname(o.give.key))} → ${esc(o.toName)} contre ${esc(cname(o.want))}</span></div>`).join('');
  return `<div class="panel"><h2>🔁 Échanges </h2>
    ${inc}${out}
    ${others.length && mine.length > 1 ? `<form id="tradeForm" class="row"><label>Avec <select name="to">${others.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
      <label>Je donne <select name="give">${mine.map((c) => `<option value="${esc(c.key)}">${esc(cname(c.key))} (niv. ${c.level})</option>`).join('')}</select></label>
      <label>Contre <select name="want">${others.map((p) => `<optgroup label="${esc(p.name)}">${p.view.champions.filter((c) => ['team', 'pc', 'pension'].includes(c.status)).map((c) => `<option value="${esc(p.id)}|${esc(c.key)}">${esc(cname(c.key))} (niv. ${c.level})</option>`).join('')}</optgroup>`).join('')}</select></label>
      <button class="small primary" type="submit">Proposer</button></form>` : '<div class="muted">Il faut au moins un autre joueur avec une run, et 2 champions en vie.</div>'}</div>`;
}

// ---------- affichage : thème, mode streamer, tutoriel ----------
const THEMES = { rouge: 'Rouge', bleu: 'Bleu', or: 'Or' };
function applyDisplay() {
  document.body.dataset.theme = localStorage.getItem('nuzlol-theme') || 'rouge';
  document.body.classList.toggle('streamer', localStorage.getItem('nuzlol-streamer') === '1');
  document.body.dataset.tabs = localStorage.getItem('nuzlol-tabs') || 'line';
}
applyDisplay();
function displayPop() {
  let p = $('#displayPop');
  if (!p) { p = document.createElement('div'); p.id = 'displayPop'; p.className = 'pop hidden'; document.body.append(p); }
  const th = document.body.dataset.theme;
  p.innerHTML = `<div class="pophead"><b>🎨 Affichage</b><button class="small" data-action="displayClose">✕</button></div>
    <div class="muted small">Thème</div><div class="row themes">${Object.entries(THEMES).map(([k, n]) => `<button class="small th-${k} ${th === k ? 'on' : ''}" data-action="theme" data-t="${k}"><i></i>${n}</button>`).join('')}</div>
    <div class="muted small">Onglets</div><div class="row themes"><button class="small ${document.body.dataset.tabs === 'line' ? 'on' : ''}" data-action="tabsMode" data-m="line">Une ligne</button><button class="small ${document.body.dataset.tabs === 'side' ? 'on' : ''}" data-action="tabsMode" data-m="side">Barre latérale</button></div>
    <label class="sw"><input type="checkbox" id="streamerOn" ${document.body.classList.contains('streamer') ? 'checked' : ''}> Mode streamer <span class="muted small">(tout en grand, infos perso masquées)</span></label>
    <button class="small" data-action="tuto">❔ Revoir le tutoriel</button>`;
  return p;
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'streamerOn') { localStorage.setItem('nuzlol-streamer', e.target.checked ? '1' : '0'); applyDisplay(); placeTabGlass(null, true); }
});
const TUTO = [
  { t: 'Installation 1/3 · Ton compte LoL', setup: 'lol', x: 'Rien à configurer : garde cette fenêtre ouverte et lance le client League of Legends. NuzLoL le trouve tout seul et lit ton compte, tes parties et tes kills.', tab: null },
  { t: 'Installation 2/3 · Overlay en jeu', x: 'L\'overlay démarre tout seul avec NuzLoL (la première fois, il s\'installe en une minute). Ton équipe, tes kills et les pop-ups s\'affichent par-dessus le client et le jeu. En jeu, LoL doit être en mode « Sans bordure » (l\'appli te propose de le régler toute seule). Ctrl+Maj+O pour le masquer, Ctrl+Maj+P pour changer d\'écran.', tab: null },
  { t: 'Installation 3/3 · Overlay pour le stream', x: 'Dans OBS : ajoute une source « Navigateur » avec l\'adresse http://localhost:3456/overlay (1920 × 1080). L\'outil de test (console dev, F2) permet de tout essayer sans lancer de partie.', tab: null },
  { t: 'Bienvenue dans NuzLoL', x: 'Le Nuzlocke de Splinter, branché sur ton client League of Legends. Laisse l\'app ouverte pendant que tu joues : elle suit tout toute seule.', tab: null },
  { t: 'Ton équipe', x: 'Tu ne peux jouer que les champions de ton équipe. Une défaite = le champion meurt (sauf s\'il tient une Ceinture Force).', tab: 'team' },
  { t: 'La roulette', x: 'Les parties de capture font tourner une roue de 12 champions. Ceux que tu as tués ont plus de chances. Appuie sur Espace pour la lancer.', tab: 'wheel' },
  { t: 'L\'aventure', x: 'Chaque victoire te fait grimper la montagne, et le slider du haut la branche sur ton rang. Chaque nouveau camp ouvre une arène : réussis son défi pour gagner le badge. Un rival grimpe en même temps que toi.', tab: 'mountain' },
  { t: 'Dresseur et objets', x: 'Les niveaux de tous tes champions s\'additionnent : chaque palier débloque une récompense. Les objets tenus s\'équipent depuis le Sac.', tab: 'trainer' },
  { t: 'À plusieurs', x: 'Crée un salon dans Multijoueur : équipes en direct, captures exclusives, lien d\'âme et échanges. Bonne run !', tab: 'multi' },
];
function showTuto(i = 0) {
  let m = $('#tuto');
  if (i >= TUTO.length) { m?.remove(); localStorage.setItem('nuzlol-tuto2', '1'); document.querySelectorAll('#tabs button.tuto-hl').forEach((b) => b.classList.remove('tuto-hl')); return; }
  if (!m) { m = document.createElement('div'); m.id = 'tuto'; document.body.append(m); }
  const st = TUTO[i];
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('tuto-hl', b.dataset.tab === st.tab));
  const lolOk = S?.lol?.connected;
  const status = st.setup === 'lol' ? `<div class="tstatus ${lolOk ? 'ok' : ''}"><span class="dot ${lolOk ? 'on' : 'warn'}"></span>${lolOk ? `Compte détecté${S.lol.summoner?.name ? ` : ${esc(S.lol.summoner.name)}` : ''}` : S?.lol?.demo ? 'Mode démo : pas de client LoL' : 'En attente du client LoL…'}</div>` : '';
  m.innerHTML = `<div class="tbox"><div class="tstep">${TUTO.map((_, n) => `<i class="${n === i ? 'on' : n < i ? 'done' : ''}"></i>`).join('')}</div><h3>${esc(st.t)}</h3><p>${esc(st.x)}</p>${status}
    <div class="row"><button class="small" data-action="tutoEnd">Passer</button><span class="grow"></span><button class="primary" data-action="tutoNext" data-i="${i + 1}">${i === TUTO.length - 1 ? 'C\'est parti !' : 'Suivant →'}</button></div></div>`;
  if (st.tab && S?.run && S.run.status !== 'starter') { tab = st.tab; location.hash = tab; render(); }
}

// ---------- nouvelles animations ----------
async function trainerAnim(e) {
  sfx.badge();
  burst({ n: 140, star: true, colors: ['#f5c542', '#fff', '#fde68a', '#fb923c'] });
  await overlayCine(`<div class="reveal"><div class="th-ring big" style="--p:100"><div><small>Dresseur</small><b>${e.at}</b></div></div><div class="txt gold">« ${esc(e.title)} »</div><div class="rcards"><div class="rcard" style="animation-delay:.4s">${itemIco(e.item, '🎁')}<b>${e.n > 1 ? `${e.n} × ` : ''}${esc(e.itemName)}</b><span>dans ton sac</span></div></div></div>`, 'level', 3000);
}
async function arenaAnim(e) {
  sfx.event();
  await overlayCine(`<div class="reveal"><div class="gb on huge" style="--c:${TIER_COLORS[e.tier]}"><span>🏟</span></div><div class="txt">Arène ${esc(S.tiers[e.tier] || e.tier)} !</div><div class="muted">${esc(e.challenge.text)}</div></div>`, 'badge', 3000);
}
async function fragmentAnim(key) {
  sfx.shake();
  await overlayCine(`<div class="reveal"><div class="sash"><img src="${img(key)}" alt=""><span class="fragico">${ico('fragment')}</span></div><div class="txt">${esc(cname(key))} est sauvé !</div><div class="muted">Son fragment d'Isolde a disparu à sa place.</div></div>`, 'evolution', 2600);
}
const arrival = createArrival({ mount: () => { if (onScreen?.stage === 'out') onScreen.gone = true; if (tab !== 'mountain') { tab = 'mountain'; location.hash = tab; render(); } syncWorld(); return mountVoxel(); }, view: () => $('#voxSlot') });
const mist = createMist({ terms: () => S.worlds.mist.terms, play: arrival.play, champId: (k) => champs[k]?.id, trophies: (t) => worlds.trophies(t), busy: () => cine.some((x) => x.rank === RANK.world) || onScreen?.rank === RANK.world, esc, img, cname, cine: overlayCine, sfx, burst, showWheel, toast, state: () => S.run });
const itemUse = createItemUse({ S: () => S, esc, cname, capOf, card, byStatus, api, sfx, toast, go: (t) => { tab = t; location.hash = t; render(); } });
const worlds = createWorlds({ play: arrival.play, visit: () => goEvent(), esc, img, cname, champId: (k) => champs[k]?.id, cine: overlayCine, sfx, burst, toast, api, S: () => S });
// fiche d'un rival, au-dessus de son personnage sur la montagne
const rivals = createRivals({ S: () => S, esc, ico, img, cname, tiers: TIER_COLORS, shinyMark: PLAT, loadSkins, art: (key, num) => `${DD}/img/champion/loading/${encodeURIComponent(key)}_${num}.jpg`,
  skinNum: (c) => c.skin ?? skinFor(c.key, c.stage, c.skins)?.num ?? 0, skinName: (key, num) => (num ? skinCache[key]?.find((x) => x.num === num)?.name : 'Classique') });
// skins possédés : le classique, ceux des évolutions atteintes et ceux gagnés au ticket
const ownedSkins = (c) => [...new Set([0, ...(c.stage ? [skinFor(c.key, 1, c.skins)?.num] : []), ...(c.stage >= 2 ? [skinFor(c.key, 2, c.skins)?.num] : []), ...(c.skins || []), c.skin])].filter((n) => n != null);
const profiles = createProfiles({ S: () => S, esc, ico, img, cname, tiers: TIER_COLORS, shinyMark: PLAT, loadSkins, ownedSkins, statusFr, render: () => render(), leaderboard, trades: tradesPanel, chips: titleChips,
  art: (key, num) => `${DD}/img/champion/loading/${encodeURIComponent(key)}_${num}.jpg`, splash: (key, num) => `${DD}/img/champion/splash/${encodeURIComponent(key)}_${num}.jpg`,
  skinNum: (c) => c.skin ?? skinFor(c.key, c.stage, c.skins)?.num ?? 0, skinName: (key, num) => (num ? skinCache[key]?.find((x) => x.num === num)?.name : 'Classique'),
  titleOf: (lv) => [...(S.trainerRewards || [])].reverse().find((r) => lv >= r.at)?.title || 'Débutant' });
// le patchnote passe en dernier : après l'intro, le tutoriel, les animations, les surnoms et les décisions d'event
const BUSY = '#intro, #weStage, #tuto, #weTuto, #weAsk, #useBar, .modal, .catch, .cine, .trophypop, .pop:not(.hidden), #toasts .toast';
const patchnote = createPatchnote({ esc, sfx, S: () => S, onClose: () => checkNick(), calm: () => {
  const run = S?.run; if (!run || run.status === 'starter' || !localStorage.getItem('nuzlol-intro') || !localStorage.getItem('nuzlol-tuto2')) return false;
  if (cineBusy || cine.length || wheelOpen || askReady || pointerHeld || document.hidden || ['ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(S.lol.phase)) return false;
  if (wheelWaits()) return false; // une roue va tourner toute seule
  return !document.querySelector(BUSY) && !document.activeElement?.matches('input, textarea, select');
} });
async function sashAnim(key) {
  sfx.shake();
  await overlayCine(`<div class="reveal"><div class="sash"><img src="${img(key)}" alt=""><span>🥋</span></div><div class="txt">${esc(cname(key))} tient bon !</div><div class="muted">La Ceinture Force s'est brisée à sa place.</div></div>`, 'evolution', 2600);
}

// Espace : lance la roue en attente
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || e.target.matches('input,textarea,select,button')) return;
  if (!S?.run?.pending?.wheels?.length || wheelOpen || $('#tuto') || $('#weTuto') || $('#weAsk') || $('#patch')) return;
  e.preventDefault(); sfx.click(); api('/api/run/wheel').catch(() => {});
});

// ---------- interactions ----------
const devVal = (id) => $(`#${id}`)?.value;
// ---------- Liquid Glass : une bulle de verre glisse d'un élément à l'autre ----------
const GLIDE = 'main .panel button:not(.close, .noglide), main .adv-card button'; // verre liquide : seulement sur les boutons (les onglets ont le leur)
const glider = document.createElement('div');
glider.className = 'glider'; glider.setAttribute('aria-hidden', 'true');
document.body.append(glider);
let glideEl = null; let glideHide = null;
function placeGlider(el, instant) {
  const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  if (instant) glider.style.transition = 'none';
  Object.assign(glider.style, { left: `${r.left + scrollX - 4}px`, top: `${r.top + scrollY - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px`, borderRadius: `calc(${cs.borderTopLeftRadius} + 4px)` });
  if (instant) { void glider.offsetWidth; glider.style.transition = ''; }
}
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest?.(GLIDE);
  if (!el || matchMedia('(pointer: coarse)').matches) return;
  clearTimeout(glideHide);
  const wasHidden = !glider.classList.contains('on');
  glideEl = el; placeGlider(el, wasHidden); glider.classList.add('on');
});
document.addEventListener('pointerout', (e) => {
  if (!glideEl) return;
  const to = e.relatedTarget?.closest?.(GLIDE);
  if (to) return;
  glideHide = setTimeout(() => { glider.classList.remove('on'); glideEl = null; }, 140);
});
addEventListener('scroll', () => { if (glideEl?.isConnected) placeGlider(glideEl, true); }, { passive: true });
// onglets : la bulle de verre se cale sur l'onglet survolé, puis revient sur l'onglet actif
let tabHover = null;
function placeTabGlass(btn, instant) {
  const nav = $('#tabs'); if (!nav) return;
  let g = nav.querySelector('.tabglass');
  if (!g) { g = document.createElement('span'); g.className = 'tabglass'; g.setAttribute('aria-hidden', 'true'); nav.prepend(g); }
  btn ||= nav.querySelector('button.active'); if (!btn) return;
  if (instant) g.style.transition = 'none';
  Object.assign(g.style, { transform: `translate(${btn.offsetLeft}px, ${btn.offsetTop}px)`, width: `${btn.offsetWidth}px`, height: `${btn.offsetHeight}px` });
  if (instant) { void g.offsetWidth; g.style.transition = ''; }
}
document.addEventListener('pointerover', (e) => { const b = e.target.closest?.('#tabs button'); if (b && b !== tabHover) { tabHover = b; placeTabGlass(b); } });
document.addEventListener('pointerout', (e) => { if (e.target.closest?.('#tabs') && !e.relatedTarget?.closest?.('#tabs')) { tabHover = null; placeTabGlass(null); } });
addEventListener('resize', () => placeTabGlass(tabHover, true));
let firstTabPlace = true;
let lastCentered = null;
function afterRender() {
  itemUse.paint();
  placeTabGlass(tabHover, firstTabPlace); firstTabPlace = false;
  if (glideEl && !glideEl.isConnected) { glider.classList.remove('on'); glideEl = null; }
  const fr = $('.frise'); if (fr && !fr._scrolled) { fr.scrollLeft = fr.scrollWidth; fr._scrolled = true; }
}


// ---------- son : menu volume ----------
function soundPop() {
  let p = $('#soundPop');
  if (!p) { p = document.createElement('div'); p.id = 'soundPop'; p.className = 'pop hidden'; document.body.append(p); }
  p.innerHTML = `<div class="pophead"><b>🎵 Son</b><button class="small" data-action="soundClose">✕</button></div>
    <label class="sw"><input type="checkbox" id="musicOn" ${musicOn() ? 'checked' : ''}> Musique lofi</label>
    <label class="vol">🎶 Musique <input type="range" id="volMusic" min="0" max="100" value="${Math.round(vol.music * 100)}"><span>${Math.round(vol.music * 100)}</span></label>
    <label class="vol">🔔 Interface <input type="range" id="volSfx" min="0" max="100" value="${Math.round(vol.sfx * 100)}"><span>${Math.round(vol.sfx * 100)}</span></label>
    <label class="vol">🎬 Cinématiques <input type="range" id="volCine" min="0" max="100" value="${Math.round(vol.cine * 100)}"><span>${Math.round(vol.cine * 100)}</span></label>
    <label class="switch mini" title="Fondus entre les onglets et silhouettes de chargement (fonction en test)"><input type="checkbox" id="fxTrans" ${localStorage.getItem('nuzlol-fxtrans') === '1' ? 'checked' : ''}><span></span><b>Transitions douces (test)</b></label>
    <button class="small" data-action="mute">${isMuted() ? '🔊 Réactiver tout le son' : '🔇 Couper tout le son'}</button>`;
  return p;
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'volMusic' || e.target.id === 'volSfx' || e.target.id === 'volCine') {
    const v = Number(e.target.value) / 100; setVolume({ volMusic: 'music', volSfx: 'sfx', volCine: 'cine' }[e.target.id], v);
    e.target.nextElementSibling.textContent = e.target.value;
    if (e.target.id === 'volSfx') sfx.tick();
    if (e.target.id === 'volCine') { clearTimeout(window.__cineT); window.__cineT = setTimeout(() => sfx.event(), 250); }
  }
  if (e.target.id === 'musicOn') setMusicOn(e.target.checked);
  if (e.target.id === 'fxTrans') { localStorage.setItem('nuzlol-fxtrans', e.target.checked ? '1' : '0'); document.body.classList.toggle('fxtrans', e.target.checked); }
});
// transitions douces (en test) : fondu entre onglets, silhouettes tant qu'une image charge
document.body.classList.toggle('fxtrans', localStorage.getItem('nuzlol-fxtrans') === '1');
function tabAnim() { if (!document.body.classList.contains('fxtrans')) return; const v = $('#view'); v.classList.remove('tabin'); void v.offsetWidth; v.classList.add('tabin'); }
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);

document.addEventListener('click', async (ev) => {
  const tb = ev.target.closest('#tabs button');
  if (tb) { sfx.click(); tab = tb.dataset.tab; location.hash = tab; render(); centerTab(true); tabAnim(); return; }
  if (ev.target.id === 'detail') { closeDetail(); return; }
  if (['skinModal', 'dexModal'].includes(ev.target.id)) { sfx.close(); ev.target.remove(); return; }
  if (ev.target.id === 'profileModal') { sfx.close(); profiles.close(); return; }
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action; const key = el.dataset.key;
  if (a === 'detail' && ev.target.closest('button')) return; // bouton dans une carte
  sfx.click();
  try {
    if (a === 'detail') { detailKey = key; sfx.open(); renderDetail(); if (S.run.champions[key]?.shiny) setTimeout(() => sfx.shling(), 320); }
    else if (a === 'closeDetail') closeDetail();
    else if (a === 'introGo') { if (!document.getElementById('intro')) startIntro(false); }
    else if (a === 'newRunPrompt') { if (await askOk('Lancer une nouvelle run ?', '', 'C\'est parti')) { await api('/api/run/new', {}); setTimeout(() => startIntro(false), 500); } }
    else if (a === 'wheel') { if (!wheelOpen) await api('/api/run/wheel'); }
    else if (a === 'honorMode') { honorMode = !honorMode; sfx.click(); render(); }
    else if (a === 'honor') { if (!honorMode) return; honorMode = false; await api('/api/run/wheel', { choose: key }); }
    else if (a === 'move') await api('/api/run/move', { key, to: el.dataset.to });
    else if (a === 'closePc') await api('/api/run/close-pc');
    else if (a === 'useItem') await api('/api/run/item', { item: el.dataset.item });
    else if (a === 'reset') { resetStep = 1; sfx.danger(1); setHTML($('#resetZone'), resetBox()); }
    else if (a === 'resetNo') { resetStep = 0; sfx.phew(); setHTML($('#resetZone'), '<button class="reset-btn" data-action="reset">Reset la run</button>'); }
    else if (a === 'resetYes') {
      if (resetStep < 3) { resetStep++; sfx.danger(resetStep); setHTML($('#resetZone'), resetBox()); }
      else { resetStep = 0; sfx.danger(4); await api('/api/run/abandon'); toast('Run effacée', null, 'death', 'Une nouvelle aventure commence.'); tab = 'mountain'; location.hash = 'mountain'; render(); setTimeout(() => startIntro(false), 600); }
    }
    else if (a === 'skinMenu') { sfx.open(); await skinMenu(key); }
    else if (a === 'skinClose') { sfx.close(); $('#skinModal')?.remove(); }
    else if (a === 'setSkin') { await api('/api/run/skin', { key, num: el.dataset.num === '' ? null : Number(el.dataset.num) }); await skinMenu(key); }
    else if (a === 'skinRoll') { const sk = await loadSkins(key); skinHold.set(key, S.run.champions[key]?.skin ?? null); if (!sk?.length) { toast('Impossible de charger les skins', null, 'death'); return; } $('#skinModal')?.remove(); const st = S.run.champions[key]?.stage || 0; const evo = [st >= 1 && skinFor(key, 1)?.num, st >= 2 && skinFor(key, 2)?.num].filter(Boolean); const r = await api('/api/run/item', { item: 'skinTicket', key, skins: sk.filter((x) => !evo.includes(x.num)) }).catch(() => null); if (!r || r.error) { skinHold.delete(key); render(); } }
    else if (a === 'dexInfo') { sfx.open(); dexInfo(key); }
    else if (a === 'dexClose') { sfx.close(); $('#dexModal')?.remove(); }
    else if (a === 'tabsMode') { localStorage.setItem('nuzlol-tabs', el.dataset.m); applyDisplay(); displayPop(); lastCentered = null; wheelTabs(); render(); placeTabGlass(null, true); }
    else if (a === 'equip') await api('/api/run/item', { item: el.dataset.item, key });
    else if (a === 'handItem') itemUse.start(el.dataset.item, { to: el.closest('.itemcard')?.querySelector('[data-w="w-to"]')?.value, x: ev.clientX || undefined, y: ev.clientY || undefined });
    else if (a === 'unequip') await api('/api/run/item', { item: 'unequip', key });
    else if (a === 'tradeAnswer') await api('/api/trade/answer', { id: el.dataset.id, accept: el.dataset.ok === '1' });
    else if (a === 'rivalCard') { sfx.close(); rivals.close(); }
    else if (a === 'profile') { if (profiles.show(el.dataset.id)) sfx.open(); }
    else if (a === 'profileClose') { sfx.close(); profiles.close(); }
    else if (a === 'profileMine') { profiles.close(); tab = 'trainer'; location.hash = tab; profiles.toggleEdit(true); }
    else if (a === 'profileEdit') { sfx.open(); profiles.toggleEdit(); }
    else if (a === 'profileChamp') profiles.pickChamp(key);
    else if (a === 'profilePic') { if (S.run.favorite !== key) { await api('/api/run/favorite', { key }); sfx.shling(); } }
    else if (a === 'profileBg') { await api('/api/run/backdrop', { key, num: Number(el.dataset.num) }); sfx.item(); }
    else if (a === 'profileBgReset') { await api('/api/run/backdrop', { key: null }); sfx.close(); }
    else if (a === 'roomCopy') { await navigator.clipboard.writeText(el.dataset.text); sfx.item(); toast('Invitation copiée', null, 'gold', 'Envoie-la à tes amis : il leur suffit de la coller dans Multijoueur.'); }
    else if (a === 'rivalPick') rivalPicker();
    else if (a === 'rivalClose') $('#rivalModal')?.remove();
    else if (a === 'rivalToggle') { const p = el.dataset.p; if (rivalSel.has(p)) rivalSel.delete(p); else if (rivalSel.size < 2) rivalSel.add(p); else { sfx.warn(); toast('Deux rivaux maximum', null, 'death'); } sfx.click(); const q = $('#rivalSearch')?.value; rivalPicker.draw(); if (q) { $('#rivalSearch').value = q; $('#rivalSearch').dispatchEvent(new Event('input')); } }
    else if (a === 'rivalSave') { const list = (rivalPicker.list || []).filter((f) => rivalSel.has(f.puuid)); await api('/api/run/rivals', { list }); $('#rivalModal')?.remove(); sfx.item(); toast(list.length ? `Rival${list.length > 1 ? 's' : ''} : ${list.map((f) => f.name.split('#')[0]).join(' et ')}` : 'Plus de rival ami', null, 'gold', 'Ils grimpent la montagne avec toi.'); }
    else if (a === 'devMin') { const d = $('#devPanel'); d.classList.toggle('mini'); devSave(d); renderDev(); }
    else if (a === 'devIntro') startIntro(true);
    else if (a === 'patchnote') patchnote.open();
    else if (a === 'devPatch') { localStorage.removeItem('nuzlol-patch'); location.reload(); }
    else if (a === 'devJoker') await api('/api/dev/joker', {});
    else if (a === 'devDexReset') { if (dexArm && Date.now() - dexArm < 4000) { dexArm = 0; await api('/api/dex/reset'); toast('Pokédex remis à zéro', null, 'death', 'Seulement le tien : ceux des autres ne bougent pas.'); } else { dexArm = Date.now(); toast('Reset du Pokédex', null, 'warn', 'Clique encore dans les 4 s pour confirmer.'); } }
    else if (a === 'toggleTracking') { const on = !S.tracking; await api('/api/tracking', { on }); toast(on ? 'Suivi repris' : 'Suivi en pause', null, on ? 'gold' : '', on ? 'Tes prochaines parties compteront de nouveau.' : 'Les parties jouées maintenant ne compteront pas.'); }
    else if (a === 'overlayStart') { await api('/api/overlay/start', {}); toast('Overlay relancé', null, 'gold', 'Il apparaît par-dessus le client dans quelques secondes.'); }
    else if (a === 'devProfile') { const to = el.dataset.p; const r = await api('/api/profile', { profile: to }); if (r?.ok) toast(to === 'admin' ? 'Sauvegarde admin' : 'Sauvegarde normale', null, 'gold', to === 'admin' ? 'Tu joues sur une copie : ta vraie run et ton Pokédex ne bougent pas.' : 'Retour sur ta vraie run et ton vrai Pokédex.'); }
    else if (a === 'devCopy') { if (copyArm && Date.now() - copyArm < 4000) { copyArm = 0; await api('/api/profile/copy'); toast('Copie toute fraîche', null, 'gold', 'La sauvegarde admin repart de ta vraie run.'); } else { copyArm = Date.now(); toast('Repartir de ta vraie run ?', null, 'warn', 'La run de test sera remplacée. Clique encore dans les 4 s pour confirmer.'); } }
    else if (a === 'mist') await api('/api/dev', { action: 'mist', op: el.dataset.op, ...(el.dataset.n != null ? { n: Number(el.dataset.n) } : {}), ...(el.dataset.champ ? { key: devVal('mistChamp') } : {}), ...(el.dataset.perfect ? { perfect: true } : {}) });
    else if (a === 'worldDev') await api('/api/dev', { action: 'world', op: el.dataset.op, ...(el.dataset.type ? { type: el.dataset.type } : {}), ...(el.dataset.n != null ? { n: Number(el.dataset.n) } : {}), ...(el.dataset.flag ? { flag: el.dataset.flag, key: devVal('worldChamp') } : {}) });
    else if (a === 'worldVoice') voiceline(champs[S.worlds[el.dataset.type].champ]?.id, { kind: el.dataset.kind, bus: 'cine' });
    else if (a === 'worldPick') { devWorld = el.dataset.type; renderDev(); }
    else if (a === 'worldGame') await api('/api/dev/game', { win: el.dataset.win === '1', who: el.dataset.who, kills: Number(devVal('devKills')) || 0, ...(el.dataset.contract != null ? { contract: el.dataset.contract === '1' } : {}) });
    else if (a === 'worldAsk') worlds.open(true);
    else if (a === 'marketOp') { if (!el.disabled) { el.disabled = true; try { await api('/api/run/world', { op: el.dataset.op }); } finally { el.disabled = false; } } }
    else if (a === 'worldTuto') { sfx.open(); await worlds.tuto(el.dataset.type); }
    else if (a === 'useWorld') { const item = el.dataset.item; const val = (n) => el.closest('.itemcard')?.querySelector(`[data-w="${n}"]`)?.value; await api('/api/run/item', { item, key: val('w-key'), choice: val('w-choice') }); if (item !== 'hourglass') { sfx.item(); toast(S.items[item].name, null, 'gold', { goldCoin: 'Marché conclu : l\'objet est dans ton sac.', drownedList: 'L\'encre sèche déjà.', solarShard: 'Prochaine partie : XP pour toute l\'équipe.', }[item]); } }
    else if (a === 'mistTuto') { sfx.open(); await mist.tuto(S.run); }
    else if (a === 'mistGame') await api('/api/dev/game', { win: el.dataset.win === '1', who: el.dataset.who, kills: Number(devVal('devKills')) || 0 });
    else if (a === 'devSession') showSession(JSON.parse(localStorage.getItem('nuzlol-session') || 'null') || bootSnap || sessSnap(), true);
    else if (a === 'closeSession') { const m = $('#sessModal'); m?.classList.add('closing'); setTimeout(() => m?.remove(), 260); }
    else if (a === 'borderless') { await api('/api/lol/borderless'); sfx.item(); toast('LoL passe en Sans bordure', null, 'gold', 'Pris en compte à la prochaine partie (ou relance la partie en cours).'); }
    else if (a === 'fsDismiss') { sessionStorage.setItem('nuzlol-fsok', '1'); render(); }
    else if (a === 'voxFocus') { const vx = await voxel; vx?.focus(el.dataset.id); if (vx) rivals.open(el.dataset.id, vx); sfx.open(); $('#voxSlot')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (a === 'climbMode') {
      const ranked = !el.classList.contains('ranked'); el.classList.toggle('ranked', ranked); el.disabled = true; $('#itemTip')?.remove(); sfx.shling();
      await new Promise((ok) => setTimeout(ok, 240)); // le curseur finit de glisser avant que la page se redessine
      try { await api('/api/run/climb', { mode: ranked ? 'ranked' : 'wins' }); } catch (e) { render(); throw e; }
    }
    else if (a === 'rankZoom') { zoomMeNext = true; tab = 'mountain'; location.hash = tab; render(); sfx.open(); }
    else if (a === 'favorite') { const was = S.run.favorite === key; await api('/api/run/favorite', { key }); if (was) sfx.unstar(); else sfx.shling(); toast(was ? 'Ce n\'est plus ton favori' : `${cname(key)} devient ton champion favori`, key, 'gold', 'Photo de profil et perso sur la montagne.'); }
    else if (a === 'goEvent') goEvent();
    else if (a === 'goTab') { tab = el.dataset.t; location.hash = tab; render(); }
    else if (a === 'displayMenu') displayPop().classList.toggle('hidden');
    else if (a === 'displayClose') $('#displayPop')?.classList.add('hidden');
    else if (a === 'theme') { localStorage.setItem('nuzlol-theme', el.dataset.t); applyDisplay(); displayPop(); }
    else if (a === 'tuto') { $('#displayPop')?.classList.add('hidden'); showTuto(0); }
    else if (a === 'tutoNext') showTuto(Number(el.dataset.i));
    else if (a === 'tutoEnd') showTuto(TUTO.length);
    else if (a === 'devRival') await api('/api/dev', { action: 'rival', lp: Number(el.dataset.lp) });
    else if (a === 'candyOn') await api('/api/run/item', { item: 'candy', key });
    else if (a === 'nick') { const v = await askNick(S.run.champions[key]); if (v != null) await api('/api/run/text', { key, field: 'nickname', value: v }); }
    else if (a === 'epitaph') { const v = await askEpitaph(S.run.champions[key]); if (v != null) await api('/api/run/text', { key, field: 'epitaph', value: v }); }
    else if (a === 'skipGame') await api('/api/game/skip');
    else if (a === 'abandon') { if (await askOk('Abandonner la run ?', 'Tes champions et ta progression dans cette run seront perdus.', 'Abandonner')) await api('/api/run/abandon'); }
    else if (a === 'pace') await api('/api/run/rules', { rules: { capture: { [el.dataset.k]: Number(el.dataset.v) } } });
    else if (a === 'rulesReset') { if (await askOk('Remettre les règles par défaut ?', '', 'Remettre')) await api('/api/run/rules', { rules: S.defaults }); }
    else if (a === 'roomCreate') await api('/api/room/create', {});
    else if (a === 'roomCreateOn') {
      const server = $('#srv').value.trim(); if (!server) return; localStorage.setItem('nuzlol-server', server);
      await api('/api/room/create', { server }); document.activeElement?.blur(); render();
    } else if (a === 'roomLeave') { if (await askOk('Quitter le salon ?', S.room?.hosted ? 'Il tourne sur ton PC : tes amis le perdront quand tu fermeras NuzLoL.' : '', 'Quitter')) await api('/api/room/leave'); }
    else if (a === 'roomPushRules') { await api('/api/run/rules', { rules: S.run.rules }); toast('Règles partagées avec le salon'); }
    else if (a === 'mute') { setMuted(!isMuted()); render(); if ($('#soundPop') && !$('#soundPop').classList.contains('hidden')) soundPop(); }
    else if (a === 'soundMenu') { const p = soundPop(); p.classList.toggle('hidden'); }
    else if (a === 'soundClose') $('#soundPop')?.classList.add('hidden');
    else if (a === 'preset') { if (await askOk(`Appliquer « ${S.presets[el.dataset.p].name} » ?`, 'Les autres règles reviennent à leur valeur par défaut.', 'Appliquer')) { await api('/api/run/preset', { preset: el.dataset.p }); toast(`Préréglage ${S.presets[el.dataset.p].name} appliqué`); } }
    else if (a === 'discOn') { el.disabled = true; el.textContent = 'Recherche d\'un build…'; try { await api('/api/run/item', { item: 'buildDisc', key }); toast(`Build débloqué pour ${cname(key)}`, key, 'gold', 'Ctrl+Z pour annuler (10 s).'); } finally { const m = $('#detail'); if (m) m._html = null; renderDetail(); } }
    else if (a === 'lolImport') { el.disabled = true; try { await api('/api/lol/import', { key }); sfx.item(); toast(`Build de ${cname(key)} importé`, key, 'gold', 'Runes dans le client, objets dans la boutique en partie.'); } finally { el.disabled = false; } }
    else if (a === 'discordTest') { await api('/api/discord/test'); toast('Message de test envoyé sur Discord'); }
    else if (a === 'discordOff') { await api('/api/settings', { discord: '' }); toast('Discord déconnecté'); }
    else if (a === 'recap') await makeRecap();
    else if (a === 'dexFilter') { dexFilter = el.dataset.f; render(); }
    else if (a === 'devToggle') { devOpen = !devOpen; localStorage.setItem('nuzlol-dev', devOpen ? '1' : '0'); render(); }
    else if (a === 'updInstall') await api('/api/update/install');
    else if (a === 'updCheck') { await api('/api/update/check'); toast('Vérification faite'); }
    // console dev
    else if (a === 'devGame') await api('/api/dev/game', { win: el.dataset.win === '1', ...(S.lol.fake ? {} : { kills: Number(devVal('devKills')) || 0 }), champion: S.lol.pick && S.run.champions[S.lol.pick]?.status === 'team' ? S.lol.pick : undefined });
    else if (a === 'devSkin') { await api('/api/dev', { action: 'giveSkin', key: devVal('devChamp'), n: Number($('#devSkin').value) }); sfx.item(); }
    else if (a === 'devC') await api('/api/dev', { action: el.dataset.a, key: devVal('devChamp'), n: el.dataset.n ? Number(el.dataset.n) : undefined });
    else if (a === 'devAdd') await api('/api/dev', { action: 'add', key: devVal('devAdd'), shiny: !!el.dataset.shiny });
    else if (a === 'devWins') await api('/api/dev', { action: 'wins', n: Number(el.dataset.n) });
    else if (a === 'devRank') await api('/api/dev', { action: 'rank', lp: Number(el.dataset.lp) });
    else if (a === 'devEvent') await api('/api/dev', { action: 'event', type: el.dataset.type });
    else if (a === 'devGive') await api('/api/dev', { action: 'give', item: el.dataset.item });
    else if (a === 'devD') await api('/api/dev', { action: el.dataset.a });
    else if (a === 'devLive') await api('/api/dev/live', {});
    else if (a === 'devLiveKill') await api('/api/dev/live', { kill: true });
    else if (a === 'devLiveCatch') await api('/api/dev/live', { catch: true });
    else if (a === 'devLiveOff') await api('/api/dev/live', { on: false });
    else if (a === 'devPick') await api('/api/dev/pick', { champion: devVal('devChamp') });
  } catch { /* déjà signalé */ }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'F2' || (e.key === '²' && !e.target.matches('input,textarea'))) { e.preventDefault(); devOpen = !devOpen; localStorage.setItem('nuzlol-dev', devOpen ? '1' : '0'); render(); }
  if (e.key === 'Escape' && ($('#skinModal') || $('#dexModal'))) { sfx.close(); $('#skinModal')?.remove(); $('#dexModal')?.remove(); return; }
  if (e.key === 'Escape' && profiles.close()) { sfx.close(); return; }
  if (e.key === 'Escape' && detailKey) closeDetail(); else if (e.key === 'Escape' && !$('.modal') && rivals.close()) sfx.close();
});

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  try {
    if (f.id === 'joinForm') { await api('/api/room/join', { invite: new FormData(f).get('invite') }); document.activeElement?.blur(); render(); } else if (f.id === 'killsForm') {
      const kills = {}; new FormData(f).forEach((v, k) => { if (Number(v) > 0) kills[k] = Number(v); });
      await api('/api/game/kills', { kills });
    } else if (f.id === 'nickForm') {
      const v = new FormData(f).get('nick').trim(); if (!v) return;
      await api('/api/run/text', { key: f.dataset.key, field: 'nickname', value: v });
      sfx.pcSend(); f.classList.add('topc'); f.closest('.modal')?.classList.add('fading');
      await wait(900); nickOpen = null; $('#nickModal')?.remove(); checkNick();
    } else if (f.id === 'tradeForm') {
      const fd = new FormData(f); const [owner, want] = String(fd.get('want')).split('|');
      if (owner !== fd.get('to')) { toast('Choisis un champion du joueur sélectionné', null, 'death'); return; }
      await api('/api/trade/offer', { to: fd.get('to'), give: fd.get('give'), want }); toast('Offre envoyée');
    } else if (f.id === 'rulesForm') { await api('/api/run/rules', { rules: readRules(f) }); toast('Règles enregistrées'); }
    else if (f.id === 'discordForm') { await api('/api/settings', { discord: new FormData(f).get('discord') }); f.reset(); toast('Discord connecté', null, 'gold', 'Clique sur Tester pour vérifier.'); }
    else if (f.id === 'tokenForm') { await api('/api/update/token', { token: new FormData(f).get('token') }); f.reset(); toast('Jeton enregistré'); }
    else if (f.id === 'manualForm') {
      const fd = new FormData(f); const kills = {};
      const byName = Object.fromEntries(Object.values(champs).map((c) => [c.name.toLowerCase(), c.key]));
      for (const part of String(fd.get('kills') || '').split(',')) {
        const m = part.trim().match(/^(.+?)\s+(\d+)$/); if (!m) continue;
        const k = byName[m[1].toLowerCase()] || (champs[m[1]] ? m[1] : null);
        if (k) kills[k] = (kills[k] || 0) + Number(m[2]); else toast(`Champion inconnu : ${m[1]}`, null, 'death');
      }
      await api('/api/game/manual', { champion: fd.get('champion'), win: fd.get('win') === '1', queueId: Number(fd.get('queueId')), kills });
      f.reset(); toast('Partie ajoutée');
    }
  } catch { /* déjà signalé */ }
});

window.addEventListener('hashchange', () => { if ($('#weStage') && location.hash !== '#mountain') { location.hash = 'mountain'; return; } tab = location.hash.slice(1) || 'mountain'; render(); });
boot();
// console dev : changer de champion recharge la liste de ses skins
document.addEventListener('change', (e) => { if (e.target.dataset?.pace) api('/api/run/rules', { rules: { capture: { lostOnDefeat: !e.target.checked } } }).catch(() => { e.target.checked = !e.target.checked; }); });
document.addEventListener('change', (e) => { const k = e.target.dataset?.import; if (k) api('/api/lol/imports', { [k]: e.target.checked }).catch(() => { e.target.checked = !e.target.checked; }); });
document.addEventListener('change', (e) => { if (e.target.id === 'devChamp') { e.target.blur(); renderDev(); } });
// Ctrl+Z : annule la dernière action de clic (déplacement, objet, favori, skin, surnom) pendant 10 s
document.addEventListener('keydown', async (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
  if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  e.preventDefault();
  try { await api('/api/undo'); sfx.phew(); toast('Action annulée', null, 'gold', 'Ctrl+Z marche pendant 10 s après un clic.'); } catch { /* le message d'erreur s'affiche déjà */ }
});

// glisser-déposer : on attrape une carte et on la lâche sur Équipe, PC ou Pension (barre en bas de l'écran)
let dragKey = null;
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('.card[draggable="true"]'); if (!card) return;
  dragKey = card.dataset.key; e.dataTransfer.setData('text/plain', dragKey); e.dataTransfer.effectAllowed = 'move';
  const c = S.run.champions[dragKey]; const r = S.run.rules; const pcOk = pcIsOpen(S.run);
  const zone = (to, label, ok) => `<div class="dz ${c.status === to ? 'here' : ok ? '' : 'no'}" data-to="${to}"><b>${label}</b><small>${c.status === to ? 'déjà ici' : ok ? 'lâche ici' : to === 'pc' ? 'PC fermé' : 'impossible'}</small></div>`;
  const d = document.createElement('div'); d.id = 'dropdock';
  d.innerHTML = zone('team', `${ico('team')} Équipe`, true) + zone('pc', `${ico('pc')} PC`, pcOk) + (r.pension.enabled ? zone('pension', `${ico('pension')} Pension`, c.status === 'team') : '');
  document.body.append(d); requestAnimationFrame(() => d.classList.add('on')); card.classList.add('dragged'); sfx.click();
});
document.addEventListener('dragover', (e) => { const z = e.target.closest?.('#dropdock .dz'); if (!z || !dragKey) return; e.preventDefault(); document.querySelectorAll('#dropdock .dz').forEach((x) => x.classList.toggle('over', x === z)); });
document.addEventListener('drop', async (e) => {
  const z = e.target.closest?.('#dropdock .dz'); if (!z || !dragKey) return; e.preventDefault();
  const key = dragKey; const to = z.dataset.to;
  if (S.run.champions[key]?.status !== to) { try { await api('/api/run/move', { key, to }); sfx.pcSend(); toast(`${cname(key)} → ${{ team: 'Équipe', pc: 'PC', pension: 'Pension' }[to]}`, key, 'gold', 'Ctrl+Z pour annuler (10 s).'); } catch { /* message déjà affiché */ } }
});
document.addEventListener('dragend', () => { dragKey = null; document.querySelectorAll('.card.dragged').forEach((x) => x.classList.remove('dragged')); const d = $('#dropdock'); if (d) { d.classList.remove('on'); setTimeout(() => d.remove(), 200); } });
