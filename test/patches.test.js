import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PATCHES, VERSION, announce, minor } from '../public/patches.js';
import { WORLDS } from '../src/engine/worlds-info.js';

test('versions : la même que package.json, de la plus récente à la plus ancienne', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  const num = (v) => { assert.match(v, /^\d+\.\d+\.\d+$/); const [a, b, c] = v.split('.').map(Number); return a * 1e6 + b * 1e3 + c; };
  for (let i = 1; i < PATCHES.length; i++) assert.ok(num(PATCHES[i - 1].version) > num(PATCHES[i].version));
  assert.equal(PATCHES.at(-1).version, '1.0.0');
  assert.equal(new Set(PATCHES.map((p) => minor(p.version))).size, PATCHES.length); // une correction complète l'entrée en cours
});

test('patchnote : il s\'ouvre seul pour un ajout ou une grosse mise à jour, jamais pour des bugs', () => {
  assert.equal(announce(null, '2.0.0'), 'open');
  assert.equal(announce('2.0.0', '2.0.0'), null);
  assert.equal(announce('2.0.0', '2.0.3'), 'dot');
  assert.equal(announce('2.0.3', '2.1.0'), 'open');
  assert.equal(announce('2.1.0', '3.0.0'), 'open');
  assert.equal(announce('2.1.0', '2.10.0'), 'open');
});

test('patchnote : chaque version a de quoi remplir sa fenêtre, sans dévoiler les events pas encore en jeu', () => {
  for (const p of PATCHES) {
    assert.ok(p.stars.length >= 2 && p.stars.length <= 5 && p.news.length, p.version);
    for (const s of p.stars) if (s.world) assert.ok(WORLDS[s.world] && !WORLDS[s.world].draft, s.world); else assert.ok(s.ico && s.name && s.text);
  }
});
