const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fitPosition, jsonStore } = require('../desktop/storage.cjs');
const { localFiles } = require('../desktop/protocol.cjs');

const primary = { x: 0, y: 0, width: 1920, height: 1040 };
const secondary = { x: -1600, y: -120, width: 1600, height: 900 };

test('pet starts above the taskbar, remembers another display and recovers after unplugging it', () => {
  const home = { x: 1704, y: 844 };
  assert.deepEqual(fitPosition(null, [primary]), home);
  assert.deepEqual(fitPosition({ x: -1100, y: -100 }, [primary, secondary]), { x: -1100, y: -100 });
  assert.deepEqual(fitPosition({ x: -1100, y: -100 }, [primary]), home);
  assert.deepEqual(fitPosition({ x: 1800, y: 940 }, [primary]), { x: 1720, y: 860 });
});

test('atomic state writes restore the latest complete value and preserve unreadable saves', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'coh-storage-test-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const name = path.join(temp, 'pet.json');
  const store = jsonStore(name);
  assert.equal(store.load(), null);
  store.save({ pet: 'cat' });
  store.save({ pet: 'slime', memory: ['oat milk'] });
  assert.deepEqual(store.load(), { pet: 'slime', memory: ['oat milk'] });
  assert.deepEqual(fs.readdirSync(temp), ['pet.json']);
  fs.writeFileSync(name, 'interrupted');
  assert.equal(store.load(), null);
  assert.equal(fs.readFileSync(path.join(temp, fs.readdirSync(temp)[0]), 'utf8'), 'interrupted');
});

test('application origin serves only workshop assets and applies the page policy', async () => {
  const serve = localFiles(path.resolve(__dirname, '..'));
  const get = url => serve(new Request('habitat://studio/' + url));
  const profile = await get('pet/profile.js');
  assert.equal(profile.status, 200);
  assert.match(profile.headers.get('content-type'), /javascript/);
  assert.match(profile.headers.get('content-security-policy'), /script-src 'self'/);
  for (const url of ['desktop/providers.cjs', 'package.json', 'assets/%2e%2e%2fdesktop/main.cjs', 'ui/%5csecrets.js']) {
    assert.equal((await get(url)).status, 404);
  }
  assert.equal((await serve(new Request('habitat://other/pet/profile.js'))).status, 403);
});
