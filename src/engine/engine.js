// Moteur de règles du NuzLoL. Fonctions pures : chaque action prend l'état, renvoie
// { state, effects }. L'aléatoire vient d'une graine stockée dans l'état (rejouable).

import { DEFAULT_RULES, EVENTS, ROLES, TIERS, ITEMS, LEVEL_REWARDS, NEGATIVE_EVENTS, mergeRules, ladder, fromLadder } from './rules.js';

export class RuleError extends Error {}

// ---------- hasard ----------
function rand(s) {
  // mulberry32
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pick(s, arr) { return arr[Math.floor(rand(s) * arr.length)]; }
function sample(s, arr, n) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
function weighted(s, items) {
  const total = items.reduce((t, i) => t + i.weight, 0);
  let r = rand(s) * total;
  for (const i of items) { if ((r -= i.weight) < 0) return i; }
  return items[items.length - 1];
}

// ---------- état ----------
export function newRun({ trainer = 'Dresseur', rules = {}, seed = Date.now(), champions, now = Date.now(), excluded = [] }) {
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
    bestTier: null,
    lastRank: null,
    processed: [],
    log: [],
  };
  s.pending.starter = { choices: offerStarters(s, champions, excluded), rerollsLeft: s.rules.starter.rerolls };
  log(s, now, 'run', `Nouvelle run. Choisis ton starter parmi ${s.pending.starter.choices.length} champions.`);
  return s;
}

function offerStarters(s, champions, excluded) {
  const ex = new Set(excluded);
  const pool = champions.filter((c) => !ex.has(c.key)).map((c) => c.key);
  return sample(s, pool, s.rules.starter.choices);
}

function log(s, t, type, msg, data) {
  s.log.push({ t, type, msg, ...(data ? { data } : {}) });
  if (s.log.length > 500) s.log.splice(0, s.log.length - 500);
}

const ALIVE = new Set(['team', 'pc', 'pension', 'kidnapped']);
export const isAlive = (c) => ALIVE.has(c.status);
export const team = (s) => Object.values(s.champions).filter((c) => c.status === 'team');
const nameOf = (ctx, key) => ctx?.names?.[key] || key;

function addChampion(s, key, { source, shiny = false, build = null, now, level = 1 }) {
  const inTeam = team(s).length < s.rules.team.size;
  const c = {
    key, status: inTeam ? 'team' : 'pc', source, shiny, level, xp: 0, stage: 0,
    link: s.captureOrder++, caughtAt: now, caughtGame: s.counters.counted,
    games: 0, wins: 0, kills: 0, sinceLastPlayed: 0, inARow: 0, mood: 'ok', resting: false,
    build, buildFirstGameDone: false, nickname: '', epitaph: '', diedAt: null, ribbons: [],
  };
  s.champions[key] = c;
  stageFor(s, c);
  return c;
}

function stageFor(s, c) {
  const evo = s.rules.levels.evolutions;
  let st = 0;
  for (const lv of evo) if (c.level >= lv) st++;
  const evolved = st > c.stage;
  c.stage = st;
  return evolved;
}

function gainXp(s, c, xp, now, ctx, effects) {
  if (!s.rules.levels.enabled || c.level >= s.rules.levels.max) return;
  c.xp += xp;
  while (c.level < s.rules.levels.max && c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    levelUp(s, c, now, ctx, effects);
  }
  if (c.level >= s.rules.levels.max) c.xp = 0;
}
export const xpToNext = (level) => 50 * level + 50;

