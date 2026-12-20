// Interface du NuzLoL (sans framework).
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null;            // dernier état reçu
let champs = {};         // clé -> {name, tags}
let version = '16.24.1';
let tab = location.hash.slice(1) || 'team';
let wheelOpen = false;

const img = (key) => `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${encodeURIComponent(key)}.png`;
const cname = (key) => champs[key]?.name || key;
const SOURCES = { starter: 'Starter', drop: 'Drop', wheel: 'Roue', egg: 'Œuf' };
const QUEUES = { 400: 'Draft normale', 420: 'Classée Solo/Duo', 440: 'Classée Flex', 490: 'Partie rapide', 450: 'ARAM', 1700: 'Arena' };
const PHASES = { None: 'Accueil', Lobby: 'Salon', Matchmaking: 'Recherche', ReadyCheck: 'Partie trouvée', ChampSelect: 'Sélection', GameStart: 'Chargement', InProgress: 'En partie', WaitingForStats: 'Fin de partie', PreEndOfGame: 'Fin de partie', EndOfGame: 'Fin de partie' };

async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { toast(d.error || 'Erreur', null, 'death'); throw new Error(d.error); }
  return d;
}

// ---------- flux temps réel ----------
async function boot() {
  const cat = await (await fetch('/api/catalog')).json();
  version = cat.version;
  for (const c of cat.champions) champs[c.key] = c;
  const es = new EventSource('/api/stream');
  es.addEventListener('state', (e) => { S = JSON.parse(e.data); render(); });
  es.addEventListener('fx', (e) => onFx(JSON.parse(e.data)));
}

function onFx(effects) {
  for (const e of effects) {
    if (e.type === 'wheelSpun') showWheel(e.candidates, e.result);
    else if (e.type === 'capture' && e.source !== 'wheel') { catchAnim(e.key, e.shiny, e.source); }
    else if (e.type === 'death') toast(`${cname(e.key)} est mort`, e.key, 'death', e.reason);
    else if (e.type === 'evolution') toast(`${cname(e.key)} évolue !`, e.key, 'gold', `Stade ${e.stage}`);
    else if (e.type === 'levelUp') toast(`${cname(e.key)} passe niveau ${e.level}`, e.key, 'capture');
    else if (e.type === 'badge') toast(`Nouveau badge : ${S?.tiers?.[e.tier] || e.tier}`, null, 'gold');
    else if (e.type === 'event') toast(e.event.name, null, 'gold', e.event.text);
    else if (e.type === 'gone') toast(`${cname(e.key)} est parti`, e.key, 'death');
    else if (e.type === 'dropRoll' && !e.success) { /* silencieux */ }
  }
}

// ---------- rendu ----------
function render() {
  if (!S) return;
  const run = S.run;
  // En-tête
  const l = S.lol;
  $('#lolStatus').innerHTML = l.demo
    ? '<span class="dot warn"></span>Mode démo'
    : `<span class="dot ${l.connected ? 'on' : ''}"></span>${l.connected ? `LoL connecté · ${esc(PHASES[l.phase] || l.phase || '')}` : 'LoL non détecté'}`;
  const rs = $('#roomStatus');
  if (S.room) { rs.classList.remove('hidden'); rs.innerHTML = `<span class="dot ${S.room.online ? 'on' : 'warn'}"></span>Salon ${esc(S.room.code)} · ${(S.room.players || []).length} joueur(s)`; }
  else rs.classList.add('hidden');
  $('#stats').innerHTML = run && run.status !== 'starter' ? [
    `<span class="pill">${esc(run.trainer)}</span>`,
    `<span class="pill">Parties ${run.counters.counted} · ${run.counters.wins}V ${run.counters.losses}D</span>`,
    run.lastRank ? `<span class="pill">${esc(S.tiers[run.lastRank.tier] || run.lastRank.tier)} ${esc(run.lastRank.division || '')} · ${run.lastRank.leaguePoints} LP</span>` : '',
    run.badges.length ? `<span class="pill">🏅 ${run.badges.length} badge(s)</span>` : '',
    `<span class="pill">${nextCapture(run)}</span>`,
  ].join('') : '';

  $('#banners').innerHTML = banners();
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const v = $('#view');
  const focused = document.activeElement && v.contains(document.activeElement) && document.activeElement.matches('input,select');
  if (focused && (tab === 'rules' || tab === 'multi' || tab === 'manual')) return; // ne pas écraser une saisie en cours
  v.innerHTML = !run ? newRunView() : run.status === 'starter' ? starterView() : ({
    team: teamView, pc: pcView, dead: deadView, log: logView, multi: multiView, rules: rulesView, manual: manualView,
  }[tab] || teamView)();
}

