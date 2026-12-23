// App locale du NuzLoL : interface web sur http://localhost:3456, branchée sur le client LoL
// et, en option, sur un serveur de salon pour jouer à plusieurs.

import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import * as E from '../engine/engine.js';
import { fromLadder, ladder as fromRank, DEFAULT_RULES, EVENTS, TIER_FR, ITEMS, LEVEL_REWARDS, PRESETS, TRAINER_REWARDS, CASU_STEPS, CLASS_BEATS, CLASS_FR, LEGENDARIES, seasonAt } from '../engine/rules.js';
import { checkAchievements, ACH, publicAchievements } from '../engine/achievements.js';
import { checkAndInstall, currentVersion, updateConfig, RESTART_CODE } from './updater.js';
import { loadData } from '../data/champions.js';
import { Watcher } from '../lol/watcher.js';
import { findBuild, hasBuild, importItemSets, importRunes, itemSets, nameRunes } from '../lol/loadout.js';
import { startOverlay } from './overlay.js';
import { fitsRole } from '../data/roles.js';
import { RoomClient } from '../sync/client.js';
import { hostRoom, invites, parseInvite } from '../sync/host.js';
import { cleanView } from '../sync/view.js';
import { readSave, writeSave } from './save.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const DEMO = args.includes('--demo');
const PORT = Number(process.env.PORT) || 3456;
const dataDir = process.env.NUZLOL_DATA || path.join(root, 'data');
// deux sauvegardes : la normale et une sauvegarde admin pour tester sans toucher la vraie run
const profileFile = path.join(dataDir, DEMO ? 'demo-profile.json' : 'profile.json');
let profile = 'normal';
try { profile = JSON.parse(await readFile(profileFile, 'utf8')).profile === 'admin' ? 'admin' : 'normal'; } catch { /* normale par défaut */ }
const fileFor = (p) => path.join(dataDir, DEMO ? (p === 'admin' ? 'demo-admin.json' : 'demo-state.json') : (p === 'admin' ? 'nuzlocke-admin.json' : 'nuzlocke-state.json'));
let stateFile = fileFor(profile);

// ---------- persistance ----------
const EMPTY = () => ({ run: null, room: null, trainer: '', history: [], dex: {}, trophies: {}, settings: { discord: '' } });
let store = EMPTY();
let saveNotice = null; // sauvegarde abîmée : ce que l'interface doit dire au joueur
async function readStore(file) {
  const { data, notice } = await readSave(file);
  if (notice) { saveNotice = notice; console.error(notice); }
  return { ...EMPTY(), ...data };
}
let saving = Promise.resolve();
function saveStore() {
  // le fichier et son contenu sont fixés tout de suite : changer de sauvegarde ne peut pas écrire l'une dans l'autre
  const file = stateFile, data = JSON.stringify(store);
  saving = saving.then(() => writeSave(file, data)).catch((e) => console.error('Sauvegarde impossible :', e.message));
  return saving;
}

try { store = await readStore(stateFile); } catch (e) {
  // fichier bloqué par un autre programme : continuer écraserait la run avec une sauvegarde vide
  console.error(`Impossible de lire ta sauvegarde (${e.message}). Ferme le programme qui l'utilise, puis relance NuzLoL. Rien n'a été modifié.`);
  process.exit(1);
}
store.run = E.normalize(store.run);
const catalog = await loadData(dataDir);
const ctx = () => ({ champions: catalog.champions, names: catalog.names, excluded: room.othersChampions(), roomPlayers: store.room && room.online ? room.room?.players?.filter((p) => p.view?.status === 'active').length || 0 : 0 });
const name = (k) => catalog.names[k] || k;

// ---------- sauvegarde admin ----------
// Copie de la vraie sauvegarde (run, Pokédex, succès) pour tester sans conséquence : ni salon, ni Discord.
function adminCopy(real) {
  const { run, trainer, history, dex, dexResetAt, trophies, settings } = structuredClone(real);
  return { ...EMPTY(), run, trainer, history, dex, dexResetAt, trophies, settings: { ...settings, discord: '' } };
}
async function switchProfile(to) {
  if (to === profile) return;
  await saveStore();
  let next = await readStore(fileFor(to));
  // première visite (ou aucune run de test) : on part d'une copie de la vraie run
  if (to === 'admin' && !next.run) next = adminCopy(store);
  if (to === 'admin') next.settings = { ...store.settings, discord: '' }; else next.settings ||= store.settings;
  room.disconnect();
  forgetPending();
  profile = to; stateFile = fileFor(to);
  store = next; store.run = E.normalize(store.run);
  await writeFile(profileFile, JSON.stringify({ profile }));
  if (store.room) await reconnect();
  await saveStore(); push(); scheduleItemSets();
}
// rien de ce qui était en attente sur une sauvegarde ne doit tomber sur l'autre
function forgetPending() {
  lastUndo = null; trades = { incoming: [], outgoing: [] };
  clearTimeout(spinTimer); spinTimer = null;
  if (lol.fake) Object.assign(lol, { fake: false, liveKills: null, liveTakedowns: null, liveEnemies: null, phase: null, pick: null });
  lol.pickWarning = null;
}
// Les triches ne sont acceptées que sur la sauvegarde admin (ou en mode démo).
const cheats = () => profile === 'admin' || DEMO;
function cheat() {
  if (profile !== 'admin' && !DEMO) throw new E.RuleError('Les triches ne marchent que sur la sauvegarde admin : ta vraie run et ton Pokédex sont protégés.');
}

// ---------- état en direct ----------
const lol = { connected: false, phase: null, summoner: null, pick: null, pickWarning: null, liveKills: null, liveTakedowns: null, liveEnemies: null, demo: DEMO, fake: false, windowMode: DEMO ? 0 : null, overlay: false, overlayStatus: null };
const tracking = () => store.settings?.tracking !== false;
const overlayClients = new Set();
async function refreshWindowMode() { if (DEMO || !watcher) return; const m = await watcher.windowMode().catch(() => null); if (m !== lol.windowMode) { lol.windowMode = m; push(); } }
const update = { status: 'unknown', version: await currentVersion(root), latest: null, error: null, hasToken: false, repo: null };
let trades = { incoming: [], outgoing: [] };
// Parties dont les kills sont à saisir, gardées dans la sauvegarde : ni un redémarrage ni une autre partie ne les efface.
const nextPending = () => store.pendingGames?.[0] || null;
const dropPending = () => { store.pendingGames = (store.pendingGames || []).slice(1); };
const room = new RoomClient();
const uiClients = new Set();
const roomsFile = path.join(dataDir, 'rooms.json');