function levelUp(s, c, now, ctx, effects) {
  if (c.level >= s.rules.levels.max) return;
  c.level++;
  const reward = s.rules.levels.enabled ? LEVEL_REWARDS[c.level] : null;
  const got = [];
  if (reward?.ribbon) { (c.ribbons ||= []).push(reward.ribbon); got.push(reward.ribbon); }
  if (reward?.item && ITEMS[reward.item]) { s.bag[reward.item] = (s.bag[reward.item] || 0) + 1; got.push(ITEMS[reward.item].name); }
  log(s, now, 'level', `${nameOf(ctx, c.key)} passe niveau ${c.level} !${got.length ? ` Récompense : ${got.join(', ')}.` : ''}`, { key: c.key });
  effects.push({ type: 'levelUp', key: c.key, level: c.level, reward: reward ? { ...reward, itemName: reward.item ? ITEMS[reward.item]?.name : null } : null });
  if (stageFor(s, c)) {
    log(s, now, 'evolution', `${nameOf(ctx, c.key)} évolue (stade ${c.stage}) au niveau ${c.level} !`, { key: c.key });
    effects.push({ type: 'evolution', key: c.key, stage: c.stage });
  }
}

function kill(s, c, now, ctx, effects, reason) {
  c.status = 'dead';
  c.diedAt = now;
  c.resting = false;
  log(s, now, 'death', `${nameOf(ctx, c.key)} est mort (${reason}).`, { key: c.key });
  effects.push({ type: 'death', key: c.key, link: c.link, reason });
}

function checkOver(s, now, effects) {
  if (s.status !== 'active') return;
  if (!Object.values(s.champions).some(isAlive)) {
    s.status = 'over';
    log(s, now, 'over', `Plus aucun champion en vie : la run est terminée après ${s.counters.counted} parties.`);
    effects.push({ type: 'runOver' });
  }
}

const clone = (s) => structuredClone(s);

// ---------- actions ----------
export function chooseStarter(state, key, { now = Date.now(), ctx } = {}) {
  const s = clone(state);
  if (s.status !== 'starter' || !s.pending.starter) throw new RuleError('Pas de starter à choisir.');
  if (!s.pending.starter.choices.includes(key)) throw new RuleError('Ce champion ne fait pas partie des choix.');
  const effects = [];
  addChampion(s, key, { source: 'starter', shiny: rand(s) < s.rules.shiny.chance, now });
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
  if (pcMove && r.team.pcAccess === 'event' && !s.pcOpen) throw new RuleError('Le PC est fermé : attends l\'event « Centre Pokémon ».');
  if (to === 'team' && team(s).length >= r.team.size) throw new RuleError(`Équipe pleine (${r.team.size}).`);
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
  const s = clone(state);
  s.pcOpen = false;
  return { state: s, effects: [] };
}

export function setText(state, key, field, value) {
  const s = clone(state);
  const c = s.champions[key];
  if (!c || !['nickname', 'epitaph'].includes(field)) throw new RuleError('Champ inconnu.');
  c[field] = String(value).slice(0, 80);
  return { state: s, effects: [] };
}

// Vérifie le champion choisi en sélection : renvoie un avertissement ou null.
export function checkPick(state, key, ctx) {
  if (state.status !== 'active') return null;
  const c = state.champions[key];
  const n = nameOf(ctx, key);
  if (!c) return `${n} n'est pas dans ton équipe : partie à vide.`;
  if (c.status === 'dead') return `${n} est mort : partie à vide.`;
  if (c.status === 'kidnapped') return `${n} est kidnappé par la Team Rocket : partie à vide.`;
  if (c.status !== 'team') return `${n} n'est pas dans ton équipe (${c.status === 'pc' ? 'PC' : 'pension'}) : partie à vide.`;
  if (c.resting) return `${n} refuse d'obéir (trop de parties d'affilée) : partie à vide.`;
  return null;
}

/**
 * Traite une partie terminée.
 * game = { gameId, queueId, champion, win, duration, kills: {champKey: n}, builds: {champKey: {items, runes}},
 *          rankBefore, rankAfter, spells: [ids], items: [ids] }
 * ctx = { champions: [{key,name,tags}], names, excluded: [keys possédés par d'autres joueurs du salon] }
 */
