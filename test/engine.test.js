import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, chooseStarter, processGame, liveKills, spinWheel, move, linkedDeath, checkPick, RuleError } from '../src/engine/engine.js';
import { ladder } from '../src/engine/rules.js';

const champions = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin', 'Darius', 'Sona', 'Riven', 'Rumble', 'Nami', 'Yasuo']
  .map((key, i) => ({ key, name: key, tags: [i % 2 ? 'Fighter' : 'Mage'] }));
const ctx = { champions };
const noEvents = { events: { enabled: false }, capture: { wheelPool: 'kills' }, arenas: { enabled: false }, rival: { enabled: false }, seasons: { enabled: false }, classes: { enabled: false } };

function started(rules = noEvents, seed = 1) {
  let s = newRun({ trainer: 'T', champions, seed, rules });
  return chooseStarter(s, s.pending.starter.choices[0], { ctx }).state;
}
let gid = 0;
const game = (s, o = {}) => ({ gameId: ++gid, queueId: 400, duration: 1800, champion: Object.values(s.champions).find((c) => c.status === 'team').key, win: true, kills: {}, ...o });

test('starter : 3 choix, un seul gardé', () => {
  const s = newRun({ champions, seed: 5 });
  assert.equal(s.pending.starter.choices.length, 3);
  const { state } = chooseStarter(s, s.pending.starter.choices[1], { ctx });
  assert.equal(state.status, 'active');
  assert.equal(Object.keys(state.champions).length, 1);
  assert.throws(() => chooseStarter(state, 'Ahri'), RuleError);
});

test('défaite : le champion meurt et la run se termine', () => {
  const s = started({ ...noEvents, capture: { placementGames: 0 } });
  const { state, effects } = processGame(s, game(s, { win: false }), { ctx });
  assert.equal(state.status, 'over');
  assert.ok(effects.some((e) => e.type === 'death'));
});

test('placement : victoire = roue pondérée par les kills, sans les champions possédés', () => {
  const s = started();
  const mine = Object.keys(s.champions)[0];
  const r = processGame(s, game(s, { kills: { Garen: 3, Lux: 1, [mine]: 2 } }), { ctx: { ...ctx, names: {} } });
  const w = r.state.pending.wheels[0];
  assert.ok(w);
  assert.ok(!w.candidates.some((c) => c.key === mine));
  const g = w.candidates.find((c) => c.key === 'Garen');
  if (g) assert.equal(g.weight, 3);
  const spun = spinWheel(r.state, { ctx });
  assert.equal(Object.keys(spun.state.champions).length, Object.keys(r.state.champions).length + 1);
});

test('roue vide si aucun kill', () => {
  const s = started();
  const r = processGame(s, game(s, { kills: {} }), { ctx });
  assert.equal(r.state.pending.wheels.length, 0);
  assert.ok(r.effects.some((e) => e.type === 'wheelEmpty'));
});

test('partie à vide avec un champion hors équipe', () => {
  const s = started();
  const other = champions.find((c) => !s.champions[c.key]).key;
  assert.match(checkPick(s, other, ctx), /pas dans ton équipe/);
  const r = processGame(s, game(s, { champion: other, win: false }), { ctx });
  assert.equal(r.state.status, 'active');
  assert.equal(r.state.counters.counted, 0);
  assert.equal(r.state.counters.voided, 1);
});

test('remake et file non autorisée ignorés', () => {
  const s = started();
  assert.equal(processGame(s, game(s, { duration: 100, win: false }), { ctx }).state.status, 'active');
  assert.equal(processGame(s, game(s, { queueId: 450, win: false }), { ctx }).state.status, 'active');
});

test('partie déjà traitée refusée', () => {
  const s = started();
  const g = game(s);
  const r = processGame(s, g, { ctx });
  assert.throws(() => processGame(r.state, g, { ctx }), RuleError);
});

