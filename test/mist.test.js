import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { LEGENDARIES } from '../src/engine/rules.js';
import { killsFromLive } from '../src/lol/watcher.js';

const keys = ['Viego', 'Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin', 'Darius', 'Sona', 'Riven', 'Rumble', 'Nami', 'Yasuo', 'Zed', 'Leona', 'Bard', 'Ryze', 'Vi', 'Ezreal'];
const champions = keys.map((key) => ({ key, name: key, tags: ['Fighter'] }));
const ctx = { champions };
const base = { events: { enabled: false }, seasons: { enabled: false }, rival: { enabled: false }, drops: { enabled: false } };
const TEAM = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin'];
let gid = 5000;
const dev = (s, op, p = {}) => E.dev(s, 'mist', { op, ...p }, { ctx });
function six(rules = base, seed = 3, n = 6) {
  let s = E.newRun({ trainer: 'T', champions, seed, rules });
  s.pending.starter.choices[0] = TEAM[0];
  s = E.chooseStarter(s, TEAM[0], { ctx }).state;
  for (const key of TEAM.slice(1, n)) s = E.dev(s, 'add', { key }, { ctx }).state;
  return s;
}
const T = (s) => E.team(s);
const who = {
  C: (s) => T(s).find((c) => c.corrupted), S: (s) => T(s).find((c) => !c.corrupted && !c.fragment), F: (s) => T(s).find((c) => c.fragment),
};
const play = (s, champion, win, o = {}) => E.processGame(s, { gameId: ++gid, queueId: 400, duration: 1800, champion, win, kills: {}, ...o }, { ctx });
// 'VC' = victoire avec un corrompu, 'DS' = défaite avec un champion sain, 'VF' = victoire avec un fragment
const turn = (s, code) => play(s, who[code[1]](s).key, code[0] === 'V');
const arrived = (seed, rules, n) => dev(six(rules, seed, n), 'arrive').state;
const count = (s) => [T(s).filter((c) => c.corrupted).length, T(s).filter((c) => !c.corrupted && !c.fragment).length, T(s).filter((c) => c.fragment).length, Object.values(s.champions).filter((c) => c.status === 'dead').length, s.world.gauge];
const last = (r, step) => r.effects.find((e) => e.type === 'mist' && e.step === step);

test('brume : horizon, PC ouvert une partie, puis arrivée avec 2 corrompus et PC fermé', () => {
  let r = dev(six(), 'start');
  assert.equal(r.state.world.phase, 'horizon');
  assert.equal(r.state.pcOpen, true);
  r = play(r.state, 'Ahri', true);
  const s = r.state;
  assert.equal(s.world.phase, 'mist');
  assert.equal(s.world.gauge, 0);
  assert.equal(T(s).filter((c) => c.corrupted).length, 2);
  assert.equal(last(r, 'arrive').keys.length, 2);
  s.pcOpen = true; // même ouvert par erreur
  assert.throws(() => E.move(s, who.S(s).key, 'pc', { ctx }), /Brume noire/);
  assert.throws(() => E.move(s, who.C(s).key, 'pension', { ctx }), /corrompu/);
  assert.match(E.canTrade(s, who.C(s).key), /corrompu/);
});

// (corrompus, sains, fragments, morts, jauge) après les parties 1 et 2, avant la 3e
const TABLE = {
  VCVC: [2, 2, 2, 0, 0], VCDC: [2, 2, 1, 1, 1], VCVS: [3, 2, 1, 0, 1], VCDS: [3, 1, 1, 1, 2],
  DCVC: [2, 2, 1, 1, 1], DCDC: [4, 0, 0, 2, 2], DCVS: [5, 0, 0, 1, 2], DCDS: [4, 0, 0, 2, 3],
  VSVC: [3, 2, 1, 0, 1], VSDC: [5, 0, 0, 1, 2], VSVS: [6, 0, 0, 0, 2], VSDS: [5, 0, 0, 1, 3],
  DSVC: [3, 1, 1, 1, 2], DSDC: [4, 0, 0, 2, 3], DSVS: [5, 0, 0, 1, 3], DSDS: [4, 0, 0, 2, 4],
};
test('brume : les 16 combinaisons des parties 1 et 2', () => {
  for (const [code, want] of Object.entries(TABLE)) for (let seed = 1; seed <= 15; seed++) {
    let s = arrived(seed);
    s = turn(s, code.slice(0, 2)).state;
    const r = turn(s, code.slice(2)); s = r.state;
    assert.deepEqual(count(s), want, `${code} (graine ${seed})`);
    assert.equal(s.world.phase, 'viego');
    const ch = s.world.choice;
    assert.equal(ch.mode, ['free', 'corrupted', 'duel'][want[4]] || 'forced', code);
    if (ch.mode === 'duel') assert.equal(ch.keys.length, 2);
    if (ch.mode === 'forced') assert.equal(ch.keys.length, 1);
    for (const k of ch.keys) assert.ok(s.champions[k].corrupted);
  }
});