export function processGame(state, game, { now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const effects = [];
  const r = s.rules;
  if (s.status !== 'active') throw new RuleError(s.status === 'starter' ? 'Choisis d\'abord ton starter.' : 'La run est terminée.');
  if (s.processed.includes(String(game.gameId))) throw new RuleError('Partie déjà traitée.');
  s.processed.push(String(game.gameId));
  if (s.processed.length > 300) s.processed.shift();
  const champName = nameOf(ctx, game.champion);

  if (game.duration != null && game.duration < r.remakeSeconds) {
    log(s, now, 'void', `Remake ignoré (${champName}).`);
    return { state: s, effects: [{ type: 'ignored', reason: 'remake' }] };
  }
  if (game.queueId != null && !r.queues.allowed.includes(game.queueId)) {
    log(s, now, 'void', `File ${game.queueId} non comptée (${champName}).`);
    return { state: s, effects: [{ type: 'ignored', reason: 'queue' }] };
  }
  if (game.rankAfter) trackRank(s, game.rankAfter, now, effects);

  const warn = checkPick(s, game.champion, ctx);
  if (warn) {
    s.counters.voided++;
    log(s, now, 'void', `Partie à vide : ${warn}`);
    effects.push({ type: 'void', reason: warn });
    if (r.voidGames.penaltyKillRandom) {
      const alive = team(s);
      if (alive.length) kill(s, pick(s, alive), now, ctx, effects, 'pénalité hors équipe');
      checkOver(s, now, effects);
    }
    return { state: s, effects };
  }

  const me = s.champions[game.champion];
  s.counters.counted++;
  const n = s.counters.counted;
  const ev = s.event;
  s.event = null;
  s.pcOpen = false;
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
  for (const c of team(s)) {
    if (c.key === me.key) { c.sinceLastPlayed = 0; c.mood = 'ok'; c.inARow++; }
    else { c.sinceLastPlayed++; c.inARow = 0; c.resting = false; }
  }
  log(s, now, win ? 'win' : 'loss', `Partie ${n} : ${win ? 'victoire' : 'défaite'} avec ${champName} (${totalKills} kill${totalKills > 1 ? 's' : ''}).`, { key: me.key, gameId: game.gameId });

  // --- partie de capture ? ---
  let captureGame = false;
  if (n <= r.capture.placementGames) captureGame = true;
  else if (game.rankAfter && ladder(game.rankAfter) != null && [420, 440].includes(game.queueId)) {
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
  const excluded = new Set([...(r.multiplayer.exclusive ? ctx.excluded || [] : [])]);
  const catchable = (k) => !owned.has(k) && !excluded.has(k) && (!ctx.champions || ctx.champions.some((c) => c.key === k));
  const maxLevel = r.levels.enabled && me.level >= r.levels.max;
  const shinyChance = r.shiny.chance * (maxLevel ? r.levels.maxLevelShinyMultiplier : 1);

  // --- drops ---
  if (r.drops.enabled && (winCounts || r.drops.onDefeat)) {
    const mult = (ev?.type === 'superBall' ? 2 : 1) * (boost.superBall ? 2 : 1);
    const flat = ev?.type === 'tallGrass' ? 0.03 : 0;
    for (const [k, nk] of Object.entries(game.kills || {})) {
      if (!nk || !catchable(k)) continue;
      const p = Math.min(r.drops.max, (r.drops.base + (nk - 1) * r.drops.perExtraKill + flat + (maxLevel ? r.levels.maxLevelDropBonus : 0)) * mult);
      const roll = rand(s);
      effects.push({ type: 'dropRoll', key: k, chance: p, roll, success: roll < p });
      if (roll < p) {
        const shiny = rand(s) < shinyChance;
        const c = addChampion(s, k, { source: 'drop', shiny, build: r.build.inherit ? game.builds?.[k] || null : null, now });
        owned.add(k);
        log(s, now, 'capture', `Drop ! ${nameOf(ctx, k)} rejoint ${c.status === 'team' ? 'l\'équipe' : 'le PC'} (${Math.round(p * 100)} %).${shiny ? ' ✨ Shiny !' : ''}`, { key: k });
        effects.push({ type: 'capture', key: k, source: 'drop', shiny, link: c.link });
      }
    }
  }

  // --- roue de capture ---
  if (captureGame) {
    if (!winCounts && r.capture.lostOnDefeat) {
      log(s, now, 'capture', 'Partie de capture perdue : pas de capture.');
      effects.push({ type: 'wheelLost' });
    } else {
      const candidates = Object.entries(game.kills || {})
        .filter(([k, nk]) => nk > 0 && catchable(k) && !owned.has(k))
        .map(([k, nk]) => ({ key: k, weight: r.capture.wheelWeighting === 'kills' ? nk : 1, build: game.builds?.[k] || null }));
      if (candidates.length) {
        s.pending.wheels.push({ gameId: game.gameId, candidates, shinyChance });
        log(s, now, 'capture', `Partie de capture ! La roue est prête (${candidates.length} champion${candidates.length > 1 ? 's' : ''}).`);
        effects.push({ type: 'wheelReady', candidates });
      } else {
        log(s, now, 'capture', 'Partie de capture, mais aucun champion capturable n\'a été tué : la roue ne tourne pas.');
        effects.push({ type: 'wheelEmpty' });
      }
    }
  }

  // --- XP et build imposé ---
  if (win || !r.death.onDefeat) {
    let xp = (win ? r.levels.xpWin : r.levels.xpLoss) + totalKills * r.levels.xpPerKill;
    if (me.build && !me.buildFirstGameDone && r.build.forcedFirstGame > 0 && game.items) {
      const need = (me.build.items || []).filter((i) => i.legendary !== false).slice(0, r.build.forcedFirstGame).map((i) => i.id);
      if (need.length && need.every((id) => game.items.includes(id))) {
        xp += r.build.bonusXp;
        log(s, now, 'build', `Build hérité respecté avec ${champName} : +${r.build.bonusXp} XP.`);
      }
    }
    if (ev?.type === 'rival' && winCounts) xp *= 2;
    if (winCounts) gainXp(s, me, xp, now, ctx, effects);
  }
  if (me.build) me.buildFirstGameDone = true;

  // --- mort ---
  if (!win && r.death.onDefeat) kill(s, me, now, ctx, effects, 'défaite');

  // --- event en cours ---
  if (ev?.type === 'teamRocket') {
    const k = s.champions[ev.key];
    if (k && k.status === 'kidnapped') {
      if (winCounts) { k.status = team(s).length < r.team.size ? 'team' : 'pc'; s.counters.rescued = (s.counters.rescued || 0) + 1; log(s, now, 'event', `${nameOf(ctx, ev.key)} est libéré de la Team Rocket !`); }
      else { k.status = 'gone'; log(s, now, 'event', `${nameOf(ctx, ev.key)} est perdu pour toujours, emporté par la Team Rocket.`); effects.push({ type: 'gone', key: ev.key }); }
    }
  }

  // --- négligence et obéissance ---
  if (r.neglect.enabled) {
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
  if (r.obedience.enabled && me.status === 'team' && me.inARow >= r.obedience.maxInARow) {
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

  checkOver(s, now, effects);

  // --- nouvel event ---
  if (s.status === 'active' && r.events.enabled && r.events.pool.length && rand(s) < r.events.chance) rollEvent(s, now, ctx, effects);

  return { state: s, effects };
}

function rollEvent(s, now, ctx, effects) {
  const type = pick(s, s.rules.events.pool);
  triggerEvent(s, type, now, ctx, effects);
}

function triggerEvent(s, type, now, ctx, effects) {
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
    const t = team(s);
    if (t.length < 2) return; // ne pas finir une run sur un kidnapping
    const c = pick(s, t);
    c.status = 'kidnapped';
    ev.key = c.key;
    text = def.text(nameOf(ctx, c.key));
  } else if (type === 'pc') { s.pcOpen = true; text = def.text(); }
  else if (type === 'role') { ev.role = pick(s, ROLES); text = def.text(ev.role); }
  else if (type === 'candy') {
    const t = team(s).filter((c) => c.level < s.rules.levels.max);
    if (!t.length) return;
    const c = pick(s, t);
    levelUp(s, c, now, ctx, effects);
    text = def.text(nameOf(ctx, c.key));
    log(s, now, 'event', `${def.name} : ${text}`);
    effects.push({ type: 'event', event: { ...ev, text } });
    return; // effet immédiat, pas d'event en attente
  } else if (type === 'gift') {
    const item = pick(s, Object.keys(ITEMS));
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

export function spinWheel(state, { now = Date.now(), ctx = {}, choose = null } = {}) {
  const s = clone(state);
  const w = s.pending.wheels[0];
  if (w && choose != null) {
    if (!(s.bag.honorBall > 0)) throw new RuleError('Il te faut une Balle Honneur pour choisir.');
    if (!w.candidates.some((c) => c.key === choose)) throw new RuleError('Ce champion n\'est pas sur la roue.');
  }
  s.pending.wheels.shift();
  if (!w) throw new RuleError('Aucune roue en attente.');
  const owned = new Set(Object.keys(s.champions));
  const ex = new Set(s.rules.multiplayer.exclusive ? ctx.excluded || [] : []);
  const cands = w.candidates.filter((c) => !owned.has(c.key) && !ex.has(c.key));
  if (!cands.length) {
    log(s, now, 'capture', 'Tous les champions de la roue ont été pris entre-temps.');
    return { state: s, effects: [{ type: 'wheelEmpty' }] };
  }
  let won = weighted(s, cands);
  if (choose != null) {
    won = cands.find((c) => c.key === choose) || won;
    s.bag.honorBall--; s.counters.honorUsed = (s.counters.honorUsed || 0) + 1;
    log(s, now, 'item', `Balle Honneur utilisée sur ${nameOf(ctx, won.key)}.`);
  }
  const shiny = rand(s) < (w.shinyChance ?? s.rules.shiny.chance);
  const c = addChampion(s, won.key, { source: 'wheel', shiny, build: s.rules.build.inherit ? won.build : null, now });
  log(s, now, 'capture', `La roue désigne ${nameOf(ctx, won.key)} : capturé et envoyé ${c.status === 'team' ? 'dans l\'équipe' : 'au PC'} !${shiny ? ' ✨ Shiny !' : ''}`, { key: won.key });
  return { state: s, effects: [{ type: 'wheelSpun', candidates: cands, result: won.key, chosen: choose != null }, { type: 'capture', key: won.key, source: 'wheel', shiny, link: c.link }] };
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
    checkOver(s, now, effects);
  }
  return { state: s, effects };
}

function trackRank(s, rank, now, effects) {
  s.lastRank = rank;
  const t = TIERS.indexOf(rank.tier);
  if (t < 0) return;
  const best = s.bestTier == null ? -1 : TIERS.indexOf(s.bestTier);
  if (t > best) {
    if (best >= 0) {
      s.badges.push({ tier: rank.tier, at: now, game: s.counters.counted + 1 });
      log(s, now, 'badge', `Nouveau badge : ${rank.tier} !`);
      effects.push({ type: 'badge', tier: rank.tier });
    }
    s.bestTier = rank.tier;
  }
}

export function updateRules(state, patch) {
  const s = clone(state);
  s.rules = mergeRules(s.rules, patch);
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
    champions: Object.values(s.champions).map(({ key, status, level, stage, shiny, link, source, games, wins, kills, mood, nickname, epitaph, ribbons }) =>
      ({ key, status, level, stage, shiny, link, source, games, wins, kills, mood, nickname, epitaph, ribbons })),
  };
}

// ---------- sac ----------
export function useItem(state, item, { key = null, now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const effects = [];
  if (!ITEMS[item]) throw new RuleError('Objet inconnu.');
  if (!(s.bag[item] > 0)) throw new RuleError(`Tu n'as plus de ${ITEMS[item].name}.`);
  if (s.status !== 'active') throw new RuleError('Pas de run en cours.');
  if (item === 'superBall') {
    if (s.boost.superBall) throw new RuleError('Une Super Ball est déjà active.');
    s.boost.superBall = true;
    log(s, now, 'item', 'Super Ball active : drops doublés à la prochaine partie.');
  } else if (item === 'candy') {
    const c = s.champions[key];
    if (!c || !isAlive(c)) throw new RuleError('Choisis un champion en vie.');
    if (c.level >= s.rules.levels.max) throw new RuleError('Ce champion est déjà au niveau maximum.');
    log(s, now, 'item', `Super Bonbon donné à ${nameOf(ctx, key)}.`);
    levelUp(s, c, now, ctx, effects);
  } else throw new RuleError(`${ITEMS[item].name} s'utilise automatiquement.`);
  s.bag[item]--;
  effects.unshift({ type: 'item', item });
  return { state: s, effects };
}

// ---------- console dev ----------
// Actions de test : contournent les règles, pour essayer l'app et l'overlay.
export function dev(state, action, p = {}, { now = Date.now(), ctx = {} } = {}) {
  const s = clone(state);
  const effects = [];
  const c = p.key ? s.champions[p.key] : null;
  const need = () => { if (!c) throw new RuleError('Champion introuvable dans la run.'); return c; };
  switch (action) {
    case 'kill': if (!isAlive(need())) throw new RuleError('Déjà mort.'); kill(s, c, now, ctx, effects, 'console dev'); checkOver(s, now, effects); break;
    case 'revive': need().status = team(s).length < s.rules.team.size ? 'team' : 'pc'; c.diedAt = null; if (s.status === 'over') s.status = 'active'; log(s, now, 'dev', `${nameOf(ctx, c.key)} ressuscité (console).`); break;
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
    case 'remove': need(); delete s.champions[p.key]; break;
    case 'shiny': need().shiny = !c.shiny; break;
    case 'rank': {
      const cur = ladder(s.lastRank) ?? 1200;
      const next = fromLadder(cur + (Number(p.lp) || 0));
      trackRank(s, next, now, effects);
      log(s, now, 'dev', `Rang : ${next.tier} ${next.division} ${next.leaguePoints} LP (console).`);
      break;
    }
    case 'event': if (!EVENTS[p.type]) throw new RuleError('Event inconnu.'); triggerEvent(s, p.type, now, ctx, effects); break;
    case 'clearEvent': if (s.event?.type === 'teamRocket' && s.champions[s.event.key]) s.champions[s.event.key].status = 'team'; s.event = null; break;
    case 'give': if (!ITEMS[p.item]) throw new RuleError('Objet inconnu.'); s.bag[p.item] = (s.bag[p.item] || 0) + (Number(p.n) || 1); break;
    case 'pc': s.pcOpen = !s.pcOpen; break;
    case 'neglect': need().sinceLastPlayed = Number(p.n) || s.rules.neglect.warnAfter; c.mood = c.sinceLastPlayed >= s.rules.neglect.warnAfter ? 'angry' : 'ok'; break;
    case 'rest': need().resting = !c.resting; break;
    case 'wheel': {
      const pool = (ctx.champions || []).filter((x) => !s.champions[x.key]).map((x) => x.key);
      const cands = Array.from({ length: Math.min(4, pool.length) }, () => pool.splice(Math.floor(rand(s) * pool.length), 1)[0]).map((k) => ({ key: k, weight: 1 + Math.floor(rand(s) * 4), build: null }));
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
  s.rules = mergeRules(DEFAULT_RULES, s.rules);
  if (s.pending && !s.pending.wheels) { s.pending.wheels = s.pending.wheel ? [s.pending.wheel] : []; delete s.pending.wheel; }
  for (const c of Object.values(s.champions || {})) c.ribbons ||= [];
  return s;
}
