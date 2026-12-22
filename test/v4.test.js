import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';

const keys = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin', 'Darius', 'Sona', 'Riven', 'Rumble', 'Nami', 'Yasuo', 'Zed', 'Leona', 'Bard', 'Ryze', 'Vi', 'Ezreal'];
const TAGS = { Ahri: ['Mage'], Garen: ['Fighter', 'Tank'], Lux: ['Mage'], Jinx: ['Marksman'], Zed: ['Assassin'], Leona: ['Tank', 'Support'] };
const champions = keys.map((key) => ({ key, name: key, tags: TAGS[key] || ['Fighter'] }));
const ctx = { champions };
const base = { events: { enabled: false }, seasons: { enabled: false }, rival: { enabled: false } };
let gid = 1000;
function started(rules = base, seed = 3) {
  const s = E.newRun({ trainer: 'T', champions, seed, rules });
  return E.chooseStarter(s, s.pending.starter.choices[0], { ctx }).state;
}
const me = (s) => Object.values(s.champions).find((c) => c.status === 'team').key;
const game = (s, o = {}) => ({ gameId: ++gid, queueId: 400, duration: 1800, champion: me(s), win: true, kills: {}, ...o });

test('roulette façon Splinter : 12 cases même sans kill', () => {
  const s = started();
  const r = E.processGame(s, game(s), { ctx });
  const w = r.state.pending.wheels[0];
  assert.ok(w, 'une roue est prête');
  assert.equal(w.candidates.length, 12);
  assert.ok(!w.candidates.some((c) => s.champions[c.key]));
});

test('légendaires : absents de la roue tant qu\'il manque des badges', () => {
  const s = started();
  for (let i = 0; i < 20; i++) {
    const r = E.processGame(s, game(s), { ctx });
    assert.ok(!r.state.pending.wheels[0].candidates.some((c) => ['Bard', 'Ryze'].includes(c.key)));
  }
});

test('Ceinture Force : survit à une défaite puis se brise', () => {
  let s = started();
  s.bag.focusSash = 1;
  const k = me(s);
  s = E.useItem(s, 'focusSash', { key: k, ctx }).state;
  assert.equal(s.champions[k].held, 'focusSash');
  s = E.processGame(s, game(s, { win: false }), { ctx }).state;
  assert.equal(s.champions[k].status, 'team');
  assert.equal(s.champions[k].held, null);
  s = E.processGame(s, game(s, { win: false }), { ctx }).state;
  assert.equal(s.champions[k].status, 'dead');
});

test('objet tenu : retirer le rend au sac', () => {
  let s = started(); s.bag.luckyEgg = 1; const k = me(s);
  s = E.useItem(s, 'luckyEgg', { key: k, ctx }).state;
  assert.equal(s.bag.luckyEgg, 0);
  s = E.useItem(s, 'unequip', { key: k, ctx }).state;
  assert.equal(s.bag.luckyEgg, 1);
  assert.equal(s.champions[k].held, null);
});

test('arène : le badge arrive après le défi, pas avant', () => {
  let s = started({ ...base, capture: { placementGames: 0, winsStep: 99 } }); s.climb = 'ranked';
  s = E.dev(s, 'rank', { lp: 0 }, { ctx }).state; // place le rang de départ
  s = E.dev(s, 'rank', { lp: 400 }, { ctx }).state; // nouveau palier
  assert.ok(s.arena, 'une arène est ouverte');
  const before = s.badges.length;
  s.arena.challenge = { type: 'win', text: '' };
  s = E.processGame(s, game(s), { ctx }).state;
  assert.equal(s.arena, null);
  assert.equal(s.badges.length, before + 1);
});

test('super efficace : bonus d\'XP contre une classe battue', () => {
  const s = started({ ...base, capture: { placementGames: 0, winsStep: 99 } });
  s.champions[me(s)].key; // starter
  const k = me(s);
  const tags = champions.find((c) => c.key === k).tags;
  const n = E.effectiveKills(tags, { Ahri: 1, Jinx: 1, Garen: 1, Zed: 1, Leona: 1 }, ctx);
  assert.ok(n >= 1);
});

test('progression de dresseur : récompense au niveau total 10', () => {
  const s = started();
  const k = me(s); s.champions[k].level = 10;
  const fx = E.trainerProgress(s);
  assert.ok(fx.some((e) => e.type === 'trainerReward' && e.at === 10));
  assert.deepEqual(E.trainerProgress(s), []);
});

test('échange : un champion part, l\'autre arrive avec son niveau', () => {
  let s = started();
  s = E.dev(s, 'add', { key: 'Zed' }, { ctx }).state;
  const r = E.tradeSwap(s, 'Zed', { key: 'Leona', level: 6, shiny: true }, { from: 'Ami', ctx });
  assert.equal(r.state.champions.Zed.status, 'traded');
  assert.equal(r.state.champions.Leona.level, 6);
  const solo = started();
  assert.ok(E.canTrade(solo, me(solo)), 'impossible d\'échanger son dernier champion');
});

