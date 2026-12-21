// Lance automatiquement l'overlay en jeu (Electron) avec l'appli : plus besoin de Lancer_Overlay.bat.
// La première fois, Electron est installé dans overlay/node_modules (environ une minute).
// L'overlay n'a qu'une instance : si elle tourne déjà, la nouvelle demande juste un rechargement.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function startOverlay({ root, port, onStatus = () => {} }) {
  const dir = path.join(root, 'overlay');
  const pkg = path.join(dir, 'node_modules', 'electron');
  const binary = () => {
    try { return path.join(pkg, 'dist', readFileSync(path.join(pkg, 'path.txt'), 'utf8').trim()); } catch { return null; }
  };
  const launch = () => {
    const bin = binary();
    if (!bin || !existsSync(bin)) { onStatus('error', 'Electron introuvable'); return; }
    try {
      const env = { ...process.env, PORT: String(port) };
      delete env.ELECTRON_RUN_AS_NODE;
      const child = spawn(bin, ['.'], { cwd: dir, env, detached: true, stdio: 'ignore', windowsHide: false });
      child.on('error', (e) => onStatus('error', e.message));
      child.unref();
      onStatus('started');
      console.log('Overlay en jeu lancé (Ctrl+Maj+O pour le masquer, Ctrl+Maj+P pour changer d\'écran).');
    } catch (e) { onStatus('error', e.message); }
  };
  if (binary() && existsSync(binary())) return launch();
  console.log('Première installation de l\'overlay en jeu (Electron), ça prend une minute...');
  onStatus('installing');
  const npm = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund'], { cwd: dir, shell: process.platform === 'win32', stdio: 'ignore', windowsHide: true });
  npm.on('error', (e) => { console.log(`Installation de l'overlay impossible : ${e.message}`); onStatus('error', e.message); });
  npm.on('exit', (code) => {
    if (code === 0) return launch();
    console.log(`Installation de l'overlay ratée (code ${code}). Tu peux réessayer avec Lancer_Overlay.bat.`);
    onStatus('error', `npm install a échoué (code ${code})`);
  });
}
