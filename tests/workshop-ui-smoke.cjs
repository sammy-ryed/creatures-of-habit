const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { app, BrowserWindow } = require('electron');

function studioPage(window) {
  const run = code => window.webContents.executeJavaScript(code);
  const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  async function until(check, label) {
    for (let i = 0; i < 100; i++) {
      if (await run(check)) return;
      await wait(40);
    }
    throw new Error('Timed out waiting for ' + label);
  }
  return {
    run, until,
    click: selector => run(element(selector) + '.click()'),
    fill: (selector, value) => run(element(selector) + '.value = ' + JSON.stringify(value)),
    submit: selector => run(element(selector) + '.requestSubmit()'),
    text: selector => run(element(selector) + '.textContent'),
    visible: selector => until(element(selector) + '?.getClientRects().length', selector + ' to appear'),
    contains: (selector, value) => until(element(selector) + '?.textContent.includes(' + JSON.stringify(value) + ')', value + ' in ' + selector)
  };
}

// The desktop renderer, preload, IPC, provider client and reply rendering all
// run unchanged. Replace only the outbound transport, before main loads it.
const workshopKey = 'gsk_' + 'workshop'.repeat(7);
const exampleReply = 'Meet Crumpet, the frog who runs the moon bakery.';
function mockGroq() {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(options.method, 'POST');
    const prompt = JSON.parse(options.body).messages.at(-1).content;
    requests.push(prompt);
    if (new Headers(options.headers).get('Authorization') !== 'Bearer ' + workshopKey) {
      return Response.json({}, { status: 401 });
    }
    if (prompt === 'Imagine a purple pastry planet') return Response.json({}, { status: 429 });
    const content = prompt === 'Reply with the single word ready.' ? 'ready' : exampleReply;
    return Response.json({ choices: [{ message: { content } }] });
  };
  return requests;
}

async function chat(page, text) {
  await page.fill('#chat-input', text);
  await page.submit('#chat-form');
  await page.until('!document.querySelector("#chat-form button").disabled', 'chat reply');
}

async function testGroq(studio, requests) {
  const page = studioPage(studio);
  await page.click('[data-page="habitat"]');
  await page.visible('#provider');
  await page.click('#provider');
  await page.visible('#groq-key');
  assert.equal(await page.run('document.querySelector("#groq-key").type'), 'password');
  await page.fill('#groq-key', 'gsk_' + 'invalid'.repeat(8));
  await page.click('#groq-connect');
  await page.contains('#groq-feedback', 'rejected');
  assert.equal(await page.run('document.querySelector("#groq-key").value'), '');
  assert.equal((await page.run('window.companion.getSnapshot()')).provider.id, 'local');
  await page.fill('#groq-key', workshopKey);
  await page.click('#groq-connect');
  await page.visible('#groq-disconnect');
  await page.until('!document.querySelector("#groq-test").disabled', 'connection to finish');
  await page.click('#groq-test');
  await page.until('!document.querySelector("#groq-test").disabled', 'Groq test reply');
  assert.equal(requests.length, 3, 'two connection attempts and one explicit test');
  await page.click('#groq-close');
  await chat(page, 'How are you?');
  assert.equal(await page.text('.message.pet:last-child .message-source'), 'Built-in');
  assert.equal(requests.length, 3, 'the care command stays on the laptop');
  await chat(page, 'Invent a name for a bakery run by frogs');
  await page.contains('.message.pet:last-child', exampleReply);
  assert.equal(await page.text('.message.pet:last-child .message-source'), 'Groq');
  await chat(page, 'Imagine a purple pastry planet');
  assert.equal(await page.text('.message.pet:last-child .message-source'), 'Built-in');
  await page.contains('#provider-notice', 'rate limit');
  assert.equal(requests.length, 5);
  assert.equal(JSON.stringify(await page.run('window.companion.getSnapshot()')).includes(workshopKey), false);
  const save = await readFile(path.join(app.getPath('userData'), 'pet-v1.json'), 'utf8');
  assert.equal(save.includes(workshopKey), false, 'the pet save must never contain the host key');
  await page.click('#provider');
  await page.click('#groq-disconnect');
  await page.visible('#groq-key');
  await page.until('!document.querySelector("#groq-connect").disabled', 'disconnect to finish');
  assert.equal((await page.run('window.companion.getSnapshot()')).provider.id, 'local');
  // Leave a verified connection open for the cold-restart check.
  await page.fill('#groq-key', workshopKey);
  await page.click('#groq-connect');
  await page.visible('#groq-disconnect');
  assert.equal((await page.run('window.companion.getSnapshot()')).provider.id, 'groq');
  console.log('Desktop Groq connection, local care, model reply, fallback and disconnect passed (mock transport)');
}

async function testPackedWorkshop() {
  const window = new BrowserWindow({
    show: false, webPreferences: { partition: 'workshop-offline-smoke', sandbox: true, nodeIntegration: false }
  });
  const network = [];
  window.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, respond) => {
    network.push(details.url);
    respond({ cancel: true });
  });
  const page = studioPage(window);
  try {
    await window.loadFile(path.join(__dirname, '..', 'workshop.html'));
    await page.until('document.querySelector("#hero-sprite").naturalWidth > 0', 'packaged pet artwork');
    assert.equal(await page.run('typeof window.companion'), 'undefined');
    await page.click('#provider');
    await page.visible('#groq-browser-help');
    assert.equal(await page.run('document.querySelector("#groq-key")'), null);
    await page.click('#groq-close');
    await chat(page, 'I love painting');
    await page.click('[data-page="memory"]');
    await page.contains('#facts', 'painting');
    await page.click('[data-page="wardrobe"]');
    await page.click('button[aria-label="Clover, choose look"]');
    await page.visible('button[aria-label="Clover, selected look"]');
    await page.click('[data-page="brain"]');
    await page.fill('#train-choice', 'play');
    await page.click('#train-btn');
    await page.until('!document.querySelector("#praise").disabled', 'training feedback controls');
    await page.click('#praise');
    await page.contains('#lessons', '1 lesson');
    await page.click('[data-page="tasks"]');
    await page.fill('#task-title', 'Water the fern');
    await page.submit('#task-form');
    await page.contains('#task-list', 'Water the fern');
    await window.loadFile(path.join(__dirname, '..', 'workshop.html'));
    await page.click('[data-page="tasks"]');
    await page.visible('button[aria-label="Complete Water the fern"]');
    await page.click('button[aria-label="Complete Water the fern"]');
    await page.contains('#completed-list', 'Water the fern');
    await page.contains('#lessons', '1 lesson');
    await page.contains('#facts', 'painting');
    assert.equal(await page.run('document.querySelector("button[aria-label=\'Clover, selected look\']").getAttribute("aria-pressed")'), 'true');
    assert.deepEqual(network, [], 'the double-click workshop must work without requesting external resources');
    console.log('Packed browser pet artwork, wardrobe, automatic memory, training, tasks and reload passed offline');
  } finally {
    window.destroy();
  }
}

module.exports = { mockGroq, testGroq, testPackedWorkshop };