test('v4.1 : surnom obligatoire et mode Casu', () => {
  let s = started();
  const k = Object.keys(s.champions)[0];
  assert.equal(s.champions[k].nickPending, true);
  assert.throws(() => E.setText(s, k, 'nickname', '  '));
  s = E.setText(s, k, 'nickname', 'Bibi').state;
  assert.equal(s.champions[k].nickPending, false);
  s = E.updateRules(s, { casu: { enabled: true } }).state;
  s = E.setAccountLevel(s, 6).state;
  s.counters.wins = 2;
  const fx = E.casuProgress(s, 1);
  assert.equal(fx.length, 1); assert.equal(fx[0].lv, 5);
  assert.equal(E.casuProgress(s, 2).length, 0);
});

test('v4.2 : tickets skin aux niveaux 3, 6, 9 et roue de skins', () => {
  let s = started();
  const k = me(s);
  s = E.dev(s, 'levelUp', { key: k, n: 9 }, { ctx }).state;
  assert.equal(s.champions[k].skinTickets, 3);
  const skins = [{ num: 0, name: 'Classique' }, { num: 1, name: 'A' }, { num: 2, name: 'B' }];
  const r = E.useItem(s, 'skinTicket', { key: k, skins, ctx });
  const c = r.state.champions[k];
  assert.equal(c.skinTickets, 2); assert.equal(c.skins.length, 1); assert.equal(c.skin, c.skins[0]);
  assert.ok(c.skin > 0);
  s = E.setSkin(r.state, k, null).state; assert.equal(s.champions[k].skin, null);
  assert.throws(() => E.setSkin(s, k, 99));
});

test('v4.4 : rivaux amis (2 max) et dépassement', () => {
  let s = started(); s.climb = 'ranked';
  s = E.setFriendRivals(s, [{ puuid: 'a', name: 'A' }, { puuid: 'b', name: 'B' }, { puuid: 'c', name: 'C' }]).state;
  assert.equal(s.friendRivals.length, 2);
  s.lastRank = { tier: 'GOLD', division: 'II', leaguePoints: 50 };
  s = E.updateFriendRanks(s, { a: { tier: 'GOLD', division: 'IV', leaguePoints: 0 }, b: null }).state;
  assert.ok(s.friendRivals[0].ladder < 1450);
  assert.equal(s.friendRivals[1].rank, null);
  const r = E.updateFriendRanks(s, { a: { tier: 'PLATINUM', division: 'IV', leaguePoints: 10 } });
  assert.ok(r.effects.some((e) => e.type === 'rival' && e.ahead && e.name === 'A'));
  s = E.setFriendRivals(r.state, [{ puuid: 'a', name: 'A' }]).state;
  assert.equal(s.friendRivals.length, 1); assert.ok(s.friendRivals[0].rank, 'garde le rang connu');
});

test('v4.8 : la Team Rocket rend le champion indisponible jusqu\'à la prochaine victoire', () => {
  let s = started();
  s = E.dev(s, 'add', { key: 'Garen' }, { ctx }).state;
  s = E.dev(s, 'add', { key: 'Lux' }, { ctx }).state;
  s = E.dev(s, 'event', { type: 'teamRocket' }, { ctx }).state;
  const kid = Object.values(s.champions).find((c) => c.status === 'kidnapped');
  assert.ok(kid, 'un champion est kidnappé');
  const playable = (st) => Object.values(st.champions).find((c) => c.status === 'team').key;
  s = E.processGame(s, { ...game(s), champion: playable(s), win: false }, { ctx }).state;
  assert.equal(s.champions[kid.key].status, 'kidnapped', 'toujours prisonnier après une défaite');
  const r = E.processGame(s, { ...game(s), champion: playable(s), win: true }, { ctx });
  assert.notEqual(r.state.champions[kid.key].status, 'kidnapped', 'libéré à la victoire');
  assert.ok(r.state.champions[kid.key].rescued);
});

test('v4.8 : le starter du Professeur Claude arrive avec son skin', () => {
  const s = E.newRun({ trainer: 'T', champions, seed: 5, rules: base });
  const k = s.pending.starter.choices[1];
  const r = E.chooseStarter(s, k, { ctx, skin: 7 });
  assert.equal(r.state.champions[k].skin, 7);
  assert.deepEqual(r.state.champions[k].skins, [7]);
  const r2 = E.chooseStarter(s, k, { ctx, skin: -3 });
  assert.equal(r2.state.champions[k].skin ?? null, null);
});
