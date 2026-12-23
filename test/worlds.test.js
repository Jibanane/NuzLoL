import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { DEFAULT_RULES, LEGENDARIES, BOSS_LEGENDARIES } from '../src/engine/rules.js';

const TAGS = { Ahri: 'Mage', Garen: 'Fighter', Lux: 'Mage', Jinx: 'Marksman', Thresh: 'Support', LeeSin: 'Fighter', Leona: 'Tank', Zed: 'Assassin' };
const TEAM = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin'];
const more = ['Darius', 'Sona', 'Riven', 'Rumble', 'Nami', 'Yasuo', 'Vi', 'Ezreal', 'Teemo', 'Annie', 'Ashe', 'Brand', 'Lulu', 'Sett', 'Yone', 'Ekko'];
const champions = [...Object.keys(TAGS), ...more, ...LEGENDARIES].map((key) => ({ key, name: key, tags: [TAGS[key] || 'Fighter'] }));
const ctx = { champions };
const base = { events: { enabled: false }, seasons: { enabled: false }, rival: { enabled: false }, drops: { enabled: false }, shiny: { chance: 0 }, capture: { placementGames: 0 } }; // sans roulette de début de run : une défaite finit la run tout de suite
let gid = 9000;
const T = (s) => E.team(s);
const at = (s, st) => Object.values(s.champions).filter((c) => c.status === st).map((c) => c.key);
function six(seed = 3, n = 6, rules = base) {
  let s = E.newRun({ trainer: 'T', champions, seed, rules });
  s.pending.starter.choices[0] = TEAM[0];
  s = E.chooseStarter(s, TEAM[0], { ctx }).state;
  for (const key of TEAM.slice(1, n)) s = E.dev(s, 'add', { key }, { ctx }).state;
  return s;
}
const dev = (s, op, p = {}) => E.dev(s, 'world', { op, ...p }, { ctx });
const arrive = (s, type) => dev(s, 'arrive', { type }).state;
const play = (s, champion, win, o = {}) => E.processGame(s, { gameId: ++gid, queueId: 400, duration: 1800, champion, win, kills: {}, ...o }, { ctx });
const DRAFTS = Object.keys(E.WORLDS).filter((t) => E.WORLDS[t].draft);
const answer = (s, p) => E.worldAnswer(s, p, { ctx });
const end = (r) => r.effects.find((e) => e.type === 'world' && e.step === 'end');
const dead = (s, ...keys) => { for (const key of keys) s = E.dev(s, 'kill', { key }, { ctx }).state; return s; };
const free = (s) => E.playable(s, ctx);

test('chaque event se lève d\'un autre côté de la montagne', () => {
  let s = six(), last = null;
  for (const type of [...E.LIVE_WORLDS, ...E.LIVE_WORLDS, 'ice', 'ice']) {
    s = E.dev({ ...structuredClone(s), world: null, event: null }, type === 'mist' ? 'mist' : 'world', { op: 'start', type }, { ctx }).state;
    const dir = s.world.dir; assert.ok(dir >= 0 && dir < Math.PI * 2, type);
    if (last != null) { const gap = Math.abs(Math.atan2(Math.sin(dir - last), Math.cos(dir - last))); assert.ok(gap > Math.PI / 2 - 1e-6, `${type} : ${gap}`); }
    last = dir;
  }
});

test('horizon silencieux, puis arrivée après la partie suivante, pour chaque event', () => {
  for (const type of E.WORLD_TYPES) {
    let r = dev(six(), 'start', { type });
    const small = type === 'market'; // un bateau au loin, sans Centre Pokémon
    assert.equal(r.state.world.phase, 'horizon'); assert.equal(r.state.pcOpen, !small); assert.equal(r.state.event?.name, small ? undefined : 'Centre Pokémon');
    assert.ok(!r.effects.some((e) => e.text || e.title), type);
    r = play(r.state, T(r.state)[0].key, true);
    assert.notEqual(r.state.world.phase, 'horizon', type); assert.equal(r.state.pcOpen, type === 'market'); // le Marché laisse changer d'équipe
    assert.ok(r.effects.some((e) => e.type === 'world' && e.title && e.text), type);
  }
});