function nextCapture(run) {
  const r = run.rules; const c = run.counters;
  if (c.counted < r.capture.placementGames) return `Capture à chaque victoire encore ${r.capture.placementGames - c.counted} partie(s)`;
  if (c.captureMilestone != null && run.lastRank) return `Prochaine capture : palier ${c.captureMilestone} (${r.capture.lpStep} LP)`;
  return `Prochaine capture dans ${r.capture.winsStep - c.winsSinceCapture} victoire(s)`;
}

function banners() {
  const run = S.run; const out = [];
  if (S.lol.pickWarning) out.push(`<div class="banner warn"><b>⚠ ${esc(S.lol.pickWarning)}</b></div>`);
  if (S.lol.liveKills && Object.keys(S.lol.liveKills).length) out.push(`<div class="banner event">En partie · kills : ${Object.entries(S.lol.liveKills).map(([k, n]) => `${esc(cname(k))} ×${n}`).join(', ')}</div>`);
  if (!run) return out.join('');
  if (run.pending.wheels?.length) out.push(`<div class="banner capture"><span class="ball"></span><b>Partie de capture ! ${run.pending.wheels[0].candidates.length} champion(s) sur la roue${run.pending.wheels.length > 1 ? ` (${run.pending.wheels.length} roues en attente)` : ''}.</b><span class="grow"></span><button class="primary" data-action="wheel">Lancer la roue</button></div>`);
  if (S.pendingGame) out.push(killsForm());
  if (run.event) out.push(`<div class="banner event"><b>${esc(run.event.name)}</b><span>${esc(run.event.text)}</span></div>`);
  if (run.pcOpen) out.push(`<div class="banner event"><b>Centre Pokémon</b><span>Le PC est ouvert jusqu'à la prochaine partie.</span><span class="grow"></span><button class="small" data-action="closePc">Fermer le PC</button></div>`);
  if (run.status === 'over') out.push(`<div class="banner over"><b>Run terminée.</b><span>${run.counters.counted} parties, ${Object.keys(run.champions).length} champion(s) capturé(s).</span><span class="grow"></span><button class="primary" data-action="newRunPrompt">Nouvelle run</button></div>`);
  if (S.lol.demo && run.status === 'active') out.push(`<div class="banner event"><b>Mode démo</b><span>Simule des parties sans LoL.</span><span class="grow"></span><button class="small" data-action="demo" data-win="1">Victoire</button><button class="small" data-action="demo" data-win="0">Défaite</button><button class="small" data-action="demo">Au hasard</button></div>`);
  return out.join('');
}

function killsForm() {
  const g = S.pendingGame;
  return `<div class="banner capture" style="display:block"><b>Partie terminée avec ${esc(cname(g.champion))} (${g.win ? 'victoire' : 'défaite'}).</b>
    <div class="muted">L'app n'a pas pu suivre la partie en direct. Indique combien de fois tu as tué chaque adversaire${g.totalKills != null ? ` (total : ${g.totalKills})` : ''}.</div>
    <form id="killsForm"><div class="kills">${(g.enemies || []).map((k) => `<label><img src="${img(k)}" alt="">${esc(cname(k))}<input type="number" min="0" max="50" value="0" name="${esc(k)}"></label>`).join('')}</div>
    <div class="row"><button class="primary" type="submit">Valider la partie</button><button type="button" data-action="skipGame">Ignorer cette partie</button></div></form></div>`;
}

