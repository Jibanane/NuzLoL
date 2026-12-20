// App locale du NuzLoL : interface web sur http://localhost:3456, branchée sur le client LoL
// et, en option, sur un serveur de salon pour jouer à plusieurs.

import http from 'node:http';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import * as E from '../engine/engine.js';
import { DEFAULT_RULES, EVENTS, TIER_FR } from '../engine/rules.js';
import { loadData } from '../data/champions.js';
import { Watcher } from '../lol/watcher.js';
import { RoomClient } from '../sync/client.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const DEMO = args.includes('--demo');
const PORT = Number(process.env.PORT) || 3456;
const dataDir = process.env.NUZLOL_DATA || path.join(root, 'data');
const stateFile = path.join(dataDir, DEMO ? 'demo-state.json' : 'nuzlocke-state.json');

// ---------- persistance ----------
let store = { run: null, room: null, trainer: '', history: [] };
async function loadStore() {
  try { store = { ...store, ...JSON.parse(await readFile(stateFile, 'utf8')) }; } catch { /* premier lancement */ }
}
let saving = Promise.resolve();
function saveStore() {
  saving = saving.then(async () => {
    await mkdir(dataDir, { recursive: true });
    await writeFile(stateFile + '.tmp', JSON.stringify(store));
    await rename(stateFile + '.tmp', stateFile);
  }).catch((e) => console.error('Sauvegarde impossible :', e.message));
  return saving;
}

await loadStore();
const catalog = await loadData(dataDir);
const ctx = () => ({ champions: catalog.champions, names: catalog.names, excluded: room.othersChampions() });
const name = (k) => catalog.names[k] || k;

// ---------- état en direct ----------
const lol = { connected: false, phase: null, summoner: null, pick: null, pickWarning: null, liveKills: null, demo: DEMO };
let pendingGame = null; // partie dont les kills sont à saisir
const room = new RoomClient();
const uiClients = new Set();

function snapshot() {
  return {
    run: store.run,
    trainer: store.trainer,
    history: store.history.slice(-20),
    lol,
    pendingGame,
    room: store.room ? { ...room.room, me: store.room.playerId, server: store.room.server, code: store.room.code, online: room.online } : null,
    catalog: { version: catalog.version },
    defaults: DEFAULT_RULES,
    events: Object.fromEntries(Object.entries(EVENTS).map(([k, v]) => [k, v.name])),
    tiers: TIER_FR,
    xpTable: Array.from({ length: 10 }, (_, i) => E.xpToNext(i + 1)),
  };
}
let pushTimer = null;
function push() {
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    const msg = `event: state\ndata: ${JSON.stringify(snapshot())}\n\n`;
    for (const res of uiClients) res.write(msg);
  }, 50);
}
function pushFx(effects) {
  if (!effects.length) return;
  const msg = `event: fx\ndata: ${JSON.stringify(effects)}\n\n`;
  for (const res of uiClients) res.write(msg);
}

// Applique une action du moteur, sauvegarde, diffuse.
async function apply(fn) {
  const { state, effects } = fn(store.run);
  store.run = state;
  if (state.status === 'over' && !store.history.some((h) => h.createdAt === state.createdAt)) {
    store.history.push({ createdAt: state.createdAt, endedAt: Date.now(), games: state.counters.counted, wins: state.counters.wins, captures: Object.keys(state.champions).length, bestTier: state.bestTier });
  }
  await saveStore();
  pushFx(effects);
  push();
  shareEffects(effects);
  publishView();
  return effects;
}

// ---------- multijoueur ----------
function publishView() { if (store.room && store.run) room.publish(E.publicView(store.run)); }
function shareEffects(effects) {
  if (!store.room) return;
  for (const e of effects) {
    let msg = null;
    if (e.type === 'capture') msg = `capture ${name(e.key)}${e.shiny ? ' ✨ shiny' : ''} (${{ starter: 'starter', drop: 'drop', wheel: 'roue', egg: 'œuf' }[e.source] || e.source})`;
    else if (e.type === 'death') msg = `perd ${name(e.key)} (${e.reason})`;
    else if (e.type === 'evolution') msg = `fait évoluer ${name(e.key)} (stade ${e.stage})`;
    else if (e.type === 'badge') msg = `obtient le badge ${TIER_FR[e.tier] || e.tier}`;
    else if (e.type === 'event') msg = `subit l'event ${e.event.name} : ${e.event.text}`;
    else if (e.type === 'gone') msg = `voit partir ${name(e.key)}`;
    else if (e.type === 'runOver') msg = 'n\'a plus de champion : run terminée';
    if (msg) room.event({ type: e.type, msg, data: { key: e.key, link: e.link, linked: !!e.linked } });
  }
}
room.on('feed', async (item) => {
  if (!store.run || !store.room || item.player === store.room.playerId) return;
  if (item.type === 'death' && item.data && Number.isInteger(item.data.link) && !item.data.linked && store.run.rules.multiplayer.soulLink) {
    await apply((s) => E.linkedDeath(s, item.data.link, item.name, { ctx: ctx() }));
  }
});
room.on('rules', async (rules) => {
  if (rules && store.run && store.room && room.room?.host !== store.room.playerId) await apply((s) => E.updateRules(s, rules));
});
room.on('room', () => publishView());
room.on('change', push);
room.on('online', push);
room.on('fatal', (msg) => { console.log('Salon :', msg); store.room = null; room.disconnect(); saveStore(); push(); });
if (store.room) room.connect(store.room);

