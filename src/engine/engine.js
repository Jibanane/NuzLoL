// Moteur de règles du NuzLoL. Fonctions pures : chaque action prend l'état, renvoie
// { state, effects }. L'aléatoire vient d'une graine stockée dans l'état (rejouable).

import { DEFAULT_RULES, EVENTS, ROLES, TIERS, ITEMS, LEVEL_REWARDS, NEGATIVE_EVENTS, mergeRules, ladder, fromLadder, TRAINER_REWARDS, CASU_STEPS, CLASS_BEATS, CLASS_FR, LEGENDARIES, seasonAt, TIER_FR } from './rules.js';
import { winHeight, winTier } from '../../public/climb.js';
import { RuleError, rand, pick, sample, weighted, log, isAlive, team, slotsUsed, nameOf, kill } from './core.js';
import { mistCheckPick, mistBlocksPc, mistDev } from './mist.js';
import * as W from './worlds.js';

export { RuleError, isAlive, team };
export { mistChampionFor } from './mist.js';
export { worldHint, worldSelect, worldLive, worldShare, worldRoom, worldView, worldLock, worldOdds, playable, WORLD_TYPES, ASCENDED_LEVELS } from './worlds.js';
export { WORLDS, LIVE_WORLDS } from './worlds-info.js';

// ---------- état ----------
export function newRun({ trainer = 'Dresseur', rules = {}, seed = Date.now(), champions, now = Date.now(), excluded = [], climb = 'wins' }) {
  const s = {
    version: 1,
    trainer,
    rules: mergeRules(DEFAULT_RULES, rules),
    status: 'starter',
    seed: seed >>> 0,
    rng: seed >>> 0,
    createdAt: now,
    champions: {},
    captureOrder: 0,
    counters: { counted: 0, voided: 0, wins: 0, losses: 0, winsSinceCapture: 0, ladderBest: null, captureMilestone: null, pensionTicks: 0 },
    pending: { starter: null, wheels: [] },
    event: null,
    pcOpen: false,
    bag: { superBall: 0, honorBall: 0, repel: 0, candy: 0 },
    boost: {},
    badges: [],
    climb: climb === 'ranked' ? 'ranked' : 'wins', // la montagne se grimpe aux victoires (Casu) ou au rang
    campBest: -1, // plus haut camp atteint aux victoires
    bestTier: null,
    lastRank: null,
    processed: [],
    log: [],
    trainerClaimed: [],
    discStep: true, // le palier de dresseur 10 donne déjà la Capsule Technique
    arena: null,
    world: null, // World Event en cours (voir worlds.js)
    dropKept: true, // captures gardées même en défaite : déjà dans ses règles
    worldPace: true, // le rythme 2.5 des World Events aussi
    wheelPace: true, // le rythme 2.5 de la roulette est déjà dans ses règles
    swiftplay: true, // la file 480 est déjà dans ses règles
    smallSince: false, // un petit event est tombé depuis le dernier World Event
    blade: false, // Lame du roi déchu activée
    rival: null,
    friendRivals: [],
  };
  if (s.rules.rival.enabled) s.rival = { name: ['Kaï', 'Nova', 'Ryo', 'Lysa', 'Sven', 'Mira'][Math.floor(rand(s) * 6)], ladder: s.climb === 'wins' ? 200 : 900 };
  s.pending.starter = { choices: offerStarters(s, champions, excluded), rerollsLeft: s.rules.starter.rerolls };
  log(s, now, 'run', `Nouvelle run. Choisis ton starter parmi ${s.pending.starter.choices.length} champions.`);
  return s;
}

function offerStarters(s, champions, excluded) {
  const ex = new Set(excluded);
  const pool = champions.filter((c) => !ex.has(c.key) && !(s.rules.legendary.enabled && LEGENDARIES.includes(c.key))).map((c) => c.key);
  return sample(s, pool, s.rules.starter.choices);
}

export function addChampion(s, key, { source, shiny = false, build = null, now, level = 1 }) {
  const inTeam = slotsUsed(s) < s.rules.team.size;
  const c = {
    key, status: inTeam ? 'team' : 'pc', source, shiny, level, xp: 0, stage: 0,
    link: s.captureOrder++, caughtAt: now, caughtGame: s.counters.counted,
    games: 0, wins: 0, kills: 0, sinceLastPlayed: 0, inARow: 0, mood: 'ok', resting: false,
    build, buildFirstGameDone: false, nickname: '', epitaph: '', diedAt: null, ribbons: [], held: null, legendary: LEGENDARIES.includes(key), nickPending: true,
  };
  s.champions[key] = c;
  stageFor(s, c);
  return c;
}

export function stageFor(s, c) {
  const evo = s.rules.levels.evolutions;
  let st = 0;
  for (const lv of evo) if (c.level >= lv) st++;
  const evolved = st > c.stage;
  c.stage = st;
  return evolved;
}

// un champion transcendé par le Disque solaire peut dépasser le niveau maximum
export const levelCap = (s, c) => s.rules.levels.max + (c.ascended ? W.ASCENDED_LEVELS : 0);

function gainXp(s, c, xp, now, ctx, effects) {
  if (!s.rules.levels.enabled || c.level >= levelCap(s, c)) return;
  if (c.ice > 0) { log(s, now, 'level', `${nameOf(ctx, c.key)} est gelé dans la Glace pure : pas d'XP.`, { key: c.key }); return; }
  if (c.darkin) xp *= 2;
  if (c.held === 'luckyEgg') xp *= 1.5;
  const season = s.rules.seasons.enabled ? seasonAt(now) : null;
  if (season?.xpMult) xp *= season.xpMult;
  c.xp += Math.round(xp);
  while (c.level < levelCap(s, c) && c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    levelUp(s, c, now, ctx, effects);
  }
  if (c.level >= levelCap(s, c)) c.xp = 0;
}
// v5.3 : courbe doublée (200, 300, … 1000 XP) : environ 1 niveau toutes les 2 victoires au début, niveau 10 vers 35 victoires
export const xpToNext = (level) => 100 * level + 100;

export function levelUp(s, c, now, ctx, effects) {
  if (c.level >= levelCap(s, c) || c.ice > 0) return;
  c.level++;
  // un niveau perdu puis repris (Disque solaire) ne rapporte pas sa récompense une deuxième fois
  const reward = s.rules.levels.enabled && c.level > (c.peak || 0) ? LEVEL_REWARDS[c.level] : null;
  const got = [];
  if (reward?.ribbon) { (c.ribbons ||= []).push(reward.ribbon); got.push(reward.ribbon); }
  if (reward?.item && ITEMS[reward.item]) { s.bag[reward.item] = (s.bag[reward.item] || 0) + 1; got.push(ITEMS[reward.item].name); }
  log(s, now, 'level', `${nameOf(ctx, c.key)} passe niveau ${c.level} !${got.length ? ` Récompense : ${got.join(', ')}.` : ''}`, { key: c.key });
  effects.push({ type: 'levelUp', key: c.key, level: c.level, reward: reward ? { ...reward, itemName: reward.item ? ITEMS[reward.item]?.name : null } : null });
  // Ticket skin : niveaux 3, 6 et 9, donc 3 par champion
  if ([3, 6, 9].includes(c.level) && (c.ticketsEarned || 0) < 3) {
    c.ticketsEarned = (c.ticketsEarned || 0) + 1; c.skinTickets = (c.skinTickets || 0) + 1;
    log(s, now, 'item', `${nameOf(ctx, c.key)} gagne un Ticket skin !`, { key: c.key });
    effects.push({ type: 'skinTicket', key: c.key });
  }
  if (stageFor(s, c)) {
    log(s, now, 'evolution', `${nameOf(ctx, c.key)} évolue (stade ${c.stage}) au niveau ${c.level} !`, { key: c.key });
    effects.push({ type: 'evolution', key: c.key, stage: c.stage });
  }
}

function checkOver(s, now, effects, ctx = {}) {
  if (s.status !== 'active') return;
  const anyAlive = Object.values(s.champions).some(isAlive);
  if (!anyAlive && s.pending.wheels.length) return; // une roue attend encore : elle peut sauver la run
  if (!anyAlive && s.bag.wolfMask > 0 && W.souls(s).length) {
    s.bag.wolfMask--;
    const c = W.souls(s).sort((a, b) => (b.diedAt || 0) - (a.diedAt || 0) || (b.diedGame || 0) - (a.diedGame || 0) || b.link - a.link)[0];
    log(s, now, 'item', 'Le Masque de Loup se fend : ta run ne finit pas aujourd\'hui.');
    effects.push({ type: 'wolfMask', key: c.key });
    W.revive(s, c, now, ctx, effects, 'Masque de Loup');
  }
  if (!Object.values(s.champions).some(isAlive)) {
    s.status = 'over';
    W.worldOver(s);
    log(s, now, 'over', `Plus aucun champion en vie : la run est terminée après ${s.counters.counted} parties.`);
    effects.push({ type: 'runOver' });
  } else W.worldGuard(s, { now, ctx, effects, excluded: new Set(ctx.excluded || []) });
}

const clone = (s) => structuredClone(s);
const tagsOf = (ctx, k) => ctx.champions?.find((c) => c.key === k)?.tags || [];
export function effectiveKills(myTags, kills, ctx) {
  const beats = new Set(myTags.flatMap((t) => CLASS_BEATS[t] || []));
  let n = 0;
  for (const [k, nk] of Object.entries(kills || {})) if (nk > 0 && tagsOf(ctx, k).some((t) => beats.has(t))) n += nk;
  return n;
}

// ---------- actions ----------
export function chooseStarter(state, key, { now = Date.now(), ctx, skin = null } = {}) {
  const s = clone(state);
  if (s.status !== 'starter' || !s.pending.starter) throw new RuleError('Pas de starter à choisir.');
  if (!s.pending.starter.choices.includes(key)) throw new RuleError('Ce champion ne fait pas partie des choix.');
  const effects = [];
  addChampion(s, key, { source: 'starter', shiny: rand(s) < s.rules.shiny.chance, now });
  // le starter du Professeur Claude arrive avec un skin
  if (Number.isInteger(skin) && skin > 0 && skin < 500) { const c = s.champions[key]; c.skins = [...new Set([...(c.skins || []), skin])]; c.skin = skin; }
  s.pending.starter = null;
  s.status = 'active';
  log(s, now, 'capture', `${nameOf(ctx, key)} est ton starter !${s.champions[key].shiny ? ' ✨ Shiny !' : ''}`, { key });
  effects.push({ type: 'capture', key, source: 'starter', shiny: s.champions[key].shiny, link: s.champions[key].link });
  return { state: s, effects };
}

