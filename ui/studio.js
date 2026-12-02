import { availableSkins, connect, petImage, visiblePose } from './store.js'
import { assetURL } from '../assets/url.js'
import { workshopTools } from './workshop-tools.js'
import { setupChatSettings } from './chat-settings.js'

const $ = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const pageInfo = {
  habitat: ['Pet habitat', 'Tap your companion or choose a care action.'],
  tasks: ['Task notebook', 'Give your pet something to remember, repeat, or check off with you.'],
  wardrobe: ['Wardrobe', 'A new look for the same little creature. Every memory comes along.'],
  brain: ['Brain lab', 'Teach your companion which reactions you love.'],
  memory: ['Memory book', 'The people, preferences, and small moments your pet keeps.'],
}
const colors = ['#e8ebd8', '#e0ead5', '#eee1d6', '#dbe9e4', '#eee4ce', '#e4deea']
const messageSources = { local: 'Built-in', groq: 'Groq', ollama: 'Ollama' }
let snapshot, dispatch, notifyTimer, dialogAction, previousLine, customSource, skinRevision = 0
const cache = new Map()
const el = (tag, className, value) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (value != null) node.textContent = String(value)
  return node
}
function addIcon(node) {
  node.style.setProperty('--icon', 'url("' + assetURL('ui/icons/' + node.dataset.icon + '.svg') + '")')
  node.setAttribute('aria-hidden', 'true')
  return node
}
function icon(name) {
  const node = el('i')
  node.dataset.icon = name
  return addIcon(node)
}
all('i[data-icon]').forEach(addIcon)
const drawChatSettings = setupChatSettings()
function notify(message) {
  const notice = $('#notice')
  notice.textContent = message
  notice.hidden = false
  clearTimeout(notifyTimer)
  notifyTimer = setTimeout(() => { notice.hidden = true }, 4500)
}
async function act(type, payload = {}) {
  if (!dispatch) return false
  try { await dispatch(type, payload); return true }
  catch (error) { notify(error.message?.split('Error: ').at(-1) || 'That action could not be saved. Please try again.'); return false }
}
function drawWhenChanged(key, value, draw) {
  const version = JSON.stringify(value)
  if (cache.get(key) === version) return
  cache.set(key, version)
  draw()
}
function setImage(image, url) {
  if (image.getAttribute('src') !== url) image.src = url
}
function page() {
  const id = location.hash.slice(1)
  const next = pageInfo[id] ? id : 'habitat'
  all('section.page').forEach(section => { section.hidden = section.id !== next })
  all('[data-page]').forEach(link => {
    if (link.dataset.page === next) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  })
  $('#page-title').textContent = pageInfo[next][0]
  $('#page-subtitle').textContent = pageInfo[next][1]
  document.title = pageInfo[next][0] + ' · Creatures of Habit'
}
window.addEventListener('hashchange', page)
page()

