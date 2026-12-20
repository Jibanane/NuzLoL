import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { checkAchievements, ACHIEVEMENTS } from '../src/engine/achievements.js';
import { PRESETS, DEFAULT_RULES } from '../src/engine/rules.js';

const champions = ['Ahri', 'Garen', 'Jinx', 'Lux', 'Thresh', 'Yasuo', 'Zed', 'Leona'].map((key, id) => ({ key, id, name: key }));

test('succès : première capture et équipe débloqués une seule fois', () => {
  let s = E.newRun({ champions, seed: 1 });
  assert.deepEqual(checkAchievements(s), []);
  s = E.chooseStarter(s, s.pending.starter.choices[0]).state;
  for (const k of ['Ahri', 'Garen', 'Jinx', 'Lux', 'Thresh', 'Yasuo']) if (!s.champions[k]) s = E.dev(s, 'add', { key: k }).state;
  const fresh = checkAchievements(s);
  assert.ok(fresh.includes('firstCatch'));
  assert.ok(fresh.includes('fullTeam'));
  assert.deepEqual(checkAchievements(s), []);
});

test('succès : chaque test est une fonction et les ids sont uniques', () => {
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  assert.equal(ids.size, ACHIEVEMENTS.length);
  for (const a of ACHIEVEMENTS) assert.equal(typeof a.test, 'function');
});

test('préréglage Hardcore appliqué par-dessus les règles par défaut', () => {
  let s = E.newRun({ champions, seed: 2 });
  s = E.updateRules({ ...s, rules: structuredClone(DEFAULT_RULES) }, PRESETS.hardcore.rules).state;
  assert.equal(s.rules.hardcore, true);
  assert.equal(s.rules.voidGames.penaltyKillRandom, true);
  assert.equal(s.rules.drops.base, 0.01);
});