// ---------- Lissandra ----------
test('Lissandra : un gelé par partie, sacrifice obligatoire, Glace pure', () => {
  let s = arrive(six(), 'ice'); const frozen = () => T(s).filter((c) => c.frozen).map((c) => c.key);
  assert.equal(frozen().length, 1);
  assert.match(E.checkPick(s, frozen()[0], ctx), /glace noire/);
  s.pcOpen = true; assert.throws(() => E.move(s, frozen()[0], 'pc', { ctx }), /glace/); s.pcOpen = false;
  for (const n of [2, 3]) { s = play(s, free(s)[0], true).state; assert.equal(frozen().length, n); }
  s = play(s, free(s)[0], true).state;
  assert.equal(s.world.ask.keys.length, 3);
  assert.throws(() => answer(s, { skip: true }), /obligatoire/);
  const [k, saved] = frozen(); const r = answer(s, { keys: [k] }); s = r.state;
  assert.equal(s.champions[k].status, 'dead'); assert.equal(frozen().length, 0); assert.equal(s.world, null); assert.equal(s.bag.trueIce, 1);
  s = E.useItem(s, 'trueIce', { key: saved, ctx }).state;
  const { level, xp } = s.champions[saved];
  s = play(s, saved, true, { kills: { Zed: 9 } }).state; assert.deepEqual([s.champions[saved].level, s.champions[saved].xp], [level, xp]);
  s.bag.candy = 1; assert.throws(() => E.useItem(s, 'candy', { key: saved, ctx }), /gelé/);
  s = play(s, saved, false).state; s = play(s, saved, false).state; assert.equal(s.champions[saved].status, 'team'); assert.equal(s.champions[saved].ice, 0);
  s = play(s, saved, false).state; assert.equal(s.champions[saved].status, 'dead');
});
test('Lissandra rejoint environ 1 fois sur 5', () => {
  let n = 0;
  for (let i = 1; i <= 400; i++) { const s = dev(arrive(six(i), 'ice'), 'end').state; if (answer(s, { keys: [s.world.ask.keys[0]] }).state.champions.Lissandra) n++; }
  assert.ok(n > 50 && n < 115, String(n));
});
test('Lissandra : il reste toujours quelqu\'un à jouer, même en perdant tout', () => {
  for (let seed = 1; seed < 30; seed++) {
    let s = arrive(six(seed, 4), 'ice');
    for (let i = 0; i < 8 && s.status === 'active' && s.world; i++) { if (s.world.ask) { s = answer(s, { keys: [s.world.ask.keys[0]] }).state; break; } assert.ok(free(s).length, `graine ${seed}`); s = play(s, free(s)[0], false).state; }
    assert.ok(s.status === 'over' || free(s).length, `graine ${seed}`);
  }
});

// ---------- Kindred ----------
test('Kindred : 3 victoires, réanimation du dernier mort et Masque d\'Agneau', () => {
  let s = arrive(dead(six(), 'Lux'), 'masks');
  s = play(s, 'Ahri', true).state; assert.deepEqual(s.world.ask.keys, ['Lux']);
  s = answer(s, { keys: ['Lux'] }).state; assert.equal(s.champions.Lux.status, 'team');
  s = play(s, 'Ahri', true).state; assert.equal(s.world.ask, null);
  const r = play(s, 'Ahri', true); s = r.state;
  assert.equal(s.world, null); assert.equal(s.bag.lambMask, 1); assert.equal(end(r).legendary, null);
  s = dead(s, 'Garen'); s = E.useItem(s, 'lambMask', { key: 'Garen', ctx }).state;
  assert.equal(s.champions.Garen.status, 'team'); assert.equal(s.bag.lambMask, 0);
});
test('Kindred : une défaite en prend deux, une victoire en rend un des deux', () => {
  let s = arrive(six(), 'masks');
  s = play(s, 'Ahri', false).state; assert.ok(!s.world.ask.keys.includes('Ahri')); assert.throws(() => answer(s, { skip: true }), /obligatoire/);
  s = answer(s, { keys: ['Garen'] }).state; assert.deepEqual(at(s, 'dead').sort(), ['Ahri', 'Garen']);
  s = play(s, 'Lux', true).state; assert.deepEqual(s.world.ask.keys.sort(), ['Ahri', 'Garen']);
  s = answer(s, { keys: ['Garen'] }).state; assert.deepEqual(at(s, 'dead'), ['Ahri']);
});
test('Kindred : 3 défaites donnent le Masque de Loup, qui sauve la run ; les deux masques donnent Kindred', () => {
  let s = arrive(six(), 'masks');
  for (const [a, b] of [['Ahri', 'Garen'], ['Lux', 'Jinx']]) s = answer(play(s, a, false).state, { keys: [b] }).state;
  s = play(s, 'Thresh', false).state; assert.equal(s.world, null); assert.equal(s.bag.wolfMask, 1); // le dernier survivant n'est pas réclamé
  const r = play(s, 'LeeSin', false); s = r.state;
  assert.equal(s.status, 'active'); assert.ok(r.effects.some((e) => e.type === 'wolfMask')); assert.equal(s.bag.wolfMask, 0); assert.equal(at(s, 'team').length, 1);
  s = dev(s, 'arrive', { type: 'masks' }).state; const e = dev(s, 'end', { n: 3 });
  assert.equal(end(e).legendary, 'Kindred'); assert.equal(e.state.champions.Kindred.source, 'world');
});
test('Masque de Loup : utilisé une seule fois, sinon la run se termine', () => {
  let s = six(3, 1); s.bag.wolfMask = 1;
  s = play(s, 'Ahri', false).state; assert.equal(s.status, 'active'); assert.equal(s.champions.Ahri.status, 'team');
  assert.equal(play(s, 'Ahri', false).state.status, 'over');
});

