// Sauvegarde admin : les triches ne touchent ni la vraie run ni le vrai Pokédex.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { normalize } from '../src/engine/engine.js';

const PORT = 34917;
const url = (p) => `http://127.0.0.1:${PORT}${p}`;
const state = async () => (await fetch(url('/api/state'))).json();
const post = async (p, body = {}) => { const r = await fetch(url(p), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { ok: r.ok, ...(await r.json()) }; };

test('sauvegarde admin isolée de la vraie, Pokédex compris', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'nuzlol-'));
  const app = spawn(process.execPath, ['src/app/main.js', '--no-open', '--no-overlay'], { env: { ...process.env, PORT: String(PORT), NUZLOL_DATA: dir, NUZLOL_NO_UPDATE: '1' }, stdio: 'ignore' });
  const read = async (f) => JSON.parse(await readFile(path.join(dir, f), 'utf8'));
  try {
    for (let i = 0; ; i++) { try { await state(); break; } catch (e) { if (i > 150) throw e; await new Promise((r) => setTimeout(r, 100)); } }
    await post('/api/run/new', { trainer: 'T' });
    let s = await state();
    const starter = s.run.pending.starter.choices[0];
    await post('/api/run/starter', { key: starter });
    // triches refusées sur la vraie sauvegarde
    for (const [p, b] of [['/api/dev', { action: 'mist', op: 'fill' }], ['/api/dev/game', { win: false }], ['/api/dev/joker', {}], ['/api/dex/reset', {}]]) {
      const r = await post(p, b); assert.equal(r.ok, false, p); assert.match(r.error, /sauvegarde admin/);
    }
    const before = await read('nuzlocke-state.json');

    assert.ok((await post('/api/profile', { profile: 'admin' })).ok);
    s = await state();
    assert.equal(s.profile, 'admin'); assert.ok(s.run.champions[starter], 'la première fois, on part d\'une copie de la vraie run'); assert.ok(s.dex[starter]);
    await post('/api/dev', { action: 'mist', op: 'fill' });
    await post('/api/dev', { action: 'mist', op: 'arrive' });
    await post('/api/dev/game', { win: false, who: 'healthy' });
    s = await state();
    assert.equal(s.run.world.gauge, 2); assert.ok(Object.keys(s.dex).length >= 6);
    // annuler juste après un changement de sauvegarde ne ramène pas la run de test
    await post('/api/run/favorite', { key: starter });
    assert.ok((await post('/api/profile', { profile: 'normal' })).ok);
    assert.equal((await post('/api/undo')).ok, false);
    s = await state();
    assert.equal(s.profile, 'normal'); assert.equal(s.run.world, null);
    const after = await read('nuzlocke-state.json');
    normalize(before.run); normalize(after.run); // valeurs par défaut ajoutées à la relecture
    for (const k of ['run', 'dex', 'trophies', 'history']) assert.deepEqual(after[k], before[k], k);

    // on retrouve la run de test là où on l'avait laissée, et on peut la recopier depuis la vraie
    await post('/api/profile', { profile: 'admin' });
    assert.equal((await state()).run.world.gauge, 2);
    assert.ok((await post('/api/profile/copy')).ok);
    s = await state();
    assert.equal(s.run.world, null); assert.deepEqual(Object.keys(s.run.champions), [starter]); assert.deepEqual(s.dex, before.dex);
  } finally { app.kill('SIGKILL'); await rm(dir, { recursive: true, force: true }); }
});
