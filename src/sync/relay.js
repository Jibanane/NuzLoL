// Serveur de salon multijoueur (sans dépendance). Un joueur l'héberge, ou on le déploie
// sur n'importe quel hébergeur Node. Chaque app locale y publie l'état public de sa run
// et ses événements (captures, morts…), et reçoit ceux des autres en temps réel (SSE).
//
//   node src/sync/relay.js            (PORT=8787 par défaut)

import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { cleanView } from './view.js';

const MAX_BODY = 256 * 1024;
const MAX_PLAYERS = 10;
const ROOM_TTL = 30 * 24 * 3600 * 1000;

export function createRelay({ file = null } = {}) {
  const rooms = new Map();
  const streams = new Map(); // code -> Set(res)

  if (file) {
    try { for (const r of JSON.parse(readFileSync(file, 'utf8'))) rooms.set(r.code, r); } catch { /* vide */ }
  }
  let saveTimer = null;
  const save = () => {
    if (!file || saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file + '.tmp', JSON.stringify([...rooms.values()])); renameSync(file + '.tmp', file); } catch (e) { console.error('Sauvegarde impossible :', e.message); }
    }, 1000);
  };

  const id = (n) => randomBytes(n).toString('hex');
  const newCode = () => { let c; do { c = Array.from(randomBytes(6), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''); } while (rooms.has(c)); return c; };
  const safeEq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const clean = (s, n = 40) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);

  function publicRoom(r) {
    return { code: r.code, name: r.name, host: r.host, rules: r.rules, players: Object.values(r.players).map(({ token, ...p }) => p), feed: r.feed.slice(-100) };
  }
  function broadcast(code, type, data) {
    const set = streams.get(code);
    if (!set) return;
    const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of set) res.write(msg);
  }
  function auth(r, body) {
    const p = r?.players[body.playerId];
    return p && safeEq(p.token, body.token) ? p : null;
  }
  function pushFeed(r, item) {
    r.feed.push(item);
    if (r.feed.length > 300) r.feed.splice(0, r.feed.length - 300);
    broadcast(r.code, 'feed', item);
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Trop gros'), { status: 413 })); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('JSON invalide'), { status: 400 })); } });
      req.on('error', reject);
    });
  }
  const send = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(data));
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const parts = url.pathname.split('/').filter(Boolean); // api rooms CODE action
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' });
      return res.end();
    }
    if (url.pathname === '/' || url.pathname === '/health') return send(res, 200, { ok: true, service: 'nuzlol-relay', rooms: rooms.size });
    if (parts[0] !== 'api' || parts[1] !== 'rooms') return send(res, 404, { error: 'Introuvable' });

    // Créer un salon
    if (req.method === 'POST' && parts.length === 2) {
      const body = await readBody(req);
      const code = newCode();
      const playerId = id(8); const token = id(24);
      const r = { code, name: clean(body.roomName, 60) || `Salon de ${clean(body.name) || 'Dresseur'}`, host: playerId, rules: body.rules || null, players: {}, feed: [], touched: Date.now() };
      r.players[playerId] = { id: playerId, token, name: clean(body.name) || 'Dresseur', view: null, joinedAt: Date.now(), online: false };
      rooms.set(code, r); save();
      return send(res, 201, { code, playerId, token, room: publicRoom(r) });
    }
    const code = clean(parts[2], 12).toUpperCase();
    const r = rooms.get(code);
    if (!r) return send(res, 404, { error: 'Salon introuvable. Vérifie le code.' });
    r.touched = Date.now();
    const action = parts[3];

    if (req.method === 'GET' && action === 'stream') {
      const p = auth(r, { playerId: url.searchParams.get('playerId'), token: url.searchParams.get('token') });
      if (!p) return send(res, 403, { error: 'Accès refusé' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*', 'X-Accel-Buffering': 'no' });
      res.playerId = p.id;
      res.write(`event: room\ndata: ${JSON.stringify(publicRoom(r))}\n\n`);
      if (!streams.has(code)) streams.set(code, new Set());
      streams.get(code).add(res);
      p.online = true; broadcast(code, 'presence', { id: p.id, online: true });
      const ping = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => {
        clearInterval(ping); streams.get(code)?.delete(res);
        const open = [...(streams.get(code) || [])];
        if (open.some((x) => x.playerId === p.id)) return; // il s'est déjà reconnecté
        const still = open.length > 0;
        p.online = false; broadcast(code, 'presence', { id: p.id, online: false, anyone: still });
      });
      return;
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
    const body = await readBody(req);

    if (action === 'join') {
      if (Object.keys(r.players).length >= MAX_PLAYERS) return send(res, 409, { error: 'Salon complet.' });
      const playerId = id(8); const token = id(24);
      const name = clean(body.name) || 'Dresseur';
      r.players[playerId] = { id: playerId, token, name, view: null, joinedAt: Date.now(), online: false };
      save();
      broadcast(code, 'player', { id: playerId, name, view: null });
      pushFeed(r, { t: Date.now(), player: playerId, name, type: 'join', msg: `${name} rejoint le salon.` });
      return send(res, 201, { code, playerId, token, room: publicRoom(r) });
    }
    const p = auth(r, body);
    if (!p) return send(res, 403, { error: 'Accès refusé' });

    if (action === 'state') {
      p.view = cleanView(body.view);
      if (p.view?.trainer) p.name = clean(p.view.trainer);
      save();
      broadcast(code, 'player', { id: p.id, name: p.name, view: p.view });
      return send(res, 200, { ok: true });
    }
    if (action === 'event') {
      const e = body.event || {};
      const item = { t: Date.now(), player: p.id, name: p.name, type: clean(e.type, 20), msg: clean(e.msg, 300), data: e.data ?? null };
      // Captures exclusives : signale un doublon si un autre joueur possède déjà ce champion.
      if (item.type === 'capture' && e.data?.key) {
        const other = Object.values(r.players).find((x) => x.id !== p.id && x.view?.champions?.some((c) => c.key === e.data.key));
        if (other) item.conflict = other.name;
      }
      pushFeed(r, item);
      save();
      return send(res, 200, { ok: true, conflict: item.conflict || null });
    }
    if (action === 'rules') {
      if (p.id !== r.host) return send(res, 403, { error: 'Seul l\'hôte peut changer les règles.' });
      r.rules = body.rules || null; save();
      broadcast(code, 'rules', r.rules);
      pushFeed(r, { t: Date.now(), player: p.id, name: p.name, type: 'rules', msg: `${p.name} a modifié les règles du salon.` });
      return send(res, 200, { ok: true });
    }
    if (action === 'leave') {
      delete r.players[p.id];
      if (r.host === p.id) r.host = Object.keys(r.players)[0] || null;
      if (!r.host) rooms.delete(code);
      save();
      broadcast(code, 'left', { id: p.id, host: r.host });
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Action inconnue' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => send(res, e.status || 500, { error: e.status ? e.message : 'Erreur serveur' }));
  });
  const gc = setInterval(() => {
    const now = Date.now();
    for (const [c, r] of rooms) if (now - r.touched > ROOM_TTL) rooms.delete(c);
  }, 3600 * 1000);
  gc.unref();
  server.on('close', () => clearInterval(gc));
  return server;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('relay.js')) {
  const port = Number(process.env.PORT) || 8787;
  const host = process.env.HOST || '0.0.0.0';
  createRelay({ file: process.env.RELAY_FILE || path.join(process.cwd(), 'data', 'rooms.json') }).listen(port, host, () => {
    console.log(`Serveur de salon NuzLoL prêt sur le port ${port}.`);
    console.log('Donne son adresse (ex. http://ton-ip:' + port + ') à tes amis : ils la collent dans l\'onglet Multijoueur.');
  });
}
