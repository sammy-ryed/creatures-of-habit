import defaults from '../pet/remix.js'

export const triggers = {
  tap: 'I tap my pet', feed: 'I feed my pet', play: 'We play', nap: 'My pet naps',
  hungry: 'My pet gets hungry', wake: 'My pet wakes up', chat: 'I say a phrase',
  'focus-finished': 'A focus timer ends', 'task-completed': 'I finish a task',
}
export const poses = ['idle', 'excited', 'sleepy', 'annoyed']
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const normalize = value => text(value, 160).normalize('NFKC').toLowerCase().replace(/[.!?]+$/, '').trim()
const maxRules = 24

function ruleFrom(raw) {
  if (!raw || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(raw.id) || typeof raw.id !== 'string') return null
  if (!Object.hasOwn(triggers, raw.trigger) || !text(raw.name, 42) || !text(raw.reply, 220)) return null
  if (raw.trigger === 'chat' && !normalize(raw.phrase)) return null
  const every = Number(raw.every ?? 1)
  if (!Number.isInteger(every) || every < 1 || every > 100) return null
  const effect = raw.effect ?? 'none'
  if (!['none', 'timer', 'task'].includes(effect)) return null
  const seconds = Number(raw.seconds ?? 10)
  if (effect === 'timer' && (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400)) return null
  if (effect === 'task' && !text(raw.task, 140)) return null
  return {
    id: raw.id, name: text(raw.name, 42), trigger: raw.trigger, phrase: text(raw.phrase, 100),
    every, reply: text(raw.reply, 220), pose: poses.includes(raw.pose) ? raw.pose : 'idle',
    effect, seconds: effect === 'timer' ? seconds : 10, task: effect === 'task' ? text(raw.task, 140) : '',
  }
}
const baseline = defaults.map(ruleFrom).filter(Boolean).slice(0, maxRules)

export function listHabits(remix) {
  const local = remix?.custom || []
  const muted = new Set([...(remix?.muted || []), ...local.map(rule => rule.id)])
  return [...local, ...baseline.filter(rule => !muted.has(rule.id))].slice(0, maxRules)
}

export function restoreRemix(raw) {
  const custom = Array.isArray(raw?.custom) ? raw.custom.map(ruleFrom).filter(Boolean).slice(0, maxRules) : []
  const muted = Array.isArray(raw?.muted) ? raw.muted.filter(id => baseline.some(rule => rule.id === id)) : []
  const counters = Array.isArray(raw?.counters) ? raw.counters.filter(row => row && typeof row.visitor === 'string'
    && typeof row.id === 'string' && Number.isSafeInteger(row.hits) && row.hits >= 0).slice(-240) : []
  return { custom, muted, counters }
}

export function changeRemix(remix, type, payload) {
  if (type === 'remix-remove') {
    remix.custom = remix.custom.filter(rule => rule.id !== payload.id)
    if (baseline.some(rule => rule.id === payload.id) && !remix.muted.includes(payload.id)) remix.muted.push(payload.id)
    remix.counters = remix.counters.filter(row => row.id !== payload.id)
    return 'I tucked that habit away.'
  }
  const incoming = type === 'remix-import' ? payload.rules : [payload.rule]
  if (!Array.isArray(incoming) || !incoming.length || incoming.length > maxRules) throw new Error('Choose 1–24 habits.')
  const rules = incoming.map(ruleFrom)
  if (rules.some(rule => !rule)) throw new Error('A habit needs a name, a trigger and a valid reaction.')
  const ids = new Set(rules.map(rule => rule.id))
  if (ids.size !== rules.length) throw new Error('Each habit needs a unique ID.')
  if (new Set([...listHabits(remix).map(rule => rule.id), ...ids]).size > maxRules) throw new Error('The pet can hold 24 custom habits.')
  remix.custom = [...rules, ...remix.custom.filter(rule => !ids.has(rule.id))]
  remix.muted = remix.muted.filter(id => !ids.has(id))
  remix.counters = remix.counters.filter(row => !ids.has(row.id))
  return rules.length === 1 ? 'New habit learned. ' + rules[0].name + '!' : 'I learned ' + rules.length + ' habits.'
}

export function runRemix(remix, event, pet) {
  let chosen
  for (const rule of listHabits(remix)) {
    if (rule.trigger !== event.type || (rule.trigger === 'chat' && normalize(rule.phrase) !== normalize(event.text))) continue
    let counter = remix.counters.find(row => row.id === rule.id && row.visitor === pet.visitorKey)
    if (!counter) {
      counter = { id: rule.id, visitor: pet.visitorKey, hits: 0 }
      remix.counters.push(counter)
      if (remix.counters.length > 240) remix.counters.shift()
    }
    counter.hits++
    if (!chosen && counter.hits % rule.every === 0) chosen = { rule, hits: counter.hits }
  }
  if (!chosen) return false
  const { rule, hits } = chosen
  if (rule.effect === 'timer') pet.startFocus(rule.seconds)
  const missedTask = rule.effect === 'task' && !pet.addTask(rule.task)
  const values = { pet: pet.name, visitor: pet.visitor, count: String(hits) }
  pet.pose(rule.pose)
  const line = rule.reply.replace(/\{(pet|visitor|count)\}/g, (_, key) => values[key])
  pet.say(missedTask ? line + ' I couldn’t add that task. Check my notebook.' : line)
  return true
}