function card(c, opts = {}) {
  const run = S.run;
  const maxLv = run.rules.levels.max;
  const pct = c.level >= maxLv ? 100 : Math.round(100 * c.xp / S.xpTable[c.level - 1]);
  const tags = [
    `<span class="tag">${esc(SOURCES[c.source] || c.source)}</span>`,
    c.shiny ? '<span class="tag shiny">✨ Shiny</span>' : '',
    c.stage ? `<span class="tag shiny">${'★'.repeat(c.stage)} Évolution ${c.stage}</span>` : '',
    c.mood === 'angry' && c.status === 'team' ? `<span class="tag angry">😠 Négligé (${c.sinceLastPlayed}/${run.rules.neglect.leaveAfter})</span>` : '',
    c.resting ? '<span class="tag tired">😴 N\'obéit pas</span>' : '',
    c.inARow && run.rules.obedience.enabled ? `<span class="tag">${c.inARow}/${run.rules.obedience.maxInARow} d'affilée</span>` : '',
    c.status === 'kidnapped' ? '<span class="tag kid">🚀 Kidnappé</span>' : '',
    c.status === 'gone' ? '<span class="tag angry">Parti</span>' : '',
  ].join('');
  const b = c.build;
  const build = b && (b.items?.length || b.runes) ? `<div class="build">Build hérité${b.from ? ` de <b>${esc(b.from)}</b>` : ''} :
      ${b.runes?.keystone ? `<div>Runes : <b>${esc(b.runes.keystone)}</b> · ${esc(b.runes.primary || '')} / ${esc(b.runes.secondary || '')}</div>` : ''}
      ${b.items?.length ? `<div>${b.items.map((i, n) => `${n < run.rules.build.forcedFirstGame && !c.buildFirstGameDone && i.legendary !== false ? '<b>' : ''}${esc(i.name || i.id)}${n < run.rules.build.forcedFirstGame && !c.buildFirstGameDone && i.legendary !== false ? '</b>' : ''}`).join(' · ')}</div>` : ''}
      ${!c.buildFirstGameDone && run.rules.build.forcedFirstGame ? `<div class="muted">1re partie : construis les objets en gras (+${run.rules.build.bonusXp} XP).</div>` : ''}</div>` : '';
  const acts = [];
  if (!opts.readonly && run.status === 'active') {
    const pcOk = run.rules.team.pcAccess === 'always' || run.pcOpen;
    if (c.status === 'team') {
      if (pcOk) acts.push(`<button class="small" data-action="move" data-key="${esc(c.key)}" data-to="pc">→ PC</button>`);
      if (run.rules.pension.enabled) acts.push(`<button class="small" data-action="move" data-key="${esc(c.key)}" data-to="pension">→ Pension</button>`);
    }
    if (c.status === 'pc' && pcOk) acts.push(`<button class="small" data-action="move" data-key="${esc(c.key)}" data-to="team">→ Équipe</button>`);
    if (c.status === 'pension') acts.push(`<button class="small" data-action="move" data-key="${esc(c.key)}" data-to="team">Reprendre</button>`);
    acts.push(`<button class="small" data-action="nick" data-key="${esc(c.key)}">Surnom</button>`);
  }
  if (c.status === 'dead' && !opts.readonly) acts.push(`<button class="small" data-action="epitaph" data-key="${esc(c.key)}">Épitaphe</button>`);
  return `<div class="card ${c.shiny ? 'shiny' : ''} stage${c.stage} ${c.status === 'dead' || c.status === 'gone' ? 'dead' : ''}">
    <div class="top"><img class="portrait" src="${img(c.key)}" alt="">
      <div><div class="name">${esc(cname(c.key))}</div>${c.nickname ? `<div class="nick">« ${esc(c.nickname)} »</div>` : ''}
      <div class="lvl">Niv. ${c.level}${c.level >= maxLv ? ' (max)' : ''} · ${c.games} partie(s) · ${c.wins} V · ${c.kills} kills</div></div></div>
    ${run.rules.levels.enabled ? `<div class="xp"><div style="width:${pct}%"></div></div>` : ''}
    <div class="tags">${tags}</div>${c.epitaph ? `<div class="build">🪦 « ${esc(c.epitaph)} »</div>` : ''}${build}
    <div class="actions">${acts.join('')}</div></div>`;
}

const byStatus = (st) => Object.values(S.run.champions).filter((c) => (Array.isArray(st) ? st.includes(c.status) : c.status === st)).sort((a, b) => a.link - b.link);