export function rerollStarters(state, { champions, excluded = [], now = Date.now() }) {
  const s = clone(state);
  const p = s.pending.starter;
  if (!p || p.rerollsLeft <= 0) throw new RuleError('Plus de relance disponible.');
  p.rerollsLeft--;
  p.choices = offerStarters(s, champions, excluded);
  log(s, now, 'run', 'Starters relancés.');
  return { state: s, effects: [] };
}

// Déplacer un champion entre équipe, PC et pension.
export function move(state, key, to, { now = Date.now(), ctx } = {}) {
  const s = clone(state);
  const c = s.champions[key];
  if (!c || !isAlive(c) || c.status === 'kidnapped') throw new RuleError('Champion indisponible.');
  if (c.status === to) return { state: s, effects: [] };
  const r = s.rules;
  const pcMove = c.status === 'pc' || to === 'pc';
  if (pcMove && mistBlocksPc(s)) throw new RuleError('La Brume noire bloque l\'accès au PC jusqu\'au départ de Viego.');
  if (c.corrupted) throw new RuleError(`${nameOf(ctx, key)} est corrompu : il ne peut pas quitter l'équipe.`);
  const lock = W.worldLock(s, key);
  if (lock) throw new RuleError(lock);
  if (pcMove && r.team.pcAccess === 'event' && !s.pcOpen) throw new RuleError('Le PC est fermé : attends l\'event « Centre Pokémon ».');
  if (to === 'team' && slotsUsed(s) >= r.team.size) throw new RuleError(`Équipe pleine (${r.team.size}).`);
  if (to === 'pension') {
    if (!r.pension.enabled) throw new RuleError('Pension désactivée.');
    if (c.status !== 'team') throw new RuleError('Seuls les champions de l\'équipe peuvent aller à la pension.');
    if (Object.values(s.champions).filter((x) => x.status === 'pension').length >= r.pension.slots) throw new RuleError('Pension pleine.');
  }
  if (c.status === 'pension' && to !== 'team') throw new RuleError('Un champion repris à la pension revient dans l\'équipe.');
  const from = c.status;
  c.status = to;
  c.sinceLastPlayed = 0;
  c.mood = 'ok';
  if (to !== 'team') { c.inARow = 0; c.resting = false; }
  const label = { team: 'l\'équipe', pc: 'le PC', pension: 'la pension' };
  log(s, now, 'move', `${nameOf(ctx, key)} passe de ${label[from]} à ${label[to]}.`, { key });
  return { state: s, effects: [{ type: 'move', key, from, to }] };
}

export function closePc(state) {
  if (!team(state).length) throw new RuleError('Ton équipe est vide : sors d\'abord un champion du PC.');
  const s = clone(state);
  s.pcOpen = false;
  return { state: s, effects: [] };
}

export function setText(state, key, field, value) {
  const s = clone(state);
  const c = s.champions[key];
  if (!c || !['nickname', 'epitaph'].includes(field)) throw new RuleError('Champ inconnu.');
  c[field] = String(value).trim().slice(0, 80);
  if (field === 'nickname') { if (c.nickPending && !c[field]) throw new RuleError('Donne-lui un surnom.'); c.nickPending = false; }
  return { state: s, effects: [] };
}

// Vérifie le champion choisi en sélection : renvoie un avertissement ou null.
export function checkPick(state, key, ctx) {
  if (state.status !== 'active') return null;
  const c = state.champions[key];
  const n = nameOf(ctx, key);
  if (!c && state.joker?.key === key) return null; // champion joker tiré à la sélection
  if (!c) return `${n} n'est pas dans ton équipe : partie à vide.`;
  const world = W.worldCheck(state, key, ctx); // un World Event peut changer qui a le droit de jouer
  if (world !== undefined) return world;
  if (c.status === 'dead') return `${n} est mort : partie à vide.`;
  if (c.status === 'revenant') return null; // réanimé par Mordekaiser : jouable hors de l'équipe
  if (c.status === 'kidnapped' && W.captorName(c)) return `${n} est prisonnier de ${W.captorName(c)} : partie à vide.`;
  if (c.status === 'kidnapped') return `${n} est kidnappé par la Team One : partie à vide.`;
  if (c.status !== 'team') return `${n} n'est pas dans ton équipe (${c.status === 'pc' ? 'PC' : 'pension'}) : partie à vide.`;
  // fatigué, sauf s'il ne reste que lui : sinon plus aucune partie ne pourrait compter
  if (c.resting && Object.values(state.champions).some((x) => x.key !== key && !x.resting && checkPick(state, x.key, ctx) === null)) return `${n} refuse d'obéir (trop de parties d'affilée) : partie à vide.`;
  return mistCheckPick(state, key, ctx);
}

// ---------- drops : un tirage par kill ----------
const canCatch = (s, k, excluded, ctx, legendary = false) => !s.champions[k] && !excluded.has(k) && (!ctx.champions || ctx.champions.some((c) => c.key === k)) && (legendary || !(s.rules.legendary.enabled && LEGENDARIES.includes(k)));
// chance du kill numéro i (0 : le premier) sur un même champion
function killChance(s, me, i, { ev, boost, season }) {
  const r = s.rules;
  const mult = (ev?.type === 'superBall' ? 2 : 1) * (boost?.superBall ? 2 : 1);
  const flat = (ev?.type === 'tallGrass' ? 0.03 : 0) + (season?.dropFlat || 0) + (me.held === 'scopeLens' ? 0.02 : 0) + (r.levels.enabled && me.level >= r.levels.max ? r.levels.maxLevelDropBonus : 0);
  return Math.min(r.drops.max, (r.drops.base + i * r.drops.perExtraKill + flat) * mult);
}
/**
 * Kills en direct : tire chaque nouveau kill tout de suite, pour annoncer une capture au moment où elle arrive.
 * Les tirages déjà faits sont gardés dans s.live[gameId] : la fin de la partie les reprend tels quels, même si l'app a été relancée.
 * Le champion ne rejoint la run qu'à la fin. Renvoie null s'il n'y a rien à tirer.
 */
export function liveKills(state, { gameId, queueId, champion, kills }, { now = Date.now(), ctx = {} } = {}) {
  const r = state.rules; const id = String(gameId ?? '');
  if (state.status !== 'active' || !gameId || !champion || state.processed.includes(id)) return null;
  if (queueId != null && !r.queues.allowed.includes(queueId)) return null;
  if (W.worldRecords(state) || checkPick(state, champion, ctx)) return null; // partie mise en suspens, ou à vide
  const done = state.live?.[id] || { rolled: {}, caught: {} };
  const todo = Object.entries(kills || {}).filter(([k, n]) => n > (done.rolled[k] || 0));
  if (!todo.length) return null;
  const s = clone(state); const effects = [];
  const old = Object.keys(s.live || {}).filter((x) => x !== id).slice(-4); // d'autres parties peuvent attendre leur saisie
  s.live = { ...Object.fromEntries(old.map((x) => [x, s.live[x]])), [id]: structuredClone(done) };
  const { rolled, caught } = s.live[id];
  const excluded = new Set(r.multiplayer.exclusive ? ctx.excluded || [] : []);
  const how = { ev: s.event, boost: s.boost, season: r.seasons.enabled ? seasonAt(now) : null };
  const me = s.champions[champion] || { level: 1 };
  const got = (key, source) => { caught[key] = source; effects.push({ type: 'liveCatch', key, source, sure: source !== 'drop' || r.drops.onDefeat }); };
  for (const [k, n] of todo) {
    const from = rolled[k] || 0; rolled[k] = n;
    if (caught[k] || s.champions[k]) continue;
    if (s.blade && !Object.values(caught).includes('blade') && canCatch(s, k, excluded, ctx, true)) { got(k, 'blade'); continue; }
    if (s.drowned?.includes(k) && !excluded.has(k)) { got(k, 'list'); continue; }
    if (!r.drops.enabled || !canCatch(s, k, excluded, ctx)) continue;
    for (let i = from; i < n; i++) if (rand(s) < killChance(s, me, i, how)) { got(k, 'drop'); break; }
  }
  return { state: s, effects };
}

/**
 * Traite une partie terminée.
 * game = { gameId, queueId, champion, win, duration, kills: {champKey: n}, builds: {champKey: {items, runes}},
 *          rankBefore, rankAfter, spells: [ids], items: [ids] }
 * ctx = { champions: [{key,name,tags}], names, excluded: [keys possédés par d'autres joueurs du salon] }
 */