function snapshot() {
  const run = store.run;
  return {
    run: run && { ...run, before: undefined }, // l'instantané du Sablier est lourd et inutile à l'interface
    canRewind: !!run?.before,
    itemsLocked: itemsLocked(),
    ascendedLevels: E.ASCENDED_LEVELS,
    locks: run ? Object.fromEntries(Object.keys(run.champions).map((k) => [k, E.worldLock(run, k)]).filter(([, why]) => why)) : {}, // champions impossibles à déplacer, et pourquoi
    trainer: store.trainer,
    history: store.history.slice(-20),
    untracked: store.untracked || [],
    lol: { ...lol, pickHint: lol.pick && store.run ? E.worldHint(store.run, lol.pick, ctx()) : null },
    worlds: E.WORLDS,
    odds: run ? E.worldOdds(run, run.rules.seasons.enabled ? seasonAt(Date.now()) : null, ctx()) : null, // chances d'un World Event après la prochaine partie
    world: store.run ? E.worldView(store.run, ctx()) : null, // ce que le panneau du World Event affiche
    pendingGame: nextPending(),
    saveNotice,
    playable: run?.status === 'active' ? E.playable(run, ctx()) : [],
    me: run && run.status !== 'starter' ? cleanView(myView()) : null, // mon profil, tel que les amis le voient
    room: store.room ? { ...room.room, invites: invites(store.room), me: store.room.playerId, server: store.room.server, code: store.room.code, online: room.online, hosted: !!store.room.hosted } : null,
    catalog: { version: catalog.version },
    defaults: DEFAULT_RULES,
    events: Object.fromEntries(Object.entries(EVENTS).map(([k, v]) => [k, v.name])),
    items: ITEMS,
    rewards: LEVEL_REWARDS,
    update,
    tiers: TIER_FR,
    xpTable: Array.from({ length: 15 }, (_, i) => E.xpToNext(i + 1)),
    achievements: publicAchievements(),
    trades,
    season: seasonAt(Date.now()),
    trainerRewards: TRAINER_REWARDS,
    casuSteps: CASU_STEPS.map((st) => ({ ...st, progress: store.run ? E.casuGoal(store.run, st.goal) : 0 })),
    classBeats: CLASS_BEATS,
    classFr: CLASS_FR,
    legendaries: LEGENDARIES,
    trainerLevel: store.run ? E.trainerLevel(store.run) : 0,
    trophies: store.trophies,
    profile,
    cheats: cheats(),
    dex: store.dex,
    dexResetAt: store.dexResetAt || 0,
    presets: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, { name: v.name, text: v.text }])),
    tracking: tracking(),
    settings: { runes: imports('runes'), build: imports('build'), discord: store.settings?.discord ? store.settings.discord.replace(/\/[\w-]+$/, '/••••') : '' },
  };
}
let pushTimer = null;
function push() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    const msg = `event: state\ndata: ${JSON.stringify(snapshot())}\n\n`;
    for (const res of uiClients) res.write(msg);
  }, 50);
}
function pushFx(effects) {
  if (!effects.length) return;
  const msg = `event: fx\ndata: ${JSON.stringify(effects)}\n\n`;
  for (const res of uiClients) res.write(msg);
}

// Applique une action du moteur, sauvegarde, diffuse.
async function apply(fn) {
  if (!store.run) throw new E.RuleError('Lance d\'abord une run.');
  lastUndo = null; // annuler après coup effacerait aussi ce changement (une partie, une mort…)
  const { state, effects } = fn(store.run);
  store.run = state;
  const now = Date.now();
  // progression de dresseur
  for (const e of E.trainerProgress(state, now)) effects.push(e);
  for (const e of E.casuProgress(state, now)) effects.push(e);
  // succès
  for (const id of E.hasFallen(state) ? [] : checkAchievements(state, now)) { // pas avant la roue : un succès trahirait la mort qu'elle retarde
    const a = ACH[id];
    const first = !store.trophies[id];
    store.trophies[id] ||= now;
    state.log.push({ t: now, type: 'achievement', msg: `Succès débloqué : ${a.name} (${a.text})` });
    effects.push({ type: 'achievement', id, name: a.name, icon: a.icon, text: a.text, rarity: a.rarity, first });
  }
  updateDex(state, effects);
  notifyDiscord(effects, state);
  if (state.status === 'over' && !store.history.some((h) => h.createdAt === state.createdAt)) {
    store.history.push({ createdAt: state.createdAt, endedAt: Date.now(), games: state.counters.counted, wins: state.counters.wins, captures: Object.keys(state.champions).length, bestTier: state.bestTier });
  }
  pushFx(effects); // avant tout envoi d'état : l'interface doit savoir qu'une roue va tourner
  await saveStore();
  push();
  shareEffects(effects);
  publishView();
  scheduleAutoSpin();
  scheduleItemSets();
  return effects;
}

let spinTimer = null;
function scheduleAutoSpin() {
  const s = store.run;
  if (spinTimer || !s || s.status !== 'active' || !s.pending.wheels.length || !s.rules.auto.spinWheel || s.bag.honorBall > 0) return;
  spinTimer = setTimeout(async () => {
    spinTimer = null;
    try { await apply((st) => E.spinWheel(st, { ctx: ctx() })); } catch (e) { if (!(e instanceof E.RuleError)) console.error(e); }
  }, Math.max(0, s.rules.auto.spinDelay) * 1000);
}

// ---------- multijoueur ----------
const playerName = () => store.run?.trainer || store.trainer || lol.summoner?.name?.split('#')[0] || 'Dresseur';
function myView() {
  const v = E.publicView(store.run);
  v.achievements = Object.keys(store.run.achievements || {}).filter((id) => ACH[id]).length;
  v.hardcore = !!store.run.rules.hardcore;
  v.puuid = lol.summoner?.puuid || null;
  v.runNo = store.history.length + (store.history.some((h) => h.createdAt === store.run.createdAt) ? 0 : 1); // une run finie est déjà dans l'historique
  return v;
}
function publishView() { if (store.room && store.run) room.publish(myView()); }

// ---------- Pokédex (toutes runs confondues) ----------
function dexEntry(key) { return (store.dex[key] ||= { runs: [], deaths: 0, seen: 0, shiny: false, maxLevel: 0, first: Date.now() }); }
function updateDex(s, effects) {
  const since = store.dexResetAt || 0; // Pokédex remis à zéro : on ignore les champions attrapés avant
  for (const c of Object.values(s.champions)) {
    if ((c.caughtAt || 0) < since) continue;
    const d = dexEntry(c.key);
    if (!d.runs.includes(s.createdAt)) d.runs.push(s.createdAt);
    if (c.shiny) d.shiny = true;
    if (c.level > d.maxLevel) d.maxLevel = c.level;
  }
  for (const e of effects) if (e.type === 'death' && e.key && (s.champions[e.key]?.caughtAt || 0) >= since) dexEntry(e.key).deaths++;
}
function dexSeen(game) {
  const keys = new Set([...(game.enemies || []), ...Object.keys(game.builds || {}), ...Object.keys(game.kills || {})]);
  for (const k of keys) if (catalog.names[k]) dexEntry(k).seen++;
}