function drawChat(state) {
  const log = $('#messages')
  const nearEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 35
  const fragment = document.createDocumentFragment()
  const messages = state.messages.length ? state.messages : [{ role: 'pet', text: state.lastLine }]
  for (const message of messages) {
    const row = el('div', 'message ' + message.role)
    if (message.role === 'pet') {
      const avatar = el('span', 'speaker-avatar')
      const image = el('img')
      image.src = petImage(state, false)
      image.alt = ''
      avatar.append(image)
      row.append(avatar)
    }
    const content = el('div', 'message-text')
    content.append(el('span', 'sr-only', (message.role === 'pet' ? state.name : 'You') + ' said '), document.createTextNode(message.text))
    if (message.role === 'pet' && Object.hasOwn(messageSources, message.source)) {
      content.append(el('small', 'message-source', messageSources[message.source]))
    }
    row.append(content)
    fragment.append(row)
  }
  log.replaceChildren(fragment)
  if (nearEnd || messages.at(-1)?.role === 'user') log.scrollTop = log.scrollHeight
}
function drawActions(state, commands) {
  const group = $('#extra-actions')
  group.replaceChildren()
  function command(label, action) {
    const button = el('button', '', label)
    button.addEventListener('click', action)
    group.append(button)
  }
  for (const item of commands) command(item.label, () => act(item.id))
  if (state.focus) {
    command('Cancel timer', () => act('cancel-focus'))
  } else {
    command('Focus timer', () => selectTimer())
  }
}
function drawSkins(state) {
  const grid = $('#skin-grid')
  grid.replaceChildren()
  for (const [index, skin] of availableSkins(state).entries()) {
    const selected = skin.id === state.skin
    const card = el('button', 'skin-card')
    card.setAttribute('aria-pressed', String(selected))
    card.setAttribute('aria-label', skin.name + (selected ? ', selected look' : ', choose look'))
    const tile = el('span', 'skin-image')
    tile.style.setProperty('--swatch', colors[index % colors.length])
    const img = el('img')
    img.alt = ''
    img.src = skin.src
    tile.append(img)
    if (selected) {
      const check = el('span', 'check')
      check.append(icon('check'))
      tile.append(check)
    }
    const caption = el('span', 'skin-caption')
    caption.append(el('strong', '', skin.name), el('small', '', skin.description || (selected ? 'Current look' : 'Available look')))
    card.append(tile, caption)
    card.addEventListener('click', () => { if (!selected) act('skin', { id: skin.id }) })
    grid.append(card)
  }
}
function drawBrain(state, brain) {
  const choice = $('#train-choice')
  drawWhenChanged('brain-options', brain.actions.map(a => a.id), () => {
    choice.replaceChildren(new Option('Let my pet choose', ''))
    brain.actions.forEach(a => choice.add(new Option(a.label, a.id)))
  })
  $('#lessons').textContent = brain.lessons + (brain.lessons === 1 ? ' lesson' : ' lessons')
  const last = brain.actions.find(item => item.id === brain.lastAction)
  $('#train-last').textContent = last ? 'Last reaction · ' + last.label : 'Ready to train'
  $('#train-line').textContent = last ? state.lastLine : 'Try a reaction to begin your first lesson.'
  $('#praise').disabled = !brain.canRate
  $('#discourage').disabled = !brain.canRate
  $('#brain-metrics').textContent = brain.units.join(' → ') + ' neurons · ' + brain.parameters.toLocaleString() + ' learned weights and biases'
  $('#brain-context').textContent = brain.context || ''
  const history = [brain.lastLesson, brain.lastCareLesson].filter(Boolean)
  if (brain.careLessons) history.push(brain.careLessons + (brain.careLessons === 1 ? ' lesson from care.' : ' lessons from care.'))
  $('#brain-lesson').textContent = history.join(' ')
  const rows = brain.actions.map(a => {
    const row = el('div', 'odd')
    const track = el('span', 'odd-track')
    const fill = el('b')
    fill.style.width = (100 * a.probability) + '%'
    track.append(fill)
    row.append(el('span', '', a.label), track, el('output', '', Math.round(100 * a.probability) + '%'))
    return row
  })
  $('#odds').replaceChildren(...rows)
  drawWhenChanged('synapses', [brain.lessons, brain.careLessons, brain.lastAction], () => drawNetwork(state.brain.layers, brain))
}
function drawNetwork(layers, brain) {
  const canvas = $('#synapses')
  const ctx = canvas.getContext('2d')
  if (!ctx || !Array.isArray(layers)) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const point = (layer, node) => [35 + layer * 143, 6 + (node + .5) / brain.units[layer] * 114]
  layers.forEach((layer, l) => {
    layer.forEach((weights, target) => {
      const values = weights.slice(0, -1)
      const strongest = values.reduce((best, weight, i) => Math.abs(weight) > Math.abs(values[best]) ? i : best, 0)
      const start = point(l, strongest), end = point(l + 1, target)
      ctx.strokeStyle = values[strongest] > 0 ? '#809f7478' : '#cc997578'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(...start); ctx.lineTo(...end); ctx.stroke()
    })
  })
  brain.units.forEach((count, l) => {
    for (let i = 0; i < count; i++) {
      const [x,y] = point(l,i)
      const chosen = l === brain.units.length - 1 && brain.actions[i].id === brain.lastAction
      ctx.fillStyle = chosen ? '#b87650' : '#557652'
      ctx.fillRect(x-2, y-1.3, chosen ? 6 : 4, chosen ? 5 : 3)
    }
    ctx.font = '12px monospace'; ctx.fillStyle = '#53634d'; ctx.textAlign = 'center'
    ctx.fillText(['Input','Hidden','Hidden','Action'][l] + ' ' + count, point(l,0)[0], 140)
  })
}
function drawMemories(state) {
  const facts = $('#facts'), journal = $('#journal')
  facts.replaceChildren()
  journal.replaceChildren()
  const owner = value => value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
  const visible = state.memories.filter(memory => !memory.visitor || owner(memory.visitor) === owner(state.visitor))
  $('#fact-count').textContent = visible.length + (visible.length === 1 ? ' fact' : ' facts')
  if (!visible.length) facts.append(el('p', 'empty', 'Tell your companion something you like, or spend time together and see what it notices.'))
  for (const memory of [...visible].reverse()) {
    const row = el('div', 'memory-row fact')
    const text = el('div')
    const subject = memory.key.split(' · ').at(-1)
    const labels = { like:'Likes', dislike:'Dislikes', project:'Working on', routine:'Routine' }
    if (memory.key.startsWith('note: ') || memory.source === 'observation') text.textContent = memory.value
    else {
      const label = labels[memory.kind] || subject[0].toUpperCase() + subject.slice(1)
      text.append(el('strong', '', label), el('span', '', ' · ' + memory.value))
    }
    if (memory.source) {
      const why = { observation: 'Noticed through care', conversation: 'Heard in chat', manual: 'Written down' }[memory.source] || 'Remembered'
      text.append(el('small', '', why + (memory.evidence > 1 ? ' · ' + memory.evidence + ' times' : '')))
    }
    const controls = el('div', 'fact-controls')
    const editButton = el('button', 'icon-button')
    editButton.append(icon('pencil'))
    editButton.setAttribute('aria-label', 'Correct ' + memory.key)
    editButton.title = 'Correct this memory'
    editButton.addEventListener('click', () => dialog({ title: 'Correct this memory', label: 'What should your pet remember?', value: String(memory.value), maxLength: 400,
      submit: value => act('edit-memory', { key: memory.key, value }) }))
    const button = el('button', 'icon-button')
    button.append(icon('x'))
    button.title = 'Forget this fact'
    button.setAttribute('aria-label', 'Forget ' + memory.key)
    button.addEventListener('click', () => act('forget', { key: memory.key }))
    controls.append(editButton, button)
    row.append(text, controls); facts.append(row)
  }
  if (!state.journal.length) journal.append(el('p', 'empty', 'Feed, play, or talk to your pet to start the journal.'))
  for (const event of [...state.journal].reverse()) {
    const row = el('div', 'memory-row')
    row.append(el('span', '', event.text), el('small', '', new Date(event.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })))
    journal.append(row)
  }
}
const drawWorkshopTools = workshopTools({ $, el, icon, act, dialog, notify, drawWhenChanged })
function render(next) {
  snapshot = next
  const { state, commands = [], brain, provider = {} } = next
  const image = petImage(state)
  setImage($('#hero-sprite'), image)
  setImage($('#portrait'), petImage(state, false))
  setImage($('#training-sprite'), image)
  all('[data-pet-name]').forEach(node => { node.textContent = state.name })
  $('#feeling-label').textContent = state.feelings?.label || 'Settled'
  $('#feeling-reason').textContent = state.feelings?.reason || ''
  $('#thought').textContent = state.lastLine.length > 118 ? state.lastLine.slice(0,115) + '…' : state.lastLine
  $('#field-pet').dataset.pose = visiblePose(state)
  $('#field-pet').setAttribute('aria-label', 'Pet ' + state.name)
  if (previousLine && previousLine !== state.lastLine) {
    const pet = $('#field-pet')
    pet.classList.remove('reacting')
    void pet.offsetWidth
    pet.classList.add('reacting')
  }
  previousLine = state.lastLine
  if (customSource !== state.customSkin?.src) { customSource = state.customSkin?.src; skinRevision++ }
  const wake = Boolean(state.sleepUntil && state.sleepUntil > Date.now())
  $('[data-care="nap"] span').textContent = wake ? 'Wake up' : 'Nap'
  $('#visitor-label').textContent = state.visitor
  $('#visitor-btn').setAttribute('aria-label', 'Visiting as ' + state.visitor)
  all('.stat').forEach(row => {
    const value = Math.round(state.needs[row.dataset.stat])
    row.querySelector('meter').value = value
    row.querySelector('meter').setAttribute('aria-label', row.dataset.stat)
    row.querySelector('output').textContent = value + '%'
  })
  drawChatSettings(provider)
  $('#provider-notice').textContent = next.providerNotice || ''
  $('#provider-notice').hidden = !next.providerNotice
  const saveIssue = next.storageError || next.storageNotice
  $('#save-status span:last-child').textContent = saveIssue || 'Saved locally'
  $('#save-status').classList.toggle('error', Boolean(saveIssue))
  $('#chat-input').placeholder = 'Say something to ' + state.name + '…'
  drawWhenChanged('chat', [state.messages, state.lastLine, state.skin, state.name, skinRevision], () => drawChat(state))
  drawWhenChanged('actions', [commands, state.focus], () => drawActions(state, commands))
  drawWhenChanged('skins', [state.skin, state.customSkin?.name, skinRevision], () => drawSkins(state))
  drawWhenChanged('brain', [brain, state.lastLine], () => drawBrain(state, brain))
  drawWhenChanged('memory', [state.visitor, state.memories, state.journal], () => drawMemories(state))
  drawWorkshopTools(state)
}

