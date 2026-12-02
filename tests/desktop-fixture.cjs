const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const { app, BrowserWindow, screen } = require('electron');
const { fitPosition, OVERLAY } = require('../desktop/storage.cjs');
const { mockGroq, testGroq, testPackedWorkshop } = require('./workshop-ui-smoke.cjs');

// A separate profile and hidden native windows keep test pets off the real
// desktop. Both windows still load the production protocol, preload and UI.
if (!process.env.PET_SMOKE_DIRECTORY) throw new Error('Run desktop-smoke.cjs');
app.setPath('userData', process.env.PET_SMOKE_DIRECTORY);
if (process.env.PET_SMOKE_SCALE) app.commandLine.appendSwitch('force-device-scale-factor', process.env.PET_SMOKE_SCALE);
for (const method of ['show', 'focus']) BrowserWindow.prototype[method] = function () {};
const showInactive = BrowserWindow.prototype.showInactive;
BrowserWindow.prototype.showInactive = function () {
  // A transparent native surface keeps Win32 z-order observable in the test.
  this.setOpacity(0);
  return showInactive.call(this);
};
const groqRequests = mockGroq();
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
    assert.equal(snap.provider.id, 'local', 'a session key must be forgotten after quitting the application');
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
    const getPetSize = () => run(overlay, `(() => {
      const pet = document.querySelector('#sprite').getBoundingClientRect();
      return [Math.round(pet.width), Math.round(pet.height)];
    })()`);
    await wait(550); // Let the initial greeting animation finish.
    const originalPet = await getPetSize();
    const originPoint = await run(overlay, `(() => {
      const r = document.querySelector('#pet').getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    const initialTaps = (await run(overlay, 'window.companion.getSnapshot()')).state.stats.taps;
    const input = overlay.webContents.debugger;
    input.attach('1.3');
    async function mouse(type, x, y) {
      await input.sendCommand('Input.dispatchMouseEvent', {
        type, x, y, button: type === 'mouseMoved' ? 'none' : 'left',
        buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1
      });
      // The pointer handlers send desktop move messages before this snapshot.
      await run(overlay, 'window.companion.getSnapshot()');
    }
    try {
      let cursor = { x: 200, y: 200 };
      screen.getCursorScreenPoint = () => cursor;
      // Each offset is in screen DIPs. Repeating the same offset exercises a
      // held pointer, and odd offsets trigger fractional-DPI rounding.
      for (const offsets of [
        [[-8, -6], ...Array.from({ length: 24 }, (_, i) => [-3 - i % 7, -1 - i % 3]), [-9, -7], [-9, -7], [-14, -9]],
        [[-11, -8], [-21, -16]]
      ]) {
        const origin = cursor;
        await mouse('mousePressed', originPoint.x, originPoint.y);
        let previous = [0, 0];
        for (const [dx, dy] of offsets) {
          cursor = { x: origin.x + dx, y: origin.y + dy };
          await mouse('mouseMoved', originPoint.x + dx - previous[0], originPoint.y + dy - previous[1]);
          previous = [dx, dy];
          await wait(60);
          // Electron reports enclosing DIP rectangles, so a native edge can
          // round out by one unit. It must never accumulate between moves.
          const [w, h] = overlay.getSize();
          assert.ok(Math.abs(w - OVERLAY.width) <= 1 && Math.abs(h - OVERLAY.height) <= 1,
            `native overlay grew beyond the DPI rounding allowance: ${w} × ${h}`);
          assert.deepEqual(await getPetSize(), originalPet, 'the visible sprite must keep its dimensions while held');
        }
        await mouse('mouseReleased', originPoint.x, originPoint.y);
      }
      assert.deepEqual(overlay.getPosition(), [moved.x, moved.y]);
      await wait(300);
      assert.equal((await run(overlay, 'window.companion.getSnapshot()')).state.stats.taps, initialTaps,
        'holding and dragging must not register as petting');
    } finally {
      screen.getCursorScreenPoint = getCursor;
      input.detach();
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
    await testGroq(studio, groqRequests);
  }
  if (process.env.PET_SMOKE_PHASE === 'reopen') await testPackedWorkshop();
  console.log('Desktop ' + process.env.PET_SMOKE_PHASE + ' passed');
}
app.whenReady().then(smoke).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
