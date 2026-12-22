// Rythme de la roulette : premières parties garanties, puis une roue toutes les N victoires.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, chooseStarter, processGame, spinWheel, normalize, updateRules, useItem, dev, hasFallen } from '../src/engine/engine.js';
import { DEFAULT_RULES, PRESETS } from '../src/engine/rules.js';

const champions = Array.from({ length: 40 }, (_, i) => ({ key: `C${i}`, name: `C${i}`, tags: ['Mage'] }));
const ctx = { champions };
const quiet = { events: { enabled: false }, world: { enabled: false }, arenas: { enabled: false }, rival: { enabled: false }, seasons: { enabled: false }, drops: { enabled: false }, obedience: { enabled: false }, neglect: { enabled: false } };
function started(rules = {}) { const s = newRun({ champions, seed: 3, rules: { ...quiet, ...rules } }); return chooseStarter(s, s.pending.starter.choices[0], { ctx }).state; }
let id = 0;
const play = (s, win, o = {}) => processGame(s, { gameId: `g${++id}`, queueId: 400, duration: 1800, champion: Object.values(s.champions).find((c) => c.status === 'team').key, win, kills: {}, ...o }, { ctx });

test('première partie perdue avec un seul champion : la roue tourne, puis il meurt, et la run continue', () => {
  const s = started(); const me = Object.keys(s.champions)[0];
  const lost = play(s, false);
  assert.equal(lost.state.status, 'active');
  assert.equal(lost.state.pending.wheels.length, 1);
  assert.ok(hasFallen(lost.state));
  assert.ok(!lost.effects.some((e) => ['death', 'runOver'].includes(e.type)));
  assert.ok(!lost.state.log.some((l) => l.type === 'death'));
  const { state, effects } = spinWheel(lost.state, { ctx });
  assert.deepEqual(effects.map((e) => e.type), ['wheelSpun', 'capture', 'death']);
  assert.equal(state.status, 'active');
  assert.equal(state.champions[me].status, 'dead');
  assert.equal(state.champions[effects[0].result].status, 'team');
  assert.equal(state.log.at(-1).type, 'death');
});

test('cinq défaites d\'affilée au début ne finissent pas la run, la sixième si', () => {
  let s = started();
  for (let i = 0; i < 5; i++) { s = spinWheel(play(s, false).state, { ctx }).state; assert.equal(s.status, 'active'); }
  const end = play(s, false);
  assert.equal(end.state.pending.wheels.length, 0);
  assert.equal(end.state.status, 'over');
  assert.ok(end.effects.some((e) => e.type === 'death') && end.effects.some((e) => e.type === 'runOver'));
});

test('la roue ne donne finalement personne : la run se termine bien', () => {
  const s = play(started(), false).state;
  const r = spinWheel(s, { ctx: { ...ctx, excluded: champions.map((c) => c.key) } });
  assert.deepEqual(r.effects.map((e) => e.type), ['wheelEmpty', 'death', 'runOver']);
  assert.equal(r.state.status, 'over');
});

test('une run enregistrée entre la défaite et la roue n\'est pas finie au redémarrage', () => {
  const s = normalize(structuredClone(play(started(), false).state));
  assert.equal(s.status, 'active');
  assert.equal(spinWheel(s, { ctx }).state.status, 'active');
});

test('champion ramené avant que la roue tourne : pas de mort annoncée', () => {
  let s = play(started(), false).state; const me = Object.keys(s.champions)[0];
  s = dev(s, 'give', { item: 'lambMask' }, { ctx }).state;
  s = useItem(s, 'lambMask', { key: me, ctx }).state;
  const r = spinWheel(s, { ctx });
  assert.ok(!r.effects.some((e) => e.type === 'death'));
  assert.notEqual(r.state.champions[me].status, 'dead');
});

test('ensuite, une roulette toutes les 2 victoires, classée comprise', () => {
  let s = started({ capture: { placementGames: 0 } });
  const ranked = { queueId: 420, rankAfter: { tier: 'GOLD', division: 'IV', leaguePoints: 20 } };
  s = play(s, true, ranked).state; assert.equal(s.pending.wheels.length, 0);
  s = play(s, true).state; assert.equal(s.pending.wheels.length, 1);
  s = play(s, true, ranked).state; assert.equal(s.pending.wheels.length, 1);
  s = play(s, true, ranked).state; assert.equal(s.pending.wheels.length, 2);
});

test('réglage : un nombre plus petit que les victoires déjà faites donne la roue à la victoire suivante', () => {
  let s = started({ capture: { placementGames: 0, winsStep: 4 } });
  for (let i = 0; i < 3; i++) s = play(s, true).state;
  s = updateRules(s, { capture: { winsStep: 2 } }).state;
  assert.equal(play(s, true).state.pending.wheels.length, 1);
  assert.equal(updateRules(s, { capture: { winsStep: 0 } }).state.rules.capture.winsStep, 1);
});

test('runs déjà commencées : nouveau rythme, sauf règles personnalisées', () => {
  const old = (capture) => { const s = started({ capture: { ...PRESETS.splinter.rules.capture, ...capture } }); delete s.wheelPace; return normalize(s).rules.capture; };
  const d = DEFAULT_RULES.capture;
  assert.deepEqual(old({}), d);
  assert.equal(old({ winsStep: 5 }).winsStep, 5);
  const splinter = started({ capture: PRESETS.splinter.rules.capture }); // choisi en 2.5 : on n'y touche pas
  assert.equal(normalize(splinter).rules.capture.winsStep, 3);
});

test('règle « seulement en cas de victoire » : une défaite ne donne pas de roue', () => {
  const r = play(started({ capture: { lostOnDefeat: true } }), false);
  assert.equal(r.state.status, 'over');
});
