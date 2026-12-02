import traits from '../pet/temperament.js'

const keyOf = s => String(s ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
export const sameVisitor = (a, b) => keyOf(a) === keyOf(b)
export const personKey = (visitor, subject) => keyOf(visitor) + ' · ' + keyOf(subject)
const animalPlural = { cat: 'cats', dog: 'dogs', rabbit: 'rabbits', bird: 'birds', hamster: 'hamsters', fish: 'fish' }
const animalCountKey = animal => 'number of ' + (animalPlural[animal.replace(/s$/i, '').toLowerCase()] || animal.toLowerCase())

export function restoreMemory(fact) {
  const key = keyOf(fact.key)
  // Old favorite records already included the nickname in their key.
  const visitor = typeof fact.visitor === 'string' ? fact.visitor.slice(0, 48)
    : key.startsWith('decaf:') ? key.slice(6) : key.split(' · ')[0]
  const owned = typeof fact.visitor === 'string' || key.includes(' · ') || key.startsWith('decaf:')
  return {
    ...(owned && { visitor }),
    source: ['observation', 'conversation'].includes(fact.source) ? fact.source : 'manual',
    confidence: Number.isFinite(fact.confidence) ? Math.min(1, Math.max(0, fact.confidence)) : 1,
    evidence: Number.isSafeInteger(fact.evidence) ? Math.max(1, fact.evidence) : 1,
    ...(typeof fact.kind === 'string' && { kind: fact.kind.slice(0, 32) }),
  }
}

// These patterns identify statements the visitor actually makes. Questions and
// conditional clauses are left to chat. Only the small extracted fact is saved.
export function personalIntent(text) {
  if (typeof text !== 'string') return null
  const line = text.trim().slice(0, 500)
    .replace(/^(?:(?:actually|by the way|btw)[,:]?\s+|(?:please )?remember (?:that )?)/i, '')
    .replace(/[.!?]+$/, '').trim()
  let match
  if ((match = line.match(/^what(?: is|['’]s) my (cat|dog|rabbit|bird|hamster|fish)['’]s name$/i))) {
    return { type: 'recall-detail', subject: match[1] + ' name', prefix: 'Your ' + match[1].toLowerCase() + '’s name is ' }
  }
  if ((match = line.match(/^how many (cats?|dogs?|rabbits?|birds?|hamsters?|fish) do i have$/i))) {
    return { type: 'recall-detail', subject: animalCountKey(match[1]), prefix: 'You have ' }
  }
  if (/^what am i learning$/i.test(line)) return { type: 'recall-detail', subject: 'learning', prefix: 'You’re learning ' }
  if (/^what (?:do i (?:like|love)|are my (?:likes|interests))$/i.test(line)) return { type: 'recall-personal', kind: 'like' }
  if (/^what (?:am i working on|is my (?:project|current project))$/i.test(line)) return { type: 'recall-personal', kind: 'project' }
  if (/^what (?:have you noticed(?: about me)?|do i usually do|is my routine)$/i.test(line)) return { type: 'recall-personal', kind: 'routine' }
  if (/^what (?:do i (?:dislike|hate)|are my dislikes)$/i.test(line)) return { type: 'recall-personal', kind: 'dislike' }
  if (/[?;]|\b(?:if|unless|but|used to)\b/i.test(line) || text.trim().endsWith('?')) return null
  if ((match = line.match(/^my (cat|dog|rabbit|bird|hamster|fish)['’]s name is (.{1,65})$/i))) {
    const animal = match[1].toLowerCase()
    return { type: 'learn-detail', subject: animal + ' name', value: match[2], prefix: 'Your ' + animal + '’s name is ' }
  }
  if ((match = line.match(/^i have (a|one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}) (cats?|dogs?|birds?|rabbits?|hamsters?|fish)$/i))) {
    return { type: 'learn-detail', subject: animalCountKey(match[2]), value: (match[1] + ' ' + match[2]).toLowerCase(), prefix: 'You have ' }
  }
  if ((match = line.match(/^i(?:['’]m| am) learning (.{1,90})$/i))) {
    return { type: 'learn-detail', subject: 'learning', value: match[1], prefix: 'You’re learning ' }
  }
  if ((match = line.match(/^i (?:do not|don['’]t|no longer) (?:like|love) (.{1,90}?)(?: anymore| any more)$/i)) ||
      (match = line.match(/^i no longer (?:like|love) (.{1,90})$/i))) {
    return { type: 'drop-personal', subject: 'taste ' + match[1], value: match[1] }
  }
  if ((match = line.match(/^i (?:really |also )?(like|love|enjoy|dislike|hate|don['’]t like|do not like) (.{1,90})$/i))) {
    const dislike = /^(?:dislike|hate|don|do not)/i.test(match[1])
    return { type: 'learn-personal', kind: dislike ? 'dislike' : 'like', subject: 'taste ' + match[2], value: match[2] }
  }
  if ((match = line.match(/^i prefer (.{1,90}?) (?:to|over) (.{1,75})$/i))) {
    return { type: 'learn-personal', kind: 'like', subject: 'preference over ' + match[2], value: match[1] }
  }
  if ((match = line.match(/^i(?:['’]m| am) (?:currently )?working on (.{1,100})$/i))) {
    return { type: 'learn-personal', kind: 'project', subject: 'current project', value: match[1] }
  }
  if ((match = line.match(/^i (?:usually|normally) (.{1,90})$/i))) {
    return { type: 'learn-personal', kind: 'routine', subject: 'usual routine', value: match[1] }
  }
  return null
}

export function restoreObservations(raw) {
  if (!Array.isArray(raw)) return []
  return raw.slice(-48).filter(o => typeof o?.key === 'string' && o.key.length <= 120 &&
    Number.isSafeInteger(o.count) && o.count > 0)
    .map(o => ({ key: o.key, count: Math.min(o.count, 9999) }))
}

export function observeCare(state, type, payload, remember) {
  let pattern, description
  if (type === 'feed') {
    const food = typeof payload.food === 'string' ? payload.food.trim().slice(0, 40) : ''
    pattern = food ? 'brings ' + food : 'feeds me'
    description = food ? 'brings me ' + food : 'brings me a snack'
  } else if (type === 'play') {
    pattern = 'plays'; description = 'starts a game with me'
  } else if (type === 'nap') {
    pattern = 'naps'; description = 'tucks me in for a nap'
  } else return
  const key = personKey(state.visitor, 'observed ' + pattern)
  const count = Math.min(9999, 1 + (state.observations.find(o => o.key === key)?.count ?? 0))
  state.observations = state.observations.filter(o => o.key !== key).slice(-47)
  state.observations.push({ key, count })
  const threshold = Number.isFinite(traits.observationsToRemember)
    ? Math.max(2, Math.round(traits.observationsToRemember)) : 3
  if (count < threshold) return
  const existing = state.memories.find(m => m.key === key)
  if (existing && existing.source !== 'observation') return
  remember(key, state.visitor + ' often ' + description + '.', {
    visitor: state.visitor, source: 'observation', kind: 'routine', evidence: count,
    confidence: Math.min(0.95, 0.5 + 0.05 * count),
  })
}
