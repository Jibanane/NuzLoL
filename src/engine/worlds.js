// World Events : un boss s'installe sur la montagne pendant quelques parties.
//
// Ce fichier tire l'event, tient l'état commun et porte les règles de tous les events sauf la Brume noire (mist.js).
// Un seul à la fois, dans `s.world` :
//   { type, phase: 'horizon' | 'play' | …, game, turns: [{ key, win, … }], ask, story, … }
//
//   horizon  quelque chose se devine au loin, sans annonce ; le PC est ouvert pour une partie
//   play     l'event est là (certains ont d'autres phases : 'market', 'debt', 'wait')
//
// Quand le joueur doit choisir, l'event pose une question dans `world.ask` ; elle se règle avec answerWorld().
// Sans réponse avant la fin de la partie suivante, autoAnswer() tranche au plus doux : la run ne se bloque jamais.
import { LEGENDARIES, BOSS_LEGENDARIES, ITEMS, EVENTS } from './rules.js';
import { WORLDS, WORLD_IDS, LIVE_WORLDS } from './worlds-info.js';
import { RuleError, rand, pick, sample, log, team, nameOf, isAlive, kill, slotsUsed } from './core.js';
import { addChampion, levelUp, stageFor, xpToNext, processGame, checkPick } from './engine.js';
import * as M from './mist.js';

export const GAMES = 3;
const MARKET_SHINY = 0.1; // 10 fois la chance normale
const SWAIN_HOURS = 48;
const SWAIN_MAX_CAPTIVITY = 5;
const LIST_KILLS = 3;
const RED_FAULT = 5;
export const ASCENDED_LEVELS = 5; // niveaux possibles au-delà du maximum pour un champion transcendé

