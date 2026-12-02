const { test } = require('node:test');
const assert = require('node:assert/strict');
const { configureChat, createChatSession } = require('../desktop/providers.cjs');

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
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'openai/gpt-oss-20b');
    assert.equal(body.reasoning_effort, 'low');
    assert.equal(body.include_reasoning, false);
    assert.ok(body.max_completion_tokens >= 512);
    return Response.json({ choices: [{ message: { content: 'hi'.repeat(1000), reasoning: 'internal response' } }] });
  });
  assert.equal(answer.length, 360);
  assert.ok(!answer.includes('internal response'));
  await assert.rejects(provider.reply('hello', 'Pip', async () => new Response(null, { status: 429 })), /limit/);
  await assert.rejects(provider.reply('hello', 'Pip', async () => Response.json({})), /empty/);
});

test('a Groq connection is verified before switching and failed replacement leaves the working key active', async () => {
  const calls = [];
  const session = createChatSession({ GROQ_MODEL: 'another-chat-model' }, async (_url, req) => {
    const body = JSON.parse(req.body);
    assert.equal(body.model, 'another-chat-model');
    assert.ok(!('reasoning_effort' in body));
    assert.ok(!('include_reasoning' in body));
    calls.push(body.messages);
    if (req.headers.Authorization === 'Bearer rejected-key') {
      return Response.json({ error: { message: 'raw server error with rejected-key' } }, { status: 401 });
    }
    assert.equal(req.headers.Authorization, 'Bearer test-key');
    return Response.json({ choices: [{ message: { content: 'Ready!' } }] });
  });
  assert.equal((await session.connectGroq('')).ok, false);
  assert.equal(calls.length, 0);
  assert.equal((await session.connectGroq(' test-key ')).ok, true);
  assert.deepEqual(calls[0], [{ role: 'user', content: 'Reply with the single word ready.' }]);
  assert.equal(session.current.info.verified, true);
  assert.equal((await session.connectGroq('')).ok, true);
  const original = session.current;
  const failed = await session.connectGroq('rejected-key');
  assert.equal(failed.ok, false);
  assert.match(failed.message, /rejected this API key/);
  assert.equal(session.current, original);
  assert.equal(await session.reply(original, 'a poem', { name:'Miso' }), 'Ready!');
  assert.ok(!JSON.stringify([session.current.info, failed, session.notice]).includes('rejected-key'));
  assert.deepEqual(session.disconnect().ok, true);
  assert.equal(session.current.info.id, 'local');
  assert.equal(await session.reply(original, 'private', {}), null);
  assert.equal(calls.length, 4);
});

test('environment Groq key can be tested without reentry and actual provider errors stay actionable', async () => {
  let status = 200;
  const session = createChatSession({ PET_CHAT_PROVIDER:'groq', GROQ_API_KEY:'env-key' }, async (_url, req) => {
    assert.equal(req.headers.Authorization, 'Bearer env-key');
    return status === 200 ? Response.json({ choices:[{ message:{ content:'ready' } }] }) : new Response(null, { status });
  });
  assert.equal(session.current.info.verified, false);
  assert.equal((await session.connectGroq('')).ok, true);
  for (const [code, pattern] of [[401, /key/], [403, /permissions/], [404, /model/], [429, /limit/], [503, /unavailable/]]) {
    status = code;
    assert.equal(await session.reply(session.current, 'poem', {}), null);
    assert.match(session.notice, pattern);
    assert.match(session.notice, /built-in reply/);
    assert.equal(session.current.info.verified, false);
  }
  status = 200;
  assert.equal(await session.reply(session.current, 'poem', {}), 'ready');
  assert.equal(session.current.info.verified, true);
  assert.equal(session.notice, null);
});

test('disconnect during a pending test cannot reconnect Groq or expose transport errors', async () => {
  let finish;
  const session = createChatSession({}, () => new Promise(resolve => { finish = resolve; }));
  const connection = session.connectGroq('test-key');
  session.disconnect();
  finish(Response.json({ choices: [{ message: { content: 'ready' } }] }));
  assert.equal((await connection).ok, false);
  assert.equal(session.current.info.id, 'local');
  const offline = createChatSession({}, () => { throw Error('a transport error containing private material'); });
  const failure = await offline.connectGroq('test-key');
  assert.deepEqual(failure.ok, false);
  assert.match(failure.message, /internet/);
  assert.doesNotMatch(failure.message, /private material|test-key/);
});

test('reply history preserves known sources across a restart and leaves legacy messages unlabelled', async () => {
  const { createPet } = await import('../engine/pet.js');
  const pet = createPet();
  pet.act('chat', { text:'feed' });
  pet.act('reply', { text:'Frog and Rye!', source:'groq' });
  pet.act('reply', { text:'Toadstool Toast!', source:'ollama' });
  const saved = pet.serialize();
  saved.messages.unshift({ role:'pet', text:'old line', at:0 });
  const restored = createPet({ saved });
  assert.deepEqual(restored.state.messages.map(m => m.source), [undefined, undefined, 'local', 'groq', 'ollama']);
});

test('a Groq key pasted into ordinary chat stays out of habits, model requests and saves', async () => {
  const { createPet } = await import('../engine/pet.js');
  const key = 'gsk_' + 'x'.repeat(52);
  const pet = createPet({ habits: { commands: [], onEvent() { assert.fail('private key reached a custom habit'); } } });
  for (const text of [key, 'remember that my key is ' + key, 'give this to Groq ' + key + '.', 'x'.repeat(985) + key]) {
    const reply = pet.act('chat', { text, deferUnknown:true });
    assert.match(reply.text, /Pet chat.*Connect Groq/, 'a handled reply keeps main from sending the message to Groq');
  }
  assert.match(pet.act('message', { text:key }).text, /Connect Groq/);
  assert.ok(pet.state.messages.every(message => message.role === 'pet'));
  assert.doesNotMatch(JSON.stringify(pet.serialize()), /gsk_|remember that my key/);
});
