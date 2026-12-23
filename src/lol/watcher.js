// Surveille le client LoL et produit des événements :
//  'status' {connected, phase, summoner}  'pick' {champion}  'lock' {champion verrouillé, file, poste}  'game' {...partie terminée}
// Le suivi des kills se fait en direct via Live Client Data (événements ChampionKill),
// le résultat, les objets et la file via l'écran de fin de partie du client (LCU).

import { EventEmitter } from 'node:events';
import { findClient, Lcu, live } from './lcu.js';
import { runesFromStats } from './loadout.js';

const QUEUE_TYPES = { RANKED_SOLO_5x5: 420, RANKED_FLEX_SR: 440 };
const RANK_QUEUE = { 420: 'RANKED_SOLO_5x5', 440: 'RANKED_FLEX_SR' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ALIAS = { FiddleSticks: 'Fiddlesticks' }; // orthographe du jeu -> celle de Data Dragon
export function rawToKey(raw) {
  // "game_character_displayname_MonkeyKing" -> "MonkeyKing"
  const m = /displayname_(.+)$/.exec(raw || '');
  return m ? ALIAS[m[1]] || m[1] : null;
}

// Viego prend l'apparence de celui qu'il achève, et le jeu le renvoie alors sous le nom de sa victime :
// ses kills et ses morts passeraient pour ceux d'un autre, parfois d'un allié. On rend à chaque joueur son vrai champion.
// teams : champions des deux équipes d'après le client LoL ([] si inconnus), dans n'importe quel ordre. known : nom du joueur -> champion déjà reconnu, complété ici.
const playerId = (p) => p.riotId || p.riotIdGameName || p.summonerName || '';
export function realChampions(players, teams, known) {
  const raw = new Map(players.map((p) => [p, rawToKey(p.rawChampionName)]));
  const twice = (p) => players.some((x) => x !== p && raw.get(x) === raw.get(p)); // la victime est toujours dans la partie : son nom apparaît deux fois
  // quelle liste du client correspond à quel côté : celle qui a le plus de champions en commun
  const sides = [...new Set(players.map((p) => p.team))]; const common = (side, list) => players.filter((p) => p.team === side && list?.includes(raw.get(p))).length;
  const score = (lists) => sides.reduce((n, side, i) => n + common(side, lists[i]), 0);
  const swapped = [teams[1], teams[0]]; const best = sides.length === 2 && teams.length === 2 && score(teams) !== score(swapped) ? (score(teams) > score(swapped) ? teams : swapped) : [];
  return players.map((p) => {
    let key = raw.get(p);
    const mates = players.filter((x) => x.team === p.team).map((x) => raw.get(x));
    const roster = best[sides.indexOf(p.team)];
    if (roster?.length === mates.length && mates.filter((k) => !roster.includes(k)).length <= 1) {
      if (!roster.includes(key)) key = roster.find((k) => !mates.includes(k)) || null;
      known.set(playerId(p), key);
    } else if (known.has(playerId(p))) key = known.get(playerId(p));
    else if (twice(p)) key = null; // impossible de savoir lequel des deux est le vrai : ses kills attendent qu'il reprenne sa forme
    else known.set(playerId(p), key);
    return { ...p, rawChampionName: key ? `game_character_displayname_${key}` : '' };
  });
}

function rankOf(ranked, queueId) {
  const q = ranked?.queueMap?.[RANK_QUEUE[queueId]] || ranked?.queues?.find((x) => x.queueType === RANK_QUEUE[queueId]);
  if (!q) return null;
  return { tier: q.tier, division: q.division, leaguePoints: q.leaguePoints, provisional: !!q.isProvisional, wins: q.wins, losses: q.losses };
}
const sameRank = (a, b) => a && b && a.tier === b.tier && a.division === b.division && a.leaguePoints === b.leaguePoints && a.wins === b.wins && a.losses === b.losses;

// Kills par champion adverse, à partir des données live. takedowns : kills et assistances.
export function killsFromLive(snap) {
  if (!snap?.allPlayers || !snap.activePlayer) return null;
  const ap = snap.activePlayer;
  const meIds = new Set([ap.riotIdGameName, ap.summonerName, ap.riotId, ap.riotId?.split('#')[0]].filter(Boolean));
  const me = snap.allPlayers.find((p) => meIds.has(p.riotIdGameName) || meIds.has(p.summonerName) || meIds.has(p.riotId));
  const byName = new Map();
  for (const p of snap.allPlayers) for (const n of [p.riotIdGameName, p.summonerName, p.riotId]) if (n) byName.set(n, p);
  const kills = {}; const takedowns = {};
  for (const e of snap.events || []) {
    if (e.EventName !== 'ChampionKill') continue;
    const mine = meIds.has(e.KillerName);
    if (!mine && !(e.Assisters || []).some((n) => meIds.has(n))) continue;
    const v = byName.get(e.VictimName);
    if (!v || (me && v.team === me.team)) continue;
    const key = rawToKey(v.rawChampionName);
    if (!key) continue;
    takedowns[key] = (takedowns[key] || 0) + 1;
    if (mine) kills[key] = (kills[key] || 0) + 1;
  }
  return { kills, takedowns, position: me?.position || null, me };
}

export function runesFromLive(snap) {
  const out = {};
  for (const p of snap?.allPlayers || []) {
    const key = rawToKey(p.rawChampionName);
    if (key && p.runes) out[key] = {
      keystone: p.runes.keystone?.displayName, keystoneId: p.runes.keystone?.id,
      primary: p.runes.primaryRuneTree?.displayName, secondary: p.runes.secondaryRuneTree?.displayName,
      primaryId: p.runes.primaryRuneTree?.id, subId: p.runes.secondaryRuneTree?.id,
    };
  }
  return out;
}

export class Watcher extends EventEmitter {
  constructor({ idToKey = () => null, interval = 2000 } = {}) {
    super();
    this.idToKey = idToKey; // championId (nombre) -> clé ("MonkeyKing")
    this.interval = interval;
    this.lcu = null;
    this.phase = null;
    this.game = null; // partie en cours
    this.lastDone = null;
    this.lastPick = null;
    this.stopped = false;
  }

  async refreshSummoner() {
    try { const s = await this.lcu.summoner(); this.summoner = s && { name: s.gameName ? `${s.gameName}#${s.tagLine}` : s.displayName, puuid: s.puuid, level: s.summonerLevel ?? null }; } catch { /* client en démarrage */ }
  }
  // liste d'amis du client (pour choisir 1 ou 2 rivaux)
  async windowMode() {
    if (!this.lcu) return null;
    const g = await this.lcu.gameSettings().catch(() => null);
    return Number.isInteger(g?.General?.WindowMode) ? g.General.WindowMode : null;
  }
  async setBorderless() {
    if (!this.lcu) throw new Error('Client LoL introuvable : lance-le puis réessaie.');
    await this.lcu.setWindowMode(2);
    return this.windowMode();
  }
  async friendsList() {
    if (!this.lcu) return null;
    const list = await this.lcu.friends().catch(() => null);
    if (!Array.isArray(list)) return null;
    return list.filter((f) => f.puuid).map((f) => ({ puuid: f.puuid, name: f.gameName ? `${f.gameName}#${f.gameTag || ''}`.replace(/#$/, '') : f.name || 'Ami', icon: f.icon ?? null, online: !!f.availability && f.availability !== 'offline' && f.availability !== 'mobile' }))
      .sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
  }
  async friendRanks(puuids) {
    const out = {};
    if (!this.lcu) return out;
    for (const id of puuids) {
      const r = await this.lcu.rankedOf(id).catch(() => undefined);
      if (r === undefined) continue;
      out[id] = rankOf(r, 420) || rankOf(r, 440);
    }
    return out;
  }
  status() {
    return { connected: !!this.lcu, phase: this.phase, summoner: this.summoner || null, liveKills: this.game?.liveKills || null };
  }

  async start() {
    while (!this.stopped) {
      try { await this.tick(); } catch (e) {
        if (this.lcu && (e.code === 'ECONNREFUSED' || e.message === 'timeout')) { this.lcu = null; this.phase = null; this.emit('status', this.status()); }
      }
      await sleep(this.lcu ? this.interval : 5000);
    }
  }
  stop() { this.stopped = true; }

  async tick() {
    if (!this.lcu) {
      const creds = await findClient();
      if (!creds) return;
      this.lcu = new Lcu(creds); this.rankAt = 0;
      await this.refreshSummoner();
      this.emit('connected', this.lcu);
      this.emit('status', this.status());
    }
    const phase = await this.lcu.phase();
    await this.pollRank(phase);
    if (phase !== this.phase) {
      const was = this.phase; this.phase = phase;
      if (phase === 'EndOfGame' || (was === 'EndOfGame' && phase !== 'EndOfGame')) await this.refreshSummoner(); // le niveau du compte a pu monter
      this.emit('status', this.status());
    }

    if (phase === 'ChampSelect') {
      if (!this.game || this.game.stage !== 'select') this.game = { stage: 'select', rankBefore: null, events: new Map() };
      const cs = await this.lcu.champSelect().catch(() => null);
      const me = cs?.myTeam?.find((p) => p.cellId === cs.localPlayerCellId);
      const id = me?.championId || me?.championPickIntent;
      const key = id ? this.idToKey(id) : null;
      // ta ligne dans la colonne de gauche du client (0 à 4), pour poser l'overlay juste à côté
      const slot = me ? cs.myTeam.map((p) => p.cellId).sort((a, b) => a - b).indexOf(me.cellId) : null;
      if (key !== this.lastPick || slot !== this.lastSlot) { this.lastPick = key; this.lastSlot = slot; this.emit('pick', { champion: key, locked: !!me?.championId, slot }); }
      // bans et champions déjà verrouillés par les autres (pour la roue joker)
      if (cs && me) {
        this.game.selId ||= `${Date.now()}`;
        const acts = (cs.actions || []).flat().filter((x) => x.completed && x.championId);
        const toKey = (i) => (i ? this.idToKey(i) : null);
        const bans = [...acts.filter((x) => x.type === 'ban').map((x) => x.championId), ...(cs.bans?.myTeamBans || []), ...(cs.bans?.theirTeamBans || [])].map(toKey).filter(Boolean);
        const taken = acts.filter((x) => x.type === 'pick' && x.actorCellId !== cs.localPlayerCellId).map((x) => toKey(x.championId)).filter(Boolean);
        const sel = { selId: this.game.selId, position: me.assignedPosition || '', bans: [...new Set(bans)], taken: [...new Set(taken)], locked: acts.some((x) => x.type === 'pick' && x.actorCellId === cs.localPlayerCellId) };
        const sig = JSON.stringify(sel);
        if (sig !== this.lastSel) { this.lastSel = sig; this.emit('select', sel); }
        // champion verrouillé, ou échangé avec un allié ensuite : une seule annonce par champion et par sélection
        if (sel.locked && me.championId && this.game.lockedId !== me.championId) {
          this.game.queueId ??= (await this.lcu.session().catch(() => null))?.gameData?.queue?.id ?? null;
          this.game.lockedId = me.championId;
          this.emit('lock', { champion: this.idToKey(me.championId), queueId: this.game.queueId, position: sel.position });
        }
      }
      if (!this.game.ranked) this.game.ranked = await this.lcu.ranked().catch(() => null);
    } else if (phase === 'InProgress' || phase === 'GameStart' || phase === 'Reconnect') {
      if (!this.game || this.game.stage === 'done') this.game = { events: new Map() };
      this.game.stage = 'live';
      if (!this.game.queueId || !this.game.gameId) { // la file est parfois déjà connue depuis la sélection, pas le numéro de la partie
        const sess = await this.lcu.session().catch(() => null);
        this.game.queueId ||= sess?.gameData?.queue?.id ?? null;
        this.game.gameId = sess?.gameData?.gameId || null;
        this.game.teams = [sess?.gameData?.teamOne, sess?.gameData?.teamTwo].map((t) => (t || []).map((p) => (p.championId ? this.idToKey(p.championId) : null))).filter((t) => t.length && t.every(Boolean));
      }
      if (!this.game.ranked) this.game.ranked = await this.lcu.ranked().catch(() => null);
      const snap = await live.all().catch(() => null);
      if (snap) {
        for (const e of snap.events?.Events || []) this.game.events.set(e.EventID, e);
        snap.allPlayers = realChampions(snap.allPlayers || [], this.game.teams || [], this.game.known ||= new Map());
        this.game.snap = { ...snap, events: [...this.game.events.values()] };
        const k = killsFromLive(this.game.snap);
        const enemies = k?.me ? snap.allPlayers.filter((p) => p.team !== k.me.team).map((p) => rawToKey(p.rawChampionName)).filter(Boolean) : null;
        const prev = JSON.stringify([this.game.liveKills, this.game.enemies, this.game.takedowns]);
        this.game.liveKills = k?.kills || null;
        this.game.takedowns = k?.takedowns || null;
        this.game.enemies = enemies;
        if (JSON.stringify([this.game.liveKills, enemies, this.game.takedowns]) !== prev) this.emit('live', { kills: this.game.liveKills, takedowns: this.game.takedowns, enemies, champion: rawToKey(k?.me?.rawChampionName), gameId: this.game.gameId, queueId: this.game.queueId });
      }
    } else if (phase === 'PreEndOfGame' || phase === 'WaitingForStats' || phase === 'EndOfGame') {
      await this.finish();
    } else if (this.game && this.game.stage === 'select') {
      // sélection annulée (esquive)
      this.game = null;
      this.lastPick = null;
    }
  }

  // Le rang en direct, toutes les 20 s. Jamais en fin de partie : le résultat arrive d'abord, avec son propre rang.
  async pollRank(phase) {
    if (['PreEndOfGame', 'WaitingForStats', 'EndOfGame'].includes(phase) || Date.now() - (this.rankAt || 0) < 20000) return;
    this.rankAt = Date.now();
    const r = await this.lcu.ranked().catch(() => null); if (!r) return;
    const ranks = Object.fromEntries([420, 440].map((q) => [q, rankOf(r, q)]).filter(([, x]) => x && !x.provisional));
    if (Object.keys(ranks).length) this.emit('rank', ranks);
  }

  async finish() {
    const eog = await this.lcu.eog().catch(() => null);
    if (!eog || !eog.gameId || String(eog.gameId) === this.lastDone) return;
    this.lastDone = String(eog.gameId);
    const g = this.game || { events: new Map() };
    // app ouverte sur l'écran de fin : sans la file, une ARAM ou une partie perso serait comptée
    if (g.queueId == null) g.queueId = (await this.lcu.session().catch(() => null))?.gameData?.queue?.id ?? null;
    this.game = { stage: 'done', events: new Map() };
    this.lastPick = null;
    this.emit('game', await this.buildGame(eog, g));
  }

  async buildGame(eog, g) {
    const teams = eog.teams || [];
    const all = teams.flatMap((t) => t.players || []);
    const meIn = (p) => (eog.localPlayer?.puuid && p.puuid === eog.localPlayer.puuid) || (eog.summonerId && p.summonerId === eog.summonerId) || (this.summoner?.puuid && p.puuid === this.summoner.puuid);
    // Selon la version du client, le joueur local est dans localPlayer ou seulement dans teams[].players.
    const lp = { ...(all.find(meIn) || {}), ...(eog.localPlayer || {}) };
    if (lp.championId == null) lp.championId = eog.championId;
    const myTeam = teams.find((t) => t.isPlayerTeam) || teams.find((t) => t.players?.some(meIn));
    const win = myTeam ? !!myTeam.isWinningTeam : lp.stats?.WIN === 1;
    const queueId = g.queueId ?? QUEUE_TYPES[eog.queueType] ?? eog.queueId ?? null;
    const champion = this.idToKey(lp.championId) || rawToKey(g.snap?.activePlayer && killsFromLive(g.snap)?.me?.rawChampionName);
    const itemsOf = (p) => (p.items?.length ? p.items : [0, 1, 2, 3, 4, 5].map((i) => p.stats?.[`ITEM${i}`])).filter((x) => x > 0);
    const enemies = teams.filter((t) => t !== myTeam).flatMap((t) => t.players || []);
    const runes = runesFromLive(g.snap);
    const builds = {};
    for (const p of enemies) {
      const key = this.idToKey(p.championId);
      if (key) builds[key] = { items: itemsOf(p).map((id) => ({ id })), runes: runes[key] || runesFromStats(p.stats) ? { ...runes[key], ...runesFromStats(p.stats) } : null, from: p.riotIdGameName || p.summonerName || null };
    }
    const live = g.snap ? killsFromLive(g.snap) : null;
    let rankAfter = null;
    if (RANK_QUEUE[queueId]) {
      const before = rankOf(g.ranked, queueId);
      for (let i = 0; i < 12; i++) { // le classement se met à jour quelques secondes après la partie
        rankAfter = rankOf(await this.lcu.ranked().catch(() => null), queueId);
        if (rankAfter && !sameRank(before, rankAfter)) break;
        await sleep(2500);
      }
    }
    return {
      gameId: eog.gameId,
      queueId,
      champion,
      win,
      duration: eog.gameLength ?? null,
      kills: live ? live.kills : null, // null = inconnu, à saisir dans l'interface
      takedowns: live ? live.takedowns : null,
      totalKills: lp.stats?.CHAMPIONS_KILLED ?? null,
      kda: lp.stats ? { k: lp.stats.CHAMPIONS_KILLED ?? 0, d: lp.stats.NUM_DEATHS ?? 0, a: lp.stats.ASSISTS ?? 0 } : null,
      enemies: enemies.map((p) => this.idToKey(p.championId)).filter(Boolean),
      builds,
      items: itemsOf(lp),
      spells: [lp.spell1Id, lp.spell2Id].filter(Boolean),
      position: live?.position || lp.detectedTeamPosition || null,
      rankBefore: rankOf(g.ranked, queueId),
      rankAfter: rankAfter?.provisional ? null : rankAfter,
    };
  }
}
