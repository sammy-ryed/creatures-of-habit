import templates from '../pet/tasks.js'

export const taskTemplates = templates
const MAX_TASKS = 120
const MAX_INTERVAL = 366 * 24 * 3600
const units = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }
const durationPattern = '(\\d+(?:\\.\\d+)?)\\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)'
const suffix = new RegExp('^(.+?)\\s+(?:due\\s+)?(in|every)\\s+' + durationPattern + '$', 'i')
const recurring = new RegExp('^remind me every\\s+' + durationPattern + '\\s+to\\s+(.+)$', 'i')
const dailyPeriods = { daily: 86400, 'every day': 86400, weekly: 604800, 'every week': 604800 }

const clean = (s, max = 160) => typeof s === 'string' ? s.trim().slice(0, max) : ''
const key = s => clean(s).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
const validDate = n => Number.isSafeInteger(n) && n >= 0
const validInterval = n => Number.isFinite(n) && n >= 1 && n <= MAX_INTERVAL
const duration = (n, unit) => Number(n) * units[unit[0].toLowerCase()]
const ownerKey = state => key(state.visitor) || 'friend'
const info = text => ({ type: 'task-info', text, pose: 'idle' })

export function restoreTasks(raw) {
  if (!Array.isArray(raw)) return []
  const restored = []
  const ids = new Set()
  for (const item of raw) {
    const id = clean(item?.id, 80)
    if (!id || !clean(item.title) || !key(item.owner) || ids.has(id)) continue
    ids.add(id)
    const dueAt = validDate(item.dueAt) ? item.dueAt : null
    restored.push({
      id, title: clean(item.title), owner: key(item.owner),
      status: item.status === 'done' ? 'done' : 'open',
      createdAt: validDate(item.createdAt) ? item.createdAt : 0,
      dueAt, repeatSeconds: dueAt !== null && validInterval(item.repeatSeconds) ? item.repeatSeconds : 0,
      notifiedFor: validDate(item.notifiedFor) ? item.notifiedFor : null,
      completedAt: validDate(item.completedAt) ? item.completedAt : null,
      completions: Number.isSafeInteger(item.completions) && item.completions > 0 ? item.completions : 0,
      templateId: clean(item.templateId, 60),
    })
    if (restored.length === MAX_TASKS) break
  }
  return restored
}

export function visitorTasks(state) {
  return state.tasks.filter(task => task.owner === ownerKey(state)).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1
    if (a.status === 'done') return b.completedAt - a.completedAt
    return (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) || a.createdAt - b.createdAt
  })
}

