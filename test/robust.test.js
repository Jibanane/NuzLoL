// Solidité : sauvegarde abîmée, mise à jour interrompue, salon hostile, runs sans issue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readSave, writeSave } from '../src/app/save.js';
import { replaceFiles } from '../src/app/updater.js';
import { cleanView } from '../src/sync/view.js';
import { playerOf } from '../public/rivals.js';
import { backdropOf } from '../public/profile.js';
import { addresses, invites, parseInvite } from '../src/sync/host.js';
import { RoomClient } from '../src/sync/client.js';
import { Watcher, rawToKey } from '../src/lol/watcher.js';
import * as E from '../src/engine/engine.js';

const dir = () => mkdtempSync(path.join(tmpdir(), 'nuzlol-'));
const champions = ['Ahri', 'Garen', 'Lux', 'Jinx', 'Thresh', 'LeeSin'].map((key) => ({ key, name: key, tags: ['Mage'] }));
const ctx = { champions };
function started() { const s = E.newRun({ champions, seed: 1, rules: { events: { enabled: false } } }); return E.chooseStarter(s, s.pending.starter.choices[0], { ctx }).state; }

test('sauvegarde : premier lancement, puis aller-retour', async () => {
  const f = path.join(dir(), 'data', 's.json');
  assert.deepEqual(await readSave(f), { data: null, notice: null });
  await writeSave(f, '{"run":1}');
  assert.deepEqual(await readSave(f), { data: { run: 1 }, notice: null });
});
test('sauvegarde abîmée : la copie de secours revient et le fichier abîmé est gardé', async () => {
  const d = dir(); const f = path.join(d, 's.json');
  await writeSave(f, '{"run":1}'); await writeSave(f, '{"run":2}');
  for (const bad of ['{"run":', '', 'null', '\0\0\0']) {
    writeFileSync(f, bad);
    const r = await readSave(f);
    assert.deepEqual(r.data, { run: 1 }); assert.match(r.notice, /secours/);
    assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { run: 1 });
  }
  assert.ok(readdirSync(d).some((x) => x.includes('abimee')));
});
test('sauvegarde bloquée : une erreur, jamais une sauvegarde vide', async () => {
  const f = path.join(dir(), 's.json'); mkdirSync(f); // illisible, mais bien là
  await assert.rejects(readSave(f));
});

test('mise à jour : tous les fichiers ou aucun', async () => {
  const root = dir(); const at = (p) => path.join(root, p); const read = (p) => readFileSync(at(p), 'utf8');
  mkdirSync(at('src/app'), { recursive: true }); mkdirSync(at('data'));
  writeFileSync(at('src/app/main.js'), 'v1'); writeFileSync(at('a.js'), 'v1'); writeFileSync(at('data/run.json'), 'run');
  const file = (p, t) => ({ path: `depot/${p}`, data: Buffer.from(t) });
  mkdirSync(at('z.js/x'), { recursive: true }); // un dossier à la place d'un fichier : impossible à remplacer
  await assert.rejects(replaceFiles(root, [file('src/app/main.js', 'v2'), file('new.js', 'v2'), file('a.js', 'v2'), file('z.js', 'v2')]));
  assert.equal(read('a.js'), 'v1'); assert.equal(read('src/app/main.js'), 'v1'); assert.ok(!existsSync(at('new.js')));
  await assert.rejects(replaceFiles(root, [file('a.js', 'v2')]), /incomplète/);
  assert.equal(await replaceFiles(root, [file('src/app/main.js', 'v2'), file('new.js', 'v2'), file('a.js', 'v1'), file('data/run.json', 'x'), file('../../evil.js', 'x')]), 2);
  assert.equal(read('src/app/main.js'), 'v2'); assert.equal(read('new.js'), 'v2'); assert.equal(read('data/run.json'), 'run'); assert.ok(!existsSync(at('.maj')));
});

test('salon : une donnée mal formée ou piégée ne passe pas', () => {
  for (const v of [null, 'x', [], { champions: {} }, { champions: [null, 3, { key: '<img>' }] }, { badges: 5, counters: 'x', lastRank: [] }]) assert.doesNotThrow(() => cleanView(v));
  const v = cleanView({ achievements: '<img src=x>', champions: [{ key: 'Ahri', level: '<b>', status: 'team' }], counters: { wins: '<i>' }, badges: [{ tier: 'GOLD' }] });
  assert.equal(v.achievements, 0); assert.equal(v.champions[0].level, 1); assert.equal(v.counters.wins, 0); assert.equal(v.badges[0].tier, 'GOLD');
  const c = new RoomClient(); c.conf = { playerId: 'me' };
  c.onEvent('room', { players: [{ id: 'x', name: 'X', view: { champions: {} } }], feed: null });
  assert.deepEqual(c.othersChampions(), []);
  c.onEvent('player', { id: 'x', name: 'X', view: { champions: [{ key: 'Lux', status: 'team', level: 3 }] } });
  assert.deepEqual(c.othersChampions(), ['Lux']);
});
test('rivaux : un ami est reconnu dans le salon par son compte, sinon par son nom', () => {
  const p = (id, name, puuid) => ({ id, name, view: { puuid, champions: [] } });
  const f = { puuid: 'aaa-1', name: 'Mira#EUW' };
  const of = (...players) => playerOf(f, { me: 'me', players })?.id ?? null;
  assert.equal(of(p('x', 'Autre', 'aaa-1'), p('y', 'Mira', null)), 'x');
  assert.equal(of(p('y', 'mira', null)), 'y');
  assert.equal(of(p('y', 'Mira', 'bbb-2')), null); // même nom, autre compte
  assert.equal(of(p('y', 'Mira', null), p('z', 'Mira', null)), null); // impossible de trancher
  assert.equal(of(p('me', 'Mira', 'aaa-1')), null);
  assert.equal(playerOf(f, null), null);
});
test('rivaux : skins, compte et numéro de run passent le salon, pas les valeurs piégées', () => {
  const s = started(); const c = Object.values(s.champions)[0]; c.skin = 7; c.skins = [7, 12];
  const v = cleanView({ ...JSON.parse(JSON.stringify(E.publicView(s))), puuid: 'aaa-1', runNo: 3 });
  assert.equal(v.champions[0].skin, 7); assert.deepEqual(v.champions[0].skins, [7, 12]); assert.equal(v.puuid, 'aaa-1'); assert.equal(v.runNo, 3);
  const bad = cleanView({ puuid: '"><img>', runNo: '<b>', champions: [{ key: 'Ahri', skin: '<b>', skins: ['x', -1, 2] }] });
  assert.equal(bad.puuid, null); assert.equal(bad.runNo, null); assert.equal(bad.champions[0].skin, null); assert.deepEqual(bad.champions[0].skins, [2]);
});
test('salon : la vue publiée par le moteur passe entière', () => {
  const v = JSON.parse(JSON.stringify(E.publicView(started())));
  const c = cleanView(v);
  assert.equal(c.champions.length, 1);
  for (const k of ['key', 'status', 'level', 'link', 'shiny', 'source']) assert.equal(c.champions[0][k], v.champions[0][k]);
  assert.equal(c.status, v.status); assert.deepEqual(c.counters.counted, v.counters.counted);
});

