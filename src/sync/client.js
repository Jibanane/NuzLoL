// Client du serveur de salon, utilisé par l'app locale.
import { EventEmitter } from 'node:events';
import { cleanPlayer, cleanView } from './view.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class RoomClient extends EventEmitter {
  constructor() {
    super();
    this.conf = null; // { server, code, playerId, token }
    this.room = null;
    this.online = false;
    this.ctrl = null;
  }

  async api(path, body) {
    const r = await fetch(this.conf.server.replace(/\/$/, '') + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: this.conf.playerId, token: this.conf.token, ...body }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
    return data;
  }

  static async create(server, name, rules) {
    const r = await fetch(server.replace(/\/$/, '') + '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, rules }), signal: AbortSignal.timeout(10000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
    return { server, code: d.code, playerId: d.playerId, token: d.token };
  }

  static async join(server, code, name) {
    const r = await fetch(server.replace(/\/$/, '') + `/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }), signal: AbortSignal.timeout(10000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
    return { server, code: d.code, playerId: d.playerId, token: d.token };
  }

  connect(conf) {
    this.disconnect();
    this.conf = conf;
    this.ctrl = new AbortController();
    this.loop(this.ctrl.signal);
  }

  disconnect() {
    this.ctrl?.abort();
    this.ctrl = null;
    this.room = null;
    this.setOnline(false);
  }

  setOnline(v) { if (v !== this.online) { this.online = v; this.emit('online', v); } }

  async loop(signal) {
    let delay = 1000;
    while (!signal.aborted) {
      try {
        const { server, code, playerId, token } = this.conf;
        const url = `${server.replace(/\/$/, '')}/api/rooms/${code}/stream?playerId=${encodeURIComponent(playerId)}&token=${encodeURIComponent(token)}`;
        const res = await fetch(url, { signal, headers: { Accept: 'text/event-stream' } });
        if (res.status === 403 || res.status === 404) { this.emit('fatal', res.status === 404 ? 'Salon introuvable.' : 'Accès au salon refusé.'); return; }
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        this.setOnline(true);
        delay = 1000;
        const dec = new TextDecoder();
        let buf = '';
        for await (const chunk of res.body) {
          buf += dec.decode(chunk, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            let type = 'message'; let data = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event: ')) type = line.slice(7);
              else if (line.startsWith('data: ')) data += line.slice(6);
            }
            if (data) { try { this.onEvent(type, JSON.parse(data)); } catch (e) { console.error('Salon, message ignoré :', e.message); } }
          }
        }
        throw new Error('flux fermé');
      } catch (e) {
        if (signal.aborted) return;
        this.setOnline(false);
        await sleep(delay);
        delay = Math.min(delay * 2, 30000);
      }
    }
  }

  onEvent(type, data) {
    // ce que publient les autres joueurs est vérifié : une donnée mal formée ne doit pas faire planter l'app
    if (type === 'room') { if (!data || !Array.isArray(data.players)) return; data.players = data.players.map(cleanPlayer); data.feed = Array.isArray(data.feed) ? data.feed.filter((x) => x && typeof x === 'object') : []; this.room = data; }
    else if (this.room) {
      if (type === 'player') {
        data = { ...data, name: String(data?.name ?? 'Dresseur').slice(0, 40), view: cleanView(data?.view) };
        const p = this.room.players.find((x) => x.id === data.id);
        if (p) Object.assign(p, data); else this.room.players.push({ ...data, online: false });
      } else if (type === 'presence') {
        const p = this.room.players.find((x) => x.id === data.id);
        if (p) p.online = data.online;
      } else if (type === 'feed') {
        if (!data || typeof data !== 'object') return;
        this.room.feed.push(data);
        if (this.room.feed.length > 100) this.room.feed.shift();
      } else if (type === 'rules') this.room.rules = data;
      else if (type === 'left') { this.room.players = this.room.players.filter((p) => p.id !== data.id); this.room.host = data.host; }
    }
    this.emit(type, data);
    this.emit('change');
  }

  // Champions possédés par les autres joueurs (pour les captures exclusives).
  othersChampions() {
    if (!this.room) return [];
    return this.room.players.filter((p) => p.id !== this.conf?.playerId).flatMap((p) => (p.view?.champions || []).map((c) => c.key));
  }

  publish(view) { return this.conf ? this.api(`/api/rooms/${this.conf.code}/state`, { view }).catch(() => null) : null; }
  event(event) { return this.conf ? this.api(`/api/rooms/${this.conf.code}/event`, { event }).catch(() => null) : null; }
  setRules(rules) { return this.api(`/api/rooms/${this.conf.code}/rules`, { rules }); }
  leave() { return this.conf ? this.api(`/api/rooms/${this.conf.code}/leave`, {}).catch(() => null) : null; }
}