test('drops en direct : tirés au moment du kill, repris tels quels à la fin de la partie', () => {
  for (const kept of [true, false]) {
  const rules = { ...noEvents, drops: { base: 0.5, perExtraKill: 0, max: 1, onDefeat: kept }, capture: { placementGames: 0, winsStep: 99, wheelPool: 'kills' }, shiny: { chance: 0 } };
  let hits = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s0 = started(rules, seed); const g = game(s0); const [a, b] = champions.map((c) => c.key).filter((k) => !s0.champions[k]);
    const at = (s, kills) => liveKills(s, { ...g, kills }, { ctx });
    let s = at(s0, { [a]: 1 }).state;
    assert.equal(at(s, { [a]: 1 }), null); // le même kill ne se tire jamais deux fois
    s = normalize(JSON.parse(JSON.stringify(s))); // app relancée en pleine partie
    const r = at(s, { [a]: 1, [b]: 2 }); s = r.state;
    const caught = Object.keys(s.live[g.gameId].caught); hits += caught.length;
    assert.ok(!s.champions[a] && !s.champions[b]); // il ne rejoint la run qu'à la fin
    const win = processGame(s, { ...g, kills: { [a]: 1, [b]: 2 } }, { ctx }).state;
    assert.deepEqual([a, b].filter((k) => win.champions[k]), [a, b].filter((k) => caught.includes(k))); assert.equal(win.live, undefined);
    const loss = processGame(s, { ...g, win: false, kills: { [a]: 1, [b]: 2 } }, { ctx }).state;
    if (kept) { // gardé même en défaite : il sauve la run quand le dernier champion meurt
      assert.deepEqual([a, b].filter((k) => loss.champions[k]), caught); assert.equal(loss.status, caught.length ? 'active' : 'over');
      if (caught.length) { assert.equal(loss.champions[caught[0]].status, 'team'); assert.equal(Object.values(loss.champions).filter((c) => c.status === 'dead').length, 1); }
    } else { assert.ok(!loss.champions[a] && !loss.champions[b]); assert.equal(loss.log.some((l) => /Sans victoire/.test(l.msg)), caught.length > 0); }
  }
  assert.ok(hits > 35 && hits < 65, String(hits)); // 0,5 + 0,75 par partie
  }
});
test('run commencée : les captures y sont aussi gardées en défaite, puis le réglage reste au joueur', () => {
  let s = started(); s.rules.drops.onDefeat = false; delete s.dropKept; s = normalize(s); assert.equal(s.rules.drops.onDefeat, true);
  s.rules.drops.onDefeat = false; assert.equal(normalize(s).rules.drops.onDefeat, false);
});
test('drops en direct : rien pour une file non comptée, un champion interdit ou sans numéro de partie', () => {
  const s = started(); const g = game(s, { kills: { Zed: 1 } });
  assert.equal(liveKills(s, { ...g, queueId: 450000 }, { ctx }), null); assert.equal(liveKills(s, { ...g, gameId: null }, { ctx }), null);
  assert.equal(liveKills(s, { ...g, champion: champions.find((c) => !s.champions[c.key]).key }, { ctx }), null);
});
test('Lame du roi déchu en direct : le premier tué est capturé, même en défaite', () => {
  const s0 = started({ ...noEvents, drops: { enabled: false } }); s0.blade = true; const g = game(s0); const k = champions.find((c) => !s0.champions[c.key]).key;
  const r = liveKills(s0, { ...g, kills: { [k]: 1 } }, { ctx }); assert.deepEqual(r.effects, [{ type: 'liveCatch', key: k, source: 'blade', sure: true }]);
  s0.champions.Zoe = { ...Object.values(s0.champions)[0], key: 'Zoe' };
  assert.ok(processGame(r.state, { ...g, win: false, kills: { [k]: 1 } }, { ctx }).state.champions[k]);
});

test('drops : un tirage par kill, 2 % puis 1 % de plus à chaque nouveau kill', () => {
  const s = started({ ...noEvents, capture: { placementGames: 0, winsStep: 99, wheelPool: 'kills' } });
  const r = processGame(s, game(s, { kills: { Garen: 4 } }), { ctx });
  const roll = r.effects.find((e) => e.type === 'dropRoll');
  assert.ok(Math.abs(roll.chance - (1 - 0.98 * 0.97 * 0.96 * 0.95)) < 1e-9);
  const one = processGame(s, game(s, { kills: { Garen: 1 } }), { ctx }).effects.find((e) => e.type === 'dropRoll');
  assert.ok(Math.abs(one.chance - 0.02) < 1e-9);
});

test('obéissance : 5 parties d’affilée puis refus', () => {
  let s = started({ ...noEvents, capture: { placementGames: 0, winsStep: 99, wheelPool: 'kills' } });
  const key = Object.keys(s.champions)[0];
  for (let i = 0; i < 5; i++) s = processGame(s, game(s, { champion: key }), { ctx }).state;
  assert.equal(s.champions[key].resting, true);
  assert.equal(checkPick(s, key, ctx), null); // il ne reste que lui : le refuser bloquerait la run
  const other = champions.find((c) => c.key !== key).key;
  s = dev(s, 'add', { key: other }, { ctx }).state;
  assert.match(checkPick(s, key, ctx), /obéir/);
});

test('négligence : mécontent à 6, part à 10', () => {
  let s = started({ ...noEvents, capture: { placementGames: 0, winsStep: 99, wheelPool: 'kills' }, obedience: { enabled: false } });
  const starter = Object.keys(s.champions)[0];
  // ajoute un 2e champion via la roue
  s.rules.capture.placementGames = 1;
  s.counters.counted = 0;
  s = processGame(s, game(s, { champion: starter, kills: { Garen: 1 } }), { ctx }).state;
  if (s.champions.Garen?.status !== 'team') s = spinWheel(s, { ctx }).state;
  s.rules.capture.placementGames = 0;
  for (let i = 0; i < 6; i++) s = processGame(s, game(s, { champion: starter }), { ctx }).state;
  assert.equal(s.champions.Garen.mood, 'angry');
  for (let i = 0; i < 4; i++) s = processGame(s, game(s, { champion: starter }), { ctx }).state;
  assert.equal(s.champions.Garen.status, 'gone');
});