test('équipe vide : le PC ne se ferme pas, et une run enregistrée ainsi retrouve une issue', () => {
  let s = started(); const k = Object.keys(s.champions)[0];
  s.champions[k].status = 'pc'; s.pcOpen = true;
  assert.throws(() => E.closePc(s), /vide/);
  s.pcOpen = false;
  assert.equal(E.normalize(structuredClone(s)).pcOpen, true);
  s = E.processGame(s, { gameId: 1, queueId: 400, champion: k, win: true, duration: 1800, kills: {} }, { ctx }).state;
  assert.equal(s.pcOpen, true);
});
test('Swiftplay : ajoutée une seule fois aux runs déjà commencées', () => {
  const s = started(); delete s.swiftplay; s.rules.queues.allowed = [400, 420, 440, 490];
  assert.ok(E.normalize(s).rules.queues.allowed.includes(480));
  s.rules.queues.allowed = [420, 490]; // retirée exprès ensuite
  assert.deepEqual(E.normalize(s).rules.queues.allowed, [420, 490]);
});

test('client LoL : Fiddlesticks, et la file demandée quand l\'app s\'ouvre sur l\'écran de fin', async () => {
  assert.equal(rawToKey('game_character_displayname_FiddleSticks'), 'Fiddlesticks');
  const w = new Watcher({ idToKey: () => 'Ahri' });
  w.lcu = { eog: async () => ({ gameId: 7, teams: [], localPlayer: { championId: 1 } }), session: async () => ({ gameData: { queue: { id: 450 } } }) };
  const g = await new Promise((r) => { w.on('game', r); w.finish(); });
  assert.equal(g.queueId, 450);
});

test('salon : une invitation se relit telle qu\'elle a été copiée', () => {
  const nets = { 'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.20', internal: false }], Tailscale: [{ family: 'IPv4', address: '100.101.2.3', internal: false }], 'vEthernet (WSL)': [{ family: 'IPv4', address: '172.20.0.1', internal: false }], lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }] };
  assert.deepEqual(addresses(nets).map((a) => a.net), ['Tailscale', 'Même Wi-Fi']);
  const [vpn, wifi] = invites({ code: 'ABC234', hosted: true }, nets);
  assert.deepEqual(parseInvite(vpn.text), { code: 'ABC234', server: 'http://100.101.2.3:8787' });
  assert.deepEqual(parseInvite(` ${wifi.text} `), { code: 'ABC234', server: 'http://192.168.1.20:8787' });
  for (const server of ['https://nuzlol.example.fr', 'http://10.0.0.4:9000']) assert.deepEqual(parseInvite(invites({ code: 'ABC234', server })[0].text), { code: 'ABC234', server });
  assert.equal(parseInvite('abc234@192.168.1.20').server, 'http://192.168.1.20:8787');
  for (const bad of ['', 'ABC234', '@x', 'ABC234@file:///etc/passwd', null]) assert.equal(parseInvite(bad), null, String(bad));
});
test('profil : fond choisi parmi ses skins, sinon le favori, et il passe le salon', () => {
  let s = started(); const k = Object.keys(s.champions)[0]; s.champions[k].skins = [7];
  assert.throws(() => E.setBackdrop(s, k, 9), /non obtenu/); assert.throws(() => E.setBackdrop(s, 'Personne', 0), /inconnu/);
  s = E.setBackdrop(s, k, 7).state;
  const v = cleanView(JSON.parse(JSON.stringify(E.publicView(s))));
  assert.deepEqual(backdropOf(v, () => 0), { key: k, num: 7 }); assert.equal(v.trainerLevel, E.trainerLevel(s));
  assert.equal(E.setBackdrop(s, null).state.backdrop, null);
  assert.deepEqual(backdropOf({ favorite: 'Lux', champions: [{ key: 'Ahri', level: 9, status: 'team' }, { key: 'Lux', level: 2, status: 'pc' }] }, () => 3), { key: 'Lux', num: 3 });
  assert.equal(cleanView({ backdrop: { key: '<img>', num: 1 } }).backdrop, null);
  assert.equal(backdropOf({ backdrop: { key: 'Zed', num: 1 }, champions: [] }, () => 0), null); // champion échangé depuis
});
