const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, protocol, screen, session, shell, Tray } = require('electron');
const { jsonStore, fitPosition, OVERLAY } = require('./storage.cjs');
const { createChatSession } = require('./providers.cjs');
const { localFiles } = require('./protocol.cjs');

const ROOT = path.resolve(__dirname, '..');
const STUDIO = 'habitat://studio/ui/index.html';
const OVERLAY_PAGE = 'habitat://studio/ui/overlay.html';
const externalPages = new Set([
  'https://luizmelo.itch.io/pet-cat-pack', 'https://kenney.nl/assets/animal-pack',
  'https://spritecanvas.com/free-sprite-sheets/slime/', 'https://console.groq.com/keys'
]);

protocol.registerSchemesAsPrivileged([{ scheme: 'habitat', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setName('Creatures of Habit');

let overlay, studio, tray, pet, petFile, placementFile, drag, interval;
let storageNotice = null;
let queuedChat = Promise.resolve();
const provider = createChatSession();
const windows = () => [studio, overlay].filter(win => win && !win.isDestroyed());
const areas = () => [screen.getPrimaryDisplay().workArea, ...screen.getAllDisplays().map(display => display.workArea)];
const snapshot = () => ({
  state: pet.state, brain: pet.inspectBrain(), commands: pet.commands,
  provider: provider.current.info, providerNotice: provider.notice, storageError: storageNotice
});

function broadcast() {
  const result = snapshot();
  for (const win of windows()) win.webContents.send('pet:update', result);
  return result;
}

function commit() {
  try {
    petFile.save(pet.serialize());
    storageNotice = null;
  } catch {
    storageNotice = 'Your pet is awake, but its memory could not be saved to disk.';
  }
  return broadcast();
}

function act(type, payload = {}) {
  pet.act(type, payload);
  return commit();
}

async function chat(text, voice) {
  if (voice !== provider.current || voice.info.id === 'local' || !voice.info.configured) return act('chat', { text });
  // Execute the builder's habits before sending unmatched text to a provider.
  // Show and save the sent message before waiting, even for a cold local model.
  const handled = pet.act('chat', { text, deferUnknown: true });
  const localResult = commit();
  if (handled) return localResult;
  const reply = await provider.reply(voice, text, { name: pet.state.name, mood: pet.state.feelings?.label });
  return reply ? act('reply', { text: reply, source: voice.info.id }) : act('chat-fallback', { text });
}

function authorized(event) {
  const win = windows().find(candidate => candidate.webContents === event.sender);
  return win && event.senderFrame === event.sender.mainFrame
    && event.senderFrame.url.split('#', 1)[0] === (win === overlay ? OVERLAY_PAGE : STUDIO);
}

function secureWindow(options) {
  const win = new BrowserWindow({
    ...options, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true,
      contextIsolation: true, nodeIntegration: false, webviewTag: false
    }
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (externalPages.has(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  return win;
}

function openStudio() {
  if (studio && !studio.isDestroyed()) {
    if (studio.isMinimized()) studio.restore();
    studio.show();
    studio.focus();
    return;
  }
  const { width, height } = screen.getPrimaryDisplay().workArea;
  const win = secureWindow({
    title: 'Creatures of Habit', width: Math.min(1280, width), height: Math.min(860, height),
    minWidth: Math.min(460, width), minHeight: Math.min(480, height), backgroundColor: '#f8f5e9',
    autoHideMenuBar: true
  });
  studio = win;
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { studio = null; });
  void win.loadURL(STUDIO);
}

function openOverlay() {
  const position = fitPosition(placementFile.load(), areas());
  const win = secureWindow({
    title: 'Desktop pet', ...OVERLAY, ...position, frame: false, transparent: true,
    backgroundColor: '#00000000', resizable: false, thickFrame: false, maximizable: false, minimizable: false,
    fullscreenable: false, hasShadow: false, alwaysOnTop: true, skipTaskbar: true
  });
  overlay = win;
  win.setMenu(null);
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Windows and macOS can forward motion through an ignored window so the
  // renderer can switch hit testing back on exactly over the creature.
  if (process.platform !== 'linux') win.setIgnoreMouseEvents(true, { forward: true });
  win.once('ready-to-show', () => {
    win.showInactive();
    win.setAlwaysOnTop(true, process.platform === 'win32' ? 'pop-up-menu' : 'floating');
  });
  win.on('closed', () => { overlay = null; });
  void win.loadURL(OVERLAY_PAGE);
}

function placePet(position) {
  if (!overlay || overlay.isDestroyed()) return;
  const point = fitPosition(position, areas());
  moveOverlay(point.x, point.y);
  placementFile.save(point);
}

function moveOverlay(x, y) {
  // setPosition reuses the previous native bounds. On fractionally scaled
  // Windows displays that repeats a rounded size conversion on every move.
  overlay.setBounds({ x, y, ...OVERLAY });
}

function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Open care studio', click: openStudio },
    { label: 'Give a snack', click: () => act('feed') },
    { label: 'Return pet to its corner', click: () => placePet(null) },
    { type: 'separator' },
    { label: 'Restart after edits', click: () => { app.relaunch(); app.quit(); } },
    { label: 'Quit Creatures of Habit', click: () => app.quit() }
  ]);
}

function trayIcon() {
  const pixels = [
    '................', '..dd........dd..', '..dadd....ddad..', '..daaddddddaadd.',
    '..daaaaaaaaaad..', '.daaaaaaaaaaaad.', '.daaaaaaaaaaaad.', '.daadaa..daaaad.',
    '.daadad..dadaad.', '.daaaaaaaaaaaad.', '..daaaaddaaaad..', '...daaaaaaaad...',
    '....dddddddd....', '................', '................', '................'
  ];
  const bitmap = Buffer.alloc(16 * 16 * 4);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const color = pixels[y][x];
      if (color === '.') continue;
      const offset = (y * 16 + x) * 4;
      // Native bitmap pixels use BGRA channels on little-endian platforms.
      bitmap.set(color === 'd' ? [49, 65, 36, 255] : [112, 196, 241, 255], offset);
    }
  }
  return nativeImage.createFromBitmap(bitmap, { width: 16, height: 16 });
}

