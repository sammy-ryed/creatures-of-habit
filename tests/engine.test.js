import test from 'node:test'
import assert from 'node:assert/strict'
import { createPet } from '../engine/pet.js'
import profile from '../pet/profile.js'

// A fixture with a visitor-specific habit keeps the engine checks useful even
// after a participant replaces every starter command with their own.
const testHabits = {
  commands: [{ id: 'decaf', label: 'Give decaf' }, { id: 'coffee', label: 'Coffee' }],
  onEvent(event, pet) {
    const key = 'grudge:' + pet.visitorKey
    if (event.type === 'decaf') {
      pet.remember(key, true)
      pet.say('Noted.')
    }
    if (event.type === 'coffee') {
      pet.pose(pet.recall(key) ? 'annoyed' : 'excited')
      pet.say('Coffee!')
    }
  },
}

function setup() {
  let time = Date.UTC(2026, 11, 3, 8)
  const now = () => time
  const options = { now, random: () => 0.42, habits: testHabits }
  const pet = createPet(options)
  return {
    pet, advance: seconds => { time += seconds * 1000 },
    reopen: () => createPet({ ...options, saved: pet.serialize() }),
  }
}

test('skin and name changes preserve a remembered visitor across an actual JSON round trip', () => {
  const { pet, reopen } = setup()
  pet.act('chat', { text: 'My name is Sam.' })
  pet.act('decaf')
  pet.act('skin', { id: 'slime' })
  pet.act('rename', { name: 'Bean' })
  const reloaded = reopen()
  assert.equal(reloaded.state.name, 'Bean')
  assert.equal(reloaded.state.skin, 'slime')
  assert.equal(reloaded.state.id, pet.state.id)
  reloaded.act('visitor', { name: ' sam ' })
  assert.equal(reloaded.act('coffee').pose, 'annoyed')
  reloaded.act('visitor', { name: 'Bea' })
  assert.equal(reloaded.act('coffee').pose, 'excited')
})

test('a project remix updates inherited defaults and preserves local overrides', () => {
  const { pet } = setup()
  const save = pet.serialize()
  save.defaults = { name: 'Old starter', skin: 'former-default' }
  save.name = 'Old starter'
  save.skin = 'former-default'
  assert.equal(createPet({ saved: save }).state.name, profile.name)
  assert.equal(createPet({ saved: save }).state.skin, profile.skin)
  save.name = 'Chosen name'
  save.skin = 'chosen-skin'
  assert.equal(createPet({ saved: save }).state.name, 'Chosen name')
  assert.equal(createPet({ saved: save }).state.skin, 'chosen-skin')
})

test('feeding, playing and napping change care needs and do not exceed bounds', () => {
  const { pet, advance } = setup()
  const initial = pet.state.needs.fullness
  pet.act('feed', { food: 'berries' })
  assert.ok(pet.state.needs.fullness > initial)
  assert.equal(pet.state.memories.at(-1).value, 'berries')
  pet.act('play')
  assert.equal(pet.state.stats.plays, 1)
  pet.act('nap')
  advance(400)
  assert.equal(pet.act('tick').pose, 'idle')
  assert.equal(pet.state.sleepUntil, 0)
  for (let i = 0; i < 15; i++) pet.act('feed')
  assert.equal(pet.state.needs.fullness, 100)
})

test('hunger emerges with elapsed time and a food request has a cooldown', () => {
  const { pet, advance } = setup()
  advance(2 * 3600)
  assert.equal(pet.act('tick').pose, 'hungry')
  advance(15)
  assert.equal(pet.act('tick'), null)
  advance(30 * 60)
  assert.equal(pet.act('tick').pose, 'hungry')
  pet.act('feed')
  pet.act('feed')
  assert.ok(pet.state.needs.fullness > 35)
})

test('focus reminder survives restart, fires once, and overrides hunger and an active nap', () => {
  const { pet, advance, reopen } = setup()
  pet.act('chat', { text: 'focus 10 seconds' })
  pet.act('nap')
  const reloaded = reopen()
  advance(7200)
  assert.equal(reloaded.act('tick').text, profile.phrases.finish)
  reloaded.act('tick')
  assert.equal(reloaded.state.stats.sprints, 1)
  assert.equal(reloaded.state.focus, null)
  assert.equal(reloaded.state.memories.find(m => m.key === 'completed sprints').value, 1)
})

test('training changes all network layers, can be discouraged and persists after restart', () => {
  const { pet, reopen } = setup()
  const probability = p => p.inspectBrain().actions.find(action => action.id === 'nuzzle').probability
  pet.act('train', { action: 'nuzzle' })
  const before = probability(pet)
  const initialWeights = pet.serialize().brain.layers
  pet.act('feedback', { positive: true })
  assert.ok(probability(pet) > before)
  assert.ok(pet.state.brain.layers.every((layer, i) => JSON.stringify(layer) !== JSON.stringify(initialWeights[i])))
  pet.act('feedback', { positive: true })
  assert.equal(pet.inspectBrain().lessons, 1)
  const reloaded = reopen()
  assert.equal(probability(reloaded), probability(pet))
  reloaded.act('train', { action: 'nuzzle' })
  const beforeDiscourage = probability(reloaded)
  reloaded.act('feedback', { positive: false })
  assert.ok(probability(reloaded) < beforeDiscourage)
  assert.equal(reloaded.inspectBrain().parameters, 1302)
  assert.ok(Math.abs(reloaded.inspectBrain().actions.reduce((s, a) => s + a.probability, 0) - 1) < 1e-10)
})