// ---------- Mordekaiser ----------
test('Mordekaiser : seuls les morts jouent, une fois chacun ; victoire = sursis, défaite = exil', () => {
  let s = arrive(dead(six(), 'Ahri', 'Garen', 'Lux'), 'death');
  assert.deepEqual(free(s).sort(), ['Ahri', 'Garen', 'Lux']); assert.match(E.checkPick(s, 'Jinx', ctx), /que les morts/);
  s = play(s, 'Ahri', true).state; assert.match(E.checkPick(s, 'Ahri', ctx), /déjà/);
  s = play(s, 'Garen', true).state; s = play(s, 'Lux', false).state;
  assert.equal(s.world, null); assert.equal(s.champions.Lux.exiled, true); assert.equal(s.champions.Jinx.status, 'team');
  assert.deepEqual(at(s, 'revenant').sort(), ['Ahri', 'Garen']); assert.equal(s.champions.Ahri.revenantLeft, 2);
  s.bag.lambMask = 1; assert.throws(() => E.useItem(s, 'lambMask', { key: 'Lux', ctx }), /exilée/);
  s = play(s, 'Ahri', true).state; assert.equal(s.champions.Ahri.revenantLeft, 1);
  s = play(s, 'Jinx', true).state; assert.equal(s.champions.Ahri.revenantLeft, 1); // quand il veut
  s = play(s, 'Ahri', true).state; assert.equal(s.champions.Ahri.status, 'dead');
  s = play(s, 'Garen', false).state; assert.equal(s.champions.Garen.status, 'dead');
});
test('Mordekaiser : 3 victoires donnent Mordekaiser et sa masse', () => {
  let s = arrive(dead(six(), 'Ahri', 'Garen', 'Lux'), 'death'); let r;
  for (const k of ['Ahri', 'Garen', 'Lux']) { r = play(s, k, true); s = r.state; }
  assert.equal(end(r).legendary, 'Mordekaiser'); assert.equal(s.bag.deathMace, 1);
  s = dead(s, 'Thresh');
  assert.throws(() => E.useItem(s, 'deathMace', { key: 'Thresh', ctx }), /en vie/);
  s = E.useItem(s, 'deathMace', { key: 'Thresh', key2: 'Jinx', ctx }).state;
  assert.equal(s.champions.Thresh.status, 'team'); assert.equal(s.champions.Jinx.status, 'dead'); assert.equal(s.champions.Jinx.exiled, true);
});

