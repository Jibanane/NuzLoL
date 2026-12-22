// Connexion aux API locales officielles du client League of Legends :
// - LCU (client) : port et mot de passe lus dans la ligne de commande du client ou son lockfile ;
// - Live Client Data (en partie) : https://127.0.0.1:2999.
// Aucune clé Riot nécessaire, rien n'est injecté dans le jeu (compatible Vanguard).

import https from 'node:https';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Le client utilise un certificat auto-signé ; on ne parle qu'à 127.0.0.1.
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

export function localRequest({ port, path: p, auth, method = 'GET', body, timeout = 4000 }) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: '127.0.0.1', port, path: p, method, agent, timeout,
      headers: {
        Accept: 'application/json',
        ...(auth ? { Authorization: 'Basic ' + Buffer.from(`riot:${auth}`).toString('base64') } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        if (res.statusCode >= 400) return reject(Object.assign(new Error(`HTTP ${res.statusCode} ${p}`), { status: res.statusCode }));
        if (!data) return resolve(null);
        try { resolve(JSON.parse(data)); } catch { resolve(data); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, timeout: 5000, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? '' : String(out))));
}

const LOCKFILES = [
  process.env.LOL_PATH && path.join(process.env.LOL_PATH, 'lockfile'),
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  'C:\\Program Files\\Riot Games\\League of Legends\\lockfile',
  '/Applications/League of Legends.app/Contents/LoL/lockfile',
].filter(Boolean);

export async function findClient() {
  // 1) Ligne de commande du processus (marche quel que soit le dossier d'installation)
  let cmdline = '';
  if (process.platform === 'win32') {
    cmdline = await run('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"name='LeagueClientUx.exe'\" | Select-Object -ExpandProperty CommandLine"]);
  } else {
    cmdline = await run('ps', ['-A', '-o', 'args']);
    cmdline = cmdline.split('\n').find((l) => l.includes('LeagueClientUx')) || '';
  }
  const port = cmdline.match(/--app-port=(\d+)/)?.[1];
  const auth = cmdline.match(/--remoting-auth-token=([\w-]+)/)?.[1];
  if (port && auth) return { port: Number(port), auth };
  // 2) lockfile : name:pid:port:password:protocol
  for (const f of LOCKFILES) {
    try {
      const [, , p, pw] = (await readFile(f, 'utf8')).trim().split(':');
      if (p && pw) return { port: Number(p), auth: pw };
    } catch { /* absent */ }
  }
  return null;
}

export class Lcu {
  constructor(creds) { this.creds = creds; }
  get(p) { return localRequest({ ...this.creds, path: p }); }
  send(method, p, body) { return localRequest({ ...this.creds, path: p, method, body }); }
  summoner() { return this.get('/lol-summoner/v1/current-summoner'); }
  phase() { return this.get('/lol-gameflow/v1/gameflow-phase'); }
  session() { return this.get('/lol-gameflow/v1/session'); }
  champSelect() { return this.get('/lol-champ-select/v1/session'); }
  eog() { return this.get('/lol-end-of-game/v1/eog-stats-block'); }
  ranked() { return this.get('/lol-ranked/v1/current-ranked-stats'); }
  friends() { return this.get('/lol-chat/v1/friends'); }
  rankedOf(puuid) { return this.get(`/lol-ranked/v1/ranked-stats/${encodeURIComponent(puuid)}`); }
  champions() { return this.get('/lol-game-data/assets/v1/champion-summary.json'); }
  // réglages vidéo du jeu (ceux de Paramètres > Vidéo) : WindowMode 0 = plein écran, 1 = fenêtré, 2 = sans bordure
  gameSettings() { return this.get('/lol-game-settings/v1/game-settings'); }
  setWindowMode(mode) { return localRequest({ ...this.creds, path: '/lol-game-settings/v1/game-settings', method: 'PATCH', body: { General: { WindowMode: mode } } }); }
}

export const live = {
  all: () => localRequest({ port: 2999, path: '/liveclientdata/allgamedata', timeout: 2500 }),
};
