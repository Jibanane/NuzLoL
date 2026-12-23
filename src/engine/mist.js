// Brume noire : World Event en plusieurs parties, mené par Viego, le World Boss.
//
//   horizon  la brume se devine au loin, sans annonce ; le PC est ouvert pour une partie
//   mist     elle recouvre la montagne : 2 champions corrompus, puis 2 parties à jouer
//   viego    il débarque : selon la jauge, il impose qui joue la 3e partie, puis repart
//
// La jauge de brume décide de tout : elle ne monte que sur les défaites et les esquives.
import { ITEMS, EVENTS, LEGENDARIES } from './rules.js';
import { RuleError, rand, pick, sample, log, team, nameOf, isAlive, kill } from './core.js';
import { addChampion } from './engine.js';

const GAMES_BEFORE_VIEGO = 2;
const CORRUPT_PER_TURN = 2;
const power = (c) => c.level * 1000 + 3 * (c.wins || 0) + (c.kills || 0);
const names = (ctx, keys, last = 'et') => { const n = keys.map((k) => nameOf(ctx, k)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${last} ${n.at(-1)}` : n[0] || ''; };
const corrupted = (s) => team(s).filter((c) => c.corrupted);
const active = (s) => s.world?.type === 'mist' && s.world.phase !== 'horizon';

export const mistBlocksPc = (s) => active(s);
export const mistFrozen = (s) => active(s);
// la run se termine pendant l'événement : la brume n'a plus personne à prendre
export function mistOver(s) { s.world = null; for (const c of Object.values(s.champions)) { c.spectre = false; c.corrupted = false; } }
// plus personne dans l'équipe mais des champions ailleurs : la brume se lève et le PC s'ouvre, pour ne jamais bloquer la run
export function mistNobodyLeft(s, now, effects) {
  if (!active(s) || team(s).length) return;
  mistOver(s);
  s.pcOpen = true;
  s.counters.worldLast = s.counters.counted;
  log(s, now, 'event', 'Il ne reste plus personne à corrompre : Viego se retire et la brume se lève. Le PC est ouvert pour refaire ton équipe.');
  effects.push({ type: 'mist', step: 'empty' });
}

// ---------- déclenchement ----------
// (le tirage est commun à tous les World Events : voir worlds.js)
// Côté de la montagne où l'event se lève : au hasard, mais toujours loin (90° au moins) du précédent.
// On lit la graine sans la faire avancer, pour ne pas changer les tirages qui suivent.
export function nextDir(s) {
  const turn = Math.PI * 2, r = s.rng / 2 ** 32;
  s.worldDir = s.worldDir == null ? r * turn : (s.worldDir + turn / 4 + r * turn / 2) % turn;
  return s.worldDir;
}
export function mistStart(s, now, ctx, effects) {
  s.world = { type: 'mist', phase: 'horizon', game: 0, gauge: 0, choice: null, turns: [], since: s.counters.counted, dir: nextDir(s) };
  s.counters.worldLast = s.counters.counted;
  s.pcOpen = true;
  // rien n'annonce la brume : le joueur voit un Centre Pokémon ordinaire, et doit remarquer ce qui se lève au loin
  s.event = { type: 'pc', name: EVENTS.pc.name, text: EVENTS.pc.text(), mist: true, world: true };
  log(s, now, 'event', `${EVENTS.pc.name} : ${EVENTS.pc.text()}`);
  effects.push({ type: 'mist', step: 'horizon' });
}

function corrupt(s, n, now, ctx) {
  const keys = sample(s, team(s).filter((c) => !c.corrupted && !c.fragment), n).map((c) => c.key);
  for (const k of keys) s.champions[k].corrupted = true;
  if (keys.length) log(s, now, 'mist', `Viego corrompt ${names(ctx, keys)}.`);
  return keys;
}

function arrive(s, now, ctx, effects) {
  Object.assign(s.world, { phase: 'mist', game: 0, gauge: 0, choice: null, turns: [] });
  if (s.event?.mist) s.event = null;
  s.pcOpen = false;
  for (const c of team(s)) { c.resting = false; c.inARow = 0; }
  log(s, now, 'event', 'La Brume noire recouvre la montagne ! Le PC est inaccessible jusqu\'au départ de Viego.');
  effects.push({ type: 'mist', step: 'arrive', keys: corrupt(s, CORRUPT_PER_TURN, now, ctx) });
}

// ---------- règles de la 3e partie ----------
// clés imposées par Viego, ou null si le choix est libre
function imposed(s) {
  const w = s.world;
  if (w?.phase !== 'viego' || !w.choice || w.choice.mode === 'free') return null;
  if (w.choice.mode === 'corrupted') return corrupted(s).map((c) => c.key);
  return w.choice.keys.filter((k) => s.champions[k]?.status === 'team');
}

export function mistCheckPick(s, key, ctx) {
  const keys = imposed(s);
  if (!keys?.length || keys.includes(key)) return null;
  return `Viego t'impose ${s.world.choice.mode === 'corrupted' ? 'un champion corrompu' : names(ctx, keys, 'ou')} : partie à vide.`;
}

// trois victoires avec des champions corrompus : Viego rejoint l'équipe
const perfectSoFar = (s) => s.world.turns.every((t) => t.win && t.kind === 'corrupted');

// Rappel affiché pendant la sélection : ce que coûte le champion choisi (pas un avertissement).
export function mistHint(s, key, ctx) {
  const c = s?.champions?.[key];
  if (!c || c.status !== 'team' || !active(s)) return null;
  const n = nameOf(ctx, key);
  if (s.world.phase === 'viego') return perfectSoFar(s) && c.corrupted ? 'Dernière partie contre Viego : une troisième victoire avec un corrompu le fera changer de camp.' : 'Dernière partie contre Viego.';
  if (c.corrupted) return `${n} est corrompu : gagne pour le guérir et obtenir un fragment d'Isolde.`;
  if (s.world.excused) return 'Tes corrompus sont bannis ou pris : jouer un autre champion n\'est pas une esquive.';
  return `${n} n'est pas corrompu : la jauge de brume montera.`;
}

function choose(s, ctx, now, blocked = new Set()) {
  const w = s.world;
  const pool = corrupted(s).map((c) => c.key).filter((k) => !blocked.has(k));
  if (w.gauge === 0 || !corrupted(s).length) return { mode: 'free', keys: [], pool };
  if (w.gauge === 1) return { mode: 'corrupted', keys: pool, pool };
  return { mode: w.gauge === 2 ? 'duel' : 'forced', keys: sample(s, pool, w.gauge === 2 ? 2 : 1), pool };
}

function viegoArrives(s, now, ctx, effects) {
  s.world.phase = 'viego';
  s.world.excused = null;
  // tout le monde est guéri : Viego corrompt deux champions de plus. Le choix reste libre, mais une run parfaite se joue avec un corrompu.
  const fresh = s.world.gauge === 0 && !corrupted(s).length ? corrupt(s, CORRUPT_PER_TURN, now, ctx) : [];
  s.world.choice = choose(s, ctx, now);
  const { mode, keys, pool } = s.world.choice;
  log(s, now, 'event', `Viego débarque sur la montagne ! ${{ free: 'Jauge à 0 : joue qui tu veux.', corrupted: 'Tu dois jouer un champion corrompu.', duel: `Tu dois jouer ${names(ctx, keys, 'ou')}.`, forced: `Il t'impose ${names(ctx, keys)}.` }[mode]}`);
  effects.push({ type: 'mist', step: 'viego', gauge: s.world.gauge, mode, keys, pool, corrupted: fresh });
}

// Sélection en cours : bans et champions pris. Renvoie true si l'état a changé.
//  parties 1 et 2 : si tous les corrompus sont bloqués, jouer un autre champion n'est pas une esquive
//  partie 3 : si les champions imposés sont bloqués, Viego en tire d'autres ; s'il n'en reste aucun, la roue joker prend le relais
export function mistSelect(state, { bans = [], taken = [], selId = null }, { now = Date.now(), ctx = {} } = {}) {
  if (!active(state)) return null;
  const blocked = new Set([...bans, ...taken]);
  const w = state.world;
  if (w.phase === 'mist') {
    const keys = corrupted(state).map((c) => c.key);
    const excused = keys.length > 0 && keys.every((k) => blocked.has(k));
    if (!!w.excused === excused && (!excused || w.excused === selId)) return null;
    const s = structuredClone(state);
    s.world.excused = excused ? selId || true : null;
    return { state: s, effects: [] };
  }
  const keys = imposed(state);
  if (!keys?.length || w.choice.mode === 'corrupted' || !keys.every((k) => blocked.has(k))) return null;
  if (!corrupted(state).some((c) => !blocked.has(c.key))) return null;
  const s = structuredClone(state); const effects = [];
  s.world.choice = choose(s, ctx, now, blocked);
  log(s, now, 'event', `Champion imposé banni ou pris : Viego désigne ${names(ctx, s.world.choice.keys, 'ou')}.`);
  effects.push({ type: 'mist', step: 'redraw', gauge: w.gauge, ...s.world.choice });
  return { state: s, effects };
}
// champions que le joueur a le droit de prendre pour cette partie (sert aussi à la roue joker)
export const mistChampionFor = (s) => { const k = imposed(s); return k?.length ? k : null; };

// ---------- après chaque partie ----------
// Les prisonniers de Viego reviennent quand leur captivité est finie.
export function mistCaptives(s, now, ctx, effects) {
  for (const c of Object.values(s.champions)) {
    if (c.status !== 'kidnapped' || c.kidnappedBy !== 'viego') continue;
    if (--c.kidnapLeft > 0) continue;
    release(s, c);
    log(s, now, 'event', `Viego relâche ${nameOf(ctx, c.key)} : il est guéri et de retour.`, { key: c.key });
    effects.push({ type: 'rescued', key: c.key, from: 'viego' });
  }
}
function release(s, c) {
  c.status = team(s).length < s.rules.team.size ? 'team' : 'pc';
  c.kidnappedBy = null; c.kidnapLeft = 0; c.corrupted = false; c.sinceLastPlayed = 0;
}

// `me` a déjà reçu son XP, ou est déjà mort (ou protégé) : ici on ne s'occupe que de la brume.
export function mistAfterGame(s, { me, win, joker, excluded = new Set(), now, ctx, effects }) {
  const w = s.world;
  if (w?.type !== 'mist') return;
  if (!team(s).length) { if (w.phase === 'horizon') { if (s.event?.mist) s.event = null; mistOver(s); } return; } // plus personne dans l'équipe : la brume passe son chemin, le reste est géré ailleurs
  if (w.phase === 'horizon') { arrive(s, now, ctx, effects); return; }
  if (joker) { log(s, now, 'mist', 'Partie jouée avec un joker : la brume attend.'); return; }
  const last = w.phase === 'viego';
  const kind = me.corrupted ? 'corrupted' : effects.some((e) => e.type === 'fragmentBreak' && e.key === me.key) || me.fragment ? 'fragment' : 'healthy';
  let gain = 0;
  if (kind === 'corrupted' || last || w.excused) gain = win ? 0 : 1;
  else if (kind === 'fragment') gain = 1;
  else gain = win ? 1 : 2;
  w.gauge += gain; w.game++;
  if (me.status === 'dead') { me.spectre = true; me.corrupted = false; }
  const healed = kind === 'corrupted' && win;
  if (healed) {
    me.corrupted = false; me.fragment = true;
    log(s, now, 'mist', `${nameOf(ctx, me.key)} est guéri et obtient un fragment d'Isolde.`, { key: me.key });
  }
  log(s, now, 'mist', gain ? `Jauge de brume +${gain} : ${w.gauge}.` : `La jauge de brume reste à ${w.gauge}.`);
  // une victoire avec un corrompu (ou quand ils étaient tous bannis) n'attire pas de nouvelle corruption
  const calm = last || (win && (kind === 'corrupted' || w.excused));
  const keys = calm ? [] : corrupt(s, CORRUPT_PER_TURN, now, ctx);
  w.turns.push({ key: me.key, win, kind, gain, corrupted: keys });
  w.excused = null;
  effects.push({ type: 'mist', step: 'turn', game: w.game, key: me.key, win, kind, gain, gauge: w.gauge, healed, spectre: !!me.spectre, corrupted: keys });
  if (last) finish(s, { excluded, now, ctx, effects });
  else if (w.game >= GAMES_BEFORE_VIEGO) viegoArrives(s, now, ctx, effects);
}

// ---------- fin de l'événement ----------
function finish(s, { excluded = new Set(), now, ctx, effects }) {
  const { gauge } = s.world;
  const perfect = s.world.turns.length > GAMES_BEFORE_VIEGO && perfectSoFar(s);
  // 1. enlèvements : le plus fort d'abord, puis au hasard. Les fragments protègent, et il reste toujours un champion jouable.
  const prey = team(s).filter((c) => !c.fragment);
  const max = Math.min(gauge, prey.length, team(s).length - 1);
  const taken = [];
  if (max > 0) {
    const best = prey.reduce((a, c) => (power(c) > power(a) ? c : a));
    taken.push(best, ...sample(s, prey.filter((c) => c !== best), max - 1));
  }
  for (const c of taken) Object.assign(c, { status: 'kidnapped', kidnappedBy: 'viego', kidnapLeft: gauge, corrupted: true });
  // 2. le reste de l'équipe guérit, les spectres trouvent le repos, les fragments ne restent que sur un sans-faute
  for (const c of Object.values(s.champions)) {
    c.spectre = false;
    if (!taken.includes(c)) c.corrupted = false;
    if (gauge > 0) c.fragment = false;
  }
  // 3. récompenses
  const reward = { blade: false, legendary: null };
  if (gauge <= 1) {
    s.bag.ruinedBlade = (s.bag.ruinedBlade || 0) + 1; reward.blade = true;
  }
  if (perfect) {
    if (!s.champions.Viego && !excluded.has('Viego') && (!ctx.champions || ctx.champions.some((c) => c.key === 'Viego'))) reward.legendary = 'Viego';
    else { s.bag.honorBall = (s.bag.honorBall || 0) + 1; reward.item = 'honorBall'; }
  }
  const games = gauge;
  s.world = null;
  s.counters.worldLast = s.counters.counted;
  s.counters.mist = (s.counters.mist || 0) + 1;
  const done = ((s.counters.worlds ||= {}).mist ||= { done: 0, perfect: 0 }); done.done++; if (perfect) done.perfect++;
  if (gauge === 0) s.counters.mistPerfect = (s.counters.mistPerfect || 0) + 1;
  log(s, now, 'event', `Viego se retire et la brume se lève (jauge finale : ${gauge}). Les champions restés dans l'équipe sont guéris.`);
  if (taken.length) log(s, now, 'mist', `Viego emporte ${names(ctx, taken.map((c) => c.key))} pour ${games} partie${games > 1 ? 's' : ''}.`);
  if (gauge > 0) log(s, now, 'mist', 'Les fragments d\'Isolde s\'évaporent avec la brume.');
  if (reward.blade) log(s, now, 'item', `Tu reçois : ${ITEMS.ruinedBlade.name}${reward.item ? ` et ${ITEMS[reward.item].name}` : ''}.`);
  effects.push({ type: 'mist', step: 'end', gauge, kidnapped: taken.map((c) => c.key), games, fragments: gauge === 0 ? team(s).filter((c) => c.fragment).map((c) => c.key) : [], ...reward });
  if (reward.legendary) {
    const c = addChampion(s, reward.legendary, { source: 'mist', shiny: rand(s) < s.rules.shiny.chance, now });
    log(s, now, 'capture', `${nameOf(ctx, c.key)}, champion légendaire, rejoint ${c.status === 'team' ? 'l\'équipe' : 'le PC'} !`, { key: c.key });
    effects.push({ type: 'capture', key: c.key, source: 'mist', shiny: c.shiny, link: c.link });
  }
}

// ---------- console admin ----------
export function mistDev(s, p, { now, ctx, effects }) {
  const w = s.world;
  const need = () => { if (!s.world) throw new RuleError('Aucune Brume noire en cours.'); return s.world; };
  const champ = () => { const c = s.champions[p.key]; if (!c || !isAlive(c)) throw new RuleError('Choisis un champion en vie.'); return c; };
  if (s.status !== 'active') throw new RuleError('Pas de run active.');
  switch (p.op) {
    case 'start': if (w) throw new RuleError('La Brume noire est déjà là.'); mistStart(s, now, ctx, effects); break;
    case 'arrive': if (!w) mistStart(s, now, ctx, []); if (s.world.phase !== 'horizon') throw new RuleError('La brume est déjà arrivée.'); arrive(s, now, ctx, effects); break;
    case 'viego':
      if (!w) mistStart(s, now, ctx, []);
      if (s.world.phase === 'horizon') arrive(s, now, ctx, []);
      s.world.game = GAMES_BEFORE_VIEGO;
      viegoArrives(s, now, ctx, effects); // aussi pour refaire le tirage
      break;
    case 'gauge': {
      need(); if (w.phase === 'horizon') throw new RuleError('Fais d\'abord arriver la brume.');
      const old = w.gauge; w.gauge = Math.max(0, Math.min(9, Math.floor(Number(p.n) || 0)));
      if (w.phase === 'viego' && w.gauge !== old) viegoArrives(s, now, ctx, effects);
      break;
    }
    case 'corrupt': { need(); const c = champ(); if (c.status !== 'team') throw new RuleError('Il doit être dans l\'équipe.'); c.corrupted = !c.corrupted; if (c.corrupted) c.fragment = false; break; }
    case 'fragment': { const c = champ(); c.fragment = !c.fragment; if (c.fragment && c.status === 'team') c.corrupted = false; break; }
    case 'spectre': { need(); const c = champ(); kill(s, c, now, ctx, effects, 'console dev'); c.spectre = true; c.corrupted = false; break; }
    case 'fill': {
      const pool = sample(s, (ctx.champions || []).map((c) => c.key).filter((k) => !s.champions[k] && !LEGENDARIES.includes(k)), s.rules.team.size);
      while (team(s).length < s.rules.team.size && pool.length) { const c = addChampion(s, pool.pop(), { source: 'drop', now, level: 1 + Math.floor(rand(s) * 7) }); if (c.status !== 'team') break; c.nickPending = false; }
      break;
    }
    case 'end':
      if (!w) mistStart(s, now, ctx, []);
      if (s.world.phase === 'horizon') arrive(s, now, ctx, []);
      if (s.event?.mist) { s.event = null; s.pcOpen = false; }
      if (p.n != null) s.world.gauge = Math.max(0, Math.min(9, Math.floor(Number(p.n) || 0)));
      if (p.perfect) Object.assign(s.world, { gauge: 0, turns: Array.from({ length: 3 }, () => ({ key: team(s)[0].key, win: true, kind: 'corrupted', gain: 0, corrupted: [] })) });
      finish(s, { excluded: new Set(ctx.excluded || []), now, ctx, effects });
      break;
    case 'stop': // annule tout, sans récompense ni conséquence
      need(); if (s.event?.mist) { s.event = null; s.pcOpen = false; }
      s.world = null; for (const c of Object.values(s.champions)) { c.spectre = false; if (c.status !== 'kidnapped') c.corrupted = false; }
      break;
    case 'free': for (const c of Object.values(s.champions)) if (c.status === 'kidnapped' && c.kidnappedBy === 'viego') { release(s, c); effects.push({ type: 'rescued', key: c.key, from: 'viego' }); } break;
    case 'blade': s.blade = !s.blade; break;
    default: throw new RuleError('Action inconnue.');
  }
  log(s, now, 'dev', `Brume noire : ${p.op}${p.n != null ? ` ${p.n}` : ''} (console).`);
}
