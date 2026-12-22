// Overlay NuzLoL : fenêtre transparente, toujours au premier plan, qui laisse passer les clics.
// LoL doit être en mode « Fenêtre sans bordure » (Paramètres > Vidéo) pour que l'overlay s'affiche par-dessus.
const { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage, screen } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const URL = process.env.NUZLOL_URL || `http://localhost:${process.env.PORT || 3456}/ingame?sound=1`;
let win = null;
let tray = null;
let userHidden = false;   // masqué à la main (Ctrl+Maj+O)
let follow = null;        // dernier état de la fenêtre au premier plan (Windows) : { lol, rect }
let need = null;          // place demandée par la page : { w, h }, 'full' (tout l'écran) ou 'none' (rien à montrer)
let lolRunning = false;

// L'overlay ne redessine presque jamais : le processeur suffit. Sans carte graphique, Windows n'a plus de surface
// 3D transparente à superposer au client LoL à chaque image, et la carte reste entière pour le jeu.
app.disableHardwareAcceleration();
try { os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* droits insuffisants */ }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
// NuzLoL relancé alors que l'overlay tourne déjà : on le recharge simplement
const bootStamp = (() => { try { return fs.statSync(__filename).mtimeMs; } catch { return 0; } })();
app.on('second-instance', () => {
  // overlay mis à jour depuis son lancement : on redémarre pour prendre le nouveau code
  let now = bootStamp; try { now = fs.statSync(__filename).mtimeMs; } catch { /* fichier introuvable */ }
  if (now !== bootStamp) { app.relaunch(); app.exit(0); return; }
  if (win) load();
});

// écran choisi (mémorisé) : utile si LoL tourne sur un 2e écran
const prefFile = () => path.join(app.getPath('userData'), 'overlay.json');
let displayId = null;
try { displayId = JSON.parse(fs.readFileSync(prefFile(), 'utf8')).displayId ?? null; } catch { /* premier lancement */ }
const target = () => screen.getAllDisplays().find((d) => d.id === displayId) || screen.getPrimaryDisplay();
function useDisplay(d) {
  displayId = d.id; try { fs.writeFileSync(prefFile(), JSON.stringify({ displayId })); } catch { /* lecture seule */ }
  if (win) { apply(); win.webContents.reload(); }
  buildMenu();
}
function nextDisplay() { const all = screen.getAllDisplays(); const i = all.findIndex((d) => d.id === target().id); useDisplay(all[(i + 1) % all.length]); }

function create() {
  const { bounds } = target();
  win = new BrowserWindow({
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: process.platform !== 'win32', // sous Windows, il n'apparaît que quand LoL est au premier plan
    webPreferences: { backgroundThrottling: false },
  });
  // la page annonce dans son titre la place dont elle a besoin (« nz:640x300 », « nz:full », « nz:none »)
  win.on('page-title-updated', (e, title) => {
    const m = /^nz:(full|none|(\d+)x(\d+))$/.exec(title); if (!m) return;
    e.preventDefault(); need = m[2] ? { w: +m[2], h: +m[3] } : m[1]; apply();
  });
  win.webContents.on('did-finish-load', () => { lastSize = ''; apply(); });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true);
  load();
  // Si NuzLoL n'est pas encore lancé, on réessaie toutes les 3 s.
  let retry = null;
  win.webContents.on('did-fail-load', (_e, code) => { if (code === -3) return; clearTimeout(retry); retry = setTimeout(load, 3000); });
  // si la résolution ou l'écran change (LoL qui passe en plein écran…), on recale l'overlay
  const fit = () => { apply(); buildMenu(); };
  screen.on('display-metrics-changed', fit); screen.on('display-added', fit); screen.on('display-removed', fit);
  win.on('closed', () => { win = null; });
}

function load() { need = null; if (win) win.loadURL(URL).catch(() => {}); }
function toggle() { if (!win) return; userHidden = !userHidden; apply(); }

// Place la fenêtre. Une fenêtre transparente posée sur tout le jeu oblige Windows à recomposer chaque
// image : on ne couvre donc que le coin utilisé, et on la cache quand il n'y a rien à montrer.
let lastBounds = ''; let lastSize = '';
function apply() {
  if (!win) return;
  const base = follow?.rect || target().bounds;
  // la page se met en page d'après la taille complète, même quand la fenêtre est réduite
  const size = `${base.width},${base.height}`;
  if (size !== lastSize) { lastSize = size; win.webContents.executeJavaScript(`window.nzFull?.(${size})`).catch(() => { lastSize = ''; }); }
  if (userHidden || (follow && !follow.lol) || need === 'none') { if (win.isVisible()) win.hide(); return; }
  const b = need?.w ? { x: base.x, y: base.y, width: Math.min(base.width, need.w), height: Math.min(base.height, need.h) } : base;
  const key = JSON.stringify(b); const moved = key !== lastBounds;
  if (moved) { lastBounds = key; win.setBounds(b); }
  if (!win.isVisible()) win.showInactive(); else if (!moved) return;
  win.setAlwaysOnTop(true, 'screen-saver');
}