// replay : partie mise en suspens par Zilean, appliquée après coup (sans rejouer le rang ni tirer d'event)
export function processGame(state, game, { now = Date.now(), ctx = {}, replay = false } = {}) {
  let s = clone(state);
  const effects = [];
  const r = s.rules;
  if (s.status !== 'active') throw new RuleError(s.status === 'starter' ? 'Choisis d\'abord ton starter.' : 'La run est terminée.');
  if (!replay) {
    if (s.processed.includes(String(game.gameId))) throw new RuleError('Partie déjà traitée.');
    s.processed.push(String(game.gameId));
  }
  if (s.processed.length > 300) s.processed.shift();
  const live = s.live?.[game.gameId] || { rolled: {}, caught: {} }; // tirages déjà faits pendant la partie
  if (s.live) { delete s.live[game.gameId]; if (!Object.keys(s.live).length) delete s.live; }
  const champName = nameOf(ctx, game.champion);

  if (game.duration != null && game.duration < r.remakeSeconds) {
    log(s, now, 'void', `Remake ignoré (${champName}).`);
    return { state: s, effects: [{ type: 'ignored', reason: 'remake' }] };
  }
  if (game.queueId != null && !r.queues.allowed.includes(game.queueId)) {
    log(s, now, 'void', `File ${game.queueId} non comptée (${champName}).`);
    return { state: s, effects: [{ type: 'ignored', reason: 'queue' }] };
  }
  const excluded = new Set([...(r.multiplayer.exclusive ? ctx.excluded || [] : [])]);
  const wc = { now, ctx, effects, excluded };
  if (!replay) {
    s = W.autoAnswer(s, game.champion, wc); // décision restée sans réponse : on ne bloque jamais la partie
    if (s.status !== 'active') return { state: s, effects };
    // Sablier brisé : on garde l'état d'avant la partie, seulement si le joueur en possède un
    if (s.bag.hourglass > 0) { const { before, log: l, processed, ...snap } = state; s.before = structuredClone(snap); } else delete s.before;
    if (game.rankAfter) { trackRank(s, game.rankAfter, now, effects, true); s.rankQueue = game.queueId; } // file suivie en direct : la dernière jouée
  }

  // Joker : champion prêté par la roue de la sélection (tous les tiens étaient bannis ou pris)
  // (ou champion prêté par un ami avec l'Étendard de Noxus : celui-là attend d'être joué)
  const joker = s.joker && s.joker.key === game.champion && !s.champions[game.champion] ? s.joker : null;
  const warn = replay && (joker || isAlive(s.champions[game.champion] || {})) ? null : checkPick(s, game.champion, ctx);
  if (joker || !s.joker?.lent) s.joker = null;
  if (warn) {
    s.counters.voided++;
    log(s, now, 'void', `Partie à vide : ${warn}`);
    effects.push({ type: 'void', reason: warn });
    if (r.voidGames.penaltyKillRandom) {
      const alive = team(s);
      if (alive.length) kill(s, pick(s, alive), now, ctx, effects, 'pénalité hors équipe');
    }
    checkOver(s, now, effects, ctx); // une équipe vide ne doit jamais rester sans issue
    return { state: s, effects };
  }

  if (!replay && W.worldRecords(s)) { // l'Heure brisée : la partie est notée, rien ne s'applique
    s.event = null; s.pcOpen = false;
    W.worldRecord(s, wc, game, joker);
    checkOver(s, now, effects, ctx);
    return { state: s, effects };
  }

  // le joker n'est qu'un prêt : il ne gagne pas d'XP, ne meurt pas et ne rejoint pas l'équipe
  const me = s.champions[game.champion] || { key: game.champion, level: 1, xp: 0, games: 0, wins: 0, kills: 0, status: 'joker', inARow: 0 };
  s.counters.counted++;
  const n = s.counters.counted;
  const ev = s.event;
  s.event = null;
  s.pcOpen = false;
  const frozen = replay || W.worldFrozen(s); // World Event : ni fatigue ni négligence
  const boost = s.boost || {};
  s.boost = {};

  // Éblouissement : victoire annulée si Flash (id 4) était pris.
  let win = !!game.win;
  let winCounts = win;
  if (ev?.type === 'flash' && win && (game.spells || []).includes(4)) {
    winCounts = false;
    log(s, now, 'event', 'Éblouissement non respecté (Flash pris) : la victoire ne rapporte rien.');
  }
  const POS = { TOP: 'Top', JUNGLE: 'Jungle', MIDDLE: 'Mid', BOTTOM: 'ADC', UTILITY: 'Support' };
  if (ev?.type === 'role' && win && game.position && POS[game.position] && POS[game.position] !== ev.role) {
    winCounts = false;
    log(s, now, 'event', `Rôle imposé non respecté (${POS[game.position]} au lieu de ${ev.role}) : la victoire ne rapporte rien.`);
  }

  me.games++;
  if (win) { me.wins++; s.counters.wins++; } else s.counters.losses++;
  const totalKills = Object.values(game.kills || {}).reduce((a, b) => a + b, 0);
  me.kills += totalKills;
  effects.push({ type: 'result', win, key: me.key, kills: totalKills });
  for (const c of joker ? [] : team(s)) {
    if (c.key === me.key) { c.sinceLastPlayed = 0; c.mood = 'ok'; if (!frozen) c.inARow++; }
    else if (!frozen) { c.sinceLastPlayed++; c.inARow = 0; c.resting = false; }
  }
  log(s, now, win ? 'win' : 'loss', `Partie ${n} : ${win ? 'victoire' : 'défaite'} avec ${champName}${joker ? ' (joker)' : ''} (${totalKills} kill${totalKills > 1 ? 's' : ''}).`, { key: me.key, gameId: game.gameId, ...(game.kda ? { kda: game.kda } : {}) });

  // --- partie de capture ? ---
  let captureGame = false;
  if (n <= r.capture.placementGames) captureGame = true;
  else if (r.capture.lpStep > 0 && game.rankAfter && ladder(game.rankAfter) != null && [420, 440].includes(game.queueId)) {
    const l = ladder(game.rankAfter);
    if (s.counters.captureMilestone == null) s.counters.captureMilestone = (Math.floor(l / r.capture.lpStep) + 1) * r.capture.lpStep;
    if (l >= s.counters.captureMilestone) {
      captureGame = true;
      s.counters.captureMilestone = (Math.floor(l / r.capture.lpStep) + 1) * r.capture.lpStep;
    }
  } else if (winCounts) {
    s.counters.winsSinceCapture++;
    if (s.counters.winsSinceCapture >= r.capture.winsStep) { captureGame = true; s.counters.winsSinceCapture = 0; }
  }

  const owned = new Set(Object.keys(s.champions));
  const catchable = (k) => !owned.has(k) && canCatch(s, k, excluded, ctx);
  const maxLevel = r.levels.enabled && me.level >= r.levels.max;
  const season = r.seasons.enabled ? seasonAt(now) : null;
  const shinyChance = r.shiny.chance * (maxLevel ? r.levels.maxLevelShinyMultiplier : 1) * (season?.shinyMult || 1);

  // --- Lame du roi déchu : le premier adversaire tué que tu n'as jamais eu est capturé d'office, même en défaite ---
  // (les kills sont rangés dans l'ordre où chaque champion est tombé pour la première fois)
  if (s.blade) {
    const k = Object.keys(game.kills || {}).find((x) => game.kills[x] > 0 && !owned.has(x) && !excluded.has(x) && (!ctx.champions || ctx.champions.some((c) => c.key === x)));
    if (k) {
      const shiny = rand(s) < shinyChance;
      const c = addChampion(s, k, { source: 'blade', shiny, build: r.build.inherit ? game.builds?.[k] || null : null, now });
      owned.add(k); s.blade = false; s.counters.bladeUsed = (s.counters.bladeUsed || 0) + 1;
      log(s, now, 'capture', `La Lame du roi déchu capture ${nameOf(ctx, k)}, envoyé ${c.status === 'team' ? 'dans l\'équipe' : 'au PC'} !${shiny ? ' ✨ Shiny !' : ''}`, { key: k });
      effects.push({ type: 'capture', key: k, source: 'blade', shiny, link: c.link });
    } else log(s, now, 'item', 'La Lame du roi déchu n\'a trouvé aucun nouveau champion : elle reste active.');
  }

  // --- Carnet du noyé : les noms écrits sont capturés dès qu'ils tombent, même en défaite ---
  for (const k of (s.drowned || []).filter((x) => game.kills?.[x] > 0)) {
    s.drowned = s.drowned.filter((x) => x !== k);
    if (owned.has(k) || excluded.has(k)) continue;
    const shiny = rand(s) < shinyChance;
    const c = addChampion(s, k, { source: 'list', shiny, build: r.build.inherit ? game.builds?.[k] || null : null, now });
    owned.add(k);
    log(s, now, 'capture', `Le Carnet du noyé capture ${nameOf(ctx, k)}, envoyé ${c.status === 'team' ? 'dans l\'équipe' : 'au PC'} !${shiny ? ' ✨ Shiny !' : ''}`, { key: k });
    effects.push({ type: 'capture', key: k, source: 'list', shiny, link: c.link });
  }

  // --- drops ---
  if (r.drops.enabled && (winCounts || r.drops.onDefeat)) {
    const how = { ev, boost, season };
    const drops = Object.keys(live.caught).filter((k) => live.caught[k] === 'drop');
    for (const k of new Set([...Object.keys(game.kills || {}), ...drops])) {
      const nk = game.kills?.[k] || 0; let hit = drops.includes(k);
      if ((!nk && !hit) || !catchable(k)) continue;
      // un tirage par kill, chacun un peu meilleur que le précédent ; ceux faits pendant la partie ne se refont pas
      let miss = 1;
      for (let i = 0; i < nk; i++) {
        const p = killChance(s, me, i, how); miss *= 1 - p;
        if (!hit && i >= (live.rolled[k] || 0)) hit = rand(s) < p;
      }
      const p = 1 - miss; // chance totale sur la partie
      effects.push({ type: 'dropRoll', key: k, chance: p, success: hit });
      if (hit) {
        const shiny = rand(s) < shinyChance;
        const c = addChampion(s, k, { source: 'drop', shiny, build: r.build.inherit ? game.builds?.[k] || null : null, now });
        owned.add(k);
        log(s, now, 'capture', `Drop ! ${nameOf(ctx, k)} rejoint ${c.status === 'team' ? 'l\'équipe' : 'le PC'} (${Math.round(p * 100)} %).${shiny ? ' ✨ Shiny !' : ''}`, { key: k });
        effects.push({ type: 'capture', key: k, source: 'drop', shiny, link: c.link });
      }
    }
  } else {
    const lost = Object.keys(live.caught).filter((k) => live.caught[k] === 'drop' && catchable(k));
    if (r.drops.enabled && lost.length) log(s, now, 'void', `Sans victoire, ${lost.map((k) => nameOf(ctx, k)).join(' et ')} ${lost.length > 1 ? 's\'échappent' : 's\'échappe'}.`);
  }

  // --- roue de capture ---
  let wheel = null;
  if (captureGame) {
    if (!winCounts && r.capture.lostOnDefeat) {
      log(s, now, 'capture', 'Défaite : pas de roue cette fois.');
      effects.push({ type: 'wheelLost' });
    } else {
      let candidates = r.capture.wheelPool === 'all' ? [] : Object.entries(game.kills || {})
        .filter(([k, nk]) => nk > 0 && catchable(k) && !owned.has(k))
        .map(([k, nk]) => ({ key: k, weight: r.capture.wheelWeighting === 'kills' ? nk + (r.capture.wheelPool === 'mixed' ? 1 : 0) : 1, build: game.builds?.[k] || null, killed: true }));
      if (r.capture.wheelPool !== 'kills') {
        // roulette façon Splinter : on complète avec des champions au hasard
        const have = new Set(candidates.map((c) => c.key));
        const pool = (ctx.champions || []).filter((c) => catchable(c.key) && !owned.has(c.key) && !have.has(c.key));
        const size = Math.max(candidates.length, r.capture.wheelSize);
        while (candidates.length < size && pool.length) {
          const i = Math.floor(rand(s) * pool.length);
          const c = pool.splice(i, 1)[0];
          candidates.push({ key: c.key, weight: 1, build: game.builds?.[c.key] || null });
        }
      }
      if (candidates.length) {
        wheel = { gameId: game.gameId, candidates, shinyChance };
        s.pending.wheels.push(wheel);
        log(s, now, 'capture', `Roue disponible ! (${candidates.length} champion${candidates.length > 1 ? 's' : ''}).`);
        effects.push({ type: 'wheelReady', candidates });
      } else {
        log(s, now, 'capture', 'Aucun champion capturable n\'a été tué : pas de roue cette fois.');
        effects.push({ type: 'wheelEmpty' });
      }
    }
  }

  // --- XP et build imposé ---
  if (!joker && (win || !r.death.onDefeat)) {
    let xp = (win ? r.levels.xpWin : r.levels.xpLoss) + totalKills * r.levels.xpPerKill;
    if (me.build && !me.buildFirstGameDone && r.build.forcedFirstGame > 0 && game.items) {
      const need = (me.build.items || []).filter((i) => i.legendary !== false).slice(0, r.build.forcedFirstGame).map((i) => i.id);
      if (need.length && need.every((id) => game.items.includes(id))) {
        xp += r.build.bonusXp;
        log(s, now, 'build', `Build hérité respecté avec ${champName} : +${r.build.bonusXp} XP.`);
      }
    }
    if (r.classes.enabled && winCounts) {
      const eff = me.held === 'scythe' ? totalKills : effectiveKills(tagsOf(ctx, me.key), game.kills, ctx);
      if (eff) { xp += eff * r.classes.xpPerEffectiveKill; log(s, now, 'level', `${eff} kill${eff > 1 ? 's' : ''} super efficace${eff > 1 ? 's' : ''} : +${eff * r.classes.xpPerEffectiveKill} XP.`, { key: me.key }); effects.push({ type: 'effective', key: me.key, n: eff }); }
    }
    if (ev?.type === 'rival' && winCounts) xp *= 2;
    if (winCounts) {
      gainXp(s, me, xp, now, ctx, effects);
      if (boost.solar) {
        const rest = team(s).filter((c) => c.key !== me.key);
        for (const c of rest) gainXp(s, c, xp, now, ctx, effects);
        log(s, now, 'level', `Éclat solaire : toute l'équipe gagne ${Math.round(xp)} XP.`);
        effects.push({ type: 'solar', keys: rest.map((c) => c.key), xp: Math.round(xp) });
      }
    }
  }
  if (me.build) me.buildFirstGameDone = true;

  // --- mort ---
  // la partie donne aussi une roue : elle tourne d'abord, la mort ne s'annonce qu'après (voir settleFallen)
  const fall = (c, reason) => {
    kill(s, c, now, ctx, effects, reason);
    if (wheel) wheel.fallen = { key: c.key, log: s.log.pop(), effect: effects.pop() };
  };
  if (!win && r.death.onDefeat && joker) log(s, now, 'void', `${champName} n'était qu'un joker : personne ne meurt.`);
  else if (!win && r.death.onDefeat) {
    if (W.worldDeath(s, me, wc)) { /* le World Event a réglé la défaite à sa façon */ }
    else if (me.ice > 0) {
      me.ice--;
      log(s, now, 'item', me.ice ? `La Glace pure protège ${champName} : elle se fissure.` : `La Glace pure protège ${champName}, puis vole en éclats. Il peut de nouveau gagner des niveaux.`, { key: me.key });
      effects.push({ type: 'iceCrack', key: me.key, left: me.ice });
    } else if (me.fragment) {
      me.fragment = false;
      log(s, now, 'item', `Le fragment d'Isolde protège ${champName} de la mort, puis disparaît.`, { key: me.key });
      effects.push({ type: 'fragmentBreak', key: me.key });
    } else if (me.held === 'focusSash') {
      me.held = null;
      log(s, now, 'item', `${champName} tient bon grâce à sa Ceinture Force ! La ceinture se brise.`, { key: me.key });
      effects.push({ type: 'sash', key: me.key });
    } else {
      // un Darkin dévore son coéquipier le plus faible à sa place, une seule fois
      const prey = me.darkin ? team(s).filter((c) => c.key !== me.key && !c.frozen).sort((a, b) => a.level - b.level || a.kills - b.kills)[0] : null;
      if (me.darkin) me.darkin = false;
      if (prey) { effects.push({ type: 'darkin', key: me.key, prey: prey.key }); fall(prey, `dévoré par ${champName}, le Darkin`); }
      else fall(me, 'défaite');
    }
  }
  W.revenantAfterGame(s, me, wc);

  // --- arène : le défi en cours est-il réussi ? ---
  if (s.arena && n > (s.arena.since ?? 0) && winCounts) {
    const ch = s.arena.challenge;
    const ok = ch.type === 'win' || (ch.type === 'kills' && totalKills >= ch.n) || (ch.type === 'class' && tagsOf(ctx, me.key).includes(ch.tag)) || (ch.type === 'level' && me.level >= ch.n);
    if (ok) {
      s.badges.push({ tier: s.arena.tier, at: now, game: n });
      log(s, now, 'badge', `Arène réussie : badge ${s.arena.tier} obtenu !`);
      effects.push({ type: 'badge', tier: s.arena.tier, arena: true });
      s.arena = null;
    }
  }

  reachCamp(s, now, effects);

  // --- rival fantôme ---
  if (s.rival) {
    const mine = height(s);
    const before = s.rival.ladder;
    s.rival.ladder = Math.max(0, Math.round(before + rand(s) * 60 - 22 + (mine != null ? (mine - before) * 0.06 : 0)));
    if (mine != null && before <= mine && s.rival.ladder > mine) { log(s, now, 'event', `Ton rival ${s.rival.name} te dépasse sur la montagne !`); effects.push({ type: 'rival', ahead: true, name: s.rival.name }); }
    else if (mine != null && before > mine && s.rival.ladder <= mine) { log(s, now, 'event', `Tu dépasses ton rival ${s.rival.name} !`); effects.push({ type: 'rival', ahead: false, name: s.rival.name }); }
  }

  // --- event en cours ---
  // Team One : le champion kidnappé est indisponible jusqu'à la prochaine victoire, puis il revient
  if (winCounts) {
    for (const k of Object.values(s.champions)) {
      if (k.status !== 'kidnapped' || k.kidnappedBy) continue; // les prisonniers des World Events ont leurs propres règles
      k.status = team(s).length < r.team.size ? 'team' : 'pc'; k.rescued = true; s.counters.rescued = (s.counters.rescued || 0) + 1;
      log(s, now, 'event', `${nameOf(ctx, k.key)} est libéré de la Team One !`);
      effects.push({ type: 'rescued', key: k.key });
    }
  } else if (ev?.type === 'teamRocket' && s.champions[ev.key]?.status === 'kidnapped') log(s, now, 'event', `${nameOf(ctx, ev.key)} reste prisonnier de la Team One : gagne une partie pour le libérer.`);

  // --- World Event ---
  W.worldCaptives(s, now, ctx, effects);
  if (!replay) W.worldAfterGame(s, { me, win, joker: !!joker, game, ...wc });

  // --- négligence et obéissance ---
  const calm = frozen || W.worldFrozen(s); // l'event vient peut-être d'arriver
  if (r.neglect.enabled && !calm) {
    for (const c of team(s)) {
      if (c.sinceLastPlayed >= r.neglect.leaveAfter) {
        c.status = 'gone';
        log(s, now, 'neglect', `${nameOf(ctx, c.key)} a été négligé ${c.sinceLastPlayed} parties : il s'en va.`, { key: c.key });
        effects.push({ type: 'gone', key: c.key });
      } else if (c.sinceLastPlayed >= r.neglect.warnAfter && c.mood !== 'angry') {
        c.mood = 'angry';
        log(s, now, 'neglect', `${nameOf(ctx, c.key)} n'est pas content : ${r.neglect.leaveAfter - c.sinceLastPlayed} partie(s) avant qu'il parte.`, { key: c.key });
      }
    }
  }
  if (r.obedience.enabled && !calm && me.status === 'team' && me.inARow >= r.obedience.maxInARow) {
    me.resting = true;
    me.inARow = 0;
    log(s, now, 'obedience', `${champName} est fatigué après ${r.obedience.maxInARow} parties d'affilée : il n'obéira pas à la prochaine.`, { key: me.key });
  }

  // --- pension ---
  if (r.pension.enabled) {
    const pen = Object.values(s.champions).filter((c) => c.status === 'pension');
    if (pen.length) {
      s.counters.pensionTicks++;
      if (s.counters.pensionTicks % r.pension.levelEvery === 0) for (const c of pen) levelUp(s, c, now, ctx, effects);
      if (pen.length >= 2 && s.counters.pensionTicks % r.pension.eggEvery === 0) {
        const tags = new Set(pen.flatMap((c) => ctx.champions?.find((x) => x.key === c.key)?.tags || []));
        const pool = (ctx.champions || []).filter((c) => catchable(c.key) && !owned.has(c.key) && c.tags?.some((t) => tags.has(t)));
        if (pool.length) {
          const egg = pick(s, pool);
          const c = addChampion(s, egg.key, { source: 'egg', shiny: rand(s) < shinyChance, now });
          owned.add(egg.key);
          log(s, now, 'capture', `Un œuf a éclos à la pension : ${egg.name} !${c.shiny ? ' ✨ Shiny !' : ''}`, { key: egg.key });
          effects.push({ type: 'capture', key: egg.key, source: 'egg', shiny: c.shiny, link: c.link });
        }
      }
    } else s.counters.pensionTicks = 0;
  }

  checkOver(s, now, effects, ctx);

  // --- nouvel event ---
  const drawn = s.status === 'active' && !replay && r.events.enabled && !s.world && !frozen ? W.worldRolls(s, season, ctx) : null;
  if (drawn) W.worldStart(s, drawn, now, ctx, effects);
  // pendant un World Event, aucun autre event ne tombe
  else if (s.status === 'active' && !replay && W.worldQuiet(s) && !frozen && r.events.enabled && r.events.pool.length) {
    const due = W.smallDue(s); // un petit event est garanti quelques parties après chaque World Event
    if (due || rand(s) < r.events.chance * (season?.eventMult || 1)) rollEvent(s, now, ctx, effects, due);
  }

  return { state: s, effects };
}