// Keep the unrecognized conversation available to the rest of the pet engine.
export function taskIntent(message) {
  const text = clean(message, 500).replace(/[.!?]+$/, '').replace(/^please\s+/i, '').trim()
  const preset = templates.find(item => [item.label, ...(item.triggers ?? [])].some(t => key(t) === key(text)))
  if (preset) return { type: 'task-preset', id: preset.id }
  if (/^(?:(?:show|list)(?: me)?(?: all)? |what (?:are|is) )?(?:my |the )?(?:tasks|to-?dos|to-?do list|task list)(?: please)?$/i.test(text)
    || /^(?:what(?: is|['’]s) on my (?:task |to-?do )?list|what tasks do i have|do i have any tasks)$/i.test(text))
    return { type: 'task-list' }
  if (/^(?:what(?:['’]s| is) next|next task|what should i do next)$/i.test(text)) return { type: 'task-next' }
  const repeating = text.match(recurring)
  if (repeating) return { type: 'task-add', title: repeating[3], repeatSeconds: duration(repeating[1], repeating[2]) }
  const regular = text.match(/^remind me (daily|every day|weekly|every week) to (.+)$/i)
  if (regular) return { type: 'task-add', title: regular[2], repeatSeconds: dailyPeriods[key(regular[1])] }
  const add = text.match(/^(?:add|create|make)\s+(?:(?:a|an|new)\s+)*(?:task|to-?do)\b[\s:–-]*(?:to\s+|called\s+)?(.+)$/i)
    || text.match(/^add\s+(.+?)\s+to my (?:tasks|task list|to-?dos|to-?do list)$/i)
    || text.match(/^(?:to-?do|task)\s*:\s*(.+)$/i)
    || text.match(/^i need to\s+(.+)$/i)
  if (add) return { type: 'task-add', title: add[1] }
  const remove = text.match(/^(?:remove|cancel|delete|forget) (?:my |the )?(?:task|to-?do)\s*[:#]?\s+(.+)$/i)
  if (remove) return { type: 'task-remove', reference: remove[1] }
  const done = text.match(/^mark (.+?) (?:as )?(?:done|complete|finished)$/i)
    || text.match(/^(?:complete|finish|i finished|done with)\s+(.+)$/i)
    || text.match(/^(.+?) is done$/i)
  return done ? { type: 'task-complete', reference: done[1] } : null
}

// A clock time without a day means the next matching local time.
function delayAtClock(match, at) {
  const [, , day, hourText, minuteText, meridianText] = match
  const meridian = (meridianText || '').toLowerCase()
  let hour = Number(hourText)
  const minute = Number(minuteText ?? 0)
  if (minute > 59 || (meridian ? hour < 1 || hour > 12 : hour > 23)) return NaN
  if (meridian) hour = hour % 12 + (meridian === 'pm' ? 12 : 0)
  const point = new Date(at)
  if (day?.toLowerCase() === 'tomorrow') point.setDate(point.getDate() + 1)
  point.setHours(hour, minute, 0, 0)
  if (!day && point <= at) point.setDate(point.getDate() + 1)
  return (point.getTime() - at) / 1000
}

function parseSchedule(payload, at) {
  let title = clean(payload.title, 300)
  let { delaySeconds, repeatSeconds } = payload
  if (delaySeconds == null && repeatSeconds == null) {
    const match = title.match(suffix)
    const regular = title.match(/^(.+?)\s+(daily|every day|weekly|every week)$/i)
    const clock = title.match(/^(.+?)\s+(?:due\s+)?(?:(today|tomorrow)\s+)?at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i)
    if (match) {
      title = match[1].trim()
      const seconds = duration(match[3], match[4])
      if (match[2].toLowerCase() === 'in') delaySeconds = seconds
      else repeatSeconds = seconds
    } else if (regular) {
      title = regular[1].trim()
      repeatSeconds = dailyPeriods[key(regular[2])]
    } else if (clock) {
      title = clock[1].trim()
      delaySeconds = delayAtClock(clock, at)
      if (!Number.isFinite(delaySeconds) || delaySeconds <= 0) return { error: 'Pick a future clock time, like “tomorrow at 4:30 pm”.' }
    }
  }
  if (!title) return { error: 'Give the task a name I can put in my notebook.' }
  if (title.length > 160) return { error: 'Could you give that task a shorter name? I have space for 160 characters.' }
  const invalid = [delaySeconds, repeatSeconds].some(s => s != null && !validInterval(s))
  if (invalid) return { error: 'Choose a delay between one second and a year.' }
  return { title, delaySeconds: delaySeconds ?? repeatSeconds ?? 0, repeatSeconds: repeatSeconds ?? 0 }
}

function lookup(state, payload, includeDone) {
  const mine = visitorTasks(state)
  if (payload.id) return mine.find(task => task.id === payload.id) || 'I couldn’t find that task on your list.'
  const term = key(payload.reference).replace(/^(?:(?:my|the) )?(?:task|to-do)\s+/, '')
  if (/^#?\d+$/.test(term)) return mine[Number(term.replace('#', '')) - 1] || 'That number isn’t in your task list.'
  const options = includeDone ? mine : mine.filter(t => t.status === 'open')
  if (/^(it|that|that one|this one)$/.test(term)) return options.length === 1 ? options[0] : 'Which task? Give me its name or its number from “my tasks”.'
  if (!term) return 'Which task? Give me its name or its number from “my tasks”.'
  const exact = options.find(t => key(t.title) === term)
  if (exact) return exact
  const matches = options.filter(t => key(t.title).includes(term))
  if (matches.length === 1) return matches[0]
  if (matches.length > 1) return 'More than one task matches. Try its full name or the number from “my tasks”.'
  return 'I couldn’t find an open task with that name. Ask “my tasks” to see your list.'
}

function describe(task, index) {
  const mark = task.status === 'done' ? ' ✓' : ''
  return (index + 1) + '. ' + task.title + mark
}

function reply(state, task, type, fallback, phrase, defaultPose) {
  const preset = templates.find(item => item.id === task.templateId)
  const words = { title: task.title, visitor: state.visitor, count: String(task.completions) }
  const pattern = clean(preset?.[phrase], 480) || fallback
  const text = pattern.replace(/\{(title|visitor|count)\}/g, (_, field) => words[field])
  const pose = phrase === 'dueLine' ? preset?.duePose : phrase === 'doneLine' ? preset?.donePose : null
  return { type, text, pose: clean(pose, 30) || defaultPose, task }
}

function addTask(state, payload, at, preset) {
  const schedule = parseSchedule(payload, at)
  if (schedule.error) return info(schedule.error)
  const mine = visitorTasks(state)
  if (mine.some(t => t.status === 'open' && key(t.title) === key(schedule.title))) return info('“' + schedule.title + '” is already on your list.')
  if (state.tasks.length >= MAX_TASKS) {
    const oldest = mine.filter(t => t.status === 'done').at(-1)
    if (!oldest) return info('My notebook is full. Remove a task to make some room.')
    state.tasks.splice(state.tasks.indexOf(oldest), 1)
  }
  const task = {
    id: globalThis.crypto.randomUUID(), title: schedule.title, owner: ownerKey(state),
    createdAt: at, dueAt: schedule.delaySeconds ? at + Math.round(schedule.delaySeconds * 1000) : null,
    repeatSeconds: schedule.repeatSeconds, status: 'open', notifiedFor: null,
    completedAt: null, completions: 0, templateId: preset?.id ?? '',
  }
  state.tasks.push(task)
  return reply(state, task, 'task-added', 'I’ve penciled in “{title}”.', 'addedLine', 'happy')
}

function currentOccurrence(task, at) {
  const period = Math.round(task.repeatSeconds * 1000)
  if (!period || at < task.dueAt) return task.dueAt
  return task.dueAt + Math.floor((at - task.dueAt) / period) * period
}

export function runTaskAction(state, type, payload, at) {
  if (type === 'task-preset') {
    const preset = templates.find(t => t.id === payload.id)
    return preset ? addTask(state, preset, at, preset) : info('That task card isn’t in my notebook.')
  }
  if (type === 'task-add') return addTask(state, payload, at)
  if (type === 'task-list' || type === 'task-next') {
    const mine = visitorTasks(state)
    if (type === 'task-next') {
      const next = mine.find(t => t.status === 'open')
      return info(next ? 'Next on your list: ' + next.title + '.' : 'Your paws are free. No open tasks.')
    }
    if (!mine.length) return info('A fresh page! Say “add task water the fern in 10 minutes”.')
    const preview = mine.slice(0, 6).map(describe).join(' · ')
    return info(mine.length > 6 ? preview + ' · Open Tasks to see all ' + mine.length + '.' : preview)
  }
  if (type !== 'task-complete' && type !== 'task-remove') return null
  const found = lookup(state, payload, type === 'task-remove')
  if (typeof found === 'string') return info(found)
  if (type === 'task-remove') {
    state.tasks.splice(state.tasks.indexOf(found), 1)
    return reply(state, found, 'task-removed', 'I’ve taken “{title}” off your list.', 'removedLine', 'idle')
  }
  if (found.status === 'done') return info('That one already has a check mark.')
  if (found.repeatSeconds && found.completedAt !== null && at < found.dueAt) return info('That round is complete. I’ll nudge you when the next one is due.')
  found.completions++
  found.completedAt = at
  if (found.repeatSeconds) {
    found.dueAt = currentOccurrence(found, at) + Math.round(found.repeatSeconds * 1000)
    found.notifiedFor = null
  } else {
    found.status = 'done'
  }
  return reply(state, found, 'task-completed', 'A little check mark for “{title}”!', 'doneLine', 'excited')
}

export function nextTaskDue(state, at) {
  // On wake, give at most one nudge per task for its current occurrence.
  // Switching visitors pauses their notifications until they come back.
  for (const task of visitorTasks(state)) {
    if (task.status !== 'open' || task.dueAt === null || task.dueAt > at) continue
    const occurrence = currentOccurrence(task, at)
    if (task.notifiedFor === occurrence) continue
    task.notifiedFor = occurrence
    task.dueAt = occurrence
    return reply(state, task, 'task-due', 'Psst, {visitor}. Time for “{title}”.', 'dueLine', 'happy')
  }
  return null
}