// ---------- Tahm Kench ----------
test('Marché : refuser ne coûte rien', () => {
  const s = answer(arrive(six(), 'market'), { op: 'leave' }).state;
  assert.equal(s.world, null); assert.equal(at(s, 'dead').length, 0); assert.ok(!s.bag.goldCoin);
});
test('Marché : 3 tours dont un shiny, équipe bloquée, 2 vies à payer, Tahm Kench et Pièce d\'or', () => {
  let s = arrive(six(), 'market');
  s = answer(s, { op: 'spin' }).state; assert.equal(s.pcOpen, true);
  s = E.move(s, 'Ahri', 'pc', { ctx }).state; s = E.move(s, 'Ahri', 'team', { ctx }).state; // équipe libre tant que le marché est ouvert
  s = dev(s, 'lucky').state; s = answer(s, { op: 'spin' }).state; s = answer(s, { op: 'spin' }).state;
  assert.equal(s.pcOpen, false); s.pcOpen = true; // deuxième partie : équipe bloquée, même PC ouvert
  assert.throws(() => E.move(s, 'Ahri', 'pc', { ctx }), /Tahm Kench/); assert.throws(() => E.move(s, 'Ahri', 'pension', { ctx }), /Tahm Kench/); assert.match(E.canTrade(s, 'Ahri'), /Tahm Kench/);
  assert.equal(s.world.phase, 'debt'); assert.equal(Object.keys(s.champions).length, 9);
  s = play(s, 'Ahri', true).state; assert.equal(s.world.ask.n, 2);
  assert.throws(() => answer(s, { keys: ['Garen'] }), /Choisis 2/);
  const r = answer(s, { keys: ['Garen', 'Lux'] }); s = r.state;
  assert.deepEqual(at(s, 'dead').sort(), ['Garen', 'Lux']); assert.equal(end(r).legendary, 'TahmKench'); assert.equal(s.bag.goldCoin, 1);
  assert.throws(() => E.useItem(s, 'goldCoin', { choice: 'lambMask', ctx }), /commun/);
  s = E.useItem(s, 'goldCoin', { choice: 'focusSash', ctx }).state; assert.equal(s.bag.focusSash, 1); assert.equal(s.bag.goldCoin, 0);
});
test('Marché : sans réponse, le bateau repart et la partie compte normalement', () => {
  const r = play(arrive(six(), 'market'), 'Ahri', true);
  assert.equal(r.state.world, null); assert.equal(r.state.counters.wins, 1); assert.equal(at(r.state, 'dead').length, 0);
});

// ---------- Pyke ----------
test('Pyke : contrats, participations, même en défaite', () => {
  let s = arrive(six(), 'list'); const { marks } = s.world;
  assert.equal(new Set(marks).size, 3);
  s = E.worldLive(s, { enemies: ['Zed', 'Vi'] }, { ctx }).state; const { target } = s.world;
  assert.equal(E.worldLive(s, { enemies: ['Zed', 'Vi'] }, { ctx }), null);
  const other = TEAM.find((k) => !marks.includes(k));
  s = play(s, other, false, { takedowns: { [target]: 3 } }).state; assert.deepEqual(s.world.struck, [marks[0]]);
  const next = free(s).find((k) => !marks.includes(k));
  s = play(s, next, true, { takedowns: { Zed: 2, Vi: 1 } }).state; assert.equal(s.world.struck.length, 1);
  const r = play(s, next, true, { takedowns: { Vi: 4 } }); s = r.state; // cible jamais vue : l'adversaire le plus favorable
  assert.equal(s.world, null); assert.deepEqual(end(r).keys, [marks[1]]); assert.equal(s.champions[marks[1]].kidnapLeft, 1); assert.equal(s.bag.drownedList, 1); assert.equal(end(r).legendary, null);
  assert.match(E.checkPick(s, marks[1], ctx), /prisonnier de Pyke/);
  s = play(s, next, true).state; assert.equal(s.champions[marks[1]].status, 'team');
  assert.throws(() => E.useItem(s, 'drownedList', { key: 'Bard', ctx }), /légendaire/);
  s = E.useItem(s, 'drownedList', { key: 'Teemo', ctx }).state;
  s = play(s, next, false, { kills: { Teemo: 1 } }).state; assert.equal(s.champions.Teemo.source, 'list'); assert.deepEqual(s.drowned, []);
});
test('Pyke : les 3 noms rayés donnent un légendaire sans event attitré', () => {
  const r = dev(arrive(six(), 'list'), 'end', { n: 3 });
  assert.ok(end(r).legendary); assert.ok(!BOSS_LEGENDARIES.includes(end(r).legendary)); assert.equal(r.state.bag.drownedList, 1);
});