// events désactivés pour l'instant, même dans les runs déjà commencées
const DISABLED_EVENTS = ['flash'];
function rollEvent(s, now, ctx, effects, sure = false) {
  const season = s.rules.seasons.enabled ? seasonAt(now) : null;
  const base = s.rules.events.pool.filter((t) => !DISABLED_EVENTS.includes(t));
  const pool = season?.noNegative ? base.filter((t) => !NEGATIVE_EVENTS.includes(t)) : season?.id === 'rocket' ? [...base, 'teamRocket'] : base;
  if (!pool.length) return;
  for (let left = [...pool]; left.length;) { // garanti : si celui-ci n'a personne à toucher, on en tire un autre
    const type = pick(s, left);
    if (triggerEvent(s, type, now, ctx, effects) || !sure) return;
    left = left.filter((t) => t !== type);
  }
}
// déclenche un petit event ; faux s'il n'a rien pu faire
function triggerEvent(s, type, now, ctx, effects) {
  const n = effects.length;
  if (type === 'market') W.marketStart(s, { now, ctx, effects, excluded: new Set(ctx.excluded || []) });
  else runEvent(s, type, now, ctx, effects);
  if (effects.length === n) return false;
  s.smallSince = true; // un World Event peut de nouveau arriver
  return true;
}
function runEvent(s, type, now, ctx, effects) {
  const def = EVENTS[type];
  if (!def) return;
  if (NEGATIVE_EVENTS.includes(type) && s.bag.repel > 0) {
    s.bag.repel--;
    log(s, now, 'event', `La Repousse a éloigné l'event ${def.name} !`);
    effects.push({ type: 'event', event: { type: 'repel', name: 'Repousse', text: `L'event ${def.name} a été évité.` } });
    return;
  }
  let text;
  const ev = { type, name: def.name };
  if (type === 'teamRocket') {
    const t = team(s).filter((c) => !c.fragment && !c.frozen); // un fragment d'Isolde protège de tout kidnapping
    if (team(s).length < 2 || !t.length) return; // ne pas finir une run sur un kidnapping
    const c = pick(s, t);
    c.status = 'kidnapped';
    ev.key = c.key;
    text = def.text(nameOf(ctx, c.key));
  } else if (type === 'pc') { s.pcOpen = true; text = def.text(); }
  else if (type === 'role') { ev.role = pick(s, ROLES); text = def.text(ev.role); }
  else if (type === 'candy') {
    const t = team(s).filter((c) => c.level < levelCap(s, c) && !(c.ice > 0));
    if (!t.length) return;
    const c = pick(s, t);
    levelUp(s, c, now, ctx, effects);
    text = def.text(nameOf(ctx, c.key));
    log(s, now, 'event', `${def.name} : ${text}`);
    effects.push({ type: 'event', event: { ...ev, text } });
    return; // effet immédiat, pas d'event en attente
  } else if (type === 'gift') {
    const common = Object.keys(ITEMS).filter((k) => k !== 'focusSash' && !ITEMS[k].legendary);
    const item = rand(s) < 0.08 ? 'focusSash' : pick(s, common);
    s.bag[item] = (s.bag[item] || 0) + 1;
    text = def.text(ITEMS[item].name);
    log(s, now, 'event', `${def.name} : ${text}`);
    effects.push({ type: 'event', event: { ...ev, text } });
    return;
  } else text = def.text();
  ev.text = text;
  s.event = ev;
  log(s, now, 'event', `${def.name} : ${text}`);
  effects.push({ type: 'event', event: ev });
}