// ---------- Discord (webhook local, jamais partagé au salon) ----------
const DISCORD_RE = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;
async function discordSend(content) {
  const url = store.settings?.discord;
  if (!url || !DISCORD_RE.test(url)) return false;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'NuzLoL', content: content.slice(0, 1900) }) });
    return r.ok;
  } catch { return false; }
}
function notifyDiscord(effects, s) {
  if (!store.settings?.discord || DEMO) return;
  const who = s.trainer || 'Dresseur';
  const lines = [];
  for (const e of effects) {
    if (e.type === 'capture') lines.push(`🔴 **${who}** capture **${name(e.key)}**${e.shiny ? ' ✨ (shiny !)' : ''}`);
    else if (e.type === 'death') lines.push(`🪦 **${who}** perd **${name(e.key)}** (${e.reason})`);
    else if (e.type === 'revive') lines.push(`💫 **${who}** ramène **${name(e.key)}** à la vie (${e.how})`);
    else if (e.type === 'world' && e.step === 'end') lines.push(`${E.WORLDS[e.world].icon} **${who}** : ${e.title}. ${e.text}`);
    else if (e.type === 'evolution') lines.push(`🌟 **${name(e.key)}** évolue chez **${who}** !`);
    else if (e.type === 'badge') lines.push(`🏅 **${who}** obtient le badge **${TIER_FR[e.tier] || e.tier}**`);
    else if (e.type === 'achievement') lines.push(`${e.icon} **${who}** débloque le succès **${e.name}**`);
    else if (e.type === 'runOver') lines.push(`💀 La run de **${who}** est terminée.`);
  }
  if (lines.length) discordSend(lines.join('\n'));
}
const MIST_FEED = {
  arrive: () => 'est recouvert par la Brume noire',
  viego: (e) => `affronte le World Boss Viego (jauge de brume : ${e.gauge})`,
  end: (e) => (e.gauge ? `voit Viego repartir avec ${e.kidnapped.length} champion${e.kidnapped.length > 1 ? 's' : ''}` : 'repousse Viego sans perdre personne'),
};
const WORLD_FEED = { arrive: (w) => `voit arriver ${w.boss} : ${w.name}`, end: (w, e) => `en a fini avec ${w.boss}${e.perfect ? ', sans une faute' : ''}` };
function shareEffects(effects) {
  if (!store.room) return;
  for (const e of effects) {
    let msg = null;
    if (e.share) room.event({ type: 'world', msg: e.share.op === 'start' ? 'appelle tout le salon : Noxus attaque !' : `gagne avec ${name(e.share.key)} et peut libérer un prisonnier`, data: e.share });
    if (e.type === 'capture') msg = `capture ${name(e.key)}${e.shiny ? ' ✨ shiny' : ''} (${{ starter: 'starter', drop: 'drop', wheel: 'roue', egg: 'œuf', blade: 'Lame du roi déchu', mist: 'Brume noire', world: 'World Event', market: 'Le Marché', list: 'Carnet du noyé' }[e.source] || e.source})`;
    else if (e.type === 'death') msg = `perd ${name(e.key)} (${e.reason})`;
    else if (e.type === 'evolution') msg = `fait évoluer ${name(e.key)} (stade ${e.stage})`;
    else if (e.type === 'badge') msg = `obtient le badge ${TIER_FR[e.tier] || e.tier}`;
    else if (e.type === 'event') msg = `subit l'event ${e.event.name} : ${e.event.text}`;
    else if (e.type === 'mist' && MIST_FEED[e.step]) msg = MIST_FEED[e.step](e);
    else if (e.type === 'world' && WORLD_FEED[e.step] && !e.share) msg = WORLD_FEED[e.step](E.WORLDS[e.world], e);
    else if (e.type === 'revive') msg = `ramène ${name(e.key)} à la vie (${e.how})`;
    else if (e.type === 'gone') msg = `voit partir ${name(e.key)}`;
    else if (e.type === 'runOver') msg = 'n\'a plus de champion : run terminée';
    if (msg) room.event({ type: e.type, msg, data: { key: e.key, link: e.link, linked: !!e.linked } });
  }
}
const levelOf = (x) => Math.max(1, Math.min(15, Math.floor(Number(x.level)) || 1));
room.on('feed', (item) => onFeed(item).catch((e) => console.error(e)));
async function onFeed(item) {
  if (!store.run || !store.room || item.player === store.room.playerId) return;
  const me = store.room.playerId; const d = item.data || {};
  const known = (k) => typeof k === 'string' && !!catalog.names[k]; // ce qu'envoie un ami n'est jamais cru sur parole
  if (item.type === 'tradeOffer' && d.to === me) {
    if (!known(d.give?.key) || !known(d.want) || trades.incoming.length >= 20) return;
    d.give = { key: d.give.key, level: levelOf(d.give), shiny: !!d.give.shiny };
    trades.incoming.push({ ...d, from: item.player, fromName: item.name }); pushFx([{ type: 'tradeOffer', from: item.name, give: d.give, want: d.want }]); push(); return; }
  if (item.type === 'tradeRefuse' && d.to === me) { trades.outgoing = trades.outgoing.filter((x) => x.id !== d.id); pushFx([{ type: 'tradeRefused', from: item.name }]); push(); return; }
  if (item.type === 'tradeAccept' && d.to === me) {
    const o = trades.outgoing.find((x) => x.id === d.id);
    trades.outgoing = trades.outgoing.filter((x) => x.id !== d.id);
    if (o && known(d.give?.key)) { d.give = { key: d.give.key, level: levelOf(d.give), shiny: !!d.give.shiny }; try { await apply((s) => E.tradeSwap(s, o.give.key, d.give, { from: item.name, ctx: ctx() })); } catch (e) { console.log('Échange impossible :', e.message); } }
    return;
  }
  // Conquête de Noxus : un ami lance l'attaque, ou sa victoire libère un prisonnier
  if (item.type === 'world') {
    const r = E.worldShare(store.run, d, { from: item.name, ctx: ctx(), live: profile !== 'admin' });
    if (r) await apply(() => r);
    return;
  }
  if (item.type === 'lend' && d.to === me && known(d.key)) {
    const r = E.receiveLoan(store.run, { key: d.key, from: item.name }, { ctx: ctx() });
    if (r) await apply(() => r);
    return;
  }
  if (item.type === 'death' && item.data && Number.isInteger(item.data.link) && !item.data.linked && store.run.rules.multiplayer.soulLink) {
    await apply((s) => E.linkedDeath(s, item.data.link, item.name, { ctx: ctx() }));
  }
}
// L'hôte fixe les règles : à l'arrivée dans le salon comme à chaque changement
async function hostRules(rules) {
  if (!rules || !store.run || !store.room || room.room?.host === store.room.playerId) return;
  if (JSON.stringify(E.updateRules(store.run, rules).state.rules) !== JSON.stringify(store.run.rules)) await apply((s) => E.updateRules(s, rules));
}
room.on('rules', (rules) => hostRules(rules).catch((e) => console.error(e)));
room.on('room', (r) => hostRules(r?.rules).then(publishView).catch((e) => console.error(e)));
// un salon ouvert sur ce PC redémarre avec l'app
async function reconnect() {
  const conf = store.room;
  if (conf.hosted) await hostRoom(roomsFile).catch((e) => console.error('Salon :', e.message));
  if (store.room === conf) room.connect(conf);
}
// la Conquête se termine quand tous les joueurs ont fini, ou après 48 h
let settling = false;
async function checkConquest() {
  if (settling || !store.run || store.run.world?.type !== 'conquest') return;
  const views = (store.room && room.room?.players || []).filter((p) => p.id !== store.room.playerId).map((p) => p.view);
  if (store.room && !room.room) return; // pas encore connecté : on ne connaît pas l'état des autres
  const r = E.worldRoom(store.run, views, { ctx: ctx() });
  if (!r) return;
  settling = true;
  try { await apply(() => r); } finally { settling = false; }
}
room.on('player', () => checkConquest().catch((e) => console.error(e)));
setInterval(() => checkConquest().catch((e) => console.error(e)), 60 * 1000).unref();
room.on('change', push);
room.on('online', push);
room.on('fatal', (msg) => { console.log('Salon :', msg); store.room = null; room.disconnect(); saveStore(); push(); });
if (store.room) reconnect();

