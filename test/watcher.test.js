import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Watcher, killsFromLive, rawToKey, realChampions } from '../src/lol/watcher.js';

const ids = { 103: 'Ahri', 64: 'LeeSin', 62: 'MonkeyKing', 222: 'Jinx', 412: 'Thresh', 86: 'Garen' };
const P = (name, champ, team) => ({ riotIdGameName: name, riotId: `${name}#EUW`, summonerName: name, rawChampionName: `game_character_displayname_${champ}`, team, position: name === 'Moi' ? 'MIDDLE' : '', items: [], runes: { keystone: { id: 8112, displayName: 'Électrocution' }, primaryRuneTree: { displayName: 'Domination' }, secondaryRuneTree: { displayName: 'Sorcellerie' } } });
const snap = {
  activePlayer: { riotIdGameName: 'Moi', riotId: 'Moi#EUW', summonerName: 'Moi#EUW' },
  allPlayers: [P('Moi', 'Ahri', 'ORDER'), P('Allie', 'Jinx', 'ORDER'), P('Ennemi1', 'LeeSin', 'CHAOS'), P('Ennemi2', 'MonkeyKing', 'CHAOS')],
  events: [
    { EventID: 1, EventName: 'ChampionKill', KillerName: 'Moi', VictimName: 'Ennemi1' },
    { EventID: 2, EventName: 'ChampionKill', KillerName: 'Moi', VictimName: 'Ennemi1' },
    { EventID: 3, EventName: 'ChampionKill', KillerName: 'Allie', VictimName: 'Ennemi2' },
    { EventID: 4, EventName: 'ChampionKill', KillerName: 'Moi', VictimName: 'Ennemi2' },
    { EventID: 5, EventName: 'ChampionKill', KillerName: 'Ennemi2', VictimName: 'Moi' },
  ],
};

test('clé du champion depuis rawChampionName', () => {
  assert.equal(rawToKey('game_character_displayname_MonkeyKing'), 'MonkeyKing');
});

test('kills par champion adverse en direct', () => {
  const r = killsFromLive(snap);
  assert.deepEqual(r.kills, { LeeSin: 2, MonkeyKing: 1 });
  assert.equal(r.position, 'MIDDLE');
});

test('partie terminée : résultat, build adverse, kills', async () => {
  const w = new Watcher({ idToKey: (id) => ids[id] || null });
  w.lcu = { ranked: async () => null };
  const eog = {
    gameId: 42, gameLength: 1650, queueType: 'NORMAL', summonerId: 1,
    teams: [
      { isPlayerTeam: true, isWinningTeam: true, players: [{ summonerId: 1, championId: 103, items: [3089, 3020, 0], spell1Id: 4, spell2Id: 14, stats: { CHAMPIONS_KILLED: 3 } }, { summonerId: 2, championId: 222, items: [] }] },
      { isPlayerTeam: false, isWinningTeam: false, players: [{ summonerId: 3, championId: 64, items: [6692, 3071], riotIdGameName: 'Ennemi1' }, { summonerId: 4, championId: 62, items: [3078] }] },
    ],
  };
  const g = await w.buildGame(eog, { queueId: 400, snap });
  assert.equal(g.champion, 'Ahri');
  assert.equal(g.win, true);
  assert.equal(g.queueId, 400);
  assert.deepEqual(g.kills, { LeeSin: 2, MonkeyKing: 1 });
  assert.deepEqual(g.builds.LeeSin.items.map((i) => i.id), [6692, 3071]);
  assert.equal(g.builds.LeeSin.runes.keystone, 'Électrocution');
  assert.deepEqual(g.items, [3089, 3020]);
  assert.deepEqual(g.spells, [4, 14]);
});

test('sans données live, les kills sont à saisir', async () => {
  const w = new Watcher({ idToKey: (id) => ids[id] || null });
  w.lcu = { ranked: async () => null };
  const g = await w.buildGame({ gameId: 7, gameLength: 1500, localPlayer: { championId: 86, stats: { CHAMPIONS_KILLED: 2 } }, teams: [{ isPlayerTeam: true, isWinningTeam: false, players: [] }, { isPlayerTeam: false, players: [{ championId: 412 }] }] }, {});
  assert.equal(g.kills, null);
  assert.equal(g.champion, 'Garen');
  assert.equal(g.win, false);
  assert.deepEqual(g.enemies, ['Thresh']);
});

test('Viego transformé : ses morts lui reviennent, jamais à l\'allié dont il a pris l\'apparence', () => {
  const team = (viego) => [P('Moi', 'Karthus', 'ORDER'), P('Allie', 'Kaisa', 'ORDER'), P('Ennemi1', viego, 'CHAOS'), P('Ennemi2', 'Thresh', 'CHAOS')];
  const events = [{ EventID: 1, EventName: 'ChampionKill', KillerName: 'Moi', VictimName: 'Ennemi1' }, { EventID: 2, EventName: 'ChampionKill', KillerName: 'Ennemi1', VictimName: 'Allie' }];
  const kills = (viego, teams, known) => killsFromLive({ activePlayer: snap.activePlayer, allPlayers: realChampions(team(viego), teams, known), events }).kills;
  const rosters = [['Karthus', 'Kaisa'], ['Thresh', 'Viego']];
  for (const form of ['Viego', 'Kaisa', 'Karthus']) assert.deepEqual(kills(form, rosters, new Map()), { Viego: 1 }, form);
  // sans les équipes du client : reconnu dès qu'il a été vu sous sa vraie forme, et rien n'est compté d'ici là
  const known = new Map(); assert.deepEqual(kills('Kaisa', [], known), {}); assert.deepEqual(kills('Viego', [], known), { Viego: 1 }); assert.deepEqual(kills('Kaisa', [], known), { Viego: 1 });
  // Viego joué par toi : ton champion reste Viego
  const mine = realChampions([P('Moi', 'Thresh', 'ORDER'), P('Allie', 'Kaisa', 'ORDER'), P('Ennemi1', 'Jinx', 'CHAOS'), P('Ennemi2', 'Thresh', 'CHAOS')], [['Viego', 'Kaisa'], ['Jinx', 'Thresh']], new Map());
  assert.equal(rawToKey(mine[0].rawChampionName), 'Viego'); assert.equal(rawToKey(mine[3].rawChampionName), 'Thresh');
});