/**
 * Roue joker de la sélection : tous les champions jouables de l'équipe sont bannis ou déjà pris.
 * pool = clés des champions autorisés (bon poste, ni bannis, ni pris, pas déjà dans la run).
 * Le champion tiré peut être joué pour cette partie uniquement.
 */
export function spinJoker(state, { pool, position = '', selId = null, now = Date.now(), ctx = {}, size = 10 } = {}) {
  const s = clone(state);
  if (s.status !== 'active') throw new RuleError('Pas de run en cours.');
  const left = (pool || []).filter((k) => !s.champions[k]);
  if (!left.length) throw new RuleError('Aucun champion disponible pour la roue joker.');
  const candidates = [];
  while (candidates.length < size && left.length) candidates.push(left.splice(Math.floor(rand(s) * left.length), 1)[0]);
  const key = pick(s, candidates);
  s.joker = { key, position, selId, at: now };
  log(s, now, 'event', `Roue joker : tous tes champions sont bannis ou pris. ${nameOf(ctx, key)} te dépanne pour cette partie.`, { key });
  return { state: s, effects: [{ type: 'joker', key, candidates, position }] };
}

// un champion tombé attend que sa roue tourne pour que sa mort soit annoncée
export const hasFallen = (s) => s.pending.wheels.some((w) => w.fallen);
function settleFallen(s, w, now, effects, ctx) {
  if (w.fallen && s.champions[w.fallen.key]?.status === 'dead') { // un objet a pu le ramener entre-temps
    log(s, now, w.fallen.log.type, w.fallen.log.msg, w.fallen.log.data);
    effects.push({ ...w.fallen.effect, afterWheel: true });
  }
  checkOver(s, now, effects, ctx);
  return { state: s, effects };
}

export function spinWheel(state, { now = Date.now(), ctx = {}, choose = null } = {}) {
  const s = clone(state);
  const w = s.pending.wheels[0];
  if (w && choose != null) {
    if (!(s.bag.honorBall > 0)) throw new RuleError('Il te faut une Honor Ball pour choisir.');
    if (!w.candidates.some((c) => c.key === choose)) throw new RuleError('Ce champion n\'est pas sur la roue.');
  }
  s.pending.wheels.shift();
  if (!w) throw new RuleError('Aucune roue en attente.');
  const owned = new Set(Object.keys(s.champions));
  const ex = new Set(s.rules.multiplayer.exclusive ? ctx.excluded || [] : []);
  const cands = w.candidates.filter((c) => !owned.has(c.key) && !ex.has(c.key));
  if (!cands.length) {
    log(s, now, 'capture', 'Tous les champions de la roue ont été pris entre-temps.');
    return settleFallen(s, w, now, [{ type: 'wheelEmpty' }], ctx);
  }
  let won = weighted(s, cands);
  if (choose != null) {
    won = cands.find((c) => c.key === choose) || won;
    s.bag.honorBall--; s.counters.honorUsed = (s.counters.honorUsed || 0) + 1;
    log(s, now, 'item', `Honor Ball utilisée sur ${nameOf(ctx, won.key)}.`);
  }
  const shiny = rand(s) < (w.shinyChance ?? s.rules.shiny.chance);
  const c = addChampion(s, won.key, { source: 'wheel', shiny, build: s.rules.build.inherit ? won.build : null, now });
  log(s, now, 'capture', `La roue désigne ${nameOf(ctx, won.key)} : capturé et envoyé ${c.status === 'team' ? 'dans l\'équipe' : 'au PC'} !${shiny ? ' ✨ Shiny !' : ''}`, { key: won.key });
  return settleFallen(s, w, now, [{ type: 'wheelSpun', candidates: cands, result: won.key, chosen: choose != null }, { type: 'capture', key: won.key, source: 'wheel', shiny, link: c.link }], ctx);
}

