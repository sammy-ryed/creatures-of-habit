import { changeRemix, listHabits, poses, triggers } from '../engine/remix.js'
import { taskTemplates, visitorTasks } from '../engine/tasks.js'
import defaults from '../pet/temperament.js'

export function workshopTools({ $, el, icon, act, dialog, notify, drawWhenChanged }) {
  let state, editing
  const traitNames = ['sociability', 'playfulness', 'sensitivity']
  for (const key of traitNames) {
    const input = $('#trait-' + key)
    input.addEventListener('input', () => { input.nextElementSibling.value = input.value + '%' })
  }
  $('#temperament-form').addEventListener('submit', async event => {
    event.preventDefault()
    const values = Object.fromEntries(traitNames.map(key => [key, Number($('#trait-' + key).value) / 100]))
    if (await act('temperament-set', values)) notify('Personality saved.')
  })
  $('#reset-temperament').addEventListener('click', async () => {
    if (await act('temperament-set', { reset: true })) {
      displayTraits({})
      notify('Using the personality from your fork.')
    }
  })
  function displayTraits(values) {
    for (const key of traitNames) {
      const input = $('#trait-' + key)
      input.value = Math.round((values[key] ?? defaults[key]) * 100)
      input.nextElementSibling.value = input.value + '%'
    }
  }
  const ruleForm = $('#habit-form')
  const trigger = $('#habit-trigger'), effect = $('#habit-effect')
  Object.entries(triggers).forEach(([id, label]) => trigger.add(new Option(label, id)))
  poses.forEach(pose => $('#habit-pose').add(new Option(pose[0].toUpperCase() + pose.slice(1), pose)))
  function showConditionalFields() {
    for (const [wrap, input, visible] of [
      ['#phrase-fields', '#habit-phrase', trigger.value === 'chat'],
      ['#seconds-fields', '#habit-seconds', effect.value === 'timer'],
      ['#task-fields', '#habit-task', effect.value === 'task'],
    ]) {
      $(wrap).hidden = !visible
      $(input).disabled = !visible
      $(input).required = visible
    }
  }
  trigger.addEventListener('change', showConditionalFields)
  effect.addEventListener('change', showConditionalFields)
  function edit(rule) {
    editing = rule?.id
    ruleForm.reset()
    $('#habit-error').hidden = true
    $('#habit-dialog-title').textContent = rule ? 'Edit habit' : 'Teach a habit'
    const fields = { name: '', trigger: 'tap', phrase: '', every: 1, reply: '', pose: 'excited', effect: 'none', seconds: 10, task: '' }
    for (const [key, fallback] of Object.entries(fields)) $('#habit-' + key).value = rule?.[key] ?? fallback
    showConditionalFields()
    $('#habit-dialog').showModal()
    $('#habit-name').focus()
  }
  function mini(label, glyph, callback) {
    const button = el('button', 'icon-button')
    button.title = label
    button.setAttribute('aria-label', label)
    button.append(icon(glyph))
    button.addEventListener('click', callback)
    return button
  }
  function renderHabits(rules) {
    const container = $('#habit-list')
    container.replaceChildren()
    if (!rules.length) container.append(el('p', 'empty', 'Try teaching your pet what to do on the third tap.'))
    for (const rule of rules) {
      const row = el('div', 'work-row')
      const body = el('div', 'work-row-body')
      body.append(el('strong', '', rule.name), el('small', '', (rule.trigger === 'chat' ? '“' + rule.phrase + '”' : triggers[rule.trigger])
        + (rule.every > 1 ? ' · every ' + rule.every + ' times' : '') + ' → “' + rule.reply + '”'))
      row.append(body, mini('Edit ' + rule.name, 'pencil', () => edit(rule)),
        mini('Remove ' + rule.name, 'x', () => dialog({ title: 'Remove ' + rule.name + '?', confirm: 'Remove', submit: () => act('remix-remove', { id: rule.id }) })))
      container.append(row)
    }
  }
  $('#new-habit').addEventListener('click', () => edit())
  ruleForm.addEventListener('submit', async event => {
    event.preventDefault()
    const rule = { id: editing || crypto.randomUUID() }
    for (const key of ['name','trigger','phrase','reply','pose','effect','task']) rule[key] = $('#habit-' + key).value
    rule.every = Number($('#habit-every').value)
    rule.seconds = Number($('#habit-seconds').value)
    try {
      changeRemix(structuredClone(state.remix), 'remix-save', { rule })
      if (await act('remix-save', { rule })) $('#habit-dialog').close()
    } catch (error) {
      $('#habit-error').textContent = error.message
      $('#habit-error').hidden = false
    }
  })
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()))
  $('#share-habits').addEventListener('click', () => {
    $('#share-code').value = JSON.stringify(listHabits(state.remix), null, 2)
    $('#share-error').hidden = true
    $('#share-dialog').showModal()
    $('#share-code').select()
  })
  $('#import-habits').addEventListener('click', async () => {
    try {
      const rules = JSON.parse($('#share-code').value)
      changeRemix(structuredClone(state.remix), 'remix-import', { rules })
      if (await act('remix-import', { rules })) $('#share-dialog').close()
    } catch (error) {
      $('#share-error').textContent = error instanceof SyntaxError ? 'Paste the complete JSON list of habits.' : error.message
      $('#share-error').hidden = false
    }
  })
  function timeLabel(seconds) {
    if (seconds % 86400 === 0) return seconds / 86400 + 'd'
    if (seconds % 3600 === 0) return seconds / 3600 + 'h'
    if (seconds % 60 === 0) return seconds / 60 + 'm'
    return seconds + 's'
  }
  async function taskAct(type, payload) {
    if (!await act(type, payload)) return false
    $('#task-feedback').textContent = state.lastLine
    return state.journal.at(-1)?.type !== 'task-info'
  }
  function taskRow(task) {
    const done = task.status === 'done'
    const row = el('div', 'work-row')
    if (!done) row.append(mini('Complete ' + task.title, 'check', () => taskAct('task-complete', { id: task.id })))
    const body = el('div', 'work-row-body')
    body.append(el('strong', '', task.title))
    const detail = []
    if (task.dueAt && !done) detail.push('Due ' + new Date(task.dueAt).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }))
    if (task.repeatSeconds) detail.push('Every ' + timeLabel(task.repeatSeconds))
    if (task.completions) detail.push('Completed ' + task.completions + (task.completions === 1 ? ' time' : ' times'))
    if (detail.length) body.append(el('small', '', detail.join(' · ')))
    row.append(body, mini('Remove task ' + task.title, 'x', () => dialog({
      title: 'Remove this task?', description: task.title, confirm: 'Remove', submit: () => taskAct('task-remove', { id: task.id }),
    })))
    return row
  }
  function renderTasks(tasks) {
    const open = tasks.filter(t => t.status !== 'done'), done = tasks.filter(t => t.status === 'done')
    $('#task-count').textContent = open.length + ' open'
    $('#task-list').replaceChildren(...open.map(taskRow))
    if (!open.length) $('#task-list').append(el('p', 'empty', 'All clear. Give your pet a task to keep here.'))
    $('#finished-tasks').hidden = !done.length
    $('#finished-count').textContent = '(' + done.length + ')'
    $('#completed-list').replaceChildren(...done.map(taskRow))
  }
  $('#task-form').addEventListener('submit', async event => {
    event.preventDefault()
    const title = $('#task-title').value.trim()
    if (title && await taskAct('task-add', { title })) $('#task-title').value = ''
  })
  for (const preset of taskTemplates) {
    const button = el('button', 'preset-option')
    button.append(icon('plus'), el('span', '', preset.label))
    button.addEventListener('click', () => taskAct('task-preset', { id: preset.id }))
    $('#task-presets').append(button)
  }
  return function render(next) {
    if (state?.visitor !== next.visitor) $('#task-feedback').textContent = ''
    state = next
    const tasks = visitorTasks(state), habits = listHabits(state.remix)
    drawWhenChanged('temperament', state.temperament || {}, () => displayTraits(state.temperament || {}))
    drawWhenChanged('tasks', [state.visitor, tasks], () => renderTasks(tasks))
    drawWhenChanged('custom-habits', habits, () => renderHabits(habits))
  }
}
