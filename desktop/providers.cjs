const ENDPOINTS = {
  ollama: 'http://127.0.0.1:11434/api/chat',
  groq: 'https://api.groq.com/openai/v1/chat/completions'
};

function configureChat(env = process.env) {
  const requested = (env.PET_CHAT_PROVIDER || 'local').toLowerCase().trim();
  const id = Object.hasOwn(ENDPOINTS, requested) ? requested : 'local';
  const model = id === 'ollama' ? env.OLLAMA_MODEL || 'llama3.2:1b'
    : id === 'groq' ? env.GROQ_MODEL || 'llama-3.1-8b-instant' : '';
  const key = id === 'groq' ? (env.GROQ_API_KEY || '').trim() : '';
  const configured = id !== 'groq' || Boolean(key);
  return {
    info: { id, model, configured },
    initialNotice: configured ? null : 'Groq needs a key. Your pet is using its built-in replies.',
    async reply(text, pet, fetcher = fetch) {
      if (id === 'local' || !configured) return null;
      const name = typeof pet === 'string' ? pet : pet?.name;
      const moods = ['Content', 'Hungry', 'Sleepy', 'Lonely', 'Wary', 'Playful', 'Affectionate', 'Calm'];
      const mood = moods.includes(pet?.mood) ? pet.mood.toLowerCase() : 'content';
      const messages = [
        { role: 'system', content: `You are ${String(name || 'Bean').slice(0, 48)}, a tiny desktop pet feeling ${mood}. Let that feeling shape your voice. Reply in one short sentence in the visitor's language. The app handles actions and reminders.` },
        { role: 'user', content: String(text).trim().slice(0, 1000) }
      ];
      const headers = { 'Content-Type': 'application/json' };
      if (key) headers.Authorization = `Bearer ${key}`;
      const generation = id === 'groq' ? { max_completion_tokens: 96 }
        : { options: { num_predict: 96, temperature: 0.75 } };
      const result = await fetcher(ENDPOINTS[id], {
        method: 'POST', headers, redirect: 'error',
        signal: AbortSignal.timeout(id === 'ollama' ? 45000 : 16000),
        body: JSON.stringify({ model, messages, stream: false, ...generation })
      });
      if (!result.ok) {
        if (result.status === 429) throw new Error('The chat provider reached its limit. Your pet used a built-in reply.');
        if (result.status === 404 && id === 'ollama') throw new Error('The chat provider could not find that Ollama model. Pull it locally or select an installed model. Your pet used a built-in reply.');
        if (result.status === 401 && id === 'groq') throw new Error('The chat provider could not authenticate your Groq key. Your pet used a built-in reply.');
        throw new Error('The chat provider is unavailable. Your pet used a built-in reply.');
      }
      const content = await result.json();
      const answer = id === 'groq' ? content.choices?.[0]?.message?.content : content.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('The chat provider sent an empty reply. Your pet used a built-in reply.');
      return answer.trim().slice(0, 360);
    }
  };
}

module.exports = { configureChat };