// ---------- connexion à LoL ----------
async function onGame(game) {
  if (!store.run || store.run.status !== 'active') return;
  // Enrichit les builds hérités avec les noms d'objets
  for (const b of Object.values(game.builds || {})) {
    b.items = (b.items || []).map((i) => ({ ...i, name: catalog.items[i.id]?.name || `Objet ${i.id}`, legendary: catalog.items[i.id] ? catalog.items[i.id].legendary : i.id >= 3000 }));
  }
  if (game.kills == null) {
    // Données live absentes (app lancée en cours de partie) : on demande les kills.
    pendingGame = game;
    push();
    return;
  }
  await processGame(game);
}
async function processGame(game) {
  try {
    await apply((s) => E.processGame(s, game, { ctx: ctx() }));
  } catch (e) {
    if (!(e instanceof E.RuleError)) throw e;
    console.log('Partie ignorée :', e.message);
  }
}

if (!DEMO) {
  const watcher = new Watcher({ idToKey: catalog.idToKey });
  watcher.on('status', (st) => { Object.assign(lol, { connected: st.connected, phase: st.phase, summoner: st.summoner }); if (!st.connected) lol.pick = lol.pickWarning = null; push(); });
  watcher.on('pick', ({ champion }) => {
    lol.pick = champion;
    lol.pickWarning = champion && store.run ? E.checkPick(store.run, champion, ctx()) : null;
    push();
  });
  watcher.on('liveKills', (k) => { lol.liveKills = k; push(); });
  watcher.on('game', (g) => { lol.liveKills = null; lol.pick = lol.pickWarning = null; onGame(g).catch((e) => console.error(e)); });
  watcher.start();
}

// ---------- serveur HTTP local ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 200000) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { reject(new E.RuleError('JSON invalide')); } });
    req.on('error', reject);
  });
}
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };

function randomGame(body) {
  const s = store.run;
  const team = E.team(s).filter((c) => !c.resting);
  const champion = body.champion || (team.length ? team[Math.floor(Math.random() * team.length)].key : catalog.champions[0].key);
  const enemies = [...catalog.champions].sort(() => Math.random() - 0.5).slice(0, 5).map((c) => c.key).filter((k) => k !== champion);
  const kills = {};
  const n = body.kills ?? Math.floor(Math.random() * 9);
  for (let i = 0; i < n; i++) { const k = enemies[Math.floor(Math.random() * enemies.length)]; kills[k] = (kills[k] || 0) + 1; }
  const itemIds = Object.entries(catalog.items).filter(([, i]) => i.legendary).map(([id]) => Number(id));
  const builds = Object.fromEntries(enemies.map((k) => [k, { items: [...itemIds].sort(() => Math.random() - 0.5).slice(0, 4).map((id) => ({ id })), runes: null, from: 'Adversaire' }]));
  return { gameId: 'demo-' + Date.now(), queueId: 420, champion, win: body.win ?? Math.random() < 0.6, duration: 1700, kills, enemies, builds, items: [], spells: [4, 14] };
}

