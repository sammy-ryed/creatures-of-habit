import test from 'node:test'
import assert from 'node:assert/strict'
import { createPet } from '../engine/pet.js'
import * as stretchCoach from '../pet/recipes/stretch-coach.js'
import * as snackToll from '../pet/recipes/snack-toll.js'

test('stretch coach counts completed sprints after reopening and delivers its second line', () => {
  let time = 500
  const options = { now: () => time, habits: stretchCoach }
  let pet = createPet(options)
  for (let i = 0; i < 2; i++) {
    pet.act('chat', { text: 'tiny sprint' })
    time += 10_000
    pet = createPet({ ...options, saved: pet.serialize() })
    pet.act('tick')
  }
  assert.equal(pet.state.lastLine, 'That’s two. Uncurl your spine.')
  assert.equal(pet.state.memories.find(fact => fact.key === 'writing sprints').value, 2)
})

test('snack toll remembers a visitor, accepts food and forgives them', () => {
  const pet = createPet({ habits: snackToll })
  pet.act('visitor', { name: 'Noor' })
  for (let i = 0; i < 3; i++) pet.act('tap')
  assert.match(pet.state.lastLine, /Noor.*snack toll/)
  pet.act('visitor', { name: 'Sam' })
  assert.equal(pet.act('tap').text, 'Boop accepted.')
  pet.act('visitor', { name: 'Noor' })
  assert.match(pet.act('feed').text, /forgiven/)
  assert.equal(pet.act('tap').text, 'Boop accepted.')
})
