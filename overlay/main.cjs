// Overlay NuzLoL : fenêtre transparente, toujours au premier plan, qui laisse passer les clics.
// LoL doit être en mode « Fenêtre sans bordure » (Paramètres > Vidéo) pour que l'overlay s'affiche par-dessus.
const { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage, screen } = require('electron');

const URL = process.env.NUZLOL_URL || `http://localhost:${process.env.PORT || 3456}/ingame?sound=1`;
let win = null;
let tray = null;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

function create() {
  const { bounds } = screen.getPrimaryDisplay();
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
  const fit = () => { if (win) win.setBounds(screen.getPrimaryDisplay().bounds); };
  screen.on('display-metrics-changed', fit); screen.on('display-added', fit); screen.on('display-removed', fit);
  win.on('closed', () => { win = null; });
}

function load() { if (win) win.loadURL(URL).catch(() => {}); }
function toggle() { if (!win) return; win.isVisible() ? win.hide() : win.showInactive(); }

app.whenReady().then(() => {
  create();
  globalShortcut.register('CommandOrControl+Shift+O', toggle);
  const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAZklEQVR4nGNgoDYQERH5jw8TpfmRjQ1WjNcQfBqxGUSSzQRdgkszPoMJGgAS+/DhAxjjkscb8jDNyIbgjBGqGIBNAzY2shheA5BtxSWH4QVsCvEZjJEWSDEAb1ImyWZchpCVmcgBAB6zlTzfL5nlAAAAAElFTkSuQmCC');
  tray = new Tray(icon);
  tray.setToolTip('Overlay NuzLoL (Ctrl+Maj+O pour masquer)');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Afficher / masquer (Ctrl+Maj+O)', click: toggle },
    { label: 'Recharger', click: load },
    { type: 'separator' },
    { label: 'Quitter', click: () => app.quit() },
  ]));
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
