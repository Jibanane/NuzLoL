// Overlay NuzLoL : fenêtre transparente, toujours au premier plan, qui laisse passer les clics.
// LoL doit être en mode « Fenêtre sans bordure » (Paramètres > Vidéo) pour que l'overlay s'affiche par-dessus.
const { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const URL = process.env.NUZLOL_URL || `http://localhost:${process.env.PORT || 3456}/ingame?sound=1`;
let win = null;
let tray = null;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
// NuzLoL relancé alors que l'overlay tourne déjà : on le recharge simplement
app.on('second-instance', () => { if (win) { win.showInactive(); load(); } });

// écran choisi (mémorisé) : utile si LoL tourne sur un 2e écran
const prefFile = () => path.join(app.getPath('userData'), 'overlay.json');
let displayId = null;
try { displayId = JSON.parse(fs.readFileSync(prefFile(), 'utf8')).displayId ?? null; } catch { /* premier lancement */ }
const target = () => screen.getAllDisplays().find((d) => d.id === displayId) || screen.getPrimaryDisplay();
function useDisplay(d) {
  displayId = d.id; try { fs.writeFileSync(prefFile(), JSON.stringify({ displayId })); } catch { /* lecture seule */ }
  if (win) { win.setBounds(d.bounds); win.showInactive(); win.webContents.reload(); }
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
    webPreferences: { backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true);
  load();
  // Si NuzLoL n'est pas encore lancé, on réessaie toutes les 3 s.
  let retry = null;
  win.webContents.on('did-fail-load', (_e, code) => { if (code === -3) return; clearTimeout(retry); retry = setTimeout(load, 3000); });
  // si la résolution ou l'écran change (LoL qui passe en plein écran…), on recale l'overlay
  const fit = () => { if (win) win.setBounds(target().bounds); buildMenu(); };
  screen.on('display-metrics-changed', fit); screen.on('display-added', fit); screen.on('display-removed', fit);
  win.on('closed', () => { win = null; });
}

function load() { if (win) win.loadURL(URL).catch(() => {}); }
function toggle() { if (!win) return; win.isVisible() ? win.hide() : win.showInactive(); }

app.whenReady().then(() => {
  create();
  globalShortcut.register('CommandOrControl+Shift+O', toggle);
  globalShortcut.register('CommandOrControl+Shift+P', nextDisplay);
  // l'overlay repasse au premier plan régulièrement (certains jeux/launchers le recouvrent)
  setInterval(() => { if (win && win.isVisible()) win.setAlwaysOnTop(true, 'screen-saver'); }, 5000);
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