// ---------- import dans LoL : runes et ensembles d'objets ----------
function imports(what) { return store.settings?.[what === 'runes' ? 'importRunes' : 'importBuild'] !== false; } // activés par défaut
const champOf = (key) => catalog.champions.find((c) => c.key === key);
function nameItems(b) {
  b.items = (b.items || []).map((i) => ({ ...i, name: catalog.items[i.id]?.name || `Objet ${i.id}`, legendary: catalog.items[i.id] ? catalog.items[i.id].legendary : i.id >= 3000 }));
  return b;
}
const IN_GAME = ['GameStart', 'InProgress', 'Reconnect'];
// Pas d'objet pendant une partie, ni sur l'écran de fin tant que son résultat n'est pas compté :
// sinon on pourrait sauver un champion en voyant la défaite arriver.
let awaiting = false;
const itemsLocked = () => IN_GAME.includes(lol.phase) || (awaiting && ['PreEndOfGame', 'WaitingForStats', 'EndOfGame'].includes(lol.phase));
function needItems() { if (itemsLocked()) throw new E.RuleError('Pas d\'objet pendant une partie : attends qu\'elle soit finie.'); }
let setsTimer = null; let setsSent = null;
function scheduleItemSets() { if (!DEMO && !setsTimer) setsTimer = setTimeout(() => { setsTimer = null; syncItemSets().catch((e) => console.log('Import des builds :', e.message)); }, 1500); }
// Un ensemble par champion de l'équipe : la boutique affiche celui du champion joué, même en Partie rapide (sans sélection).
async function syncItemSets(force = false) {
  const lcu = watcher?.lcu;
  if (!lcu || (!force && (!tracking() || IN_GAME.includes(lol.phase)))) return;
  const r = store.run?.rules.build;
  const list = imports('build') && store.run?.status === 'active' ? E.team(store.run).filter(hasBuild) : [];
  const sets = itemSets(list.map((c) => ({ championId: champOf(c.key)?.id, name: name(c.key), build: c.build, forced: c.buildFirstGameDone ? 0 : r.forcedFirstGame, bonusXp: r.bonusXp })).filter((x) => x.championId), catalog.items);
  const sig = JSON.stringify(sets);
  if (!force && sig === setsSent) return;
  await importItemSets(lcu, sets);
  setsSent = sig;
}
async function sendRunes(key, position = '') {
  const lcu = watcher?.lcu; const c = store.run?.champions[key];
  if (!lcu) throw new Error('client LoL introuvable');
  await importRunes(lcu, { championId: champOf(key).id, name: name(key), runes: c.build.runes, position });
}
// Champion verrouillé : ses runes partent dans le client, une seule fois pour ne pas écraser ce que le joueur change ensuite.
async function onLock({ champion, queueId, position }) {
  const run = store.run; const c = run?.champions[champion];
  const custom = queueId != null && (queueId <= 0 || queueId === 3140); // partie personnalisée et outil d'entraînement
  if (!tracking() || run?.status !== 'active' || c?.status !== 'team' || !hasBuild(c)) return;
  if (queueId != null && !custom && !run.rules.queues.allowed.includes(queueId)) return;
  if (!imports('runes') || !c.build.runes) return;
  try {
    await sendRunes(champion, position);
    pushFx([{ type: 'loadout', key: champion, ok: true }]);
  } catch (e) { pushFx([{ type: 'loadout', key: champion, ok: false, text: e.message }]); }
}
// Capsule Technique : le build d'un joueur croisé récemment, sinon celui que Riot conseille.
async function discoverBuild(key) {
  const champ = champOf(key);
  if (DEMO) return nameItems({ items: Object.entries(catalog.items).filter(([, i]) => i.legendary).map(([id]) => ({ id: Number(id) })).sort(() => Math.random() - 0.5).slice(0, 5), runes: { keystone: 'Conquérant', keystoneId: 8010, primary: 'Précision', secondary: 'Volonté', primaryId: 8000, subId: 8400 }, from: 'Démo' });
  const lcu = watcher?.lcu || null;
  const b = await findBuild(lcu, champ, { champions: catalog.champions, items: catalog.items });
  if (!b) throw new E.RuleError(lcu ? `Aucun build trouvé pour ${champ.name} pour l'instant. Garde ta Capsule et réessaie après quelques parties.` : 'Ouvre le client LoL pour chercher un build, puis réessaie.');
  b.runes = await nameRunes(lcu, b.runes);
  return nameItems(b);
}

// ---------- connexion à LoL ----------
async function onGame(game) {
  if (!store.run || store.run.status !== 'active') return;
  if (game.gameId != null && store.run.processed.includes(String(game.gameId))) return; // déjà traitée ou ignorée
  // Enrichit les builds hérités avec les noms d'objets
  for (const b of Object.values(game.builds || {})) nameItems(b);
  if (game.kills == null) {
    // Données live absentes (app lancée en cours de partie) : on demande les kills.
    const list = store.pendingGames || [];
    if (!list.some((g) => String(g.gameId) === String(game.gameId))) { store.pendingGames = [...list, game].slice(-10); await saveStore(); }
    push();
    return;
  }
  await processGame(game);
}
async function processGame(game) {
  dexSeen(game);
  try {
    await apply((s) => E.processGame(s, game, { ctx: ctx() }));
  } catch (e) {
    if (!(e instanceof E.RuleError)) throw e;
    console.log('Partie ignorée :', e.message);
  }
}

// Les adversaires sont connus : un World Event peut désigner une cible (la Liste de Pyke).
let announcing = false;
async function announceEnemies() {
  if (announcing || !store.run || !lol.liveEnemies?.length) return;
  const r = E.worldLive(store.run, { enemies: lol.liveEnemies }, { ctx: ctx() });
  if (!r) return;
  announcing = true;
  try { await apply(() => r); } finally { announcing = false; }
}

// Chaque kill tire sa capture tout de suite : l'overlay l'annonce au moment où elle arrive.
async function rollKills(game) {
  const r = store.run && E.liveKills(store.run, game, { ctx: ctx() });
  if (!r) return;
  store.run = r.state;
  pushFx(r.effects);
  await saveStore(); push();
}

// ---------- rang en direct ----------
// La file suivie est celle de la dernière classée jouée (Solo/Duo par défaut, Flex si le joueur n'est classé que là).
// La sauvegarde admin garde le rang qu'on lui donne dans la console.
async function syncRank(ranks) {
  if (!store.run || profile === 'admin') return;
  const rank = [store.run.rankQueue, 420, 440].map((q) => ranks[q]).find((r) => r && fromRank(r) != null);
  const r = rank && E.syncRank(store.run, rank, { waiting: !!nextPending() });
  if (r) await apply(() => r);
}
// Partie jouée avec le suivi en pause : la run n'en sait rien, seul le résumé de fin de session la montre.
async function untracked(g) {
  console.log('Partie hors run : suivi en pause.');
  const rules = store.run?.rules;
  if (!rules || profile === 'admin' || (g.duration != null && g.duration < rules.remakeSeconds) || (g.queueId != null && !rules.queues.allowed.includes(g.queueId))) return;
  store.untracked = [...(store.untracked || []), { at: Date.now(), champion: g.champion, win: g.win, kda: g.kda }].slice(-40);
  if (g.rankAfter) await syncRank({ [g.queueId]: g.rankAfter });
  await saveStore(); push();
}

// ---------- rivaux amis ----------
let watcher = null;
// Roue joker : en sélection, si tous les champions jouables de l'équipe sont bannis ou déjà pris,
// on tire un champion du bon poste que le joueur pourra jouer pour cette partie.
async function onSelect(sel) {
  const run = store.run;
  if (!tracking() || !run || run.status !== 'active' || sel.locked) return;
  if (run.joker && !run.joker.lent && run.joker.selId !== sel.selId) await apply((s) => ({ state: { ...s, joker: null }, effects: [] })); // sélection précédente esquivée
  const world = E.worldSelect(run, sel, { ctx: ctx(), selId: sel.selId });
  if (world) { await apply(() => world); if (lol.pick) lol.pickWarning = E.checkPick(store.run, lol.pick, ctx()); }
  if (store.run.joker && (store.run.joker.lent || store.run.joker.selId === sel.selId)) return;
  const must = E.mistChampionFor(store.run); // Viego impose un champion : les autres ne comptent pas
  const usable = E.playable(store.run, ctx()).filter((k) => !must || must.includes(k));
  if (!usable.length) return;
  const blocked = new Set([...sel.bans, ...sel.taken]);
  if (!usable.every((k) => blocked.has(k))) return;
  const others = new Set(run.rules.multiplayer?.exclusive ? room.othersChampions() : []);
  const pool = catalog.champions.filter((c) => fitsRole(c, sel.position) && !blocked.has(c.key) && !run.champions[c.key] && !others.has(c.key)).map((c) => c.key);
  await apply((s) => E.spinJoker(s, { pool, position: sel.position, selId: sel.selId, ctx: ctx() }));
  if (lol.pick) { lol.pickWarning = E.checkPick(store.run, lol.pick, ctx()); push(); }
}
function runOverlay() {
  startOverlay({ root, port: PORT, onStatus: (st, err) => { lol.overlayStatus = st; lol.overlayError = err || null; push(); } });
}
const DEMO_FRIENDS = ['Splintou#EUW', 'Kaïros#0001', 'MiraLaFolle#EUW', 'Sven le Jungler#FR1', 'Nova#2024', 'LysaMid#EUW', 'Ryo#KR1', 'BaguetteTop#FR1']
  .map((name, i) => ({ puuid: 'demo-' + i, name, icon: 4000 + i, online: i % 3 !== 0, ladder: 300 + i * 290 }));
