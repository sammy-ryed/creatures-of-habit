import profile from '../pet/profile.js'
import * as projectHabits from '../pet/habits.js'
import { ACTIONS, choose, features, inspect, learn, restoreBrain } from './brain.js'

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

function restore(saved, at) {
  const raw = saved?.version === 1 ? saved : {}
  const history = (list, limit, key) => Array.isArray(list) ? list.slice(-limit)
    .filter(item => clean(item?.text) && clean(item?.[key]))
    .map(item => ({ [key]: clean(item[key], 60), text: clean(item.text, 1000), at: numeric(item.at, at) })) : []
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
      .slice(-80).map(m => ({ key: keyOf(m.key), value: cleanValue(m.value), at: numeric(m.at, at) })) : [],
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
  const favorite = original.match(/^(?:(?:please )?remember (?:that )?)?my favou?rite (.{1,40}?) is (.+)$/i)
  if (favorite) return { type: 'preference', subject: favorite[1], value: favorite[2] }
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
  const parsed = match(/^my name is\s+(.+)/i, 'visitor', 'name') ||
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
  const phrase = k => clean(profile.phrases[k], 1000) || '…'

  function append(list, item, limit) {
    list.push(item)
    if (list.length > limit) list.splice(0, list.length - limit)
  }
  function remember(key, value) {
    key = keyOf(key)
    if (!key || !validValue(value)) return
    state.memories = state.memories.filter(fact => fact.key !== key)
    append(state.memories, { key, value: cleanValue(value), at: now() }, 80)
  }
  function recall(key, fallback = undefined) {
    return state.memories.find(f => f.key === keyOf(key))?.value ?? fallback
  }
  function forget(key) {
    const before = state.memories.length
    state.memories = state.memories.filter(f => f.key !== keyOf(key))
    return before !== state.memories.length
  }
  function say(text, pose = state.pose, type = 'talk') {
    text = clean(text, 1000)
    if (!text) return null
    state.pose = clean(pose, 40) || 'idle'
    state.lastLine = text
    append(state.messages, { role: 'pet', text, at: now() }, 60)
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
    habits.onEvent({ ...payload, type }, {
      name: state.name, visitor: state.visitor, visitorKey: keyOf(state.visitor),
      remember, recall, forget, startFocus,
      say: text => { line = text }, pose: value => { pose = value },
    })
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
    if (state.focus && at >= state.focus.endsAt) {
      state.focus = null
      state.stats.sprints++
      remember('completed sprints', state.stats.sprints)
      return habit('focus-finished', { count: state.stats.sprints }) || say(phrase('finish'), 'excited', 'focus-finished')
    }
    const due = state.reminders.findIndex(item => item.dueAt <= at)
    if (due >= 0) {
      const [reminder] = state.reminders.splice(due, 1)
      return habit('reminder-due', { text: reminder.text }) || say('Paw on your shoulder. Time to ' + reminder.text + '!', 'happy', 'reminder-due')
    }
    if (state.sleepUntil && at >= state.sleepUntil) {
      state.sleepUntil = 0
      return habit('wake', {}) || say(phrase('wake'), 'idle', 'wake')
    }
    if (state.needs.fullness <= 35 && !state.sleepUntil && !state.focus &&
        (!state.lastHungerAt || at - state.lastHungerAt >= 30 * MINUTE)) {
      state.lastHungerAt = at
      return habit('hungry', {}) || say(phrase('hungry'), 'hungry', 'hungry')
    }
    return null
  }
  function brainAction(trigger, actionId) {
    const action = choose(state.brain, features(state, trigger, now()), random, actionId)
    if (action.id === 'play') play()
    if (action.id === 'nap') nap()
    return say(phrase(action.id), action.pose, 'brain:' + action.id)
  }
  function chatFallback(text) {
    if (/\b(hi|hello|hey|howdy)\b/i.test(text)) return say('Hi, ' + state.visitor + '! Got room for a tiny friend?', 'happy', 'chat')
    const lines = [
      'Tell me one thing to keep. Try “remember that my favorite snack is toast.”',
      'I’m listening with both tiny ears. We could play, or I can keep time while you focus.',
      'That sounds like something we should discuss over snacks.',
    ]
    return say(lines[state.messages.filter(m => m.role === 'user').length % lines.length], 'happy', 'chat')
  }
  function act(type, payload = {}) {
    if (type === 'tick') return tick()
    if (type === 'chat-fallback') return chatFallback(clean(payload.text, 1000))
    if (type === 'message' || type === 'chat') {
      const text = clean(payload.text, 1000)
      if (!text) return null
      if (payload.recordUser !== false) append(state.messages, { role: 'user', text, at: now() }, 60)
      if (type === 'message') return null
      const scripted = habit('chat', { text })
      if (scripted) return scripted
      const intent = chatIntent(text, habits.commands)
      if (intent) return act(intent.type, intent)
      if (clean(payload.reply)) return say(payload.reply, 'happy', 'chat')
      return payload.deferUnknown ? null : chatFallback(text)
    }
    if (type === 'reply') return say(payload.text, 'happy', 'chat')
    // Update care counters before calling participant logic so a custom line can
    // replace an action's response without accidentally disabling the action.
    let line
    let pose = 'idle'
    switch (type) {
      case 'feed':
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
        state.stats.taps++
        return habit(type, payload) || (profile.brain?.enabled === false
          ? say(phrase('wave'), 'happy', 'tap')
          : brainAction('tap', state.stats.taps === 1 ? 'wave' : undefined))
      case 'train':
        return brainAction('train', payload.action)
      case 'feedback': {
        const didLearn = typeof payload.positive === 'boolean' && learn(state.brain, payload.positive)
        line = didLearn ? phrase(payload.positive ? 'praised' : 'discouraged') : 'Try one of my reactions first. Then tell me what you thought!'
        pose = 'happy'; break
      }
      case 'reset-brain':
        state.brain = restoreBrain(null)
        line = 'Fresh start! What should we practice?'; break
      case 'visitor':
        state.visitor = clean(payload.name, 48) || 'Friend'
        line = 'Hello, ' + state.visitor + '. Pull up a pixel.'; pose = 'happy'; break
      case 'visitor-recall':
        line = 'I know you as ' + state.visitor + '.'; break
      case 'preference':
      case 'recall-preference': {
        const subject = keyOf(payload.subject)
        if (!subject) return null
        const key = keyOf(state.visitor) + ' · favorite ' + subject
        if (type === 'preference') {
          remember(key, clean(payload.value, 200))
          line = 'Saved for you, ' + state.visitor + '. Favorite ' + subject + ' is ' + recall(key) + '.'
        } else {
          const value = recall(key)
          line = value ? 'Your favorite ' + subject + ' is ' + value + '.' : 'I haven’t learned your favorite ' + subject + ' yet.'
        }
        pose = 'happy'; break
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
        remember('note: ' + note, note)
        line = 'Tucked away in my tiny brain: ' + note; pose = 'happy'; break
      }
      case 'forget': {
        const key = keyOf(payload.key)
        const favorite = key.match(/^my favou?rite (.+?)(?: is .+)?$/)
        const removed = forget(key) || forget('note: ' + key) ||
          (favorite && forget(keyOf(state.visitor) + ' · favorite ' + favorite[1]))
        line = removed ? 'Okay. I let that memory go.' : 'I couldn’t find that memory.'
        break
      }
      case 'recall': {
        const facts = state.memories.slice(-3).reverse().map(m => m.key.startsWith('note: ') ? m.value : m.key + ' = ' + m.value)
        line = facts.length ? 'I remember ' + facts.join(' · ') : 'My memory book is waiting for its first story.'
        break
      }
      case 'echo': line = clean(payload.text, 500); pose = 'happy'; break
      case 'status':
        line = state.needs.fullness <= 35 ? phrase('hungry') : state.needs.energy < 40 ? 'A little sleepy. Is it nap o’clock?' : 'Warm paws, good company. I’m doing pretty well.'
        break
      case 'help':
        line = 'Try “feed”, “my favorite snack is toast”, “what’s my favorite snack?”, or “remind me in 10 seconds to stretch”.'
        break
    }
    return habit(type, payload) || (line ? say(line, pose, type) : null)
  }
  return {
    state, act, get commands() { return habits.commands.map(({ id, label }) => ({ id, label })) },
    knowsIntent: text => Boolean(chatIntent(text, habits.commands)),
    inspectBrain: () => inspect(state.brain, features(state, 'train', now())),
    serialize: () => clone(state),
  }
}