test('brume : porteur de fragment en partie 2, victoire ou défaite', () => {
  let s = turn(arrived(2), 'VC').state;
  let r = turn(s, 'VF');
  assert.equal(r.state.world.gauge, 1); assert.equal(count(r.state)[2], 1); assert.equal(last(r, 'turn').corrupted.length, 2);
  r = turn(s, 'DF');
  assert.equal(r.state.world.gauge, 1); assert.equal(count(r.state)[2], 0); assert.equal(count(r.state)[3], 0);
  assert.ok(r.effects.some((e) => e.type === 'fragmentBreak'));
});

test('brume : Viego impose le champion, les autres donnent une partie à vide', () => {
  let s = turn(turn(arrived(4), 'DC').state, 'DS').state; // jauge 3
  const key = s.world.choice.keys[0];
  const other = T(s).find((c) => c.key !== key).key;
  assert.match(E.checkPick(s, other, ctx), /Viego t'impose/);
  assert.equal(E.checkPick(s, key, ctx), null);
  const r = play(s, other, true);
  assert.equal(r.state.world.phase, 'viego'); // la brume attend toujours
  assert.ok(r.effects.some((e) => e.type === 'void'));
  s = turn(turn(arrived(4), 'VC').state, 'DC').state; // jauge 1 : n'importe quel corrompu
  assert.match(E.checkPick(s, who.S(s).key, ctx), /un champion corrompu/);
  assert.equal(E.checkPick(s, who.C(s).key, ctx), null);
});

test('fin à 0 : Lame, fragments gardés et succès ; Viego seulement avec 3 victoires de corrompus', () => {
  for (const code of ['VS', 'VF', 'VC']) {
    const s = turn(turn(arrived(5), 'VC').state, 'VC').state;
    const r = turn(s, code); const end = last(r, 'end');
    assert.equal(end.gauge, 0); assert.deepEqual(end.kidnapped, []);
    assert.equal(r.state.world, null);
    assert.equal(r.state.bag.ruinedBlade, 1);
    assert.equal(end.legendary, code === 'VC' ? 'Viego' : null); assert.equal(!!r.state.champions.Viego, code === 'VC');
    assert.equal(Object.values(r.state.champions).filter((c) => c.fragment).length, code === 'VC' ? 3 : 2);
    assert.equal(r.state.counters.mistPerfect, 1);
    assert.ok(!Object.values(r.state.champions).some((c) => c.corrupted));
  }
});

test('sans-faute puis défaite en partie 3 : jauge 1, récompenses gardées, 1 enlèvement, fragments perdus', () => {
  const s = turn(turn(arrived(5), 'VC').state, 'VC').state;
  const holders = T(s).filter((c) => c.fragment).map((c) => c.key);
  const r = turn(s, 'DS'); const end = last(r, 'end');
  assert.equal(end.gauge, 1); assert.equal(end.kidnapped.length, 1); assert.ok(!holders.includes(end.kidnapped[0]));
  assert.equal(r.state.bag.ruinedBlade, 1); assert.equal(end.legendary, null);
  assert.ok(!Object.values(r.state.champions).some((c) => c.fragment));
  // captif une partie, victoire ou défaite : la partie suivante le libère
  const back = play(r.state, T(r.state).find((c) => c.key !== end.legendary).key, true);
  assert.equal(back.state.champions[end.kidnapped[0]].status, 'team');
  assert.equal(back.state.champions[end.kidnapped[0]].corrupted, false);
});

test('fin à 2 ou plus : pas de récompense, X champions pour X parties, le plus fort d\'abord', () => {
  let s = arrived(6);
  s.champions.Lux.level = 9;
  s = dev(s, 'gauge', { n: 3 }).state;
  const r = dev(s, 'end'); const end = last(r, 'end');
  assert.equal(end.kidnapped.length, 3); assert.equal(end.kidnapped[0], 'Lux'); assert.equal(end.games, 3);
  assert.ok(!r.state.bag.ruinedBlade); assert.equal(end.legendary, null);
  assert.match(E.checkPick(r.state, 'Lux', ctx), /prisonnier de Viego/);
  let x = r.state;
  for (let i = 1; i <= 3; i++) {
    x = play(x, T(x)[0].key, true).state; // une victoire ne libère pas les prisonniers de Viego avant l'heure
    assert.equal(x.champions.Lux.status, i < 3 ? 'kidnapped' : 'team', `partie ${i}`);
  }
});

test('fin : les porteurs de fragment sont protégés et il reste toujours un champion jouable', () => {
  let s = arrived(7);
  for (const key of ['Ahri', 'Garen']) s = dev(s, 'fragment', { key }).state;
  let end = last(dev(s, 'end', { n: 9 }), 'end');
  assert.equal(end.kidnapped.length, 4); assert.ok(!end.kidnapped.includes('Ahri') && !end.kidnapped.includes('Garen'));
  const r = dev(arrived(7), 'end', { n: 9 });
  assert.equal(last(r, 'end').kidnapped.length, 5); assert.equal(T(r.state).length, 1);
});

test('partie 3 avec un corrompu : guéri en victoire, spectre en défaite', () => {
  const s = turn(turn(arrived(8), 'DC').state, 'DC').state; // jauge 2
  const key = s.world.choice.keys[1];
  let r = play(s, key, true);
  assert.equal(last(r, 'end').gauge, 2); assert.ok(!last(r, 'end').kidnapped.includes(key)); // son fragment le protège
  assert.equal(r.state.champions[key].fragment, false);
  r = play(s, key, false);
  assert.equal(last(r, 'end').gauge, 3); assert.equal(r.state.champions[key].status, 'dead');
});

test('sélection : corrompus tous bannis = pas une esquive ; champion imposé banni = nouveau tirage', () => {
  let s = arrived(9);
  const c = T(s).filter((x) => x.corrupted).map((x) => x.key);
  assert.equal(E.worldSelect(s, { bans: [c[0]], selId: 'a' }, { ctx }), null);
  let x = E.worldSelect(s, { bans: c, selId: 'a' }, { ctx }).state;
  let r = turn(x, 'VS'); assert.equal(r.state.world.gauge, 0); assert.equal(last(r, 'turn').corrupted.length, 0);
  r = turn(x, 'DS'); assert.equal(r.state.world.gauge, 1);
  x = E.worldSelect(x, { bans: [], selId: 'b' }, { ctx }).state; // nouvelle sélection : l'excuse tombe
  assert.equal(turn(x, 'VS').state.world.gauge, 1);
  s = turn(turn(arrived(9), 'DC').state, 'DS').state;
  const k = s.world.choice.keys[0];
  const re = E.worldSelect(s, { bans: [k], selId: 'c' }, { ctx });
  assert.notEqual(re.state.world.choice.keys[0], k); assert.ok(re.state.champions[re.state.world.choice.keys[0]].corrupted);
  assert.equal(E.worldSelect(s, { bans: T(s).map((q) => q.key), selId: 'd' }, { ctx }), null); // la roue joker prend le relais
});

test('joker pendant la brume : la partie ne fait pas avancer l\'événement', () => {
  let s = arrived(3);
  s = E.spinJoker(s, { pool: ['Vi'], ctx }).state;
  const r = play(s, 'Vi', false);
  assert.equal(r.state.world.game, 0); assert.equal(r.state.world.gauge, 0);
});

test('pendant la brume : ni fatigue, ni négligence, ni autre event', () => {
  let s = arrived(10, { ...base, events: { enabled: true, chance: 1 } });
  const idle = who.S(s).key;
  s.champions[idle].sinceLastPlayed = 50; s.champions[idle].mood = 'angry';
  const c = T(s).find((x) => x.key !== idle && x.corrupted); c.inARow = 9;
  s = play(s, c.key, true).state;
  assert.equal(s.event, null); assert.equal(s.champions[idle].status, 'team'); assert.equal(s.champions[c.key].resting, false);
});

test('déclenchement : jamais avec moins de 4 champions, ni avant un petit event', () => {
  const rules = { ...base, events: { enabled: true, chance: 0 }, world: { chance: 1, pool: ['mist'] } };
  let s = six(rules, 3, 3);
  for (let i = 0; i < 4; i++) s = play(s, 'Ahri', true).state;
  assert.equal(s.world, null);
  s = six(rules);
  s = play(s, 'Ahri', true).state; assert.equal(s.world.phase, 'horizon'); // petits events coupés : la condition saute
  s = six({ ...rules, events: { enabled: true, chance: 1e-9, pool: ['superBall'] } });
  for (let i = 0; i < 4; i++) { assert.equal(s.world, null); assert.ok(!s.smallSince); s = play(s, 'Ahri', true).state; }
  assert.equal(s.smallSince, true); assert.equal(s.world, null); // le petit event garanti est tombé à la 4e partie
  s = play(s, 'Ahri', true).state; assert.equal(s.world.phase, 'horizon'); assert.equal(s.smallSince, false);
});

test('équipe vide mais PC occupé : la brume se lève et le PC s\'ouvre', () => {
  let s = arrived(3, base, 1);
  s.champions.Vi = { ...structuredClone(s.champions.Ahri), key: 'Vi', status: 'pc', corrupted: false };
  const r = play(s, 'Ahri', false);
  assert.equal(r.state.status, 'active'); assert.equal(r.state.world, null); assert.equal(r.state.pcOpen, true);
});

test('Lame du roi déchu : premier kill sur un nouveau champion, même en défaite, sinon elle reste active', () => {
  let s = dev(six(), 'start').state; s.world = null; s.bag.ruinedBlade = 1;
  s = E.useItem(s, 'ruinedBlade', { ctx }).state;
  assert.equal(s.blade, true); assert.equal(s.bag.ruinedBlade, 0);
  s = E.dev(s, 'kill', { key: 'Garen' }, { ctx }).state;
  s = play(s, 'Ahri', true, { kills: { Garen: 2, Lux: 1 } }).state; // un mort et un possédé : rien à prendre
  assert.equal(s.blade, true);
  const r = play(s, 'Ahri', false, { kills: { Garen: 1, Zed: 1, Vi: 5 } });
  assert.equal(r.state.blade, false); assert.equal(r.state.champions.Zed.source, 'blade'); assert.equal(r.state.champions.Vi, undefined);
});

test('la Lame ne sort jamais du Cadeau du Prof', () => {
  let s = six();
  for (let i = 0; i < 200; i++) s = E.dev(s, 'event', { type: 'gift' }, { ctx }).state;
  assert.ok(!s.bag.ruinedBlade);
});

test('kills en direct : rangés dans l\'ordre du premier kill', () => {
  const p = (n, team, key) => ({ riotIdGameName: n, team, rawChampionName: `game_character_displayname_${key}` });
  const k = killsFromLive({ activePlayer: { riotIdGameName: 'moi' }, allPlayers: [p('moi', 'ORDER', 'Ahri'), p('a', 'CHAOS', 'Zed'), p('b', 'CHAOS', 'Vi')], events: ['b', 'a', 'b'].map((VictimName) => ({ EventName: 'ChampionKill', KillerName: 'moi', VictimName })) });
  assert.deepEqual(Object.keys(k.kills), ['Vi', 'Zed']);
});

test('ancienne sauvegarde : les nouveaux champs sont ajoutés', () => {
  const s = six(); delete s.world; delete s.blade; delete s.rules.world; s.rules.mist = { enabled: false, chance: 0.5, minTeam: 4, cooldown: 4 }; s.counters.mistLast = 7; for (const c of Object.values(s.champions)) { delete c.corrupted; delete c.fragment; }
  const n = E.normalize(s);
  assert.equal(n.world, null); assert.equal(n.rules.world.enabled, true); assert.ok(!n.rules.world.pool.includes('mist')); assert.ok(n.rules.world.pool.includes('ice')); assert.equal(n.counters.worldLast, 7); assert.equal(n.rules.mist, undefined); assert.equal(n.champions.Ahri.fragment, false);
});

test('brume : l\'approche reste silencieuse, seul un Centre Pokémon ordinaire est annoncé', () => {
  const r = dev(six(), 'start');
  assert.equal(r.state.event.name, 'Centre Pokémon');
  assert.ok(![r.state.event.text, ...r.state.log.filter((l) => l.type !== 'dev').map((l) => l.msg)].some((t) => /brume|viego/i.test(t)));
});

test('légendaires : ni drop ni roue, seulement les World Events (sauf règle désactivée)', () => {
  const rules = { ...base, drops: { enabled: true, base: 1, max: 1 }, capture: { wheelPool: 'all' } };
  const kills = { Bard: 3, Zed: 1 };
  let s = play(six(rules, 3, 3), 'Ahri', true, { kills }).state;
  assert.ok(s.champions.Zed); assert.ok(!s.champions.Bard);
  assert.ok(s.pending.wheels.every((w) => w.candidates.every((c) => !LEGENDARIES.includes(c.key))));
  s = play(six({ ...rules, legendary: { enabled: false } }, 3, 3), 'Ahri', true, { kills }).state;
  assert.ok(s.champions.Bard);
});

test('rythme : les runs restées sur l\'ancien réglage passent au nouveau, un réglage personnel est gardé', () => {
  const old = E.normalize(structuredClone({ ...six(), rules: { ...six().rules, world: undefined, mist: { enabled: true, chance: 0.03, minTeam: 4, cooldown: 20 } } }));
  assert.deepEqual([old.rules.world.chance, old.rules.world.minTeam], [0.4, 4]);
  const own = E.normalize(structuredClone({ ...six(), rules: { ...six().rules, world: undefined, mist: { enabled: true, chance: 0.1, minTeam: 4, cooldown: 20 } } }));
  assert.deepEqual([own.rules.world.chance, own.rules.world.minTeam], [0.1, 4]);
});