// ---------- Rhaast ----------
test('Rhaast : âmes bleues, le porteur ne meurt pas', () => {
  let s = arrive(six(), 'scythe'); s = answer(s, { keys: ['Ahri'] }).state;
  assert.match(E.canTrade(s, 'Ahri'), /faux/);
  s = play(s, 'Ahri', true, { kills: { Zed: 4, Garen: 1 } }).state; assert.deepEqual([s.world.blue, s.world.red], [4, 1]);
  s = play(s, 'Ahri', false, { kills: { Zed: 4 } }).state; assert.equal(s.champions.Ahri.status, 'team'); assert.deepEqual([s.world.blue, s.world.red], [8, 6]);
  const r = play(s, 'Ahri', true); assert.ok(end(r).legendary); assert.equal(r.state.bag.scythe, 1); assert.ok(!r.state.champions.Ahri.darkin);
});
test('Rhaast : rouge ou égalité = Darkin, XP doublée, dévore le plus faible une fois', () => {
  let s = arrive(six(), 'scythe'); s = answer(s, { keys: ['Ahri'] }).state;
  s = play(s, 'Garen', true).state; assert.equal(s.world.red, 5);
  s = play(s, 'Ahri', true, { kills: { Zed: 5 } }).state;
  const r = play(s, 'Ahri', true); s = r.state; assert.equal(end(r).legendary, null); assert.equal(s.champions.Ahri.darkin, true);
  for (const c of T(s)) c.level = 5; s.champions.Jinx.level = 1; s.champions.Ahri.xp = 0;
  s = play(s, 'Ahri', true).state; assert.equal(s.champions.Ahri.xp, 200);
  s = play(s, 'Ahri', false).state; assert.equal(s.champions.Jinx.status, 'dead'); assert.equal(s.champions.Ahri.status, 'team');
  s = play(s, 'Ahri', false).state; assert.equal(s.champions.Ahri.status, 'dead');
});
test('Rhaast : porteur banni, la partie ne compte pas', () => {
  let s = arrive(six(), 'scythe'); s = answer(s, { keys: ['Ahri'] }).state;
  s = E.worldSelect(s, { bans: ['Ahri'] }, { ctx }).state; assert.match(E.worldHint(s, 'Garen', ctx), /ne comptera pas/);
  s = play(s, 'Garen', true).state; assert.deepEqual([s.world.game, s.world.red], [0, 0]);
});
test('Faux de Rhaast tenue : tous les kills sont super efficaces', () => {
  let s = six(); s.bag.scythe = 1; s = E.useItem(s, 'scythe', { key: 'Ahri', ctx }).state;
  const r = play(s, 'Ahri', true, { kills: { Zed: 2 } }); assert.equal(r.effects.find((e) => e.type === 'effective').n, 2);
});

// ---------- Xerath ----------
const lifted = (n) => { let s = six(); for (const c of T(s)) c.level = 4; s.champions.Ahri.level = 10; s = arrive(s, 'sun'); s = answer(s, { keys: ['Ahri'] }).state; assert.equal(s.champions.Garen.level, 3); let r; for (let i = 0; i < 3; i++) { r = play(s, 'Ahri', i < n); s = r.state; } return r; };
test('Xerath : 3 crans, l\'élu dépasse le niveau 10', () => {
  const r = lifted(3); const s = r.state; assert.equal(s.champions.Ahri.level, 15); assert.equal(s.champions.Ahri.ascended, true); assert.equal(s.champions.Garen.level, 3); assert.ok(end(r).legendary); assert.equal(s.bag.solarShard, 1);
});
test('Xerath : 2 crans, chacun récupère son niveau sans regagner la récompense', () => {
  const r = lifted(2); const s = r.state; assert.equal(s.champions.Garen.level, 4); assert.equal(s.champions.Ahri.status, 'team'); assert.equal(s.bag.solarShard, 1); assert.equal(end(r).legendary, null);
});
test('Xerath : 1 cran, niveaux perdus et élu enfermé 2 parties ; un niveau repris ne paie pas deux fois', () => {
  const r = lifted(1); let s = r.state; assert.equal(s.champions.Garen.level, 3); assert.equal(s.champions.Ahri.kidnappedBy, 'sun'); assert.equal(s.champions.Ahri.kidnapLeft, 2); assert.ok(!s.bag.solarShard);
  const before = s.bag.repel || 0; s = E.dev(s, 'levelUp', { key: 'Garen' }, { ctx }).state; assert.equal(s.champions.Garen.level, 4); assert.equal(s.bag.repel || 0, before);
});
test('Éclat solaire : l\'XP va à toute l\'équipe', () => {
  let s = six(); s.bag.solarShard = 1; s = E.useItem(s, 'solarShard', { ctx }).state; s = play(s, 'Ahri', true).state;
  assert.equal(s.champions.Garen.xp, 100); s = play(s, 'Ahri', true).state; assert.equal(s.champions.Garen.xp, 100);
});

