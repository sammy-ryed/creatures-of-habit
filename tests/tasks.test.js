import test from 'node:test'
import assert from 'node:assert/strict'
import { createPet } from '../engine/pet.js'
import { nextTaskDue, restoreTasks, runTaskAction, taskIntent, visitorTasks } from '../engine/tasks.js'

const state = (visitor = 'Noor') => ({ visitor, tasks: [] })
const chat = (s, text, at = 0) => {
  const intent = taskIntent(text)
  assert.ok(intent, 'Expected a task intent for ' + text)
  return runTaskAction(s, intent.type, intent, at)
}

test('tasks open, list, complete and remove through natural chat or studio actions', () => {
  const s = state()
  const { task } = chat(s, 'Please add a task to water my fern in 10 minutes!', 20)
  assert.equal(task.title, 'water my fern')
  assert.equal(task.dueAt, 600020)
  assert.equal(chat(s, 'add water my fern to my to-do list').type, 'task-info')
  assert.equal(s.tasks.length, 1)
  assert.match(chat(s, 'show me my tasks').text, /1\. water my fern/)
  assert.match(chat(s, 'what’s next?').text, /water my fern/)
  assert.equal(chat(s, 'mark task 1 as done', 42).task.status, 'done')
  assert.equal(runTaskAction(s, 'task-complete', { id: task.id }, 44).type, 'task-info')
  assert.match(chat(s, 'my tasks').text, /✓/)
  assert.equal(chat(s, 'remove task water my fern').type, 'task-removed')
  assert.deepEqual(visitorTasks(s), [])
  assert.equal(taskIntent('remind me in 10 seconds to stretch'), null)
  assert.equal(taskIntent('I finished'), null)
})

test('visitor names scope lookups, ticks and UI task IDs even after serializing', () => {
  const s = state()
  const { task } = chat(s, 'add task Pick up notes in 10 seconds', 0)
  s.visitor = 'Sam'
  assert.deepEqual(visitorTasks(s), [])
  assert.equal(runTaskAction(s, 'task-remove', { id: task.id }, 1).type, 'task-info')
  assert.equal(nextTaskDue(s, 20000), null)
  chat(s, 'add task Pick up notes')
  const reopened = { visitor: '  NOOR ', tasks: restoreTasks(JSON.parse(JSON.stringify(s.tasks))) }
  assert.equal(visitorTasks(reopened).length, 1)
  assert.equal(nextTaskDue(reopened, 20000).task.id, task.id)
  assert.equal(nextTaskDue(reopened, 20001), null)
  reopened.visitor = 'Sam'
  assert.equal(visitorTasks(reopened)[0].status, 'open')
})

test('repeat nudges coalesce missed intervals and continue after completion and restart', () => {
  const s = state()
  const { task } = chat(s, 'remind me every 10 seconds to blink')
  assert.equal(task.repeatSeconds, 10)
  assert.equal(nextTaskDue(s, 9999), null)
  assert.equal(nextTaskDue(s, 35500).task.dueAt, 30000)
  s.tasks = restoreTasks(s.tasks)
  assert.equal(nextTaskDue(s, 35501), null)
  assert.equal(nextTaskDue(s, 41111).task.dueAt, 40000)
  const result = chat(s, 'finish blink', 42000).task
  assert.equal(result.status, 'open')
  assert.equal(result.completions, 1)
  assert.equal(result.dueAt, 50000)
  assert.equal(chat(s, 'finish blink', 42001).type, 'task-info')
  assert.equal(nextTaskDue(s, 50000).task.id, task.id)
})

test('plain-language day and clock schedules use the visitor’s local calendar', () => {
  const s = state()
  const morning = new Date(2026, 11, 2, 10, 0).getTime()
  assert.equal(chat(s, 'add task bring charger tomorrow at 4:30 pm', morning).task.dueAt, new Date(2026, 11, 3, 16, 30).getTime())
  assert.equal(chat(s, 'add task pack at 9am', morning).task.dueAt, new Date(2026, 11, 3, 9).getTime())
  assert.equal(chat(s, 'add task pack today at 9am', morning).type, 'task-info')
  assert.equal(chat(s, 'add task pack tomorrow at 25:05', morning).type, 'task-info')
  assert.equal(chat(s, 'add task pick herbs every day', morning).task.repeatSeconds, 86400)
  assert.equal(chat(s, 'remind me weekly to call mum', morning).task.repeatSeconds, 604800)
})

test('reject ambiguous, empty and out-of-range changes without losing another task', () => {
  const s = state()
  chat(s, 'add task clean kitchen')
  chat(s, 'task: clean desk')
  assert.match(chat(s, 'finish clean').text, /more than one/i)
  assert.match(chat(s, 'mark it done').text, /which task/i)
  assert.equal(runTaskAction(s, 'task-add', { title: '  ' }, 2).type, 'task-info')
  assert.equal(chat(s, 'add task feed fern in 0 minutes').type, 'task-info')
  assert.equal(chat(s, 'add task feed fern every 370 days').type, 'task-info')
  assert.equal(runTaskAction(s, 'task-add', { title: 'fern', delaySeconds: Infinity }, 2).type, 'task-info')
  assert.equal(s.tasks.length, 2)
  assert.ok(s.tasks.every(t => t.status === 'open'))
  assert.deepEqual(restoreTasks(undefined), [])
  assert.deepEqual(restoreTasks([{}, { id: '', owner: 'noor', title: 'test' }]), [])
})

test('a real pet learns a task recipe from chat, persists it, speaks its due line and runs its completion habit', () => {
  let time = 1000
  const options = {
    now: () => time,
    habits: {
      commands: [],
      onEvent(event, pet) {
        if (event.type === 'task-completed') {
          pet.remember('last completed task', event.task.title)
          pet.say('A gold star for ' + event.task.title + '.')
        }
      },
    },
  }
  let pet = createPet(options)
  pet.act('chat', { text: 'my name is Rain' })
  assert.ok(pet.knowsIntent('look after my shoulders'))
  pet.act('chat', { text: 'look after my shoulders', deferUnknown: true })
  pet = createPet({ ...options, saved: pet.serialize() })
  time += 10_000
  assert.match(pet.act('tick').text, /shoulders with me/)
  assert.equal(pet.act('tick'), null)
  pet.act('chat', { text: 'finish it' })
  assert.equal(pet.state.lastLine, 'A gold star for Stretch my shoulders.')
  assert.equal(pet.state.memories.find(m => m.key === 'last completed task').value, 'Stretch my shoulders')
})

test('participant habit helper schedules named tasks from custom commands', () => {
  const pet = createPet({
    now: () => 1000,
    habits: {
      commands: [{ id: 'sketch', label: 'Sketch break' }],
      onEvent(event, helpers) {
        if (event.type !== 'sketch') return
        const created = helpers.addTask('Draw a cat in 10 seconds')
        helpers.say(created ? 'Fetch a pencil.' : 'Already penciled in!')
      },
    },
  })
  assert.equal(pet.act('chat', { text: 'Sketch break' }).text, 'Fetch a pencil.')
  assert.equal(pet.state.tasks[0].dueAt, 11000)
  assert.equal(pet.act('chat', { text: 'Sketch break' }).text, 'Already penciled in!')
})