// Lien d'âme : un champion d'un autre joueur est mort, le nôtre au même rang meurt aussi.
export function linkedDeath(state, link, from, { now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const effects = [];
  if (!s.rules.multiplayer.soulLink) return { state: s, effects };
  const c = Object.values(s.champions).find((x) => x.link === link && isAlive(x));
  if (c) {
    kill(s, c, now, ctx, effects, `lien d'âme avec ${from}`);
    effects[effects.length - 1].linked = true; // ne pas re-propager
    checkOver(s, now, effects, ctx);
  }
  return { state: s, effects };
}

function trackRank(s, rank, now, effects, inGame = false) {
  s.lastRank = rank;
  const t = TIERS.indexOf(rank.tier);
  if (t < 0) return;
  const best = s.bestTier == null ? -1 : TIERS.indexOf(s.bestTier);
  if (t > best) {
    if (best >= 0 && s.climb === 'ranked') openCamp(s, t, now, effects, s.counters.counted + (inGame ? 1 : 0));
    s.bestTier = rank.tier;
  }
}

// ---------- la montée : aux victoires (Casu) ou au rang ----------
const height = (s) => (s.climb === 'ranked' ? ladder(s.lastRank) : winHeight(s.counters.wins));
// Nouveau camp atteint : son arène s'ouvre, ou son badge tombe si les arènes sont coupées.
// Un camp déjà fêté dans l'autre façon de grimper ne l'est pas deux fois.
function openCamp(s, t, now, effects, since) {
  const tier = TIERS[t]; const name = TIER_FR[tier];
  if (s.arena?.tier === tier || s.badges.some((b) => b.tier === tier)) return;
  if (s.rules.arenas.enabled) {
    if (s.arena) { s.badges.push({ tier: s.arena.tier, at: now, game: s.counters.counted }); effects.push({ type: 'badge', tier: s.arena.tier }); } // l'arène précédente est validée d'office
    s.arena = { tier, since, challenge: arenaChallenge(s, t) };
    log(s, now, 'badge', `Arène ${name} : ${s.arena.challenge.text}`);
    effects.push({ type: 'arena', tier, challenge: s.arena.challenge });
  } else {
    s.badges.push({ tier, at: now, game: since });
    log(s, now, 'badge', `Nouveau badge : ${name} !`);
    effects.push({ type: 'badge', tier });
  }
}
// après une partie : les victoires ont-elles mené à un nouveau camp ?
function reachCamp(s, now, effects) {
  const t = winTier(s.counters.wins);
  if (t <= s.campBest) return;
  s.campBest = t;
  if (s.climb === 'wins') openCamp(s, t, now, effects, s.counters.counted);
}
// Change la façon de grimper. Les camps déjà dépassés n'ouvrent pas d'arène, et le rival garde son écart avec toi.
function switchClimb(s, mode) {
  const was = height(s);
  s.climb = mode;
  s.campBest = Math.max(s.campBest ?? -1, winTier(s.counters.wins));
  const mine = height(s);
  if (s.rival && mine != null) s.rival.ladder = Math.max(0, Math.round(mine + (was == null ? 100 : Math.max(-300, Math.min(300, s.rival.ladder - was)))));
}
export function setClimb(state, mode) {
  if (!['wins', 'ranked'].includes(mode)) throw new RuleError('Façon de grimper inconnue.');
  const s = clone(state);
  if (s.climb !== mode) switchClimb(s, mode);
  return { state: s, effects: [] };
}

function arenaChallenge(s, tierIndex) {
  const opts = [{ type: 'win', text: 'Gagne une partie pour obtenir le badge.' }, { type: 'kills', n: 5 + tierIndex, text: `Gagne une partie avec au moins ${5 + tierIndex} kills.` }];
  const tags = [...new Set(team(s).flatMap((c) => c.tags || []))];
  const classes = Object.keys(CLASS_BEATS);
  const tag = classes[Math.floor(rand(s) * classes.length)];
  opts.push({ type: 'class', tag, text: `Gagne une partie avec un ${CLASS_FR[tag]}.` });
  if (tierIndex >= 4) opts.push({ type: 'level', n: Math.min(10, tierIndex + 1), text: `Gagne avec un champion de niveau ${Math.min(10, tierIndex + 1)} ou plus.` });
  return opts[Math.floor(rand(s) * opts.length)];
}

// ---------- progression de dresseur ----------
export const trainerLevel = (s) => Object.values(s.champions).reduce((n, c) => n + (c.level || 0), 0);
export function trainerProgress(s, now = Date.now()) {
  const effects = [];
  if (!s.rules.trainer?.enabled || s.status === 'starter') return effects;
  s.trainerClaimed ||= [];
  const total = trainerLevel(s);
  for (const r of TRAINER_REWARDS) {
    if (total < r.at || s.trainerClaimed.includes(r.at)) continue;
    s.trainerClaimed.push(r.at);
    s.bag[r.item] = (s.bag[r.item] || 0) + (r.n || 1);
    log(s, now, 'item', `Progression de dresseur ${r.at} : « ${r.title} » ! Tu reçois ${r.n ? r.n + ' × ' : ''}${ITEMS[r.item].name}.`);
    effects.push({ type: 'trainerReward', at: r.at, title: r.title, item: r.item, itemName: ITEMS[r.item].name, n: r.n || 1 });
  }
  return effects;
}

// champion favori : photo de profil et petit perso sur la montagne
export function setFavorite(state, key) {
  const s = clone(state);
  if (key != null && !s.champions[key]) throw new RuleError('Champion inconnu.');
  s.favorite = key == null || s.favorite === key ? null : key;
  return { state: s, effects: [] };
}
// fond du profil : un splashart parmi les skins d'un de ses champions (null : suit le favori)
export function setBackdrop(state, key, num) {
  const s = clone(state);
  if (key == null) { s.backdrop = null; return { state: s, effects: [] }; }
  const c = s.champions[key];
  if (!c || ['traded', 'gone'].includes(c.status)) throw new RuleError('Champion inconnu.');
  // le skin d'évolution se calcule dans l'interface : un champion évolué peut donc en porter un hors de sa liste
  if (!Number.isInteger(num) || num < 0 || num > 999 || (num !== 0 && !c.stage && c.skin !== num && !(c.skins || []).includes(num))) throw new RuleError('Skin non obtenu.');
  s.backdrop = { key, num };
  return { state: s, effects: [] };
}
export function setSkin(state, key, num) {
  const s = clone(state);
  const c = s.champions[key];
  if (!c) throw new RuleError('Champion inconnu.');
  const n = num == null ? null : Number(num);
  if (n != null && n !== 0 && !(c.skins || []).includes(n)) throw new RuleError('Skin non obtenu.');
  c.skin = n;
  return { state: s, effects: [] };
}

// ---------- mode Casu ----------
export function casuGoal(s, goal) {
  const cs = Object.values(s.champions);
  const v = { wins: s.counters.wins, captures: Math.max(0, cs.length - 1), kills: cs.reduce((n, c) => n + (c.kills || 0), 0), evolved: cs.filter((c) => c.stage > 0).length, winners: cs.filter((c) => c.wins > 0).length }[goal.type] ?? 0;
  return Math.min(v, goal.n);
}
export function casuProgress(s, now = Date.now()) {
  const effects = [];
  if (!s.rules.casu?.enabled || s.status !== 'active') return effects;
  s.casuDone ||= [];
  const lv = s.account?.level || 0;
  for (const st of CASU_STEPS) {
    if (s.casuDone.includes(st.lv)) continue;
    if (lv < st.lv || casuGoal(s, st.goal) < st.goal.n) break; // les étapes se valident dans l'ordre
    s.casuDone.push(st.lv);
    s.bag[st.item] = (s.bag[st.item] || 0) + 1;
    log(s, now, 'badge', `Étape Casu « ${st.name} » validée ! Tu reçois : ${ITEMS[st.item].name}.`);
    effects.push({ type: 'casuStep', lv: st.lv, name: st.name, item: st.item, itemName: ITEMS[st.item].name });
  }
  return effects;
}
// Rang lu en direct dans le client, hors fin de partie : la montagne suit même quand le suivi est en pause.
// waiting : une partie attend encore ses kills, elle ne doit pas valider une arène ouverte entre-temps.
export function syncRank(state, rank, { now = Date.now(), waiting = false } = {}) {
  const s = clone(state); const effects = []; const was = s.lastRank;
  if (s.status !== 'active' || ladder(rank) == null || (was && was.tier === rank.tier && was.division === rank.division && was.leaguePoints === rank.leaguePoints)) return null;
  trackRank(s, rank, now, effects, waiting);
  return { state: s, effects };
}
export function setAccountLevel(state, level) {
  const s = clone(state);
  s.account = { level: Number(level) || 0 };
  return { state: s, effects: [] };
}

// ---------- rivaux choisis dans la liste d'amis (1 ou 2) ----------
export function setFriendRivals(state, list) {
  const s = clone(state);
  const prev = new Map((s.friendRivals || []).map((f) => [f.puuid, f]));
  const seen = new Set();
  s.friendRivals = (Array.isArray(list) ? list : []).filter((f) => f && f.puuid && !seen.has(f.puuid) && seen.add(f.puuid)).slice(0, 2)
    .map((f) => ({ puuid: String(f.puuid), name: String(f.name || 'Ami').slice(0, 40), icon: Number(f.icon) || null, rank: prev.get(f.puuid)?.rank || null, ladder: prev.get(f.puuid)?.ladder ?? null }));
  return { state: s, effects: [] };
}
export function updateFriendRanks(state, ranks, now = Date.now()) {
  const s = clone(state); const effects = [];
  const mine = s.climb === 'ranked' ? ladder(s.lastRank) : null; // des victoires ne dépassent pas un rang
  for (const f of s.friendRivals || []) {
    if (!(f.puuid in (ranks || {}))) continue;
    const r = ranks[f.puuid]; const before = f.ladder; const after = r ? ladder(r) : null;
    const fmt = (x) => (x ? `${TIER_FR[x.tier] || x.tier}${['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x.tier) ? '' : ` ${x.division}`} ${x.leaguePoints} LP` : null);
    if (after != null && before != null && before !== after) effects.push({ type: 'friendRank', name: f.name, up: before == null || after > before, from: fmt(f.rank), to: fmt(r) });
    f.rank = r || null; f.ladder = after;
    if (mine != null && before != null && after != null) {
      if (before <= mine && after > mine) { log(s, now, 'event', `${f.name} te dépasse sur la montagne !`); effects.push({ type: 'rival', ahead: true, name: f.name }); }
      else if (before > mine && after <= mine) { log(s, now, 'event', `Tu dépasses ${f.name} !`); effects.push({ type: 'rival', ahead: false, name: f.name }); }
    }
  }
  return { state: s, effects };
}

// ---------- échanges entre joueurs ----------
export function canTrade(s, key) {
  const c = s.champions[key];
  if (c?.corrupted) return 'Un champion corrompu ne peut pas être échangé.';
  const lock = W.worldLock(s, key);
  if (lock) return lock;
  if (!c || !['team', 'pc', 'pension'].includes(c.status)) return 'Ce champion ne peut pas être échangé.';
  const alive = Object.values(s.champions).filter((x) => ['team', 'pc', 'pension'].includes(x.status));
  if (alive.length <= 1) return 'Impossible d\'échanger ton dernier champion.';
  return null;
}
export function tradeSwap(state, outKey, incoming, { from = '?', now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const err = canTrade(s, outKey);
  if (err) throw new RuleError(err);
  if (s.champions[incoming.key]) throw new RuleError('Tu possèdes déjà ce champion.');
  const out = s.champions[outKey];
  const wasTeam = out.status === 'team';
  out.status = 'traded';
  delete s.before; // un échange ne s'annule pas avec le Sablier brisé
  if (s.favorite === outKey) s.favorite = null;
  const c = addChampion(s, incoming.key, { source: 'trade', shiny: !!incoming.shiny, now, level: Math.max(1, Math.min(s.rules.levels.max, incoming.level || 1)) });
  if (wasTeam && c.status !== 'team') c.status = 'team';
  stageFor(s, c);
  log(s, now, 'capture', `Échange avec ${from} : ${nameOf(ctx, outKey)} contre ${nameOf(ctx, incoming.key)} (niv. ${c.level}).`, { key: incoming.key });
  return { state: s, effects: [{ type: 'capture', key: incoming.key, source: 'trade', shiny: c.shiny, link: c.link }] };
}

export function updateRules(state, patch) {
  const s = clone(state);
  s.rules = mergeRules(s.rules, patch);
  const c = s.rules.capture; const whole = (v, min, max) => Math.max(min, Math.min(max, Math.round(v) || 0));
  c.placementGames = whole(c.placementGames, 0, 50); c.winsStep = whole(c.winsStep, 1, 50); c.lpStep = whole(c.lpStep, 0, 1000);
  if (!c.lpStep) s.counters.captureMilestone = null; // on compte de nouveau en victoires
  return { state: s, effects: [] };
}

// Résumé public pour le salon multijoueur.
export function publicView(s) {
  return {
    trainer: s.trainer,
    status: s.status,
    counters: s.counters,
    bestTier: s.bestTier,
    lastRank: s.lastRank,
    badges: s.badges,
    event: s.event,
    world: W.publicWorld(s),
    conquest: s.conquest || null,
    favorite: s.favorite || null,
    backdrop: s.backdrop || null,
    trainerLevel: trainerLevel(s),
    champions: Object.values(s.champions).map(({ key, status, level, stage, shiny, link, source, games, wins, kills, mood, nickname, epitaph, ribbons, corrupted, fragment, kidnappedBy, exiled, skin, skins, inARow, rescued, sinceLastPlayed, ascended }) =>
      ({ key, status, level, stage, shiny, link, source, games, wins, kills, mood, nickname, epitaph, ribbons, corrupted: !!corrupted, fragment: !!fragment, kidnappedBy: kidnappedBy || null, exiled: !!exiled, skin: skin ?? null, skins: skins || [], inARow: inARow || 0, rescued: !!rescued, sinceLastPlayed: sinceLastPlayed || 0, ascended: !!ascended })),
  };
}

// ---------- sac ----------
// pourquoi la Capsule Technique ne marche pas sur ce champion (null si elle marche)
export function buildLock(c) {
  if (!c || !isAlive(c)) return 'Choisis un champion en vie.';
  return c.build && (c.build.items?.length || c.build.runes) ? 'Ce champion a déjà un build.' : null;
}
export function useItem(state, item, { key = null, key2 = null, choice = null, skins = null, build = null, now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const effects = [];
  if (item === 'skinTicket') {
    const c = s.champions[key];
    if (!c) throw new RuleError('Champion inconnu.');
    if (!(c.skinTickets > 0)) throw new RuleError('Ce champion n\'a pas de Ticket skin.');
    c.skins ||= [];
    const all = (Array.isArray(skins) ? skins : []).filter((x) => Number.isInteger(x?.num) && x.num > 0).map((x) => ({ num: x.num, name: String(x.name || '').slice(0, 80) }));
    const cands = all.filter((x) => !c.skins.includes(x.num));
    if (!cands.length) throw new RuleError('Ce champion a déjà tous ses skins.');
    const won = cands[Math.floor(rand(s) * cands.length)];
    c.skins.push(won.num); c.skin = won.num; c.skinTickets--;
    log(s, now, 'item', `Ticket skin : ${nameOf(ctx, key)} obtient le skin « ${won.name} » !`, { key });
    return { state: s, effects: [{ type: 'skinWon', key, candidates: cands.slice(0, 40), result: won }] };
  }
  if (item === 'unequip') {
    const c = s.champions[key];
    if (!c?.held) throw new RuleError('Ce champion ne tient rien.');
    s.bag[c.held] = (s.bag[c.held] || 0) + 1;
    log(s, now, 'item', `${ITEMS[c.held].name} retiré à ${nameOf(ctx, key)}.`);
    c.held = null;
    return { state: s, effects: [{ type: 'item', item: 'unequip' }] };
  }
  if (!ITEMS[item]) throw new RuleError('Objet inconnu.');
  if (!(s.bag[item] > 0)) throw new RuleError(`Tu n'as plus de ${ITEMS[item].name}.`);
  if (item === 'hourglass') return rewind(s, now);
  if (s.status !== 'active') throw new RuleError('Pas de run en cours.');
  if (W.useWorldItem(s, item, { key, key2, choice }, { now, ctx, effects })) {
    s.bag[item]--;
    effects.unshift({ type: 'item', item, key, key2, choice });
    checkOver(s, now, effects, ctx);
    return { state: s, effects };
  }
  if (ITEMS[item].held) {
    const c = s.champions[key];
    if (!c || !isAlive(c)) throw new RuleError('Choisis un champion en vie.');
    if (c.held) s.bag[c.held] = (s.bag[c.held] || 0) + 1;
    c.held = item;
    s.bag[item]--;
    log(s, now, 'item', `${nameOf(ctx, key)} tient maintenant : ${ITEMS[item].name}.`);
    return { state: s, effects: [{ type: 'item', item }] };
  }
  if (item === 'superBall') {
    if (s.boost.superBall) throw new RuleError('Une Super Ball est déjà active.');
    s.boost.superBall = true;
    log(s, now, 'item', 'Super Ball active : drops doublés à la prochaine partie.');
  } else if (item === 'ruinedBlade') {
    if (s.blade) throw new RuleError('Une Lame du roi déchu est déjà active.');
    s.blade = true;
    log(s, now, 'item', 'Lame du roi déchu activée : le premier adversaire tué que tu n\'as jamais eu sera capturé d\'office.');
  } else if (item === 'candy') {
    const c = s.champions[key];
    if (!c || !isAlive(c)) throw new RuleError('Choisis un champion en vie.');
    if (c.level >= levelCap(s, c)) throw new RuleError('Ce champion est déjà au niveau maximum.');
    if (c.ice > 0) throw new RuleError('Ce champion est gelé dans la Glace pure : il ne peut pas gagner de niveau.');
    log(s, now, 'item', `Super Bonbon donné à ${nameOf(ctx, key)}.`);
    levelUp(s, c, now, ctx, effects);
  } else if (item === 'buildDisc') {
    const c = s.champions[key];
    const why = buildLock(c); if (why) throw new RuleError(why);
    if (!build?.items?.length && !build?.runes) throw new RuleError('Aucun build trouvé pour ce champion.');
    c.build = build; c.buildFirstGameDone = false;
    log(s, now, 'item', `Capsule Technique : ${nameOf(ctx, key)} apprend un build${build.from ? ` (${build.from})` : ''}.`, { key });
  } else throw new RuleError(`${ITEMS[item].name} s'utilise automatiquement.`);
  s.bag[item]--;
  effects.unshift({ type: 'item', item });
  return { state: s, effects };
}

// Sablier brisé : revient juste avant la dernière partie. Le rang, le journal et les succès restent.
function rewind(s, now) {
  if (!s.before) throw new RuleError('Aucune partie à annuler : il faut avoir joué au moins une partie avec le Sablier dans ton sac, sans échange depuis.');
  if (s.world?.type === 'conquest' || s.before.world?.type === 'conquest') throw new RuleError('Impossible pendant la Conquête de Noxus : tes amis en dépendent.');
  const { before } = s;
  const back = { ...before, log: s.log, processed: s.processed, lastRank: s.lastRank, bestTier: s.bestTier, climb: s.climb, campBest: s.campBest, badges: s.badges, arena: s.arena, achievements: s.achievements, account: s.account, friendRivals: s.friendRivals, rules: s.rules, rng: s.rng };
  back.bag.hourglass = Math.max(0, (back.bag.hourglass || 0) - 1);
  log(back, now, 'item', 'Le Sablier brisé se retourne : ta dernière partie n\'a jamais eu lieu.');
  return { state: back, effects: [{ type: 'item', item: 'hourglass' }, { type: 'rewind' }] };
}

// Le joueur répond à une décision du World Event en cours : { keys } | { op } | { skip: true }
export function worldAnswer(state, p = {}, { now = Date.now(), ctx = {} } = {}) {
  let s = clone(state); const effects = [];
  if (s.status !== 'active') throw new RuleError('Pas de run en cours.');
  s = W.answerWorld(s, p, { now, ctx, effects, excluded: new Set(s.rules.multiplayer.exclusive ? ctx.excluded || [] : []) });
  checkOver(s, now, effects, ctx);
  return { state: s, effects };
}

// Étendard de Noxus : un ami nous prête un champion pour une partie.
export function receiveLoan(state, { key, from }, { now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  if (s.status !== 'active' || !key || s.champions[key]) return null;
  s.joker = { key, lent: true, from, at: now };
  log(s, now, 'event', `${from} te prête ${nameOf(ctx, key)} pour une partie. Personne ne meurt si tu perds.`, { key });
  return { state: s, effects: [{ type: 'loan', key, from }] };
}

// ---------- console dev ----------
// Actions de test : contournent les règles, pour essayer l'app et l'overlay.
export function dev(state, action, p = {}, { now = Date.now(), ctx = {} } = {}) {
  let s = clone(state);
  const effects = [];
  const c = p.key ? s.champions[p.key] : null;
  const need = () => { if (!c) throw new RuleError('Champion introuvable dans la run.'); return c; };
  switch (action) {
    case 'account': s.account = { level: Math.max(1, Math.min(500, Number(p.n) || 1)) }; break;
    case 'arenaWin': if (!s.arena) throw new RuleError('Aucune arène en cours.'); s.badges.push({ tier: s.arena.tier, at: now, game: s.counters.counted }); effects.push({ type: 'badge', tier: s.arena.tier, arena: true }); log(s, now, 'badge', `Arène ${s.arena.tier} validée (console).`); s.arena = null; break;
    case 'wins': s.counters.wins = Math.max(0, s.counters.wins + (Number(p.n) || 1)); reachCamp(s, now, effects); break;
    case 'rival': if (s.rival) s.rival.ladder = Math.max(0, s.rival.ladder + (Number(p.lp) || 100)); break;
    case 'kill': if (!isAlive(need())) throw new RuleError('Déjà mort.'); kill(s, c, now, ctx, effects, 'console dev'); checkOver(s, now, effects, ctx); break;
    case 'revive': need().status = slotsUsed(s) < s.rules.team.size ? 'team' : 'pc'; c.diedAt = null; c.kidnappedBy = null; c.kidnapLeft = 0; c.corrupted = false; c.spectre = false; c.frozen = false; c.exiled = false; c.revenantLeft = 0; if (s.status === 'over') s.status = 'active'; log(s, now, 'dev', `${nameOf(ctx, c.key)} ressuscité (console).`); break;
    case 'levelUp': for (let i = 0; i < (p.n || 1); i++) levelUp(s, need(), now, ctx, effects); break;
    case 'xp': gainXp(s, need(), Number(p.n) || 50, now, ctx, effects); break;
    case 'add': {
      if (!p.key || s.champions[p.key]) throw new RuleError('Champion invalide ou déjà possédé.');
      const n = addChampion(s, p.key, { source: p.source || 'drop', shiny: !!p.shiny, now });
      if (s.status === 'starter') { s.status = 'active'; s.pending.starter = null; }
      log(s, now, 'capture', `${nameOf(ctx, p.key)} ajouté (console).${n.shiny ? ' ✨' : ''}`, { key: p.key });
      effects.push({ type: 'capture', key: p.key, source: n.source, shiny: n.shiny, link: n.link });
      break;
    }
    case 'remove': need(); delete s.champions[p.key]; if (s.favorite === p.key) s.favorite = null; break;
    case 'shiny': need().shiny = !c.shiny; break;
    case 'ticket': { const x = need(); x.skinTickets = (x.skinTickets || 0) + Math.max(1, Math.min(10, p.n || 1)); break; }
    case 'giveSkin': {
      const x = need(); const n = Number(p.n);
      if (!Number.isInteger(n) || n < 0 || n > 500) throw new RuleError('Skin invalide.');
      x.skins ||= []; if (n > 0 && !x.skins.includes(n)) x.skins.push(n); x.skin = n; break;
    }
    case 'rank': {
      const cur = ladder(s.lastRank) ?? 1200;
      const next = fromLadder(cur + (Number(p.lp) || 0));
      trackRank(s, next, now, effects);
      log(s, now, 'dev', `Rang : ${next.tier} ${next.division} ${next.leaguePoints} LP (console).`);
      break;
    }
    case 'mist': mistDev(s, p, { now, ctx, effects }); checkOver(s, now, effects, ctx); break;
    case 'world': s = W.worldDev(s, p, { now, ctx, effects, excluded: new Set(ctx.excluded || []) }); checkOver(s, now, effects, ctx); break;
    case 'event': if (!EVENTS[p.type]) throw new RuleError('Event inconnu.'); triggerEvent(s, p.type, now, ctx, effects); break;
    case 'clearEvent': if (s.event?.type === 'pc') s.pcOpen = false; if (s.event?.type === 'teamRocket' && s.champions[s.event.key]?.status === 'kidnapped') s.champions[s.event.key].status = team(s).length < s.rules.team.size ? 'team' : 'pc'; s.event = null; break;
    case 'give': if (!ITEMS[p.item]) throw new RuleError('Objet inconnu.'); s.bag[p.item] = (s.bag[p.item] || 0) + (Number(p.n) || 1); break;
    case 'pc': s.pcOpen = !s.pcOpen; break;
    case 'neglect': need().sinceLastPlayed = Number(p.n) || s.rules.neglect.warnAfter; c.mood = c.sinceLastPlayed >= s.rules.neglect.warnAfter ? 'angry' : 'ok'; break;
    case 'rest': need().resting = !c.resting; break;
    case 'wheel': {
      const pool = (ctx.champions || []).filter((x) => !s.champions[x.key]).map((x) => x.key);
      const size = s.rules.capture.wheelPool === 'kills' ? 4 : s.rules.capture.wheelSize || 12;
      const cands = Array.from({ length: Math.min(size, pool.length) }, (_, i) => pool.splice(Math.floor(rand(s) * pool.length), 1)[0])
        .map((k, i) => (i < 3 ? { key: k, weight: 2 + Math.floor(rand(s) * 3), build: null, killed: true } : { key: k, weight: 1, build: null }));
      s.pending.wheels.push({ gameId: 'dev', candidates: cands, shinyChance: s.rules.shiny.chance });
      effects.push({ type: 'wheelReady', candidates: cands });
      break;
    }
    default: throw new RuleError('Action inconnue.');
  }
  return { state: s, effects };
}

// Met à niveau une run sauvegardée par une version précédente.
export function normalize(state) {
  if (!state) return state;
  const s = state;
  s.bag ||= { superBall: 0, honorBall: 0, repel: 0, candy: 0 };
  s.boost ||= {};
  // la Brume noire avait ses propres réglages : ils valent maintenant pour tous les World Events
  if (s.rules?.mist && !s.rules.world) {
    const { enabled, chance, minTeam } = s.rules.mist; const d = DEFAULT_RULES.world;
    s.rules.world = { ...d, minTeam: minTeam ?? d.minTeam, chance: [undefined, 0.03, 0.5].includes(chance) ? d.chance : chance, pool: d.pool.filter((t) => t !== 'mist' || enabled !== false) }; // 0,03 et 0,5 : anciens rythmes, jamais personnalisés
  }
  // le Frog Market s'ajoute une fois aux petits events des runs déjà commencées
  if (s.smallSince === undefined) { s.smallSince = false; const p = s.rules?.events?.pool; if (p?.length && !p.includes('market')) p.push('market'); }
  if (s.counters?.mistLast != null) { s.counters.worldLast ??= s.counters.mistLast; delete s.counters.mistLast; }
  s.rules = mergeRules(DEFAULT_RULES, s.rules);
  // 2.5 : nouveau rythme de la roulette, aussi pour les runs déjà commencées (sauf réglages personnalisés)
  if (!s.wheelPace) {
    s.wheelPace = true; const c = s.rules.capture;
    if (c.lostOnDefeat && c.winsStep === 3 && c.lpStep === 100) { Object.assign(c, { lostOnDefeat: false, winsStep: 2, lpStep: 0 }); s.counters.captureMilestone = null; }
  }
  // 2.5 : les World Events passent de 40 à 20 %, aussi pour les runs déjà commencées (sauf réglage personnalisé)
  if (!s.worldPace) { s.worldPace = true; if (s.rules.world.chance === 0.4) s.rules.world.chance = DEFAULT_RULES.world.chance; }
  // 2.5 : un champion capturé par un kill est gardé même en défaite, aussi pour les runs déjà commencées
  if (!s.dropKept) { s.dropKept = true; s.rules.drops.onDefeat = true; }
  if (s.pending && !s.pending.wheels) { s.pending.wheels = s.pending.wheel ? [s.pending.wheel] : []; delete s.pending.wheel; }
  if (s.event?.type === 'flash') s.event = null; // Éblouissement désactivé
  // v5.3 : nerf de l'XP pour les runs déjà commencées (gains par kill réduits)
  if ((s.xpVersion || 0) < 2) {
    if (s.rules.levels.xpPerKill === 10) s.rules.levels.xpPerKill = 5;
    if (s.rules.classes?.xpPerEffectiveKill === 15) s.rules.classes.xpPerEffectiveKill = 10;
    if (s.rules.build?.bonusXp === 50) s.rules.build.bonusXp = 40;
    s.xpVersion = 2;
  }
  if (s.joker && !s.joker.lent && Date.now() - (s.joker.at || 0) > 3 * 3600e3) s.joker = null; // joker oublié (partie jamais jouée)
  if (s.event?.type === 'teamRocket') { s.event.name = 'Team One'; if (typeof s.event.text === 'string') s.event.text = s.event.text.replace(/Team (Rocket|Jailbreak)/g, 'Team One'); }
  { const size = s.rules?.team?.size || 6; const over = Object.values(s.champions || {}).filter((c) => c.status === 'team' || c.status === 'kidnapped').sort((a, b) => (b.status === 'kidnapped') - (a.status === 'kidnapped') || a.link - b.link);
    over.slice(size).forEach((c) => { if (c.status === 'team') c.status = 'pc'; }); } // jamais plus de 6 dans l'équipe
  for (const c of Object.values(s.champions || {})) { c.ribbons ||= []; c.held ??= null; c.skins ||= []; c.skin ??= null; c.skinTickets ??= 0; c.ticketsEarned ??= 0; c.nickPending ??= false; c.legendary ??= LEGENDARIES.includes(c.key); c.corrupted ??= false; c.fragment ??= false; }
  s.trainerClaimed ||= [];
  s.casuDone ||= [];
  // la Capsule Technique est arrivée en cours de run : ceux qui ont déjà passé son palier la reçoivent une fois
  if (!s.discStep) { s.discStep = true; if (s.trainerClaimed.includes(10)) s.bag.buildDisc = (s.bag.buildDisc || 0) + 1; }
  s.arena ??= null;
  s.world ??= null;
  s.blade ??= false;
  s.friendRivals ||= [];
  s.favorite ??= null;
  // la partie rapide s'appelle maintenant Swiftplay (file 480) : ajoutée une fois aux runs qui comptaient l'ancienne
  if (!s.swiftplay) { s.swiftplay = true; const q = s.rules.queues.allowed; if (q.includes(490) && !q.includes(480)) q.push(480); }
  if (s.status === 'active') checkOver(s, Date.now(), []); // une run enregistrée avec une équipe vide retrouve une issue
  if (s.rival === undefined) s.rival = s.rules.rival.enabled ? { name: 'Kaï', ladder: Math.max(900, (ladder(s.lastRank) ?? 900) - 150) } : null;
  // 2.3 : la montagne se grimpe aux victoires par défaut, aussi pour les runs déjà commencées
  if (!s.climb) {
    s.climb = 'ranked'; switchClimb(s, 'wins');
    const won = (s.log || []).filter((l) => l.type === 'win').map((l) => l.t);
    for (const c of Object.values(s.champions || {})) if (c.status === 'dead') c.diedWins ??= Math.max(0, s.counters.wins - won.filter((t) => t > (c.diedAt || 0)).length);
  }
  return s;
}
