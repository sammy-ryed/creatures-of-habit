import profile from '../pet/profile.js'
import * as projectHabits from '../pet/habits.js'
import { ACTIONS, choose, features, inspect, learn, learnFromCare, restoreBrain } from './brain.js'
import { canActOnItsOwn, cleanTemperament, restoreFeelings, updateFeelings } from './feelings.js'
import { observeCare, personalIntent, personKey, restoreMemory, restoreObservations, sameVisitor } from './memory.js'
import { restoreTasks, taskIntent, runTaskAction, nextTaskDue } from './tasks.js'
import { restoreRemix, changeRemix, runRemix } from './remix.js'

export { ACTIONS }
const MINUTE = 60_000
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
const numeric = (n, fallback, lo = 0, hi = Number.MAX_SAFE_INTEGER) =>
  Number.isFinite(n) ? clamp(n, lo, hi) : fallback
const clean = (s, max = 240) => typeof s === 'string' ? s.trim().slice(0, max) : ''
const keyOf = s => clean(s, 120).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
const clone = data => JSON.parse(JSON.stringify(data))
const MAX_PNG = 3 * 1024 * 1024
const validPng = s => typeof s === 'string' && s.length <= MAX_PNG && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(s)
const validValue = v => typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)
const cleanValue = v => typeof v === 'string' ? clean(v, 400) : v
const replySources = ['local', 'groq', 'ollama']

function restore(saved, at) {
  const raw = saved?.version === 1 ? saved : {}
  const history = (list, limit, key) => Array.isArray(list) ? list.slice(-limit)
    .filter(item => clean(item?.text) && clean(item?.[key]))
    .map(item => ({
      [key]: clean(item[key], 60), text: clean(item.text, 1000), at: numeric(item.at, at),
      ...(key === 'role' && item.role === 'pet' && replySources.includes(item.source) ? { source: item.source } : {})
    })) : []
  const nameWasDefault = raw.name === raw.defaults?.name
  const skinWasDefault = raw.skin === raw.defaults?.skin
  return {
    version: 1,
    id: clean(raw.id, 100) || globalThis.crypto?.randomUUID?.() || 'pet-' + at.toString(36),
    defaults: { name: profile.name, skin: profile.skin },
    name: (!nameWasDefault && clean(raw.name, 48)) || profile.name,
    skin: (!skinWasDefault && clean(raw.skin, 100)) || profile.skin,
    customSkin: validPng(raw.customSkin?.src) ? { src: raw.customSkin.src, name: clean(raw.customSkin.name, 64) || 'Custom' } : null,
    visitor: clean(raw.visitor, 48) || 'Friend',
    pose: clean(raw.pose, 40) || 'idle',
    lastLine: clean(raw.lastLine, 1000) || profile.phrases.hello,
    needs: {
      fullness: numeric(raw.needs?.fullness, 74, 0, 100),
      energy: numeric(raw.needs?.energy, 83, 0, 100),
      joy: numeric(raw.needs?.joy, 78, 0, 100),
    },
    stats: Object.fromEntries(['feeds', 'plays', 'naps', 'sprints', 'taps']
      .map(k => [k, Math.floor(numeric(raw.stats?.[k], 0))])),
    memories: Array.isArray(raw.memories) ? raw.memories.filter(m => keyOf(m?.key) && validValue(m.value))
      .slice(-80).map(m => ({ key: keyOf(m.key), value: cleanValue(m.value), at: numeric(m.at, at), ...restoreMemory(m) })) : [],
    observations: restoreObservations(raw.observations),
    feelings: restoreFeelings(raw.feelings, at),
    temperament: cleanTemperament(raw.temperament),
    tasks: restoreTasks(raw.tasks),
    remix: restoreRemix(raw.remix),
    journal: history(raw.journal, 30, 'type'),
    messages: history(raw.messages, 60, 'role').filter(m => m.role === 'user' || m.role === 'pet'),
    brain: restoreBrain(raw.brain),
    focus: Number.isFinite(raw.focus?.endsAt) ? { endsAt: raw.focus.endsAt } : null,
    reminders: Array.isArray(raw.reminders) ? raw.reminders.slice(0, 12)
      .filter(item => Number.isFinite(item?.dueAt) && clean(item.text))
      .map(item => ({ dueAt: item.dueAt, text: clean(item.text, 200) })) : [],
    sleepUntil: numeric(raw.sleepUntil, 0),
    lastTickAt: numeric(raw.lastTickAt, at, 0, at),
    lastHungerAt: numeric(raw.lastHungerAt, 0, 0, at),
  }
}