const demoRank = (f) => { f.ladder = Math.max(0, f.ladder + Math.round(Math.random() * 60 - 25)); return fromLadder(f.ladder); };
async function refreshFriendRanks() {
  const ids = (store.run?.friendRivals || []).map((f) => f.puuid); if (!ids.length) return;
  const ranks = DEMO ? Object.fromEntries(DEMO_FRIENDS.filter((f) => ids.includes(f.puuid)).map((f) => [f.puuid, demoRank(f)])) : await watcher?.friendRanks(ids);
  if (ranks && Object.keys(ranks).length) await apply((s) => E.updateFriendRanks(s, ranks));
}
setInterval(() => refreshFriendRanks().catch(() => null), 10 * 60 * 1000);

if (!DEMO) {
  watcher = new Watcher({ idToKey: catalog.idToKey });
  watcher.on('connected', () => { setsSent = null; scheduleItemSets(); });
  watcher.on('lock', (l) => onLock(l).catch((e) => console.error(e)));
  watcher.on('connected', () => setTimeout(() => refreshFriendRanks().catch(() => null), 3000));
  watcher.on('status', (st) => {
    const known = lol.summoner?.puuid;
    Object.assign(lol, { connected: st.connected, phase: st.phase, summoner: st.summoner });
    if (IN_GAME.includes(st.phase)) awaiting = true;
    if (!st.connected) { lol.rankRead = false; lol.pick = lol.pickWarning = null; lol.windowMode = null; } else if (lol.windowMode == null || st.phase === 'Lobby' || st.phase === 'ChampSelect') refreshWindowMode();
    if (st.connected) scheduleItemSets();
    const lv = st.summoner?.level;
    if (lv && store.run && store.run.account?.level !== lv) apply((s) => E.setAccountLevel(s, lv)).catch(() => null);
    if (st.summoner?.puuid && st.summoner.puuid !== known) publishView(); // les amis du salon peuvent maintenant me reconnaître dans leur liste
    push();
  });
  watcher.on('pick', ({ champion, slot }) => {
    lol.slot = slot;
    if (!tracking()) champion = null;
    lol.pick = champion;
    lol.pickWarning = champion && store.run ? E.checkPick(store.run, champion, ctx()) : null;
    push();
  });
  watcher.on('rank', (ranks) => syncRank(ranks).then(() => { if (!lol.rankRead) { lol.rankRead = true; push(); } }).catch((e) => console.error(e)));
  watcher.on('select', (sel) => onSelect(sel).catch((e) => console.error(e)));
  watcher.on('live', ({ kills, takedowns, enemies, ...g }) => { if (!lol.fake && tracking()) { lol.liveKills = kills; lol.liveTakedowns = takedowns; lol.liveEnemies = enemies; push(); announceEnemies().catch((e) => console.error(e)); rollKills({ ...g, kills }).catch((e) => console.error(e)); } });
  watcher.on('game', (g) => { if (!tracking()) { awaiting = false; untracked(g).catch((e) => console.error(e)); return; } lol.liveKills = lol.liveTakedowns = null; lol.liveEnemies = null; lol.pick = lol.pickWarning = null; onGame(g).finally(() => { awaiting = false; push(); }).then(() => refreshFriendRanks()).catch((e) => console.error(e)); });
  watcher.start();
}

// ---------- serveur HTTP local ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.json': 'application/json' };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 200000) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { reject(new E.RuleError('JSON invalide')); } });
    req.on('error', reject);
  });
}
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };

function randomGame(body) {
  const s = store.run;
  if (lol.fake && lol.liveEnemies && body.kills == null) body = { ...body, liveKills: lol.liveKills, takedowns: body.takedowns || lol.liveTakedowns, enemies: lol.liveEnemies };
  const must = E.mistChampionFor(s);
  const team = E.playable(s, ctx()).filter((k) => !must || must.includes(k));
  const champion = body.champion || (team.length ? team[Math.floor(Math.random() * team.length)] : catalog.champions[0].key);
  const enemies = body.enemies || [...catalog.champions].sort(() => Math.random() - 0.5).slice(0, 5).map((c) => c.key).filter((k) => k !== champion);
  let kills = body.liveKills ? { ...body.liveKills } : {};
  if (!body.liveKills) {
    const n = body.kills ?? Math.floor(Math.random() * 9);
    for (let i = 0; i < n; i++) { const k = enemies[Math.floor(Math.random() * enemies.length)]; kills[k] = (kills[k] || 0) + 1; }
  }
  const gameId = (lol.fake && lol.fakeId) || `test-${Date.now()}`;
  if (lol.fake) Object.assign(lol, { fake: false, fakeId: null, liveKills: null, liveTakedowns: null, liveEnemies: null, phase: null });
  const takedowns = { ...kills }; // kills et assistances
  for (const [k, n] of Object.entries(body.takedowns || {})) takedowns[k] = Math.max(takedowns[k] || 0, n);
  const itemIds = Object.entries(catalog.items).filter(([, i]) => i.legendary).map(([id]) => Number(id));
  const builds = Object.fromEntries(enemies.map((k) => [k, { items: [...itemIds].sort(() => Math.random() - 0.5).slice(0, 4).map((id) => ({ id })), runes: null, from: 'Adversaire' }]));
  return { kda: { k: Math.floor(Math.random() * 12), d: Math.floor(Math.random() * 9), a: Math.floor(Math.random() * 15) }, gameId, queueId: body.queueId ?? 400, champion, win: body.win ?? Math.random() < 0.6, duration: 1700, kills, takedowns, enemies, builds, items: [], spells: [4, 14] };
}

// World Event : quel champion joue la partie simulée
function pickFor(who) {
  if (store.run.world?.type !== 'mist') return pickForWorld(who);
  const s = store.run; const must = E.mistChampionFor(s);
  const ok = E.team(s).filter((c) => !must || must.includes(c.key));
  const list = who === 'corrupted' ? ok.filter((c) => c.corrupted) : who === 'fragment' ? ok.filter((c) => c.fragment) : who === 'healthy' ? ok.filter((c) => !c.corrupted && !c.fragment) : ok;
  if (!list.length) throw new E.RuleError(must ? 'Viego impose un autre champion pour cette partie.' : { corrupted: 'Aucun champion corrompu dans l\'équipe.', fragment: 'Personne ne porte de fragment d\'Isolde.', healthy: 'Aucun champion sain dans l\'équipe.' }[who] || 'Équipe vide.');
  return list[Math.floor(Math.random() * list.length)].key;
}

function pickForWorld(who) {
  const s = store.run; const w = s.world || {}; const key = w.bearer || w.elu;
  let keys = E.playable(s, ctx());
  if (who === 'main' && key) keys = keys.filter((k) => k === key);
  if (who === 'other' && key) keys = keys.filter((k) => k !== key);
  if (!keys.length) throw new E.RuleError('Aucun champion ne peut jouer cette partie. Une décision t\'attend peut-être.');
  return keys[Math.floor(Math.random() * keys.length)];
}

