import test from 'node:test'
import assert from 'node:assert/strict'
import { createPet } from '../engine/pet.js'
import { features, inspect, restoreBrain } from '../engine/brain.js'

const at = Date.UTC(2026, 11, 3, 12)
const chat = (pet, text) => pet.act('chat', { text }).text
const reopen = pet => createPet({ now: () => at, saved: JSON.parse(JSON.stringify(pet.serialize())) })

test('plain conversation learns, corrects and recalls scoped tastes and projects across a restart', () => {
  let pet = createPet({ now: () => at })
  chat(pet, 'Call me Noor')
  chat(pet, 'I love painting.')
  chat(pet, 'I’m working on a tiny zine.')
  pet = reopen(pet)
  assert.match(chat(pet, 'What do I like?'), /painting/)
  assert.match(chat(pet, 'What am I working on?'), /tiny zine/)
  const memory = pet.state.memories.find(fact => fact.kind === 'like')
  assert.equal(memory.source, 'conversation')
  assert.equal(memory.visitor, 'Noor')
  chat(pet, 'Actually, I dislike painting.')
  assert.doesNotMatch(chat(pet, 'What do I like?'), /painting/)
  assert.match(chat(pet, 'What do I dislike?'), /painting/)
  chat(pet, 'Actually, I’m working on a field guide.')
  assert.match(chat(pet, 'What am I working on?'), /field guide/)
  chat(pet, 'Call me Ren')
  assert.doesNotMatch(chat(pet, 'What do you remember?'), /painting|field guide/)
  pet.act('forget', { key: memory.key })
  chat(pet, 'Call me NOOR')
  assert.match(chat(pet, 'What do I dislike?'), /painting/)
  chat(pet, 'Forget that I dislike painting')
  assert.doesNotMatch(chat(pet, 'What do I dislike?'), /painting/)
})

test('only supported plain assertions become automatic facts', () => {
  const pet = createPet({ now: () => at })
  for (const message of ['Do I like swimming?', 'I like swimming if the water is warm.', 'I love puzzles?', 'My favorite snack is what?']) chat(pet, message)
  assert.equal(pet.state.memories.length, 0)
  chat(pet, 'I love puzzles')
  chat(pet, 'I no longer like puzzles')
  assert.equal(pet.state.memories.length, 0)
})

test('animal names, household counts and learning projects answer their own questions after reopening', () => {
  let pet = createPet({ now: () => at })
  chat(pet, 'Call me Sam')
  chat(pet, 'My cat’s name is Mochi.')
  chat(pet, 'I have two cats')
  chat(pet, 'I’m learning guitar.')
  pet = reopen(pet)
  assert.match(chat(pet, "What's my cat's name?"), /Mochi/)
  assert.equal(chat(pet, 'How many cats do I have?'), 'You have two cats.')
  assert.equal(chat(pet, 'What am I learning?'), 'You’re learning guitar.')
  chat(pet, 'Actually, my cat’s name is Matcha.')
  assert.match(chat(pet, 'What is my cat’s name?'), /Matcha/)
  chat(pet, 'Call me Lee')
  for (const prompt of ["What's my cat's name?", 'How many cats do I have?', 'What am I learning?']) {
    assert.match(chat(pet, prompt), /haven’t learned/i)
  }
})

test('a corrected taste can be forgotten using the corrected words', () => {
  const pet = createPet({ now: () => at })
  chat(pet, 'I like skiing')
  const old = pet.state.memories[0].key
  pet.act('edit-memory', { key: old, value: 'skating' })
  assert.ok(!pet.state.memories.some(f => f.key === old))
  assert.match(chat(pet, 'What do I like?'), /skating/)
  chat(pet, 'I no longer like skating')
  assert.equal(pet.state.memories.length, 0)
})

