const ENDPOINTS = {
  ollama: 'http://127.0.0.1:11434/api/chat',
  groq: 'https://api.groq.com/openai/v1/chat/completions'
};
const GROQ_MODEL = 'openai/gpt-oss-20b';
const moods = ['Content', 'Hungry', 'Sleepy', 'Lonely', 'Wary', 'Playful', 'Affectionate', 'Calm'];

function httpError(id, status) {
  const name = id === 'groq' ? 'Groq' : 'Ollama';
  if (status === 429) return name + ' reached its rate limit. Try again later.';
  if (status === 401 && id === 'groq') return 'Groq rejected this API key. Paste an active key from your Groq console.';
  if (status === 403 && id === 'groq') return 'Groq denied access. Check the permissions on your Groq project and model.';
  if (status === 404 && id === 'ollama') return 'Ollama could not find this model. Pull it locally or select an installed model.';
  if ((status === 400 || status === 404) && id === 'groq') return 'Groq could not run this model. Check GROQ_MODEL and your project’s available models.';
  return name + ' is unavailable. Try again in a moment.';
}

function configureChat(env = process.env) {
  const requested = (env.PET_CHAT_PROVIDER || 'local').toLowerCase().trim();
  const id = Object.hasOwn(ENDPOINTS, requested) ? requested : 'local';
  const model = id === 'ollama' ? env.OLLAMA_MODEL || 'llama3.2:1b'
    : id === 'groq' ? env.GROQ_MODEL || GROQ_MODEL : '';
  const key = id === 'groq' ? (env.GROQ_API_KEY || '').trim() : '';
  const configured = id !== 'groq' || Boolean(key);
  const info = { id, model, configured, verified: false };

  async function complete(messages, fetcher) {
    if (id === 'local' || !configured) return null;
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = 'Bearer ' + key;
    const generation = id === 'groq' ? { max_completion_tokens: 512 }
      : { options: { num_predict: 96, temperature: 0.75 } };
    if (id === 'groq' && ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(model)) {
      generation.reasoning_effort = 'low';
      generation.include_reasoning = false;
    }
    let result;
    try {
      result = await fetcher(ENDPOINTS[id], {
        method: 'POST', headers, redirect: 'error',
        signal: AbortSignal.timeout(id === 'ollama' ? 45000 : 16000),
        body: JSON.stringify({ model, messages, stream: false, ...generation })
      });
    } catch {
      info.verified = false;
      throw new Error(id === 'groq' ? 'Groq could not be reached. Check your internet connection and try again.'
        : 'Ollama could not be reached. Check that it is running on this laptop.');
    }
    if (!result.ok) {
      info.verified = false;
      throw new Error(httpError(id, result.status));
    }
    let content;
    try {
      content = await result.json();
    } catch {
      info.verified = false;
      throw new Error('The chat provider returned an unreadable response. Try again.');
    }
    const answer = id === 'groq' ? content?.choices?.[0]?.message?.content : content?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      info.verified = false;
      throw new Error('The chat provider returned an empty reply. Try again.');
    }
    info.verified = true;
    return answer.trim().slice(0, 360);
  }
  return {
    info,
    initialNotice: configured ? null : 'Groq needs a key. Your pet is using its built-in replies.',
    testConnection: (fetcher = fetch) => complete([{ role: 'user', content: 'Reply with the single word ready.' }], fetcher),
    reply(text, pet, fetcher = fetch) {
      const name = typeof pet === 'string' ? pet : pet?.name;
      const mood = moods.includes(pet?.mood) ? pet.mood.toLowerCase() : 'content';
      return complete([
        { role: 'system', content: `You are ${String(name || 'Bean').slice(0, 48)}, a tiny desktop pet feeling ${mood}. Let that feeling shape your voice. Reply in one short sentence in the visitor's language. The app handles actions and reminders.` },
        { role: 'user', content: String(text).trim().slice(0, 1000) }
      ], fetcher);
    }
  };
}

// Connections and their credentials exist only in this desktop process. Only
// the small info object and fixed user-facing notices cross the IPC boundary.
function createChatSession(env = process.env, fetcher = fetch) {
  let current = configureChat(env);
  let notice = current.initialNotice;
  let attempt = 0;

  return {
    get current() { return current; },
    get notice() { return notice; },
    async connectGroq(input) {
      const ticket = ++attempt;
      if (typeof input !== 'string' || input.length > 512 || /[\r\n]/.test(input.trim())) {
        return { ok: false, message: 'Paste one Groq API key.' };
      }
      const key = input.trim();
      const candidate = key ? configureChat({ PET_CHAT_PROVIDER: 'groq', GROQ_MODEL: env.GROQ_MODEL, GROQ_API_KEY: key }) : current;
      if (candidate.info.id !== 'groq' || !candidate.info.configured) {
        return { ok: false, message: 'Paste your Groq API key to connect.' };
      }
      try {
        await candidate.testConnection(fetcher);
      } catch (error) {
        if (ticket === attempt && candidate === current) notice = error.message;
        return { ok: false, message: error.message };
      }
      if (ticket !== attempt) return { ok: false, message: 'The chat connection changed during the test.' };
      current = candidate;
      notice = null;
      return { ok: true, message: 'Groq answered the connection test.' };
    },
    disconnect() {
      attempt++;
      current = configureChat({});
      notice = null;
      return { ok: true, message: 'Built-in replies are on for this session.' };
    },
    async reply(voice, text, pet) {
      if (voice !== current) return null;
      try {
        const answer = await voice.reply(text, pet, fetcher);
        if (voice !== current) return null;
        notice = null;
        return answer;
      } catch (error) {
        if (voice === current) notice = error.message + ' Your pet used a built-in reply.';
        return null;
      }
    }
  };
}

module.exports = { configureChat, createChatSession };