// ---------- Zilean ----------
test('Zilean : rien ne s\'applique, puis une partie effacée', () => {
  let s = arrive(six(), 'time');
  s = play(s, 'Ahri', false, { rankAfter: { tier: 'GOLD', division: 'IV', leaguePoints: 10 } }).state;
  assert.equal(s.champions.Ahri.status, 'team'); assert.equal(s.counters.counted, 0); assert.equal(s.lastRank.leaguePoints, 10);
  assert.match(E.checkPick(s, 'Ahri', ctx), /suspendue/);
  s = play(s, 'Garen', true).state; s = play(s, 'Lux', true).state; assert.deepEqual(s.world.ask.notes, { Ahri: 'défaite', Garen: 'victoire', Lux: 'victoire' });
  const r = answer(s, { keys: ['Ahri'] }); s = r.state;
  assert.equal(s.counters.counted, 2); assert.equal(s.counters.wins, 2); assert.equal(s.champions.Garen.xp, 100); assert.equal(s.champions.Ahri.kidnappedBy, 'time'); assert.equal(s.bag.hourglass, 1); assert.equal(end(r).legendary, null);
});
test('Zilean : 3 victoires sans rien effacer, légendaire', () => {
  let s = arrive(six(), 'time'); for (const k of ['Ahri', 'Garen', 'Lux']) s = play(s, k, true).state;
  const r = answer(s, { skip: true }); assert.ok(end(r).legendary); assert.equal(r.state.counters.wins, 3);
});
test('Sablier brisé : la dernière partie n\'a jamais eu lieu, même quand elle finit la run', () => {
  let s = six(3, 1); s.bag.hourglass = 1; assert.throws(() => E.useItem(s, 'hourglass', { ctx }), /Aucune partie/);
  s = play(s, 'Ahri', false).state; assert.equal(s.status, 'over');
  s = E.useItem(s, 'hourglass', { ctx }).state; assert.equal(s.status, 'active'); assert.equal(s.champions.Ahri.status, 'team'); assert.equal(s.counters.counted, 0); assert.equal(s.bag.hourglass, 0);
  assert.equal(play(s, 'Ahri', true).state.before, undefined);
});

// ---------- Swain ----------
test('Swain : seulement en salon, prisonniers libérés par la classe d\'un ami, bilan commun', () => {
  let a = arrive(six(1), 'conquest'); const { id } = a.world;
  let b = E.worldShare(six(2), { op: 'start', id }, { ctx }).state; assert.equal(b.world.id, id); assert.equal(b.world.phase, 'play');
  a = play(a, 'Ahri', false).state; assert.equal(a.champions.Ahri.status, 'kidnapped');
  let r = play(b, 'Garen', true); b = r.state; let msg = r.effects.find((e) => e.share)?.share; assert.equal(msg.op, 'free');
  assert.equal(E.worldShare(a, msg, { ctx }), null); // mauvaise classe
  r = play(b, 'Lux', true); b = r.state; a = E.worldShare(a, r.effects.find((e) => e.share).share, { ctx, from: 'B' }).state; assert.equal(a.champions.Ahri.status, 'team');
  a = play(a, 'Garen', false).state; a = play(a, 'Garen', true).state; // Garen est prisonnier : partie à vide
  a = play(a, 'Ahri', true).state; assert.equal(a.world.phase, 'wait');
  assert.equal(E.worldRoom(a, [E.publicView(b)], { ctx }), null);
  b = play(b, 'Lux', true).state; assert.equal(b.world.phase, 'wait');
  r = E.worldRoom(a, [E.publicView(b)], { ctx }); assert.equal(end(r).legendary, null); assert.equal(r.state.bag.banner, 1); assert.equal(r.state.champions.Garen.kidnapLeft, 1);
  const rb = E.worldRoom(b, [E.publicView(r.state)], { ctx }); assert.equal(rb.state.bag.banner, 1); assert.equal(end(rb).legendary, null);
  assert.equal(play(r.state, 'Ahri', true).state.champions.Garen.status, 'team');
  assert.equal(E.worldShare(r.state, { op: 'start', id }, { ctx }), null); // ne recommence pas
});
test('Swain : 48 h au plus', () => {
  const a = arrive(six(1), 'conquest'); assert.equal(E.worldRoom(a, [], { ctx }), null);
  assert.equal(E.worldRoom(a, [], { ctx, now: Date.now() + 49 * 3600e3 }).state.world, null);
});
test('Étendard : le champion prêté se joue une fois et ne meurt pas', () => {
  let s = E.receiveLoan(six(), { key: 'Zed', from: 'B' }, { ctx }).state;
  s = play(s, 'Ahri', true).state; assert.equal(E.checkPick(s, 'Zed', ctx), null);
  s = play(s, 'Zed', false).state; assert.equal(s.champions.Zed, undefined); assert.equal(s.joker, null); assert.equal(at(s, 'dead').length, 0);
});