test('captures classées tous les 100 LP', () => {
  let s = started({ ...noEvents, capture: { placementGames: 0, lpStep: 100, wheelPool: 'kills' } });
  const rk = (lp) => ({ tier: 'GOLD', division: 'IV', leaguePoints: lp });
  let r = processGame(s, game(s, { queueId: 420, rankAfter: rk(20), kills: { Garen: 1 } }), { ctx });
  assert.equal(r.state.pending.wheels.length, 0); // fixe le prochain palier (Or III)
  r = processGame(r.state, game(r.state, { queueId: 420, rankAfter: rk(60), kills: { Garen: 1 } }), { ctx });
  assert.equal(r.state.pending.wheels.length, 0);
  r = processGame(r.state, game(r.state, { queueId: 420, rankAfter: { tier: 'GOLD', division: 'III', leaguePoints: 5 }, kills: { Garen: 1 } }), { ctx });
  assert.equal(r.state.pending.wheels.length, 1);
});

test('PC fermé hors event, pension', () => {
  let s = started();
  const key = Object.keys(s.champions)[0];
  assert.throws(() => move(s, key, 'pc', { ctx }), /PC est fermé/);
  s = move(s, key, 'pension', { ctx }).state;
  assert.equal(s.champions[key].status, 'pension');
});

test('lien d’âme : la mort se propage au même rang', () => {
  const s = started({ ...noEvents, multiplayer: { soulLink: true } });
  const r = linkedDeath(s, 0, 'Ami', { ctx });
  assert.equal(r.state.status, 'over');
});

test('échelle classée', () => {
  assert.equal(ladder({ tier: 'IRON', division: 'IV', leaguePoints: 0 }), 0);
  assert.equal(ladder({ tier: 'GOLD', division: 'I', leaguePoints: 50 }), 3 * 400 + 300 + 50);
  assert.equal(ladder({ tier: 'MASTER', division: 'I', leaguePoints: 120 }), 2920);
});

import { useItem, dev, normalize } from '../src/engine/engine.js';

test('niveau : récompense (ruban + objet dans le sac)', () => {
  const s = started();
  const key = Object.keys(s.champions)[0];
  const r = dev(s, 'levelUp', { key }, { ctx });
  assert.deepEqual(r.state.champions[key].ribbons, ['Ruban Bronze']);
  assert.equal(r.state.bag.superBall, 1);
  assert.equal(r.effects[0].reward.itemName, 'Super Ball');
});

test('Super Bonbon et Super Ball', () => {
  let s = started();
  const key = Object.keys(s.champions)[0];
  s = dev(s, 'give', { item: 'candy' }, { ctx }).state;
  s = useItem(s, 'candy', { key, ctx }).state;
  assert.equal(s.champions[key].level, 2);
  assert.equal(s.bag.candy, 0);
  s = useItem(s, 'superBall', { ctx }).state; // gagnée au niveau 2
  assert.equal(s.boost.superBall, true);
  s.rules.capture.placementGames = 0;
  const r = processGame(s, game(s, { kills: { Garen: 1 } }), { ctx });
  const roll = r.effects.find((e) => e.type === 'dropRoll');
  if (roll) assert.ok(Math.abs(roll.chance - 0.04) < 1e-9);
  assert.deepEqual(r.state.boost, {});
});

test('Honor Ball : on choisit le champion de la roue', () => {
  let s = started();
  s = dev(s, 'wheel', {}, { ctx }).state;
  const pick = s.pending.wheels[0].candidates.at(-1).key;
  assert.throws(() => spinWheel(s, { ctx, choose: pick }), /Honor Ball/);
  s = dev(s, 'give', { item: 'honorBall' }, { ctx }).state;
  const r = spinWheel(s, { ctx, choose: pick });
  assert.ok(r.state.champions[pick]);
  assert.equal(r.state.bag.honorBall, 0);
});

test('Repousse bloque la Team Rocket', () => {
  let s = started();
  s = dev(s, 'give', { item: 'repel' }, { ctx }).state;
  const r = dev(s, 'event', { type: 'teamRocket' }, { ctx });
  assert.equal(r.state.bag.repel, 0);
  assert.equal(r.state.event, null);
});

test('console : rank up donne un badge, kill termine la run', () => {
  let s = started(); s.climb = 'ranked';
  s = dev(s, 'rank', { lp: 0 }, { ctx }).state; // Or IV
  const r = dev(s, 'rank', { lp: 400 }, { ctx });
  assert.equal(r.state.lastRank.tier, 'PLATINUM');
  assert.ok(r.effects.some((e) => e.type === 'badge'));
  const k = dev(r.state, 'kill', { key: Object.keys(s.champions)[0] }, { ctx });
  assert.equal(k.state.status, 'over');
});

test('migration d’une ancienne sauvegarde', () => {
  const s = started();
  delete s.bag; s.pending.wheel = null; delete s.pending.wheels;
  const n = normalize(s);
  assert.deepEqual(n.pending.wheels, []);
  assert.equal(n.bag.superBall, 0);
  assert.equal(n.rules.auto.spinWheel, true);
});