async function route(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/state') return json(res, 200, snapshot());
  if (req.method === 'GET' && p === '/api/catalog') return json(res, 200, { version: catalog.version, champions: catalog.champions });
  if (req.method === 'GET' && p === '/api/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`event: state\ndata: ${JSON.stringify(snapshot())}\n\n`);
    uiClients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); uiClients.delete(res); });
    return;
  }
  if (req.method !== 'POST') return json(res, 404, { error: 'Introuvable' });
  const b = await readBody(req);
  const c = ctx();
  switch (p) {
    case '/api/run/new': {
      const trainer = String(b.trainer || store.trainer || lol.summoner?.name?.split('#')[0] || 'Dresseur').slice(0, 30);
      store.trainer = trainer;
      const rules = room.room?.rules && store.room && room.room.host !== store.room.playerId ? room.room.rules : b.rules;
      store.run = E.newRun({ trainer, rules, champions: catalog.champions, excluded: room.othersChampions() });
      pendingGame = null;
      await saveStore(); push(); publishView();
      if (store.room) room.event({ type: 'run', msg: 'lance une nouvelle run' });
      return json(res, 200, { ok: true });
    }
    case '/api/run/starter': await apply((s) => E.chooseStarter(s, b.key, { ctx: c })); break;
    case '/api/run/reroll': await apply((s) => E.rerollStarters(s, { champions: catalog.champions, excluded: c.excluded })); break;
    case '/api/run/wheel': await apply((s) => E.spinWheel(s, { ctx: c })); break;
    case '/api/run/move': await apply((s) => E.move(s, b.key, b.to, { ctx: c })); break;
    case '/api/run/close-pc': await apply((s) => E.closePc(s)); break;
    case '/api/run/text': await apply((s) => E.setText(s, b.key, b.field, b.value)); break;
    case '/api/run/rules': {
      await apply((s) => E.updateRules(s, b.rules));
      if (store.room && room.room?.host === store.room.playerId) await room.setRules(store.run.rules).catch(() => null);
      break;
    }
    case '/api/run/abandon': {
      if (store.run) store.history.push({ createdAt: store.run.createdAt, endedAt: Date.now(), games: store.run.counters.counted, wins: store.run.counters.wins, captures: Object.keys(store.run.champions).length, bestTier: store.run.bestTier, abandoned: true });
      store.run = null; pendingGame = null;
      await saveStore(); push();
      break;
    }
    case '/api/game/kills': {
      if (!pendingGame) throw new E.RuleError('Aucune partie en attente.');
      const kills = {};
      for (const [k, v] of Object.entries(b.kills || {})) if (catalog.names[k] && Number(v) > 0) kills[k] = Math.min(50, Math.floor(Number(v)));
      const g = { ...pendingGame, kills };
      pendingGame = null;
      await processGame(g);
      push();
      break;
    }
    case '/api/game/skip': pendingGame = null; push(); break;
    case '/api/game/manual': {
      if (!catalog.names[b.champion]) throw new E.RuleError('Champion inconnu.');
      const kills = {};
      for (const [k, v] of Object.entries(b.kills || {})) if (catalog.names[k] && Number(v) > 0) kills[k] = Math.min(50, Math.floor(Number(v)));
      await processGame({ gameId: 'manuel-' + Date.now(), queueId: Number(b.queueId) || null, champion: b.champion, win: !!b.win, duration: null, kills, builds: {}, items: [], spells: [] });
      break;
    }
    case '/api/demo/game': {
      if (!DEMO) throw new E.RuleError('Disponible seulement en mode démo.');
      await onGame(randomGame(b));
      break;
    }
    case '/api/room/create': {
      const server = String(b.server || '').trim();
      if (!/^https?:\/\//.test(server)) throw new E.RuleError('Adresse du serveur invalide (http://… ou https://…).');
      store.room = await RoomClient.create(server, store.run?.trainer || store.trainer || lol.summoner?.name?.split('#')[0] || 'Dresseur', store.run?.rules || null);
      room.connect(store.room);
      await saveStore(); push();
      break;
    }
    case '/api/room/join': {
      const server = String(b.server || '').trim();
      if (!/^https?:\/\//.test(server)) throw new E.RuleError('Adresse du serveur invalide (http://… ou https://…).');
      store.room = await RoomClient.join(server, String(b.code || ''), store.run?.trainer || store.trainer || lol.summoner?.name?.split('#')[0] || 'Dresseur');
      room.connect(store.room);
      await saveStore(); push();
      break;
    }
    case '/api/room/leave': {
      await room.leave();
      room.disconnect();
      store.room = null;
      await saveStore(); push();
      break;
    }
    default: return json(res, 404, { error: 'Introuvable' });
  }
  return json(res, 200, { ok: true });
}

const server = http.createServer(async (req, res) => {
  // Protection : l'API locale n'accepte que les pages servies par l'app elle-même.
  const host = req.headers.host || '';
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) { res.writeHead(403); return res.end(); }
  const origin = req.headers.origin;
  if (req.method === 'POST' && origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) { res.writeHead(403); return res.end(); }
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await route(req, res, url);
    const file = url.pathname === '/' ? 'index.html' : url.pathname === '/overlay' ? 'overlay.html' : url.pathname.slice(1);
    const full = path.join(root, 'public', path.normalize(file));
    if (!full.startsWith(path.join(root, 'public'))) { res.writeHead(403); return res.end(); }
    const data = await readFile(full);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch (e) {
    if (e instanceof E.RuleError) return json(res, 400, { error: e.message });
    if (e.code === 'ENOENT') { res.writeHead(404); return res.end('Introuvable'); }
    if (url.pathname.startsWith('/api/room')) return json(res, 502, { error: `Serveur de salon injoignable : ${e.message}` });
    console.error(e);
    json(res, 500, { error: 'Erreur interne' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`NuzLoL ${DEMO ? '(mode démo) ' : ''}prêt : ${url}`);
  console.log(`Overlay pour OBS : ${url}/overlay`);
  if (!args.includes('--no-open') && !process.env.NUZLOL_NO_OPEN) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open ${url}` : `xdg-open ${url}`;
    exec(cmd, () => {});
  }
});

process.on('SIGINT', async () => { await saving; process.exit(0); });
