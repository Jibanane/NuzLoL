import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/engine.js';
import { Watcher } from '../src/lol/watcher.js';
import { completeRunes, findBuild, hasBuild, importItemSets, importRunes, itemSets, riotItems, runesFromStats } from '../src/lol/loadout.js';

const STAT = [{ type: 'kStatMod', perks: [5008, 5005, 5007] }, { type: 'kStatMod', perks: [5008, 5010, 5001] }, { type: 'kStatMod', perks: [5011, 5013, 5001] }];
const tree = (id, name, base) => ({ id, name, defaultSubStyle: id === 8000 ? 8200 : 8000, slots: [{ type: 'kKeyStone', perks: [base, base + 1] }, ...[10, 20, 30].map((n) => ({ type: 'kMixedRegularSplashable', perks: [base + n, base + n + 1, base + n + 2] })), ...STAT] });
const STYLES = [tree(8000, 'Précision', 9000), tree(8200, 'Sorcellerie', 9200), tree(8100, 'Domination', 9100)];
const RECO = { primaryPerkStyleId: 8100, secondaryPerkStyleId: 8200, keystone: { id: 9101 }, perks: [9101, 9111, 9122, 9130, 9211, 9222, 5005, 5010, 5013].map((id) => ({ id })) };

test('runes : page complète gardée telle quelle', () => {
  const st = { PERK_PRIMARY_STYLE: 8100, PERK_SUB_STYLE: 8000, PERK0: 9100, PERK1: 9112, PERK2: 9120, PERK3: 9131, PERK4: 9021, PERK5: 9012 };
  const p = completeRunes(runesFromStats(st), STYLES, [RECO]);
  assert.deepEqual(p, { primaryStyleId: 8100, subStyleId: 8000, selectedPerkIds: [9100, 9112, 9120, 9131, 9012, 9021, 5005, 5010, 5013] });
});

test('runes : adversaire vu en partie, seulement la rune clé et les arbres', () => {
  const p = completeRunes({ keystone: 'x', keystoneId: 9101, primary: 'Domination', secondary: 'Précision' }, STYLES, [RECO]);
  assert.equal(p.subStyleId, 8000); assert.equal(p.selectedPerkIds.length, 9);
  assert.deepEqual(p.selectedPerkIds.slice(0, 4), [9101, 9111, 9122, 9130]); // complétée par Riot
  assert.deepEqual(p.selectedPerkIds.slice(4, 6), [9010, 9020]); // deux lignes différentes
  // sans conseil de Riot, ou avec une rune retirée du jeu : toujours valide
  const q = completeRunes({ keystoneId: 1, primaryId: 8000, subId: 8000, perks: [1, 2, 3] }, STYLES, []);
  assert.deepEqual(q.selectedPerkIds, [9000, 9010, 9020, 9030, 9210, 9220, 5008, 5008, 5011]); assert.equal(q.subStyleId, 8200);
  assert.equal(completeRunes({ keystone: 'Inconnue' }, STYLES, []), null);
});

function fakeLcu(routes) {
  const sent = [];
  return { sent, get: async (p) => { const r = routes[p]; if (r === undefined) throw new Error(`404 ${p}`); return structuredClone(r); }, send: async (method, p, body) => { sent.push([method, p, body]); return {}; }, summoner: async () => ({ summonerId: 77 }) };
}
const perksApi = (pages, can = true) => ({ '/lol-perks/v1/styles': STYLES, '/lol-perks/v1/pages': pages, '/lol-perks/v1/inventory': { canAddCustomPage: can } });

test('runes : seule la page NuzLoL est remplacée', async () => {
  const runes = { keystoneId: 9101, primaryId: 8100, subId: 8000 };
  const lcu = fakeLcu(perksApi([{ id: 1, name: 'Ma page' }, { id: 2, name: 'NuzLoL Ahri' }], false));
  await importRunes(lcu, { championId: 64, name: 'Lee Sin', runes });
  assert.deepEqual(lcu.sent.map(([m, p]) => `${m} ${p}`), ['DELETE /lol-perks/v1/pages/2', 'POST /lol-perks/v1/pages']);
  assert.equal(lcu.sent[1][2].name, 'NuzLoL Lee Sin'); assert.equal(lcu.sent[1][2].current, true);
  const full = fakeLcu(perksApi([{ id: 1, name: 'Ma page' }], false));
  await assert.rejects(importRunes(full, { championId: 64, name: 'Lee Sin', runes }), /pages de runes sont prises/);
  assert.equal(full.sent.length, 0);
});

test('boutique : les ensembles du joueur restent, et rien n\'est écrit si la liste est illisible', async () => {
  const build = { items: [{ id: 1001, legendary: false }, { id: 3020, legendary: false }, { id: 3089, legendary: true }, { id: 3157, legendary: true }] };
  const sets = itemSets([{ championId: 103, name: 'Ahri', build, forced: 1, bonusXp: 40 }, { championId: 1, name: 'Vide', build: { items: [] } }], { 3020: { boots: true } });
  assert.equal(sets.length, 1); assert.deepEqual(sets[0].blocks.map((b) => b.items.map((i) => i.id)), [['3089'], ['3020', '3157']]);
  const url = '/lol-item-sets/v1/item-sets/77/sets';
  const lcu = fakeLcu({ [url]: { accountId: 5, timestamp: 1, itemSets: [{ uid: 'perso' }, { uid: 'nuzlol-9' }] } });
  await importItemSets(lcu, sets);
  assert.deepEqual(lcu.sent[0][2].itemSets.map((s) => s.uid), ['nuzlol-103', 'perso']); assert.equal(lcu.sent[0][2].accountId, 5);
  const bad = fakeLcu({ [url]: {} }); await assert.rejects(importItemSets(bad, sets)); assert.equal(bad.sent.length, 0);
});