// ---------- commun ----------
test('tirage : jamais deux fois le même avant d\'avoir vu les autres, éligibilité respectée', () => {
  const rules = { ...base, events: { enabled: true, chance: 0 }, world: { chance: 1 } };
  let s = six(5, 6, rules); const seen = [];
  for (let i = 0; i < 40 && seen.length < 3; i++) {
    s = play(s, 'Ahri', true).state; s.champions.Ahri.resting = false; for (const c of T(s)) c.sinceLastPlayed = 0;
    if (s.world) { seen.push(s.world.type); s.world = null; s.event = null; }
  }
  assert.equal(new Set(seen).size, seen.length); assert.ok(!seen.includes('death'));
  for (const w of DEFAULT_RULES.world.pool) assert.ok(E.WORLDS[w]);
});
test('rythme : jamais deux World Events sans petit event entre eux, et le Marché compte comme un petit', () => {
  const gaps = []; let markets = 0, drafts = 0;
  for (let seed = 1; seed <= 400; seed++) {
    let s = six(seed, 6, { ...base, events: { enabled: true } }); let last = null, small = true;
    for (let g = 1; g <= 40; g++) {
      for (const c of T(s)) Object.assign(c, { resting: false, frozen: false, corrupted: false, sinceLastPlayed: 0 });
      s.pending.wheels = []; const before = s.world;
      const r = play(s, 'Ahri', true); s = r.state;
      if (r.effects.some((e) => e.type === 'event') || (s.world?.type === 'market' && !before)) small = true;
      if (s.world?.type === 'market') { markets++; assert.equal(s.world.phase, 'horizon'); assert.ok(!s.worldSeen?.includes('market')); }
      else if (s.world) { assert.ok(small, `graine ${seed}, partie ${g}`); small = false; if (last != null) gaps.push(g - last); last = g; if (E.WORLDS[s.world.type].draft) drafts++; }
      if (s.world) { s.world = null; s.event = null; s.pcOpen = false; } // on ne joue pas l'event : seul le tirage compte ici
    }
  }
  const mean = gaps.reduce((a, b) => a + b) / gaps.length;
  assert.ok(mean > 6.3 && mean < 8.3, String(mean)); assert.ok(markets > 50); assert.equal(drafts, 0);
});
test('conditions du tirage : expliquées une par une', () => {
  const on = { ...base, events: { enabled: true } }; let s = six(1, 3, on); let o = E.worldOdds(s); assert.equal(o.missing.length, 2); assert.equal(o.chance, 0.2);
  s = six(1, 6, on); s.smallSince = true; o = E.worldOdds(s); assert.deepEqual(o.missing, []); assert.deepEqual(o.types, ['mist', 'ice', 'masks']);
  for (const k of ['Garen', 'Lux', 'Ahri', 'Jinx'].filter((x) => s.champions[x]).slice(0, 3)) s.champions[k].status = 'pc'; // le PC compte : ils sont vivants
  assert.deepEqual(E.worldOdds(s).missing, []);
  s = six(1, 4, on); s.smallSince = true; assert.deepEqual(E.worldOdds(s).missing, []); assert.deepEqual(E.worldOdds(s).types, ['mist', 'ice']);
  T(s)[0].status = 'dead'; assert.deepEqual(E.worldOdds(s).missing, ['Il faut 4 champions vivants.']);
});
test('Brume au loin : le dernier champion de l\'équipe meurt, le PC s\'ouvre pour refaire l\'équipe', () => {
  let s = six(1, 4, { ...base, team: { pcAccess: 'event' } });
  for (const k of TEAM.slice(1, 4)) s.champions[k].status = 'pc';
  s = E.dev(s, 'mist', { op: 'start' }, { ctx }).state; assert.equal(s.world.phase, 'horizon'); for (const c of T(s)) if (c.key !== 'Ahri') c.status = 'pc';
  s = play(s, 'Ahri', false).state;
  assert.equal(s.world, null); assert.equal(s.status, 'active'); assert.equal(s.pcOpen, true);
  s = E.move(s, 'Garen', 'team', { ctx }).state; assert.ok(free(s).includes('Garen'));
});
test('Marché : aucune condition, même avec un seul champion', () => {
  let s = six(1, 1, { ...base, events: { enabled: true, chance: 1, pool: ['market'] }, world: { enabled: true, chance: 0 } });
  s = play(s, 'Ahri', true).state; assert.equal(s.world.type, 'market');
  s = play(s, 'Ahri', true).state; assert.equal(s.world.ask.id, 'market');
  for (let i = 0; i < 3; i++) s = answer(s, { op: 'spin' }).state;
  s = play(s, 'Ahri', true).state; if (s.world) s = answer(s, { keys: s.world.ask.keys.slice(0, s.world.ask.n) }).state;
  assert.equal(s.world, null); assert.equal(s.status, 'active');
});
test('run commencée avec 40 % : passe à 20 % une seule fois, un réglage personnel est gardé', () => {
  const old = (chance) => { const s = six(); delete s.worldPace; s.rules.world.chance = chance; return E.normalize(s); };
  assert.equal(old(0.4).rules.world.chance, 0.2); assert.equal(old(0.7).rules.world.chance, 0.7);
  const s = old(0.4); s.rules.world.chance = 0.4; assert.equal(E.normalize(s).rules.world.chance, 0.4);
});
test('ancienne run : le Marché rejoint les petits events, une seule fois', () => {
  const s = six(); delete s.smallSince; s.rules.events.pool = ['pc'];
  const n = E.normalize(s); assert.deepEqual(n.rules.events.pool, ['pc', 'market']); n.rules.events.pool = ['pc']; assert.deepEqual(E.normalize(n).rules.events.pool, ['pc']);
});
test('au hasard : aucun event ne bloque une run ni ne casse l\'état (2 000 runs)', () => {
  let types = new Set();
  for (let seed = 1; seed <= 2000; seed++) {
    let s = six(seed, 6, { ...base, events: { enabled: true, chance: 0.1 }, world: { chance: 1, smallWithin: 1, pool: [...E.LIVE_WORLDS] }, team: { pcAccess: 'event' }, capture: { placementGames: seed % 2 ? 5 : 0 } });
    if (seed % 3 === 0) s = dev(s, 'arrive', { type: DRAFTS[seed % DRAFTS.length] }).state; // ceux qui attendent dans la console
    let x = seed; const rnd = (n) => (x = (x * 48271) % 2147483647) % n;
    for (let i = 0; i < 30 && s.status === 'active'; i++) {
      if (s.world?.ask && rnd(3)) { // une fois sur trois, on ne répond pas
        const a = s.world.ask; s = answer(s, a.ops ? { op: a.ops[rnd(2)].op } : a.skip && !rnd(3) ? { skip: true } : { keys: a.keys.slice(0, a.n) }).state; continue;
      }
      if (s.world) types.add(s.world.type);
      let keys = free(s);
      if (!keys.length && s.world?.ask) { const a = s.world.ask; s = answer(s, a.ops ? { op: 'leave' } : { keys: a.keys.slice(0, a.n) }).state; continue; }
      if (!keys.length) { // plus personne : il faut pouvoir refaire l'équipe avec le PC (sauf fatigue, qui existait déjà)
        const pc = Object.values(s.champions).find((c) => ['pc', 'pension'].includes(c.status));
        if (T(s).some((c) => c.resting) && !pc) break;
        assert.ok(pc && s.pcOpen || T(s).some((c) => c.resting), `bloqué, graine ${seed}, ${s.world?.type}`);
        if (T(s).some((c) => c.resting)) break;
        s = E.move(s, pc.key, 'team', { ctx }).state; keys = free(s);
      }
      s = play(s, keys[rnd(keys.length)], rnd(2) === 0, { kills: { Zed: rnd(4), Leona: rnd(3) } }).state;
      if (i === 5) s = E.normalize(JSON.parse(JSON.stringify(s)));
      while (s.status === 'active' && s.pending.wheels.length) s = E.spinWheel(s, { ctx }).state;
      for (const c of Object.values(s.champions)) { assert.ok(c.level >= 1 && Number.isFinite(c.xp) && c.xp >= 0, c.key); if (!s.world || s.world.type !== 'ice') assert.ok(!c.frozen); }
      assert.ok(T(s).length <= 6);
      if (s.status === 'active') assert.ok(Object.values(s.champions).some(E.isAlive));
      if (s.world) E.worldView(s, ctx);
    }
  }
  assert.equal(types.size, Object.keys(E.WORLDS).length, [...types].join());
});

test('rang en direct : il se met à jour sans partie, une seule fois, et passe les paliers', () => {
  let s = six(); const rk = (tier, leaguePoints) => ({ tier, division: 'II', leaguePoints });
  s = E.syncRank(s, rk('SILVER', 20)).state; assert.equal(s.lastRank.leaguePoints, 20); assert.equal(s.bestTier, 'SILVER');
  assert.equal(E.syncRank(s, rk('SILVER', 20)), null); // rien de neuf : rien à enregistrer
  assert.equal(E.syncRank(s, { tier: 'NONE' }), null);
  const n = s.counters.counted; s = E.syncRank(s, rk('GOLD', 5)).state;
  assert.equal(s.bestTier, 'GOLD'); assert.equal(s.counters.counted, n);
});