function dialog({ title, description, label, value = '', confirm = 'Save', submit, type = 'text', maxLength = 48 }) {
  dialogAction = submit
  $('#dialog-title').textContent = title
  $('#dialog-description').textContent = description || ''
  $('#dialog-label').textContent = label || ''
  const input = $('#dialog-input')
  input.hidden = !label
  input.required = Boolean(label)
  input.type = type
  input.maxLength = maxLength
  input.value = value
  input.removeAttribute('min')
  input.removeAttribute('max')
  if (type === 'number') { input.min = '1'; input.max = '86400' }
  $('#confirm-dialog').textContent = confirm
  $('#simple-dialog').showModal()
  if (label) { input.focus(); input.select() }
}
function selectTimer() {
  dialog({ title: 'Set a focus timer', label: 'Timer length in seconds', description: 'Try 10 seconds for a quick demo or 1,500 for a writing sprint.', type: 'number', value: '10', confirm: 'Start timer', submit: value => act('focus', { seconds: Number(value) }) })
}
$('#simple-dialog').addEventListener('click', e => { if (e.target === $('#simple-dialog')) $('#simple-dialog').close() })
for (const id of ['close-dialog', 'cancel-dialog']) $('#' + id).addEventListener('click', () => $('#simple-dialog').close())
$('#dialog-form').addEventListener('submit', e => {
  e.preventDefault()
  const value = $('#dialog-input').value.trim()
  if (!$('#dialog-input').hidden && !value) return
  $('#simple-dialog').close()
  dialogAction?.(value)
})
$('#visitor-btn').addEventListener('click', () => dialog({ title: 'Who’s visiting?', label: 'Visitor nickname', value: snapshot.state.visitor, description: 'Your pet remembers each visitor by their nickname.', submit: name => act('visitor', { name }) }))
$('#rename-btn').addEventListener('click', () => dialog({ title: 'Rename your companion', label: 'Pet name', value: snapshot.state.name, submit: name => act('rename', { name }) }))
$('#field-pet').addEventListener('click', () => act('tap'))
all('[data-care]').forEach(button => button.addEventListener('click', () => {
  const type = button.dataset.care
  if (type === 'nap' && snapshot.state.sleepUntil > Date.now()) act('wake')
  else act(type, type === 'feed' ? { food: 'carrot' } : {})
}))
$('#chat-form').addEventListener('submit', async e => {
  e.preventDefault()
  const input = $('#chat-input'), button = $('#chat-form button')
  const text = input.value.trim()
  if (!text || button.disabled) return
  input.value = ''
  button.disabled = true
  try { await act('chat', { text }) } finally { button.disabled = false; input.focus() }
})
all('.chat-prompts button').forEach(button => button.addEventListener('click', () => {
  if ($('#chat-form button').disabled) return
  $('#chat-input').value = button.textContent
  $('#chat-form').requestSubmit()
}))
$('#train-btn').addEventListener('click', () => act('train', { action: $('#train-choice').value || undefined }))
$('#praise').addEventListener('click', () => act('feedback', { positive: true }))
$('#discourage').addEventListener('click', () => act('feedback', { positive: false }))
$('#reset-brain').addEventListener('click', () => dialog({ title: 'Reset learned reactions?', description: 'This restores the starting reaction odds. Memories and care history stay with your pet.', confirm: 'Reset learning', submit: () => act('reset-brain') }))
$('#memory-form').addEventListener('submit', e => { e.preventDefault(); const input = $('#memory-input'); if (input.value.trim()) act('note', { text: input.value.trim() }); input.value = '' })
$('#import-skin').addEventListener('change', async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (file.type !== 'image/png' || file.size > 2100000) return notify('Choose a PNG under 2 MB.')
  try {
    const bitmap = await createImageBitmap(file)
    bitmap.close()
    const reader = new FileReader()
    const src = await new Promise((resolve, reject) => { reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file) })
    await act('skin', { id: 'custom', customPng: src, customName: file.name.replace(/\.png$/i, '').slice(0, 48) || 'My sprite' })
  } catch { notify('This PNG could not be opened. Try a different image.') }
})
try { dispatch = await connect(render) }
catch { notify('The studio could not open your pet. Reload to try again.') }