test('resetting learned weights leaves factual memory and appearance intact', () => {
  const { pet } = setup()
  pet.act('note', { text: 'I like toast' })
  pet.act('train', { action: 'play' })
  assert.equal(pet.state.stats.plays, 1)
  pet.act('feedback', { positive: true })
  pet.act('reset-brain')
  assert.equal(pet.inspectBrain().lessons, 0)
  assert.equal(pet.inspectBrain().canRate, false)
  assert.match(pet.act('recall').text, /toast/)
})

test('offline chat handles memory, custom commands, and supplied provider replies without repetition', () => {
  const { pet } = setup()
  assert.equal(pet.knowsIntent('Give decaf.'), true)
  assert.equal(pet.knowsIntent('invent a poem please'), false)
  pet.act('chat', { text: 'remember that my favorite drink is tea', reply: 'unused' })
  assert.match(pet.act('chat', { text: 'what do you remember?' }).text, /tea/)
  pet.act('chat', { text: 'forget my favorite drink is tea' })
  assert.equal(pet.state.memories.length, 0)
  assert.match(pet.act('chat', { text: 'a poem please', reply: 'Tiny paws / gentle claws' }).text, /claws/)
  pet.act('message', { text: 'hello' })
  pet.act('chat', { text: 'hello', recordUser: false })
  assert.equal(pet.state.messages.filter(m => m.role === 'user' && m.text === 'hello').length, 1)
})

test('imported PNG remains available after picking a bundled skin or reopening', () => {
  const { pet, reopen } = setup()
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2HkAAAAASUVORK5CYII='
  pet.act('skin', { id: 'custom', customName: 'Tiny creature', customPng: png })
  pet.act('skin', { id: 'cat' })
  assert.deepEqual(reopen().state.customSkin, { name: 'Tiny creature', src: png })
  assert.equal(pet.act('skin', { id: 'custom', customPng: 'not an image' }), null)
  assert.equal(pet.state.skin, 'cat')
})

test('free-form favorites are remembered separately for each visitor and answered locally', () => {
  const { pet, reopen } = setup()
  pet.act('chat', { text: 'My name is Asha.' })
  pet.act('chat', { text: 'Remember that my favourite snack is Sesame toast.' })
  const reloaded = reopen()
  assert.match(reloaded.act('chat', { text: 'What’s my favorite snack?', deferUnknown: true }).text, /Sesame toast/)
  reloaded.act('visitor', { name: 'Ren' })
  assert.doesNotMatch(reloaded.act('chat', { text: 'What is my favourite snack?' }).text, /Sesame toast/)
})

test('a named chat reminder is saved, recovered, and delivered once in due order', () => {
  const { pet, advance, reopen } = setup()
  pet.act('chat', { text: 'remind me in 1 minute to refill my glass' })
  pet.act('chat', { text: 'remind me in 10 seconds to stretch' })
  const restored = reopen()
  advance(10)
  assert.match(restored.act('tick').text, /stretch/)
  assert.equal(restored.act('tick'), null)
  advance(50)
  assert.match(restored.act('tick').text, /refill my glass/)
  assert.equal(restored.state.reminders.length, 0)
})

test('provider fallback gets exactly one visitor message and one pet reply', () => {
  const { pet } = setup()
  assert.equal(pet.act('chat', { text: 'little stargazer', deferUnknown: true }), null)
  assert.equal(pet.state.messages.length, 1)
  pet.act('chat-fallback', { text: 'little stargazer' })
  assert.deepEqual(pet.state.messages.map(m => m.role), ['user', 'pet'])
  assert.ok(pet.act('chat', { text: 'Give decaf', deferUnknown: true }))
})

test('an attendee can teach a custom command and a timed reply entirely through the public habit helpers', () => {
  let at = 100_000
  const habits = {
    commands: [{ id: 'write', label: 'Start writing', when: ['writing time'] }],
    onEvent(event, pet) {
      if (event.type === 'write') {
        pet.startFocus(10)
        pet.pose('sleepy')
        pet.say('Quiet paws.')
      }
      if (event.type === 'focus-finished') {
        pet.remember('writing streak', event.count)
        pet.say(event.count === 2 ? 'That’s two. Uncurl your spine.' : 'One down!')
      }
      if (event.type === 'chat' && event.text === 'knock knock') pet.say('Who’s there?')
    },
  }
  const pet = createPet({ now: () => at, habits })
  for (let i = 0; i < 2; i++) {
    assert.equal(pet.act('chat', { text: 'writing time', deferUnknown: true }).pose, 'sleepy')
    at += 10_000
    pet.act('tick')
  }
  assert.equal(pet.state.lastLine, 'That’s two. Uncurl your spine.')
  assert.equal(pet.state.memories.find(m => m.key === 'writing streak').value, 2)
  assert.equal(pet.act('chat', { text: 'knock knock', deferUnknown: true }).text, 'Who’s there?')
})

test('corrupt learned weights recover without discarding the pet and histories stay bounded', () => {
  const { pet } = setup()
  for (let i = 0; i < 90; i++) pet.act('note', { text: 'Note ' + i })
  const saved = pet.serialize()
  saved.brain.layers[0][0][2] = 'bad'
  const restored = createPet({ saved })
  assert.equal(restored.state.memories.length, 80)
  assert.equal(restored.state.messages.length, 60)
  assert.equal(restored.state.journal.length, 30)
  assert.ok(restored.inspectBrain().actions.every(a => Number.isFinite(a.probability)))
  assert.match(restored.act('recall').text, /Note 89/)
})