// ---------- Windows : n'afficher l'overlay que quand LoL (client ou jeu) est au premier plan ----------
// Un petit PowerShell lit la fenêtre au premier plan (nom du programme + position) deux fois par seconde,
// et n'écrit que si quelque chose a changé. La liste des programmes, plus lourde, n'est lue que toutes les 10 s.
const LOL_PROCS = ['LeagueClientUx', 'League of Legends'];
const PS = `
Add-Type @"
using System; using System.Runtime.InteropServices;
public class NzW {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct RECT { public int L, T, R, B; }
}
"@
[NzW]::SetProcessDPIAware() | Out-Null
$i = 0; $lol = 0; $lastP = -1; $n = ''; $last = ''
while ($true) {
  $h = [NzW]::GetForegroundWindow(); $p = 0; [NzW]::GetWindowThreadProcessId($h, [ref]$p) | Out-Null
  if ($p -ne $lastP) { $n = ''; try { $n = (Get-Process -Id $p -ErrorAction Stop).ProcessName; $lastP = $p } catch { $lastP = -1 } }
  $r = New-Object NzW+RECT; [NzW]::GetWindowRect($h, [ref]$r) | Out-Null
  if ($i % 20 -eq 0) { $lol = @(Get-Process -Name 'LeagueClientUx','League of Legends' -ErrorAction SilentlyContinue).Count }
  $min = [int][NzW]::IsIconic($h)
  $line = "$n|$($r.L)|$($r.T)|$($r.R)|$($r.B)|$min|$lol"
  if ($line -ne $last) { $last = $line; [Console]::Out.WriteLine($line); [Console]::Out.Flush() }
  $i++; Start-Sleep -Milliseconds 500
}`;
function startFollow() {
  if (process.platform !== 'win32') return;
  const { spawn } = require('node:child_process');
  let ps;
  try { ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(PS, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return; }
  let buf = '';
  ps.stdout.on('data', (d) => {
    buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) onForeground(l);
  });
  ps.on('error', () => { follow = null; });
  ps.on('exit', () => { follow = null; apply(); setTimeout(startFollow, 5000); });
  app.on('will-quit', () => { try { ps.kill(); } catch { /* déjà fermé */ } });
}
function onForeground(line) {
  const [name, l, t, r, b, min, lol] = line.split('|');
  if (lol == null || !win) return;
  lolRunning = Number(lol) > 0;
  const isLol = LOL_PROCS.includes(name) && min !== '1';
  if (!isLol) { follow = { lol: false, rect: follow?.rect }; apply(); return; }
  // on se cale exactement sur la fenêtre du client (ou du jeu)
  let rect = { x: +l, y: +t, width: +r - +l, height: +b - +t };
  if (rect.width < 200 || rect.height < 150) return;
  try { rect = screen.screenToDipRect(null, rect); } catch { /* pas de mise à l'échelle */ }
  rect = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  follow = { lol: true, game: name === 'League of Legends', rect };
  apply();
}

// ---------- fermeture auto : NuzLoL fermé ET LoL fermé ----------
let serverDown = 0;
async function checkAlive() {
  try { const r = await fetch(URL.replace(/\/ingame.*$/, '/api/version'), { signal: AbortSignal.timeout(3000) }); serverDown = r.ok || r.status < 500 ? 0 : serverDown + 1; } catch { serverDown++; }
  if (serverDown >= 3 && !lolRunning) app.quit();
}

app.whenReady().then(() => {
  create();
  globalShortcut.register('CommandOrControl+Shift+O', toggle);
  globalShortcut.register('CommandOrControl+Shift+P', nextDisplay);
  // en partie, l'overlay repasse au premier plan régulièrement (le jeu peut le recouvrir) ; dans le client, c'est inutile et ça le fait saccader
  setInterval(() => { if (win && win.isVisible() && (!follow || follow.game)) win.setAlwaysOnTop(true, 'screen-saver'); }, 15000);
  startFollow();
  setInterval(checkAlive, 5000);
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAZklEQVR4nGNgoDYQERH5jw8TpfmRjQ1WjNcQfBqxGUSSzQRdgkszPoMJGgAS+/DhAxjjkscb8jDNyIbgjBGqGIBNAzY2shheA5BtxSWH4QVsCvEZjJEWSDEAb1ImyWZchpCVmcgBAB6zlTzfL5nlAAAAAElFTkSuQmCC');
  tray = new Tray(icon);
  tray.setToolTip('Overlay NuzLoL (Ctrl+Maj+O pour masquer)');
  buildMenu();
});

function buildMenu() {
  if (!tray) return;
  const all = screen.getAllDisplays(); const cur = target().id;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Afficher / masquer (Ctrl+Maj+O)', click: toggle },
    ...(all.length > 1 ? [{ label: 'Écran (Ctrl+Maj+P)', submenu: all.map((d, i) => ({ label: `Écran ${i + 1} · ${d.size.width}×${d.size.height}`, type: 'radio', checked: d.id === cur, click: () => useDisplay(d) })) }] : []),
    { label: 'Recharger', click: load },
    { type: 'separator' },
    { label: 'Quitter', click: () => app.quit() },
  ]));
}

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