const champions = [{ id: 103, key: 'Ahri', name: 'Ahri', tags: ['Mage', 'Assassin'] }, { id: 222, key: 'Jinx', name: 'Jinx', tags: ['Marksman'] }, { id: 51, key: 'Caitlyn', name: 'Caitlyn', tags: ['Marksman'] }];
const P = (id, championId, win, items) => ({ participantId: id, championId, stats: { win, ...Object.fromEntries(items.map((x, i) => [`item${i}`, x])), perkPrimaryStyle: 8000, perkSubStyle: 8200, perk0: 9000, perk1: 9010 } });
const history = { '/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=39': { games: { games: [{ gameId: 1, mapId: 11, gameDuration: 1800 }, { gameId: 2, mapId: 12, gameDuration: 1800 }] } }, '/lol-match-history/v1/games/1': { participantIdentities: [{ participantId: 1, player: { gameName: 'Nova' } }], participants: [P(1, 103, true, [3089, 3157, 3020]), P(2, 51, false, [3031, 3094])] } };

test('Capsule Technique : un joueur croisé, sinon Riot, sinon un champion du même genre', async () => {
  const bin = { a: { __type: 'ItemRecommendationOverrideSet', mOverrides: [{ mOverrideContexts: [{ mMapID: 11, mModeNameStringId: 'CLASSIC' }], mRecItemRanges: [{ items: ['Items/6655', 'Items/3003'] }, { items: ['Items/3020'] }, { items: ['Items/6655', 'Items/4645'] }] }] } };
  assert.deepEqual(riotItems(bin), [6655, 3020, 4645]); assert.deepEqual(riotItems({}), []);
  const lcu = fakeLcu(history); const none = async () => null;
  const a = await findBuild(lcu, champions[0], { champions, bin: none });
  assert.equal(a.from, 'Nova'); assert.deepEqual(a.items.map((i) => i.id), [3089, 3157, 3020]); assert.equal(a.runes.keystoneId, 9000);
  assert.equal((await findBuild(lcu, champions[1], { champions, bin: async () => bin })).from, 'Riot');
  assert.equal((await findBuild(lcu, champions[1], { champions, bin: none })).from, 'Caitlyn');
  assert.equal(await findBuild(null, champions[1], { champions, bin: none }), null);
});

test('Capsule Technique : seulement un champion vivant et sans build', () => {
  const list = champions; const ctx = { champions: list, names: {} };
  let s = E.newRun({ trainer: 'T', champions: list, seed: 3 }); s = E.chooseStarter(s, s.pending.starter.choices[0], { ctx }).state;
  const key = Object.keys(s.champions)[0]; s.bag.buildDisc = 2; const build = { items: [{ id: 3089 }], runes: null, from: 'Nova' };
  assert.equal(hasBuild(s.champions[key]), false);
  assert.throws(() => E.useItem(s, 'buildDisc', { key, ctx }), /Aucun build/);
  const r = E.useItem(s, 'buildDisc', { key, build, ctx }); assert.equal(r.state.bag.buildDisc, 1); assert.equal(hasBuild(r.state.champions[key]), true);
  assert.throws(() => E.useItem(r.state, 'buildDisc', { key, build, ctx }), /déjà un build/);
  // run commencée avant l'objet : reçu une seule fois si le palier est passé
  const old = structuredClone(s); delete old.discStep; old.bag.buildDisc = 0; old.trainerClaimed = [10];
  assert.equal(E.normalize(E.normalize(old)).bag.buildDisc, 1);
});

test('sélection : le verrouillage est annoncé une fois, et encore après un échange', async () => {
  const w = new Watcher({ idToKey: (id) => ({ 103: 'Ahri', 222: 'Jinx' })[id] || null }); w.refreshSummoner = async () => {};
  let champ = 103; let done = false; const locks = [];
  w.lcu = { phase: async () => 'ChampSelect', ranked: async () => null, session: async () => ({ gameData: { queue: { id: 420 } } }), champSelect: async () => ({ localPlayerCellId: 0, myTeam: [{ cellId: 0, championId: champ, assignedPosition: 'middle' }], actions: [[{ type: 'pick', actorCellId: 0, championId: 103, completed: done }]] }) };
  w.on('lock', (l) => locks.push(l));
  await w.tick(); assert.equal(locks.length, 0);
  done = true; await w.tick(); await w.tick(); champ = 222; await w.tick();
  assert.deepEqual(locks, [{ champion: 'Ahri', queueId: 420, position: 'middle' }, { champion: 'Jinx', queueId: 420, position: 'middle' }]);
});
