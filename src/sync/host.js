// Salon hébergé par NuzLoL lui-même, et invitations : un seul texte à copier, « CODE@adresse ».
import os from 'node:os';
import { createRelay } from './relay.js';

export const ROOM_PORT = Number(process.env.NUZLOL_ROOM_PORT) || 8787;
const local = `http://127.0.0.1:${ROOM_PORT}`;
let relay = null;

// Démarre le serveur de salon dans l'app. S'il tourne déjà (Lancer_Serveur.bat), on s'en sert.
export async function hostRoom(file) {
  if (relay) return local;
  const server = createRelay({ file });
  try {
    await new Promise((ok, ko) => { server.once('error', ko); server.listen(ROOM_PORT, '0.0.0.0', ok); });
    server.on('error', (e) => console.error('Salon :', e.message));
    relay = server;
  } catch (e) {
    server.close();
    if (e.code !== 'EADDRINUSE') throw e;
    const other = await fetch(`${local}/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => null);
    if (other?.service !== 'nuzlol-relay') throw new Error(`le port ${ROOM_PORT} est déjà pris par un autre programme`);
  }
  return local;
}

// Adresses de ce PC que les amis peuvent joindre, avec le nom du réseau commun.
const VIRTUAL = /vethernet|wsl|virtualbox|vmware|docker|hyper-v|loopback/i;
export function addresses(nets = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(nets)) for (const a of list || []) {
    if (a.internal || (a.family !== 'IPv4' && a.family !== 4) || VIRTUAL.test(name) || a.address.startsWith('169.254.')) continue;
    const [x, y] = a.address.split('.').map(Number);
    const vpn = x === 100 && y >= 64 && y < 128 ? 'Tailscale' : x === 25 ? 'Hamachi' : x === 26 ? 'Radmin VPN' : null;
    out.push({ ip: a.address, net: vpn || 'Même Wi-Fi', vpn: !!vpn });
  }
  return out.sort((a, b) => b.vpn - a.vpn).slice(0, 4);
}
export function invites(room, nets) {
  if (!room) return [];
  if (room.hosted) return addresses(nets).map((a) => ({ net: a.net, text: `${room.code}@${a.ip}:${ROOM_PORT}` }));
  return [{ net: null, text: `${room.code}@${room.server.replace(/\/$/, '')}` }];
}

// « ABC123@192.168.1.20:8787 » ou « ABC123@https://mon-serveur.fr »
export function parseInvite(text) {
  const m = String(text || '').trim().match(/^([a-z0-9]{4,12})\s*@\s*(\S{3,200})$/i);
  if (!m) return null;
  const full = /^https?:\/\//i.test(m[2]);
  if (!full && !/^[\w.-]+(:\d{1,5})?$/.test(m[2])) return null;
  try {
    const u = new URL(full ? m[2] : `http://${m[2]}`);
    if (!full && !u.port) u.port = String(ROOM_PORT);
    return { code: m[1].toUpperCase(), server: u.origin + u.pathname.replace(/\/$/, '') };
  } catch { return null; }
}
