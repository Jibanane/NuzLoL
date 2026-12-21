import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { fitsRole } from '../src/data/roles.js';

const champions = ['Ahri', 'Garen', 'Jinx', 'Thresh', 'LeeSin', 'Lux', 'Darius', 'Ashe'].map((key) => ({ key, name: key, tags: [] }));
const ctx = { champions, names: Object.fromEntries(champions.map((c) => [c.key, c.name])) };
function run() {
  let s = E.newRun({ trainer: 'T', champions, seed: 1 });
  s = E.chooseStarter(s, s.pending.starter.choices[0], { ctx }).state;
  return s;
}

test('roue joker : le champion tiré est jouable, ne meurt pas et ne rejoint pas l\'équipe', () => {
  let s = run();
  const starter = Object.keys(s.champions)[0];
  const pool = champions.map((c) => c.key).filter((k) => k !== starter);
  const r = E.spinJoker(s, { pool, position: 'middle', selId: 'x', ctx });
  s = r.state;
  const key = s.joker.key;
  assert.ok(r.effects[0].candidates.includes(key));
  assert.equal(E.checkPick(s, key, ctx), null);
  const out = E.processGame(s, { gameId: 1, queueId: 420, champion: key, win: false, duration: 1800, kills: {} }, { ctx }).state;
  assert.equal(out.joker, null);
  assert.equal(out.champions[key], undefined);
  assert.equal(out.champions[starter].status, 'team');
  assert.equal(out.counters.counted, 1);
});

test('postes : un ADC ne sort pas au top', () => {
  assert.equal(fitsRole({ key: 'Jinx' }, 'bottom'), true);
  assert.equal(fitsRole({ key: 'Jinx' }, 'top'), false);
  assert.equal(fitsRole({ key: 'Nouveau', tags: ['Marksman'] }, 'bottom'), true);
});