async function route(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/state') return json(res, 200, snapshot());
  if (req.method === 'GET' && p === '/api/catalog') return json(res, 200, { version: catalog.version, champions: catalog.champions });
  if (req.method === 'GET' && p === '/api/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`event: state\ndata: ${JSON.stringify(snapshot())}\n\n`);
    uiClients.add(res);
    scheduleAutoSpin(); // une roue restée en attente à la fermeture de l'app
    // l'overlay en jeu se signale : l'appli peut alors vérifier que LoL est bien en « sans bordure »
    const isOverlay = url.searchParams.get('overlay') === '1';
    if (isOverlay) { overlayClients.add(res); if (!lol.overlay) { lol.overlay = true; push(); } }
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); uiClients.delete(res); if (isOverlay) { overlayClients.delete(res); if (!overlayClients.size) { lol.overlay = false; push(); } } });
    return;
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'Introuvable' });
  const b = (await readBody(req)) || {};
  const c = ctx();
  // Ctrl+Z : on garde l'état d'avant la dernière action « de clic » pendant 10 s
  if (p === '/api/undo') {
    if (!lastUndo || Date.now() - lastUndo.at > 10000 || !store.run || store.run.createdAt !== lastUndo.run.createdAt) throw new E.RuleError('Rien à annuler (10 s maximum après l\'action).');
    store.run = lastUndo.run; lastUndo = null; await saveStore(); push();
    return json(res, 200, { ok: true });
  }
  const snap = UNDOABLE.has(p) && store.run ? { run: structuredClone(store.run), at: Date.now() } : null;
  const counted = store.run?.counters?.counted;
  const out = await routeAction(p, b, c, res);
  // une partie enregistrée entre-temps rend l'annulation impossible
  if (snap && store.run && store.run.counters.counted === counted) lastUndo = snap;
  return out;
}
const UNDOABLE = new Set(['/api/run/item', '/api/run/favorite', '/api/run/backdrop', '/api/run/skin', '/api/run/move', '/api/run/text', '/api/run/close-pc']); // une décision de World Event ne s'annule pas
let lastUndo = null;
async function routeAction(p, b, c, res) {
  switch (p) {
    case '/api/run/new': {
      const trainer = String(b.trainer || store.trainer || lol.summoner?.name?.split('#')[0] || 'Dresseur').slice(0, 30);
      store.trainer = trainer;
      const rules = room.room?.rules && store.room && room.room.host !== store.room.playerId ? room.room.rules : b.rules;
      store.run = E.newRun({ trainer, rules, climb: store.settings?.climb, champions: catalog.champions, excluded: room.othersChampions() });
      store.pendingGames = [];
      await saveStore(); push(); publishView();
      if (store.room) room.event({ type: 'run', msg: 'lance une nouvelle run' });
      return json(res, 200, { ok: true });
    }
    case '/api/run/starter': await apply((s) => E.chooseStarter(s, b.key, { ctx: c, skin: Number.isInteger(b.skin) ? b.skin : null })); break;
    case '/api/run/reroll': await apply((s) => E.rerollStarters(s, { champions: catalog.champions, excluded: c.excluded })); break;
    case '/api/run/wheel': if (b.choose) needItems(); clearTimeout(spinTimer); spinTimer = null; await apply((s) => E.spinWheel(s, { ctx: c, choose: b.choose || null })); break;
    case '/api/run/item': {
      needItems();
      if (b.item === 'banner') { // prêté à un ami du salon
        const to = (room.room?.players || []).find((x) => x.id === b.to && x.id !== store.room?.playerId);
        if (!store.room || !to) throw new E.RuleError('Choisis un ami de ton salon.');
        if (to.view?.champions?.some((x) => x.key === b.key)) throw new E.RuleError(`${to.name} a déjà ce champion.`);
        await apply((s) => E.useItem(s, 'banner', { key: b.key, ctx: c }));
        room.event({ type: 'lend', msg: `prête ${name(b.key)} à ${to.name} pour une partie`, data: { to: to.id, key: b.key } });
        break;
      }
      if (b.item === 'buildDisc') { // on cherche le build avant de dépenser la capsule
        const why = !(store.run?.bag.buildDisc > 0) ? 'Tu n\'as plus de Capsule Technique.' : E.buildLock(store.run.champions[b.key]);
        if (why) throw new E.RuleError(why);
        const run = store.run.createdAt;
        const build = await discoverBuild(b.key);
        needItems(); // la recherche a pu durer jusqu'au lancement de la partie
        if (store.run?.createdAt !== run) throw new E.RuleError('La run a changé pendant la recherche.');
        await apply((s) => E.useItem(s, 'buildDisc', { key: b.key, build, ctx: ctx() }));
        break;
      }
      await apply((s) => E.useItem(s, b.item, { key: b.key, key2: b.key2, choice: b.choice, skins: b.skins, ctx: c }));
      break;
    }
    case '/api/run/world': await apply((s) => E.worldAnswer(s, { keys: b.keys, op: b.op, skip: !!b.skip }, { ctx: c })); break;
    case '/api/lol/borderless': {
      if (DEMO) { lol.windowMode = 2; push(); break; }
      lol.windowMode = await watcher.setBorderless(); push(); break;
    }
    case '/api/friends': {
      const friends = DEMO ? DEMO_FRIENDS.map(({ ladder, ...f }) => f) : await watcher?.friendsList();
      return json(res, 200, { friends: friends || null });
    }
    case '/api/run/rivals': await apply((s) => E.setFriendRivals(s, b.list)); refreshFriendRanks().catch(() => null); break;
    case '/api/run/favorite': await apply((s) => E.setFavorite(s, b.key ?? null)); break;
    case '/api/run/backdrop': await apply((s) => E.setBackdrop(s, b.key ?? null, b.num)); break;
    case '/api/run/skin': await apply((s) => E.setSkin(s, b.key, b.num)); break;
    case '/api/dev': {
      cheat();
      if (!store.run) throw new E.RuleError('Lance d\'abord une run.');
      await apply((s) => E.dev(s, String(b.action), b, { ctx: c }));
      break;
    }
    case '/api/dev/joker': {
      // simule une sélection où tous tes champions sont bannis
      cheat();
      if (!store.run || store.run.status !== 'active') throw new E.RuleError('Pas de run active.');
      const bans = Object.values(store.run.champions).filter((c) => c.status === 'team').map((c) => c.key);
      store.run.joker = null;
      await onSelect({ selId: `dev${Date.now()}`, position: ['top', 'jungle', 'middle', 'bottom', 'utility'][Math.floor(Math.random() * 5)], bans, taken: [], locked: false });
      break;
    }
    case '/api/dev/game': {
      cheat();
      if (!store.run || store.run.status !== 'active') throw new E.RuleError('Pas de run active.');
      if (b.who) b.champion = pickFor(b.who);
      if (b.contract != null && store.run.world?.type === 'list') { // la Liste de Pyke : contrat rempli ou raté
        if (!store.run.world.target) { b.enemies = [...catalog.champions].sort(() => Math.random() - 0.5).slice(0, 5).map((x) => x.key); lol.liveEnemies = b.enemies; await announceEnemies(); lol.liveEnemies = null; }
        b.takedowns = { [store.run.world.target]: b.contract ? 3 : 1 }; b.kills ??= 0;
      }
      await onGame(randomGame(b));
      break;
    }
    case '/api/dev/live': {
      // Simule une partie en cours pour tester l'overlay sans lancer LoL.
      if (b.on === false) { Object.assign(lol, { fake: false, fakeId: null, liveKills: null, liveTakedowns: null, liveEnemies: null, pick: null, pickWarning: null }); if (DEMO || !lol.connected) lol.phase = null; push(); break; }
      lol.fake = true;
      lol.phase = 'InProgress';
      if (!lol.liveEnemies) lol.liveEnemies = [...catalog.champions].sort(() => Math.random() - 0.5).slice(0, 5).map((x) => x.key);
      if (b.loading) lol.liveKills = null; else lol.liveKills ||= {};
      if (b.kill) { const k = lol.liveEnemies[Math.floor(Math.random() * lol.liveEnemies.length)]; lol.liveKills[k] = (lol.liveKills[k] || 0) + 1; lol.liveTakedowns = { ...lol.liveTakedowns, [k]: (lol.liveTakedowns?.[k] || 0) + 1 }; }
      await announceEnemies();
      if (b.catch) { // montre le bandeau, sans rien changer à la run
        const free = catalog.champions.filter((x) => !store.run?.champions[x.key]); const k = free[Math.floor(Math.random() * free.length)].key;
        pushFx([{ type: 'liveCatch', key: k, source: 'drop', sure: false }]);
      } else if (cheats()) await rollKills({ gameId: lol.fakeId ||= `test-${Date.now()}`, champion: lol.pick || E.playable(store.run, c)[0], kills: lol.liveKills });
      if (b.assist) { const k = store.run?.world?.target || lol.liveEnemies[0]; lol.liveTakedowns = { ...lol.liveTakedowns, [k]: (lol.liveTakedowns?.[k] || 0) + 1 }; }
      push();
      break;
    }
    case '/api/dev/pick': {
      lol.pick = b.champion || null; lol.slot = b.slot ?? 0;
      lol.pickWarning = lol.pick && store.run ? E.checkPick(store.run, lol.pick, c) : null;
      push();
      break;
    }
    case '/api/update/check': await runUpdate(false); break;
    case '/api/update/install': await runUpdate(true); break;
    case '/api/update/token': {
      const f = path.join(dataDir, 'update.json');
      let conf = {}; try { conf = JSON.parse(await readFile(f, 'utf8')); } catch { /* nouveau */ }
      conf.token = String(b.token || '').trim() || undefined;
      await mkdir(dataDir, { recursive: true });
      await writeFile(f, JSON.stringify(conf, null, 2));
      await runUpdate(false);
      break;
    }
    case '/api/run/move': await apply((s) => E.move(s, b.key, b.to, { ctx: c })); break;
    case '/api/run/close-pc': await apply((s) => E.closePc(s)); break;
    case '/api/run/climb': { // slider de la montagne, retenu pour les runs suivantes
      await apply((s) => E.setClimb(s, b.mode));
      store.settings = { ...store.settings, climb: store.run.climb };
      await saveStore();
      break;
    }
    case '/api/run/casu': {
      if (!store.run) throw new E.RuleError('Lance d\'abord une run.');
      await apply((s) => { const r = E.updateRules(s, { casu: { enabled: !!b.on } }); if (b.on && lol.summoner?.level) r.state.account = { level: lol.summoner.level }; return r; });
      break;
    }
    case '/api/run/text': await apply((s) => E.setText(s, b.key, b.field, b.value)); break;
    case '/api/run/preset': {
      const pr = PRESETS[b.preset];
      if (!pr || !store.run) throw new E.RuleError('Préréglage inconnu.');
      await apply((s) => E.updateRules({ ...s, rules: structuredClone(DEFAULT_RULES) }, pr.rules));
      if (store.room && room.room?.host === store.room.playerId) await room.setRules(store.run.rules).catch(() => null);
      break;
    }
    case '/api/settings': {
      const url = String(b.discord ?? '').trim();
      if (url && !DISCORD_RE.test(url)) throw new E.RuleError('Adresse de webhook Discord invalide (https://discord.com/api/webhooks/…).');
      store.settings = { ...store.settings, discord: url };
      await saveStore(); push();
      break;
    }
    case '/api/lol/imports': { // { runes, build } : ce que NuzLoL importe tout seul
      const set = { ...store.settings };
      if (typeof b.runes === 'boolean') set.importRunes = b.runes;
      if (typeof b.build === 'boolean') set.importBuild = b.build;
      store.settings = set;
      await saveStore(); push(); scheduleItemSets();
      break;
    }
    case '/api/lol/import': { // à la demande, depuis la fiche
      const x = store.run?.champions[b.key];
      if (!hasBuild(x)) throw new E.RuleError('Ce champion n\'a pas de build.');
      if (!watcher?.lcu) throw new E.RuleError('Client LoL introuvable : lance-le puis réessaie.');
      try {
        if (x.build.runes) await sendRunes(b.key);
        if (imports('build') && x.status === 'team') await syncItemSets(true);
      } catch (e) { throw new E.RuleError(`Import impossible : ${e.message}.`); }
      break;
    }
    case '/api/tracking': {
      store.settings = { ...store.settings, tracking: !!b.on };
      if (!b.on) { lol.pick = lol.pickWarning = null; lol.liveKills = lol.liveEnemies = null; }
      await saveStore(); push();
      break;
    }
    case '/api/overlay/start': {
      runOverlay();
      break;
    }
    case '/api/discord/test': {
      const ok = await discordSend('👋 NuzLoL est bien connecté à ce salon Discord.');
      if (!ok) throw new E.RuleError('Envoi impossible : vérifie l\'adresse du webhook.');
      break;
    }
    case '/api/run/rules': {
      await apply((s) => E.updateRules(s, b.rules));
      if (store.room && room.room?.host === store.room.playerId) await room.setRules(store.run.rules).catch(() => null);
      break;
    }
    case '/api/dex/reset': { cheat(); store.dex = {}; store.dexResetAt = Date.now(); await saveStore(); push(); break; } // seulement le Pokédex de ce PC
    case '/api/profile': {
      await switchProfile(b.profile === 'admin' ? 'admin' : 'normal');
      break;
    }
    case '/api/profile/copy': {
      // repartir d'une copie toute fraîche de la vraie sauvegarde (efface la run de test)
      if (profile !== 'admin') throw new E.RuleError('Passe d\'abord sur la sauvegarde admin.');
      await saving;
      const real = await readStore(fileFor('normal'));
      if (!real.run) throw new E.RuleError('Ta vraie sauvegarde n\'a pas de run à copier.');
      forgetPending();
      store = adminCopy(real); store.run = E.normalize(store.run);
      await saveStore(); push();
      break;
    }
    case '/api/run/abandon': {
      if (store.run) store.history.push({ createdAt: store.run.createdAt, endedAt: Date.now(), games: store.run.counters.counted, wins: store.run.counters.wins, captures: Object.keys(store.run.champions).length, bestTier: store.run.bestTier, abandoned: true });
      store.run = null; store.pendingGames = [];
      await saveStore(); push();
      break;
    }
    case '/api/game/kills': {
      const pendingGame = nextPending();
      if (!pendingGame) throw new E.RuleError('Aucune partie en attente.');
      const kills = {};
      for (const [k, v] of Object.entries(b.kills || {})) if (catalog.names[k] && Number(v) > 0) kills[k] = Math.min(50, Math.floor(Number(v)));
      const g = { ...pendingGame, kills };
      dropPending();
      await processGame(g);
      push();
      break;
    }
    case '/api/game/skip': {
      const pendingGame = nextPending();
      if (pendingGame && store.run) { store.run.processed.push(String(pendingGame.gameId)); store.run.log.push({ t: Date.now(), type: 'void', msg: 'Partie ignorée à la main.' }); }
      dropPending(); await saveStore(); push();
      break;
    }
    case '/api/trade/offer': {
      if (!store.room || !store.run) throw new E.RuleError('Il faut être dans un salon avec une run.');
      const err = E.canTrade(store.run, b.give); if (err) throw new E.RuleError(err);
      const target = (room.room?.players || []).find((p) => p.id === b.to);
      if (!target) throw new E.RuleError('Joueur introuvable.');
      const c = store.run.champions[b.give];
      const offer = { id: Math.random().toString(36).slice(2, 10), to: b.to, toName: target.name, give: { key: c.key, level: c.level, shiny: c.shiny }, want: String(b.want || '') };
      trades.outgoing.push(offer);
      room.event({ type: 'tradeOffer', msg: `propose ${name(c.key)} (niv. ${c.level}) à ${target.name} contre ${name(offer.want)}`, data: offer });
      push();
      break;
    }
    case '/api/trade/answer': {
      const o = trades.incoming.find((x) => x.id === b.id);
      if (!o) throw new E.RuleError('Offre introuvable.');
      trades.incoming = trades.incoming.filter((x) => x.id !== b.id);
      if (!b.accept) { room.event({ type: 'tradeRefuse', msg: `refuse l'échange de ${o.fromName}`, data: { id: o.id, to: o.from } }); push(); break; }
      const mine = store.run.champions[o.want];
      if (!mine) throw new E.RuleError('Tu ne possèdes plus ce champion.');
      const back = { key: mine.key, level: mine.level, shiny: mine.shiny };
      await apply((s) => E.tradeSwap(s, o.want, o.give, { from: o.fromName, ctx: ctx() }));
      room.event({ type: 'tradeAccept', msg: `accepte l'échange : ${name(o.want)} contre ${name(o.give.key)}`, data: { id: o.id, to: o.from, give: back } });
      break;
    }
    case '/api/game/manual': {
      if (!catalog.names[b.champion]) throw new E.RuleError('Champion inconnu.');
      const kills = {};
      for (const [k, v] of Object.entries(b.kills || {})) if (catalog.names[k] && Number(v) > 0) kills[k] = Math.min(50, Math.floor(Number(v)));
      await processGame({ gameId: 'manuel-' + Date.now(), queueId: Number(b.queueId) || null, champion: b.champion, win: !!b.win, duration: null, kills, builds: {}, items: [], spells: [] });
      break;
    }
    case '/api/demo/game': {
      if (!DEMO) throw new E.RuleError('Disponible seulement en mode démo.');
      await onGame(randomGame(b));
      break;
    }
    case '/api/room/create': {
      const online = String(b.server || '').trim(); // vide : le salon s'ouvre sur ce PC
      if (online && !/^https?:\/\//.test(online)) throw new E.RuleError('Adresse du serveur invalide (http://… ou https://…).');
      const server = online || await hostRoom(roomsFile);
      store.room = { ...await RoomClient.create(server, playerName(), store.run?.rules || null), hosted: !online };
      room.connect(store.room);
      await saveStore(); push();
      break;
    }
    case '/api/room/join': {
      const to = parseInvite(b.invite);
      if (!to) throw new E.RuleError('Invitation illisible : colle le texte complet envoyé par ton ami.');
      store.room = await RoomClient.join(to.server, to.code, playerName());
      room.connect(store.room);
      await saveStore(); push();
      break;
    }
    case '/api/room/leave': {
      await room.leave();
      room.disconnect();
      store.room = null;
      await saveStore(); push();
      break;
    }
    default: return json(res, 404, { error: 'Introuvable' });
  }
  return json(res, 200, { ok: true });
}

async function runUpdate(installNow) {
  try {
    const conf = await updateConfig(root, dataDir);
    update.hasToken = !!conf.token; update.repo = conf.repo;
    const r = await checkAndInstall(root, dataDir, { installNow });
    Object.assign(update, { status: r.status, latest: r.latest || null, error: null });
    if (r.status === 'installed') {
      update.version = r.version;
      console.log(`Mise à jour installée (${r.files} fichiers) : ${r.latest?.message || r.version}`);
      push();
      await saving;
      if (process.env.NUZLOL_LAUNCHER) setTimeout(() => process.exit(RESTART_CODE), 800);
      else update.status = 'restart';
    }
  } catch (e) {
    Object.assign(update, { status: 'error', error: e.message });
  }
  push();
}
// Au lancement puis toutes les 10 min : installe la mise à jour s'il y en a une (jamais pendant une partie).
const inGame = () => ['ChampSelect', 'InProgress', 'GameStart', 'Reconnect', 'PreEndOfGame', 'WaitingForStats', 'EndOfGame'].includes(lol.phase) && !lol.fake;

const server = http.createServer(async (req, res) => {
  // Protection : l'API locale n'accepte que les pages servies par l'app elle-même.
  const host = req.headers.host || '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) { res.writeHead(403); return res.end(); }
  const origin = req.headers.origin;
  if (req.method === 'POST' && origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) { res.writeHead(403); return res.end(); }
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end(); }
  try {
    if (url.pathname.startsWith('/api/')) return await route(req, res, url);
    const pages = { '/': 'index.html', '/overlay': 'overlay.html', '/ingame': 'ingame.html', '/overlay-test': 'overlay-test.html' };
    const file = pages[url.pathname] || url.pathname.slice(1);
    const full = path.join(root, 'public', path.normalize(file));
    if (!full.startsWith(path.join(root, 'public'))) { res.writeHead(403); return res.end(); }
    const data = await readFile(full);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN' });
    res.end(data);
  } catch (e) {
    if (e instanceof E.RuleError) return json(res, 400, { error: e.message });
    if (e.code === 'ENOENT' || e.code === 'EISDIR') { res.writeHead(404); return res.end('Introuvable'); }
    if (url.pathname.startsWith('/api/room')) return json(res, 502, { error: `Serveur de salon injoignable : ${e.message}` });
    console.error(e);
    json(res, 500, { error: 'Erreur interne' });
  }
});