test('care habits require repeated evidence, preserve a correction, and start fresh after forgetting', () => {
  let pet = createPet({ now: () => at })
  chat(pet, 'Call me Sam')
  const feed = () => pet.act('feed', { food: 'peaches' })
  feed(); feed()
  assert.equal(pet.state.memories.some(f => f.source === 'observation'), false)
  pet = reopen(pet)
  feed()
  const learned = pet.state.memories.find(f => f.source === 'observation')
  assert.equal(learned.evidence, 3)
  assert.ok(learned.confidence > 0.5 && learned.confidence < 1)
  assert.match(chat(pet, 'What have you noticed about me?'), /peaches/)
  pet.act('edit-memory', { key: learned.key, value: 'We bring peaches only at the café.' })
  feed()
  assert.match(pet.state.memories.find(f => f.key === learned.key).value, /only at the café/)
  pet.act('forget', { key: learned.key })
  feed(); feed()
  assert.equal(pet.state.memories.some(f => f.key === learned.key), false)
  chat(pet, 'Call me Ada'); feed()
  assert.equal(pet.state.memories.some(f => f.key === learned.key), false)
  chat(pet, 'Call me Sam'); feed()
  assert.equal(pet.state.memories.find(f => f.key === learned.key).evidence, 3)
})

test('care and feedback alter mood and bond, time softens a mood, and visitor bonds persist', () => {
  let clock = at
  const now = () => clock
  let pet = createPet({ now })
  chat(pet, 'My name is Kim')
  const trust = pet.state.feelings.trust
  pet.act('play')
  assert.equal(pet.state.feelings.label, 'Playful')
  assert.ok(pet.state.feelings.trust > trust)
  for (let i = 0; i < 3; i++) {
    pet.act('train', { action: 'wave' })
    pet.act('feedback', { positive: false })
  }
  assert.equal(pet.state.feelings.label, 'Wary')
  assert.match(chat(pet, 'How do you feel?'), /wary/i)
  const low = pet.state.feelings.valence
  clock += 12 * 60_000
  pet.act('tick')
  assert.ok(pet.state.feelings.valence > low)
  pet.act('feed'); pet.act('feed'); pet.act('feed')
  const bond = pet.state.feelings.trust
  pet = createPet({ saved: pet.serialize(), now })
  assert.equal(pet.state.feelings.trust, bond)
  chat(pet, 'Call me Lee')
  assert.ok(pet.state.feelings.trust < bond)
  pet.act('nap')
  assert.equal(pet.state.feelings.label, 'Sleepy')
  clock += 8 * 60_000
  pet.act('tick')
  assert.notEqual(pet.state.feelings.label, 'Sleepy')
})

test('temperament controls change reactions and persist independently of memory and weights', () => {
  const pets = [0, 1].map(value => {
    const pet = createPet({ now: () => at })
    chat(pet, 'I love knitting')
    pet.act('temperament-set', { playfulness: value, sensitivity: value })
    const restored = reopen(pet)
    assert.equal(restored.state.temperament.playfulness, value)
    restored.act('play')
    return restored
  })
  assert.ok(pets[1].state.feelings.arousal > pets[0].state.feelings.arousal)
  const weights = pets[1].serialize().brain.layers
  pets[1].act('temperament-set', { reset: true })
  assert.deepEqual(pets[1].state.temperament, {})
  assert.match(chat(pets[1], 'What do I like?'), /knitting/)
  assert.deepEqual(pets[1].state.brain.layers, weights)
})

test('v1 network migration preserves every learned connection, bias, lesson and pending choice', () => {
  const pet = createPet({ now: () => at })
  pet.act('train', { action: 'wave' })
  pet.act('feedback', { positive: true })
  pet.act('train', { action: 'play' })
  const saved = pet.serialize()
  const original = saved.brain.layers.map((layer, i) =>
    i === 0 ? layer.map(row => [...row.slice(0, 16), row.at(-1)]) : layer)
  saved.brain = { version: 1, layers: original, lessons: 1, lastDecision: {
    index: 1, input: saved.brain.lastDecision.input.slice(0, 16), rated: false,
  } }
  delete saved.feelings
  const restored = createPet({ saved, now: () => at })
  const weights = restored.state.brain.layers
  assert.deepEqual(weights.slice(1), original.slice(1))
  original[0].forEach((row, i) => assert.deepEqual(weights[0][i], [...row.slice(0, 16), 0, 0, 0, 0, row.at(-1)]))
  assert.equal(restored.inspectBrain().lastAction, 'play')
  assert.equal(restored.inspectBrain().canRate, true)
  restored.act('feedback', { positive: true })
  assert.equal(restored.inspectBrain().lessons, 2)
  assert.match(restored.inspectBrain().lastLesson, /Play was praised/)
  assert.equal(reopen(restored).inspectBrain().experienceCount, 1)
})

