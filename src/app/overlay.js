// Lance automatiquement l'overlay en jeu (Electron) avec l'appli : plus besoin de Lancer_Overlay.bat.
// La première fois, Electron est installé dans overlay/node_modules (environ une minute).
// L'overlay n'a qu'une instance : si elle tourne déjà, la nouvelle demande juste un rechargement.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const WIN = process.platform === 'win32';
let busy = false;

// lance une commande et renvoie { code, out } (les dernières lignes de sortie, pour expliquer une erreur)
function run(cmd, args, opts) {
  return new Promise((resolve) => {
    let out = '';
    let child;
    try { child = spawn(cmd, args, { ...opts, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return resolve({ code: -1, out: e.message }); }
    const keep = (d) => { out = (out + d).slice(-2000); };
    child.stdout.on('data', keep); child.stderr.on('data', keep);
    child.on('error', (e) => resolve({ code: -1, out: e.message }));
    child.on('exit', (code) => resolve({ code, out }));
  });
}
const lastLine = (s) => String(s || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';

export async function startOverlay({ root, port, onStatus = () => {} }) {
  if (busy) return; busy = true;
  try {
    const dir = path.join(root, 'overlay');
    const pkg = path.join(dir, 'node_modules', 'electron');
    const binary = () => {
      try { const b = path.join(pkg, 'dist', readFileSync(path.join(pkg, 'path.txt'), 'utf8').trim()); return existsSync(b) ? b : null; } catch { return null; }
    };
    if (!binary()) {
      console.log('Installation de l\'overlay en jeu (Electron), ça prend une minute...');
      onStatus('installing');
      // 1) le paquet electron lui-même
      if (!existsSync(path.join(pkg, 'install.js'))) {
        const r = await run(WIN ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund', '--foreground-scripts'], { cwd: dir, shell: WIN });
        if (r.code !== 0 && !existsSync(path.join(pkg, 'install.js'))) throw new Error(`npm install a échoué : ${lastLine(r.out) || `code ${r.code}`}`);
      }
      // 2) le binaire Electron (téléchargé par le script d'installation du paquet, parfois sauté ou interrompu)
      if (!binary()) {
        const r = await run(process.execPath, ['install.js'], { cwd: pkg, env: { ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: '' } });
        if (!binary()) throw new Error(`téléchargement d'Electron raté : ${lastLine(r.out) || `code ${r.code}`}`);
      }
    }
    const env = { ...process.env, PORT: String(port) };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(binary(), ['.'], { cwd: dir, env, detached: true, stdio: 'ignore' });
    child.on('error', (e) => onStatus('error', e.message));
    child.unref();
    onStatus('started');
    console.log('Overlay en jeu lancé (Ctrl+Maj+O pour le masquer, Ctrl+Maj+P pour changer d\'écran).');
  } catch (e) {
    console.log(`Overlay en jeu : ${e.message}`);
    onStatus('error', e.message);
  } finally { busy = false; }
}
