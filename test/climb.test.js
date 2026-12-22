import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { WIN_STEPS, winTier, winHeight, heightWins, trail } from '../public/climb.js';

const champions = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Leona', 'Zed', 'Darius', 'Annie'].map((key) => ({ key, name: key, tags: ['Mage'] }));
const ctx = { names: Object.fromEntries(champions.map((c) => [c.key, c.name])), champions };
const rules = { events: { enabled: false }, world: { enabled: false }, seasons: { enabled: false }, rival: { enabled: false }, drops: { enabled: false } };
const rk = (tier, lp = 0) => ({ tier, division: 'IV', leaguePoints: lp });
let id = 1;
function start(opts = {}) {
  const s = E.newRun({ champions, seed: 3, rules, ...opts });
  return E.chooseStarter(s, s.pending.starter.choices[0], { ctx }).state;
}
const play = (s, win = true, more = {}) => {
  const c = Object.values(s.champions).find((x) => x.status === 'team'); c.inARow = 0; c.resting = false;
  return E.processGame(s, { gameId: id++, queueId: 400, duration: 1800, champion: c.key, win, kills: {}, ...more }, { ctx });
};

test('paliers : Fer à 5 victoires, puis 10, 20, 30, 40, 50, 60, et Maître à 80', () => {
  assert.deepEqual(WIN_STEPS, [5, 10, 20, 30, 40, 50, 60, 80]);
  assert.equal(winTier(4), -1); assert.equal(winTier(5), 0); assert.equal(winTier(79), 6); assert.equal(winTier(200), 7);
  WIN_STEPS.forEach((w, i) => assert.equal(winHeight(w), i * 400));
  for (let w = 0; w <= 120; w++) { assert.equal(heightWins(winHeight(w)), w); assert.ok(winHeight(w + 1) > winHeight(w)); }
  assert.equal(trail(winHeight(0), true), 0); assert.equal(trail(0, false), 0);
});

test('Casu par défaut : la 5e victoire ouvre l\'arène Fer, une défaite ne fait pas redescendre', () => {
  let s = start(); assert.equal(s.climb, 'wins');
  for (let i = 0; i < 4; i++) s = play(s).state;
  assert.equal(s.arena, null);
  const r = play(s); s = r.state;
  assert.equal(s.arena.tier, 'IRON'); assert.ok(r.effects.some((e) => e.type === 'arena' && e.tier === 'IRON'));
  assert.equal(s.badges.length, 0, 'la victoire qui ouvre l\'arène ne la valide pas');
  s = E.dev(s, 'add', { key: champions.find((c) => !s.champions[c.key]).key }, { ctx }).state;
  s = play(s, false).state;
  assert.equal(s.campBest, 0); assert.equal(Object.values(s.champions).find((c) => c.status === 'dead').diedWins, 5);
});

test('Casu : le rang est suivi sans ouvrir d\'arène ; Ranked : c\'est l\'inverse', () => {
  let s = start();
  s = E.syncRank(s, rk('SILVER')).state; s = E.syncRank(s, rk('GOLD')).state;
  assert.equal(s.bestTier, 'GOLD'); assert.equal(s.arena, null);
  s = E.setClimb(s, 'ranked').state; assert.equal(s.arena, null, 'changer de mode n\'ouvre rien');
  for (let i = 0; i < 6; i++) s = play(s).state;
  assert.equal(s.arena, null);
  s = E.syncRank(s, rk('PLATINUM')).state; assert.equal(s.arena.tier, 'PLATINUM');
  assert.throws(() => E.setClimb(s, 'x'));
});

test('un camp déjà fêté dans un mode ne l\'est pas dans l\'autre', () => {
  let s = start({ climb: 'ranked' });
  s = E.syncRank(s, rk('IRON')).state; s = E.syncRank(s, rk('BRONZE')).state;
  assert.equal(s.arena.tier, 'BRONZE');
  s = E.setClimb(s, 'wins').state; s.counters.wins = 9; s.campBest = 0;
  s.arena.challenge = { type: 'win', text: '' };
  const r = play(s); s = r.state;
  assert.equal(s.badges.filter((b) => b.tier === 'BRONZE').length, 1); assert.equal(s.arena, null);
});

test('run déjà commencée : passe en Casu sans arène en rafale, et ses tombes trouvent leur place', () => {
  const old = start({ rules: { ...rules, rival: { enabled: true } } });
  delete old.climb; delete old.campBest;
  old.counters.wins = 22; old.lastRank = rk('GOLD'); old.bestTier = 'GOLD'; old.rival.ladder = 1300;
  const k = Object.keys(old.champions)[0];
  Object.assign(old.champions[k], { status: 'dead', diedAt: 1000 });
  old.champions.Zz = { ...old.champions[k], key: 'Zz', status: 'team' };
  old.log.push({ t: 500, type: 'win', msg: '' }, { t: 1500, type: 'win', msg: '' }, { t: 1600, type: 'win', msg: '' });
  const s = E.normalize(old);
  assert.equal(s.climb, 'wins'); assert.equal(s.campBest, 2); assert.equal(s.arena, null);
  assert.equal(s.champions[k].diedWins, 20);
  assert.equal(s.rival.ladder, winHeight(22) + 100, 'le rival garde son avance');
});