test('with neutral neural weights, bodily needs shift the policy and replay stays bounded', () => {
  const pet = createPet({ now: () => at })
  const brain = restoreBrain(null)
  brain.layers.forEach(layer => layer.forEach(row => row.fill(0)))
  const probability = () => inspect(brain, features(pet.state, 'tap', at)).actions.find(a => a.id === 'snack').probability
  pet.state.needs.fullness = 98
  const full = probability()
  pet.state.needs.fullness = 5
  assert.ok(probability() > full * 2)
  for (let i = 0; i < 31; i++) {
    pet.act('train', { action: 'nuzzle' })
    pet.act('feedback', { positive: i % 3 !== 0 })
  }
  assert.equal(pet.inspectBrain().experienceCount, 24)
  assert.equal(reopen(pet).inspectBrain().lessons, 31)
})

test('quiet pet can choose an action on its own, with a cooldown and priority for a due reminder', () => {
  let clock = at
  const pet = createPet({ now: () => clock, random: () => 0 })
  pet.act('reminder', { text: 'check the kettle', seconds: 18 * 60 })
  clock += 18 * 60_000
  assert.match(pet.act('tick').text, /kettle/)
  assert.equal(pet.act('tick'), null)
  clock += 60_000
  assert.ok(pet.act('tick').text)
  assert.match(pet.state.journal.at(-1).type, /^brain:/)
  clock += 60_000
  assert.equal(pet.act('tick'), null)
})

function expectNaturalChoice(id) {
  let clock = at
  const options = { now: () => clock, random: () => 0.5 }
  const pet = createPet(options)
  chat(pet, 'Call me Noor')
  // The first studio tap demonstrates the wave, then all taps are free choices.
  pet.act('tap')
  pet.state.brain.layers.forEach(layer => layer.forEach(row => row.fill(0)))
  const index = pet.inspectBrain().actions.findIndex(action => action.id === id)
  pet.state.brain.layers.at(-1)[index][16] = 2.5
  pet.act('tap')
  assert.equal(pet.inspectBrain().lastAction, id)
  return {
    pet, advance: ms => { clock += ms },
    reload: () => createPet({ ...options, saved: pet.serialize() }),
    odds: pet => pet.inspectBrain().actions[index].probability,
  }
}

test('answering a natural snack request gives one smaller update and keeps explicit praise independent', () => {
  const trial = expectNaturalChoice('snack')
  const restored = trial.reload()
  const fullPraise = trial.reload()
  const before = trial.odds(restored)
  fullPraise.act('feedback', { positive: true })
  trial.advance(20_000)
  chat(restored, 'feed')
  const after = trial.odds(restored)
  assert.ok(before < after && after < trial.odds(fullPraise))
  assert.equal(restored.inspectBrain().lessons, 0)
  assert.equal(restored.inspectBrain().careLessons, 1)
  assert.equal(restored.inspectBrain().canRate, true)
  assert.match(restored.inspectBrain().lastCareLesson, /fed me/)
  restored.act('feed')
  assert.equal(restored.inspectBrain().careLessons, 1)
  assert.equal(trial.odds(restored), after)
  restored.act('feedback', { positive: true })
  assert.equal(restored.inspectBrain().lessons, 1)
  const reopened = reopen(restored)
  assert.equal(reopened.inspectBrain().careLessons, 1)
  assert.match(reopened.inspectBrain().lastCareLesson, /snack/)
})

test('nuzzles receive a subtle tap reward, while late, foreign and trainer responses have no outcome update', () => {
  const nuzzle = expectNaturalChoice('nuzzle')
  nuzzle.advance(90_000)
  nuzzle.pet.act('tap')
  assert.equal(nuzzle.pet.inspectBrain().careLessons, 1)
  const snack = expectNaturalChoice('snack')
  const foreign = snack.reload()
  chat(foreign, 'Call me Ren')
  foreign.act('feed')
  assert.equal(foreign.inspectBrain().careLessons, 0)
  snack.advance(90_001)
  snack.pet.act('feed')
  assert.equal(snack.pet.inspectBrain().careLessons, 0)
  snack.pet.act('train', { action: 'snack' })
  snack.pet.act('feed')
  assert.equal(snack.pet.inspectBrain().careLessons, 0)
  const legacy = snack.pet.serialize()
  delete legacy.brain.careLessons
  delete legacy.brain.lastDecision.pendingCare
  const old = createPet({ saved: legacy })
  old.act('feed')
  assert.equal(old.inspectBrain().careLessons, 0)
})