// Déjà lancé (deuxième double-clic) : on rouvre la page au lieu de planter.
server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') { console.error(`Impossible de démarrer NuzLoL : ${e.message}`); process.exit(1); }
  const mine = await fetch(`http://127.0.0.1:${PORT}/api/catalog`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((d) => Array.isArray(d.champions)).catch(() => false);
  if (mine) { console.log('NuzLoL est déjà lancé : je rouvre sa page. Tu peux fermer cette fenêtre.'); openPage(); } else console.log(`Le port ${PORT} est déjà pris par un autre programme. Ferme-le, puis relance NuzLoL.`);
  setTimeout(() => process.exit(mine ? 0 : 1), 500);
});
function openPage() {
  if (args.includes('--no-open') || process.env.NUZLOL_NO_OPEN) return;
  const url = `http://localhost:${PORT}`;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`, () => {});
}
// Une erreur imprévue s'écrit dans la fenêtre noire, elle ne ferme pas l'app en pleine partie.
process.on('unhandledRejection', (e) => console.error(e));

server.listen(PORT, '127.0.0.1', () => {
  runUpdate(true);
  setInterval(() => runUpdate(!inGame()), 10 * 60 * 1000).unref();
  const url = `http://localhost:${PORT}`;
  console.log(`NuzLoL ${DEMO ? '(mode démo) ' : ''}prêt : ${url}`);
  console.log(`Overlay pour OBS : ${url}/overlay`);
  console.log(`Outil de test de l'overlay : ${url}/overlay-test`);
  // l'overlay en jeu démarre tout seul avec l'appli (Windows et macOS)
  if (!process.env.NUZLOL_NO_OVERLAY && !args.includes('--no-overlay') && (process.platform === 'win32' || process.platform === 'darwin')) runOverlay();
  openPage();
});

process.on('SIGINT', async () => { await saving; process.exit(0); });
