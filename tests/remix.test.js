import test from 'node:test'
import assert from 'node:assert/strict'
import { createPet } from '../engine/pet.js'
import { listHabits } from '../engine/remix.js'

const tea = { id:'tea', name:'Tea ceremony', trigger:'chat', phrase:'tea break', every:2,
  reply:'{visitor}, {count} cups for {pet}.', pose:'excited', effect:'task', task:'Stretch in 10 seconds' }

test('no-code habits survive a restart, count per visitor, and really schedule their task', () => {
  let clock = 100000
  let pet = createPet({ now: () => clock })
  pet.act('remix-save', {rule:tea})
  pet.act('visitor', {name:'Noor'})
  pet.act('chat', {text:'Tea break!'})
  pet = createPet({ saved: pet.serialize(), now: () => clock })
  pet.act('visitor', {name:'Sam'})
  pet.act('chat', {text:'tea break'})
  assert.equal(pet.state.tasks.length, 0)
  pet.act('visitor', {name:'Noor'})
  const reply = pet.act('chat', {text:'tea break'})
  assert.equal(reply.text, 'Noor, 2 cups for ' + pet.state.name + '.')
  assert.equal(reply.pose, 'excited')
  assert.equal(pet.state.tasks[0].owner, 'noor')
  clock += 10000
  assert.match(pet.act('tick').text, /stretch/i)
})

test('a completed task triggers a rule once and unknown task completions cannot trigger it', () => {
  const pet = createPet()
  pet.act('remix-save', {rule:{ ...tea, trigger:'task-completed', every:1, effect:'none', reply:'Nice work!' }})
  pet.act('task-add',{title:'paint'})
  const id = pet.state.tasks[0].id
  assert.notEqual(pet.act('task-complete',{id:'unknown'}).text, 'Nice work!')
  assert.equal(pet.act('task-complete',{id}).text, 'Nice work!')
  assert.notEqual(pet.act('task-complete',{id}).text, 'Nice work!')
})

test('sharing copies rules only and importing an invalid pack leaves the previous rules intact', () => {
  const first = createPet()
  first.act('remix-save', {rule:tea})
  first.act('visitor', {name:'Moon'})
  first.act('chat',{text:'tea break'})
  const rules = JSON.parse(JSON.stringify(listHabits(first.state.remix)))
  assert.ok(!JSON.stringify(rules).includes('Moon'))
  const second = createPet()
  second.act('remix-import', {rules})
  assert.deepEqual(listHabits(second.state.remix), rules)
  assert.equal(second.state.remix.counters.length, 0)
  assert.throws(() => second.act('remix-import', {rules:[{...tea, id:'valid'}, {...tea, trigger:'missing'}]}))
  assert.deepEqual(listHabits(second.state.remix), rules)
  second.act('remix-remove',{id:tea.id})
  assert.equal(listHabits(second.state.remix).length, 0)
})
