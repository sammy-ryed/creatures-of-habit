const { test } = require('node:test');
const assert = require('node:assert/strict');
const { configureChat } = require('../desktop/providers.cjs');

test('default pet chat and missing keys work without a request', async () => {
  const unusedFetch = () => assert.fail('Unexpected network request');
  const local = configureChat({});
  assert.equal(local.info.id, 'local');
  assert.equal(await local.reply('hi', 'Miso', unusedFetch), null);
  const missing = configureChat({ PET_CHAT_PROVIDER: 'groq' });
  assert.equal(missing.info.configured, false);
  assert.match(missing.initialNotice, /key/);
  assert.equal(await missing.reply('hi', 'Miso', unusedFetch), null);
});

test('Ollama sends a bounded prompt to loopback and consumes its chat response', async () => {
  const provider = configureChat({ PET_CHAT_PROVIDER: 'ollama', OLLAMA_MODEL: 'my-pet' });
  const answer = await provider.reply('Hi!'.repeat(900), { name: 'Miso', mood: 'Wary', memories: ['private notebook'] }, async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'my-pet');
    assert.equal(body.stream, false);
    assert.match(body.messages[0].content, /feeling wary/);
    assert.ok(!options.body.includes('private notebook'));
    assert.equal(body.messages[1].content.length, 1000);
    return Response.json({ message: { content: 'Biscuit?' } });
  });
  assert.equal(answer, 'Biscuit?');
});

test('Groq uses an Authorization header and keeps the key out of public settings', async () => {
  const provider = configureChat({ PET_CHAT_PROVIDER: 'groq', GROQ_API_KEY: 'test-placeholder' });
  assert.ok(!JSON.stringify(provider.info).includes('placeholder'));
  const answer = await provider.reply('Hello', 'Pip', async (url, options) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-placeholder');
    assert.ok(!options.body.includes('test-placeholder'));
    return Response.json({ choices: [{ message: { content: 'hi'.repeat(1000) } }] });
  });
  assert.equal(answer.length, 360);
  await assert.rejects(provider.reply('hello', 'Pip', async () => new Response(null, { status: 429 })), /limit/);
  await assert.rejects(provider.reply('hello', 'Pip', async () => Response.json({})), /empty/);
});