function teamView() {
  const team = byStatus(['team', 'kidnapped']);
  const size = S.run.rules.team.size;
  const slots = Array.from({ length: Math.max(0, size - byStatus('team').length) }, () => '<div class="slot">Emplacement libre</div>');
  return `<div class="panel"><h2>Équipe (${byStatus('team').length}/${size}) <span class="muted" style="font-weight:400">· seuls ces champions peuvent être joués</span></h2>
    <div class="grid">${team.map((c) => card(c)).join('')}${slots.join('')}</div></div>`;
}
function pcView() {
  const pc = byStatus('pc'); const pen = byStatus('pension'); const r = S.run.rules;
  return `<div class="panel"><h2>PC (${pc.length}) <span class="muted" style="font-weight:400">· ${r.team.pcAccess === 'always' ? 'échanges libres' : S.run.pcOpen ? 'ouvert' : 'fermé : accessible avec l\'event Centre Pokémon'}</span></h2>
    ${pc.length ? `<div class="grid">${pc.map((c) => card(c)).join('')}</div>` : '<div class="empty">Le PC est vide. Au-delà de 6 champions, les captures arrivent ici.</div>'}</div>
    ${r.pension.enabled ? `<div class="panel"><h2>Pension (${pen.length}/${r.pension.slots})</h2>
    <p class="muted">Les champions en pension ne peuvent pas être joués, ne sont jamais négligés, gagnent 1 niveau toutes les ${r.pension.levelEvery} parties et, à deux, pondent un œuf toutes les ${r.pension.eggEvery} parties (champion d'une classe commune).</p>
    ${pen.length ? `<div class="grid">${pen.map((c) => card(c)).join('')}</div>` : '<div class="empty">Personne à la pension.</div>'}</div>` : ''}`;
}
function deadView() {
  const d = byStatus(['dead', 'gone']);
  return `<div class="panel"><h2>Cimetière (${d.length})</h2>${d.length ? `<div class="grid">${d.map((c) => card(c)).join('')}</div>` : '<div class="empty">Personne n\'est tombé. Pour l\'instant.</div>'}</div>`;
}
function logView() {
  const items = [...S.run.log].reverse();
  return `<div class="panel"><h2>Journal</h2><div class="log">${items.map((i) => `<div class="item ${esc(i.type)}"><time>${new Date(i.t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time><span>${esc(i.msg)}</span></div>`).join('')}</div></div>
  ${S.history.length ? `<div class="panel"><h2>Runs précédentes</h2><div class="log">${[...S.history].reverse().map((h) => `<div class="item"><time>${new Date(h.endedAt).toLocaleDateString('fr-FR')}</time><span>${h.games} parties, ${h.wins} victoires, ${h.captures} captures${h.bestTier ? `, meilleur rang ${esc(S.tiers[h.bestTier] || h.bestTier)}` : ''}${h.abandoned ? ' (abandonnée)' : ''}</span></div>`).join('')}</div></div>` : ''}`;
}

function multiView() {
  const R = S.room;
  if (!R) {
    const saved = localStorage.getItem('nuzlol-server') || '';
    return `<div class="panel"><h2>Jouer à plusieurs</h2>
      <p class="muted">Chaque joueur lance l'app sur son PC (elle lit son propre client LoL). Le salon partage les équipes, les captures et les morts en direct, et applique les règles de l'hôte.
      Il faut un serveur de salon : l'un de vous lance <code>Lancer_Serveur.bat</code> (ou <code>npm run serveur</code>) et donne son adresse aux autres, ou vous le déployez sur un hébergeur Node.</p>
      <div class="row" style="margin:12px 0"><label class="grow">Adresse du serveur <input id="srv" class="grow" style="width:100%" placeholder="http://192.168.1.20:8787" value="${esc(saved)}"></label></div>
      <div class="row"><button class="primary" data-action="roomCreate">Créer un salon</button><span class="muted">ou</span>
        <input id="roomCode" placeholder="CODE" maxlength="8" style="width:120px;text-transform:uppercase"><button data-action="roomJoin">Rejoindre</button></div>
      <p class="muted" style="margin-top:14px">Règles propres au multijoueur (onglet Règles) : <b>captures exclusives</b> (un champion ne peut appartenir qu'à un seul joueur) et <b>lien d'âme</b> (le n-ième champion de chaque joueur est lié : si l'un meurt, ceux des autres meurent aussi).</p></div>`;
  }
  const me = R.me; const host = R.host === me;
  const players = (R.players || []).map((p) => {
    const v = p.view;
    const alive = v ? v.champions.filter((c) => ['team', 'pc', 'pension', 'kidnapped'].includes(c.status)).length : 0;
    const team = v ? v.champions.filter((c) => c.status === 'team') : [];
    const dead = v ? v.champions.filter((c) => c.status === 'dead' || c.status === 'gone') : [];
    return `<div class="panel player"><div class="row"><span class="dot ${p.online ? 'on' : ''}"></span><b>${esc(p.name)}</b>${p.id === R.host ? '<span class="tag">Hôte</span>' : ''}${p.id === me ? '<span class="tag">Toi</span>' : ''}<span class="grow"></span>
      ${v ? `<span class="muted">${v.status === 'over' ? 'Run terminée' : `${alive} en vie · ${v.counters.counted} parties · ${v.counters.wins}V`}</span>` : '<span class="muted">pas encore de run</span>'}</div>
      ${v?.lastRank ? `<div class="muted">${esc(S.tiers[v.lastRank.tier] || v.lastRank.tier)} ${esc(v.lastRank.division || '')} ${v.lastRank.leaguePoints} LP · ${v.badges.length} badge(s)</div>` : ''}
      ${v?.event ? `<div class="muted">Event : ${esc(v.event.name)}</div>` : ''}
      <div class="mini">${team.map((c) => `<img class="${c.shiny ? 'shiny' : ''}" src="${img(c.key)}" title="${esc(cname(c.key))} niv. ${c.level}${S.run?.rules.multiplayer.soulLink ? ` · lien ${c.link + 1}` : ''}" alt="">`).join('')}</div>
      ${dead.length ? `<div class="mini">${dead.map((c) => `<img class="dead" src="${img(c.key)}" title="${esc(cname(c.key))}" alt="">`).join('')}</div>` : ''}</div>`;
  }).join('');
  const feed = [...(R.feed || [])].reverse().slice(0, 80).map((f) => `<div class="item ${esc(f.type)}"><time>${new Date(f.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time><span><b>${esc(f.name)}</b> ${esc(f.msg)}${f.conflict ? ` <span class="conflict">(déjà possédé par ${esc(f.conflict)})</span>` : ''}</span></div>`).join('');
  return `<div class="panel"><div class="row"><h2 style="margin:0">${esc(R.name || 'Salon')}</h2><span class="code">${esc(R.code)}</span><span class="muted">Donne ce code et l'adresse du serveur (${esc(R.server)}) à tes amis.</span><span class="grow"></span>
    ${host ? '<button class="small" data-action="roomPushRules">Appliquer mes règles au salon</button>' : '<span class="muted">Règles fixées par l\'hôte</span>'}
    <button class="small" data-action="roomLeave">Quitter</button></div></div>
    <div class="players">${players}</div>
    <div class="panel"><h2>Fil du salon</h2><div class="log">${feed || '<div class="muted">Rien pour l\'instant.</div>'}</div></div>`;
}

// ---------- règles ----------
const LABELS = {
  starter: ['Starter', { choices: 'Champions proposés', rerolls: 'Relances autorisées' }],
  queues: ['Files comptées', { allowed: 'Files' }],
  remakeSeconds: 'Durée minimale (s) : en dessous, remake ignoré',
  team: ['Équipe', { size: 'Taille de l\'équipe', pcAccess: 'Accès au PC' }],
  capture: ['Captures', { placementGames: 'Parties de placement (chaque victoire = capture)', lpStep: 'Classée : une capture tous les … LP', winsStep: 'Hors classée : une capture toutes les … victoires', wheelWeighting: 'Pondération de la roue', lostOnDefeat: 'Pas de capture si la partie est perdue' }],
  drops: ['Drops par kill', { enabled: 'Activés', base: 'Chance au 1er kill', perExtraKill: 'Bonus par kill supplémentaire', max: 'Chance maximale', onDefeat: 'Possibles en défaite' }],
  shiny: ['Shiny', { chance: 'Chance de shiny' }],
  death: ['Mort', { onDefeat: 'Défaite = mort du champion joué' }],
  voidGames: ['Parties à vide', { penaltyKillRandom: 'Pénalité : un champion de l\'équipe meurt au hasard' }],
  neglect: ['Négligence', { enabled: 'Activée', warnAfter: 'Mécontent après … parties sans jouer', leaveAfter: 'Part après … parties sans jouer' }],
  obedience: ['Obéissance', { enabled: 'Activée', maxInARow: 'Refuse après … parties d\'affilée' }],
  levels: ['Niveaux et évolutions', { enabled: 'Activés', max: 'Niveau max', xpWin: 'XP par victoire', xpLoss: 'XP par défaite', xpPerKill: 'XP par kill', evolutions: 'Niveaux d\'évolution', maxLevelDropBonus: 'Niveau max : bonus de drop', maxLevelShinyMultiplier: 'Niveau max : multiplicateur shiny' }],
  build: ['Build hérité', { inherit: 'Un champion capturé arrive avec le build de l\'adversaire', forcedFirstGame: '1re partie : objets imposés', bonusXp: 'Bonus d\'XP si respecté' }],
  pension: ['Pension', { enabled: 'Activée', slots: 'Places', levelEvery: '+1 niveau toutes les … parties', eggEvery: 'Œuf toutes les … parties (à deux)' }],
  events: ['Events aléatoires', { enabled: 'Activés', chance: 'Chance après chaque partie', pool: 'Events possibles' }],
  multiplayer: ['Multijoueur', { exclusive: 'Captures exclusives (un champion par salon)', soulLink: 'Lien d\'âme' }],
};
function field(path, val) {
  const id = path.join('.');
  if (id === 'queues.allowed') return Object.entries(QUEUES).map(([q, n]) => `<label class="hint" style="border:0;justify-content:flex-start"><input type="checkbox" data-rule="${id}" data-q="${q}" ${val.includes(Number(q)) ? 'checked' : ''}>${n}</label>`).join('');
  if (id === 'events.pool') return Object.entries(S.events).map(([k, n]) => `<label class="hint" style="border:0;justify-content:flex-start"><input type="checkbox" data-rule="${id}" data-q="${k}" ${val.includes(k) ? 'checked' : ''}>${esc(n)}</label>`).join('');
  if (id === 'team.pcAccess') return `<select data-rule="${id}"><option value="always" ${val === 'always' ? 'selected' : ''}>Toujours</option><option value="event" ${val === 'event' ? 'selected' : ''}>Seulement pendant l'event Centre Pokémon</option></select>`;
  if (id === 'capture.wheelWeighting') return `<select data-rule="${id}"><option value="kills" ${val === 'kills' ? 'selected' : ''}>Selon les kills</option><option value="uniform" ${val === 'uniform' ? 'selected' : ''}>Uniforme</option></select>`;
  if (Array.isArray(val)) return `<input data-rule="${id}" data-array="1" value="${esc(val.join(', '))}">`;
  if (typeof val === 'boolean') return `<input type="checkbox" data-rule="${id}" ${val ? 'checked' : ''}>`;
  if (typeof val === 'number') return `<input type="number" step="any" data-rule="${id}" value="${val}">`;
  return `<input data-rule="${id}" value="${esc(val)}">`;
}
function rulesForm(rules) {
  return Object.entries(rules).map(([k, v]) => {
    const lab = LABELS[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const [title, sub] = lab || [k, {}];
      return `<fieldset><legend>${esc(title)}</legend>${Object.entries(v).map(([k2, v2]) => `<label><span>${esc(sub[k2] || k2)}</span><span class="row">${field([k, k2], v2)}</span></label>`).join('')}</fieldset>`;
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
function rulesView() {
  const R = S.room; const locked = R && R.host !== R.me;
  return `<div class="panel rules"><h2>Règles de la run</h2>
    <p class="muted">Valeurs par défaut tirées des lives de Splinter. ${locked ? 'Tu es dans un salon : c\'est l\'hôte qui fixe les règles.' : 'Modifiables à tout moment ; en salon, l\'hôte les partage avec tout le monde.'}</p>
    <form id="rulesForm">${rulesForm(S.run.rules)}${locked ? '' : '<div class="row"><button class="primary" type="submit">Enregistrer</button><button type="button" data-action="rulesReset">Valeurs par défaut</button></div>'}</form></div>
    <div class="panel"><h2>Run</h2><div class="row"><button data-action="abandon">Abandonner la run</button><span class="muted">Une run abandonnée reste dans l'historique.</span></div></div>`;
}

function manualView() {
  const team = byStatus('team');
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

function newRunView() {
  return `<div class="panel" style="text-align:center;padding:40px">
    <div class="ball" style="width:80px;height:80px;margin:0 auto 18px;border-width:4px"></div>
    <h2 style="font-size:24px">Nouvelle run Nuzlocke</h2>
    <p class="muted">Une vie par champion. Gravis le classement en capturant les champions que tu tues.</p>
    <div class="row" style="justify-content:center;margin-top:16px"><input id="trainer" placeholder="Nom du dresseur" value="${esc(S.trainer || S.lol.summoner?.name?.split('#')[0] || '')}"><button class="primary" data-action="newRun">Commencer</button></div>
    ${S.room ? '<p class="muted">Tu es dans un salon : la run utilisera les règles de l\'hôte.</p>' : ''}</div>`;
}
function starterView() {
  const p = S.run.pending.starter;
  return `<div class="panel" style="text-align:center"><h2 style="font-size:22px">Choisis ton starter</h2><p class="muted">Il sera ton seul champion jusqu'à ta première capture.</p>
    <div class="starters">${p.choices.map((k) => `<div class="card starter" data-action="starter" data-key="${esc(k)}"><img src="${img(k)}" alt=""><div class="name" style="margin-top:10px">${esc(cname(k))}</div><div class="muted">${esc((champs[k]?.tags || []).join(' · '))}</div></div>`).join('')}</div>
    ${p.rerollsLeft > 0 ? `<button style="margin-top:16px" data-action="reroll">Relancer (${p.rerollsLeft})</button>` : ''}</div>`;
}

// ---------- roue ----------
const COLORS = ['#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
function showWheel(cands, result) {
  wheelOpen = true;
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = '<div class="box"><h2>Roue de capture</h2><div class="wheelwrap"><div class="pointer"></div><canvas width="840" height="840"></canvas></div><div class="result"></div><button class="primary hidden" style="margin-top:12px">Continuer</button></div>';
  document.body.append(m);
  const cv = m.querySelector('canvas'); const g = cv.getContext('2d');
  const total = cands.reduce((t, c) => t + c.weight, 0);
  let a0 = 0; const segs = cands.map((c, i) => { const a = (c.weight / total) * Math.PI * 2; const s = { ...c, start: a0, end: a0 + a, color: COLORS[i % COLORS.length] }; a0 += a; return s; });
  const images = Object.fromEntries(cands.map((c) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = img(c.key); return [c.key, im]; }));
  const R = 410;
  function draw(rot) {
    g.clearRect(0, 0, 840, 840);
    g.save(); g.translate(420, 420); g.rotate(rot);
    for (const s of segs) {
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, s.start, s.end); g.closePath(); g.fillStyle = s.color; g.fill(); g.strokeStyle = '#0b1020'; g.lineWidth = 4; g.stroke();
      const mid = (s.start + s.end) / 2; const im = images[s.key];
      g.save(); g.rotate(mid); g.translate(R * 0.66, 0); g.rotate(Math.PI / 2);
      const sz = Math.min(110, 40 + (s.end - s.start) * 140);
      if (im.complete && im.naturalWidth) g.drawImage(im, -sz / 2, -sz / 2, sz, sz);
      g.fillStyle = '#fff'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText(`${cname(s.key)} ×${s.weight}`, 0, sz / 2 + 30);
      g.restore();
    }
    g.restore();
    g.beginPath(); g.arc(420, 420, 46, 0, Math.PI * 2); g.fillStyle = '#f4f4f4'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#111'; g.stroke();
  }
  const target = segs.find((s) => s.key === result);
  const landing = target.start + (target.end - target.start) * (0.2 + Math.random() * 0.6);
  const final = -Math.PI / 2 - landing + Math.PI * 2 * 7; // le pointeur est en haut
  const t0 = performance.now(); const dur = 5200;
  (function frame(t) {
    const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 4);
    draw(final * e);
    if (k < 1) requestAnimationFrame(frame);
    else {
      m.querySelector('.result').textContent = `${cname(result)} est capturé !`;
      const btn = m.querySelector('button'); btn.classList.remove('hidden');
      btn.addEventListener('click', () => { m.remove(); wheelOpen = false; catchAnim(result, S.run?.champions?.[result]?.shiny, 'wheel'); });
    }
  })(t0);
}

function catchAnim(key, shiny, source) {
  const d = document.createElement('div');
  d.className = 'catch';
  d.innerHTML = `<div><div class="ball bigball" style="margin:0 auto"></div><div class="txt">${shiny ? '✨ ' : ''}${esc(cname(key))} capturé !<div class="muted" style="font-size:16px">${esc(SOURCES[source] || '')}${shiny ? ' · Shiny' : ''}</div></div></div>`;
  document.body.append(d);
  setTimeout(() => d.remove(), 2900);
  toast(`${cname(key)} capturé${shiny ? ' ✨' : ''}`, key, 'capture', SOURCES[source]);
}

function toast(title, key, kind = '', sub = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = `${key ? `<img src="${img(key)}" alt="">` : ''}<div><b>${esc(title)}</b>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div>`;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 6000);
}

// ---------- interactions ----------
document.addEventListener('click', async (ev) => {
  const tb = ev.target.closest('#tabs button');
  if (tb) { tab = tb.dataset.tab; location.hash = tab; render(); return; }
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action; const key = el.dataset.key;
  try {
    if (a === 'newRun') await api('/api/run/new', { trainer: $('#trainer').value });
    else if (a === 'newRunPrompt') { if (confirm('Lancer une nouvelle run ?')) await api('/api/run/new', {}); }
    else if (a === 'starter') await api('/api/run/starter', { key });
    else if (a === 'reroll') await api('/api/run/reroll');
    else if (a === 'wheel') { if (!wheelOpen) await api('/api/run/wheel'); }
    else if (a === 'move') await api('/api/run/move', { key, to: el.dataset.to });
    else if (a === 'closePc') await api('/api/run/close-pc');
    else if (a === 'nick') { const v = prompt(`Surnom pour ${cname(key)} :`, S.run.champions[key].nickname || ''); if (v != null) await api('/api/run/text', { key, field: 'nickname', value: v }); }
    else if (a === 'epitaph') { const v = prompt(`Épitaphe pour ${cname(key)} :`, S.run.champions[key].epitaph || ''); if (v != null) await api('/api/run/text', { key, field: 'epitaph', value: v }); }
    else if (a === 'demo') await api('/api/demo/game', el.dataset.win != null ? { win: el.dataset.win === '1' } : {});
    else if (a === 'skipGame') await api('/api/game/skip');
    else if (a === 'abandon') { if (confirm('Abandonner la run en cours ?')) await api('/api/run/abandon'); }
    else if (a === 'rulesReset') { if (confirm('Remettre toutes les règles par défaut ?')) await api('/api/run/rules', { rules: S.defaults }); }
    else if (a === 'roomCreate' || a === 'roomJoin') {
      const server = $('#srv').value.trim(); localStorage.setItem('nuzlol-server', server);
      if (a === 'roomCreate') await api('/api/room/create', { server }); else await api('/api/room/join', { server, code: $('#roomCode').value });
    } else if (a === 'roomLeave') { if (confirm('Quitter le salon ?')) await api('/api/room/leave'); }
    else if (a === 'roomPushRules') { await api('/api/run/rules', { rules: S.run.rules }); toast('Règles partagées avec le salon'); }
  } catch { /* déjà signalé */ }
});

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  try {
    if (f.id === 'killsForm') {
      const kills = {}; new FormData(f).forEach((v, k) => { if (Number(v) > 0) kills[k] = Number(v); });
      await api('/api/game/kills', { kills });
    } else if (f.id === 'rulesForm') { await api('/api/run/rules', { rules: readRules(f) }); toast('Règles enregistrées'); }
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

boot();
window.addEventListener('hashchange', () => { tab = location.hash.slice(1) || 'team'; render(); });
