const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { app, BrowserWindow, screen } = require('electron');
const { fitPosition } = require('../desktop/storage.cjs');

// A separate profile and hidden native windows keep test pets off the real
// desktop. Both windows still load the production protocol, preload and UI.
if (!process.env.PET_SMOKE_DIRECTORY) throw new Error('Run desktop-smoke.cjs');
app.setPath('userData', process.env.PET_SMOKE_DIRECTORY);
for (const method of ['show', 'focus']) BrowserWindow.prototype[method] = function () {};
const showInactive = BrowserWindow.prototype.showInactive;
BrowserWindow.prototype.showInactive = function () {
  // A transparent native surface keeps Win32 z-order observable in the test.
  this.setOpacity(0);
  return showInactive.call(this);
};
require('../desktop/main.cjs');

async function getWindow(page) {
  for (let tries = 0; tries < 125; tries++) {
    const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith(page));
    if (win && !win.webContents.isLoadingMainFrame()) return win;
    await wait(80);
  }
  throw new Error('Could not load desktop window ' + page);
}

async function smoke() {
  const overlay = await getWindow('overlay.html');
  const run = (win, code) => win.webContents.executeJavaScript(code);
  for (let i = 0; !overlay.isVisible() && i < 100; i++) await wait(30);
  assert.equal(overlay.isAlwaysOnTop(), true, 'desktop layer must stay above app windows');
  assert.equal(overlay.isResizable(), false);
  const startPosition = fitPosition(null, [screen.getPrimaryDisplay().workArea]);
  const moved = { x: startPosition.x - 35, y: startPosition.y - 25 };
  const expected = process.env.PET_SMOKE_PHASE === 'reopen' ? moved : startPosition;
  assert.deepEqual(overlay.getPosition(), [expected.x, expected.y]);
  assert.equal(await run(overlay, 'typeof window.companion.getSnapshot'), 'function');
  assert.equal(await run(overlay, 'typeof window.require'), 'undefined');
  if (process.env.PET_SMOKE_PHASE === 'reopen') {
    assert.equal(BrowserWindow.getAllWindows().length, 1, 'only the pet opens on subsequent launches');
    const snap = await run(overlay, 'window.companion.getSnapshot()');
    assert.equal(snap.state.visitor, 'Workshop Friend');
    assert.equal(snap.brain.lessons, 1);
    assert.equal(snap.state.stats.feeds, 2);
    assert.ok(snap.state.memories.some(fact => fact.value === 'oat biscuits'));
    await run(overlay, 'window.companion.openStudio()');
  }
  const studio = await getWindow('index.html');
  assert.ok(await run(studio, 'document.body.innerText.length > 40'));
  for (const [win, selector] of [[overlay, '#sprite'], [studio, '#hero-sprite']]) {
    const hasImage = `document.querySelector("${selector}")?.naturalWidth > 0`;
    for (let i = 0; i < 90 && !await run(win, hasImage); i++) await wait(35);
    assert.ok(await run(win, hasImage), 'Native pet artwork must load in ' + selector);
  }
  if (process.env.PET_SMOKE_PHASE === 'teach') {
    await run(studio, 'location.hash = "brain"');
    const getCursor = screen.getCursorScreenPoint;
    try {
      screen.getCursorScreenPoint = () => ({ x: 200, y: 200 });
      await run(overlay, 'window.companion.setInteractive(true); window.companion.dragStart(); window.companion.getSnapshot()');
      screen.getCursorScreenPoint = () => ({ x: 165, y: 175 });
      await run(overlay, 'window.companion.dragMove(); window.companion.dragEnd(); window.companion.getSnapshot()');
      assert.deepEqual(overlay.getPosition(), [moved.x, moved.y]);
      await run(overlay, 'window.companion.setInteractive(false); window.companion.getSnapshot()');
    } finally {
      screen.getCursorScreenPoint = getCursor;
    }
    await run(studio, 'window.companion.act("visitor", {name:"Workshop Friend"})');
    await run(overlay, 'window.companion.act("chat", {text:"remember that oat biscuits"})');
    await Promise.all([run(studio, 'window.companion.act("feed")'), run(overlay, 'window.companion.act("feed")')]);
    await run(studio, 'window.companion.act("train", {action:"play"})');
    const result = await run(overlay, 'window.companion.act("feedback", {positive:true})');
    assert.equal(result.brain.lessons, 1);
    assert.equal(result.state.stats.feeds, 2);
    assert.equal(result.state.visitor, 'Workshop Friend');
    const synced = await run(studio, 'window.companion.getSnapshot()');
    assert.equal(synced.state.id, result.state.id);
    assert.deepEqual(synced.state.memories, result.state.memories);
  }
  console.log('Desktop ' + process.env.PET_SMOKE_PHASE + ' passed');
}
app.whenReady().then(smoke).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
