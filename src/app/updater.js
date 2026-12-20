// Mise à jour automatique depuis GitHub : au lancement, l'app compare sa version (VERSION,
// le commit installé) au dernier commit du dépôt, télécharge l'archive si besoin, remplace
// ses fichiers (sans toucher à data/) puis redémarre (code de sortie 42, relancé par le .bat).

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

export const RESTART_CODE = 42;
const KEEP = [/^data\//, /^node_modules\//, /^overlay\/node_modules\//, /^\.git\//];

export async function updateConfig(root, dataDir) {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  let local = {};
  try { local = JSON.parse(await readFile(path.join(dataDir, 'update.json'), 'utf8')); } catch { /* aucun réglage local */ }
  return {
    repo: local.repo || pkg.nuzlol?.repo || null,
    branch: local.branch || pkg.nuzlol?.branch || 'main',
    token: local.token || process.env.NUZLOL_GITHUB_TOKEN || null,
    enabled: local.enabled !== false && process.env.NUZLOL_NO_UPDATE !== '1',
  };
}

export async function currentVersion(root) {
  try { return (await readFile(path.join(root, 'VERSION'), 'utf8')).trim() || null; } catch { return null; }
}

function headers(token) {
  return { 'User-Agent': 'nuzlol-updater', Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

export async function latest(conf) {
  const r = await fetch(`https://api.github.com/repos/${conf.repo}/commits/${encodeURIComponent(conf.branch)}`, { headers: headers(conf.token), signal: AbortSignal.timeout(10000) });
  if (r.status === 404) throw new Error(conf.token ? 'Dépôt introuvable ou jeton sans accès.' : 'Dépôt introuvable (privé ? ajoute un jeton).');
  if (!r.ok) throw new Error(`GitHub a répondu ${r.status}`);
  const d = await r.json();
  return { sha: d.sha, message: d.commit?.message?.split('\n')[0] || '', date: d.commit?.committer?.date || null };
}

// Lecteur tar minimal (archives GitHub : en-têtes ustar + pax).
export function untar(buf) {
  const files = [];
  let off = 0; let paxPath = null;
  const str = (a, b) => buf.toString('utf8', a, b).replace(/\0.*$/s, '');
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break;
    const name = str(off, off + 100);
    const size = parseInt(str(off + 124, off + 136).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    const prefix = str(off + 345, off + 500);
    const data = buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { const m = /\d+ path=([^\n]+)\n/.exec(data.toString('utf8')); paxPath = m ? m[1] : null; continue; }
    if (type === 'g') continue;
    const full = paxPath || (prefix ? `${prefix}/${name}` : name);
    paxPath = null;
    if (type === '0' || type === '\0') files.push({ path: full, data: Buffer.from(data) });
  }
  return files;
}

export async function install(conf, sha, root) {
  const r = await fetch(`https://api.github.com/repos/${conf.repo}/tarball/${sha}`, { headers: headers(conf.token), signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Téléchargement impossible (${r.status})`);
  const files = untar(gunzipSync(Buffer.from(await r.arrayBuffer())));
  let n = 0;
  for (const f of files) {
    const rel = f.path.split('/').slice(1).join('/'); // retire le dossier racine de l'archive
    if (!rel || KEEP.some((re) => re.test(rel))) continue;
    const dest = path.resolve(root, rel);
    if (!dest.startsWith(path.resolve(root) + path.sep)) continue; // jamais hors du dossier de l'app
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, f.data);
    n++;
  }
  await writeFile(path.join(root, 'VERSION'), sha + '\n');
  return n;
}

// Vérifie et installe ; renvoie { status, ... } pour l'interface.
export async function checkAndInstall(root, dataDir, { installNow = true } = {}) {
  const conf = await updateConfig(root, dataDir);
  if (!conf.enabled || !conf.repo) return { status: 'disabled' };
  const cur = await currentVersion(root);
  const last = await latest(conf);
  if (cur === last.sha) return { status: 'uptodate', version: cur };
  if (!installNow) return { status: 'available', version: cur, latest: last };
  const n = await install(conf, last.sha, root);
  return { status: 'installed', version: last.sha, latest: last, files: n };
}