// ---------- petites aides ----------
const power = (c) => c.level * 1000 + 3 * (c.wins || 0) + (c.kills || 0);
const all = (s) => Object.values(s.champions);
const names = (ctx, keys, last = 'et') => { const n = keys.map((k) => nameOf(ctx, k)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} ${last} ${n.at(-1)}` : n[0] || ''; };
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const weakest = (s, keys) => [...keys].sort((a, b) => power(s.champions[a]) - power(s.champions[b]));
const tagsOf = (ctx, k) => ctx.champions?.find((c) => c.key === k)?.tags || [];
export const souls = (s) => all(s).filter((c) => c.status === 'dead' && !c.exiled);
const reserve = (s) => all(s).filter((c) => ['team', 'pc', 'pension'].includes(c.status));
const wins = (w) => w.turns.filter((t) => t.win).length;
// l'event occupe la montagne (ni à l'horizon, ni en attente des autres joueurs)
const running = (s) => !!s.world && s.world.phase !== 'horizon' && s.world.phase !== 'wait';
export const worldFrozen = running; // ni fatigue ni négligence pendant un World Event
export const worldQuiet = (s) => !s.world || s.world.phase === 'wait'; // les events ordinaires peuvent tomber

function say(s, c, step, title, text, { type = s.world?.type, ...extra } = {}) {
  if (s.world) s.world.story = { title, text };
  log(s, c.now, 'world', `${title} : ${text}`, { world: type });
  c.effects.push({ type: 'world', world: type, step, title, text, ...extra });
}
function ask(s, a) { s.world.ask = a; }

export function revive(s, c, now, ctx, effects, how) {
  Object.assign(c, { status: slotsUsed(s) < s.rules.team.size ? 'team' : 'pc', diedAt: null, deathReason: null, kidnappedBy: null, kidnapLeft: 0, corrupted: false, spectre: false, frozen: false, exiled: false, revenantLeft: 0, sinceLastPlayed: 0, inARow: 0, resting: false, mood: 'ok' });
  log(s, now, 'revive', `${nameOf(ctx, c.key)} revient à la vie (${how}).`, { key: c.key });
  effects.push({ type: 'revive', key: c.key, how });
}
function give(s, c, item) { s.bag[item] = (s.bag[item] || 0) + 1; log(s, c.now, 'item', `Tu reçois : ${ITEMS[item].name}.`); return item; }
// `key` : le légendaire attitré de l'event ; sans clé, un légendaire au hasard parmi ceux qui n'ont pas leur propre event
function legendary(s, c, key = null) {
  const free = (k) => !s.champions[k] && !c.excluded?.has(k) && (!c.ctx.champions || c.ctx.champions.some((x) => x.key === k));
  const pool = key ? [key].filter(free) : LEGENDARIES.filter((k) => !BOSS_LEGENDARIES.includes(k) && free(k));
  if (!pool.length) return { item: give(s, c, 'honorBall') }; // déjà possédé : une Honor Ball à la place
  const x = addChampion(s, pick(s, pool), { source: 'world', shiny: rand(s) < s.rules.shiny.chance, now: c.now });
  log(s, c.now, 'capture', `${nameOf(c.ctx, x.key)}, champion légendaire, rejoint ${x.status === 'team' ? 'l\'équipe' : 'le PC'} !`, { key: x.key });
  return { legendary: x.key, capture: { type: 'capture', key: x.key, source: 'world', shiny: x.shiny, link: x.link } };
}
// n parties de captivité, en gardant toujours un champion jouable dans l'équipe
function kidnap(s, keys, by, n) {
  const free = keys.filter((k) => ['team', 'pc', 'pension'].includes(s.champions[k]?.status));
  const out = [];
  for (const k of free) {
    const x = s.champions[k];
    if (x.status === 'team' && team(s).length <= 1) continue;
    Object.assign(x, { status: 'kidnapped', kidnappedBy: by, kidnapLeft: n, resting: false, inARow: 0 });
    out.push(k);
  }
  return out;
}
function release(s, c) { Object.assign(c, { status: 'pc', kidnappedBy: null, kidnapLeft: 0, corrupted: false, sinceLastPlayed: 0, mood: 'ok' }); if (slotsUsed(s) < s.rules.team.size) c.status = 'team'; }

// Fin d'un event : nettoie, donne les récompenses, raconte.
function close(s, c, { title, text, items = [], leg = undefined, perfect = false, tone = '', keys = [] }) {
  const { type } = s.world; const flawless = s.world.turns.length >= GAMES && s.world.turns.every((t) => t.win);
  const got = items.map((i) => give(s, c, i));
  const l = leg === undefined ? {} : legendary(s, c, leg);
  if (l.item) got.push(l.item);
  clear(s);
  if (!WORLDS[type].small) s.counters.worldLast = s.counters.counted;
  const n = ((s.counters.worlds ||= {})[type] ||= { done: 0, perfect: 0 });
  n.done++; if (perfect) n.perfect++; if (flawless) n.flawless = (n.flawless || 0) + 1;
  say(s, c, 'end', title, text, { type, items: got, legendary: l.legendary || null, perfect, tone, keys });
  if (l.capture) c.effects.push(l.capture);
}
function clear(s) {
  if (s.event?.world) { s.event = null; s.pcOpen = false; }
  s.world = null;
  for (const c of all(s)) c.frozen = false;
}

// ---------- les events ----------
// arrive   le boss débarque                       after   après une partie comptée (jouée avec un de tes champions)
// check    avertissement si le champion n'est pas jouable (undefined : pas d'avis)
// death    la défaite est réglée par l'event (true) au lieu de tuer le champion
// answer   le joueur (ou autoAnswer) a répondu     auto    réponse la plus douce quand il n'a rien choisi
// facts    ce que le panneau affiche               hint    rappel pendant la sélection
const EV = {
  // --- Lissandra : un champion gelé par partie, puis un sacrifice ---
  ice: {
    freeze(s, c) {
      const free = team(s).filter((x) => !x.frozen);
      if (free.length < 2) return null;
      const x = pick(s, free); x.frozen = true; x.resting = false;
      return x.key;
    },
    arrive(s, c) {
      const k = this.freeze(s, c);
      say(s, c, 'arrive', 'Le froid est tombé', `Lissandra pose le pied sur la montagne. ${k ? `${nameOf(c.ctx, k)} est pris dans la glace noire.` : ''}`, { keys: k ? [k] : [], tone: 'boss' });
    },
    check(s, key, ctx) { return s.champions[key]?.frozen ? `${nameOf(ctx, key)} est pris dans la glace noire : partie à vide.` : undefined; },
    after(s, c, { me, win }) {
      const w = s.world;
      const ended = w.game >= GAMES;
      const k = ended ? null : this.freeze(s, c);
      let thawed = null;
      if (!team(s).some((x) => !x.frozen)) { // plus personne de libre : elle relâche le plus fort
        const f = team(s).sort((a, b) => power(b) - power(a))[0];
        if (f && !ended) { f.frozen = false; thawed = f.key; }
      }
      if (!ended) {
        say(s, c, 'turn', k ? 'La glace avance' : 'La glace gémit', k ? `Un craquement dans la nuit. ${nameOf(c.ctx, k)} ne bouge plus.` : thawed ? `Tu n'avais plus personne. Lissandra laisse ${nameOf(c.ctx, thawed)} se dégager.` : 'Il ne reste plus assez de monde à geler.', { keys: k ? [k] : thawed ? [thawed] : [], tone: k ? 'bad' : '' });
        return;
      }
      const ice = team(s).filter((x) => x.frozen).map((x) => x.key);
      if (!ice.length || all(s).filter(isAlive).length < 2) return this.finish(s, c, null);
      ask(s, { id: 'sacrifice', title: 'Lissandra attend son dû', text: 'Choisis un champion dans la glace. Il n\'en sortira pas, mais tous les autres seront libres.', keys: ice, n: 1, danger: true, ok: 'L\'abandonner' });
      say(s, c, 'ask', 'Lissandra attend son dû', `${names(c.ctx, ice)} ${ice.length > 1 ? 'sont prisonniers' : 'est prisonnier'} de la glace. L'un d'eux doit y rester.`, { keys: ice, tone: 'boss' });
    },
    auto: (s, a) => ({ keys: weakest(s, a.keys).slice(0, 1) }),
    answer(s, a, p, c) { this.finish(s, c, p.keys[0]); },
    finish(s, c, dead) {
      if (dead) { s.champions[dead].frozen = false; kill(s, s.champions[dead], c.now, c.ctx, c.effects, 'offert à Lissandra'); }
      const lucky = !!dead && rand(s) < 0.2;
      close(s, c, {
        title: 'Le pacte est scellé', tone: 'good', perfect: lucky, items: ['trueIce'], ...(lucky ? { leg: 'Lissandra' } : {}),
        text: `${dead ? `${nameOf(c.ctx, dead)} reste dans la glace, les autres sont libres.` : 'La glace fond d\'elle-même.'} Lissandra te laisse un morceau de Glace pure${lucky ? ', et décide de te suivre' : ''}.`,
      });
    },
    force(s, c) { while (s.world.game < GAMES) { s.world.game++; if (s.world.game < GAMES) this.freeze(s, c); } this.after(s, c, {}); },
    facts: (s) => [{ label: 'Pris dans la glace', keys: team(s).filter((c) => c.frozen).map((c) => c.key), none: 'Personne' }],
  },

  // --- Kindred : chaque victoire peut ramener un mort, chaque défaite en réclame un deuxième ---
  masks: {
    eligible: (s) => reserve(s).length >= 6,
    arrive(s, c) { say(s, c, 'arrive', 'Les tambours résonnent', 'Agneau et Loup dansent autour du feu. Pendant 3 parties, l\'une rend des vies et l\'autre en réclame.', { tone: 'boss' }); },
    after(s, c, { me, win }) {
      const w = s.world;
      if (win) {
        const dead = souls(s).filter((x) => x.diedGame != null);
        const at = Math.max(...dead.map((x) => x.diedGame));
        const keys = dead.filter((x) => x.diedGame === at).map((x) => x.key);
        if (keys.length) {
          ask(s, { id: 'lamb', title: 'Agneau te tend la main', text: keys.length > 1 ? 'Loup en avait emporté deux. Agneau peut en ramener un.' : `Agneau peut ramener ${nameOf(c.ctx, keys[0])} parmi les vivants.`, keys, n: 1, skip: 'Le laisser reposer', ok: 'Ramener à la vie' });
          return say(s, c, 'ask', 'Agneau te tend la main', `Ta victoire l'a apaisée. Elle accepte de ramener ${names(c.ctx, keys, 'ou')}.`, { keys, tone: 'good' });
        }
        say(s, c, 'turn', 'Agneau sourit', 'Aucun mort à ramener : le festival continue.', { tone: 'good' });
      } else {
        const keys = reserve(s).filter((x) => x.key !== me.key).map((x) => x.key);
        if (all(s).filter(isAlive).length > 1 && keys.length) {
          ask(s, { id: 'wolf', title: 'Loup a encore faim', text: 'Offre-lui un autre champion. Il peut venir de ton PC ou de la pension.', keys, n: 1, danger: true, ok: 'L\'offrir à Loup' });
          return say(s, c, 'ask', 'Loup a encore faim', 'Une vie ne lui suffit pas. Tu dois lui offrir un deuxième champion.', { tone: 'boss' });
        }
        say(s, c, 'turn', 'Loup s\'éloigne', 'Il n\'y a plus assez de monde ici pour l\'intéresser.', {});
      }
      if (w.game >= GAMES) this.finish(s, c);
    },
    auto: (s, a, played) => ({ keys: (a.id === 'wolf' ? weakest(s, a.keys.filter((k) => k !== played || a.keys.length === 1)) : weakest(s, a.keys).reverse()).slice(0, 1) }),
    answer(s, a, p, c) {
      const k = p.keys?.[0];
      if (a.id === 'lamb' && k) { revive(s, s.champions[k], c.now, c.ctx, c.effects, 'le Festival des Masques'); s.world.story = { title: 'Agneau a tenu parole', text: `${nameOf(c.ctx, k)} est de retour.` }; }
      if (a.id === 'wolf' && k) { kill(s, s.champions[k], c.now, c.ctx, c.effects, 'offert à Loup'); s.world.story = { title: 'Loup est repu', text: `${nameOf(c.ctx, k)} a disparu dans la nuit.` }; }
      if (s.world.game >= GAMES) this.finish(s, c);
    },
    finish(s, c) {
      const n = wins(s.world);
      const mask = n === GAMES ? 'lambMask' : n === 0 ? 'wolfMask' : null;
      s.masks ||= { lamb: false, wolf: false };
      if (mask) s.masks[mask === 'lambMask' ? 'lamb' : 'wolf'] = true;
      const both = !!mask && s.masks.lamb && s.masks.wolf && !s.masks.kindred;
      if (both) s.masks.kindred = true;
      close(s, c, {
        title: 'Les tambours se taisent', perfect: both, tone: mask === 'lambMask' ? 'good' : '', items: mask ? [mask] : [], ...(both ? { leg: 'Kindred' } : {}),
        text: both ? 'Tu as réuni les deux masques. Agneau et Loup ne te quitteront plus.' : mask === 'lambMask' ? 'Trois victoires : Agneau te laisse son masque.' : mask ? 'Trois défaites : Loup, enfin rassasié, te laisse son masque.' : 'Ni Agneau ni Loup n\'a eu le dernier mot. Ils repartent avec leurs masques.',
      });
    },
    facts: (s) => [{ label: 'Masque d\'Agneau', value: s.masks?.lamb ? 'Obtenu' : '3 victoires' }, { label: 'Masque de Loup', value: s.masks?.wolf ? 'Obtenu' : '3 défaites' }],
  },

  // --- Mordekaiser : seuls les morts peuvent jouer ---
  death: {
    eligible: (s) => souls(s).length >= GAMES,
    left: (s) => souls(s).filter((c) => !s.world.turns.some((t) => t.key === c.key)),
    arrive(s, c) { say(s, c, 'arrive', 'Le Royaume des Morts s\'ouvre', 'Mordekaiser appelle tes champions tombés. Pendant 3 parties, eux seuls peuvent combattre.', { keys: souls(s).map((x) => x.key), tone: 'boss' }); },
    check(s, key, ctx) {
      const x = s.champions[key]; const n = nameOf(ctx, key);
      if (s.world.turns.some((t) => t.key === key)) return `${n} a déjà livré sa bataille : partie à vide.`;
      if (x.exiled) return `L'âme de ${n} est exilée pour toujours : partie à vide.`;
      return x.status === 'dead' ? null : 'Mordekaiser n\'accepte que les morts : partie à vide.';
    },
    death(s, c, me) { me.exiled = true; return true; },
    after(s, c, { me, win }) {
      say(s, c, 'turn', win ? 'Une âme arrachée' : 'Une âme perdue', win ? `${nameOf(c.ctx, me.key)} a gagné le droit de revenir.` : `${nameOf(c.ctx, me.key)} est exilé dans le Royaume des Morts, pour toujours.`, { keys: [me.key], tone: win ? 'good' : 'bad' });
      if (s.world.game >= GAMES || !this.left(s).length) this.finish(s, c);
    },
    finish(s, c) {
      const back = s.world.turns.filter((t) => t.win && s.champions[t.key]?.status === 'dead').map((t) => t.key);
      const n = wins(s.world); const perfect = n === GAMES;
      for (const k of back) Object.assign(s.champions[k], { status: 'revenant', revenantLeft: n, revivedGame: s.counters.counted, resting: false, sinceLastPlayed: 0, inARow: 0, mood: 'ok' });
      close(s, c, {
        title: 'Les portes se referment', tone: n ? 'good' : 'bad', perfect, keys: back, items: perfect ? ['deathMace'] : [], ...(perfect ? { leg: 'Mordekaiser' } : {}),
        text: back.length ? `${names(c.ctx, back)} ${back.length > 1 ? 'reviennent chacun' : 'revient'} pour ${plural(n, 'partie')}, à jouer quand tu veux.${perfect ? ' Mordekaiser s\'incline et te laisse sa masse.' : ''}` : 'Aucune âme n\'a pu être sauvée.',
      });
    },
    facts(s) {
      const w = s.world;
      return [{ label: 'Peuvent combattre', keys: this.left(s).map((c) => c.key), none: 'Personne' }, { label: 'Âmes sauvées', keys: w.turns.filter((t) => t.win).map((t) => t.key), none: 'Aucune' }, ...(w.turns.some((t) => !t.win) ? [{ label: 'Exilés', keys: w.turns.filter((t) => !t.win).map((t) => t.key), bad: true }] : [])];
    },
  },

  // --- Tahm Kench : des tours de roue contre des vies ---
  market: {
    // le prix des tours reste secret jusqu'à l'addition : aucun texte ne doit l'annoncer avant
    offer(s) {
      const w = s.world;
      ask(s, {
        id: 'market', title: w.spins ? 'Encore un tour ?' : 'Un tour de roue, l\'ami ?', keys: [],
        text: 'Un champion à chaque tour, 1 chance sur 10 de shiny.',
        ops: [{ op: 'spin', label: 'Tourner la roue' }, { op: 'leave', label: w.spins ? 'J\'ai fini' : 'Non merci' }],
      });
    },
    due: (s) => s.world.spins - s.world.shinies,
    arrive(s, c) {
      Object.assign(s.world, { phase: 'market', spins: 0, shinies: 0, won: [] });
      s.pcOpen = true; // l'équipe se change librement tant que le marché est ouvert
      this.offer(s);
      say(s, c, 'ask', 'Un bateau accoste', 'Tahm Kench t\'offre jusqu\'à 3 tours de roue.', { tone: 'boss', first: true });
    },
    auto: (s, a, played) => (a.id === 'debt' ? { keys: weakest(s, a.keys).sort((x, y) => (x === played) - (y === played)).slice(0, a.n) } : { op: 'leave' }), // jamais celui qui vient de jouer, sauf s'il ne reste que lui
    answer(s, a, p, c) {
      const w = s.world;
      if (a.id === 'debt') {
        for (const k of p.keys) kill(s, s.champions[k], c.now, c.ctx, c.effects, 'dévoré par Tahm Kench');
        return this.finish(s, c);
      }
      if (p.op === 'spin') {
        const free = (c.ctx.champions || []).map((x) => x.key).filter((k) => !s.champions[k] && !c.excluded.has(k) && !(s.rules.legendary.enabled && LEGENDARIES.includes(k)));
        if (!free.length) throw new RuleError('Il ne reste aucun champion à gagner.');
        const candidates = sample(s, free, 12).map((key) => ({ key, weight: 1 }));
        const key = pick(s, candidates).key;
        const shiny = !!w.lucky || rand(s) < MARKET_SHINY; w.lucky = false;
        const x = addChampion(s, key, { source: 'market', shiny, now: c.now });
        w.spins++; if (shiny) w.shinies++; w.won.push(key);
        log(s, c.now, 'capture', `Le Marché : ${nameOf(c.ctx, key)} rejoint ${x.status === 'team' ? 'l\'équipe' : 'le PC'}.${shiny ? ' ✨ Shiny !' : ''}`, { key });
        c.effects.push({ type: 'wheelSpun', candidates, result: key, chosen: false }, { type: 'capture', key, source: 'market', shiny, link: x.link });
        if (w.spins < GAMES) return this.offer(s);
      }
      s.pcOpen = false;
      if (!w.spins) return close(s, c, { title: 'Le bateau repart', text: 'Tahm Kench soulève son chapeau. « Une autre fois, peut-être. »' });
      w.phase = 'debt';
      say(s, c, 'turn', 'Marché conclu', 'Tahm Kench repassera après ta prochaine partie. Garde la même équipe d\'ici là.', { tone: 'good' });
    },
    after(s, c, { me }) {
      const w = s.world;
      const keys = team(s).map((x) => x.key);
      const n = Math.min(this.due(s), keys.length - (all(s).some((x) => isAlive(x) && x.status !== 'team') ? 0 : 1));
      if (n <= 0) return this.finish(s, c);
      ask(s, { id: 'debt', title: 'L\'addition, s\'il te plaît', text: `Tahm Kench va dévorer ${plural(n, 'champion')} de ton équipe. À toi de choisir.`, keys, n, danger: true, ok: 'Payer' });
      say(s, c, 'ask', 'L\'addition, s\'il te plaît', `Chaque tour se paie. Il lui faut ${plural(n, 'champion')} de ton équipe.`, { tone: 'boss' });
    },
    finish(s, c) {
      const w = s.world; const perfect = w.spins >= GAMES && w.shinies > 0;
      close(s, c, {
        title: 'Le bateau repart', tone: perfect ? 'good' : '', perfect, items: perfect ? ['goldCoin'] : [], ...(perfect ? { leg: 'TahmKench' } : {}),
        text: perfect ? 'Trois tours et un shiny : Tahm Kench reste avec toi et te laisse une Pièce d\'or.' : this.due(s) > 0 ? 'Tahm Kench s\'éloigne, le ventre plein.' : 'Tahm Kench soulève son chapeau et s\'éloigne.',
      });
    },
    lock: (s) => (s.world.phase === 'debt' || s.world.ask?.id === 'debt' ? 'Tahm Kench surveille ton équipe : impossible d\'y toucher avant la fin de ta prochaine partie.' : null),
    facts(s) { const w = s.world; return [{ label: 'Tours pris', value: `${w.spins} sur ${GAMES}` }, { label: 'Shiny', value: String(w.shinies) }, ...(w.ask?.id === 'debt' ? [{ label: 'Ta dette', value: plural(this.due(s), 'champion'), bad: true }] : []), ...(w.won.length ? [{ label: 'Gagnés au marché', keys: w.won }] : [])]; },
    steps: ['Le marché', 'Ta prochaine partie', 'Le départ'],
    step: (s) => (s.world.phase === 'market' ? 0 : s.world.ask?.id === 'debt' ? 2 : 1),
  },

  // --- Pyke : trois contrats ---
  list: {
    eligible: (s) => team(s).length >= GAMES + 1,
    mark: (s) => s.world.marks[s.world.game],
    arrive(s, c) {
      Object.assign(s.world, { marks: sample(s, team(s), GAMES).map((x) => x.key), target: null, struck: [] });
      say(s, c, 'arrive', 'Ton nom est sur la liste', `Pyke sort de l'eau, un carnet trempé à la main. ${names(c.ctx, s.world.marks)} y sont écrits.`, { keys: s.world.marks, tone: 'boss' });
    },
    live(s, c, enemies) {
      const w = s.world;
      if (w.target || !enemies.length) return false;
      w.target = pick(s, enemies);
      say(s, c, 'target', `Contrat : ${nameOf(c.ctx, w.target)}`, `Participe à ${LIST_KILLS} kills sur lui pour rayer ${nameOf(c.ctx, this.mark(s))} de la liste.`, { keys: [w.target], tone: 'boss' });
      return true;
    },
    after(s, c, { game }) {
      const w = s.world; const mark = w.marks[w.game - 1];
      const hits = game?.takedowns || game?.kills || {};
      // contrat jamais vu (NuzLoL ouvert en cours de partie) : on retient l'adversaire le plus favorable
      const target = w.target || Object.keys(hits).sort((a, b) => hits[b] - hits[a])[0] || null;
      const n = hits[target] || 0; const ok = n >= LIST_KILLS;
      Object.assign(w.turns.at(-1), { mark, target, n, ok });
      if (ok) w.struck.push(mark);
      w.target = null;
      say(s, c, 'turn', ok ? 'Un nom rayé' : 'Le nom reste écrit', ok ? `Contrat rempli sur ${nameOf(c.ctx, target)} : ${nameOf(c.ctx, mark)} n'est plus sur la liste.` : `${target ? `${n} sur ${LIST_KILLS} contre ${nameOf(c.ctx, target)}. ` : ''}Pyke garde ${nameOf(c.ctx, mark)} à l'œil.`, { keys: [mark], tone: ok ? 'good' : 'bad' });
      if (w.game >= GAMES) this.finish(s, c);
    },
    finish(s, c) {
      const left = s.world.marks.filter((k) => !s.world.struck.includes(k)); const n = left.length;
      const taken = kidnap(s, left, 'list', n);
      close(s, c, {
        title: n ? 'Pyke retourne à l\'eau' : 'La liste est vide', tone: n <= 1 ? 'good' : 'bad', perfect: !n, keys: taken, items: n <= 1 ? ['drownedList'] : [], ...(n ? {} : { leg: null }),
        text: `${taken.length ? `Il emporte ${names(c.ctx, taken)} pour ${plural(n, 'partie')}.` : n ? 'Personne à emporter : les noms restants sont déjà morts.' : 'Tous les noms sont rayés. Pyke referme son carnet et te le tend.'}${n === 1 ? ' Il oublie son carnet derrière lui.' : ''}`,
      });
    },
    lock(s, key) { const w = s.world; return w.marks.includes(key) && !w.struck.includes(key) ? 'Ce champion est sur la liste de Pyke : impossible de le déplacer.' : null; },
    facts(s) { const w = s.world; return [{ label: 'Contrat du moment', keys: [this.mark(s)].filter(Boolean), text: w.target ? null : `Son adversaire sera désigné en début de partie.` }, ...(w.target ? [{ label: 'Cible', keys: [w.target], bad: true, value: `${LIST_KILLS} kills` }] : []), { label: 'Rayés', keys: w.struck, none: 'Aucun' }]; },
    hint: (s, key, ctx) => `Contrat de Pyke : participe à ${LIST_KILLS} kills sur l'adversaire désigné pour sauver ${nameOf(ctx, s.world.marks[s.world.game])}.`,
  },

  // --- Rhaast : âmes rouges contre âmes bleues ---
  scythe: {
    arrive(s, c) {
      Object.assign(s.world, { bearer: null, red: 0, blue: 0 });
      const keys = team(s).map((x) => x.key);
      ask(s, { id: 'bearer', title: 'Qui portera la faux ?', text: 'Joue-le pendant 3 parties : il ne pourra pas mourir. Mais la faux, elle, choisit qui la mérite.', keys, n: 1, ok: 'Lui confier la faux' });
      say(s, c, 'ask', 'La faux murmure', 'Elle est plantée dans la neige, au milieu du sentier. « Prends-moi », dit Rhaast. L\'un des tiens doit la porter.', { tone: 'boss' });
    },
    auto: (s, a, played) => ({ keys: a.keys.includes(played) ? [played] : weakest(s, a.keys).slice(-1) }),
    answer(s, a, p, c) { if (!p.keys[0]) return clear(s); s.world.bearer = p.keys[0]; s.champions[p.keys[0]].resting = false; say(s, c, 'chosen', 'La faux a un porteur', `${nameOf(c.ctx, p.keys[0])} la soulève. Rhaast rit doucement.`, { keys: p.keys }); },
    death: (s, c, me) => me.key === s.world.bearer,
    after(s, c, { me, win, game }) {
      const w = s.world; const mine = me.key === w.bearer;
      let red = 0; let blue = 0;
      if (mine) for (const [k, n] of Object.entries(game?.kills || {})) { if (['Tank', 'Fighter'].includes(tagsOf(c.ctx, k)[0])) red += n; else blue += n; }
      if (!win || !mine) red += RED_FAULT;
      w.red += red; w.blue += blue;
      Object.assign(w.turns.at(-1), { red, blue });
      const why = !mine ? `${nameOf(c.ctx, w.bearer)} n'a pas combattu : Rhaast en profite.` : !win ? 'La défaite nourrit Rhaast.' : '';
      say(s, c, 'turn', red > blue ? 'Rhaast gagne du terrain' : 'Le porteur résiste', `Cette partie : ${blue} âme${blue > 1 ? 's' : ''} bleue${blue > 1 ? 's' : ''}, ${red} rouge${red > 1 ? 's' : ''}. ${why}`.trim(), { keys: [w.bearer], tone: red > blue ? 'bad' : 'good' });
      if (w.game >= GAMES || !isAlive(s.champions[w.bearer] || {})) this.finish(s, c);
    },
    finish(s, c) {
      const w = s.world; const x = s.champions[w.bearer]; const blue = w.blue > w.red; const n = nameOf(c.ctx, w.bearer);
      if (x && !blue) x.darkin = true;
      close(s, c, {
        title: blue ? 'Rhaast se tait' : 'Un Darkin est né', perfect: blue, keys: [w.bearer], tone: blue ? 'good' : 'bad', items: ['scythe'], ...(blue ? { leg: null } : {}),
        text: blue ? `${n} a dompté la faux. Elle est à toi.` : `Rhaast a pris ${n}. Il gagne le double d'XP, mais à sa prochaine défaite il dévorera ton champion le plus faible.`,
      });
    },
    lock: (s, key) => (s.world.bearer === key ? 'Il porte la faux de Rhaast : impossible de le déplacer.' : null),
    must: (s) => s.world.bearer,
    facts(s) { const w = s.world; return [{ label: 'Porteur', keys: w.bearer ? [w.bearer] : [], none: 'À choisir' }, { duel: [w.blue, w.red], label: 'Âmes' }]; },
    hint: (s, key, ctx) => (!s.world.bearer ? null : key === s.world.bearer ? `${nameOf(ctx, key)} porte la faux : il ne peut pas mourir.` : s.world.excused ? 'Ton porteur est banni ou pris : cette partie ne comptera pas pour la faux.' : `${nameOf(ctx, s.world.bearer)} porte la faux : jouer quelqu'un d'autre donne ${RED_FAULT} âmes rouges.`),
  },

  // --- Xerath : toute l'équipe prête ses niveaux à un élu ---
  sun: {
    eligible: (s) => s.rules.levels.enabled && team(s).filter((c) => c.level >= 2).length >= 3,
    arrive(s, c) {
      Object.assign(s.world, { elu: null, lent: [], notches: 0 });
      ask(s, { id: 'elu', title: 'Qui montera vers le soleil ?', text: 'Les autres champions de ton équipe lui prêtent chacun un niveau, sauf ceux de niveau 1. Joue-le pendant 3 parties : il ne pourra pas mourir.', keys: team(s).map((x) => x.key), n: 1, ok: 'Le désigner' });
      say(s, c, 'ask', 'Le disque s\'éveille', 'Un disque d\'or se lève derrière la montagne. Xerath attend que tu désignes ton élu.', { tone: 'boss' });
    },
    auto: (s, a, played) => ({ keys: a.keys.includes(played) ? [played] : weakest(s, a.keys).slice(-1) }),
    answer(s, a, p, c) {
      const w = s.world; if (!p.keys[0]) return clear(s);
      w.elu = p.keys[0]; s.champions[w.elu].resting = false;
      for (const x of team(s)) {
        if (x.key === w.elu || x.level < 2) continue;
        x.peak = Math.max(x.peak || 0, x.level); // les récompenses de niveau ne se gagnent pas deux fois
        x.level--; x.xp = Math.min(x.xp, xpToNext(x.level) - 1); stageFor(s, x); w.lent.push(x.key);
      }
      say(s, c, 'chosen', 'L\'élu est désigné', `${nameOf(c.ctx, w.elu)} porte ${plural(w.lent.length, 'niveau')} de ses compagnons.`, { keys: [w.elu] });
    },
    death: (s, c, me) => me.key === s.world.elu,
    after(s, c, { me, win }) {
      const w = s.world; const up = win && me.key === w.elu;
      if (up) w.notches++;
      w.turns.at(-1).ok = up;
      say(s, c, 'turn', up ? 'Le disque s\'élève' : 'Le disque vacille', up ? `Cran ${w.notches} sur ${GAMES}.` : me.key === w.elu ? 'Une défaite : le disque ne bouge pas, mais l\'élu tient bon.' : `${nameOf(c.ctx, w.elu)} n'a pas combattu : le disque ne bouge pas.`, { keys: [w.elu], tone: up ? 'good' : 'bad' });
      if (w.game >= GAMES || !isAlive(s.champions[w.elu] || {})) this.finish(s, c);
    },
    finish(s, c) {
      const w = s.world; const n = w.notches; const x = s.champions[w.elu]; const name = nameOf(c.ctx, w.elu); let taken = [];
      if (n >= GAMES) { x.ascended = true; for (let i = 0; i < w.lent.length; i++) levelUp(s, x, c.now, c.ctx, c.effects); }
      else if (n === 2) for (const k of w.lent) { const y = s.champions[k]; if (y && y.level < s.rules.levels.max) { y.level++; stageFor(s, y); } }
      else taken = kidnap(s, [w.elu], 'sun', GAMES - n);
      close(s, c, {
        title: n >= GAMES ? 'Transcendance !' : n === 2 ? 'Le disque se couche' : 'Le disque s\'effondre', perfect: n >= GAMES, tone: n >= 2 ? 'good' : 'bad', keys: [w.elu], items: n >= 2 ? ['solarShard'] : [], ...(n >= GAMES ? { leg: null } : {}),
        text: n >= GAMES ? `${name} garde tous les niveaux prêtés et peut désormais dépasser le niveau ${s.rules.levels.max}.` : n === 2 ? 'Il a manqué un cran. Chacun récupère son niveau.' : `Les niveaux prêtés sont perdus.${taken.length ? ` Xerath enferme ${name} pour ${plural(GAMES - n, 'partie')}.` : ''}`,
      });
    },
    lock: (s, key) => (s.world.elu === key || s.world.lent.includes(key) ? 'Il est lié au Disque solaire : impossible de le déplacer.' : null),
    must: (s) => s.world.elu,
    facts(s) { const w = s.world; return [{ label: 'Élu', keys: w.elu ? [w.elu] : [], none: 'À choisir' }, { label: 'Crans du disque', value: `${w.notches} sur ${GAMES}` }, ...(w.lent.length ? [{ label: 'Ont prêté un niveau', keys: w.lent }] : [])]; },
    hint: (s, key, ctx) => (!s.world.elu ? null : key === s.world.elu ? `${nameOf(ctx, key)} est l'élu : gagne pour faire monter le disque.` : s.world.excused ? 'Ton élu est banni ou pris : cette partie ne comptera pas pour le disque.' : `${nameOf(ctx, s.world.elu)} est l'élu : sans lui, le disque ne montera pas.`),
  },

  // --- Zilean : trois parties en suspens ---
  time: {
    eligible: (s) => team(s).length >= GAMES + 1,
    arrive(s, c) { s.world.games = []; say(s, c, 'arrive', 'L\'heure se brise', 'Les flocons restent en l\'air. Les 3 prochaines parties seront notées par Zilean, sans rien changer tout de suite.', { tone: 'boss' }); },
    check: (s, key, ctx) => (s.world.turns?.some((t) => t.key === key) ? `${nameOf(ctx, key)} est déjà pris dans une heure suspendue : partie à vide.` : undefined),
    // la partie est notée au lieu d'être appliquée
    record(s, c, game, joker) {
      const w = s.world; w.game++;
      w.games.push({ game, joker }); w.turns.push({ key: game.champion, win: !!game.win });
      c.effects.push({ type: 'result', win: !!game.win, key: game.champion, kills: Object.values(game.kills || {}).reduce((a, b) => a + b, 0) });
      say(s, c, 'turn', 'Partie suspendue', `${game.win ? 'Une victoire' : 'Une défaite'} avec ${nameOf(c.ctx, game.champion)}, notée dans le sablier.`, { keys: [game.champion], tone: game.win ? 'good' : 'bad' });
      if (w.game >= GAMES || !team(s).some((x) => !w.turns.some((t) => t.key === x.key))) this.choose(s, c);
    },
    choose(s, c) {
      const w = s.world; const keys = w.turns.map((t) => t.key);
      ask(s, { id: 'erase', title: 'Quelle heure effacer ?', text: 'La partie choisie n\'aura jamais eu lieu, mais son champion se perd dans le temps pour 2 parties. Les autres s\'appliquent tout de suite.', keys, notes: Object.fromEntries(w.turns.map((t) => [t.key, t.win ? 'victoire' : 'défaite'])), n: 1, skip: 'Ne rien effacer', ok: 'Effacer cette partie' });
      say(s, c, 'ask', 'Quelle heure effacer ?', 'Le sablier est plein. Zilean te laisse reprendre une des trois parties.', { keys, tone: 'boss' });
    },
    auto(s) { const lost = s.world.turns.filter((t) => !t.win && s.champions[t.key]).map((t) => t.key); return lost.length ? { keys: weakest(s, lost).slice(-1) } : { skip: true }; },
    answer(s, a, p, c) {
      const w = s.world; const gone = p.keys?.[0] || null;
      const kept = w.games.filter((g) => g.game.champion !== gone); const won = kept.filter((g) => g.game.win).length; const perfect = !gone && won === GAMES;
      s.world = null; // les parties gardées s'appliquent comme des parties normales
      for (const g of kept) {
        if (s.status !== 'active') break;
        s.joker = g.joker;
        const r = processGame(s, g.game, { now: c.now, ctx: c.ctx, replay: true });
        s = r.state; c.effects.push(...r.effects);
      }
      s.world = w; w.ask = null;
      const taken = gone ? kidnap(s, [gone], 'time', 2) : [];
      close(s, c, {
        title: 'Le temps reprend', tone: won >= 2 ? 'good' : '', perfect, items: won >= 2 ? ['hourglass'] : [], ...(perfect ? { leg: null } : {}), keys: taken,
        text: `${gone ? `La partie de ${nameOf(c.ctx, gone)} n'a jamais eu lieu.${taken.length ? ' Il se perd dans le temps pour 2 parties.' : ''}` : 'Tu n\'as rien effacé.'} ${kept.length > 1 ? 'Les autres parties s\'appliquent d\'un coup.' : ''}`.trim(),
      });
      return s;
    },
    finish(s, c) { if (s.world.games.length) return this.choose(s, c); close(s, c, { title: 'Le temps reprend', text: 'Le sablier était vide : rien n\'a changé.' }); },
    lock: (s, key) => (s.world.turns.some((t) => t.key === key) ? 'Il est pris dans une heure suspendue : impossible de le déplacer.' : null),
    facts: (s) => [{ label: 'Heures suspendues', turns: true, keys: s.world.turns.map((t) => t.key), none: 'Aucune pour l\'instant' }],
    hint: () => 'Partie suspendue : rien ne s\'appliquera avant la fin de l\'event.',
  },

  // --- Swain : tout le salon contre Noxus ---
  conquest: {
    eligible: (s, ctx) => (ctx.roomPlayers || 0) >= 2,
    chained: (s) => all(s).filter((c) => c.status === 'kidnapped' && c.kidnappedBy === 'conquest'),
    arrive(s, c) {
      Object.assign(s.world, { id: s.world.id || `${c.now.toString(36)}${Math.floor(rand(s) * 1e6)}`, until: c.now + SWAIN_HOURS * 3600e3, freed: 0, helped: 0 });
      say(s, c, 'arrive', 'Noxus encercle les montagnes', 'L\'armée de Swain attaque tout le salon. Chacun a 3 parties à jouer, et seuls tes amis peuvent libérer tes prisonniers.', { tone: 'boss', share: { op: 'start', id: s.world.id } });
    },
    death(s, c, me) {
      if (me.status !== 'team') return false;
      Object.assign(me, { status: 'kidnapped', kidnappedBy: 'conquest', kidnapLeft: 0, resting: false, inARow: 0 });
      return true;
    },
    after(s, c, { me, win }) {
      const w = s.world;
      const share = win ? { op: 'free', id: w.id, key: me.key, tags: tagsOf(c.ctx, me.key) } : null;
      const over = w.game >= GAMES;
      if (over) w.phase = 'wait';
      say(s, c, 'turn', win ? 'Une brèche dans les lignes' : 'Un prisonnier de plus', `${win ? 'Ta victoire peut libérer un prisonnier chez un ami.' : `${nameOf(c.ctx, me.key)} est emmené au camp de Swain. Un ami doit gagner avec un champion de la même classe pour le libérer.`}${over ? ' Tes 3 parties sont jouées : tu peux continuer ta run en attendant les autres.' : ''}`, { keys: [me.key], tone: win ? 'good' : 'bad', share });
    },
    // un ami a gagné : un prisonnier de la même classe est libéré
    freed(s, c, { key, tags = [], from = 'Un ami' }) {
      const x = this.chained(s).sort((a, b) => power(b) - power(a)).find((y) => tagsOf(c.ctx, y.key).some((t) => tags.includes(t)));
      if (!x) return false;
      release(s, x); s.world.freed++;
      say(s, c, 'freed', `${nameOf(c.ctx, x.key)} est libre !`, `${from} a gagné avec ${nameOf(c.ctx, key)} et brisé ses chaînes.`, { keys: [x.key], tone: 'good' });
      return true;
    },
    finish(s, c, others = 0) {
      const left = this.chained(s); const total = left.length + others; const n = Math.min(total, SWAIN_MAX_CAPTIVITY); const { id } = s.world;
      for (const x of left) x.kidnapLeft = n;
      s.conquest = { id, left: left.length }; // pour le bilan des amis qui n'ont pas encore terminé
      close(s, c, {
        title: total ? 'Swain compte ses prisonniers' : 'Noxus bat en retraite', perfect: !total, tone: total <= 1 ? 'good' : 'bad', keys: left.map((x) => x.key), items: total <= 1 ? ['banner'] : [], ...(total ? {} : { leg: null }),
        text: total ? `${plural(total, 'prisonnier')} dans tout le salon.${left.length ? ` ${names(c.ctx, left.map((x) => x.key))} ${left.length > 1 ? 'restent enfermés' : 'reste enfermé'} pour ${plural(n, 'partie')}.` : ' Aucun n\'est à toi.'}` : 'Aucun prisonnier dans tout le salon. Swain vous salue et se retire.',
      });
    },
    facts(s) { const w = s.world; return [{ label: 'Tes prisonniers', keys: this.chained(s).map((c) => c.key), none: 'Aucun' }, { label: 'Libérés', value: String(w.freed) }, { label: 'Fin au plus tard', until: w.until }]; },
    hint: () => 'Une victoire peut libérer un prisonnier chez un ami, une défaite enchaîne ton champion.',
  },
};
export const WORLD_TYPES = Object.keys(EV);
const cur = (s) => EV[s.world?.type]; // undefined pour la Brume noire

// ---------- tirage commun ----------
// Un seul tirage pour tous les events, donc le rythme ne dépend pas de leur nombre. On évite les répétitions.
// Tout ce qui décide de l'arrivée d'un World Event après la prochaine partie, en clair : { chance, missing, types }.
// missing : les conditions qui manquent (vide : le tirage a lieu) ; types : les events possibles, à parts égales
export function worldOdds(s, season = null, ctx = {}) {
  const r = s.rules.world; const missing = [];
  if (!r.enabled || !s.rules.events.enabled) missing.push('Les World Events sont désactivés.');
  if (season?.noNegative) missing.push('C\'est la Semaine tranquille.');
  if (s.world) missing.push(`${WORLDS[s.world.type].name} est en cours.`);
  if (team(s).length < r.minTeam) missing.push(`Il faut ${r.minTeam} champions dans l'équipe.`);
  if (needsSmall(s)) missing.push('Un petit event doit tomber avant le prochain World Event.');
  const can = (t) => t === 'mist' || !EV[t].eligible || EV[t].eligible(s, ctx);
  const pool = r.pool.filter((t) => LIVE_WORLDS.includes(t) && can(t));
  if (!pool.length) missing.push('Aucun World Event possible.');
  const seen = s.worldSeen || []; const fresh = pool.filter((t) => !seen.includes(t));
  const other = pool.filter((t) => t !== seen.at(-1)); // tous vus : on recommence, sans répéter le dernier
  return { chance: Math.min(1, r.chance * (season?.worldMult || 1)), missing, types: fresh.length ? fresh : other.length ? other : pool };
}
// Un petit event doit séparer deux World Events (sauf si les petits events sont coupés dans les règles).
const needsSmall = (s) => { const e = s.rules.events; return !s.smallSince && e.enabled && e.chance > 0 && e.pool.length > 0; };
export const smallDue = (s) => needsSmall(s) && s.counters.counted - (s.counters.worldLast || 0) >= s.rules.world.smallWithin;
export function worldRolls(s, season, ctx = {}) {
  const { chance, missing, types } = worldOdds(s, season, ctx);
  return missing.length || rand(s) >= chance ? null : pick(s, types);
}
export function worldStart(s, type, now, ctx, effects, extra = {}) {
  if (!WORLDS[type].small) {
    const seen = (s.worldSeen || []).filter((t) => t !== type);
    s.worldSeen = [...(LIVE_WORLDS.every((t) => t === type || seen.includes(t) || !s.rules.world.pool.includes(t)) ? [] : seen), type];
    s.smallSince = false;
    s.counters.worldLast = s.counters.counted;
  }
  if (type === 'mist') return M.mistStart(s, now, ctx, effects);
  s.world = { type, phase: 'horizon', game: 0, turns: [], ask: null, story: null, since: s.counters.counted, dir: M.nextDir(s), ...extra };
  effects.push({ type: 'world', world: type, step: 'horizon' });
  if (WORLDS[type].small) return; // un bateau au loin, et rien d'autre
  // rien ne l'annonce : le joueur voit un Centre Pokémon ordinaire, et doit remarquer ce qui se passe au loin
  s.pcOpen = true;
  s.event = { type: 'pc', name: EVENTS.pc.name, text: EVENTS.pc.text(), world: true };
  log(s, now, 'event', `${EVENTS.pc.name} : ${EVENTS.pc.text()}`);
}
// Le Marché est un petit event : le bateau apparaît au loin, et accoste après la partie suivante.
export function marketStart(s, c) {
  if (s.world || team(s).length < s.rules.world.minTeam) return false;
  worldStart(s, 'market', c.now, c.ctx, c.effects);
  return true;
}
function arrive(s, c) {
  if (s.event?.world) s.event = null;
  s.pcOpen = false;
  s.world.phase = 'play';
  for (const x of team(s)) { x.resting = false; x.inARow = 0; }
  cur(s).arrive(s, c);
}

// ---------- prises dans le déroulé d'une partie ----------
const active = (s) => !!cur(s) && s.world.phase !== 'horizon';

// avertissement de l'event pour ce champion ; undefined quand il n'a rien à dire
export function worldCheck(s, key, ctx) {
  if (!active(s) || s.world.phase === 'wait' || !s.champions[key]) return undefined;
  return cur(s).check?.(s, key, ctx);
}
export const worldRecords = (s) => active(s) && s.world.type === 'time' && !s.world.ask;
export function worldRecord(s, c, game, joker) { cur(s).record(s, c, game, joker); }

// L'event règle lui-même la défaite ? Sinon le champion meurt normalement.
export function worldDeath(s, me, c) {
  if (!active(s) || s.world.phase === 'wait' || !cur(s).death?.(s, c, me)) return false;
  return true;
}

export function worldAfterGame(s, { me, win, joker, game, ...c }) {
  if (s.world?.type === 'mist') return M.mistAfterGame(s, { me, win, joker, ...c });
  const def = cur(s);
  if (!def || s.status !== 'active') return;
  if (s.world.phase === 'horizon') {
    // l'équipe a fondu entre-temps : le boss passe son chemin, comme il était venu
    if (s.world.type !== 'death' && team(s).length < (s.world.type === 'list' ? GAMES : 1)) return clear(s);
    return arrive(s, c);
  }
  if (s.world.phase === 'wait') { // la conquête attend les autres joueurs : une victoire peut encore les aider
    if (win && !joker) c.effects.push({ type: 'world', world: s.world.type, step: 'help', silent: true, share: { op: 'free', id: s.world.id, key: me.key, tags: tagsOf(c.ctx, me.key) } });
    return;
  }
  const must = def.must?.(s);
  if (joker || (s.world.excused && must && me.key !== must)) {
    s.world.excused = null;
    log(s, c.now, 'world', joker ? 'Partie jouée avec un joker : elle ne compte pas pour le World Event.' : `${nameOf(c.ctx, must)} était banni ou pris : la partie ne compte pas pour le World Event.`);
    return;
  }
  s.world.excused = null;
  s.world.game++;
  s.world.turns.push({ key: me.key, win });
  def.after(s, c, { me, win, game });
}

// Prisonniers des boss : une partie de moins.
export function worldCaptives(s, now, ctx, effects) {
  M.mistCaptives(s, now, ctx, effects);
  for (const c of all(s)) {
    if (c.status !== 'kidnapped' || !EV[c.kidnappedBy]) continue;
    if (c.kidnappedBy === 'conquest' && s.world?.type === 'conquest' && !c.kidnapLeft) continue; // attend un ami
    if (--c.kidnapLeft > 0) continue;
    const by = c.kidnappedBy;
    release(s, c);
    log(s, now, 'event', `${WORLDS[by].boss} relâche ${nameOf(ctx, c.key)}.`, { key: c.key });
    effects.push({ type: 'rescued', key: c.key, from: by });
  }
}
export const captorName = (c) => (c.kidnappedBy === 'viego' ? 'Viego' : WORLDS[c.kidnappedBy]?.boss) || null;

// Un revenant de Mordekaiser vient de jouer : son sursis raccourcit.
export function revenantAfterGame(s, me, { now, ctx, effects }) {
  if (me.status !== 'revenant') return;
  if (--me.revenantLeft > 0) return;
  Object.assign(me, { status: 'dead', diedAt: now, diedGame: s.counters.counted, deathReason: 'fin du sursis de Mordekaiser', diedWorld: 'death' });
  log(s, now, 'death', `Le sursis de ${nameOf(ctx, me.key)} est terminé : il retourne parmi les morts.`, { key: me.key });
  effects.push({ type: 'revenantEnd', key: me.key });
}

// Champions que le joueur peut prendre maintenant (équipe, revenants, ou morts pendant le Royaume des Morts).
export const playable = (s, ctx = {}) => all(s).filter((c) => checkPick(s, c.key, ctx) === null).map((c) => c.key);

// Verrou d'un champion : la raison pour laquelle il ne peut être ni déplacé ni échangé.
export function worldLock(s, key) {
  const c = s.champions[key];
  if (c?.frozen) return 'Il est pris dans la glace noire : impossible de le déplacer.';
  if (c?.status === 'revenant') return 'Réanimé par Mordekaiser, il ne prend pas de place : impossible de le déplacer.';
  return active(s) ? cur(s).lock?.(s, key) || null : null;
}

// Sécurité : un event ne doit jamais bloquer la run, ni laisser une équipe vide sans issue.
export function worldGuard(s, c) {
  if (s.world?.type === 'mist') { M.mistNobodyLeft(s, c.now, c.effects); return; }
  if (s.world?.type === 'death' && active(s) && !s.world.ask && !EV.death.left(s).length) EV.death.finish(s, c);
  else if (s.world && !['death', 'conquest', 'market'].includes(s.world.type) && active(s) && !s.world.ask && !team(s).length) close(s, c, { title: 'La montagne est vide', text: `${WORLDS[s.world.type].boss} n'a plus personne à tourmenter et s'en va.` });
  // la glace ne prend jamais toute l'équipe (un lien d'âme ou un échange a pu emporter le dernier champion libre)
  if (s.world?.type === 'ice' && active(s) && !s.world.ask && team(s).length && team(s).every((x) => x.frozen)) {
    const f = team(s).sort((a, b) => power(b) - power(a))[0]; f.frozen = false;
    log(s, c.now, 'world', `Lissandra laisse ${nameOf(c.ctx, f.key)} se dégager : il ne te restait plus personne.`, { key: f.key });
  }
  if (team(s).length || s.world?.type === 'death') return;
  if (all(s).some((x) => x.status === 'pc' || x.status === 'pension')) s.pcOpen = true;
  else {
    const x = all(s).filter((y) => y.status === 'kidnapped').sort((a, b) => power(b) - power(a))[0];
    if (!x || all(s).some((y) => y.status === 'revenant')) return;
    release(s, x);
    log(s, c.now, 'event', `Il ne te restait plus personne : ${nameOf(c.ctx, x.key)} s'échappe et revient.`, { key: x.key });
    c.effects.push({ type: 'rescued', key: x.key, from: 'escape' });
  }
}
// La run se termine pendant l'event.
export function worldOver(s) { if (s.world?.type === 'mist') M.mistOver(s); else if (s.world) clear(s); }

// ---------- décisions ----------
// Entre la question et la réponse, un champion a pu mourir (lien d'âme) ou partir : on ne propose que ceux qui restent.
function freshen(s) {
  const a = s.world.ask;
  if (a.ops || a.id === 'erase') return;
  a.keys = a.keys.filter((k) => (a.id === 'lamb' ? s.champions[k]?.status === 'dead' : isAlive(s.champions[k] || {})));
  a.n = Math.min(a.n, a.keys.length);
}
export function answerWorld(s, p, c) {
  const a = s.world?.ask; const def = cur(s);
  if (!a || !def) throw new RuleError('Rien à décider pour l\'instant.');
  freshen(s);
  if (a.ops) { if (!a.ops.some((o) => o.op === p.op)) throw new RuleError('Choix inconnu.'); }
  else if (p.skip) { if (!a.skip) throw new RuleError('Ce choix est obligatoire.'); }
  else {
    const keys = [...new Set(Array.isArray(p.keys) ? p.keys : [])].filter((k) => a.keys.includes(k));
    if (keys.length !== a.n) throw new RuleError(`Choisis ${plural(a.n, 'champion')}.`);
    p = { keys };
  }
  s.world.ask = null;
  return def.answer(s, a, p, c) || s;
}
export function autoAnswer(s, played, c) {
  const a = s.world?.ask;
  if (!a || !cur(s)) return s;
  freshen(s);
  log(s, c.now, 'world', `${a.title} Tu n'as pas répondu avant ta partie : le choix s'est fait sans toi.`);
  let p = cur(s).auto(s, a, played, c);
  if (p.keys && p.keys.length !== a.n) p = { keys: a.keys.slice(0, a.n) };
  return answerWorld(s, p, c);
}

// ---------- sélection et partie en direct ----------
// Le porteur de la faux ou l'élu est banni ou pris : jouer un autre champion ne sera pas compté.
export function worldSelect(state, { bans = [], taken = [] }, o = {}) {
  if (state.world?.type === 'mist') return M.mistSelect(state, { bans, taken, selId: o.selId }, o);
  const must = active(state) ? cur(state).must?.(state) : null;
  if (!must) return null;
  const excused = [...bans, ...taken].includes(must);
  if (!!state.world.excused === excused) return null;
  const s = structuredClone(state); s.world.excused = excused;
  return { state: s, effects: [] };
}
export function worldHint(s, key, ctx) {
  if (s?.world?.type === 'mist') return M.mistHint(s, key, ctx);
  const c = s?.champions?.[key];
  if (c?.darkin && !active(s)) return `${nameOf(ctx, key)} est un Darkin : en cas de défaite, il dévorera ton champion le plus faible.`;
  if (!c || !active(s) || s.world.phase === 'wait') return null;
  return cur(s).hint?.(s, key, ctx) || null;
}
// Les adversaires sont connus : Pyke désigne sa cible. Renvoie null si rien ne change.
export function worldLive(state, { enemies = [] }, { now = Date.now(), ctx = {} } = {}) {
  if (!active(state) || !cur(state).live || state.world.target || !enemies.length) return null;
  const s = structuredClone(state); const effects = [];
  return cur(s).live(s, { now, ctx, effects, excluded: new Set() }, enemies) ? { state: s, effects } : null;
}

// ---------- salon : la Conquête de Noxus ----------
// msg = { op: 'start' | 'free', id, … } reçu d'un ami ; views = ce que les autres joueurs publient
export function worldShare(state, msg, { now = Date.now(), ctx = {}, from = 'Un ami', live = false } = {}) {
  if (state.status !== 'active' || !msg?.id) return null;
  const s = structuredClone(state); const effects = []; const c = { now, ctx, effects, excluded: new Set(ctx.excluded || []) };
  if (msg.op === 'start') {
    if (live && WORLDS.conquest.draft) return null; // pas encore en jeu : personne ne peut l'imposer au salon
    if (s.world || !s.rules.world.enabled || s.conquest?.id === msg.id || !team(s).length) return null;
    worldStart(s, 'conquest', now, ctx, [], { id: msg.id });
    arrive(s, c);
    for (const e of effects) delete e.share; // déjà annoncé au salon
    return { state: s, effects };
  }
  if (msg.op === 'free' && s.world?.type === 'conquest' && s.world.id === msg.id && EV.conquest.freed(s, c, { key: msg.key, tags: msg.tags || [], from })) return { state: s, effects };
  return null;
}
export function worldRoom(state, views = [], { now = Date.now(), ctx = {} } = {}) {
  const w = state.world;
  if (w?.type !== 'conquest' || w.phase === 'horizon') return null;
  const busy = views.some((v) => v?.world?.id === w.id && v.world.phase !== 'wait');
  if (now < w.until && (w.phase !== 'wait' || busy)) return null;
  const s = structuredClone(state); const effects = [];
  const others = views.reduce((n, v) => n + (v?.world?.id === w.id ? v.world.prisoners || 0 : v?.conquest?.id === w.id ? v.conquest.left : 0), 0);
  EV.conquest.finish(s, { now, ctx, effects, excluded: new Set(ctx.excluded || []) }, others);
  return { state: s, effects };
}
export function publicWorld(s) {
  const w = s.world;
  if (!w) return null;
  return { type: w.type, phase: w.phase, gauge: w.gauge, ...(w.type === 'conquest' ? { id: w.id, prisoners: EV.conquest.chained(s).length } : {}) };
}

// ---------- pour l'interface ----------
export function worldView(s, ctx) {
  const w = s?.world; const def = cur(s || {});
  if (!def) return null;
  if (w.phase === 'horizon') return { type: w.type, phase: 'horizon' };
  const steps = def.steps ? { steps: def.steps, step: def.step(s) } : {};
  return { facts: def.facts(s), needs: GAMES, playable: w.phase === 'wait' ? null : playable(s, ctx), ...steps, ...(w.won ? { shiny: Object.fromEntries(w.won.map((k) => [k, !!s.champions[k]?.shiny])) } : {}) };
}

// ---------- objets des World Events ----------
// Renvoie true si l'objet a été utilisé ici. L'appelant retire l'objet du sac.
export function useWorldItem(s, item, { key, key2, choice }, c) {
  const { now, ctx, effects } = c;
  const alive = (k) => { const x = s.champions[k]; if (!x || !['team', 'pc', 'pension'].includes(x.status)) throw new RuleError('Choisis un champion en vie et disponible.'); return x; };
  const dead = (k) => { const x = s.champions[k]; if (!x || x.status !== 'dead') throw new RuleError('Choisis un champion mort.'); if (x.exiled) throw new RuleError('Son âme est exilée : rien ne peut la ramener.'); return x; };
  switch (item) {
    case 'trueIce': {
      const x = alive(key);
      if (x.ice > 0) throw new RuleError('Ce champion est déjà protégé par la Glace pure.');
      x.ice = 2; log(s, now, 'item', `La Glace pure enveloppe ${nameOf(ctx, key)} : il survivra à 2 défaites, sans gagner de niveau.`, { key });
      return true;
    }
    case 'lambMask': revive(s, dead(key), now, ctx, effects, 'Masque d\'Agneau'); return true;
    case 'deathMace': {
      const back = dead(key); const x = alive(key2);
      const lock = worldLock(s, key2); if (lock) throw new RuleError(lock);
      kill(s, x, now, ctx, effects, 'âme échangée par la Masse du Royaume spirituel'); x.exiled = true;
      revive(s, back, now, ctx, effects, 'Masse du Royaume spirituel');
      return true;
    }
    case 'goldCoin': if (!ITEMS[choice] || ITEMS[choice].legendary) throw new RuleError('Choisis un objet commun ou peu commun.'); give(s, c, choice); return true;
    case 'drownedList':
      if (!key || s.champions[key] || (ctx.champions && !ctx.champions.some((x) => x.key === key))) throw new RuleError('Choisis un champion que tu n\'as jamais eu.');
      if (s.rules.legendary.enabled && LEGENDARIES.includes(key)) throw new RuleError('Le carnet refuse d\'écrire le nom d\'un champion légendaire.');
      if ((s.drowned ||= []).includes(key)) throw new RuleError('Ce nom est déjà dans le carnet.');
      s.drowned.push(key); log(s, now, 'item', `Tu écris ${nameOf(ctx, key)} dans le Carnet du noyé : il sera capturé la prochaine fois que tu le tueras.`, { key });
      return true;
    case 'solarShard': if (s.boost.solar) throw new RuleError('Un Éclat solaire est déjà actif.'); s.boost.solar = true; log(s, now, 'item', 'Éclat solaire actif : l\'XP de la prochaine partie va à toute l\'équipe.'); return true;
    case 'banner': alive(key); log(s, now, 'item', `${nameOf(ctx, key)} est prêté à un ami pour une partie.`, { key }); return true;
    default: return false;
  }
}

// ---------- console admin ----------
export function worldDev(s, p, c) {
  const { now, ctx, effects } = c;
  if (s.status !== 'active') throw new RuleError('Pas de run active.');
  const filler = (n) => sample(s, (ctx.champions || []).map((x) => x.key).filter((k) => !s.champions[k] && !LEGENDARIES.includes(k)), n);
  // complète la run pour que l'event soit jouable
  const prepare = (type) => {
    const need = Math.max(4, s.rules.world.minTeam);
    for (const k of filler(need)) { if (team(s).length >= need || slotsUsed(s) >= s.rules.team.size) break; addChampion(s, k, { source: 'drop', now, level: 2 + Math.floor(rand(s) * 5) }).nickPending = false; }
    if (type === 'death') for (const k of filler(3)) { if (souls(s).length >= GAMES) break; const x = addChampion(s, k, { source: 'drop', now, level: 2 + Math.floor(rand(s) * 5) }); Object.assign(x, { nickPending: false, status: 'dead', diedAt: now, diedGame: s.counters.counted, deathReason: 'console dev' }); }
    if (type === 'sun') for (const x of team(s)) if (x.level < 2) x.level = 2;
  };
  const need = () => { if (!cur(s)) throw new RuleError('Aucun World Event de ce type en cours.'); return s.world; };
  const land = () => { if (need().phase === 'horizon') arrive(s, c); };
  switch (p.op) {
    case 'start': case 'arrive':
      if (!EV[p.type]) throw new RuleError('World Event inconnu.');
      if (s.world && !(p.op === 'arrive' && s.world.type === p.type && s.world.phase === 'horizon')) throw new RuleError('Un World Event est déjà en cours : arrête-le d\'abord.');
      if (!s.world) { prepare(p.type); worldStart(s, p.type, now, ctx, p.op === 'start' ? effects : []); }
      if (p.op === 'arrive') arrive(s, c);
      break;
    case 'end': { // termine l'event tout de suite, comme si n parties avaient été gagnées
      land(); const w = need(); const n = Math.max(0, Math.min(GAMES, Number(p.n) || 0)); const def = cur(s);
      if (w.ask && w.type !== 'market') { const r = autoAnswer(s, null, c); if (r !== s) return r; if (!s.world) break; }
      if (w.type === 'ice') { def.force(s, c); break; }
      if (w.type === 'market') { w.ask = null; w.spins = GAMES; w.shinies = n > 0 ? 1 : 0; def.finish(s, c); break; }
      if (w.type === 'time') { w.ask = null; for (const x of team(s).filter((y) => !w.turns.some((t) => t.key === y.key)).slice(0, GAMES - w.game)) { if (w.ask) break; def.record(s, c, { gameId: `dev${now}${x.key}`, champion: x.key, win: w.turns.length < n, kills: {} }, null); } break; }
      const keys = w.type === 'death' ? souls(s).map((x) => x.key) : [w.bearer || w.elu || team(s)[0]?.key];
      w.turns = Array.from({ length: GAMES }, (_, i) => ({ key: keys[i % keys.length], win: i < n })); w.game = GAMES;
      if (w.type === 'death') for (const t of w.turns) if (!t.win) s.champions[t.key].exiled = true;
      if (w.type === 'list') w.struck = w.marks.slice(0, n);
      if (w.type === 'scythe') Object.assign(w, n >= 2 ? { blue: 9, red: 2 } : { blue: 2, red: 9 });
      if (w.type === 'sun') w.notches = n;
      if (w.type === 'conquest') { for (const x of def.chained(s)) if (n >= GAMES) release(s, x); def.finish(s, c, Math.max(0, GAMES - n - def.chained(s).length)); break; }
      def.finish(s, c);
      break;
    }
    case 'stop': // annule tout, sans récompense ni conséquence
      if (need().type === 'conquest') for (const x of EV.conquest.chained(s)) release(s, x);
      clear(s); break;
    case 'lucky': need().lucky = true; break; // Le Marché : prochain tour shiny
    case 'freed': { // Conquête : simule la victoire d'un ami avec un champion de la bonne classe
      if (need().type !== 'conquest') throw new RuleError('Seulement pendant la Conquête de Noxus.');
      const x = EV.conquest.chained(s)[0]; if (!x) throw new RuleError('Aucun prisonnier à libérer.');
      EV.conquest.freed(s, c, { key: x.key, tags: tagsOf(ctx, x.key), from: 'Un ami (console)' }); break;
    }
    case 'release': for (const x of all(s)) if (x.status === 'kidnapped') { const from = x.kidnappedBy; release(s, x); effects.push({ type: 'rescued', key: x.key, from }); } break;
    case 'flag': { // états spéciaux d'un champion
      const x = s.champions[p.key]; if (!x) throw new RuleError('Choisis un champion.');
      if (p.flag === 'ice') x.ice = x.ice > 0 ? 0 : 2;
      else if (p.flag === 'darkin') x.darkin = !x.darkin;
      else if (p.flag === 'ascended') x.ascended = !x.ascended;
      else if (p.flag === 'exiled') { if (x.status !== 'dead') throw new RuleError('Il doit être mort.'); x.exiled = !x.exiled; }
      else if (p.flag === 'revenant') { if (x.status === 'revenant') revenantAfterGame(s, Object.assign(x, { revenantLeft: 1 }), c); else { if (x.status !== 'dead') throw new RuleError('Il doit être mort.'); Object.assign(x, { status: 'revenant', revenantLeft: 2, revivedGame: s.counters.counted, exiled: false }); } }
      else throw new RuleError('État inconnu.');
      break;
    }
    case 'forget': s.worldSeen = []; s.smallSince = true; s.counters.worldLast = -99; s.masks = null; break; // remet le tirage à zéro
    default: throw new RuleError('Action inconnue.');
  }
  log(s, now, 'dev', `World Event : ${p.op}${p.type ? ` ${p.type}` : ''}${p.n != null ? ` ${p.n}` : ''} (console).`);
  return s;
}
