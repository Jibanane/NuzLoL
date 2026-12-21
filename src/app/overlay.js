// Lance automatiquement l'overlay en jeu (Electron) avec l'appli : plus besoin de Lancer_Overlay.bat.
// La première fois, Electron est installé dans overlay/node_modules (environ une minute).
// L'overlay n'a qu'une instance : si elle tourne déjà, la nouvelle demande juste un rechargement.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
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

const PLATFORM_PATH = { win32: 'electron.exe', darwin: 'Electron.app/Contents/MacOS/Electron', linux: 'electron' };
async function manualInstall(pkg, why) {
  const dl = `require('@electron/get').downloadArtifact({ version: require('./package.json').version, artifactName: 'electron', platform: process.platform, arch: process.arch, checksums: require('./checksums.json') }).then((p) => console.log('ZIP:' + p)).catch((e) => { console.error(e.message); process.exit(1); })`;
  const r = await run(process.execPath, ['-e', dl], { cwd: pkg });
  const zip = (r.out.match(/ZIP:(.+)/) || [])[1]?.trim();
  if (!zip || !existsSync(zip)) throw new Error(`téléchargement d'Electron raté : ${lastLine(r.out) || why || `code ${r.code}`}`);
  const dist = path.join(pkg, 'dist');
  mkdirSync(dist, { recursive: true });
  const tries = WIN
    ? [['tar', ['-xf', zip, '-C', dist]], ['powershell', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dist.replace(/'/g, "''")}' -Force`]]]
    : process.platform === 'darwin' ? [['ditto', ['-x', '-k', zip, dist]], ['unzip', ['-oq', zip, '-d', dist]]] : [['unzip', ['-oq', zip, '-d', dist]]];
  let last = '';
  for (const [cmd, args] of tries) {
    const x = await run(cmd, args, {});
    last = lastLine(x.out) || `${cmd} : code ${x.code}`;
    if (existsSync(path.join(dist, PLATFORM_PATH[process.platform]))) break;
  }
  if (!existsSync(path.join(dist, PLATFORM_PATH[process.platform]))) throw new Error(`dézippage d'Electron raté : ${last}`);
  writeFileSync(path.join(pkg, 'path.txt'), PLATFORM_PATH[process.platform]);
}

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
        const env = { ...process.env }; delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
        const r = await run(process.execPath, ['install.js'], { cwd: pkg, env });
        // Avec les Node récents, le dézippage du script officiel peut s'arrêter sans erreur (code 0) :
        // on télécharge alors l'archive nous-mêmes et on la dézippe avec les outils du système.
        if (!binary()) await manualInstall(pkg, lastLine(r.out));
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