function setupIpc() {
  ipcMain.handle('pet:get', event => {
    if (!authorized(event)) throw new Error('Unrecognized pet window');
    return snapshot();
  });
  ipcMain.handle('pet:connect-groq', async (event, key) => {
    if (!authorized(event) || event.sender !== studio?.webContents) throw new Error('Use the pet habitat to connect Groq');
    const result = await provider.connectGroq(key);
    broadcast();
    return result;
  });
  ipcMain.handle('pet:disconnect-chat', event => {
    if (!authorized(event) || event.sender !== studio?.webContents) throw new Error('Use the pet habitat to change chat');
    const result = provider.disconnect();
    broadcast();
    return result;
  });
  ipcMain.handle('pet:act', (event, type, payload = {}) => {
    if (!authorized(event)) throw new Error('Unrecognized pet window');
    if (typeof type !== 'string' || !type || type.length > 100 || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid pet action');
    if (type === 'reply') return act('reply', { text: payload.text });
    if (type !== 'chat') return act(type, payload);
    // The engine checks pasted keys before applying its message length limit.
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    if (!text) return snapshot();
    // Keep a queued local message local, even if the user connects Groq while it waits.
    const voice = provider.current;
    const answer = queuedChat.then(() => chat(text, voice));
    // Keep the queue usable if the user's habit script throws.
    queuedChat = answer.catch(() => {});
    return answer;
  });
  ipcMain.on('pet:window', (event, command, value) => {
    if (!authorized(event)) return;
    if (command === 'studio') return openStudio();
    if (command === 'menu') return trayMenu().popup({ window: BrowserWindow.fromWebContents(event.sender) });
    if (event.sender !== overlay?.webContents) return;
    if (command === 'interactive' && !drag && process.platform !== 'linux') {
      overlay.setIgnoreMouseEvents(!value, { forward: !value });
    } else if (command === 'drag-start') {
      const cursor = screen.getCursorScreenPoint();
      drag = { origin: cursor, last: cursor, bounds: overlay.getBounds() };
    } else if (command === 'drag-move' && drag) {
      const p = screen.getCursorScreenPoint();
      if (p.x === drag.last.x && p.y === drag.last.y) return;
      drag.last = p;
      moveOverlay(drag.bounds.x + p.x - drag.origin.x, drag.bounds.y + p.y - drag.origin.y);
    } else if (command === 'drag-end' && drag) {
      drag = null;
      placePet(overlay.getBounds());
    }
  });
}

async function start() {
  const { createPet } = await import('../engine/pet.js');
  const folder = app.getPath('userData');
  petFile = jsonStore(path.join(folder, 'pet-v1.json'));
  placementFile = jsonStore(path.join(folder, 'overlay-position.json'));
  const saved = petFile.load();
  pet = createPet({ saved });
  petFile.save(pet.serialize());
  protocol.handle('habitat', localFiles(ROOT));
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, done) => done(false));
  setupIpc();
  openOverlay();
  if (!saved) openStudio();
  tray = new Tray(trayIcon());
  tray.setToolTip('Creatures of Habit');
  tray.setContextMenu(trayMenu());
  tray.on('click', openStudio);
  const recover = () => overlay && placePet(overlay.getBounds());
  screen.on('display-removed', recover);
  screen.on('display-metrics-changed', recover);
  app.on('activate', openStudio);
  let lastPeriodicSave = Date.now();
  interval = setInterval(() => {
    const reaction = pet.act('tick');
    if (reaction || Date.now() - lastPeriodicSave >= 60000) {
      commit();
      lastPeriodicSave = Date.now();
    }
  }, 1000);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => { if (pet) openStudio(); });
  app.on('window-all-closed', () => { /* The tray continues to host the pet. */ });
  app.on('will-quit', () => {
    clearInterval(interval);
    if (pet) {
      try { petFile.save(pet.serialize()); } catch { /* An earlier successful save remains available. */ }
    }
    tray?.destroy();
  });
  app.whenReady().then(start).catch(error => {
    dialog.showErrorBox('The pet couldn’t wake up', String(error.message || error));
    app.quit();
  });
} else {
  app.quit();
}