function chatIntent(text, commands) {
  const t = keyOf(text).replace(/[.!?]+$/g, '')
  const original = clean(text, 500).replace(/[.!?]+$/g, '')
  const custom = commands.find(command => [command.label, ...(command.when || [])].some(s => keyOf(s) === t))
  if (custom) return { type: custom.id }
  const task = taskIntent(text)
  if (task) return task
  const personal = personalIntent(text)
  if (personal) return personal
  const favorite = original.match(/^(?:(?:please )?remember (?:that )?|actually[, ]+)?my favou?rite (.{1,40}?) is (.+)$/i)
  if (favorite && !text.trim().endsWith('?')) return { type: 'preference', subject: favorite[1], value: favorite[2] }
  const query = original.match(/^what(?: is|['’]s) my favou?rite (.{1,40})$/i)
  if (query) return { type: 'recall-preference', subject: query[1] }
  const reminder = original.match(/^(?:please )?remind me in (\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h)\s+to\s+(.+)$/i)
  if (reminder) {
    const unit = reminder[2].toLowerCase()[0]
    const multiplier = { s: 1, m: 60, h: 3600 }[unit]
    return { type: 'reminder', seconds: Number(reminder[1]) * multiplier, text: reminder[3] }
  }
  const match = (re, type, field) => {
    const m = clean(text, 500).match(re)
    return m ? { type, [field]: clean(m[1]?.replace(/[.!?]+$/g, '')) } : null
  }
  const parsed = match(/^(?:my name is|call me)\s+(.+)/i, 'visitor', 'name') ||
    match(/^(?:please\s+)?remember(?: that)?\s+(.+)/i, 'note', 'text') ||
    match(/^forget\s+(.+)/i, 'forget', 'key') ||
    match(/^say\s+(.+)/i, 'echo', 'text')
  if (parsed) return parsed
  if (/^(?:what do you remember|what did (?:i|you) (?:say|tell you)|what are your memories|memories|show memory|what is my name|what's my name)/.test(t)) {
    return { type: /my name/.test(t) ? 'visitor-recall' : 'recall' }
  }
  if (/^(?:feed|eat|have a snack|give (?:you )?(?:a )?(?:snack|treat|food))\b/.test(t)) return { type: 'feed' }
  if (/^(?:play|let['’]?s play)\b/.test(t)) return { type: 'play' }
  if (/^(?:nap|sleep|take a nap)\b/.test(t)) return { type: 'nap' }
  if (/^wake\b/.test(t)) return { type: 'wake' }
  if (/^(?:start (?:a )?(?:focus|timer)|focus)\b/.test(t)) {
    const time = t.match(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m)\b/)
    return { type: 'focus', seconds: time ? Number(time[1]) * (/^s/.test(time[2]) ? 1 : 60) : undefined }
  }
  if (/^(?:how are you|are you hungry|status|how do you feel)/.test(t)) return { type: 'status' }
  if (/^(?:help|what can you do|commands)$/.test(t)) return { type: 'help' }
  return null
}

export function createPet({ saved, now = Date.now, random = Math.random, habits = projectHabits } = {}) {
  const state = restore(saved ? clone(saved) : null, now())
  updateFeelings(state, now())
  const phrase = k => clean(profile.phrases[k], 1000) || '…'

  function append(list, item, limit) {
    list.push(item)
    if (list.length > limit) list.splice(0, list.length - limit)
  }
  function remember(key, value, details = {}) {
    key = keyOf(key)
    if (!key || !validValue(value)) return
    state.memories = state.memories.filter(fact => fact.key !== key)
    append(state.memories, { key, value: cleanValue(value), at: now(), ...restoreMemory({ key, ...details }) }, 80)
  }
  function recall(key, fallback = undefined) {
    return state.memories.find(f => f.key === keyOf(key))?.value ?? fallback
  }
  const visibleFact = fact => !fact.visitor || sameVisitor(fact.visitor, state.visitor)
  const personalDetails = kind => ({ visitor: state.visitor, source: 'conversation', kind })
  function ownFacts(kind) {
    return state.memories.filter(fact => sameVisitor(fact.visitor, state.visitor) && (!kind || fact.kind === kind))
  }
  function forget(key) {
    const before = state.memories.length
    state.memories = state.memories.filter(f => f.key !== keyOf(key))
    state.observations = state.observations.filter(o => o.key !== keyOf(key))
    return before !== state.memories.length
  }
  function say(text, pose = state.pose, type = 'talk', source = 'local') {
    text = clean(text, 1000)
    if (!text) return null
    state.pose = clean(pose, 40) || 'idle'
    state.lastLine = text
    append(state.messages, { role: 'pet', text, at: now(), source }, 60)
    append(state.journal, { type, text, at: now() }, 30)
    return { text, pose: state.pose }
  }
  function startFocus(seconds = 25 * 60) {
    const duration = numeric(seconds, 25 * 60, 1, 24 * 3600)
    state.focus = { endsAt: now() + duration * 1000 }
  }
  function habit(type, payload) {
    let line
    let pose = state.pose
    const event = { ...payload, type }
    const helpers = {
      name: state.name, visitor: state.visitor, visitorKey: keyOf(state.visitor),
      feelings: { label: state.feelings.label, valence: state.feelings.valence, arousal: state.feelings.arousal, trust: state.feelings.trust },
      remember, recall, forget, startFocus,
      addTask: (title, options = {}) => runTaskAction(state, 'task-add', { ...options, title }, now())?.task ?? null,
      say: text => { line = text }, pose: value => { pose = value },
    }
    if (!runRemix(state.remix, event, helpers)) habits.onEvent(event, helpers)
    if (line) return say(line, pose, type)
    state.pose = pose
    return null
  }
  function adjust(changes) {
    for (const [key, delta] of Object.entries(changes)) state.needs[key] = clamp(state.needs[key] + delta, 0, 100)
  }
  function play() {
    state.sleepUntil = 0
    adjust({ joy: 16, energy: -8, fullness: -5 })
    state.stats.plays++
  }
  function nap() {
    state.sleepUntil = now() + 6 * MINUTE
    adjust({ energy: 7 })
    state.stats.naps++
  }
  function tick() {
    const at = now()
    if (at < state.lastTickAt) state.lastTickAt = at
    const minutes = Math.min(480, Math.floor((at - state.lastTickAt) / MINUTE))
    if (minutes > 0) {
      const sleeping = clamp((Math.min(at, state.sleepUntil) - state.lastTickAt) / MINUTE, 0, minutes)
      adjust({ fullness: -0.65 * minutes, joy: -0.35 * minutes, energy: 1.5 * sleeping - 0.35 * (minutes - sleeping) })
      state.lastTickAt = at - ((at - state.lastTickAt) % MINUTE)
    }
    updateFeelings(state, at)
    if (state.focus && at >= state.focus.endsAt) {
      state.focus = null
      state.stats.sprints++
      updateFeelings(state, at, 'focus-finished')
      remember('completed sprints', state.stats.sprints)
      return habit('focus-finished', { count: state.stats.sprints }) || say(phrase('finish'), 'excited', 'focus-finished')
    }
    const due = state.reminders.findIndex(item => item.dueAt <= at)
    if (due >= 0) {
      const [reminder] = state.reminders.splice(due, 1)
      return habit('reminder-due', { text: reminder.text }) || say('Paw on your shoulder. Time to ' + reminder.text + '!', 'happy', 'reminder-due')
    }
    const dueTask = nextTaskDue(state, at)
    if (dueTask) return habit(dueTask.type, { task: dueTask.task }) || say(dueTask.text, dueTask.pose, dueTask.type)
    if (state.sleepUntil && at >= state.sleepUntil) {
      state.sleepUntil = 0
      updateFeelings(state, at)
      return habit('wake', {}) || say(phrase('wake'), 'idle', 'wake')
    }
    if (minutes && profile.brain?.enabled !== false && state.needs.fullness > 35 && canActOnItsOwn(state, at)) {
      state.feelings.lastImpulse = at
      return habit('quiet', {}) || brainAction('quiet')
    }
    if (state.needs.fullness <= 35 && !state.sleepUntil && !state.focus &&
        (!state.lastHungerAt || at - state.lastHungerAt >= 30 * MINUTE)) {
      state.lastHungerAt = at
      return habit('hungry', {}) || say(phrase('hungry'), 'hungry', 'hungry')
    }
    return null
  }
  function brainAction(trigger, actionId) {
    const at = now()
    const naturalContext = trigger === 'tap' || trigger === 'quiet' ? { at, visitor: keyOf(state.visitor) } : null
    const action = choose(state.brain, features(state, trigger, at), random, actionId, naturalContext)
    if (action.id === 'play') play()
    if (action.id === 'nap') nap()
    updateFeelings(state, now())
    return say(phrase(action.id), action.pose, 'brain:' + action.id)
  }
  function chatFallback(text) {
    if (/\b(hi|hello|hey|howdy)\b/i.test(text)) {
      const project = ownFacts('project').at(-1)
      const like = ownFacts('like').at(-1)
      const line = project ? 'How is ' + project.value + ' going?' : like ? 'Find any time for ' + like.value + ' lately?' : 'Got room for a tiny friend?'
      return say('Hi, ' + state.visitor + '! ' + line, 'happy', 'chat')
    }
    const lines = [
      'Tell me something you love. I keep little things like that.',
      'I’m listening with both tiny ears. We could play, or I can keep time while you focus.',
      'That sounds like something we should discuss over snacks.',
    ]
    return say(lines[state.messages.filter(m => m.role === 'user').length % lines.length], 'happy', 'chat')
  }
  function act(type, payload = {}) {
    if (type === 'tick') return tick()
    updateFeelings(state, now())
    if (type === 'chat-fallback') return chatFallback(clean(payload.text, 1000))
    if (type === 'message' || type === 'chat') {
      // A key pasted into chat should never reach the notebook, a custom
      // habit, the conversation log or an already-connected model.
      if (typeof payload.text === 'string' && /gsk_[A-Za-z0-9]{20,}/.test(payload.text)) {
        return say('That looks like a Groq API key. Open Pet chat → Connect Groq in the desktop habitat and paste it there.', 'idle', 'chat')
      }
      const text = clean(payload.text, 1000)
      if (!text) return null
      if (payload.recordUser !== false) append(state.messages, { role: 'user', text, at: now() }, 60)
      if (type === 'message') return null
      const scripted = habit('chat', { text })
      if (scripted) { updateFeelings(state, now(), 'chat'); return scripted }
      const intent = chatIntent(text, habits.commands)
      if (intent) return act(intent.type, intent)
      updateFeelings(state, now(), 'chat')
      if (clean(payload.reply)) return say(payload.reply, 'happy', 'chat')
      return payload.deferUnknown ? null : chatFallback(text)
    }
    if (type === 'reply') return say(payload.text, 'happy', 'chat', replySources.includes(payload.source) ? payload.source : 'local')
    if (['remix-save', 'remix-remove', 'remix-import'].includes(type)) {
      return say(changeRemix(state.remix, type, payload), 'happy', type)
    }
    const taskResult = runTaskAction(state, type, payload, now())
    if (taskResult) {
      updateFeelings(state, now(), taskResult.type)
      return habit(taskResult.type, { task: taskResult.task }) || say(taskResult.text, taskResult.pose, taskResult.type)
    }
    // Update care counters before calling participant logic so a custom line can
    // replace an action's response without accidentally disabling the action.
    let line
    let pose = 'idle'
    switch (type) {
      case 'feed':
        learnFromCare(state.brain, 'feed', keyOf(state.visitor), now())
        state.sleepUntil = 0
        adjust({ fullness: 23, joy: 5 })
        state.stats.feeds++
        if (clean(payload.food)) remember('last snack', clean(payload.food, 60))
        line = phrase('fed'); pose = 'excited'; break
      case 'play':
        play()
        line = phrase('play'); pose = 'excited'; break
      case 'nap':
        nap()
        line = phrase('nap'); pose = 'sleepy'; break
      case 'wake':
        state.sleepUntil = 0
        line = phrase('wake'); break
      case 'tap':
        learnFromCare(state.brain, 'tap', keyOf(state.visitor), now())
        state.stats.taps++
        updateFeelings(state, now(), 'tap')
        return habit(type, payload) || (profile.brain?.enabled === false
          ? say(phrase('wave'), 'happy', 'tap')
          : brainAction('tap', state.stats.taps === 1 ? 'wave' : undefined))
      case 'train':
        return brainAction('train', payload.action)
      case 'feedback': {
        const didLearn = typeof payload.positive === 'boolean' && learn(state.brain, payload.positive)
        if (didLearn) updateFeelings(state, now(), payload.positive ? 'praise' : 'discourage')
        line = didLearn ? phrase(payload.positive ? 'praised' : 'discouraged') : 'Try one of my reactions first. Then tell me what you thought!'
        pose = didLearn && !payload.positive ? 'annoyed' : 'happy'; break
      }
      case 'reset-brain':
        state.brain = restoreBrain(null)
        line = 'Fresh start! What should we practice?'; break
      case 'temperament-set':
        state.temperament = payload.reset ? {} : { ...state.temperament, ...cleanTemperament(payload) }
        line = 'I’ll grow into those little quirks.'; break
      case 'visitor': {
        state.visitor = clean(payload.name, 48) || 'Friend'
        const prior = ownFacts('like').at(-1)
        line = 'Hello, ' + state.visitor + (prior ? '. I remember you like ' + prior.value + '.' : '. Pull up a pixel.')
        updateFeelings(state, now(), 'chat')
        pose = 'happy'; break
      }
      case 'visitor-recall':
        line = 'I know you as ' + state.visitor + '.'; break
      case 'preference':
      case 'recall-preference': {
        const subject = keyOf(payload.subject)
        if (!subject) return null
        const key = keyOf(state.visitor) + ' · favorite ' + subject
        if (type === 'preference') {
          remember(key, clean(payload.value, 200), personalDetails('favorite'))
          line = 'Saved for you, ' + state.visitor + '. Favorite ' + subject + ' is ' + recall(key) + '.'
        } else {
          const value = recall(key)
          line = value ? 'Your favorite ' + subject + ' is ' + value + '.' : 'I haven’t learned your favorite ' + subject + ' yet.'
        }
        pose = 'happy'; break
      }
      case 'learn-personal': {
        const value = clean(payload.value, 140)
        if (!value || !clean(payload.subject)) return null
        remember(personKey(state.visitor, payload.subject), value, personalDetails(payload.kind))
        const lines = {
          like: 'You like ' + value + '. I’ll keep that in mind.',
          dislike: 'I’ll remember ' + value + ' isn’t your thing.',
          project: 'You’re working on ' + value + '. Tell me how it goes.',
          routine: 'So you usually ' + value + '. I’ll remember.',
        }
        updateFeelings(state, now(), 'chat')
        line = lines[payload.kind]; pose = 'happy'; break
      }
      case 'learn-detail':
      case 'recall-detail': {
        const key = personKey(state.visitor, payload.subject)
        if (type === 'learn-detail') {
          remember(key, clean(payload.value, 140), personalDetails('detail'))
          updateFeelings(state, now(), 'chat')
        }
        const value = recall(key)
        line = value ? clean(payload.prefix, 60) + ' ' + value + '.' : 'I haven’t learned that about you yet.'
        pose = 'happy'; break
      }
      case 'drop-personal': {
        const subject = ownFacts().find(f => (f.kind === 'like' || f.kind === 'dislike') && keyOf(f.value) === keyOf(payload.value))
        forget(subject?.key ?? personKey(state.visitor, payload.subject))
        line = 'Okay. I let that preference go.'; break
      }
      case 'recall-personal': {
        const facts = ownFacts(payload.kind).slice(-4)
        const values = facts.map(f => String(f.value)).join(', ')
        const lines = { like: 'You like ', dislike: 'You dislike ', project: 'You’re working on ' }
        line = !facts.length ? 'I haven’t learned that about you yet.'
          : payload.kind === 'routine' ? facts.map(f => f.source === 'observation' ? f.value : 'You usually ' + f.value + '.').join(' ')
          : (lines[payload.kind] || '') + values + '.'
        break
      }
      case 'edit-memory': {
        const fact = state.memories.find(item => item.key === keyOf(payload.key) && visibleFact(item))
        if (!fact || !validValue(payload.value) || payload.value === '') { line = 'I couldn’t update that memory.'; break }
        const taste = fact.key.startsWith(personKey(state.visitor, 'taste ') + ' ') &&
          (fact.kind === 'like' || fact.kind === 'dislike') && typeof payload.value === 'string'
        const newKey = taste ? personKey(state.visitor, 'taste ' + payload.value) : fact.key
        if (newKey !== fact.key) forget(fact.key)
        remember(newKey, payload.value, { ...fact, confidence: 1, source: 'manual' })
        line = 'Thanks for the correction. I’ll remember that.'; break
      }
      case 'skin':
        if (!clean(payload.id, 100)) return null
        if (payload.customPng !== undefined) {
          if (!validPng(payload.customPng)) return null
          state.customSkin = { src: payload.customPng, name: clean(payload.customName, 64) || 'Custom' }
        }
        state.skin = clean(payload.id, 100)
        line = 'New look. Same little me.'; pose = 'happy'; break
      case 'rename':
        if (!clean(payload.name, 48)) return null
        state.name = clean(payload.name, 48)
        line = state.name + '. Has a nice ring to it.'; pose = 'happy'; break
      case 'focus':
        startFocus(payload.seconds)
        line = phrase('focus'); pose = 'sleepy'; break
      case 'cancel-focus':
        state.focus = null
        line = 'Timer tucked away. We can try again anytime.'; break
      case 'reminder': {
        const text = clean(payload.text, 200)
        if (!text) return null
        if (state.reminders.length >= 12) {
          line = 'Twelve reminders in these tiny paws! Let one ring before adding another.'
        } else {
          const seconds = numeric(payload.seconds, 60, 1, 7 * 24 * 3600)
          state.reminders.push({ text, dueAt: now() + seconds * 1000 })
          state.reminders.sort((a, b) => a.dueAt - b.dueAt)
          line = 'I’ll remind you to ' + text + '.'
        }
        break
      }
      case 'note': {
        const note = clean(payload.text, 400)
        if (!note) return null
        remember(personKey(state.visitor, 'note: ' + note), note, { visitor: state.visitor, source: 'manual', kind: 'note' })
        line = 'Tucked away in my tiny brain: ' + note; pose = 'happy'; break
      }
      case 'forget': {
        const key = keyOf(payload.key)
        const favorite = key.match(/^my favou?rite (.+?)(?: is .+)?$/)
        const personal = personalIntent(key.replace(/^that /, ''))
        const keys = [key, 'note: ' + key, personKey(state.visitor, 'note: ' + key)]
        if (favorite) keys.push(personKey(state.visitor, 'favorite ' + favorite[1]))
        if (personal?.subject) keys.push(personKey(state.visitor, personal.subject))
        const fact = state.memories.find(f => visibleFact(f) && (keys.includes(f.key) ||
          (personal?.value && sameVisitor(f.visitor, state.visitor) && personal.kind === f.kind && keyOf(personal.value) === keyOf(f.value))))
        const removed = fact && forget(fact.key)
        line = removed ? 'Okay. I let that memory go.' : 'I couldn’t find that memory.'
        break
      }
      case 'recall': {
        const facts = state.memories.filter(visibleFact).slice(-3).reverse().map(m =>
          m.kind === 'note' || m.key.startsWith('note: ') || m.source === 'observation' ? m.value : m.key + ' = ' + m.value)
        line = facts.length ? 'I remember ' + facts.join(' · ') : 'My memory book is waiting for its first story.'
        break
      }
      case 'echo': line = clean(payload.text, 500); pose = 'happy'; break
      case 'status':
        line = 'I feel ' + state.feelings.label.toLowerCase() + '. ' + state.feelings.reason
        break
      case 'help':
        line = 'Try “feed”, “my favorite snack is toast”, “what’s my favorite snack?”, or “remind me in 10 seconds to stretch”.'
        break
    }
    updateFeelings(state, now(), type)
    observeCare(state, type, payload, remember)
    return habit(type, payload) || (line ? say(line, pose, type) : null)
  }
  return {
    state, act, get commands() { return habits.commands.map(({ id, label }) => ({ id, label })) },
    knowsIntent: text => Boolean(chatIntent(text, habits.commands)),
    inspectBrain: () => inspect(state.brain, features(state, 'train', now())),
    serialize: () => clone(state),
  }
}
