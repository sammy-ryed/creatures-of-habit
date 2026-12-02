// Run with "node tests/desktop-smoke.cjs" on a desktop with Electron installed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'creatures-desktop-smoke-'));
try {
  for (const phase of ['teach', 'reopen']) {
    const env = { ...process.env, PET_SMOKE_DIRECTORY: directory, PET_SMOKE_PHASE: phase, PET_CHAT_PROVIDER: 'local' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.GROQ_API_KEY;
    delete env.GROQ_MODEL;
    const result = spawnSync(require('electron'), [path.join(__dirname, 'desktop-fixture.cjs')], {
      env, windowsHide: true, stdio: 'inherit', timeout: 45000
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, 'Electron smoke failed during ' + phase);
  }
} finally {
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
